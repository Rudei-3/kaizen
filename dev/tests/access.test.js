import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG, no, world } from './world.js';

test('access: roles, forged tokens, removal, passcode reset', async () => {
  const { p, lead, rev, riya } = await world();
  await no(async () => p.call('team', {}, riya.token), /can't do that/); await no(async () => p.call('adjust', { id: riya.id, points: 5, note: 'x' }, rev), /can't do that/);
  const t = await p.call('team', {}, rev); assert.equal(t.ambs, undefined); assert.equal(t.settings, undefined);
  await no(async () => p.call('team', {}, lead.replace(/^t\|[^|]+/, 't|other%40x.in')), /sign in/); await no(async () => p.call('team', {}), /sign in/);
  await no(async () => p.call('constructor'), /Unknown/); await no(async () => p.call('setup'), /Unknown/);
  assert.ok(!JSON.stringify(await p.call('home')).match(/KZ27-|a1@x|98765/), 'public page leaks nothing private');
  const old = riya.pass; await p.call('forgot', { login: 'a1@x.in' }); await p.call('forgot', { login: 'nobody@x.in' });
  await p.signIn(riya.code, old); const fresh = p.passFor('a1@x.in'); assert.notEqual(old, fresh);
  await p.signIn(riya.code, fresh); await no(async () => p.signIn(riya.code, old), /don't match/); await no(async () => p.call('me', {}, riya.token), /sign in/);
  const again = await p.signIn(riya.code, fresh); await p.call('status', { id: riya.id, status: 'Removed' }, lead);
  await no(async () => p.call('me', {}, again), /sign in/); assert.equal((await p.call('home')).board.length, 1);
  p.state.now = null; // old limits are cleared by the real clock, so count tries on it too
  await p.clearLimits(); for (let i = 0; i < 8; i++) await no(async () => p.call('login', { login: 'KZ-DEV02', pass: 'x' }), /match/);
  await no(async () => p.call('login', { login: 'kzdev02', pass: 'x' }), /Too many/);
});

const form = { name: 'Asha Nair', college: 'DTU', year: '1', phone: '9000000001', email: 'asha@x.in', instagram: '@asha', followers: 5, why: 'x' };
test('applying gives a working login at once, with no approval and no mail', async () => {
  const { p, lead, riya } = await world(); const before = p.mails.length; p.state.mailFails = true;
  const r = await p.call('apply', form); assert.equal(r.code, 'KZ-ASHA03'); assert.equal(r.mail, undefined); assert.equal(p.mails.length, before);
  assert.equal((await p.call('me', {}, await p.signIn(r.code, r.pass))).me.status, 'Active'); await p.signIn('asha@x.in', r.pass);
  await no(async () => p.call('apply', { ...form, phone: '9000000002' }), /already joined/); await no(async () => p.call('apply', { ...form, email: 'b@x.in' }), /already joined/);
  await p.signIn(riya.code, riya.pass); // a repeat never touches or reveals an existing login
  assert.deepEqual(await p.call('apply', { ...form, email: 'bot@x.in', phone: '9000000003', website: 'x' }), {});
  await p.call('saveSettings', { values: { APPLY_OPEN: 'no' } }, lead); await no(async () => p.call('apply', { ...form, email: 'c@x.in', phone: '9000000004' }), /closed/);
});

test('people who applied before logins were instant can still be let in or turned down', async () => {
  const { p, lead } = await world();
  await p.pg.query("insert into portal.ambassadors (id, name, email, phone, status) values ('APP-1', 'Old One', 'o1@x.in', '9100000001', 'Applied'), ('APP-2', 'Old Two', 'o2@x.in', '9100000002', 'Applied')");
  const r = await p.call('decide', { id: 'APP-1', accept: true }, lead); await p.signIn(r.code, p.passFor('o1@x.in'));
  await p.call('decide', { id: 'APP-2', accept: false }, lead);
  assert.equal((await p.call('team', {}, lead)).ambs.find(a => a.id === 'APP-2').status, 'Rejected');
});

test('failed mail hands the passcode to the lead; a failed request saves nothing', async () => {
  const { p, lead, riya } = await world(); p.state.mailFails = true;
  const f = (await p.call('resetPass', { id: riya.id }, lead)).mail.failed[0]; assert.equal(f.phone, '9876500001'); await p.signIn(riya.code, /Your passcode: (\w+)/.exec(f.body)[1]);
  await no(async () => p.call('saveSettings', { values: { REG: 99, REEL_MIN: 30 } }, lead), /lowest/);
  assert.equal((await p.call('home')).rules.REG, 10);
});

test('formula-like text is stored as text', async () => {
  const { p, lead, imp } = await world(); await imp([{ name: '=IMPORTXML("x")', email: 'h@s.in', phone: '+919999999999', code: '=1' }]);
  assert.equal((await p.call('findRegs', { text: 'h@s.in' }, lead)).regs[0].name, '=IMPORTXML("x")');
});

test('ranks move against last Sunday; ties go to attendance', async () => {
  const { p, lead, riya, dev, imp } = await world();
  await imp([{ name: 'A', email: 'a@s.in', code: riya.code }]); p.at('2027-01-04 09:00:00');
  await p.call('adjust', { id: dev.id, points: 10, note: 'x' }, lead);
  let b = (await p.call('home')).board; assert.equal(b[0].name, 'Riya Sen');
  await p.call('adjust', { id: dev.id, points: 5, note: 'x' }, lead);
  b = (await p.call('home')).board; assert.deepEqual([b[0].name, b[0].move, b[1].move], ['Dev Rao', 1, -1]);
  assert.equal((await p.call('team', {}, lead)).lastWeek[0].name, 'Riya Sen');
});

test('database: append-only log, failed uploads save nothing', async () => {
  const { p, riya, lead } = await world();
  await p.call('adjust', { id: riya.id, points: 5, note: 'x' }, lead);
  await assert.rejects(p.pg.query('update portal.points_log set points = 500'), /append-only/);
  p.state.filesFail = true; const err = console.error; console.error = () => {};
  await no(async () => p.call('submit', { taskId: 'T1', image: PNG(1) }, riya.token), /went wrong/); console.error = err;
  assert.equal((await p.call('team', {}, lead)).queue.length, 0);
});

test('requests arriving together never overlap', async () => {
  const { p, riya, dev } = await world();
  const sent = await Promise.all([1, 2, 3, 4, 5, 6].map(i => p.raw('submit', { taskId: 'T2', link: 'https://www.instagram.com/p/Z' + i }, (i % 2 ? riya : dev).token)));
  assert.equal(sent.filter(r => r.ok).length, 6);
  assert.equal((await p.raw('submit', { taskId: 'T2', link: 'https://www.instagram.com/p/Z9' }, riya.token)).ok, false);
  assert.equal(new Set((await p.pg.query('select id from portal.submissions')).rows.map(r => r.id)).size, 6);
});

test('with no mail service, passcodes go through the lead', async () => {
  const { p, lead, riya } = await world(); p.env.sendMail = null;
  assert.equal((await p.call('resetPass', { id: riya.id }, lead)).mail.failed.length, 1);
  await no(async () => p.call('forgot', { login: riya.code }), /team lead/);
});
