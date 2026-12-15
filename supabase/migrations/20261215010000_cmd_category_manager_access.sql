-- Open the Category Manager Dashboard to the category managers, each limited to their own categories.
-- Scott (price approver) still sees everything. Stacy-Ann Bennett Edwards is given all the ECO categories.
-- Who is a category manager: cmd_cm (manager -> categories) joined to budget27_cm (name -> profile), the same
-- mapping the 2027 Category Budget page uses. Extra people / extra categories go in cmd_access.

create table if not exists public.cmd_access (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  note       text,
  cats       text[] not null default '{}',
  all_cats   boolean not null default false,
  added_at   timestamptz not null default now()
);
alter table public.cmd_access enable row level security;
revoke all on public.cmd_access from anon, authenticated;   -- read only by the SECURITY DEFINER functions below

insert into public.cmd_access (profile_id, note, cats)
values ('c07d25ee-3487-4eed-9aaa-c657bb99b3d9', 'Stacy-Ann Bennett Edwards: all ECO categories (Scott, 15 Dec 2026)',
        array['ECOBAG','ECOBOX','ECOCUP','ECOSTRAW'])
on conflict (profile_id) do update set cats = excluded.cats, note = excluded.note;

create or replace function public.cmd_all_cats() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.is_price_approver(), false)
      or exists (select 1 from public.cmd_access a join public.profiles p on p.id = a.profile_id
                 where a.profile_id = auth.uid() and p.active and a.all_cats);
$$;

create or replace function public.cmd_my_cats() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct t.c), '{}'::text[]) from (
    select m.cls as c
      from public.cmd_cm m
      join public.budget27_cm b on b.name = m.manager
      join public.profiles p on p.id = b.profile_id
     where b.profile_id = auth.uid() and p.active
    union
    select unnest(a.cats)
      from public.cmd_access a join public.profiles p on p.id = a.profile_id
     where a.profile_id = auth.uid() and p.active
  ) t;
$$;

create or replace function public.cmd_my_skus() returns setof text
language sql stable security definer set search_path = public as $$
  select s.sku from public.cmd_sku s where public.cmd_all_cats() or s.c = any(public.cmd_my_cats());
$$;

create or replace function public.can_view_cmd() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.cmd_all_cats(), false) or cardinality(public.cmd_my_cats()) > 0;
$$;

revoke all on function public.cmd_all_cats(), public.cmd_my_cats(), public.cmd_my_skus() from public, anon;
grant execute on function public.cmd_all_cats(), public.cmd_my_cats(), public.cmd_my_skus() to authenticated;

-- tables with a category column (c): only that category for a manager, everything for Scott
do $$
declare t text;
begin
  foreach t in array array['cmd_budget','cmd_cust','cmd_cust_month','cmd_cust_sku','cmd_dim_month','cmd_give','cmd_month',
                           'cmd_mtd','cmd_prod_pen','cmd_rep_sku','cmd_ret_line','cmd_sku','cmd_slip','cmd_store_pen','cmd_week']
  loop
    execute format('drop policy if exists cmd_viewer_read on public.%I', t);
    execute format('create policy cmd_viewer_read on public.%I for select to authenticated using ((select public.can_view_cmd()) and ((select public.cmd_all_cats()) or c in (select unnest(public.cmd_my_cats()))))', t);
  end loop;
end $$;

-- cmd_cm lists manager -> category; keyed by cls
drop policy if exists cmd_viewer_read on public.cmd_cm;
create policy cmd_viewer_read on public.cmd_cm for select to authenticated
  using ((select public.can_view_cmd()) and ((select public.cmd_all_cats()) or cls in (select unnest(public.cmd_my_cats()))));

-- tables keyed by product only: follow the product's category
do $$
declare t text;
begin
  foreach t in array array['cmd_sku_month','cmd_sku_snap','cmd_sku_wh']
  loop
    execute format('drop policy if exists cmd_viewer_read on public.%I', t);
    execute format('create policy cmd_viewer_read on public.%I for select to authenticated using ((select public.can_view_cmd()) and ((select public.cmd_all_cats()) or sku in (select public.cmd_my_skus())))', t);
  end loop;
end $$;

-- general info any viewer may read
drop policy if exists cmd_viewer_read on public.cmd_meta;
create policy cmd_viewer_read on public.cmd_meta for select to authenticated using ((select public.can_view_cmd()));

-- whole-rep totals (all categories) stay with Scott
drop policy if exists cmd_viewer_read on public.cmd_rep_total;
create policy cmd_viewer_read on public.cmd_rep_total for select to authenticated using ((select public.cmd_all_cats()));

-- open orders: only lines in the viewer's categories
create or replace function public.cmd_open_orders()
 returns table(order_nbr text, line_nbr integer, order_type text, order_date date, order_status text, customer_id text, customer_name text, inventory_id text, line_description text, item_class text, open_qty numeric, qty_on_hand numeric, unit_price numeric, unit_cost numeric, salesperson text, sales_area text, latency_days integer)
 language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not can_view_cmd() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select o.order_nbr, o.line_nbr, o.order_type, o.order_date, o.order_status, o.customer_id, o.customer_name,
         o.inventory_id, o.line_description, o.item_class, o.open_qty, o.qty_on_hand, o.unit_price,
         o.unit_cost, o.salesperson, o.sales_area, o.latency_days
  from so_ordered_items o
  where o.order_type = 'SO' and o.open_qty > 0
    and o.order_status in ('Open','Back Order','Shipping','On Hold','Credit Hold')
    and (cmd_all_cats() or o.item_class = any(cmd_my_cats()))
  order by o.order_nbr, o.line_nbr;
end $function$;

notify pgrst, 'reload schema';
