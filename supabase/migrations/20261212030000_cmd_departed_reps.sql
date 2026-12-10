-- Salespeople who have left (inactive in Acumatica's salesperson list), so the Category Manager Dashboard lists current reps only.
-- Category managers are never treated as departed. Same access rule as the rest of the dashboard.
create or replace function public.cmd_departed_reps()
returns table(name text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce((select public.can_view_cmd()), false) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select distinct regexp_replace(trim(s.sp_name), '\.$', '')
    from public.salespersons s
    where s.is_active = false
      and regexp_replace(trim(s.sp_name), '\.$', '') not in (select m.manager from public.cmd_cm m)
      and not exists (select 1 from public.salespersons a where a.is_active and lower(trim(a.sp_name)) = lower(trim(s.sp_name)));
end;
$$;
revoke all on function public.cmd_departed_reps() from public, anon;
grant execute on function public.cmd_departed_reps() to authenticated;
