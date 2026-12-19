-- Categories (supermarket sections + pharmacy).
-- The app guesses a category from each item's name. When someone picks a different
-- category for an item, it's saved here for the whole family, keyed by the normalized
-- item name, and used for that name from then on.
-- Safe to run more than once.

create table if not exists public.category_overrides (
  family_id  uuid not null references public.families(id) on delete cascade,
  name_key   text not null check (char_length(name_key) between 1 and 200),
  category   text not null check (category ~ '^[a-z]{2,20}$'),
  updated_at timestamptz not null default now(),
  primary key (family_id, name_key)
);

alter table public.category_overrides enable row level security;

drop policy if exists "members use category overrides" on public.category_overrides;
create policy "members use category overrides" on public.category_overrides
  for all to authenticated
  using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

grant select, insert, update, delete on public.category_overrides to authenticated;

-- Live updates, so a change on one phone moves the item on everyone's phone.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'category_overrides'
  ) then
    alter publication supabase_realtime add table public.category_overrides;
  end if;
end $$;
