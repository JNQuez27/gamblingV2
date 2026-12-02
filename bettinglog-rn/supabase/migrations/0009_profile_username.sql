-- Username (used in the Home greeting; blank for Google sign-ins until set)
-- and per-field "last changed" times for the 2-week edit rule on name,
-- birthdate and gender, e.g. {"first_name": "2026-10-07T03:00:00Z"}.
alter table profiles add column if not exists username text;
alter table profiles add column if not exists field_changed_at jsonb not null default '{}'::jsonb;
