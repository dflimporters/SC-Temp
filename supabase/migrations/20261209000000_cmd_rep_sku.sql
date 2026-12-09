-- Category manager dashboard: sales per rep and per area by product (the customer-by-product data, rolled up).
-- Read-only for the approved viewer, like the other cmd_* tables. Filled by cmd_refresh().
create table if not exists public.cmd_rep_sku (
  dim text not null,            -- 'rep' or 'area'
  k text not null,              -- rep name or area
  c text not null,              -- item class
  sku text not null,
  mtd numeric, ly_mtd numeric,  -- month to date vs same days last year
  d90 numeric, ly90 numeric,    -- last 90 days vs same 90 days last year
  ytd numeric, lytd numeric,    -- year to date vs same period last year
  gp_ytd numeric, qty_ytd numeric, buyers_ytd integer
);
create index if not exists cmd_rep_sku_dim_k on public.cmd_rep_sku (dim, k);
alter table public.cmd_rep_sku enable row level security;
drop policy if exists cmd_viewer_read on public.cmd_rep_sku;
create policy cmd_viewer_read on public.cmd_rep_sku for select using ((select public.can_view_cmd()));
revoke all on public.cmd_rep_sku from anon, authenticated;
grant select on public.cmd_rep_sku to authenticated;
-- cmd_refresh() was extended in place: it now does "delete from cmd_rep_sku" with the other deletes and, before the
-- cmd_sku_month insert, fills cmd_rep_sku from the cmd_b temp table (rows with at least J$5,000 in any period, by rep and by area).
