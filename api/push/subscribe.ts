import { auth } from '../_lib.js';
export default async function handler(req: any, res: any) {
  const s = await auth(req, res);
  if (!s) return;
  const sub = req.body?.subscription;
  if (!sub?.endpoint?.startsWith('https://')) return res.status(400).json({ error: 'Invalid subscription.' });
  await s.db.from('push_subscriptions').delete().eq('subscription->>endpoint', sub.endpoint);
  const { error } = await s.db.from('push_subscriptions').insert({ user_id: s.user.id, subscription: sub });
  res.status(error ? 500 : 200).json(error ? { error: 'Could not save.' } : { ok: true });
}
