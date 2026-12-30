-- Family packages / deliveries ("חבילות"): what's on the way, where to pick it up, the pickup code.
-- Same rules as the other shared tables. Safe to run more than once, before or after 0004.

create table if not exists public.packages (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references public.families(id) on delete cascade,
  title           text not null check (char_length(trim(title)) between 1 and 200),  -- what was ordered
  sender          text check (char_length(sender) <= 200),                          -- store / website
  carrier         text check (char_length(carrier) <= 100),                         -- Israel Post, UPS…
  tracking_number text check (char_length(tracking_number) <= 100),
  pickup_location text check (char_length(pickup_location) <= 300),
  pickup_code     text check (char_length(pickup_code) <= 50),
  expected_on     date,
  who             text[] not null default '{}',
  status          text not null default 'ordered' check (status in ('ordered', 'shipped', 'arrived', 'collected')),
  notes           text check (char_length(notes) <= 2000),
  created_by      uuid,
  created_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists packages_family_idx on public.packages (family_id, status);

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

drop trigger if exists packages_before_write on public.packages;
create trigger packages_before_write before insert or update on public.packages
  for each row execute function public.shared_row_before_write();

alter table public.packages enable row level security;
drop policy if exists "members use packages" on public.packages;
create policy "members use packages" on public.packages
  for all to authenticated
  using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

grant select, insert, update, delete on public.packages to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'packages'
  ) then
    alter publication supabase_realtime add table public.packages;
  end if;
end $$;
