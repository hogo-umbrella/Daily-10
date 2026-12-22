// Start the service (Render runs `npm start`).
import { buildApp } from './app.js';
import { removeExpiredSignIns, removeJarigTasks } from './cleanup.js';
import { loadConfig, missingSettings } from './config.js';
import { migrate, pgDb } from './db.js';
import { googleVerifier } from './oauth.js';
import { cleanOldLines } from './oldLines.js';
import { todayIn } from './rules.js';
import { ownerTimeZone } from './store.js';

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
// Preview in the log unless OLD_LINES_CLEANUP=run. A failure here never keeps the server down.
try {
  const today = todayIn(await ownerTimeZone(db, config.ownerTz));
  const lines = await cleanOldLines(db, today, process.env.OLD_LINES_CLEANUP === 'run');
  for (const l of lines) console.log(`Old lines: ${l}`);
} catch (e) {
  console.warn('old lines clean-up failed', e);
}
const tidy = () => removeExpiredSignIns(db).catch((e) => console.warn('sign-in clean-up failed', e));
await tidy();
setInterval(tidy, 60 * 60_000).unref();
buildApp(db, config, googleVerifier(config)).listen(config.port, () => {
  console.log(`Daily 10 server on port ${config.port}, public address ${config.publicUrl}`);
});
