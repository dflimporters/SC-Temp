-- Category manager dashboard: month to date per store (and its margin), against the same days last year.
-- cmd_refresh() was extended in place: the cmd_cust build now also fills mtd, ly_mtd, gp_mtd and gp_ly_mtd.
alter table public.cmd_cust
  add column if not exists mtd numeric, add column if not exists ly_mtd numeric,
  add column if not exists gp_mtd numeric, add column if not exists gp_ly_mtd numeric;
do $p$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  if position('gp_ly_mtd' in d) = 0 then
    d2 := replace(d, E'last_sale\n             from cmd_b group by cid, c)',
      E'last_sale,\n               sum(a) filter (where dt >= v_ms) mtd, sum(a) filter (where dt >= v_lms and dt <= v_lm) ly_mtd,\n               sum(p) filter (where dt >= v_ms) gp_mtd, sum(p) filter (where dt >= v_lms and dt <= v_lm) gp_ly_mtd\n             from cmd_b group by cid, c)');
    if d2 = d then raise exception 'cmd_cust group anchor not found'; end if;
    d := d2;
    d2 := replace(d, E'gp_d90, ret_ytd, last_sale\n  from g join dr using (cid)', E'gp_d90, ret_ytd, last_sale, mtd, ly_mtd, gp_mtd, gp_ly_mtd\n  from g join dr using (cid)');
    if d2 = d then raise exception 'cmd_cust select anchor not found'; end if;
    execute d2;
  end if;
end $p$;
