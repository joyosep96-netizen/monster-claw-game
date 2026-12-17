-- Supabase SQL Editor에 붙여넣어 실행하세요.
create table if not exists public.scores (
  id         bigint generated always as identity primary key,
  name       text   not null check (char_length(name) between 1 and 12),
  score      int    not null check (score between 0 and 1000),
  created_at timestamptz not null default now()
);

alter table public.scores enable row level security;

-- 누구나 읽기/등록 가능 (수정·삭제는 불가)
create policy "scores_select" on public.scores for select using (true);
create policy "scores_insert" on public.scores for insert with check (true);
