// npm run dev     The portal on this computer with made-up people. Nothing is kept after you stop it.
import { createApp } from '../server/app.js';
import { makePortal } from './portal.js';
import { seedDemo } from './demo-data.js';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8Dwn4EIAAAe9gH9Vn0cJAAAAABJRU5ErkJggg==';
const p = await makePortal();
p.env.sendMail = null; // same as a new install
await seedDemo(p, label => (label === 'Story' ? PNG : PNG.replace('9gH9', '9gH8')));

p.env.store.ping = async () => {};
createApp(p.env).listen(4327, '127.0.0.1', () => console.log(`Preview: http://localhost:4327  (made-up data, passcode KAIZEN27)
Team lead: lead@example.com   Reviewer: reviewer@example.com   Ambassador: KZ-DEV02`));
