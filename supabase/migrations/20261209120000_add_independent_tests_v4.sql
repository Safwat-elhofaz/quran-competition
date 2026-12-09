-- Independent tests are intentionally isolated from challenge test tables.
-- This migration is additive and does not alter student_tests or its challenge lifecycle.

create table if not exists public.independent_tests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.students(id) on delete set null,
  student_name text not null,
  student_code text not null,
  retest_of uuid references public.independent_tests(id) on delete set null,
  test_type text not null,
  scope_label text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'completed', 'cancelled')),
  engine_version text not null default 'v4',
  draft_state jsonb,
  draft_version integer not null default 1 check (draft_version >= 1),
  result_data jsonb,
  earned_score numeric(10,2),
  total_score numeric(10,2),
  percentage numeric(6,2)
    check (percentage is null or (percentage >= 0 and percentage <= 100)),
  grade text,
  question_count integer check (question_count is null or question_count >= 0),
  answered_count integer check (answered_count is null or answered_count >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text not null default '',
  updated_by uuid references auth.users(id) on delete set null,
  completed_by uuid references auth.users(id) on delete set null,
  completed_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  cancelled_at timestamptz,
  constraint independent_tests_completion_payload_check
    check (
      status <> 'completed'
      or (completed_at is not null and result_data is not null)
    ),
  constraint independent_tests_cancelled_at_check
    check (status <> 'cancelled' or cancelled_at is not null),
  constraint independent_tests_draft_state_check
    check (status <> 'draft' or draft_state is not null)
);

comment on table public.independent_tests is
  'Independent V4 tests. Deliberately separate from challenge-linked student_tests.';
comment on column public.independent_tests.draft_state is
  'V4 autosave payload for shared administrator draft resume; not challenge data.';
comment on column public.independent_tests.result_data is
  'Final V4 result payload. Retests create new rows; result edits update this row in place.';

create index if not exists independent_tests_created_at_idx
  on public.independent_tests (created_at desc);
create index if not exists independent_tests_student_created_idx
  on public.independent_tests (student_id, created_at desc);
create index if not exists independent_tests_student_code_idx
  on public.independent_tests (student_code);
create index if not exists independent_tests_retest_of_idx
  on public.independent_tests (retest_of) where retest_of is not null;
create index if not exists independent_tests_status_created_idx
  on public.independent_tests (status, created_at desc);
create index if not exists independent_tests_type_created_idx
  on public.independent_tests (test_type, created_at desc);

alter table public.independent_tests enable row level security;

drop policy if exists "active admins manage independent tests" on public.independent_tests;
create policy "active admins manage independent tests"
  on public.independent_tests
  for all
  to authenticated
  using ((select private.is_active_admin()))
  with check ((select private.is_active_admin()));

grant select, insert, update, delete on public.independent_tests to authenticated;


create or replace function public.set_independent_test_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists independent_tests_set_updated_at on public.independent_tests;
create trigger independent_tests_set_updated_at
before update on public.independent_tests
for each row execute function public.set_independent_test_updated_at();

comment on column public.independent_tests.draft_version is
  'Increment on every shared draft save; clients update with the previous version to avoid overwriting another admin draft.';
