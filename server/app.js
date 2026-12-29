// The web server: one page with its pictures and fonts, and one API address. nginx sits in front and handles HTTPS.
import http from 'node:http';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { apiHandler, HEADERS } from './api.js';

const page = new URL('../web/index.html', import.meta.url);

const TYPES = { woff2: 'font/woff2', webp: 'image/webp' }, dir = new URL('../web/a/', import.meta.url);
// Read once at start. Only these exact names are ever served.
const files = new Map(fs.readdirSync(dir).filter(f => TYPES[f.split('.').pop()]).map(f => ['/a/' + f, { type: TYPES[f.split('.').pop()], body: fs.readFileSync(new URL(f, dir)) }]));
let home = { at: 0 };
function getPage() {
  const at = fs.statSync(page).mtimeMs;
  if (at !== home.at) { const body = fs.readFileSync(page); home = { at, body, gz: zlib.gzipSync(body, { level: 9 }), tag: '"' + createHash('sha256').update(body).digest('hex').slice(0, 16) + '"' }; }
  return home;
}

export const createApp = (env, api = apiHandler(env)) => http.createServer(async (req, res) => {
  const send = (status, type, body, extra) => { res.writeHead(status, { ...HEADERS, 'Content-Type': type, ...extra }); res.end(req.method === 'HEAD' ? undefined : body); };
  const zips = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const refuse = (status, error) => send(status, 'application/json', JSON.stringify({ ok: false, error }), { Connection: 'close' });
  try {
    const path = req.url.split('?')[0];
    if (path === '/api') return await api(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return refuse(405, 'Use the portal page.');
    if (path === '/health') { await env.store.ping(); return send(200, 'text/plain', 'ok'); }
    if (path === '/') {
      const p = getPage(), head = { 'Cache-Control': 'no-cache', ETag: p.tag, Vary: 'Accept-Encoding' };
      if ((req.headers['if-none-match'] || '').includes(p.tag)) { res.writeHead(304, { ...HEADERS, ...head }); return res.end(); }
      return zips ? send(200, 'text/html; charset=utf-8', p.gz, { ...head, 'Content-Encoding': 'gzip' }) : send(200, 'text/html; charset=utf-8', p.body, head);
    }
    const file = files.get(path);
    if (file) return send(200, file.type, file.body, { 'Cache-Control': 'public, max-age=2592000' });
    if (path === '/robots.txt') return send(200, 'text/plain', 'User-agent: *\nAllow: /\n');
    return send(302, 'text/plain', '', { Location: '/' });
  } catch (e) {
    console.error(e && e.stack || e);
    if (!res.headersSent) refuse(500, 'Something went wrong on our side. Try again in a minute.'); else res.destroy();
  }
});
