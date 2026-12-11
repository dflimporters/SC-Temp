-- Category Manager Dashboard, Giveaways: the PROMOTION, CUSTOMER APPRECIATION, SALES SAMPLES and DONATIONS accounts (incl. their DTT twins).
-- One row per (type, category) with roll-ups: category '*' = all categories for that type, type '*' = all types for that category, both '*' = grand total.
-- Giveaway accounts are also kept out of the below-cost / under-20% margin lists so real price problems stand out.
create table if not exists public.cmd_give (
  typ text, c text, ytd numeric, lytd numeric, gp_ytd numeric, gp_lytd numeric, qty_ytd numeric, qty_lytd numeric,
  mtd numeric, ly_mtd numeric, inv_ytd int, inv_lytd int, np int
);
alter table public.cmd_give enable row level security;
drop policy if exists cmd_viewer_read on public.cmd_give;
create policy cmd_viewer_read on public.cmd_give for select to authenticated using ((select can_view_cmd()));
revoke all on public.cmd_give from anon, authenticated;
grant select on public.cmd_give to authenticated;
do $p$
declare d text; d2 text;
  ids text := '''C000005821'',''C000007943'',''C000007183'',''C000006778'',''C000001265'',''C000009677''';
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  if position('cmd_give' in d) = 0 then
    d2 := replace(d, 'delete from cmd_mtd;', 'delete from cmd_mtd; delete from cmd_give;');
    if d2 = d then raise exception 'delete anchor not found'; end if; d := d2;
    d2 := replace(d, 'where tt = ''INV'' and dt > v_m - 60 and a > 0 and p / a < 0.20;', 'where tt = ''INV'' and dt > v_m - 60 and a > 0 and p / a < 0.20 and cid not in (' || ids || ');');
    if d2 = d then raise exception 'slip anchor not found'; end if; d := d2;
    d2 := replace(d, 'sum(a) filter (where tt=''INV'' and p < 0), sum(p) filter (where tt=''INV'' and p < 0)', 'sum(a) filter (where tt=''INV'' and p < 0 and cid not in (' || ids || ')), sum(p) filter (where tt=''INV'' and p < 0 and cid not in (' || ids || '))');
    if d2 = d then raise exception 'month anchor not found'; end if; d := d2;
    d2 := replace(d, E'insert into cmd_sku\n  with st as',
      E'insert into cmd_give\n  with g as (select b.*, case when cid in (''C000005821'',''C000007943'') then ''Promotion'' when cid = ''C000007183'' then ''Customer appreciation'' when cid = ''C000006778'' then ''Sales samples'' else ''Donations'' end typ from cmd_b b where cid in (' || ids || E'))\n  select coalesce(typ, ''*''), coalesce(c, ''*''), sum(a) filter (where dt >= v_ys), sum(a) filter (where dt >= v_lys and dt <= v_lm),\n         sum(p) filter (where dt >= v_ys), sum(p) filter (where dt >= v_lys and dt <= v_lm),\n         sum(q) filter (where tt = ''INV'' and dt >= v_ys), sum(q) filter (where tt = ''INV'' and dt >= v_lys and dt <= v_lm),\n         sum(a) filter (where dt >= v_ms), sum(a) filter (where dt >= v_lms and dt <= v_lm),\n         (count(distinct ref) filter (where tt = ''INV'' and dt >= v_ys))::int, (count(distinct ref) filter (where tt = ''INV'' and dt >= v_lys and dt <= v_lm))::int,\n         (count(distinct sku) filter (where tt = ''INV'' and a > 0 and dt >= v_ys))::int\n  from g group by grouping sets ((typ, c), (typ), (c), ());\n\n  insert into cmd_sku\n  with st as');
    if d2 = d then raise exception 'sku anchor not found'; end if;
    execute d2;
  end if;
end $p$;
