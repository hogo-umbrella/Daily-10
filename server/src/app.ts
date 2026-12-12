// The web service: OAuth sign-in, the phone's sync API (/api) and the MCP server (/mcp).
import express, { type Request, type Response } from 'express';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { missingSettings, type Config } from './config.js';
import type { Db } from './db.js';
import { buildMcpServer } from './mcp.js';
import { oauthRouter, page, requireToken, type GoogleVerifier } from './oauth.js';
import { ownerTimeZone, pullSince, pushChanges, rememberTimeZone } from './store.js';

const MAX_PUSH = 1000;

export function buildApp(db: Db, config: Config, google: GoogleVerifier) {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // Standard browser protections: no framing (the Allow page cannot be shown inside another
  // site), HTTPS only, no content-type guessing, no address leaking to other sites.
  app.use((_req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    // No form-action here: after Allow, /consent redirects to the app (daily10://auth) or to Claude,
    // and browsers apply form-action to that redirect too, which silently blocked the sign-in.
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'none'");
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // The Okido website (config.webOrigins only) calls /healthz, /token, /revoke and /api from the browser.
  // Bearer tokens, no cookies: so no credentials, and every other site gets no CORS headers at all.
  app.use(['/healthz', '/token', '/revoke', '/api'], (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.webOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') return void res.status(204).end();
    next();
  });

  app.get('/', (_req, res) => {
    const missing = missingSettings(config);
    res.type('html').send(
      page(
        'Okido',
        `<h1>Okido</h1><p>This is the server for the Okido app and its Claude connector.</p>` +
          (missing.length ? `<p class="muted">Not set up yet: ${missing.join(', ')}.</p>` : `<p class="muted">Ready.</p>`),
      ),
    );
  });
  app.get('/healthz', async (_req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use(oauthRouter(db, config, google));

  // ---------- sync API for the phone (tokens for the /api resource only) ----------
  const api = express.Router();
  api.use(requireToken(db, config, 'api'));
  api.use(express.json({ limit: '2mb' }));
  api.get('/me', (_req, res) => void res.json({ email: config.ownerEmail }));
  /**
   * POST /api/sync { cursor, changes, tz?, platform? } → { cursor, rows, more, accepted, refused }
   * The phone sends what changed on it, then gets every row changed on the server after
   * its cursor (its own changes included, harmless to apply again).
   */
  api.post('/sync', async (req, res) => {
    const body = (req.body ?? {}) as { cursor?: unknown; changes?: unknown; tz?: unknown; platform?: unknown };
    const cursor = typeof body.cursor === 'number' && body.cursor >= 0 ? Math.floor(body.cursor) : 0;
    const changes = Array.isArray(body.changes) ? body.changes : [];
    if (changes.length > MAX_PUSH) {
      res.status(413).json({ error: `Send at most ${MAX_PUSH} changes at a time.` });
      return;
    }
    // The device's time zone (optional; older apps do not send it), so "today" follows the phone.
    await rememberTimeZone(db, body.platform, body.tz);
    const pushed = await pushChanges(db, changes);
    const pulled = await pullSince(db, cursor);
    res.json({ ...pulled, ...pushed });
  });
  app.use('/api', api);

  // ---------- MCP (Streamable HTTP, stateless; tokens for the /mcp resource only) ----------
  const mcpAuth = requireToken(db, config, 'mcp');
  app.post('/mcp', mcpAuth, express.json({ limit: '1mb' }), async (req: Request, res: Response) => {
    const server = buildMcpServer(db, await ownerTimeZone(db, config.ownerTz));
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      console.error('mcp error', e);
      if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null });
    }
  });
  const notAllowed = (_req: Request, res: Response) =>
    void res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
  app.get('/mcp', mcpAuth, notAllowed);
  app.delete('/mcp', mcpAuth, notAllowed);

  return app;
}
