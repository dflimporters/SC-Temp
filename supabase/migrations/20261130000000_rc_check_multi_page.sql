-- RC check: a check can now have several files (pages / PDFs). Additive only.
alter table public.rc_checks add column if not exists photo_paths jsonb not null default '[]'::jsonb;
comment on column public.rc_checks.photo_paths is 'All files for this check: [{path, media_type}] in the private rc-photos bucket. photo_path stays as the first file.';
