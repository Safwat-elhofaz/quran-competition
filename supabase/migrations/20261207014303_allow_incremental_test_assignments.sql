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