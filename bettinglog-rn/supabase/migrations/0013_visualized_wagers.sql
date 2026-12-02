-- Every amount the user checks in Home's "What's the bet really worth?", so the
-- Profile can show the cumulative opportunity cost of visualized wagers
-- separately from the spending limit (Specific Objective 2; final-defense
-- routing form). Owner-only; erased with the account (on delete cascade).

create table if not exists visualized_wagers (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  amount     numeric(12, 2) not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index if not exists visualized_wagers_user_time on visualized_wagers (user_id, created_at);

alter table visualized_wagers enable row level security;
drop policy if exists "own - select" on visualized_wagers;
drop policy if exists "own - insert" on visualized_wagers;
drop policy if exists "own - delete" on visualized_wagers;
create policy "own - select" on visualized_wagers for select using (auth.uid() = user_id);
create policy "own - insert" on visualized_wagers for insert with check (auth.uid() = user_id);
create policy "own - delete" on visualized_wagers for delete using (auth.uid() = user_id);
