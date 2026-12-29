// Shared by the test files. npm test runs the real rules and SQL on a throwaway Postgres.
import assert from 'node:assert/strict';
import { makePortal } from '../portal.js';
export const PNG = s => 'data:image/png;base64,' + Buffer.from('img' + s).toString('base64');
export const no = (fn, re) => assert.rejects(fn, e => re.test(e.message) || assert.fail('got: ' + e.message));

export async function world() {
  const p = await makePortal(); p.at('2026-12-28 10:00:00'); // a Monday
  const lead = await p.start();
  const join = async (name, i) => {
    await p.call('apply', { name, college: 'College ' + i, year: '2', phone: '+91 98765 0000' + i, email: `a${i}@x.in`, instagram: '@amb' + i, followers: 100, why: 'x' });
    const app = (await p.call('team', {}, lead)).ambs.find(a => a.status === 'Applied');
    const r = await p.call('decide', { id: app.id, accept: true }, lead);
    return { ...r, token: await p.signIn(r.code, p.passFor(`a${i}@x.in`)) };
  };
  const riya = await join('Riya Sen', 1), dev = await join('Dev Rao', 2);
  await p.call('saveMember', { email: 'rev@x.in', name: 'Rev', role: 'Reviewer' }, lead);
  const rev = await p.signIn('rev@x.in', p.passFor('rev@x.in'));
  const pts = async who => (await p.call('me', {}, who.token)).me.points;
  const imp = rows => p.call('importRegs', { competition: 'Quiz', rows }, lead);
  return { p, lead, rev, riya, dev, pts, imp, queue: async () => (await p.call('team', {}, lead)).queue };
}
