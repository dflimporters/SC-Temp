-- The Monthly Rep Tracker (rep_dashboard_cache) counted working days from public_holidays only, so December showed
-- 22 working days. The Morning Brief already also skips the company's shipping_off_days (24th and 28th-31st Dec),
-- giving 17. Make the two functions that fill rep_dashboard_cache use the same list, so pace and status agree.
do $do$
declare f text; d text; n text;
begin
  foreach f in array array['public.refresh_rep_cache_only','public._refresh_rep_dashboard_impl'] loop
    d := pg_get_functiondef(f::regproc);
    n := replace(d, 'SELECT holiday_date FROM public.public_holidays WHERE country = ''Jamaica''',
                    'SELECT holiday_date FROM public.public_holidays WHERE country = ''Jamaica'' UNION SELECT day FROM public.shipping_off_days');
    if n = d then raise exception 'anchor not found in %', f; end if;
    execute n;
  end loop;
end
$do$;
