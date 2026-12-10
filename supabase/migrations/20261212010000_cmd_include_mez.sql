-- Category Manager Dashboard: the Mezano (MEZ*) item classes now count as categories, managed by Richard Gordon.
do $m$
declare d text;
begin
  d := pg_get_functiondef('public.cmd_refresh'::regproc);
  d := replace(d, $a$i.item_class not in ('0','Z-NONSTOCK','SALES') and i.item_class not like 'MEZ%';$a$, $a$i.item_class not in ('0','Z-NONSTOCK','SALES');$a$);
  d := replace(d, $a$from ea_cm_groups where cls not like 'MEZ%';$a$,
    $a$from ea_cm_groups where cls not like 'MEZ%' union select 'Richard Gordon', ic, 5 from (select distinct item_class ic from stock_items_raw where item_class like 'MEZ%') mz;$a$);
  d := replace(d, $a$and coalesce(s.c, st.c) not like 'MEZ%'$a$, $a$$a$);
  d := replace(d, $a$and item_class not like 'MEZ%' group by 1, 2;$a$, $a$group by 1, 2;$a$);
  execute d;
end $m$;
