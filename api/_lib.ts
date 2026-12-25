import { createClient } from '@supabase/supabase-js';
// Every route calls this first: no valid Supabase session, no work.
export async function auth(req: any, res: any) {
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const token = req.headers.authorization?.replace('Bearer ', '');
  const user = token ? (await db.auth.getUser(token)).data.user : null;
  if (req.method === 'POST' && user) return { db, user };
  res.status(user ? 405 : 401).json({ error: 'Not allowed.' });
  return null;
}
export async function groq(path: string, body: object | FormData) {
  const form = body instanceof FormData;
  const r = await fetch(`https://api.groq.com/openai/v1/${path}`, {
    method: 'POST', signal: AbortSignal.timeout(25000),
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, ...(form ? {} : { 'Content-Type': 'application/json' }) },
    body: form ? body : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`groq ${r.status}`);
  return r;
}
