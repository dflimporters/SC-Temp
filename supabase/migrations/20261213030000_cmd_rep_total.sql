-- Whole-rep monthly target and sales for the Category Manager Dashboard's Reps table, so a rep's row matches the Rep Tracker
-- (all budgeted classes and all sales, not only categories that have a manager). Same sources and rules as the tracker.
create table if not exists public.cmd_rep_total (
  rep text primary key,
  budget_full numeric not null default 0,
  actual_mtd numeric not null default 0
);
alter table public.cmd_rep_total enable row level security;
drop policy if exists cmd_viewer_read on public.cmd_rep_total;
create policy cmd_viewer_read on public.cmd_rep_total for select to authenticated using (public.can_view_cmd());
revoke all on public.cmd_rep_total from anon;

create or replace function public.cmd_refresh_rep_total() returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $f$
declare v_day date := (now() at time zone 'America/Jamaica')::date;
        v_period text := to_char((now() at time zone 'America/Jamaica')::date, 'YYYYMM');
        v_m int := extract(month from (now() at time zone 'America/Jamaica')::date)::int;
begin
  truncate public.cmd_rep_total;
  insert into public.cmd_rep_total (rep, budget_full, actual_mtd)
  with b as (
    select case when salesperson = 'Kimberly Brown' then 'Oniel Carby' else salesperson end as rep, sum(budget) as budget_full
    from public.budget_2026 where month_number = v_m group by 1),
  a as (
    select case when salesperson = 'Kimberly Brown' then 'Oniel Carby' else salesperson end as rep,
           sum(case when doc_type = 'Credit Memo' then -abs(ext_amount) else ext_amount end) as actual_mtd
    from public.invoiced_items
    where financial_period = v_period and salesperson is not null and salesperson not in ('0', 'House', 'SHALLET ROUTE SALES') group by 1)
  select r.name, coalesce(b.budget_full, 0), coalesce(a.actual_mtd, 0)
  from public.reps r left join b on b.rep = r.name left join a on a.rep = r.name
  where r.active and r.role in ('rep', 'rep_management');
end $f$;
revoke all on function public.cmd_refresh_rep_total() from public, anon, authenticated;

do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  n := replace(d, E'  from cmd_b group by c;\nend', E'  from cmd_b group by c;\n\n  perform public.cmd_refresh_rep_total();\nend');
  if n = d then raise exception 'anchor not found'; end if;
  execute n;
end
$do$;
