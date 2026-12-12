// A small OAuth 2.1 authorization server for one owner, signing in with Google.
//
// Two kinds of clients get tokens here:
//  - the Daily 10 phone app (fixed client id "daily-10-app"), for the sync API at /api;
//  - the Okido website (fixed client id "okido-web"), for the same API, from config.webOrigins only;
//  - Claude (registers itself, RFC 7591), for the MCP server at /mcp.
// Every sign-in goes: /authorize → Google (only OWNER_EMAIL may pass) → consent page → code
// → /token (PKCE S256 required). Tokens are random strings; only their SHA-256 is stored.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import express, { type Request, type Response, type NextFunction, type Router } from 'express';
import type { Config } from './config.js';
import type { Db } from './db.js';

export const APP_CLIENT_ID = 'daily-10-app';
export const WEB_CLIENT_ID = 'okido-web';
/** Okido's own clients: they get tokens for the sync API (/api), never for /mcp. */
const isOwnClient = (clientId: string) => clientId === APP_CLIENT_ID || clientId === WEB_CLIENT_ID;
export const SCOPE = 'tasks';
const ACCESS_TTL_S = 60 * 60; // 1 hour
const REFRESH_TTL_S: Record<string, number> = { app: 365 * 24 * 3600, other: 90 * 24 * 3600 };
const CODE_TTL_S = 5 * 60;
const REQUEST_TTL_S = 15 * 60;
const ROTATION_GRACE_S = 120;
const MAX_CLIENTS = 50;

/** Where Claude may send the owner back to (claude.ai now, claude.com announced) and Claude Code's loopback. */
const CLAUDE_REDIRECTS = ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'];

export type GoogleIdentity = { email: string; email_verified: boolean };
export type GoogleVerifier = (code: string, redirectUri: string) => Promise<GoogleIdentity>;

export const resources = (c: Config) => ({ mcp: `${c.publicUrl}/mcp`, api: `${c.publicUrl}/api` });

export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

// ---------- redirect URIs ----------

function isLoopback(u: URL) {
  return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]');
}

/** Redirect URIs Claude (or Claude Code) may register. */
export function allowedForRegistration(uri: string): boolean {
  if (CLAUDE_REDIRECTS.includes(uri)) return true;
  try {
    const u = new URL(uri);
    return isLoopback(u) && u.pathname === '/callback' && !u.search && !u.hash;
  } catch {
    return false;
  }
}

/**
 * The phone app returns to daily10://auth only. (Until 12 Dec 2026 Expo Go's exp://…/--/auth was
 * allowed too, for development; a crafted exp:// address on another host could catch the code.)
 */
export function allowedForApp(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.protocol !== 'daily10:' || u.search || u.hash || u.username || u.password || u.port) return false;
    return (u.hostname === 'auth' && (u.pathname === '' || u.pathname === '/')) || (u.hostname === '' && u.pathname === '/auth');
  } catch {
    return false;
  }
}

/** The website returns to <one of its exact origins>/auth only: no other path, query or fragment. */
export function allowedForWeb(uri: string, origins: string[]): boolean {
  try {
    const u = new URL(uri);
    return origins.includes(u.origin) && u.pathname === '/auth' && !u.search && !u.hash && !u.username && !u.password && `${u.origin}/auth` === uri;
  } catch {
    return false;
  }
}

/**
 * A simple speed limit per address (kept in memory; the server is one instance). Returns
 * middleware that answers 429 once an address made more than `max` requests in `windowMs`.
 */
export function rateLimit(max: number, windowMs: number) {
  const seen = new Map<string, { n: number; until: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (seen.size > 10_000) for (const [k, v] of seen) if (v.until <= now) seen.delete(k);
    const key = req.ip ?? 'unknown';
    const e = seen.get(key);
    if (!e || e.until <= now) seen.set(key, { n: 1, until: now + windowMs });
    else if (++e.n > max) {
      res.setHeader('Retry-After', String(Math.ceil((e.until - now) / 1000)));
      res.status(429).json({ error: 'slow_down', error_description: 'Too many requests. Try again later.' });
      return;
    }
    next();
  };
}

