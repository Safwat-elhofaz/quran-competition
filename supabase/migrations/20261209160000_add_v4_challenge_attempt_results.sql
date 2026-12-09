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
  v_existing public.student_test_attempts%rowtype;
begin
  if v_user is null or not coalesce((select private.is_active_admin()),false) then
    raise exception 'غير مصرح بتسجيل نتيجة الاختبار';
  end if;
  if p_attempt_number is null or p_attempt_number not in (1,2) or p_percentage is null or p_percentage < 0 or p_percentage > 100 then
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

  -- A completed/manual attempt is immutable through the V4 launch path.
  -- An identical retry is accepted so a lost network acknowledgement is safe.
  select * into v_existing
  from public.student_test_attempts
  where test_id=p_test_id and attempt_number=p_attempt_number;
  if found then
    if v_existing.engine_version='v4'
       and v_existing.percentage=p_percentage
       and v_existing.result_data=p_result_data then
      return jsonb_build_object('test_id',p_test_id,'attempt_number',p_attempt_number,'approved',false,'already_saved',true);
    end if;
    raise exception 'تم تسجيل نتيجة هذه المحاولة بالفعل؛ استخدم أدوات تصحيح النتيجة بدل استبدالها باختبار جديد';
  end if;

  v_kind := case when p_attempt_number=1 then 'base' else v_test.extra_attempt_type end;
  insert into public.student_test_attempts(test_id,attempt_number,attempt_kind,percentage,recorded_by,result_data,engine_version)
  values(p_test_id,p_attempt_number,v_kind,p_percentage,v_user,p_result_data,'v4');

  -- Match the existing manual-record behavior: every changed attempt requires re-approval.
  update public.student_tests set approved_at=null,approved_by=null,v4_drafts=coalesce(v4_drafts,'{}'::jsonb)-p_attempt_number::text where id=p_test_id;
  return jsonb_build_object('test_id',p_test_id,'attempt_number',p_attempt_number,'approved',false);
end;
$function$;

revoke all on function public.admin_complete_v4_challenge_test(uuid,integer,numeric,jsonb) from public,anon;
grant execute on function public.admin_complete_v4_challenge_test(uuid,integer,numeric,jsonb) to authenticated;

-- Include the stored V4 payload in the authenticated admin-only challenge list.
create or replace function public.admin_list_student_tests(p_competition_id uuid, p_student_id uuid default null)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 if (select auth.uid()) is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح بعرض الاختبارات'; end if;
 select jsonb_build_object('competition_id',c.id,'competition_title',c.title,
  'tests',coalesce((select jsonb_agg(jsonb_build_object(
   'id',t.id,'student_id',t.student_id,'student_name',s.full_name,'student_code',s.student_code,
   'test_type',t.test_type,'test_number',t.test_number,'extra_attempt_type',t.extra_attempt_type,'approved_at',t.approved_at,'v4_drafts',t.v4_drafts,
   'attempts',coalesce((select jsonb_agg(jsonb_build_object('attempt_number',a.attempt_number,'attempt_kind',a.attempt_kind,'percentage',a.percentage,'recorded_at',a.recorded_at,'engine_version',a.engine_version,'result_data',a.result_data) order by a.attempt_number) from public.student_test_attempts a where a.test_id=t.id),'[]'::jsonb)
  ) order by s.full_name,t.test_type,t.test_number) from public.student_tests t join public.students s on s.id=t.student_id where t.competition_id=c.id and (p_student_id is null or t.student_id=p_student_id)),'[]'::jsonb)
 ) into v_result from public.competitions c where c.id=p_competition_id;
 return coalesce(v_result,jsonb_build_object('competition_id',p_competition_id,'tests','[]'::jsonb));
end;
$function$;

alter table public.student_tests add column if not exists v4_drafts jsonb not null default '{}'::jsonb;

create or replace function public.admin_save_v4_challenge_test_draft(
 p_test_id uuid,p_attempt_number integer,p_expected_version integer,p_draft_state jsonb
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=(select auth.uid()); v_test public.student_tests%rowtype; v_current jsonb; v_version integer;
begin
 if v_user is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح بحفظ مسودة الاختبار'; end if;
 if p_attempt_number is null or p_attempt_number not in (1,2) or p_expected_version is null or p_expected_version<1 or p_draft_state is null or jsonb_typeof(p_draft_state)<>'object' then raise exception 'بيانات المسودة غير صحيحة'; end if;
 if pg_column_size(p_draft_state)>2000000 then raise exception 'حجم المسودة أكبر من المسموح'; end if;
 select t.* into v_test from public.student_tests t join public.competitions c on c.id=t.competition_id and c.status='active' where t.id=p_test_id for update of t;
 if not found then raise exception 'الاختبار غير موجود في التحدي النشط'; end if;
 if p_attempt_number=2 and v_test.extra_attempt_type is null then raise exception 'لا توجد فرصة إضافية مفتوحة'; end if;
 if p_attempt_number=1 and v_test.extra_attempt_type is not null then raise exception 'المحاولة الأساسية غير متاحة بعد فتح الفرصة الإضافية'; end if;
 if exists(select 1 from public.student_test_attempts a where a.test_id=p_test_id and a.attempt_number=p_attempt_number) then
  raise exception 'تم تسجيل نتيجة هذه المحاولة بالفعل؛ لا يمكن فتح مسودة جديدة لها';
 end if;
 v_current:=coalesce(v_test.v4_drafts->p_attempt_number::text,'{}'::jsonb);
 v_version:=coalesce((v_current->>'version')::integer,1);
 if v_version<>p_expected_version then raise exception 'المسودة اتحدثت من جهاز أو مشرف آخر؛ حدّث الاختبار قبل الاستكمال'; end if;
 v_version:=v_version+1;
 update public.student_tests set v4_drafts=jsonb_set(coalesce(v4_drafts,'{}'::jsonb),array[p_attempt_number::text],jsonb_build_object('version',v_version,'state',p_draft_state,'saved_at',now()),true) where id=p_test_id;
 return jsonb_build_object('draftVersion',v_version);
end;
$function$;

revoke all on function public.admin_save_v4_challenge_test_draft(uuid,integer,integer,jsonb) from public,anon;
grant execute on function public.admin_save_v4_challenge_test_draft(uuid,integer,integer,jsonb) to authenticated;
