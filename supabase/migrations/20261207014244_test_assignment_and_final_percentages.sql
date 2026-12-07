-- Challenge-bound test assignment, reversible cancellation, and final percentages.
-- Existing test rows and attempts are preserved.
create or replace function public.admin_assign_student_tests(p_competition_id uuid,p_student_id uuid,p_hifz_count integer,p_tajweed boolean default false)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=(select auth.uid()); v_created integer:=0; v_student_id uuid; v_n integer; v_added integer[]:=array[]::integer[]; v_taj boolean:=false;
begin
 if v_user is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح بإدارة الاختبارات'; end if;
 if p_hifz_count is null or p_hifz_count not in(0,1,2) or (p_hifz_count=0 and not coalesce(p_tajweed,false)) then raise exception 'حدد اختبار حفظ أو اختبار تجويد على الأقل'; end if;
 if not exists(select 1 from public.competitions c where c.id=p_competition_id and c.status='active') then raise exception 'لا يوجد تحدي صفوة نشط للاختبارات'; end if;
 select s.id into v_student_id from public.students s where s.id=p_student_id and s.is_active for update;
 if v_student_id is null then raise exception 'الطالب غير موجود أو غير نشط'; end if;
 if p_hifz_count=1 then
  if not exists(select 1 from public.student_tests t where t.competition_id=p_competition_id and t.student_id=p_student_id and t.test_type='hifz' and t.test_number=1) then
   insert into public.student_tests(competition_id,student_id,test_type,test_number,created_by) values(p_competition_id,p_student_id,'hifz',1,v_user);v_created:=v_created+1;v_added:=array_append(v_added,1);
  end if;
 elsif p_hifz_count=2 then
  for v_n in 1..2 loop
   if not exists(select 1 from public.student_tests t where t.competition_id=p_competition_id and t.student_id=p_student_id and t.test_type='hifz' and t.test_number=v_n) then
    insert into public.student_tests(competition_id,student_id,test_type,test_number,created_by) values(p_competition_id,p_student_id,'hifz',v_n,v_user);v_created:=v_created+1;v_added:=array_append(v_added,v_n);
   end if;
  end loop;
 end if;
 if coalesce(p_tajweed,false) and not exists(select 1 from public.student_tests t where t.competition_id=p_competition_id and t.student_id=p_student_id and t.test_type='tajweed') then
  insert into public.student_tests(competition_id,student_id,test_type,test_number,created_by) values(p_competition_id,p_student_id,'tajweed',1,v_user);v_created:=v_created+1;v_taj:=true;
 end if;
 if v_created=0 then raise exception 'الاختبارات المحددة مضافة بالفعل؛ اختَر اختبارًا غير مضاف'; end if;
 return jsonb_build_object('created',v_created,'added_hifz_tests',to_jsonb(v_added),'added_tajweed',v_taj);
