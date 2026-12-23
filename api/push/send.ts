import webpush from 'web-push';
import { auth } from '../_lib.js';
// Alerts only the caller's opted-in contacts. The body NEVER carries health details.
export default async function handler(req: any, res: any) {
  const s = await auth(req, res);
  if (!s) return;
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VITE_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
    const { data: me } = await s.db.from('profiles').select('display_name').eq('user_id', s.user.id).maybeSingle();
    const name = (me?.display_name ?? '').replace(/[^\p{L}\p{M} '-]/gu, '').slice(0, 40) || 'your contact';
    const { data: contacts } = await s.db.from('emergency_contacts').select('contact_user_id').eq('user_id', s.user.id).eq('alerts_enabled', true);
    const { data: subs } = await s.db.from('push_subscriptions').select('subscription').in('user_id', (contacts ?? []).map((c) => c.contact_user_id));
    const sent = await Promise.allSettled((subs ?? []).map((x) => webpush.sendNotification(x.subscription, `Pulsa: please check on ${name}.`)));
    res.json({ sent: sent.filter((x) => x.status === 'fulfilled').length });
  } catch { res.status(500).json({ error: 'Alert failed.' }); }
}
