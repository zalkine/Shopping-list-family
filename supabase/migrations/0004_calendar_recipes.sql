-- Family schedule ("לוז זלקין") and shared recipes.
-- Same rules as the shopping list: each family sees and edits only its own rows.
-- Rows get their id on the phone (so they can be created offline and synced later).
-- Safe to run more than once.

-- ---------------------------------------------------------------------------
-- Schedule
-- ---------------------------------------------------------------------------
create table if not exists public.events (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references public.families(id) on delete cascade,
  title           text not null check (char_length(trim(title)) between 1 and 200),
  starts_on       date not null,
  ends_on         date check (ends_on is null or ends_on >= starts_on),  -- multi-day events
  start_time      time,                                                  -- null = all day
  end_time        time,
  repeat          text not null default 'none' check (repeat in ('none', 'weekly', 'monthly', 'yearly')),
  repeat_until    date,
  who             text[] not null default '{}',                          -- family member names
  location        text check (char_length(location) <= 200),
  notes           text check (char_length(notes) <= 2000),
  created_by      uuid,
  created_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists events_family_idx on public.events (family_id, starts_on);

-- ---------------------------------------------------------------------------
-- Recipes
-- ---------------------------------------------------------------------------
create table if not exists public.recipes (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references public.families(id) on delete cascade,
  title           text not null check (char_length(trim(title)) between 1 and 200),
  ingredients     text not null default '' check (char_length(ingredients) <= 5000),  -- one per line
  steps           text not null default '' check (char_length(steps) <= 20000),
  servings        text check (char_length(servings) <= 50),
  minutes         integer check (minutes is null or minutes between 0 and 10000),
  tags            text[] not null default '{}',
  source_url      text check (char_length(source_url) <= 1000),
  created_by      uuid,
  created_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists recipes_family_idx on public.recipes (family_id);

-- ---------------------------------------------------------------------------
-- Who created it is set by the server; a row never moves to another family.
-- ---------------------------------------------------------------------------
create or replace function public.shared_row_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.created_by := auth.uid();
    select display_name into new.created_by_name from public.family_members
      where user_id = auth.uid() and family_id = new.family_id;
  else
    new.family_id := old.family_id;
    new.created_by := old.created_by;
    new.created_by_name := old.created_by_name;
    new.created_at := old.created_at;
  end if;
  new.title := trim(new.title);
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists events_before_write on public.events;
create trigger events_before_write before insert or update on public.events
  for each row execute function public.shared_row_before_write();
drop trigger if exists recipes_before_write on public.recipes;
create trigger recipes_before_write before insert or update on public.recipes
  for each row execute function public.shared_row_before_write();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.events  enable row level security;
alter table public.recipes enable row level security;

drop policy if exists "members use events" on public.events;
create policy "members use events" on public.events
  for all to authenticated
  using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

drop policy if exists "members use recipes" on public.recipes;
create policy "members use recipes" on public.recipes
  for all to authenticated
  using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

grant select, insert, update, delete on public.events, public.recipes to authenticated;

-- Live updates on everyone's phone.
do $$
declare t text;
begin
  foreach t in array array['events', 'recipes'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
