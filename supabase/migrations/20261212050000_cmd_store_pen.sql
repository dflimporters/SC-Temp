-- Category Manager Dashboard, Penetration "By store": for each store and category, how many products it buys this year against last year,
-- how many it stopped or started, and how many of the "common" products (bought by at least a quarter of the category's stores, minimum 5)
-- it buys. A product counts as bought with at least J$1,000 in the period.
create table if not exists public.cmd_store_pen (
  cid text, c text, n1 int, n0 int, lost int, new int, common int, common1 int
);
create index if not exists cmd_store_pen_cid_idx on public.cmd_store_pen (cid);
alter table public.cmd_store_pen enable row level security;
drop policy if exists cmd_viewer_read on public.cmd_store_pen;
create policy cmd_viewer_read on public.cmd_store_pen for select to authenticated using ((select can_view_cmd()));
revoke all on public.cmd_store_pen from anon, authenticated;
grant select on public.cmd_store_pen to authenticated;
do $p$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  if position('cmd_store_pen' in d) = 0 then
    d2 := replace(d, 'delete from cmd_cust_sku; delete from cmd_prod_pen;', 'delete from cmd_cust_sku; delete from cmd_prod_pen; delete from cmd_store_pen;');
    if d2 = d then raise exception 'delete anchor not found'; end if; d := d2;
    d2 := replace(d, E'insert into cmd_sku\n  with st as',
      E'insert into cmd_store_pen\n  with base as (select c, count(distinct cid) filter (where ytd > 0) stores from cmd_cust group by c),\n   buyers as (select c, sku, count(*) filter (where ytd >= 1000) b from cmd_cust_sku group by c, sku),\n   common as (select u.c, u.sku from buyers u join base on base.c = u.c where u.b >= greatest(5, 0.25 * base.stores)),\n   cc as (select c, count(*)::int n from common group by c)\n  select s.cid, s.c, (count(*) filter (where s.ytd >= 1000))::int, (count(*) filter (where s.lytd >= 1000))::int,\n         (count(*) filter (where s.lytd >= 1000 and s.ytd < 1000))::int, (count(*) filter (where s.ytd >= 1000 and s.lytd < 1000))::int,\n         coalesce(max(cc.n), 0)::int, (count(*) filter (where s.ytd >= 1000 and exists (select 1 from common m where m.c = s.c and m.sku = s.sku)))::int\n  from cmd_cust_sku s left join cc on cc.c = s.c\n  group by s.cid, s.c;\n\n  insert into cmd_sku\n  with st as');
    if d2 = d then raise exception 'sku anchor not found'; end if;
    execute d2;
  end if;
end $p$;
