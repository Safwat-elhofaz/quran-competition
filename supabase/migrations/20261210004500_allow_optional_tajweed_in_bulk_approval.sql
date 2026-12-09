
-- Optional tajweed tests must not block approval of required challenge tests.
create or replace function public.admin_approve_student_tests(p_competition_id uuid,p_student_id uuid)
returns integer language plpgsql security definer set search_path=''
as $function$
declare
  v_user uuid := (select auth.uid());
  v_total integer;
  v_updated integer;
  v_tajweed_required boolean := true;
begin
  if v_user is null or not coalesce((select private.is_active_admin()),false) then
    raise exception 'غير مصرح باعتماد الاختبارات';
  end if;
  if not exists(select 1 from public.competitions c where c.id=p_competition_id and c.status='active') then
    raise exception 'التحدي المحدد غير نشط';
  end if;
  select coalesce(r.tajweed_required,true) into v_tajweed_required
  from public.student_test_requirements r
  where r.competition_id=p_competition_id and r.student_id=p_student_id;
  v_tajweed_required:=coalesce(v_tajweed_required,true);
  perform 1 from public.student_tests t
  where t.competition_id=p_competition_id and t.student_id=p_student_id order by t.id for update;
  select count(*) into v_total from public.student_tests t
  where t.competition_id=p_competition_id and t.student_id=p_student_id;
  if v_total=0 then raise exception 'لا توجد اختبارات مسندة لهذا الطالب في التحدي الحالي'; end if;
  if exists(
    select 1 from public.student_tests t
    where t.competition_id=p_competition_id and t.student_id=p_student_id
      and (t.test_type='hifz' or (t.test_type='tajweed' and v_tajweed_required))
      and (
        not exists(select 1 from public.student_test_attempts a where a.test_id=t.id and a.attempt_number=1)
        or (t.extra_attempt_type is not null and not exists(
          select 1 from public.student_test_attempts a where a.test_id=t.id and a.attempt_number=2
        ))
      )
  ) then raise exception 'لا يمكن اعتماد الاختبارات المطلوبة قبل تسجيل جميع النسب والمحاولات المطلوبة'; end if;
  update public.student_tests t set approved_at=now(),approved_by=v_user
  where t.competition_id=p_competition_id and t.student_id=p_student_id and t.approved_at is null
    and exists(select 1 from public.student_test_attempts a where a.test_id=t.id and a.attempt_number=1)
    and (t.extra_attempt_type is null or exists(
      select 1 from public.student_test_attempts a where a.test_id=t.id and a.attempt_number=2
    ));
  get diagnostics v_updated=row_count;
  return v_updated;
end;
$function$;
revoke all on function public.admin_approve_student_tests(uuid,uuid) from public,anon;
grant execute on function public.admin_approve_student_tests(uuid,uuid) to authenticated;
