// Reads and saves the tables. `begin(fn)` opens a transaction and gives fn a query(text, params) that returns rows.
import { SCHEMA, NUMERIC } from './core.js';

const snake = c => c.replace(/[A-Z]/g, m => '_' + m.toLowerCase());
const table = name => 'portal.' + name.toLowerCase();
const SNAPSHOT = 'select jsonb_build_object(' + Object.entries(SCHEMA).map(([name, cols]) =>
  `'${name}', (select coalesce(jsonb_agg(jsonb_build_object('rid', rid, ${cols.map(c => `'${c}', ${snake(c)}`).join(', ')}) order by rid), '[]') from ${table(name)})`).join(', ') + ') as data';
const toRow = (cols, o) => Object.fromEntries(cols.map(c => [snake(c), NUMERIC[c] && o[c] === '' ? null : o[c]]));

export const pgStore = begin => ({
  transact: (write, work) => begin(async query => {
    if (write) {
      // One writer at a time, so caps, codes and ranks are always worked out from current data.
      await query("set local lock_timeout = '20s'");
      await query('select pg_advisory_xact_lock(270127)');
    }
    const [{ data }] = await query(SNAPSHOT);
    for (const { table: name, update, insert } of await work(data)) {
      const cols = SCHEMA[name], names = cols.map(snake), t = table(name);
      if (update.length) await query(`update ${t} t set ${names.map(c => `${c} = x.${c}`).join(', ')} from jsonb_populate_recordset(null::${t}, $1::text::jsonb) x where t.rid = x.rid`,
        [JSON.stringify(update.map(o => ({ rid: o.rid, ...toRow(cols, o) })))]);
      if (insert.length) await query(`insert into ${t} (${names.join(', ')}) select ${names.join(', ')} from jsonb_populate_recordset(null::${t}, $1::text::jsonb)`,
        [JSON.stringify(insert.map(o => toRow(cols, o)))]);
    }
    if (write) await query('delete from portal.limits where until < $1::text::double precision', [String(Date.now() - 864e5)]);
  })
});