const MAX_PENDING_SIGNINS = 200;

/** Exact match, except loopback addresses where the port may differ (RFC 8252). */
export function redirectMatches(registered: string[], uri: string): boolean {
  if (registered.includes(uri)) return true;
  try {
    const u = new URL(uri);
    if (!isLoopback(u)) return false;
    return registered.some((r) => {
      const ru = new URL(r);
      return isLoopback(ru) && ru.hostname === u.hostname && ru.pathname === u.pathname && ru.search === u.search;
    });
  } catch {
    return false;
  }
}

// ---------- clients ----------

type Client = { client_id: string; client_name: string; redirect_uris: string[] };

async function getClient(db: Db, clientId: string): Promise<Client | null> {
  if (clientId === APP_CLIENT_ID) return { client_id: APP_CLIENT_ID, client_name: 'Okido on your phone', redirect_uris: [] };
  if (clientId === WEB_CLIENT_ID) return { client_id: WEB_CLIENT_ID, client_name: 'Okido on the web', redirect_uris: [] };
  const { rows } = await db.query<{ client_id: string; client_name: string; redirect_uris: string }>(
    'SELECT * FROM oauth_client WHERE client_id = $1',
    [clientId],
  );
  if (!rows[0]) return null;
  return { ...rows[0], redirect_uris: JSON.parse(rows[0].redirect_uris) };
}

function clientRedirectOk(client: Client, uri: string, webOrigins: string[]) {
  if (client.client_id === APP_CLIENT_ID) return allowedForApp(uri);
  if (client.client_id === WEB_CLIENT_ID) return allowedForWeb(uri, webOrigins);
  return redirectMatches(client.redirect_uris, uri);
}

// ---------- tokens ----------

export type TokenInfo = { clientId: string; resource: string; scope: string; expiresAt: number };

async function issueTokens(db: Db, clientId: string, resource: string, scope: string) {
  const access = randomToken();
  const refresh = randomToken();
  const refreshTtl = clientId === APP_CLIENT_ID ? REFRESH_TTL_S.app : REFRESH_TTL_S.other;
  await db.query(
    `INSERT INTO oauth_token (token_hash, kind, client_id, resource, scope, expires_at)
     VALUES ($1, 'access', $3, $4, $5, now() + make_interval(secs => $6)),
            ($2, 'refresh', $3, $4, $5, now() + make_interval(secs => $7))`,
    [sha256(access), sha256(refresh), clientId, resource, scope, ACCESS_TTL_S, refreshTtl],
  );
  return {
    body: { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL_S, refresh_token: refresh, scope },
    refreshHash: sha256(refresh),
  };
}

/**
 * A refresh token that was already exchanged may be used again only when the answer to that
 * exchange evidently never arrived: the token it was replaced by has itself never been used.
 * That replacement is then withdrawn. (12 Dec 2026: the phone lost the answer once, when the
 * free server was waking up, and was signed out for good.) Tokens from before replaced_by existed
 * are matched by time: the client's refresh token issued within seconds of the exchange.
 */
