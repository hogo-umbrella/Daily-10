// Start the service (Render runs `npm start`).
import { buildApp } from './app.js';
import { removeExpiredSignIns, removeJarigTasks } from './cleanup.js';
import { loadConfig, missingSettings } from './config.js';
import { migrate, pgDb } from './db.js';
import { googleVerifier } from './oauth.js';

const config = loadConfig();
const missing = missingSettings(config);
if (missing.length) console.warn(`Not set yet: ${missing.join(', ')}`);
if (!config.databaseUrl) {
  console.error('DATABASE_URL is required.');
  process.exit(1);
}
const db = pgDb(config.databaseUrl);
await migrate(db);
const removed = await removeJarigTasks(db);
if (removed) console.log(`Clean-up: ${removed} "jarig" tasks from Claude marked deleted.`);
const tidy = () => removeExpiredSignIns(db).catch((e) => console.warn('sign-in clean-up failed', e));
await tidy();
setInterval(tidy, 60 * 60_000).unref();
buildApp(db, config, googleVerifier(config)).listen(config.port, () => {
  console.log(`Daily 10 server on port ${config.port}, public address ${config.publicUrl}`);
});
