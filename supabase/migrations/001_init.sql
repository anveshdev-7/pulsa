create table profiles(user_id uuid primary key references auth.users on delete cascade, display_name text);
create table conversations(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, title text, created_at timestamptz default now());
create table messages(id uuid primary key default gen_random_uuid(), conversation_id uuid not null references conversations on delete cascade, user_id uuid not null references auth.users on delete cascade, role text not null check (role in ('user','assistant')), content text not null, emergency boolean not null default false, created_at timestamptz default now());
create table push_subscriptions(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, subscription jsonb not null);
create table emergency_contacts(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade, name text not null, contact_user_id uuid references auth.users, alerts_enabled boolean not null default false);
alter table profiles enable row level security;
create policy own_rows on profiles for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table conversations enable row level security;
create policy own_rows on conversations for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table push_subscriptions enable row level security;
create policy own_rows on push_subscriptions for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table emergency_contacts enable row level security;
create policy own_rows on emergency_contacts for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table messages enable row level security;
create policy own_rows on messages for all using (auth.uid()=user_id)
with check (auth.uid()=user_id and exists(select 1 from conversations c where c.id=conversation_id and c.user_id=auth.uid()));
