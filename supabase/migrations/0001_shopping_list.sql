-- Family app: families, members, invites, shared shopping list.
-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 1 and 100),
  created_at  timestamptz not null default now()
);

create table public.family_members (
  family_id    uuid not null references public.families on delete cascade,
  user_id      uuid not null references auth.users on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 50),
  role         text not null default 'member' check (role in ('admin', 'member')),
  joined_at    timestamptz not null default now(),
  primary key (family_id, user_id),
  unique (user_id) -- one family per person (for now)
);

create table public.lists (
  id         uuid primary key default gen_random_uuid(),
  family_id  uuid not null references public.families on delete cascade,
  name       text not null,
  created_at timestamptz not null default now()
);
create index on public.lists (family_id);

create table public.items (
  id             uuid primary key default gen_random_uuid(),
  list_id        uuid not null references public.lists on delete cascade,
  family_id      uuid not null references public.families on delete cascade,
  name           text not null check (length(trim(name)) between 1 and 200),
  quantity       text check (quantity is null or length(quantity) <= 50),
  note           text check (note is null or length(note) <= 500),
  added_by       uuid references auth.users on delete set null,
  added_by_name  text,
  created_at     timestamptz not null default now(),
  bought_at      timestamptz,
  bought_by      uuid references auth.users on delete set null,
  bought_by_name text
);
create index on public.items (list_id, bought_at);
create index on public.items (family_id);

-- Google emails allowed to join a family. When an invited person signs in
-- for the first time they are added automatically (no extra steps).
create table public.family_invites (
  family_id  uuid not null references public.families on delete cascade,
  email      text not null check (email = lower(trim(email)) and email like '%_@_%'),
  invited_at timestamptz not null default now(),
  primary key (email)
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.my_family_id()
returns uuid language sql stable security definer set search_path = public as $$
  select family_id from public.family_members where user_id = auth.uid()
$$;

create or replace function public.is_family_admin(p_family uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.family_members
    where family_id = p_family and user_id = auth.uid() and role = 'admin'
  )
$$;

-- Fill in family/author on insert and buyer on "bought", so clients can't fake them.
create or replace function public.items_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  if tg_op = 'INSERT' then
    select family_id into new.family_id from public.lists where id = new.list_id;
    if auth.uid() is not null then
      select display_name into v_name from public.family_members
        where user_id = auth.uid() and family_id = new.family_id;
      new.added_by := auth.uid();
      new.added_by_name := v_name;
    end if;
    new.name := trim(new.name);
    new.created_at := now();
    new.bought_at := null;
    new.bought_by := null;
    new.bought_by_name := null;
  else
    -- An item never moves to another list/family, and its author is fixed.
    new.list_id := old.list_id;
    new.family_id := old.family_id;
    new.added_by := old.added_by;
    new.added_by_name := old.added_by_name;
    new.created_at := old.created_at;
    if new.bought_at is not null and old.bought_at is null then
      new.bought_at := now();
      if auth.uid() is not null then
        select display_name into v_name from public.family_members
          where user_id = auth.uid() and family_id = new.family_id;
        new.bought_by := auth.uid();
        new.bought_by_name := v_name;
      end if;
    elsif new.bought_at is null then
      new.bought_by := null;
      new.bought_by_name := null;
    else
      new.bought_at := old.bought_at;
      new.bought_by := old.bought_by;
      new.bought_by_name := old.bought_by_name;
    end if;
  end if;
  return new;
end $$;

create trigger items_before_write
  before insert or update on public.items
  for each row execute function public.items_before_write();

-- ---------------------------------------------------------------------------
-- Row level security: you only ever see your own family's data.
-- ---------------------------------------------------------------------------

alter table public.families       enable row level security;
alter table public.family_members enable row level security;
alter table public.lists          enable row level security;
alter table public.items          enable row level security;
alter table public.family_invites enable row level security;

create policy "members read family" on public.families
  for select to authenticated using (id = public.my_family_id());
create policy "admins rename family" on public.families
  for update to authenticated using (public.is_family_admin(id));

create policy "members read members" on public.family_members
  for select to authenticated using (family_id = public.my_family_id());
create policy "edit own member row" on public.family_members
  for update to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and family_id = public.my_family_id());
create policy "leave family" on public.family_members
  for delete to authenticated using (user_id = auth.uid());

create policy "members use lists" on public.lists
  for all to authenticated
  using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

create policy "members use items" on public.items
  for all to authenticated
  using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

create policy "members see invites" on public.family_invites
  for select to authenticated using (family_id = public.my_family_id());
create policy "admins invite" on public.family_invites
  for insert to authenticated with check (public.is_family_admin(family_id));
create policy "admins remove invites" on public.family_invites
  for delete to authenticated using (public.is_family_admin(family_id));

-- Members can't change their own role.
revoke update on public.family_members from authenticated;
grant update (display_name) on public.family_members to authenticated;

-- ---------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------

-- Name from the Google profile, falling back to the part of the email before @.
create or replace function public.my_google_name()
returns text language sql stable security definer set search_path = public as $$
  select left(coalesce(
           nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
           nullif(trim(u.raw_user_meta_data->>'name'), ''),
           split_part(u.email, '@', 1)), 50)
  from auth.users u where u.id = auth.uid()
$$;

-- Called by the app right after sign-in. Returns the user's family id, joining
-- automatically if their email was invited. Returns null if neither.
create or replace function public.ensure_membership()
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_family uuid := public.my_family_id();
  v_email  text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if v_family is not null then return v_family; end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  select family_id into v_family from public.family_invites where email = v_email;
  if v_family is null then return null; end if;
  insert into public.family_members (family_id, user_id, display_name)
    values (v_family, auth.uid(), public.my_google_name());
  return v_family;
end $$;

-- One-time setup by the first person (becomes admin).
create or replace function public.create_family(p_family_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_family uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.family_members where user_id = auth.uid()) then
    raise exception 'already in a family';
  end if;
  insert into public.families (name) values (trim(p_family_name)) returning id into v_family;
  insert into public.family_members (family_id, user_id, display_name, role)
    values (v_family, auth.uid(), public.my_google_name(), 'admin');
  insert into public.lists (family_id, name) values (v_family, 'Groceries');
  return v_family;
end $$;

-- Most-bought item names, for quick-add suggestions.
create or replace function public.item_suggestions(p_limit int default 300)
returns table (name text, times bigint) language sql stable set search_path = public as $$
  select min(i.name) as name, count(*) as times
  from public.items i
  where i.family_id = public.my_family_id()
  group by lower(i.name)
  order by count(*) desc, max(i.created_at) desc
  limit p_limit
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.ensure_membership(),
  public.my_google_name(),
  public.create_family(text),
  public.item_suggestions(int),
  public.my_family_id(),
  public.is_family_admin(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Live updates
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.items;