end;
$function$;
create or replace function public.admin_remove_student_test_assignment(p_test_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=(select auth.uid()); v_test public.student_tests%rowtype;
begin
 if v_user is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح بإلغاء إسناد الاختبارات'; end if;
 select t.* into v_test from public.student_tests t join public.competitions c on c.id=t.competition_id and c.status='active' where t.id=p_test_id for update of t;
 if not found then raise exception 'الاختبار غير موجود في التحدي الحالي أو تم إغلاق التحدي'; end if;
 delete from public.student_tests where id=p_test_id;
 return jsonb_build_object('student_id',v_test.student_id,'test_type',v_test.test_type,'test_number',v_test.test_number);
end;
$function$;
create or replace function public.student_tests_by_code(p_student_code text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_code text:=btrim(coalesce(p_student_code,'')); v_student_id uuid; v_competition_id uuid; v_payload jsonb;
 v_h integer:=0; v_t integer:=0; v_hc boolean:=false; v_tc boolean:=false; v_hp numeric(5,2); v_tp numeric(5,2); v_oc boolean:=false; v_op numeric(5,2);
begin
 if v_code !~ '^[0-9]{5}$' then raise exception 'كود الطالب غير صحيح'; end if;
 select s.id into v_student_id from public.students s where s.student_code=v_code and s.is_active=true limit 1;
 if v_student_id is null then return jsonb_build_object('tests','[]'::jsonb,'hifz_final_percent',null,'hifz_complete',false,'tajweed_final_percent',null,'tajweed_complete',false,'overall_final_percent',null,'overall_complete',false); end if;
 select c.id into v_competition_id from public.competitions c where c.status='active' order by c.month_start desc,c.created_at desc limit 1;
 if v_competition_id is null then return jsonb_build_object('tests','[]'::jsonb,'hifz_final_percent',null,'hifz_complete',false,'tajweed_final_percent',null,'tajweed_complete',false,'overall_final_percent',null,'overall_complete',false); end if;
 select count(*) into v_h from public.student_tests t where t.competition_id=v_competition_id and t.student_id=v_student_id and t.test_type='hifz';
 select count(*) into v_t from public.student_tests t where t.competition_id=v_competition_id and t.student_id=v_student_id and t.test_type='tajweed';
 v_hc:=v_h>0 and not exists(select 1 from public.student_tests t where t.competition_id=v_competition_id and t.student_id=v_student_id and t.test_type='hifz' and (t.approved_at is null or not exists(select 1 from public.student_test_attempts a where a.test_id=t.id and a.attempt_number=1) or (t.extra_attempt_type is not null and not exists(select 1 from public.student_test_attempts a where a.test_id=t.id and a.attempt_number=2))));
 v_tc:=v_t>0 and not exists(select 1 from public.student_tests t where t.competition_id=v_competition_id and t.student_id=v_student_id and t.test_type='tajweed' and (t.approved_at is null or not exists(select 1 from public.student_test_attempts a where a.test_id=t.id and a.attempt_number=1) or (t.extra_attempt_type is not null and not exists(select 1 from public.student_test_attempts a where a.test_id=t.id and a.attempt_number=2))));
 if v_hc then select round(avg(coalesce(a2.percentage,a1.percentage)),2) into v_hp from public.student_tests t join public.student_test_attempts a1 on a1.test_id=t.id and a1.attempt_number=1 left join public.student_test_attempts a2 on a2.test_id=t.id and a2.attempt_number=2 where t.competition_id=v_competition_id and t.student_id=v_student_id and t.test_type='hifz'; end if;
 if v_tc then select coalesce(a2.percentage,a1.percentage) into v_tp from public.student_tests t join public.student_test_attempts a1 on a1.test_id=t.id and a1.attempt_number=1 left join public.student_test_attempts a2 on a2.test_id=t.id and a2.attempt_number=2 where t.competition_id=v_competition_id and t.student_id=v_student_id and t.test_type='tajweed' limit 1; end if;
 v_oc:=v_h>0 and v_t>0 and v_hc and v_tc;if v_oc then v_op:=round((v_hp+v_tp)/2,2);end if;
 select jsonb_build_object('tests',coalesce((select jsonb_agg(jsonb_build_object('test_type',t.test_type,'test_number',t.test_number,'approved',t.approved_at is not null,'extra_attempt_type',t.extra_attempt_type,'attempts',coalesce((select jsonb_agg(jsonb_build_object('attempt_number',a.attempt_number,'attempt_kind',a.attempt_kind,'percentage',a.percentage) order by a.attempt_number) from public.student_test_attempts a where a.test_id=t.id),'[]'::jsonb)) order by t.test_type,t.test_number) from public.student_tests t where t.competition_id=v_competition_id and t.student_id=v_student_id),'[]'::jsonb),'hifz_complete',v_hc,'hifz_final_percent',v_hp,'tajweed_complete',v_tc,'tajweed_final_percent',v_tp,'overall_complete',v_oc,'overall_final_percent',v_op) into v_payload;
 return coalesce(v_payload,jsonb_build_object('tests','[]'::jsonb,'hifz_final_percent',null,'hifz_complete',false,'tajweed_final_percent',null,'tajweed_complete',false,'overall_final_percent',null,'overall_complete',false));
end;
$function$;
revoke all on function public.admin_assign_student_tests(uuid,uuid,integer,boolean) from public,anon;
revoke all on function public.admin_remove_student_test_assignment(uuid) from public,anon;
revoke all on function public.student_tests_by_code(text) from public,anon,authenticated;
grant execute on function public.admin_assign_student_tests(uuid,uuid,integer,boolean) to authenticated;
grant execute on function public.admin_remove_student_test_assignment(uuid) to authenticated;
grant execute on function public.student_tests_by_code(text) to service_role;