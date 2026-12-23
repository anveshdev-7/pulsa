# Pulsa
1. `npm install`, then copy `.env.example` to `.env` and fill it in.
2. Supabase: run `supabase/migrations/001_init.sql` in the SQL editor. Under Authentication, enable Email and Google, and add your site URL to the redirect URLs.
3. `npm test`, then `npm i -g vercel && npm run dev` (this serves /api too).
4. Deploy: `vercel`, add the same variables in Project Settings, then `vercel --prod`.
5. VAPID keys: `npx web-push generate-vapid-keys`, then set both keys and `VAPID_SUBJECT=mailto:you@example.com`.

## Not built yet
Timed reminders (they need a scheduler and a reminders table).
