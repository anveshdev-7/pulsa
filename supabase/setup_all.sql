-- Run the whole file. Safe to run again: it keeps existing data.
create table if not exists profiles(user_id uuid primary key references auth.users on delete cascade, display_name text);
create table if not exists conversations(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, title text, created_at timestamptz default now());
create table if not exists messages(id uuid primary key default gen_random_uuid(), conversation_id uuid not null references conversations on delete cascade, user_id uuid not null references auth.users on delete cascade, role text not null check (role in ('user','assistant')), content text not null, emergency boolean not null default false, created_at timestamptz default now());
create table if not exists push_subscriptions(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, subscription jsonb not null);
create table if not exists emergency_contacts(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, name text not null, contact_user_id uuid references auth.users, alerts_enabled boolean not null default false);
alter table profiles enable row level security;
drop policy if exists own_rows on profiles;
create policy own_rows on profiles for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table conversations enable row level security;
drop policy if exists own_rows on conversations;
create policy own_rows on conversations for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table push_subscriptions enable row level security;
drop policy if exists own_rows on push_subscriptions;
create policy own_rows on push_subscriptions for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table emergency_contacts enable row level security;
drop policy if exists own_rows on emergency_contacts;
create policy own_rows on emergency_contacts for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table messages enable row level security;
drop policy if exists own_rows on messages;
create policy own_rows on messages for all using (auth.uid()=user_id)
with check (auth.uid()=user_id and exists(select 1 from conversations c where c.id=conversation_id and c.user_id=auth.uid()));

create table if not exists health_entries(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('water','sleep','steps','weight','heart','mood')), value numeric not null check (value >= 0 and value <= 100000), recorded_at timestamptz not null default now());
create index if not exists health_entries_user_id_idx on health_entries(user_id, recorded_at);
create table if not exists reminders(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80), kind text not null check (kind in ('medicine','water','appointment','other')),
  repeat text not null check (repeat in ('once','hourly','daily','weekly')), next_at timestamptz not null, active boolean not null default true);
create index if not exists reminders_next_at_idx on reminders(next_at) where active;
create table if not exists documents(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  name text not null, category text not null check (category in ('Reports','Prescriptions','Bills','Insurance','Other')),
  path text not null unique, size bigint not null, created_at timestamptz not null default now());

alter table health_entries enable row level security;
drop policy if exists own_rows on health_entries;
create policy own_rows on health_entries for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table reminders enable row level security;
drop policy if exists own_rows on reminders;
create policy own_rows on reminders for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table documents enable row level security;
drop policy if exists own_rows on documents;
create policy own_rows on documents for all using (auth.uid()=user_id) with check (auth.uid()=user_id and split_part(path,'/',1)=auth.uid()::text);


insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('vault','vault',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists vault_own_files on storage.objects;
create policy vault_own_files on storage.objects for all to authenticated
  using (bucket_id='vault' and (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id='vault' and (storage.foldername(name))[1]=auth.uid()::text);
-- Lets the app reach its tables. Row level security still limits each user to their own rows.
-- Safe to run more than once.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on
  public.profiles, public.conversations, public.messages, public.push_subscriptions,
  public.emergency_contacts, public.health_entries, public.reminders, public.documents
to authenticated, service_role;

notify pgrst, 'reload schema';
select t as table_name, has_table_privilege('authenticated','public.'||t,'insert') as app_can_save
from unnest(array['profiles','conversations','messages','push_subscriptions','emergency_contacts','health_entries','reminders','documents']) t;
