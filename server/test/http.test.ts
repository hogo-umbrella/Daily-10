import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { Db } from '../src/db.js';
import { APP_CLIENT_ID, WEB_CLIENT_ID, type GoogleIdentity } from '../src/oauth.js';
import { parseWebOrigins } from '../src/config.js';
import { addDays, todayIn } from '../src/rules.js';
import { config, pkce, row, testDb } from './helpers.js';

let db: Db;
let googleAnswer: GoogleIdentity;
let app: ReturnType<typeof buildApp>;

beforeEach(async () => {
  db = await testDb();
  googleAnswer = { email: 'Owner@example.com', email_verified: true };
  app = buildApp(db, config, async () => googleAnswer);
});

const CLAUDE_CB = 'https://claude.ai/api/mcp/auth_callback';

async function register() {
  const r = await request(app).post('/register').send({ redirect_uris: [CLAUDE_CB], client_name: 'Claude', token_endpoint_auth_method: 'none' });
  expect(r.status).toBe(201);
  return r.body.client_id as string;
}

/** Walk the whole browser flow; returns the code (or the redirect when not allowed). */
async function signIn(clientId: string, redirectUri: string, resource: string, answer = 'allow') {
  const { verifier, challenge } = pkce();
  const a = await request(app).get('/authorize').query({
    response_type: 'code', client_id: clientId, redirect_uri: redirectUri, code_challenge: challenge,
    code_challenge_method: 'S256', state: 'xyz', resource,
  });
  expect(a.status).toBe(302);
  const google = new URL(a.headers.location);
  expect(google.host).toBe('accounts.google.com');
  const cookie = String(a.headers['set-cookie']).split(';')[0];
  const cb = await request(app).get('/auth/google/callback').set('Cookie', cookie).query({ state: google.searchParams.get('state'), code: 'g' });
  if (cb.status !== 200) return { cb };
  const rid = /name="r" value="([^"]+)"/.exec(cb.text)![1];
  const c = await request(app).post('/consent').set('Cookie', cookie).type('form').send({ r: rid, answer });
  const back = new URL(c.headers.location);
  return { cb, back, verifier, code: back.searchParams.get('code') };
}

async function tokens(clientId: string, redirectUri: string, resource: string) {
  const s = await signIn(clientId, redirectUri, resource);
  const t = await request(app).post('/token').type('form').send({
    grant_type: 'authorization_code', code: s.code!, code_verifier: s.verifier!, client_id: clientId, redirect_uri: redirectUri, resource,
  });
  expect(t.status).toBe(200);
  return t.body as { access_token: string; refresh_token: string };
}

const mcpCall = (token: string, method: string, params: unknown = {}) =>
  request(app).post('/mcp').set('Authorization', `Bearer ${token}`).set('Accept', 'application/json, text/event-stream')
    .set('MCP-Protocol-Version', '2025-11-25').send({ jsonrpc: '2.0', id: 1, method, params });

describe('discovery', () => {
  it('serves protected-resource and authorization-server metadata', async () => {
    const pr = await request(app).get('/.well-known/oauth-protected-resource/mcp');
    expect(pr.body).toMatchObject({ resource: 'https://d10.test/mcp', authorization_servers: ['https://d10.test'] });
    const as = await request(app).get('/.well-known/oauth-authorization-server');
    expect(as.body).toMatchObject({ issuer: 'https://d10.test', code_challenge_methods_supported: ['S256'], registration_endpoint: 'https://d10.test/register' });
  });
  it('/mcp without a token: 401 pointing at the metadata', async () => {
    const r = await request(app).post('/mcp').send({});
    expect(r.status).toBe(401);
    expect(r.headers['www-authenticate']).toContain('resource_metadata="https://d10.test/.well-known/oauth-protected-resource/mcp"');
  });
});

