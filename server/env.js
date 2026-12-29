// Everything the portal needs from the outside: database, screenshots, secret and mail.
import fs from 'node:fs/promises';
import path from 'node:path';
import postgres from 'postgres';
import { pgStore } from './store.js';
import { crypto } from './crypto.js';

const TYPES = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const LOST = new Set(['CONNECTION_CLOSED', 'CONNECTION_ENDED', 'CONNECTION_DESTROYED', 'ECONNRESET', 'EPIPE']);

// Hosted databases add a setting to the address that this driver would pass on by mistake.
export const cleanUrl = u => { const x = new URL(u); x.searchParams.delete('channel_binding'); return x.href; };

export function makeEnv(vars) {
  const { SITE_URL = '', LEAD_EMAIL, LEAD_PASS, RESEND_API_KEY, MAIL_FROM, DATABASE_URL, PORTAL_SECRET, FILES_DIR } = vars;
  if (!PORTAL_SECRET) throw new Error('Missing setting: PORTAL_SECRET');
  const dir = FILES_DIR && path.resolve(FILES_DIR);
  // On your own server it connects through Postgres's local socket, so there is no database password to leak.
  const options = { max: 5, onnotice() {} };
  const sql = DATABASE_URL ? postgres(cleanUrl(DATABASE_URL), { ...options, prepare: false, idle_timeout: 20, connect_timeout: 15 }) : postgres({ ...options, host: '/var/run/postgresql', database: 'kaizen_portal', username: 'kaizen' });
  const begin = async fn => {
    for (let tries = 0; ; tries++) {
      let ran = false;
      try { return await sql.begin(tx => fn(async (text, params = []) => { const rows = await tx.unsafe(text, params); ran = true; return rows; })); }
      // A sleeping host can wake up with a dead connection. Retry only if nothing had run yet.
      catch (e) { if (ran || tries > 1 || !LOST.has(e.code)) throw e; }
    }
  };
  const safe = name => { if (!/^[\w-]+\.(jpeg|png|webp)$/.test(name)) throw new Error('Bad file name'); return name; };
  const type = name => TYPES[name.split('.').pop()];
  // Screenshots go in FILES_DIR when there is one, or in the database. Reading checks both, so moving servers only means moving the database.
  const files = {
    async put(name, bytes) {
      safe(name);
      if (dir) return fs.writeFile(path.join(dir, name), bytes, { mode: 0o600, flag: 'wx' });
      await sql`insert into portal.files (name, bytes) values (${name}, decode(${Buffer.from(bytes).toString('base64')}, 'base64'))`;
    },
    async get(name) {
      safe(name);
      const onDisk = dir && await fs.readFile(path.join(dir, name)).catch(e => { if (e.code !== 'ENOENT') throw e; });
      if (onDisk) return `data:${type(name)};base64,${onDisk.toString('base64')}`;
      const [row] = await sql`select replace(encode(bytes, 'base64'), chr(10), '') as b from portal.files where name = ${name}`;
      if (!row) throw new Error('Screenshot not found: ' + name);
      return `data:${type(name)};base64,${row.b}`;
    }
  };
  const sendMail = RESEND_API_KEY && MAIL_FROM ? async m => {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: MAIL_FROM, to: [m.to], subject: m.subject, text: m.body })
    });
    if (!r.ok) throw new Error('Mail service said ' + r.status);
  } : null;
  return { sql, dir, env: { crypto, secret: PORTAL_SECRET, siteUrl: SITE_URL, leadEmail: LEAD_EMAIL, leadPass: LEAD_PASS, store: { ...pgStore(begin), ping: () => sql`select 1` }, files, sendMail } };
}
