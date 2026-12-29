// The real rules and the real SQL, on a throwaway Postgres (PGlite) inside this process.
import { PGlite } from '@electric-sql/pglite';
import { handle, monday_, stamp_ } from '../server/core.js';
import { pgStore } from '../server/store.js';
import { migrations } from '../server/migrate.js';
import { crypto } from '../server/crypto.js';

const MIGRATIONS = migrations().map(m => m.sql).join('\n');
let pg;

/** Each call wipes the throwaway database and starts again. */
export async function makePortal() {
  pg ??= await PGlite.create();
  await pg.exec('drop schema if exists portal cascade;' + MIGRATIONS);
  const state = { now: null, mailFails: false }, mails = [], stored = {};
  const env = {
    crypto, secret: 'test-secret', siteUrl: 'http://localhost:4327/', leadEmail: 'Lead@example.com', leadPass: 'KAIZEN27',
    now: () => state.now ?? Date.now(),
    store: pgStore(fn => pg.transaction(tx => fn(async (text, params) => (await tx.query(text, params)).rows))),
    files: { async put(path, bytes, type) { if (state.filesFail) throw new Error('storage down'); stored[path] = `data:${type};base64,${Buffer.from(bytes).toString('base64')}`; }, async get(path) { return stored[path]; } },
    async sendMail(m) { if (state.mailFails) throw new Error('quota'); mails.push(m); }
  };
  const p = {
    env, pg, state, mails, stored, monday: monday_, today: () => stamp_(env.now()).slice(0, 10),
    raw: (fn, args, token) => handle(JSON.parse(JSON.stringify({ fn, args, token })), env),
    async call(fn, args, token) { const r = await p.raw(fn, args, token); if (!r.ok) throw new Error(r.error); return JSON.parse(JSON.stringify(r.data)); },
    at(s) { state.now = new Date(s.replace(' ', 'T') + '+05:30').getTime(); },
    passFor: to => /passcode(?: is|:) ([A-Z0-9]{8})/i.exec(mails.filter(m => m.to === to).pop().body)[1],
    clearLimits: () => pg.query('delete from portal.limits'),
    async signIn(login, pass) { await p.clearLimits(); return (await p.call('login', { login, pass })).token; },
    start: () => p.signIn('lead@example.com', 'KAIZEN27')
  };
  return p;
}
