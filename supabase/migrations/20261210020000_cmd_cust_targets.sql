-- Category manager dashboard: a target per store for the month so far, the last calendar quarter and the year to date.
-- Same source and pace as the rest of the dashboard: budget_2026 by customer and category, the current month pro-rated by working days.
-- Last quarter is the previous calendar quarter (target = its three full months). In January to March the previous quarter is last
-- year, which budget_2026 does not cover, so its target stays empty then.
-- cmd_refresh() is extended in place: cmd_cust gains lq, ly_lq, gp_lq (last quarter), tgt_mtd, tgt_lq, tgt_ytd.
alter table public.cmd_cust
  add column if not exists lq numeric, add column if not exists ly_lq numeric, add column if not exists gp_lq numeric,
  add column if not exists tgt_mtd numeric, add column if not exists tgt_lq numeric, add column if not exists tgt_ytd numeric;
do $p$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  if position('tgt_ytd' in d) = 0 then
    d2 := replace(d, E'  v_lme date;\nbegin', E'  v_lme date;\n  v_qs date; v_qe date; v_pace numeric;\nbegin');
    if d2 = d then raise exception 'declare anchor not found'; end if; d := d2;
    d2 := replace(d, E'v_lme := (v_lms + interval ''1 month'' - interval ''1 day'')::date;',
      E'v_lme := (v_lms + interval ''1 month'' - interval ''1 day'')::date;\n  v_qs := (date_trunc(''quarter'', v_m) - interval ''3 months'')::date; v_qe := (date_trunc(''quarter'', v_m) - interval ''1 day'')::date;\n  select coalesce(w.working_days_elapsed::numeric / nullif(w.total_working_days, 0), extract(day from v_m) / extract(day from (date_trunc(''month'', v_m) + interval ''1 month'' - interval ''1 day''))) into v_pace\n    from (select 1) x left join working_days_calendar w on w.year = extract(year from v_m) and w.month_number = extract(month from v_m);');
    if d2 = d then raise exception 'assignment anchor not found'; end if; d := d2;
    d2 := replace(d, E'insert into cmd_cust\n  with cr as',
      E'insert into cmd_cust\n  with tb as (select b.customer_id cid, case when b.item_class like ''STAT%'' then ''STAT'' else b.item_class end c,\n         sum(b.budget) filter (where b.month_number = extract(month from v_m)) bcur,\n         sum(b.budget) filter (where b.month_number < extract(month from v_m)) bprev,\n         case when extract(year from v_qs) = extract(year from v_m) then sum(b.budget) filter (where b.month_number between extract(month from v_qs) and extract(month from v_qe)) end bq\n       from budget_2026 b group by 1, 2),\n       cr as');
    if d2 = d then raise exception 'tb anchor not found'; end if; d := d2;
    d2 := replace(d, E'gp_ly_mtd\n             from cmd_b group by cid, c)',
      E'gp_ly_mtd,\n               sum(a) filter (where dt between v_qs and v_qe) lq,\n               case when v_qs - interval ''1 year'' >= v_lys then sum(a) filter (where dt between (v_qs - interval ''1 year'')::date and (v_qe - interval ''1 year'')::date) end ly_lq,\n               sum(p) filter (where dt between v_qs and v_qe) gp_lq\n             from cmd_b group by cid, c)');
    if d2 = d then raise exception 'g anchor not found'; end if; d := d2;
    d2 := replace(d, E'last_sale, mtd, ly_mtd, gp_mtd, gp_ly_mtd\n  from g join dr using (cid)',
      E'last_sale, mtd, ly_mtd, gp_mtd, gp_ly_mtd, lq, ly_lq, gp_lq,\n         tb.bcur * v_pace, tb.bq,\n         case when tb.bcur is null and tb.bprev is null then null else coalesce(tb.bprev, 0) + coalesce(tb.bcur, 0) * v_pace end\n  from g join dr using (cid) left join tb on tb.cid = g.cid and tb.c = g.c');
    if d2 = d then raise exception 'select anchor not found'; end if;
    execute d2;
  end if;
end $p$;
