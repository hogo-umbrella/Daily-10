import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import type { Db } from '../src/db.js';
import { APP_CLIENT_ID, type GoogleIdentity } from '../src/oauth.js';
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
    const r2 = await request(app).post('/token').type('form').send({ grant_type: 'refresh_token', refresh_token: t.refresh_token, client_id: id });
    expect(r2.status).toBe(400);
  });
  it('the phone app may only return to Expo Go or daily10://', async () => {
    const { challenge } = pkce();
    const bad = await request(app).get('/authorize').query({ response_type: 'code', client_id: APP_CLIENT_ID, redirect_uri: 'https://evil.example/', code_challenge: challenge, code_challenge_method: 'S256' });
    expect(bad.status).toBe(400);
    const t = await tokens(APP_CLIENT_ID, 'exp://192.168.1.20:8081/--/auth', 'https://d10.test/api');
    expect(t.access_token).toBeTruthy();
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
    expect(list.body.result.tools.map((t: { name: string }) => t.name).sort()).toEqual(['add_task', 'list_day', 'list_next']);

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
  it('a passed date comes back as a tool error', async () => {
    const id = await register();
    const claude = await tokens(id, CLAUDE_CB, 'https://d10.test/mcp');
    const r = await mcpCall(claude.access_token, 'tools/call', { name: 'add_task', arguments: { text: 'x', date: '2020-01-01' } });
    expect(r.body.result.isError).toBe(true);
  });
});