async function unusedReplacement(
  db: Db,
  t: { token_hash: string; client_id: string; resource: string; replaced_at: Date | string; replaced_by: string | null },
): Promise<string | null> {
  const ttl = t.client_id === APP_CLIENT_ID ? REFRESH_TTL_S.app : REFRESH_TTL_S.other;
  const { rows } = t.replaced_by
    ? await db.query<{ token_hash: string; replaced_at: Date | null; revoked: boolean }>(
        `SELECT token_hash, replaced_at, revoked FROM oauth_token WHERE token_hash = $1`,
        [t.replaced_by],
      )
    : await db.query<{ token_hash: string; replaced_at: Date | null; revoked: boolean }>(
        `SELECT token_hash, replaced_at, revoked FROM oauth_token
         WHERE kind = 'refresh' AND client_id = $1 AND resource = $2 AND token_hash <> $3 AND NOT revoked
           AND expires_at - make_interval(secs => $4) BETWEEN $5::timestamptz - interval '5 seconds' AND $5::timestamptz + interval '5 seconds'`,
        [t.client_id, t.resource, t.token_hash, ttl, new Date(t.replaced_at).toISOString()],
      );
  if (rows.length !== 1) return null;
  const next = rows[0];
  return !next.revoked && next.replaced_at === null ? next.token_hash : null;
}

/** Look up an access token. Returns null when unknown, expired or revoked. */
export async function verifyAccessToken(db: Db, token: string): Promise<TokenInfo | null> {
  const { rows } = await db.query<{ client_id: string; resource: string; scope: string; expires_at: Date | string }>(
    `SELECT client_id, resource, scope, expires_at FROM oauth_token
     WHERE token_hash = $1 AND kind = 'access' AND revoked = false AND expires_at > now()`,
    [sha256(token)],
  );
  const r = rows[0];
  if (!r) return null;
  return { clientId: r.client_id, resource: r.resource, scope: r.scope, expiresAt: Math.floor(new Date(r.expires_at).getTime() / 1000) };
}

// ---------- signed cookie that ties the browser to its sign-in request ----------

async function serverSecret(db: Db): Promise<string> {
  await db.query(`INSERT INTO server_secret (key, value) VALUES ('cookie', $1) ON CONFLICT (key) DO NOTHING`, [randomToken()]);
  const { rows } = await db.query<{ value: string }>(`SELECT value FROM server_secret WHERE key = 'cookie'`);
  return rows[0].value;
}

