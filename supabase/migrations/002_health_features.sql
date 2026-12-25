create table health_entries(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('water','sleep','steps','weight','heart','mood')), value numeric not null check (value >= 0 and value <= 100000), recorded_at timestamptz not null default now());
create index on health_entries(user_id, recorded_at);
create table reminders(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80), kind text not null check (kind in ('medicine','water','appointment','other')),
  repeat text not null check (repeat in ('once','hourly','daily','weekly')), next_at timestamptz not null, active boolean not null default true);
create index on reminders(next_at) where active;
create table documents(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  name text not null, category text not null check (category in ('Reports','Prescriptions','Bills','Insurance','Other')),
  path text not null unique, size bigint not null, created_at timestamptz not null default now());

alter table health_entries enable row level security;
create policy own_rows on health_entries for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table reminders enable row level security;
create policy own_rows on reminders for all using (auth.uid()=user_id) with check (auth.uid()=user_id);
alter table documents enable row level security;
create policy own_rows on documents for all using (auth.uid()=user_id) with check (auth.uid()=user_id and split_part(path,'/',1)=auth.uid()::text);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('vault','vault',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp']);
create policy vault_own_files on storage.objects for all to authenticated
  using (bucket_id='vault' and (storage.foldername(name))[1]=auth.uid()::text)
  with check (bucket_id='vault' and (storage.foldername(name))[1]=auth.uid()::text);
