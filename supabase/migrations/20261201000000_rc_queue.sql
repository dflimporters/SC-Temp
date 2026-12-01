-- Background queue for processing confirmed RC checks in Acumatica (rc-process 'queue' / 'work').
-- A person queues confirmed checks; a worker (started right away and then every minute by pg_cron while anything is waiting)
-- processes them one after another. Only one worker runs at a time (rc_worker lock).

alter table public.rc_checks add column if not exists queued_at timestamptz;
alter table public.rc_checks add column if not exists queued_by text;
comment on column public.rc_checks.queued_at is 'When this check was put in the processing queue (oldest first). process_status = queued while it waits.';

create table if not exists public.rc_worker (
  id int primary key default 1 check (id = 1),
  locked_at timestamptz,
  holder text
);
insert into public.rc_worker (id) values (1) on conflict (id) do nothing;
alter table public.rc_worker enable row level security;
comment on table public.rc_worker is 'One row. The queue worker holds it (locked_at) while it runs so two workers never overlap. Service role only.';

-- A private token so only the scheduled job can start the worker. It lives in the vault; the function checks it through this function.
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'rc_worker_token') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'rc_worker_token', 'Lets the scheduled job start the RC queue worker');
  end if;
end
$$;

create or replace function public.rc_worker_token_ok(p_token text) returns boolean
language sql security definer set search_path = public, vault as
$$ select p_token is not null and exists (select 1 from vault.decrypted_secrets where name = 'rc_worker_token' and decrypted_secret = p_token) $$;
revoke all on function public.rc_worker_token_ok(text) from public, anon, authenticated;
grant execute on function public.rc_worker_token_ok(text) to service_role;

-- Every minute, but only when something is queued (or a queued run was cut off), start the worker.
select cron.schedule('rc-queue-worker', '* * * * *', $cmd$
  select net.http_post(
    url := 'https://hzagwndglwhcepsirafi.supabase.co/functions/v1/rc-process',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6YWd3bmRnbHdoY2Vwc2lyYWZpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxMTA1OTcsImV4cCI6MjA5MTY4NjU5N30.ZtU8gCK4TqDMRyES0sOm8iWDOHjkWPwHQEjepvu7PP4',
      'x-rc-worker', (select decrypted_secret from vault.decrypted_secrets where name = 'rc_worker_token')),
    body := '{"action":"work"}'::jsonb,
    timeout_milliseconds := 10000)
  where exists (select 1 from public.rc_checks where process_status = 'queued'
    or (process_status = 'running' and queued_at is not null and process_lock_at < now() - interval '4 minutes'))
$cmd$);
