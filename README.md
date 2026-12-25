# Pulsa
1. `npm install`, then copy `.env.example` to `.env` and fill it in.
2. Supabase: run `supabase/migrations/001_init.sql` in the SQL editor. Under Authentication, enable Email, and add your site URL to the redirect URLs.
3. `npm test`. Locally, run `npm run dev:api` and `npm run dev` in two terminals.
4. Deploy on Render as a Web Service. Build: `npm install && npm run build`. Start: `npm start`. Add every `.env` variable, then add the Render URL to Supabase Authentication > URL Configuration.
5. VAPID keys: `npx web-push generate-vapid-keys`, then set both keys and `VAPID_SUBJECT=mailto:you@example.com`.

## Dashboard, reminders and vault
1. Run `supabase/migrations/002_health_features.sql` in the SQL editor, then `004_grants.sql`.
2. Add `CRON_SECRET` (any long random string) on Render.
3. After deploying, fill in the placeholders in `003_reminder_cron.sql` and run it in the SQL editor.

## One-step database setup
Run `supabase/setup_all.sql` in the SQL editor of the project in `VITE_SUPABASE_URL`.
