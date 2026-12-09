-- Approve every assigned challenge test for one student in a single transaction.
create or replace function public.admin_approve_student_tests(
  p_competition_id uuid,
  p_student_id uuid
) returns integer
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_user uuid := (select auth.uid());
  v_total integer;
  v_pending integer;
  v_updated integer;
begin
  if v_user is null or not coalesce((select private.is_active_admin()), false) then
    raise exception 'غير مصرح باعتماد الاختبارات';
  end if;

  if not exists (
    select 1 from public.competitions c
    where c.id = p_competition_id and c.status = 'active'
  ) then
    raise exception 'التحدي المحدد غير نشط';
  end if;

  perform 1
  from public.student_tests t
  where t.competition_id = p_competition_id
    and t.student_id = p_student_id
  order by t.id
  for update;

  select count(*) into v_total
  from public.student_tests t
  where t.competition_id = p_competition_id
    and t.student_id = p_student_id;

  if v_total = 0 then
    raise exception 'لا توجد اختبارات مسندة لهذا الطالب في التحدي الحالي';
  end if;

  if exists (
    select 1
    from public.student_tests t
    where t.competition_id = p_competition_id
      and t.student_id = p_student_id
      and (
        not exists (
          select 1 from public.student_test_attempts a
          where a.test_id = t.id and a.attempt_number = 1
        )
        or (
          t.extra_attempt_type is not null
          and not exists (
            select 1 from public.student_test_attempts a
            where a.test_id = t.id and a.attempt_number = 2
          )
        )
      )
  ) then
    raise exception 'لا يمكن اعتماد اختبارات الطالب قبل تسجيل جميع النسب والمحاولات المطلوبة';
  end if;

  update public.student_tests
  set approved_at = now(), approved_by = v_user
  where competition_id = p_competition_id
    and student_id = p_student_id
    and approved_at is null;

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$function$;

revoke all on function public.admin_approve_student_tests(uuid,uuid) from public, anon;
grant execute on function public.admin_approve_student_tests(uuid,uuid) to authenticated;
