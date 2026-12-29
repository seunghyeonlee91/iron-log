-- Run once in the Supabase SQL editor. No personal records or credentials here.
create table if not exists public.workout_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.workout_state enable row level security;
revoke all on public.workout_state from anon;
grant select, insert, update, delete on public.workout_state to authenticated;
drop policy if exists "own workout state" on public.workout_state;
create policy "own workout state" on public.workout_state for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- SQL-readable view over the versioned snapshot; invoker preserves RLS.
create or replace view public.workout_set_history with (security_invoker=true) as
select w.user_id,
       s->>'id' as session_id,
       (s->>'date')::date as workout_date,
       s->>'day' as workout_day,
       (s->>'cycle')::integer as cycle,
       t->>'exerciseId' as exercise_id,
       (t->>'weight')::numeric as weight,
       (t->>'reps')::integer as reps,
       n as set_sequence,
       nullif(t->>'recordedAt','')::timestamptz as recorded_at
from public.workout_state w
cross join lateral jsonb_array_elements(w.state->'sessions') as s
cross join lateral jsonb_array_elements(s->'sets') with ordinality as set_data(t,n);
revoke all on public.workout_set_history from anon;
grant select on public.workout_set_history to authenticated;
