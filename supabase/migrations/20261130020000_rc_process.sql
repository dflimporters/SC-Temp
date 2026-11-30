-- RC processing (Phase 2): progress on each check, and a log of every run. Additive only.
alter table public.rc_checks
  add column if not exists process_status  text,                                  -- null | running | waiting | partial | failed | done
  add column if not exists process_refs    jsonb not null default '{}'::jsonb,    -- {shipment, creditMemo, applied}
  add column if not exists process_lock_at timestamptz,                           -- set while a run is in progress (stops double runs)
  add column if not exists processed_at    timestamptz;

create table if not exists public.rc_runs (
  id          bigint generated always as identity primary key,
  check_id    uuid not null references public.rc_checks(id),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  by_name     text,
  mode        text not null check (mode in ('preview', 'live')),
  up_to       text,
  outcome     text,                -- complete | waiting | stopped | failed | refused | preview
  message     text,
  steps       jsonb,
  refs        jsonb,
  total_ms    integer
);
create index if not exists rc_runs_check_idx on public.rc_runs (check_id, started_at desc);
alter table public.rc_runs enable row level security;
comment on table public.rc_runs is 'Every preview or live processing run of a confirmed RC check in Acumatica, with each step and its timing. Service role only.';
