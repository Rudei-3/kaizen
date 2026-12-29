// npm run secrets -- you@example.com     Writes supabase/.env once. Keep that file private.
import fs from 'node:fs';
import { randomBytes, randomInt } from 'node:crypto';
const email = process.argv[2], file = new URL('../supabase/.env', import.meta.url);
if (!/^\S+@\S+\.\S+$/.test(email || '')) { console.error('Add your email:  npm run secrets -- you@example.com'); process.exit(1); }
if (fs.existsSync(file)) { console.error('supabase/.env already exists. Replacing PORTAL_SECRET would break every login, so nothing was changed.'); process.exit(1); }
const pass = Array.from({ length: 8 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[randomInt(31)]).join('');
fs.writeFileSync(file, `PORTAL_SECRET=${randomBytes(32).toString('hex')}\nLEAD_EMAIL=${email}\nLEAD_PASS=${pass}\n# The address of your portal page, used in login messages\nSITE_URL=\n# Optional: automatic emails through Resend\n# RESEND_API_KEY=\n# MAIL_FROM=Kaizen <hello@your-domain>\n`);
console.log(`Saved supabase/.env\nYour first login: ${email}   passcode: ${pass}`);
