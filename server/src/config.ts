// Settings come from environment variables (set in the Render dashboard).

export type Config = {
  /** Public address of this service, e.g. https://daily-10.onrender.com (no trailing slash). */
  publicUrl: string;
  databaseUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  /** The one Google account that may sign in. */
  ownerEmail: string;
  /**
   * Fallback time zone for "today" and the past-date rule, used only until a phone or the
   * website has sent its own zone with a sync (see ownerTimeZone in store.ts).
   */
  ownerTz: string;
  port: number;
  /**
   * Where the Okido website lives (exact origins, no trailing slash). Only these may sign the
   * website in (return address <origin>/auth) and call /token, /revoke and /api from a browser.
   */
  webOrigins: string[];
};

/** Keeps only exact https origins (http only for localhost, for trying the website on a computer). */
export function parseWebOrigins(raw: string | undefined): string[] {
  return (raw ?? 'https://okidooo.be')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => {
      try {
        const u = new URL(s);
        const local = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
        return (u.protocol === 'https:' || local) && u.origin === s && !u.username && !u.password;
      } catch {
        return false;
      }
    });
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const publicUrl = (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${env.PORT || 3000}`).replace(/\/+$/, '');
  return {
    publicUrl,
    databaseUrl: env.DATABASE_URL || '',
    googleClientId: env.GOOGLE_CLIENT_ID || '',
    googleClientSecret: env.GOOGLE_CLIENT_SECRET || '',
    ownerEmail: (env.OWNER_EMAIL || '').trim().toLowerCase(),
    ownerTz: env.OWNER_TZ || 'Europe/Amsterdam',
    port: Number(env.PORT || 3000),
    webOrigins: parseWebOrigins(env.WEB_ORIGINS),
  };
}

/** What is still missing before sign-in can work (shown on the home page and in logs). */
export function missingSettings(c: Config): string[] {
  const out: string[] = [];
  if (!c.databaseUrl) out.push('DATABASE_URL');
  if (!c.googleClientId) out.push('GOOGLE_CLIENT_ID');
  if (!c.googleClientSecret) out.push('GOOGLE_CLIENT_SECRET');
  if (!c.ownerEmail) out.push('OWNER_EMAIL');
  return out;
}
