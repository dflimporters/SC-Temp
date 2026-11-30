-- RC check, Phase 1 (read-only): who may use it, the record of each check, and a private bucket for photos.
-- Additive only. RLS is on with no policies, so only the rc-check edge function (service role) can read or write.

create table if not exists public.rc_access (
  email    text primary key,
  note     text,
  added_at timestamptz not null default now()
);
alter table public.rc_access enable row level security;
comment on table public.rc_access is 'Who may use the RC check page (matched on the signed-in email). Service role only. Add a row to give someone access, delete it to remove it.';

insert into public.rc_access (email, note) values
  ('scott@dflimporters.com', 'owner / approver'),
  ('jane@dflimporters.com',  'approver')
on conflict (email) do nothing;

create table if not exists public.rc_checks (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid,
  created_by_name  text,
  rc_nbr           text,
  invoice_ref      text,
  customer_id      text,
  customer_name    text,
  photo_path       text,                                  -- in the private rc-photos bucket
  inputs           jsonb,                                 -- everything the comparison used (RC, invoice, photo reading, context)
  counts           jsonb not null default '{}'::jsonb,    -- counted quantity per RC line, confirmed by a person
  result           jsonb,                                 -- flags, per-line results, credit estimate
  verdict          text check (verdict in ('clear','review','blocked')),
  status           text not null default 'analysed' check (status in ('analysed','confirmed')),
  acknowledged     boolean not null default false,        -- person acknowledged the review flags when confirming
  confirmed_at     timestamptz,
  confirmed_by     uuid,
  confirmed_by_name text,
  note             text,
  events           jsonb not null default '[]'::jsonb,    -- who did what, when
  model            text,
  ms               integer
);
create index if not exists rc_checks_rc_idx      on public.rc_checks (rc_nbr, created_at desc);
create index if not exists rc_checks_created_idx on public.rc_checks (created_at desc);
alter table public.rc_checks enable row level security;
comment on table public.rc_checks is 'One row per check of a marked-up invoice photo against an RC. Phase 1 never writes to Acumatica; status=confirmed means a person approved the counts, which Phase 2 will use.';

insert into storage.buckets (id, name, public) values ('rc-photos', 'rc-photos', false)
on conflict (id) do nothing;
