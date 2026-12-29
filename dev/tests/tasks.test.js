import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG, no, world } from './world.js';

test('story: screenshot needed, one a day, next day opens, rejection frees the slot', async () => {
  const { p, rev, riya, pts, queue } = await world();
  await no(async () => p.call('submit', { taskId: 'T1' }, riya.token), /screenshot/);
  await p.call('submit', { taskId: 'T1', image: PNG(1) }, riya.token);
  await no(async () => p.call('submit', { taskId: 'T1', image: PNG(2) }, riya.token), /limit/);
  await no(async () => p.call('review', { id: (await queue())[0].id }, rev), /reason/);
  await p.call('review', { id: (await queue())[0].id, reason: 'No tag' }, rev);
  await p.call('submit', { taskId: 'T1', image: PNG(1) }, riya.token);
  assert.equal((await p.call('proof', { id: (await queue())[0].id }, rev)).image, PNG(1));
  await p.call('review', { id: (await queue())[0].id, approve: true }, rev); assert.equal(await pts(riya), 3);
  p.at('2026-12-29 00:05:00'); await p.call('submit', { taskId: 'T1', image: PNG(3) }, riya.token);
});

test('same proof from two people is flagged; twice from one person is refused', async () => {
  const { p, riya, dev, queue } = await world(), link = 'https://www.instagram.com/p/ABC123/';
  await p.call('submit', { taskId: 'T2', link }, riya.token);
  await no(async () => p.call('submit', { taskId: 'T2', link: 'https://instagram.com/reel/ABC123?igsh=1' }, riya.token), /already sent/);
  await no(async () => p.call('submit', { taskId: 'T2', link: 'https://www.instagram.com/someone/' }, riya.token), /post or reel/);
  await no(async () => p.call('submit', { taskId: 'T2', link: 'javascript:alert(1)' }, riya.token), /https/);
  await p.call('submit', { taskId: 'T2', link: link + '?x=1' }, dev.token);
  await p.call('submit', { taskId: 'T1', image: PNG(1) }, riya.token); await p.call('submit', { taskId: 'T1', image: PNG(1) }, dev.token);
  assert.equal((await queue()).filter(x => x.flag).length, 2);
});

test('original reels need two different reviewers and take the average', async () => {
  const { p, lead, rev, riya, pts, queue } = await world();
  await p.call('submit', { taskId: 'T3', link: 'https://www.instagram.com/reel/R1/' }, riya.token); const id = (await queue())[0].id;
  await no(async () => p.call('review', { id, approve: true, score: 40 }, rev), /between/);
  await p.call('review', { id, approve: true, score: 16 }, rev); assert.equal(await pts(riya), 0);
  await no(async () => p.call('review', { id, approve: true, score: 25 }, rev), /different reviewer/);
  await p.call('review', { id, approve: true, score: 24 }, lead); assert.equal(await pts(riya), 20);
  await p.call('reopen', { id }, lead); assert.equal(await pts(riya), 0);
});

test('weekly bonus arrives with the last weekly task and leaves on reopen', async () => {
  const { p, lead, riya, pts, queue } = await world();
  const t = { type: 'CUSTOM', points: 6, weekly: true, opens: '2026-12-28', due: '2027-01-03' };
  await p.call('saveTask', { ...t, title: 'One' }, lead); await p.call('saveTask', { ...t, title: 'Two' }, lead);
  await p.call('submit', { taskId: 'T6', note: 'done' }, riya.token); await p.call('submit', { taskId: 'T7', note: 'done' }, riya.token);
  const [a, b] = await queue();
  await p.call('review', { id: a.id, approve: true }, lead); assert.equal(await pts(riya), 6);
  await p.call('review', { id: b.id, approve: true }, lead); assert.equal(await pts(riya), 22);
  await p.call('reopen', { id: b.id }, lead); assert.equal(await pts(riya), 6);
  p.at('2027-01-04 09:00:00'); await no(async () => p.call('submit', { taskId: 'T6', note: 'late' }, riya.token), /closed/);
});

test('bulk pass skips the spot-check sample', async () => {
  const { p, lead, riya, dev, pts, queue } = await world(), T4 = i => ({ taskId: 'T4', image: PNG(i), note: 'Group, 200' });
  await p.call('saveSettings', { values: { SPOT_PCT: 100 } }, lead); await p.call('submit', T4(1), riya.token);
  await p.call('saveSettings', { values: { SPOT_PCT: 0 } }, lead); await p.call('submit', T4(2), dev.token);
  assert.equal((await p.call('passGroups', {}, lead)).count, 1); assert.equal(await pts(dev), 2); assert.equal((await queue()).length, 1);
});
