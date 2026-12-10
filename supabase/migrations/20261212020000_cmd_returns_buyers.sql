-- Category Manager Dashboard:
--  * keep every credit line for the last 120 days (not only credits of J$20K or more) so Returns can show month to date by product and customer
--  * add last year's buyer count to cmd_rep_sku so the rep pop-up can show buyers up or down
alter table cmd_rep_sku add column if not exists buyers_lytd int;
do $m$
declare d text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  d := replace(d, $a$where tt = 'CRM' and dt > v_m - 120 and a <= -20000;$a$, $a$where tt = 'CRM' and dt > v_m - 120 and a < 0;$a$);
  d := replace(d, $a$(count(distinct cid) filter (where tt = 'INV' and a > 0 and dt >= v_ys))::int buyers_ytd$a$,
    $a$(count(distinct cid) filter (where tt = 'INV' and a > 0 and dt >= v_ys))::int buyers_ytd,
           (count(distinct cid) filter (where tt = 'INV' and a > 0 and dt >= v_lys and dt <= v_lm))::int buyers_lytd$a$);
  execute d;
end $m$;
