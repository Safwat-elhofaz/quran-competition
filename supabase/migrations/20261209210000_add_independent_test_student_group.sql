alter table public.independent_tests
  add column if not exists student_group text;

comment on column public.independent_tests.student_group is
  'Snapshot of the student target group at the time the independent test was created.';
