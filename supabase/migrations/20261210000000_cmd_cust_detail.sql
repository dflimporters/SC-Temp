-- Category manager dashboard: the full picture of one store.
--   cmd_cust_sku   = what a store buys, by product (month, year to date and the same periods last year)
--   cmd_cust_month = what a store buys, by month (this year and last year)
-- Read-only for the approved viewer, like the other cmd_* tables. Filled by cmd_refresh(); the page reads one store at a time.
create table if not exists public.cmd_cust_sku (
  cid text not null, c text not null, sku text not null,
  mtd numeric, ly_mtd numeric,      -- month to date vs same days last year
  ytd numeric, lytd numeric,        -- year to date vs same period last year
  gp_ytd numeric, qty_ytd numeric,
  last_sale date
);
create index if not exists cmd_cust_sku_cid on public.cmd_cust_sku (cid);
create table if not exists public.cmd_cust_month (
  cid text not null, c text not null, ym integer not null, a numeric, p numeric
);
create index if not exists cmd_cust_month_cid on public.cmd_cust_month (cid);
do $m$ declare t text; begin
  foreach t in array array['cmd_cust_sku','cmd_cust_month'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists cmd_viewer_read on public.%I', t);
    execute format('create policy cmd_viewer_read on public.%I for select using ((select public.can_view_cmd()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $m$;

-- Extend cmd_refresh() in place (safe to run twice): clear the two tables with the others, and fill them from the cmd_b temp table
-- right after cmd_cust, for the same customers that cmd_cust keeps.
do $p$
declare d text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  if position('cmd_cust_sku' in d) = 0 then
    d := replace(d, 'delete from cmd_rep_sku;', 'delete from cmd_rep_sku; delete from cmd_cust_sku; delete from cmd_cust_month;');
    d := replace(d, E'  insert into cmd_sku\n  with st as', $ins$
  insert into cmd_cust_sku
  select y.* from (
    select b.cid, b.c, b.sku,
           sum(b.a) filter (where b.dt >= v_ms) mtd, sum(b.a) filter (where b.dt >= v_lms and b.dt <= v_lm) ly_mtd,
           sum(b.a) filter (where b.dt >= v_ys) ytd, sum(b.a) filter (where b.dt >= v_lys and b.dt <= v_lm) lytd,
           sum(b.p) filter (where b.dt >= v_ys) gp_ytd, sum(b.q) filter (where b.tt = 'INV' and b.dt >= v_ys) qty_ytd,
           max(b.dt) filter (where b.tt = 'INV' and b.a > 0) last_sale
    from cmd_b b join (select distinct cid, c from cmd_cust) k on k.cid = b.cid and k.c = b.c
    group by b.cid, b.c, b.sku) y
  where greatest(abs(coalesce(ytd,0)), abs(coalesce(lytd,0)), abs(coalesce(mtd,0)), abs(coalesce(ly_mtd,0))) >= 1000;

  insert into cmd_cust_month
  select b.cid, b.c, b.ym, sum(b.a), sum(b.p)
  from cmd_b b join (select distinct cid, c from cmd_cust) k on k.cid = b.cid and k.c = b.c
  group by b.cid, b.c, b.ym;

  insert into cmd_sku
  with st as$ins$);
    execute d;
  end if;
end $p$;
