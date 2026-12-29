// The one API address. The same code answers on your own server and on Vercel.
import zlib from 'node:zlib';
import { handle } from './core.js';

const LIMIT = 12e6;
export const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin' };

export const apiHandler = env => async (req, res) => {
  const send = (status, type, body, extra) => { res.writeHead(status, { ...HEADERS, 'Content-Type': type, ...extra }); res.end(body); };
  const refuse = (status, error) => send(status, 'application/json', JSON.stringify({ ok: false, error }), { Connection: 'close' });
  const zips = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  try {
    if (req.method !== 'POST') return refuse(405, 'Use the portal page.');
    if (Number(req.headers['content-length']) > LIMIT) return refuse(413, 'That upload is too large.');
    const parts = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > LIMIT) return refuse(413, 'That upload is too large.'); parts.push(c); }
    let body; try { body = JSON.parse(Buffer.concat(parts).toString()); } catch { return refuse(400, 'Unreadable request.'); }
    const text = JSON.stringify(await handle(body, env)), head = { 'Cache-Control': 'no-store', Vary: 'Accept-Encoding' };
    if (!zips || text.length < 4000) return send(200, 'application/json', text, head);
    return zlib.gzip(text, { level: 5 }, (e, gz) => e ? send(200, 'application/json', text, head) : send(200, 'application/json', gz, { ...head, 'Content-Encoding': 'gzip' }));
  } catch (e) {
    console.error(e && e.stack || e);
    if (!res.headersSent) refuse(500, 'Something went wrong on our side. Try again in a minute.'); else res.destroy();
  }
};
