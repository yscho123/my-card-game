-- Supabase SQL Editor 또는 MCP apply_migration 로 적용 가능합니다.

create table if not exists public.leaderboard (
  id uuid primary key default gen_random_uuid(),
  player_name text not null,
  moves int not null,
  elapsed_ms int not null,
  pair_count int not null,
  created_at timestamptz not null default now(),
  constraint player_name_len check (char_length(trim(player_name)) between 1 and 24),
  constraint moves_positive check (moves > 0),
  constraint elapsed_non_negative check (elapsed_ms >= 0),
  constraint pair_count_positive check (pair_count > 0)
);

create index if not exists leaderboard_rank_idx
  on public.leaderboard (pair_count, moves asc, elapsed_ms asc);

alter table public.leaderboard enable row level security;

create policy "leaderboard_select_public"
  on public.leaderboard for select
  using (true);

create policy "leaderboard_insert_anon"
  on public.leaderboard for insert
  with check (true);
