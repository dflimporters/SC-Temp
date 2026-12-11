-- Category Manager Dashboard only: months where the real number of working days differs from the shared working_days_calendar.
-- December 2026: last working day is the 23rd, so 17 working days (the shared calendar says 22). Nothing else in the portal reads this table.
create table if not exists public.cmd_workdays_override (
  year int not null, month_number int not null, total_working_days int not null, note text,
  primary key (year, month_number)
);
alter table public.cmd_workdays_override enable row level security;
revoke all on public.cmd_workdays_override from anon, authenticated;
insert into public.cmd_workdays_override values (2026, 12, 17, 'Last working day is 23 December')
  on conflict (year, month_number) do update set total_working_days = excluded.total_working_days, note = excluded.note;
do $p$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  if position('cmd_workdays_override' in d) = 0 then
    d2 := replace(d, 'left join working_days_calendar w on w.year = extract(year from v_m) and w.month_number = extract(month from v_m)',
      'left join (select c.year, c.month_number, coalesce(o.total_working_days, c.total_working_days) total_working_days, least(c.working_days_elapsed, coalesce(o.total_working_days, c.total_working_days)) working_days_elapsed from working_days_calendar c left join cmd_workdays_override o on o.year = c.year and o.month_number = c.month_number) w on w.year = extract(year from v_m) and w.month_number = extract(month from v_m)');
    if d2 = d then raise exception 'calendar anchor not found'; end if;
    execute d2;
  end if;
end $p$;
