-- Run AFTER deploying. Replace both placeholders, and set the same CRON_SECRET on Render.
-- Do not commit the real secret: this repo is public.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('pulsa-reminders', '* * * * *', $$
  select net.http_post(url := 'https://YOUR-APP.onrender.com/api/reminders/run',
    headers := '{"Authorization":"Bearer YOUR_CRON_SECRET"}'::jsonb, timeout_milliseconds := 60000);
$$);
