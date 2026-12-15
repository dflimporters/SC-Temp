-- Phobea Whorms is taken off the Category Manager Dashboard access list (Scott, 15 Dec 2026).
-- A "blocked" row in cmd_access wins over the category-manager mapping. Her categories (PLSWRAP, FOODSERV) stay in the
-- dashboard for Scott; they just have nobody else looking at them yet.
alter table public.cmd_access add column if not exists blocked boolean not null default false;

insert into public.cmd_access (profile_id, note, blocked)
select p.id, 'Phobea Whorms: removed from the dashboard access list (Scott, 15 Dec 2026)', true
  from public.profiles p where p.full_name = 'Phobea Whorms'
on conflict (profile_id) do update set blocked = true, note = excluded.note;

create or replace function public.cmd_my_cats() returns text[]
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.cmd_access x where x.profile_id = auth.uid() and x.blocked) then '{}'::text[]
    else (
      select coalesce(array_agg(distinct t.c), '{}'::text[]) from (
        select m.cls as c
          from public.cmd_cm m
          join public.budget27_cm b on b.name = m.manager
          join public.profiles p on p.id = b.profile_id
         where b.profile_id = auth.uid() and p.active
        union
        select unnest(a.cats)
          from public.cmd_access a join public.profiles p on p.id = a.profile_id
         where a.profile_id = auth.uid() and p.active
      ) t)
  end;
$$;
