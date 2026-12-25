import { timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import webpush from 'web-push';
import { nextRun } from '../../src/schedule.js';

// Called every minute by Supabase Cron (003_reminder_cron.sql). Not a user route: it needs CRON_SECRET.
export default async function handler(req: any, res: any) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ''}`), got = Buffer.from(req.headers.authorization ?? '');
  if (!process.env.CRON_SECRET || req.method !== 'POST' || got.length !== want.length || !timingSafeEqual(got, want)) return res.status(401).end();
  webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VITE_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const { data: due, error } = await db.from('reminders').select('id,user_id,title,repeat,next_at').eq('active', true).lte('next_at', new Date().toISOString()).limit(100);
  if (error) return res.status(500).json({ error: 'Lookup failed.' });
  let sent = 0;
  for (const r of due ?? []) {
    // Claim first, so two overlapping runs never send the same reminder twice.
    const next = nextRun(r.next_at, r.repeat);
    const { data: claimed } = await db.from('reminders').update(next ? { next_at: next } : { active: false })
      .eq('id', r.id).eq('next_at', r.next_at).eq('active', true).select('id');
    if (!claimed?.length) continue;
    const { data: subs } = await db.from('push_subscriptions').select('id,subscription').eq('user_id', r.user_id);
    await Promise.all((subs ?? []).map((s) => webpush.sendNotification(s.subscription, `Reminder: ${r.title}`).then(() => { sent++; },
      async (e) => { if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subscriptions').delete().eq('id', s.id); })));
  }
  res.json({ sent });
}
