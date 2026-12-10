-- Customers shown on the Category Manager Dashboard that are no longer active in Acumatica.
-- Read live from the customers table (not cached), so a status change shows up on the next page load.
-- Same access rule as the rest of the dashboard: only the approved viewer (can_view_cmd) gets an answer.
create or replace function public.cmd_inactive_cust()
returns table(cid text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce((select public.can_view_cmd()), false) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
    select distinct k.cid
    from public.cmd_cust k
    join public.customers c on c.customer_id = k.cid
    where coalesce(c.customer_status, 'Active') <> 'Active';
end;
$$;
revoke all on function public.cmd_inactive_cust() from public, anon;
grant execute on function public.cmd_inactive_cust() to authenticated;
