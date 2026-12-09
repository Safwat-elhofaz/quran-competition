-- V4 result payloads for challenge test attempts. Additive only; existing scoring/approval flow remains authoritative.
alter table public.student_test_attempts
  add column if not exists result_data jsonb,
  add column if not exists engine_version text not null default 'manual';

create or replace function public.admin_complete_v4_challenge_test(
  p_test_id uuid,
  p_attempt_number integer,
  p_percentage numeric,
  p_result_data jsonb
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  v_user uuid := (select auth.uid());
  v_test public.student_tests%rowtype;
  v_kind text;
begin
  if v_user is null or not coalesce((select private.is_active_admin()),false) then
    raise exception 'غير مصرح بتسجيل نتيجة الاختبار';
  end if;
  if p_attempt_number not in (1,2) or p_percentage is null or p_percentage < 0 or p_percentage > 100 then
    raise exception 'بيانات النتيجة غير صحيحة';
  end if;
  if p_result_data is null or jsonb_typeof(p_result_data) <> 'object' then
    raise exception 'تفاصيل نتيجة V4 غير صالحة';
  end if;
  if pg_column_size(p_result_data) > 2000000 then
    raise exception 'حجم تفاصيل الاختبار أكبر من المسموح';
  end if;

  select t.* into v_test
  from public.student_tests t
  join public.competitions c on c.id=t.competition_id and c.status='active'
  where t.id=p_test_id
  for update of t;

  if not found then
    raise exception 'الاختبار غير موجود في التحدي النشط';
  end if;
  if p_attempt_number=2 and v_test.extra_attempt_type is null then
    raise exception 'لا توجد فرصة إضافية مفتوحة لهذا الاختبار';
  end if;
  if p_attempt_number=1 and v_test.extra_attempt_type is not null then
    raise exception 'تم فتح فرصة إضافية؛ لا يمكن تسجيل المحاولة الأساسية الآن';
  end if;

  v_kind := case when p_attempt_number=1 then 'base' else v_test.extra_attempt_type end;
  insert into public.student_test_attempts(test_id,attempt_number,attempt_kind,percentage,recorded_by,result_data,engine_version)
  values(p_test_id,p_attempt_number,v_kind,p_percentage,v_user,p_result_data,'v4')
  on conflict(test_id,attempt_number) do update
    set attempt_kind=excluded.attempt_kind,
        percentage=excluded.percentage,
        recorded_at=now(),
        recorded_by=v_user,
        result_data=excluded.result_data,
        engine_version='v4';

  -- Match the existing manual-record behavior: every changed attempt requires re-approval.
  update public.student_tests set approved_at=null,approved_by=null where id=p_test_id;
  return jsonb_build_object('test_id',p_test_id,'attempt_number',p_attempt_number,'approved',false);
end;
$function$;

revoke all on function public.admin_complete_v4_challenge_test(uuid,integer,numeric,jsonb) from public,anon;
grant execute on function public.admin_complete_v4_challenge_test(uuid,integer,numeric,jsonb) to authenticated;
