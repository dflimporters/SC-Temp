-- RC processing, step 1: where the read-only Acumatica setup check saves what it finds. Additive only.
create table if not exists public.rc_probe (
  id              bigint generated always as identity primary key,
  created_at      timestamptz not null default now(),
  kind            text not null,
  created_by_name text,
  data            jsonb not null
);
alter table public.rc_probe enable row level security;
comment on table public.rc_probe is 'Findings of the read-only Acumatica setup check (rc-process discover). Service role only.';
