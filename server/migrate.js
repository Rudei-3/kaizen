// Applies each file in migrations/ once, in order. Never edit a file that has already run on the server: add a new one.
import fs from 'node:fs';
const dir = new URL('./migrations/', import.meta.url);
export const migrations = () => fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort().map(name => ({ name, sql: fs.readFileSync(new URL(name, dir), 'utf8') }));

export async function migrate(sql) {
  await sql`create table if not exists public.portal_migrations (name text primary key, ran_at timestamptz not null default now())`;
  for (const m of migrations()) await sql.begin(async tx => {
    await tx`lock table public.portal_migrations`;
    if ((await tx`select 1 from public.portal_migrations where name = ${m.name}`).length) return;
    await tx.unsafe(m.sql);
    await tx`insert into public.portal_migrations (name) values (${m.name})`;
    console.log('Applied', m.name);
  });
}
