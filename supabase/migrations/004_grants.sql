-- Lets the app reach its tables. Row level security still limits each user to their own rows.
-- Safe to run more than once.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on
  public.profiles, public.conversations, public.messages, public.push_subscriptions,
  public.emergency_contacts, public.health_entries, public.reminders, public.documents
to authenticated, service_role;
