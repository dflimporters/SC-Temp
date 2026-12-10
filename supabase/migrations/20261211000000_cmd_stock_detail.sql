-- Category manager dashboard, Stock tab: what a product holds in each warehouse, and its stock level day by day.
-- cmd_sku_wh: on hand and available by warehouse (from stock_by_warehouse, lines with stock only).
-- cmd_sku_snap: end-of-day on hand for the last 90 days (from stock_snapshots), for the stock-level chart.
-- Both are read one product at a time when its pop-up opens, so they are indexed on sku.
create table if not exists public.cmd_sku_wh (sku text, wh text, wh_name text, on_hand numeric, available numeric);
create table if not exists public.cmd_sku_snap (sku text, d date, oh numeric);
create index if not exists cmd_sku_wh_sku_idx on public.cmd_sku_wh (sku);
create index if not exists cmd_sku_snap_sku_idx on public.cmd_sku_snap (sku);
do $$ declare t text; begin
  foreach t in array array['cmd_sku_wh','cmd_sku_snap'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists cmd_viewer_read on public.%I', t);
    execute format('create policy cmd_viewer_read on public.%I for select to authenticated using ((select can_view_cmd()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
do $p$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  if position('cmd_sku_wh' in d) = 0 then
    d2 := replace(d, 'delete from cmd_prod_pen;', 'delete from cmd_prod_pen; delete from cmd_sku_wh; delete from cmd_sku_snap;');
    if d2 = d then raise exception 'delete anchor not found'; end if; d := d2;
    d2 := replace(d, E'insert into cmd_prod_pen\n',
      E'insert into cmd_sku_wh select inventory_id, warehouse_id, warehouse_name, on_hand, available from stock_by_warehouse where coalesce(on_hand, 0) <> 0;\n  insert into cmd_sku_snap select inventory_id, snapshot_date, on_hand from stock_snapshots where snapshot_date >= v_m - 90;\n\n  insert into cmd_prod_pen\n');
    if d2 = d then raise exception 'pen anchor not found'; end if;
    execute d2;
  end if;
end $p$;
