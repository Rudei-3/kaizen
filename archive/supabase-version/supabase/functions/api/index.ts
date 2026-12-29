// The portal's only public entry point. It connects the rules in core.js to Supabase.
import postgres from 'npm:postgres@3.4.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './core.js';
import { pgStore } from './store.js';
import { crypto } from './crypto.js';

const need = (k: string) => { const v = Deno.env.get(k); if (!v) throw new Error(`Missing secret: ${k}`); return v; };
const adminKey = () => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || need('SUPABASE_SERVICE_ROLE_KEY'); } catch { return need('SUPABASE_SERVICE_ROLE_KEY'); } };

const sql = postgres(need('SUPABASE_DB_URL'), { prepare: false, max: 2, idle_timeout: 20 });
const bucket = () => createClient(need('SUPABASE_URL'), adminKey(), { auth: { persistSession: false } }).storage.from('proofs');
const mailKey = Deno.env.get('RESEND_API_KEY'), mailFrom = Deno.env.get('MAIL_FROM');

const env = {
  crypto, secret: need('PORTAL_SECRET'), siteUrl: Deno.env.get('SITE_URL') || '',
  leadEmail: Deno.env.get('LEAD_EMAIL'), leadPass: Deno.env.get('LEAD_PASS'),
  store: pgStore((fn: any) => sql.begin((tx: any) => fn((text: string, params: any[] = []) => tx.unsafe(text, params)))),
  files: {
    async put(path: string, bytes: Uint8Array, type: string) {
      const { error } = await bucket().upload(path, bytes, { contentType: type });
      if (error) throw error;
    },
    async get(path: string) {
      const { data, error } = await bucket().download(path);
      if (error) throw error;
      const bytes = new Uint8Array(await data.arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return `data:${data.type};base64,${btoa(text)}`;
    }
  },
  sendMail: mailKey && mailFrom ? async (m: any) => {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${mailKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: mailFrom, to: [m.to], subject: m.subject, text: m.body })
    });
    if (!r.ok) throw new Error(`Mail service said ${r.status}`);
  } : null
};

// Any site may call this: access depends on the signed token in the body, never on cookies.
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return new Response('{"ok":false,"error":"Use the portal page."}', { status: 405, headers });
  if (Number(req.headers.get('content-length')) > 12e6) return new Response('{"ok":false,"error":"That upload is too large."}', { status: 413, headers });
  let body;
  try { body = await req.json(); } catch { return new Response('{"ok":false,"error":"Unreadable request."}', { status: 400, headers }); }
  return new Response(JSON.stringify(await handle(body, env)), { headers });
});
