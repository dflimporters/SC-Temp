-- Return reasons and invoice match for the hub's credit memos.
-- The reason lives on the Acumatica RETURN ORDER (sales_orders order_type RC: rc_return_codes + description),
-- not on the credit memo itself (the Sales Support Hub reads it the same way).
create table if not exists public.cmd_ret_info (
  ref text, sku text, c text,
  rc_nbr text, rc_code text, rc_note text, rc_kind smallint,
  doc_q numeric, doc_amt numeric,
  inv_ref text, inv_date date, inv_qty numeric,
  prior_n int, prior_q numeric
);
alter table public.cmd_ret_info enable row level security;
drop policy if exists cmd_viewer_read on public.cmd_ret_info;
create policy cmd_viewer_read on public.cmd_ret_info for select to authenticated
  using ((select public.can_view_cmd()) and ((select public.cmd_all_cats()) or c in (select unnest(public.cmd_my_cats()))));
grant select on public.cmd_ret_info to authenticated;

create or replace function public.cmd_refresh_ret_info() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  delete from cmd_ret_info;
  insert into cmd_ret_info
  with refs as (select distinct ref from cmd_ret_line),
  doc as (
    select i.reference_number ref, min(i.customer_id) cid, min(i.invoice_date)::date dt, -sum(i.quantity) q, -sum(i.ext_amount) amt
    from invoiced_items i join refs r on r.ref = i.reference_number
    where i.tran_type = 'CRM' group by 1),
  cand as (
    select d.ref, rc.order_nbr, rc.rc_return_codes code, rc.description note,
           case when abs(rc.order_total - d.amt*1.15) <= 5 or abs(rc.order_total - d.amt) <= 5 then 1 else 2 end kind,
           abs(rc.order_date - d.dt) gap
    from doc d join sales_orders rc
      on rc.order_type = 'RC' and rc.customer = d.cid and rc.order_date between d.dt - 30 and d.dt + 3
     and (abs(rc.order_total - d.amt*1.15) <= 5 or abs(rc.order_total - d.amt) <= 5 or rc.ordered_qty = d.q)),
  best as (select distinct on (ref) * from cand order by ref, kind, gap)
  select l.ref, coalesce(l.sku,''), l.c, b.order_nbr, nullif(b.code,''), nullif(b.note,''), b.kind::smallint, d.q, d.amt,
         x.inv, x.idt, x.iq,
         (select count(distinct p.reference_number)::int from invoiced_items p where p.tran_type='CRM' and p.customer_id = d.cid and p.inventory_id = l.sku and p.reference_number <> l.ref and p.invoice_date <= d.dt and p.invoice_date > d.dt - 90),
         (select -sum(p.quantity) from invoiced_items p where p.tran_type='CRM' and p.customer_id = d.cid and p.inventory_id = l.sku and p.reference_number <> l.ref and p.invoice_date <= d.dt and p.invoice_date > d.dt - 90)
  from (select ref, sku, c, sum(qty) qty from cmd_ret_line group by 1,2,3) l
  join doc d on d.ref = l.ref
  left join best b on b.ref = l.ref
  left join lateral (
    select inv, idt, iq from (
      select i.reference_number inv, i.invoice_date::date idt, sum(i.quantity) iq
      from invoiced_items i
      where i.tran_type = 'INV' and i.customer_id = d.cid and i.inventory_id = l.sku
        and i.invoice_date <= d.dt + 1 and i.invoice_date > d.dt - 90
      group by 1, 2) z
    order by (z.inv = substring(b.note from '^\s*([0-9]{6,8})')) desc nulls last, (z.iq >= l.qty) desc, z.idt desc limit 1) x on true;
end $$;

create or replace function public.cmd_refresh_scheduled() returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not pg_try_advisory_lock(727401) then return; end if;
  begin
    perform public.cmd_refresh();
    perform public.cmd_refresh_ret_info();
  exception when others then
    perform pg_advisory_unlock(727401);
    raise;
  end;
  perform pg_advisory_unlock(727401);
end $$;
