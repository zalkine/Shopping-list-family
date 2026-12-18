-- WhatsApp bot: which phone numbers belong to which family member.
-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.

-- Phone numbers are stored as digits only, in international form without "+",
-- exactly as WhatsApp sends them (Israel: 972501234567).
create table public.family_phones (
  phone        text primary key check (phone ~ '^[0-9]{8,15}$'),
  family_id    uuid not null references public.families on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 50),
  user_id      uuid references auth.users on delete set null,
  created_at   timestamptz not null default now()
);
create index on public.family_phones (family_id);

alter table public.family_phones enable row level security;

create policy "members see family phones" on public.family_phones
  for select to authenticated using (family_id = public.my_family_id());

-- Admins manage every number; other members can add or remove only their own.
create policy "add family phone" on public.family_phones
  for insert to authenticated
  with check (
    family_id = public.my_family_id()
    and (public.is_family_admin(family_id) or user_id = auth.uid())
  );
create policy "remove family phone" on public.family_phones
  for delete to authenticated
  using (
    family_id = public.my_family_id()
    and (public.is_family_admin(family_id) or user_id = auth.uid())
  );

-- WhatsApp may deliver the same message twice; the bot records ids it has handled.
-- No policies: only the bot (service role) can use this table.
create table public.whatsapp_messages (
  id          text primary key,
  received_at timestamptz not null default now()
);
alter table public.whatsapp_messages enable row level security;
