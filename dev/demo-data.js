// Made-up people for the preview. `p` is a portal, `shot(label)` returns a sample screenshot as a data URL.
export async function seedDemo(p, shot) {
  p.env.passcode = 'KAIZEN27'; // one easy passcode, demo only
  const DAY = 864e5, real = Date.now();
  const back = d => { p.state.now = real - d * DAY; };
  back(0);
  const lead = await p.start();
  const people = [['Riya Sen', 'Miranda House'], ['Dev Rao', 'Hansraj College'], ['Aman Gill', 'NSUT'], ['Sara Khan', 'Jamia Millia Islamia'], ['Ishaan Roy', 'IGDTUW'], ['Meher Bedi', 'Gargi College'], ['Kabir Jain', 'Ramjas College']];
  const ambs = [];
  for (const [i, [name, college]] of people.entries()) {
    await p.clearLimits(); back(16);
    await p.call('apply', { name, college, year: '2nd year', phone: '10000000' + (10 + i), email: `amb${i + 1}@example.com`, instagram: 'kaizen_demo_' + (i + 1), followers: 300 + i * 210, why: 'I run events for our society and know most of the first-years.' });
    const r = await p.call('decide', { id: 'APP-1', accept: true }, lead);
    back(0);
    ambs.push({ ...r, token: await p.signIn(r.code, 'KAIZEN27') });
  }
  await p.call('saveMember', { name: 'Demo Reviewer', email: 'reviewer@example.com', role: 'Reviewer' }, lead);
  const colleges = ['Miranda House', 'Hansraj College', 'Kirori Mal College', 'NSUT', 'Amity University', 'DTU', 'Gargi College'];
  const rows = []; const weight = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 5];
  for (let i = 0; i < 90; i++) {
    if (i % 7 === 0) { back(13 - i / 7); await p.call('importRegs', { competition: 'Social Sawaal Quiz', rows: rows.length ? rows : [{ name: 'Student 0', email: 's0@example.org' }] }, lead); }
    rows.push({ name: 'Student ' + i, email: `s${i}@example.org`, college: colleges[i % 7], code: i % 4 === 3 ? '' : ambs[weight[i * 5 % 13]].code });
  }
  back(0);
  await p.call('importRegs', { competition: 'Social Sawaal Quiz', rows: [...rows, { name: 'Student 91', email: 's91@example.org', code: 'KZ-RYIA01' }, { name: 'Aman Gill', email: 'amb3@example.com', code: ambs[2].code }] }, lead);
  const today = p.today(), mon = p.monday(today), sun = new Date(Date.parse(mon) + 6 * DAY).toISOString().slice(0, 10);
  await p.call('saveTask', { title: 'Put up two posters', type: 'CUSTOM', points: 8, brief: 'Pin the Kaizen poster on two noticeboards and send a photo.', weekly: true, opens: mon, due: sun }, lead);
  await p.call('saveTask', { title: 'Get one team to register', type: 'CUSTOM', points: 6, brief: 'Tell us the team name. Their registration points come on top.', weekly: true, opens: mon, due: sun }, lead);
  await p.call('saveKit', { title: 'Invite caption', kind: 'Caption', caption: "Kaizen '27 is coming to IIT Delhi. Register on Unstop and enter {CODE}." }, lead);
  await p.call('saveKit', { title: 'What to tell people', kind: 'Event list', caption: 'Social Sawaal Quiz and more. Anyone who registers should enter {CODE}.' }, lead);
  await p.call('saveKit', { title: 'Story text', kind: 'Caption', caption: 'Quiz, MUN and more at Kaizen. Use my code {CODE} on Unstop!' }, lead);
  await p.call('saveKit', { title: 'Message for college groups', kind: 'Caption', caption: "Hi all! Registrations for Kaizen '27, the social fest of NSS IIT Delhi, are open on Unstop. Please enter {CODE} when you sign up." }, lead);
  await p.call('notice', { text: 'New weekly tasks are up. Finish both for the bonus.' }, lead);
  back(3); await p.call('submit', { taskId: 'T3', link: 'https://www.instagram.com/reel/DEMO1/' }, ambs[1].token);
  back(0); await p.call('submit', { taskId: 'T1', image: await shot('Story'), note: 'Posted at 6 pm.\nTagged @kaizen.iitd and added the Unstop link.' }, ambs[0].token); await p.call('submit', { taskId: 'T1', image: await shot('Story') }, ambs[3].token);
  await p.call('submit', { taskId: 'T4', image: await shot('First-years 2026'), note: 'First-years 2026, 412 members' }, ambs[2].token);
  await p.call('claim', { email: 's3@example.org', competition: 'Social Sawaal Quiz' }, ambs[4].token);
  await p.call('apply', { name: 'Tara Bose', college: 'Kirori Mal College', year: '1st year', phone: '1000000099', email: 'tara@example.com', instagram: 'kaizen_demo_8', followers: 1240, why: 'I manage our NSS unit page and can reach every department group.' });
  p.state.now = null; await p.clearLimits();
}
