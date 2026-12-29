// Copies everything from the old hosted database into this server's own. Started by deploy/move-in.sh, which passes the old address on stdin.
// It all happens in one transaction: either every table arrives and matches, or nothing changes.
import postgres from 'postgres';
import { cleanUrl } from './env.js';

let address = ''; for await (const c of process.stdin) address += c;
const options = { max: 1, onnotice() {}, connect_timeout: 20, prepare: false, connection: { TimeZone: 'UTC' } };
const old = postgres(cleanUrl(address.trim()), options);
const here = postgres({ ...options, host: '/var/run/postgresql', database: 'kaizen_portal', username: 'kaizen' });
const stop = m => { throw Object.assign(new Error(m), { plain: true }); };
const updates = async q => (await q`select name from public.portal_migrations order by name`).map(r => r.name).join(', ');
const names = async q => (await q`select table_name as t from information_schema.tables where table_schema = 'portal' order by 1`).map(r => r.t);
const order = t => t === 'files' ? 'name collate "C"' : 'rid';
const print = async (q, t) => (await q.unsafe(`select count(*)::int as n, coalesce(md5(string_agg(md5(x::text), '' order by ${order(t)})), '') as sum from portal.${t} x`))[0];

try {
  await old.begin('isolation level repeatable read read only', async from => here.begin(async to => {
    if (await updates(from) !== await updates(to)) stop('The two portals are on different versions. Put the same code on both, then try again.');
    const tables = await names(to);
    if (String(tables) !== String(await names(from))) stop('The two databases have different tables.');
    if (!process.argv.includes('--replace')) {
      const [{ n }] = await to`select (select count(*) from portal.ambassadors)::int + (select count(*) from portal.registrations)::int as n`;
      if (n) stop('This server already has ambassadors or registrations. To replace them with the old site\'s data, add --replace.');
    }
    await to.unsafe('truncate ' + tables.map(t => 'portal.' + t).join(', '));
    for (const t of tables) {
      const put = rows => to.unsafe(`insert into portal.${t} ${t === 'files' ? '' : 'overriding system value '}select * from jsonb_populate_recordset(null::portal.${t}, $1::text::jsonb)`, [JSON.stringify(rows)]);
      // Screenshots travel one at a time to keep memory low.
      for await (const rows of from.unsafe(`select to_jsonb(x) as r from portal.${t} x order by ${order(t)}`).cursor(t === 'files' ? 1 : 500)) await put(rows.map(x => x.r));
      if (t !== 'files') await to.unsafe(`select setval(pg_get_serial_sequence('portal.${t}', 'rid'), coalesce(max(rid), 0) + 1, false) from portal.${t}`);
      const a = await print(from, t), b = await print(to, t);
      if (a.n !== b.n || a.sum !== b.sum) stop(`The copy of ${t} does not match.`);
      console.log(`    ${t.padEnd(14)} ${String(b.n).padStart(6)} copied and matching`);
    }
  }));
} catch (e) {
  console.error('\nNothing was changed. ' + (e.plain ? e.message : 'Reason: ' + (e.code || '') + ' ' + e.message)); process.exitCode = 1;
} finally { await Promise.all([old.end({ timeout: 5 }), here.end({ timeout: 5 })]); }
