-- Category Manager Dashboard: current reps only.
-- 1) Donna McEwan and Christopher Russell are no longer salespeople even though Acumatica still has them active, so they count as departed.
-- 2) A store invoiced under a departed rep moves to the rep its customer record lists now, when that person is current. Otherwise it stays unassigned.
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
    where (s.is_active = false or regexp_replace(trim(s.sp_name), '\.$', '') in ('Donna McEwan', 'Christopher Russell'))
      and regexp_replace(trim(s.sp_name), '\.$', '') not in (select m.manager from public.cmd_cm m)
      and not exists (select 1 from public.salespersons a where a.is_active and lower(trim(a.sp_name)) = lower(trim(s.sp_name))
                      and regexp_replace(trim(a.sp_name), '\.$', '') not in ('Donna McEwan', 'Christopher Russell'));
end;
$$;
revoke all on function public.cmd_departed_reps() from public, anon;
grant execute on function public.cmd_departed_reps() to authenticated;

create or replace function public.cmd_rep_reassign()
returns table(cid text, rep text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce((select public.can_view_cmd()), false) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    with dep as (select d.name from public.cmd_departed_reps() d)
    select distinct on (k.cid) k.cid, regexp_replace(trim(sp.sp_name), '\.$', '')
    from public.cmd_cust k
    join public.customers c on c.customer_id = k.cid
    join public.salespersons sp on sp.acumatica_numeric_id::text = c.salesperson_id::text
    where k.rep in (select name from dep)
      and sp.is_active
      and regexp_replace(trim(sp.sp_name), '\.$', '') not in (select name from dep)
      and sp.sp_name not in ('House', 'Sales Office', 'Mezano North', 'Website Customer')
    order by k.cid, sp.sp_name;
end;
$$;
revoke all on function public.cmd_rep_reassign() from public, anon;
grant execute on function public.cmd_rep_reassign() to authenticated;