describe('sign-in', () => {
  it('registration only accepts Claude callback addresses', async () => {
    const bad = await request(app).post('/register').send({ redirect_uris: ['https://evil.example/cb'] });
    expect(bad.status).toBe(400);
    const loop = await request(app).post('/register').send({ redirect_uris: ['http://localhost:5555/callback'] });
    expect(loop.status).toBe(201);
  });
  it('only the owner\'s verified Google account gets through', async () => {
    const id = await register();
    googleAnswer = { email: 'someone@example.com', email_verified: true };
    expect((await signIn(id, CLAUDE_CB, 'https://d10.test/mcp')).cb.status).toBe(403);
    googleAnswer = { email: 'owner@example.com', email_verified: false };
    expect((await signIn(id, CLAUDE_CB, 'https://d10.test/mcp')).cb.status).toBe(403);
  });
  it('the Google callback needs the cookie from the same browser', async () => {
    const id = await register();
    const { challenge } = pkce();
    const a = await request(app).get('/authorize').query({ response_type: 'code', client_id: id, redirect_uri: CLAUDE_CB, code_challenge: challenge, code_challenge_method: 'S256' });
    const state = new URL(a.headers.location).searchParams.get('state');
    const cb = await request(app).get('/auth/google/callback').query({ state, code: 'g' });
    expect(cb.status).toBe(400);
  });
  it('Cancel on the consent page sends access_denied back', async () => {
    const id = await register();
    const s = await signIn(id, CLAUDE_CB, 'https://d10.test/mcp', 'deny');
    expect(s.back!.searchParams.get('error')).toBe('access_denied');
    expect(s.back!.searchParams.get('iss')).toBe('https://d10.test');
  });
  it('a code works once and needs the right PKCE verifier', async () => {
    const id = await register();
    const s = await signIn(id, CLAUDE_CB, 'https://d10.test/mcp');
    const base = { grant_type: 'authorization_code', code: s.code!, client_id: id, redirect_uri: CLAUDE_CB };
    expect((await request(app).post('/token').type('form').send({ ...base, code_verifier: 'wrong' })).status).toBe(400);
    const s2 = await signIn(id, CLAUDE_CB, 'https://d10.test/mcp');
    const ok = await request(app).post('/token').type('form').send({ ...base, code: s2.code!, code_verifier: s2.verifier! });
    expect(ok.status).toBe(200);
    const again = await request(app).post('/token').type('form').send({ ...base, code: s2.code!, code_verifier: s2.verifier! });
    expect(again.status).toBe(400);
  });
  it('refresh tokens rotate', async () => {
    const id = await register();
    const t = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const r1 = await request(app).post('/token').type('form').send({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: id });
    expect(r1.status).toBe(200);
    expect(r1.body.access_token).not.toBe(t.access_token);
    await db.query(`UPDATE oauth_token SET replaced_at = now() - interval '10 minutes' WHERE replaced_at IS NOT NULL`);
    // r1's answer counts as lost while its new refresh token was never used: the old one works once more.
    const r2 = await request(app).post('/token').type('form').send({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: id });
    expect(r2.status).toBe(200);
    const lostOne = await request(app).post('/token').type('form').send({ grant_type: 'refresh_token', refresh_token: r1.body.refresh_token, client_id: id });
    expect(lostOne.status).toBe(400);
    // Once the new refresh token has been used, the old one is dead for good.
    const r3 = await request(app).post('/token').type('form').send({ grant_type: 'refresh_token', refresh_token: r2.body.refresh_token, client_id: id });
    expect(r3.status).toBe(200);
    await db.query(`UPDATE oauth_token SET replaced_at = now() - interval '10 minutes' WHERE replaced_at IS NOT NULL`);
    const r4 = await request(app).post('/token').type('form').send({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: id });
    expect(r4.status).toBe(400);
  });
  it('a token from before replaced_by: matched by time when its replacement was never used', async () => {
    await db.query(`UPDATE oauth_token SET revoked = true WHERE client_id = $1`, [APP_CLIENT_ID]);
    const t = await tokens(APP_CLIENT_ID, 'daily10://auth', 'https://d10.test/api');
    const r1 = await request(app).post('/token').type('form').send({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: APP_CLIENT_ID });
    expect(r1.status).toBe(200);
    await db.query(`UPDATE oauth_token SET replaced_by = NULL, replaced_at = now() - interval '10 minutes' WHERE replaced_at IS NOT NULL`);
    await db.query(`UPDATE oauth_token SET expires_at = expires_at - interval '10 minutes' WHERE kind = 'refresh' AND replaced_at IS NULL AND revoked = false AND client_id = $1`, [APP_CLIENT_ID]);
    const r2 = await request(app).post('/token').type('form').send({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: APP_CLIENT_ID });
    expect(r2.status).toBe(200);
  });
  it('the phone app may only return to daily10://auth', async () => {
    const { challenge } = pkce();
    for (const uri of ['https://evil.example/', 'exp://evil.example:8081/--/auth', 'daily10://evil', 'daily10://auth?x=1']) {
      const bad = await request(app).get('/authorize').query({ response_type: 'code', client_id: APP_CLIENT_ID, redirect_uri: uri, code_challenge: challenge, code_challenge_method: 'S256' });
      expect(bad.status).toBe(400);
    }
    const t = await tokens(APP_CLIENT_ID, 'daily10://auth', 'https://d10.test/api');
    expect(t.access_token).toBeTruthy();
  });
  it('the website may only return to <its exact origin>/auth, and gets /api tokens only', async () => {
    const { challenge } = pkce();
    for (const uri of [
      'https://evil.example/auth', 'https://okido.test/auth/', 'https://okido.test/auth?x=1', 'https://okido.test/auth#x',
      'https://okido.test/other', 'http://okido.test/auth', 'https://okido.test.evil.example/auth', 'https://x@okido.test/auth',
      'daily10://auth',
    ]) {
      const bad = await request(app).get('/authorize').query({ response_type: 'code', client_id: WEB_CLIENT_ID, redirect_uri: uri, code_challenge: challenge, code_challenge_method: 'S256' });
      expect(bad.status, uri).toBe(400);
    }
    const mcp = await request(app).get('/authorize').query({ response_type: 'code', client_id: WEB_CLIENT_ID, redirect_uri: 'https://okido.test/auth', code_challenge: challenge, code_challenge_method: 'S256', resource: 'https://d10.test/mcp' });
    expect(new URL(mcp.headers.location).searchParams.get('error')).toBe('invalid_target');
    const t = await tokens(WEB_CLIENT_ID, 'https://okido.test/auth', 'https://d10.test/api');
    const sync = await request(app).post('/api/sync').set('Authorization', `Bearer ${t.access_token}`).send({ cursor: 0, changes: [] });
    expect(sync.status).toBe(200);
    const mcpCallWeb = await mcpCall(t.access_token, 'tools/list');
    expect(mcpCallWeb.status).toBe(401);
  });
  it('the phone app cannot use the website return address', async () => {
    const { challenge } = pkce();
    const bad = await request(app).get('/authorize').query({ response_type: 'code', client_id: APP_CLIENT_ID, redirect_uri: 'https://okido.test/auth', code_challenge: challenge, code_challenge_method: 'S256' });
    expect(bad.status).toBe(400);
  });
  it('only the website origin gets CORS headers, on /healthz, /token, /revoke and /api only', async () => {
    const ok = await request(app).options('/api/sync').set('Origin', 'https://okido.test').set('Access-Control-Request-Method', 'POST');
    expect(ok.status).toBe(204);
    expect(ok.headers['access-control-allow-origin']).toBe('https://okido.test');
    expect(ok.headers['access-control-allow-credentials']).toBeUndefined();
    const evil = await request(app).options('/api/sync').set('Origin', 'https://evil.example');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    const tok = await request(app).post('/token').set('Origin', 'https://okido.test').type('form').send({ grant_type: 'x', client_id: WEB_CLIENT_ID });
    expect(tok.headers['access-control-allow-origin']).toBe('https://okido.test');
    const health = await request(app).get('/healthz').set('Origin', 'https://okido.test');
    expect(health.headers['access-control-allow-origin']).toBe('https://okido.test');
    const authz = await request(app).get('/authorize').set('Origin', 'https://okido.test');
    expect(authz.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('WEB_ORIGINS keeps exact https origins only (http just for localhost)', () => {
    expect(parseWebOrigins(undefined)).toEqual(['https://okidooo.be']);
    expect(parseWebOrigins('https://okidooo.be, http://localhost:8081')).toEqual(['https://okidooo.be', 'http://localhost:8081']);
    expect(parseWebOrigins('http://okidooo.be,https://okidooo.be/,*,https://a.be/x')).toEqual([]);
  });
  it('pages carry the browser protections', async () => {
    const r = await request(app).get('/');
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    // form-action would block the redirect after Allow back to daily10://auth or to Claude.
    expect(r.headers['content-security-policy']).not.toContain('form-action');
    expect(r.headers['strict-transport-security']).toBeTruthy();
  });
  it('registering is speed-limited per address', async () => {
    const send = () => request(app).post('/register').send({ redirect_uris: [CLAUDE_CB], token_endpoint_auth_method: 'none' });
    for (let i = 0; i < 10; i++) expect((await send()).status).toBe(201);
    expect((await send()).status).toBe(429);
  });
  it('a full client list never pushes out a client that holds a live pass', async () => {
    const id = await register();
    await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    for (let i = 0; i < 49; i++) {
      await db.query(`INSERT INTO oauth_client (client_id, client_name, redirect_uris, created_at) VALUES ($1, 'x', '[]', now() + make_interval(secs => $2))`, [`spam${i}`, i + 1]);
    }
    const fresh = buildApp(db, config, async () => googleAnswer);
    const r = await request(fresh).post('/register').send({ redirect_uris: [CLAUDE_CB], token_endpoint_auth_method: 'none' });
    expect(r.status).toBe(201);
    const { rows } = await db.query(`SELECT client_id FROM oauth_client WHERE client_id = $1`, [id]);
    expect(rows).toHaveLength(1);
    const spam0 = await db.query(`SELECT client_id FROM oauth_client WHERE client_id = 'spam0'`);
    expect(spam0.rows).toHaveLength(0);
  });
  it('expired sign-in data is cleaned up', async () => {
    const { removeExpiredSignIns } = await import('../src/cleanup.js');
    const id = await register();
    await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    await db.query(`UPDATE oauth_token SET expires_at = now() - interval '2 days' WHERE kind = 'access'`);
    await removeExpiredSignIns(db);
    const { rows } = await db.query<{ kind: string }>(`SELECT kind FROM oauth_token`);
    expect(rows.map((r) => r.kind)).toEqual(['refresh']);
  });
});

describe('tokens are kept apart', () => {
  it('a Claude token cannot use the sync API, a phone token cannot use MCP', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const phone = await tokens(APP_CLIENT_ID, 'daily10://auth', 'https://d10.test/api');
    expect((await request(app).post('/api/sync').set('Authorization', `Bearer ${claude.access_token}`).send({})).status).toBe(401);
    expect((await mcpCall(phone.access_token, 'tools/list')).status).toBe(401);
  });
});

describe('MCP tools and sync end to end', () => {
  it('Claude adds a task; the phone pulls it with source claude', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const phone = await tokens(APP_CLIENT_ID, 'daily10://auth', 'https://d10.test/api');

    const list = await mcpCall(claude.access_token, 'tools/list');
    expect(list.status).toBe(200);
    expect(list.body.result.tools.map((t: { name: string }) => t.name).sort()).toEqual(['add_birthday', 'add_good_to_know', 'add_project', 'add_task', 'list_birthdays', 'list_day', 'list_next', 'list_projects', 'list_repeating']);

    const add = await mcpCall(claude.access_token, 'tools/call', { name: 'add_task', arguments: { text: 'Book dentist' } });
    expect(add.body.result.content[0].text).toBe('Added "Book dentist" to Next.');

    const next = await mcpCall(claude.access_token, 'tools/call', { name: 'list_next', arguments: {} });
    expect(next.body.result.content[0].text).toContain('Book dentist (from Claude)');

    await request(app).post('/api/sync').set('Authorization', `Bearer ${phone.access_token}`).send({ cursor: 0, changes: [row({ id: 'p1', text: 'Own task' })] });
    const pull = await request(app).post('/api/sync').set('Authorization', `Bearer ${phone.access_token}`).send({ cursor: 0, changes: [] });
    expect(pull.status).toBe(200);
    const fromClaude = pull.body.rows.find((r: { text: string }) => r.text === 'Book dentist');
    expect(fromClaude).toMatchObject({ list: 'next', source: 'claude' });

    const day = await mcpCall(claude.access_token, 'tools/call', { name: 'list_day', arguments: { date: '2026-12-05' } });
    expect(day.body.result.content[0].text).toContain('Own task');
  });
  it('Claude lists projects and adds a back-burner title once; the phone pulls it as a parked project', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const phone = await tokens(APP_CLIENT_ID, 'daily10://auth', 'https://d10.test/api');
    const call = (name: string, args: Record<string, unknown>) => mcpCall(claude.access_token, 'tools/call', { name, arguments: args });
    const t = '2026-12-01T00:00:00.000Z';
    await request(app).post('/api/sync').set('Authorization', `Bearer ${phone.access_token}`).send({
      cursor: 0,
      changes: [
        { table: 'project', id: 'p1', created_at: t, updated_at: t, name: 'Renovation', by_when: null, status: 'active' },
        { table: 'project_step', id: 's1', created_at: t, updated_at: t, project_id: 'p1', position: 0, text: 'Measure', done: 1, planned_date: null, done_at: t },
        { table: 'project_step', id: 's2', created_at: t, updated_at: t, project_id: 'p1', position: 1, text: 'Get quotes', done: 0, planned_date: null, done_at: null },
      ],
    });
    const list = await call('list_projects', {});
    expect(list.body.result.content[0].text).toContain('Front burner: Renovation (1 of 2 done)');
    expect(list.body.result.structuredContent.front_burner[0]).toMatchObject({ title: 'Renovation', done: 1, open: 1 });
    const add = await call('add_project', { title: 'Tax archive' });
    expect(add.body.result.content[0].text).toBe('Added "Tax archive" to the back burner.');
    const again = await call('add_project', { title: 'TAX archive' });
    expect(again.body.result.structuredContent).toMatchObject({ created: false });
    const list2 = await call('list_projects', {});
    expect(list2.body.result.content[0].text).toContain('- Tax archive (from Claude)');
    const pull = await request(app).post('/api/sync').set('Authorization', `Bearer ${phone.access_token}`).send({ cursor: 0, changes: [] });
    const rec = pull.body.records.find((r: { table: string; name?: string }) => r.table === 'project' && r.name === 'Tax archive');
    expect(rec).toMatchObject({ status: 'parked', by_when: null, deleted_at: null });
  });
  it('Claude adds a birthday and a good-to-know; list_day shows both, also a year later; the phone pulls them', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const phone = await tokens(APP_CLIENT_ID, 'daily10://auth', 'https://d10.test/api');
    const call = (name: string, args: Record<string, unknown>) => mcpCall(claude.access_token, 'tools/call', { name, arguments: args });
    const today = todayIn(config.ownerTz);
    const day = addDays(today, 3);
    const [y, m, d] = day.split('-').map(Number);
    const nextYear = `${y + 1}${day.slice(4)}`;

    const b = await call('add_birthday', { name: 'Test Person', day: d, month: m, birth_year: 1990 });
    expect(b.body.result.isError).toBeFalsy();
    expect(b.body.result.structuredContent).toMatchObject({ created: true, birthday: { name: 'Test Person', birth_year: 1990, from_claude: true } });
    const again = await call('add_birthday', { name: 'test person', day: d, month: m });
    expect(again.body.result.structuredContent.created).toBe(false);

    const n = await call('add_good_to_know', { text: 'School holiday starts', date: day, repeat_yearly: true });
    expect(n.body.result.structuredContent).toMatchObject({ created: true, good_to_know: { from_date: day, until_date: day, repeats_yearly: true, from_claude: true } });
    expect((await call('add_good_to_know', { text: 'school holiday starts', date: day })).body.result.structuredContent.created).toBe(false);

    const shown = await call('list_day', { date: day });
    const text = shown.body.result.content[0].text as string;
    expect(text).toContain(`- Birthday: Test Person (turns ${y - 1990}) (from Claude)`);
    expect(text).toContain('- Good to know: School holiday starts (every year) (from Claude)');
    expect(shown.body.result.structuredContent.tasks).toEqual([]);
    expect(shown.body.result.structuredContent.birthdays[0]).toMatchObject({ name: 'Test Person', age: y - 1990 });

    const later = (await call('list_day', { date: nextYear })).body.result;
    expect(later.content[0].text).toContain(`Test Person (turns ${y + 1 - 1990})`);
    expect(later.content[0].text).toContain('School holiday starts');
    expect((await call('list_day', { date: addDays(day, 1) })).body.result.content[0].text).not.toContain('Above the card');

    const all = (await call('list_birthdays', {})).body.result;
    expect(all.structuredContent.birthdays).toEqual([{ name: 'Test Person', day: d, month: m, birth_year: 1990, from_claude: true }]);

    const pull = await request(app).post('/api/sync').set('Authorization', `Bearer ${phone.access_token}`).send({ cursor: 0, changes: [] });
    expect(pull.body.rows).toEqual([]);
    expect(pull.body.birthdays).toHaveLength(1);
    expect(pull.body.birthdays[0]).toMatchObject({ name: 'Test Person', birth_year: 1990, source: 'claude', deleted_at: null });
    expect(pull.body.notes[0]).toMatchObject({ text: 'School holiday starts', source: 'claude', repeats_yearly: 1 });

    // The owner deletes both on the phone: Claude no longer sees them.
    const at = new Date(Date.now() + 1000).toISOString();
    const gone = await request(app).post('/api/sync').set('Authorization', `Bearer ${phone.access_token}`).send({
      cursor: pull.body.cursor,
      changes: [
        { table: 'birthday', id: pull.body.birthdays[0].id, updated_at: at, gone: true },
        { table: 'good_to_know', id: pull.body.notes[0].id, updated_at: at, gone: true },
      ],
    });
    expect(gone.body).toMatchObject({ accepted: 2, refused: 0 });
    expect(gone.body.birthdays[0].deleted_at).toBe(at);
    expect((await call('list_day', { date: day })).body.result.content[0].text).not.toContain('Above the card');
  });
  it('bad birthday and note input comes back as a tool error', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const call = (name: string, args: Record<string, unknown>) => mcpCall(claude.access_token, 'tools/call', { name, arguments: args });
    expect((await call('add_birthday', { name: 'X', day: 31, month: 4 })).body.result.isError).toBe(true);
    expect((await call('add_good_to_know', { text: 'x', date: '2020-01-01' })).body.result.isError).toBe(true);
  });
  it('Claude adds a yearly task once; list_day shows it every year, list_repeating lists it, the phone pulls one rule', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const phone = await tokens(APP_CLIENT_ID, 'daily10://auth', 'https://d10.test/api');
    const call = (name: string, args: Record<string, unknown>) => mcpCall(claude.access_token, 'tools/call', { name, arguments: args });
    const today = todayIn(config.ownerTz);
    const day = addDays(today, 5);
    const nextYear = `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`;

    const add = await call('add_task', { text: 'Pay the dog tax', date: day, repeat: 'yearly' });
    expect(add.body.result.isError).toBeFalsy();
    expect(add.body.result.structuredContent).toMatchObject({ created: true, repeating: { text: 'Pay the dog tax', start_date: day, next_date: day, from_claude: true } });
    const again = await call('add_task', { text: 'pay the dog tax', date: addDays(day, 2), repeat: 'yearly' });
    expect(again.body.result.content[0].text).toContain('already repeats');
    expect((await call('add_task', { text: 'Pay the dog tax', date: day })).body.result.structuredContent.created).toBe(false);
    expect((await call('add_task', { text: 'x', repeat: 'weekly' })).body.result.isError).toBe(true);

    for (const d of [day, nextYear]) {
      const shown = (await call('list_day', { date: d })).body.result;
      expect(shown.content[0].text).toMatch(/1\. \[ \] Pay the dog tax \(repeats every year on \d+ \w+\) \(from Claude\)/);
      expect(shown.structuredContent.tasks[0]).toMatchObject({ text: 'Pay the dog tax', from_claude: true, repeats: expect.stringMatching(/^every year on/) });
    }
    expect((await call('list_day', { date: addDays(day, 1) })).body.result.content[0].text).toContain('Nothing on this card yet.');

    const rep = (await call('list_repeating', {})).body.result;
    expect(rep.content[0].text).toContain(`- Pay the dog tax: every year on`);
    expect(rep.structuredContent.repeating).toHaveLength(1);

    const pull = await request(app).post('/api/sync').set('Authorization', `Bearer ${phone.access_token}`).send({ cursor: 0, changes: [] });
    expect(pull.body.rows).toEqual([]);
    expect(pull.body.records).toHaveLength(1);
    expect(pull.body.records[0]).toMatchObject({ table: 'repeat_rule', text: 'Pay the dog tax', unit: 'year', interval: 1, ends_type: 'never', source: 'claude' });
  });
  it('"today" follows the time zone the phone sends with a sync (the website only when no phone has)', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const phone = await tokens(APP_CLIENT_ID, 'daily10://auth', 'https://d10.test/api');
    const web = await tokens(WEB_CLIENT_ID, 'https://okido.test/auth', 'https://d10.test/api');
    const sync = (token: string, extra: Record<string, unknown>) =>
      request(app).post('/api/sync').set('Authorization', `Bearer ${token}`).send({ cursor: 0, changes: [], ...extra });
    const dayInfo = async () => {
      const r = await mcpCall(claude.access_token, 'tools/call', { name: 'list_day', arguments: { date: '2026-12-05' } });
      return r.body.result.structuredContent as { today: string; time_zone: string };
    };
    // Nothing sent yet: the configured fallback.
    expect(await dayInfo()).toMatchObject({ time_zone: 'Europe/Amsterdam', today: todayIn('Europe/Amsterdam') });
    // A made-up zone is ignored.
    expect((await sync(web.access_token, { tz: 'Mars/Olympus', platform: 'web' })).status).toBe(200);
    expect((await dayInfo()).time_zone).toBe('Europe/Amsterdam');
    // The website alone: its zone.
    await sync(web.access_token, { tz: 'America/Los_Angeles', platform: 'web' });
    expect(await dayInfo()).toMatchObject({ time_zone: 'America/Los_Angeles', today: todayIn('America/Los_Angeles') });
    // A phone has synced: the phone wins, even when the website syncs later.
    await sync(phone.access_token, { tz: 'Pacific/Kiritimati', platform: 'ios' });
    await sync(web.access_token, { tz: 'America/Los_Angeles', platform: 'web' });
    expect(await dayInfo()).toMatchObject({ time_zone: 'Pacific/Kiritimati', today: todayIn('Pacific/Kiritimati') });
    const text = await mcpCall(claude.access_token, 'tools/call', { name: 'list_day', arguments: { date: '2026-12-05' } });
    expect(text.body.result.content[0].text).toContain('(Pacific/Kiritimati)');
    const init = await mcpCall(claude.access_token, 'initialize', {
      protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 't', version: '1' },
    });
    expect(init.body.result.instructions).toContain("owner's current local time");
    expect(init.body.result.instructions).toContain('Pacific/Kiritimati');
    // The one-year limit counts from the phone's today too.
    const tooFar = addDays(todayIn('Pacific/Kiritimati'), 367);
    const far = await mcpCall(claude.access_token, 'tools/call', { name: 'add_task', arguments: { text: 'x', date: tooFar } });
    expect(far.body.result.isError).toBe(true);
  });
  it('a passed date comes back as a tool error', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const r = await mcpCall(claude.access_token, 'tools/call', { name: 'add_task', arguments: { text: 'x', date: '2020-01-01' } });
    expect(r.body.result.isError).toBe(true);
  });
});
