-- Diamond Ledger: tables + policies
-- Run this in Supabase SQL Editor.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  email text unique not null,
  avatar_url text,
  created_at timestamptz default now()
);

create table if not exists public.direct_chats (
  id uuid primary key default gen_random_uuid(),
  pair_key text unique not null,
  created_by uuid references public.profiles(id) on delete set null,
  last_message text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.chat_members (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.direct_chats(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz default now(),
  unique(chat_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.direct_chats(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid references public.profiles(id) on delete cascade,
  content text,
  photo_url text,
  audio_note boolean default false,
  created_at timestamptz default now()
);

alter table public.profiles enable row level security;
alter table public.direct_chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;

drop policy if exists "profiles read all" on public.profiles;
create policy "profiles read all" on public.profiles
for select to anon, authenticated
using (true);

drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles
for insert to authenticated
with check (auth.uid() = id);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "chat members read own" on public.chat_members;
create policy "chat members read own" on public.chat_members
for select to authenticated
using (user_id = auth.uid());

drop policy if exists "chat members insert auth" on public.chat_members;
create policy "chat members insert auth" on public.chat_members
for insert to authenticated
with check (auth.uid() is not null);

drop policy if exists "direct chats read own" on public.direct_chats;
create policy "direct chats read own" on public.direct_chats
for select to authenticated
using (
  exists (
    select 1 from public.chat_members cm
    where cm.chat_id = direct_chats.id and cm.user_id = auth.uid()
  )
);

drop policy if exists "direct chats insert own" on public.direct_chats;
create policy "direct chats insert own" on public.direct_chats
for insert to authenticated
with check (created_by = auth.uid());

drop policy if exists "direct chats update own" on public.direct_chats;
create policy "direct chats update own" on public.direct_chats
for update to authenticated
using (
  exists (
    select 1 from public.chat_members cm
    where cm.chat_id = direct_chats.id and cm.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.chat_members cm
    where cm.chat_id = direct_chats.id and cm.user_id = auth.uid()
  )
);

drop policy if exists "messages read own chats" on public.messages;
create policy "messages read own chats" on public.messages
for select to authenticated
using (
  exists (
    select 1 from public.chat_members cm
    where cm.chat_id = messages.chat_id and cm.user_id = auth.uid()
  )
);

drop policy if exists "messages insert own chats" on public.messages;
create policy "messages insert own chats" on public.messages
for insert to authenticated
with check (
  sender_id = auth.uid()
  and exists (
    select 1 from public.chat_members cm
    where cm.chat_id = messages.chat_id and cm.user_id = auth.uid()
  )
);

insert into storage.buckets (id, name, public)
values ('chat-media', 'chat-media', true)
on conflict (id) do nothing;

drop policy if exists "chat media public read" on storage.objects;
create policy "chat media public read" on storage.objects
for select to public
using (bucket_id = 'chat-media');

drop policy if exists "chat media auth upload" on storage.objects;
create policy "chat media auth upload" on storage.objects
for insert to authenticated
with check (bucket_id = 'chat-media');

-- Optional:
-- turn on Realtime for direct_chats and messages in Supabase UI.
