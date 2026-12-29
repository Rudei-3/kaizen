// Creates or updates the tables in the database at DATABASE_URL. Safe to run again.
import postgres from 'postgres';
import { migrate } from './migrate.js';
import { cleanUrl } from './env.js';
if (!process.env.DATABASE_URL) { console.error('Missing setting: DATABASE_URL'); process.exit(1); }
const sql = postgres(cleanUrl(process.env.DATABASE_URL), { max: 1, prepare: false, onnotice() {} });
await migrate(sql);
console.log('Database is ready:', (await sql`select count(*)::int as n from public.portal_migrations`)[0].n, 'updates applied in total');
await sql.end();
