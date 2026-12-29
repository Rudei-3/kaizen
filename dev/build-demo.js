// Builds demo-site/index.html: the whole portal in one static page, for looking at only.
// The server code runs inside the visitor's own tab with made-up people. Nothing is saved or sent.
import fs from 'node:fs';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const plain = f => read(f).replace(/^export /gm, '');

function browserPortal(core, seedDemo) {
  // A quick stand-in for real hashing. Fine here because every account in the demo is public.
  const mix = text => { let s = ''; for (let i = 0; i < 32; i++) { let h = 2166136261 ^ (i * 7919); for (let j = 0; j < text.length; j++) h = Math.imul(h ^ text.charCodeAt(j), 16777619); h ^= h >>> 15; s += (h & 255).toString(16).padStart(2, '0'); } return s; };
  const random = n => crypto.getRandomValues(new Uint8Array(n));
  let tables = { Tasks: TASKS }, rid = 100, queue = Promise.resolve(); const files = {}, state = { now: null };
  const env = {
    secret: 'demo', siteUrl: location.href, sendMail: null, leadEmail: 'lead@example.com', leadPass: 'KAIZEN27', now: () => state.now ?? Date.now(),
    crypto: { random, hex: n => [...random(n)].map(b => b.toString(16).padStart(2, '0')).join(''), hmac: (s, k) => mix(k + '|' + s), sha256: b => mix(Array.from(b).join()) },
    files: { async put(path, bytes, type) { let s = ''; for (const b of bytes) s += String.fromCharCode(b); files[path] = 'data:' + type + ';base64,' + btoa(s); }, async get(path) { return files[path]; } },
    store: { transact: (write, work) => queue = queue.catch(() => {}).then(async () => {
      for (const c of await work(tables)) {
        const rows = tables[c.table] = tables[c.table] || [];
        c.update.forEach(u => { rows[rows.findIndex(r => r.rid === u.rid)] = u; });
        c.insert.forEach(n => rows.push({ ...n, rid: ++rid }));
      }
    }) }
  };
  const call = async (fn, args, token) => { const r = await core.handle({ fn, args, token }, env); if (!r.ok) throw new Error(r.error); return r.data; };
  const p = {
    env, state, call, monday: core.monday_, today: () => core.stamp_(env.now()).slice(0, 10), async clearLimits() { tables.Limits = []; },
    async signIn(login, pass) { await p.clearLimits(); return (await call('login', { login, pass })).token; }, start: () => p.signIn('lead@example.com', 'KAIZEN27')
  };
  const ready = seedDemo(p, label => {
    const c = document.createElement('canvas'); c.width = 540; c.height = 960; const g = c.getContext('2d');
    g.fillStyle = '#ffc263'; g.fillRect(0, 0, 540, 960); g.fillStyle = '#2a1c14'; g.font = '700 54px sans-serif'; g.fillText('Sample', 50, 420); g.fillText('screenshot', 50, 490); g.font = '34px sans-serif'; g.fillText(label, 50, 560);
    return c.toDataURL('image/png');
  });
  p.send = async req => { await ready; return JSON.stringify(await core.handle(req, env)); };
  return p;
}

// The starting tasks come from the migration, so the demo can't drift from the real thing.
const tasks = [...read('server/migrations/001_portal.sql').split('insert into portal.tasks')[1].split(';\n')[0].matchAll(/^ {2}\('(\w+)', '([^']*)', '(\w+)', '([^']*)', 'yes'\)/gm)]
  .map(([, id, title, type, brief], i) => ({ rid: i + 1, id, title, type, brief, active: 'yes' }));
if (tasks.length !== 5) throw new Error('Could not read the starting tasks from the migration.');

const safe = s => s.replace(/<\/script/gi, '<\\/script');
const demo = `<style>
#demo{background:#ffc263;color:#2a1c14}#demo .in{display:flex;gap:10px;align-items:center;justify-content:space-between;padding-block:3px;font-size:13px;line-height:1.3}
#demo div div{display:flex;flex:none;gap:4px}#demo button{min-height:30px;padding:0 12px;font-size:13px;border:0;border-radius:99px;background:none;color:#2a1c14;cursor:pointer}#demo button[aria-pressed=true]{background:#2a1c14;color:#fff}@media(max-width:600px){#demo .more{display:none}}
</style>
<div id="demo"><div class="in"><span><b>Demo.</b> <span class="more">Everyone here is made up. Nothing you type is saved or sent.</span></span>
<div><button data-as="KZ-DEV02" aria-pressed="false">Ambassador</button><button data-as="lead@example.com" aria-pressed="false">Admin</button></div></div></div>
<script>
window.DEMO = (() => {
const TASKS = ${JSON.stringify(tasks)};
const core = (() => {
${plain('server/core.js')}
return { handle, monday_, stamp_ };
})();
${plain('dev/demo-data.js')}
return (${browserPortal})(core, seedDemo);
})();
try { delete localStorage.kz27; } catch {}
</script>
`;
let html = read('web/index.html');
const swap = (a, b) => { if (html.split(a).length !== 2) throw new Error('Page changed, cannot find: ' + a); html = html.replace(a, () => b); };
swap('<title>Kaizen ambassadors</title>', '<title>Kaizen ambassadors demo</title>\n<meta name="robots" content="noindex">');
swap('<body>\n', '<body>\n' + safe(demo).replace(/<\\\/script>\n$/, '</script>\n'));
swap("document.addEventListener('click', async e => {", `document.addEventListener('click', async e => {
  const side = e.target.closest('[data-as]');
  if (side) {
    if ($('#dlg').open) $('#dlg').close();
    me = tm = pub = found = imp = null; store.set(await DEMO.signIn(side.dataset.as, 'KAIZEN27'));
    return openSide(kind() === 'a' ? 'mine' : 'overview');
  }`);
swap("function draw() {\n", "function draw() {\n  document.querySelectorAll('[data-as]').forEach(b => b.setAttribute('aria-pressed', kind() === (b.dataset.as.includes('@') ? 't' : 'a')));\n");
swap("Your phone and email are only used to run this program. If you're selected, your name and college appear on the leaderboard.", "This is a demo form. Nobody receives it, so please don't enter real details.");
swap("<h1>Application sent</h1><p>If you're selected, we'll send your code and passcode on WhatsApp or at ${v.email}.</p>", "<h1>That's the form</h1><p>In the real portal the team would now see this application. Open the Admin side to see it, until you reload.</p>");
fs.mkdirSync(new URL('../demo-site/', import.meta.url), { recursive: true });
fs.cpSync(new URL('../web/a/', import.meta.url), new URL('../demo-site/a/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../demo-site/index.html', import.meta.url), html);
fs.writeFileSync(new URL('../demo-site/_headers', import.meta.url), '/*\n  X-Robots-Tag: noindex\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n/a/*\n  Cache-Control: public, max-age=2592000\n');
console.log('Built demo-site/index.html,', Math.round(html.length / 1024), 'KB');