const sign = (secret: string, v: string) => `${v}.${createHmac('sha256', secret).update(v).digest('base64url')}`;
function unsign(secret: string, signed: string | undefined): string | null {
  if (!signed) return null;
  const i = signed.lastIndexOf('.');
  if (i < 0) return null;
  const v = signed.slice(0, i);
  const a = Buffer.from(sign(secret, v));
  const b = Buffer.from(signed);
  return a.length === b.length && timingSafeEqual(a, b) ? v : null;
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

const COOKIE = 'd10_auth';

// ---------- pages ----------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>
body{margin:0;background:#F6F2EA;color:#2B2722;font:17px/1.45 -apple-system,system-ui,sans-serif}
main{max-width:420px;margin:0 auto;padding:56px 24px}
h1{font:600 28px/1.2 Georgia,serif;margin:0 0 16px}
p{margin:0 0 16px}.muted{color:#7A7166;font-size:15px}
form{display:flex;gap:12px;margin-top:28px}
button{flex:1;min-height:48px;border-radius:12px;border:1px solid #D9D1C4;background:#fff;font:600 17px system-ui;color:#2B2722}
button.primary{background:#3F7D4E;border-color:#3F7D4E;color:#fff}
</style></head><body><main>${body}</main></body></html>`;
}

function errorPage(res: Response, status: number, message: string) {
  res.status(status).type('html').send(page('Okido', `<h1>Okido</h1><p>${esc(message)}</p>`));
}

// ---------- router ----------

type PendingRequest = {
  client_id: string;
  redirect_uri: string;
  state: string | null;
  code_challenge: string;
  resource: string;
  scope: string;
};

export function oauthRouter(db: Db, config: Config, google: GoogleVerifier): Router {
  const r = express.Router();
  // Speed limits per address: sign-in pages and tokens, and (stricter) registering a new client.
  const signInLimit = rateLimit(60, 10 * 60_000);
  const registerLimit = rateLimit(10, 60 * 60_000);
  r.use(['/authorize', '/auth/google/callback', '/consent', '/token', '/revoke'], signInLimit);
  r.use('/register', registerLimit);
  const res_ = resources(config);
  const issuer = config.publicUrl;
  const googleRedirect = `${config.publicUrl}/auth/google/callback`;

  const protectedResource = (resource: string) => ({
    resource,
    authorization_servers: [issuer],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ['header'],
    resource_name: 'Okido',
  });
  r.get('/.well-known/oauth-protected-resource', (_q, s) => void s.json(protectedResource(res_.mcp)));
  r.get('/.well-known/oauth-protected-resource/mcp', (_q, s) => void s.json(protectedResource(res_.mcp)));
  r.get('/.well-known/oauth-protected-resource/api', (_q, s) => void s.json(protectedResource(res_.api)));

  const asMetadata = {
    issuer,
    authorization_endpoint: `${issuer}/authorize`,
    token_endpoint: `${issuer}/token`,
    registration_endpoint: `${issuer}/register`,
    revocation_endpoint: `${issuer}/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [SCOPE],
    authorization_response_iss_parameter_supported: true,
  };
  r.get('/.well-known/oauth-authorization-server', (_q, s) => void s.json(asMetadata));

  // Dynamic client registration (RFC 7591), only for Claude's own callback addresses.
  r.post('/register', express.json({ limit: '20kb' }), async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === 'string') : [];
    if (!uris.length || uris.length > 10 || !uris.every(allowedForRegistration)) {
      res.status(400).json({ error: 'invalid_redirect_uri', error_description: 'Only Claude callback addresses can register.' });
      return;
    }
    const method = body.token_endpoint_auth_method ?? 'none';
    if (method !== 'none') {
      res.status(400).json({ error: 'invalid_client_metadata', error_description: 'Only public clients (token_endpoint_auth_method "none").' });
      return;
    }
    const { rows } = await db.query<{ n: string }>('SELECT COUNT(*) AS n FROM oauth_client');
    if (Number(rows[0].n) >= MAX_CLIENTS) {
      // Keep the table small: forget the oldest registration that holds no live token, so a
      // flood of registrations cannot push out Claude's working connection.
      const gone = await db.query(
        `DELETE FROM oauth_client WHERE client_id = (
           SELECT c.client_id FROM oauth_client c
           WHERE NOT EXISTS (SELECT 1 FROM oauth_token t WHERE t.client_id = c.client_id AND NOT t.revoked AND t.expires_at > now())
           ORDER BY c.created_at LIMIT 1) RETURNING client_id`,
      );
      if (!gone.rows.length) {
        res.status(503).json({ error: 'temporarily_unavailable', error_description: 'Too many registered clients.' });
        return;
      }
    }
    const name = typeof body.client_name === 'string' && body.client_name.trim() ? body.client_name.trim().slice(0, 80) : 'Claude';
    const clientId = `c_${randomToken(16)}`;
    await db.query('INSERT INTO oauth_client (client_id, client_name, redirect_uris) VALUES ($1, $2, $3)', [clientId, name, JSON.stringify(uris)]);
    res.status(201).json({
      client_id: clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: name,
      redirect_uris: uris,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      scope: SCOPE,
    });
  });

  // Step 1: check the request, remember it, send the owner to Google.
  r.get('/authorize', async (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    const client = q.client_id ? await getClient(db, q.client_id) : null;
    if (!client) return errorPage(res, 400, 'This sign-in link is not valid (unknown app).');
    if (!q.redirect_uri || !clientRedirectOk(client, q.redirect_uri, config.webOrigins)) return errorPage(res, 400, 'This sign-in link is not valid (return address).');
    // From here on, errors go back to the client.
    const back = (error: string, description: string) => {
      const u = new URL(q.redirect_uri!);
      u.searchParams.set('error', error);
      u.searchParams.set('error_description', description);
      if (q.state) u.searchParams.set('state', q.state);
      u.searchParams.set('iss', issuer);
      res.redirect(302, u.toString());
    };
    if (q.response_type !== 'code') return back('unsupported_response_type', 'Only response_type=code.');
    if (!q.code_challenge || q.code_challenge_method !== 'S256') return back('invalid_request', 'PKCE with S256 is required.');
    const defaultResource = isOwnClient(client.client_id) ? res_.api : res_.mcp;
    const resource = (q.resource || defaultResource).replace(/\/+$/, '');
    const allowedResource = isOwnClient(client.client_id) ? res_.api : res_.mcp;
    if (resource !== allowedResource) return back('invalid_target', 'Unknown resource.');
    if (!config.googleClientId || !config.ownerEmail) return errorPage(res, 503, 'Sign-in is not set up yet on the server (Google settings missing).');

    const pending: PendingRequest = {
      client_id: client.client_id,
      redirect_uri: q.redirect_uri,
      state: q.state ?? null,
      code_challenge: q.code_challenge,
      resource,
      scope: SCOPE,
    };
    const id = randomToken(24);
    await db.query(`DELETE FROM auth_request WHERE expires_at < now()`);
    const open = await db.query<{ n: string }>('SELECT COUNT(*) AS n FROM auth_request');
    if (Number(open.rows[0].n) >= MAX_PENDING_SIGNINS) return errorPage(res, 503, 'Too many sign-ins at once. Try again in a few minutes.');
    await db.query(`INSERT INTO auth_request (id, params, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))`, [
      id,
      JSON.stringify(pending),
      REQUEST_TTL_S,
    ]);
    const secret = await serverSecret(db);
    res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(sign(secret, id))}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${REQUEST_TTL_S}`);
    const g = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    g.searchParams.set('client_id', config.googleClientId);
    g.searchParams.set('redirect_uri', googleRedirect);
    g.searchParams.set('response_type', 'code');
    g.searchParams.set('scope', 'openid email');
    g.searchParams.set('state', id);
    g.searchParams.set('prompt', 'select_account');
    g.searchParams.set('login_hint', config.ownerEmail);
    res.redirect(302, g.toString());
  });

  async function loadPending(req: Request, id: string | undefined): Promise<{ id: string; p: PendingRequest; ownerOk: boolean } | null> {
    if (!id) return null;
    const secret = await serverSecret(db);
    if (unsign(secret, readCookie(req, COOKIE)) !== id) return null; // started in another browser
    const { rows } = await db.query<{ params: string; owner_ok: boolean }>(
      'SELECT params, owner_ok FROM auth_request WHERE id = $1 AND expires_at > now()',
      [id],
    );
    if (!rows[0]) return null;
    return { id, p: JSON.parse(rows[0].params), ownerOk: rows[0].owner_ok };
  }

  // Step 2: back from Google. Only the owner's verified address passes.
  r.get('/auth/google/callback', async (req, res) => {
    const q = req.query as Record<string, string | undefined>;
    const pend = await loadPending(req, q.state);
    if (!pend) return errorPage(res, 400, 'This sign-in has expired. Start again from the app or from Claude.');
    if (q.error || !q.code) return errorPage(res, 400, 'Google sign-in was cancelled.');
    let who: GoogleIdentity;
    try {
      who = await google(q.code, googleRedirect);
    } catch {
      return errorPage(res, 502, 'Google sign-in did not work. Try again.');
    }
    if (!who.email_verified || who.email.trim().toLowerCase() !== config.ownerEmail) {
      await db.query('DELETE FROM auth_request WHERE id = $1', [pend.id]);
      return errorPage(res, 403, 'This Google account cannot use this Okido.');
    }
    await db.query('UPDATE auth_request SET owner_ok = true WHERE id = $1', [pend.id]);
    const client = await getClient(db, pend.p.client_id);
    const name = client?.client_name ?? 'An app';
    const what =
      pend.p.client_id === APP_CLIENT_ID
        ? 'Sign in Okido on your phone, so your tasks are also kept online and Claude’s tasks reach your card.'
        : pend.p.client_id === WEB_CLIENT_ID
          ? 'Sign in Okido on the web, so you can see and change everything from your phone in this browser.'
          : `Let ${esc(name)} see your day cards and Next, and add tasks (marked “from Claude”). It cannot tick off, change or delete anything.`;
    res.type('html').send(
      page(
        'Allow access',
        `<h1>Allow access?</h1><p>${what}</p><p class="muted">Signed in with Google as ${esc(who.email)}.</p>
<form method="post" action="/consent"><input type="hidden" name="r" value="${esc(pend.id)}">
<button name="answer" value="deny">Cancel</button><button class="primary" name="answer" value="allow">Allow</button></form>`,
      ),
    );
  });

  // Step 3: the owner's answer. Allow → a one-time code back to the client.
  r.post('/consent', express.urlencoded({ extended: false, limit: '4kb' }), async (req, res) => {
    const id = (req.body as Record<string, string>)?.r;
    const pend = await loadPending(req, id);
    if (!pend || !pend.ownerOk) return errorPage(res, 400, 'This sign-in has expired. Start again from the app or from Claude.');
    await db.query('DELETE FROM auth_request WHERE id = $1', [pend.id]);
    res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
    const u = new URL(pend.p.redirect_uri);
    if (pend.p.state) u.searchParams.set('state', pend.p.state);
    u.searchParams.set('iss', issuer);
    if ((req.body as Record<string, string>).answer !== 'allow') {
      u.searchParams.set('error', 'access_denied');
      return res.redirect(302, u.toString());
    }
    const code = randomToken();
    await db.query(
      `INSERT INTO oauth_code (code_hash, client_id, redirect_uri, code_challenge, resource, scope, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(secs => $7))`,
      [sha256(code), pend.p.client_id, pend.p.redirect_uri, pend.p.code_challenge, pend.p.resource, pend.p.scope, CODE_TTL_S],
    );
    u.searchParams.set('code', code);
    res.redirect(302, u.toString());
  });

  // Step 4: code (with PKCE verifier) or refresh token → tokens.
  r.post('/token', express.urlencoded({ extended: false, limit: '8kb' }), express.json({ limit: '8kb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const b = (req.body ?? {}) as Record<string, string | undefined>;
    const fail = (status: number, error: string, description: string) => void res.status(status).json({ error, error_description: description });
    const client = b.client_id ? await getClient(db, b.client_id) : null;
    if (!client) return fail(401, 'invalid_client', 'Unknown client.');
    const wantResource = b.resource?.replace(/\/+$/, '');

    if (b.grant_type === 'authorization_code') {
      if (!b.code || !b.code_verifier || !b.redirect_uri) return fail(400, 'invalid_request', 'code, code_verifier and redirect_uri are required.');
      // Mark used in the same statement, so a code works exactly once.
      const { rows } = await db.query<{ client_id: string; redirect_uri: string; code_challenge: string; resource: string; scope: string }>(
        `UPDATE oauth_code SET used = true WHERE code_hash = $1 AND used = false AND expires_at > now()
         RETURNING client_id, redirect_uri, code_challenge, resource, scope`,
        [sha256(b.code)],
      );
      const c = rows[0];
      if (!c || c.client_id !== client.client_id || c.redirect_uri !== b.redirect_uri) return fail(400, 'invalid_grant', 'The code is not valid.');
      if (s256(b.code_verifier) !== c.code_challenge) return fail(400, 'invalid_grant', 'PKCE check failed.');
      if (wantResource && wantResource !== c.resource) return fail(400, 'invalid_target', 'Resource does not match.');
      return void res.json((await issueTokens(db, client.client_id, c.resource, c.scope)).body);
    }

    if (b.grant_type === 'refresh_token') {
      if (!b.refresh_token) return fail(400, 'invalid_request', 'refresh_token is required.');
      const { rows } = await db.query<{
        token_hash: string; client_id: string; resource: string; scope: string; replaced_at: Date | null; replaced_by: string | null;
      }>(
        `SELECT token_hash, client_id, resource, scope, replaced_at, replaced_by FROM oauth_token
         WHERE token_hash = $1 AND kind = 'refresh' AND revoked = false AND expires_at > now()`,
        [sha256(b.refresh_token)],
      );
      const t = rows[0];
      if (!t || t.client_id !== client.client_id) return fail(400, 'invalid_grant', 'The refresh token is not valid.');
      // Rotation: a used refresh token stops working, with a short grace for a lost response.
      if (wantResource && wantResource !== t.resource) return fail(400, 'invalid_target', 'Resource does not match.');
      if (t.replaced_at && Date.now() - new Date(t.replaced_at).getTime() > ROTATION_GRACE_S * 1000) {
        const lost = await unusedReplacement(db, { ...t, replaced_at: t.replaced_at });
        if (!lost) return fail(400, 'invalid_grant', 'The refresh token was already used.');
        await db.query(`UPDATE oauth_token SET revoked = true WHERE token_hash = $1`, [lost]);
      }
      const issued = await issueTokens(db, client.client_id, t.resource, t.scope);
      await db.query('UPDATE oauth_token SET replaced_at = COALESCE(replaced_at, now()), replaced_by = $2 WHERE token_hash = $1', [
        t.token_hash,
        issued.refreshHash,
      ]);
      return void res.json(issued.body);
    }

    return fail(400, 'unsupported_grant_type', 'Use authorization_code or refresh_token.');
  });

  // Sign out on the phone: forget a token (RFC 7009 style; always 200).
  r.post('/revoke', express.urlencoded({ extended: false, limit: '4kb' }), express.json({ limit: '4kb' }), async (req, res) => {
    const token = (req.body as Record<string, string | undefined>)?.token;
    if (token) await db.query('UPDATE oauth_token SET revoked = true WHERE token_hash = $1', [sha256(token)]);
    res.status(200).end();
  });

  return r;
}

/** Bearer check for a protected resource ("mcp" or "api"). */
export function requireToken(db: Db, config: Config, which: 'mcp' | 'api') {
  const resource = resources(config)[which];
  const metadataUrl = `${config.publicUrl}/.well-known/oauth-protected-resource/${which}`;
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const m = /^Bearer\s+(.+)$/i.exec(header);
    const deny = (extra = '') => {
      res.setHeader('WWW-Authenticate', `Bearer resource_metadata="${metadataUrl}", scope="${SCOPE}"${extra}`);
      res.status(401).json({ error: 'unauthorized' });
    };
    if (!m) return deny();
    const info = await verifyAccessToken(db, m[1].trim());
    if (!info || info.resource !== resource) return deny(', error="invalid_token"');
    (req as Request & { auth?: unknown }).auth = { token: m[1].trim(), clientId: info.clientId, scopes: [info.scope], expiresAt: info.expiresAt, resource: new URL(resource) };
    next();
  };
}

/** Real Google check: swap the code for an ID token (directly from Google, so no signature check is needed). */
export function googleVerifier(config: Config): GoogleVerifier {
  return async (code, redirectUri) => {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.googleClientId,
        client_secret: config.googleClientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    if (!r.ok) throw new Error(`google token ${r.status}`);
    const j = (await r.json()) as { id_token?: string };
    if (!j.id_token) throw new Error('no id_token');
    const payload = JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url').toString('utf8')) as Record<string, unknown>;
    if (payload.aud !== config.googleClientId) throw new Error('wrong audience');
    if (payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') throw new Error('wrong issuer');
    return { email: String(payload.email ?? ''), email_verified: payload.email_verified === true || payload.email_verified === 'true' };
  };
}
