-- Category manager dashboard, Penetration tab: how many stores buy each product, this year against last year.
-- A "buyer" is a store (one of the stores already in cmd_cust) with at least J$1,000 of that product in the period.
-- cmd_prod_pen is one row per product, area and segment, so the tab can filter by area and who without loading every store.
-- cmd_cust_sku gains qty_lytd (last year's quantity) and an index on sku, so one product's stores can be read on demand.
alter table public.cmd_cust_sku add column if not exists qty_lytd numeric;
create index if not exists cmd_cust_sku_sku_idx on public.cmd_cust_sku (sku);
create table if not exists public.cmd_prod_pen (
  sku text, c text, area text, seg text, b1 int, b0 int, a1 numeric, a0 numeric, q1 numeric, q0 numeric
);
create index if not exists cmd_prod_pen_c_idx on public.cmd_prod_pen (c);
alter table public.cmd_prod_pen enable row level security;
drop policy if exists cmd_viewer_read on public.cmd_prod_pen;
create policy cmd_viewer_read on public.cmd_prod_pen for select to authenticated using ((select can_view_cmd()));
revoke all on public.cmd_prod_pen from anon, authenticated;
grant select on public.cmd_prod_pen to authenticated;
do $p$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  if position('cmd_prod_pen' in d) = 0 then
    d2 := replace(d, 'delete from cmd_cust_sku;', 'delete from cmd_cust_sku; delete from cmd_prod_pen;');
    if d2 = d then raise exception 'delete anchor not found'; end if; d := d2;
    d2 := replace(d, E'max(b.dt) filter (where b.tt = ''INV'' and b.a > 0) last_sale\n',
      E'max(b.dt) filter (where b.tt = ''INV'' and b.a > 0) last_sale,\n           sum(b.q) filter (where b.tt = ''INV'' and b.dt >= v_lys and b.dt <= v_lm) qty_lytd\n');
    if d2 = d then raise exception 'cust_sku anchor not found'; end if; d := d2;
    d2 := replace(d, E'insert into cmd_sku\n  with st as',
      E'insert into cmd_prod_pen\n  select s.sku, s.c, k.area, k.seg, (count(*) filter (where s.ytd >= 1000))::int, (count(*) filter (where s.lytd >= 1000))::int,\n         sum(s.ytd), sum(s.lytd), sum(s.qty_ytd), sum(s.qty_lytd)\n  from cmd_cust_sku s join (select distinct cid, area, seg from cmd_cust) k on k.cid = s.cid\n  group by s.sku, s.c, k.area, k.seg;\n\n  insert into cmd_sku\n  with st as');
    if d2 = d then raise exception 'sku anchor not found'; end if;
    execute d2;
  end if;
end $p$;
