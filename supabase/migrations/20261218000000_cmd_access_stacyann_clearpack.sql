-- Stacy-Ann Bennett Edwards: also CLEARPACK (stays Rejene Henry's category) so she can learn it (Scott, 18 Dec 2026)
update public.cmd_access
   set cats = (select array_agg(distinct x order by x) from unnest(cats || array['CLEARPACK']) x),
       note = 'Stacy-Ann Bennett Edwards: all ECO categories (Scott, 15 Dec 2026) plus CLEARPACK (Scott, 18 Dec 2026)'
 where profile_id = 'c07d25ee-3487-4eed-9aaa-c657bb99b3d9';
