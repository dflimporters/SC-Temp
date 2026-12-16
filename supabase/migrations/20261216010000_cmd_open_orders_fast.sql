-- cmd_open_orders ran its access checks once per row (3 s for a manager, far more for the full list), and the page asks for it in
-- several pages at once, which hit the statement timeout (HTTP 500). Work out who is asking once, then filter on plain values.
create or replace function public.cmd_open_orders()
 returns table(order_nbr text, line_nbr integer, order_type text, order_date date, order_status text, customer_id text, customer_name text, inventory_id text, line_description text, item_class text, open_qty numeric, qty_on_hand numeric, unit_price numeric, unit_cost numeric, salesperson text, sales_area text, latency_days integer)
 language plpgsql stable security definer set search_path to 'public' as $function$
declare v_all boolean; v_cats text[];
begin
  if not can_view_cmd() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_all := cmd_all_cats();
  v_cats := cmd_my_cats();
  return query
  select o.order_nbr, o.line_nbr, o.order_type, o.order_date, o.order_status, o.customer_id, o.customer_name,
         o.inventory_id, o.line_description, o.item_class, o.open_qty, o.qty_on_hand, o.unit_price,
         o.unit_cost, o.salesperson, o.sales_area, o.latency_days
  from so_ordered_items o
  where o.order_type = 'SO' and o.open_qty > 0
    and o.order_status in ('Open','Back Order','Shipping','On Hold','Credit Hold')
    and (v_all or o.item_class = any(v_cats))
  order by o.order_nbr, o.line_nbr;
end $function$;
