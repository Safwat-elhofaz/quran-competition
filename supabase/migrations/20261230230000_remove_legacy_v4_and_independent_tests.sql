-- Remove the legacy V4 runner and its independent-test store.
-- Existing challenge tests and their manual attempts remain intact.
-- Audit before applying: all 65 challenge attempts are manual, result_data is NULL,
-- and student_tests.v4_drafts is empty for every row.

create or replace function public.admin_list_student_tests(
  p_competition_id uuid,
  p_student_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare v_result jsonb;
begin
  if (select auth.uid()) is null or not coalesce((select private.is_active_admin()), false) then
    raise exception 'غير مصرح بعرض الاختبارات';
  end if;
  select jsonb_build_object(
    'competition_id', c.id,
    'competition_title', c.title,
    'tests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id,
        'student_id', t.student_id,
        'student_name', s.full_name,
        'student_code', s.student_code,
        'test_type', t.test_type,
        'test_number', t.test_number,
        'extra_attempt_type', t.extra_attempt_type,
        'approved_at', t.approved_at,
        'tajweed_required', coalesce(r.tajweed_required, true),
        'tajweed_updated_at', r.updated_at,
        'tajweed_updated_by', r.updated_by,
        'attempts', coalesce((
          select jsonb_agg(jsonb_build_object(
            'attempt_number', a.attempt_number,
            'attempt_kind', a.attempt_kind,
            'percentage', a.percentage,
            'recorded_at', a.recorded_at
          ) order by a.attempt_number)
          from public.student_test_attempts a where a.test_id = t.id
        ), '[]'::jsonb)
      ) order by s.full_name, t.test_type, t.test_number)
      from public.student_tests t
      join public.students s on s.id = t.student_id
      left join public.student_test_requirements r
        on r.competition_id = t.competition_id and r.student_id = t.student_id
      where t.competition_id = c.id
        and (p_student_id is null or t.student_id = p_student_id)
    ), '[]'::jsonb)
  ) into v_result
  from public.competitions c where c.id = p_competition_id;
  return coalesce(v_result, jsonb_build_object('competition_id', p_competition_id, 'tests', '[]'::jsonb));
end;
$function$;

revoke all on function public.admin_list_student_tests(uuid, uuid) from public, anon;
grant execute on function public.admin_list_student_tests(uuid, uuid) to authenticated;

drop function if exists public.admin_complete_v4_challenge_test(uuid, integer, numeric, jsonb);
drop function if exists public.admin_save_v4_challenge_test_draft(uuid, integer, integer, jsonb);

alter table public.student_test_attempts
  drop column if exists result_data,
  drop column if exists engine_version;
alter table public.student_tests drop column if exists v4_drafts;

drop table if exists public.independent_tests;
drop function if exists public.set_independent_test_updated_at();
