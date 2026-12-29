import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG, no, world } from './world.js';

test('codes are issued in order and forgiving to type', async () => {
  const { riya, dev, pts, imp } = await world();
  assert.equal(riya.code, 'KZ-RIYA01'); assert.equal(dev.id, 'KZ27-002');
  await imp([{ name: 'A', email: 'A@s.in ', code: ' kz riya01' }, { name: 'B', email: 'b@s.in', code: 'KZ27-002' }]);
  assert.equal(await pts(riya), 10); assert.equal(await pts(dev), 10);
});

test('import: repeats, duplicates, teams, growth', async () => {
  const { riya, dev, pts, imp } = await world();
  const rows = [
    { name: 'M', email: 'm@s.in', team: 'T9', role: 'Member', code: 'KZ-DEV02' },
    { name: 'L', email: 'l@s.in', team: 'T9', role: 'Team Leader', code: 'KZ-RIYA01' },
    { name: 'S', email: 's@s.in', code: 'KZ-RIYA01' }, { name: 'S', email: 'S@s.in', code: 'KZ-RIYA01' }];
  let r = await imp(rows); assert.equal(r.added, 2); assert.equal(r.duplicates, 1);
  assert.equal(await pts(riya), 25); assert.equal(await pts(dev), 0, 'leader code wins');
  r = await imp(rows); assert.equal(r.added + r.updated, 0); assert.equal(await pts(riya), 25);
  await imp([...rows, { name: 'N', email: 'n@s.in', team: 'T9' }]); assert.equal(await pts(riya), 30);
  assert.equal((await imp(rows.slice(2))).missing, 1);
});

test('self-referral and unknown codes are flagged; a person decides and imports respect it', async () => {
  const { p, lead, riya, dev, pts, imp } = await world();
  const rows = [{ name: 'Me', email: 'a1@x.in', code: riya.code }, { name: 'P', email: 'p@s.in', phone: '09876500001', code: riya.code },
    { name: 'Q', email: 'q@s.in', code: 'KZ-RIAY01' }, { name: 'Z', email: 'z@s.in', code: 'INSTAGRAM' }];
  assert.equal((await imp(rows)).flagged, 4); assert.equal(await pts(riya), 0);
  const flags = (await p.call('team', {}, lead)).flags, q = flags.find(f => f.email === 'q@s.in');
  assert.equal(q.suggest, riya.id); assert.equal(flags.find(f => f.email === 'z@s.in').suggest, '');
  await p.call('resolve', { key: q.key, action: 'credit', ambId: riya.id }, lead); await imp(rows); assert.equal(await pts(riya), 10);
  await p.call('resolve', { key: q.key, action: 'credit', ambId: dev.id }, lead); assert.equal(await pts(riya), 0); assert.equal(await pts(dev), 10);
  await p.call('resolve', { key: q.key, action: 'void' }, lead); await imp(rows); assert.equal(await pts(dev), 0);
});

test('attendance bonus goes on and off', async () => {
  const { p, rev, riya, pts, imp } = await world();
  await imp([{ name: 'A', email: 'a@s.in', code: riya.code }]);
  const key = (await p.call('findRegs', { text: 'a@s.in' }, rev)).regs[0].key;
  await p.call('attend', { key, on: true }, rev); await p.call('attend', { key, on: true }, rev); assert.equal(await pts(riya), 20);
  await p.call('attend', { key, on: false }, rev); assert.equal(await pts(riya), 10);
});

test('claims only work when the code was left empty', async () => {
  const { p, lead, dev, pts, imp } = await world();
  await imp([{ name: 'A', email: 'a@s.in' }, { name: 'B', email: 'b@s.in', code: 'WRONGCODE' }]);
  for (const email of ['a@s.in', 'b@s.in']) await p.call('claim', { email, competition: 'Quiz' }, dev.token);
  const [a, b] = (await p.call('team', {}, lead)).claims;
  await p.call('decideClaim', { id: a.id, accept: true, key: a.matches[0].key }, lead); assert.equal(await pts(dev), 10);
  await no(async () => p.call('decideClaim', { id: b.id, accept: true, key: b.matches[0].key }, lead), /already has a code/);
  await imp([{ name: 'A', email: 'a@s.in' }]); assert.equal(await pts(dev), 10);
});
