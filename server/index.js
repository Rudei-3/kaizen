// Starts the portal on your own server. Settings come from /etc/kaizen-portal.env (see deploy/setup.sh).
import fs from 'node:fs/promises';
import { createApp } from './app.js';
import { makeEnv } from './env.js';
import { migrate } from './migrate.js';

const { sql, env, dir } = makeEnv(process.env), PORT = process.env.PORT || 4100;
if (dir) await fs.mkdir(dir, { recursive: true, mode: 0o700 });
await migrate(sql);
const app = createApp(env).listen(PORT, '127.0.0.1', () => console.log('Portal running on 127.0.0.1:' + PORT));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { app.close(async () => { await sql.end({ timeout: 5 }); process.exit(0); }); app.closeIdleConnections(); });
