create table if not exists public.student_tests (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  test_type text not null check (test_type in ('hifz','tajweed')),
  test_number smallint not null default 1 check (test_number in (1,2)),
  extra_attempt_type text check (extra_attempt_type in ('second_chance','improvement')),
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  unique (competition_id, student_id, test_type, test_number),
  check (test_type='hifz' or test_number=1)
);

create table if not exists public.student_test_attempts (
  id uuid primary key default gen_random_uuid(),
  test_id uuid not null references public.student_tests(id) on delete cascade,
  attempt_number smallint not null check (attempt_number in (1,2)),
  attempt_kind text not null check (attempt_kind in ('base','second_chance','improvement')),
  percentage numeric(5,2) not null check (percentage >= 0 and percentage <= 100),
  recorded_at timestamptz not null default now(),
  recorded_by uuid references auth.users(id) on delete set null,
  unique (test_id, attempt_number),
  check ((attempt_number=1 and attempt_kind='base') or (attempt_number=2 and attempt_kind in ('second_chance','improvement')))
);

create index if not exists student_tests_competition_student_idx on public.student_tests(competition_id,student_id);
create index if not exists student_test_attempts_test_idx on public.student_test_attempts(test_id,attempt_number);

alter table public.student_tests enable row level security;
alter table public.student_test_attempts enable row level security;
revoke all on public.student_tests from anon, authenticated;
revoke all on public.student_test_attempts from anon, authenticated;

create or replace function public.admin_assign_student_tests(
  p_competition_id uuid, p_student_id uuid, p_hifz_count integer, p_tajweed boolean default false
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_test_id uuid; v_created integer:=0; v_user uuid:=(select auth.uid());
begin
 if v_user is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح بإدارة الاختبارات'; end if;
 if p_hifz_count is null or p_hifz_count not in (0,1,2) or (p_hifz_count=0 and not coalesce(p_tajweed,false)) then raise exception 'حدد اختبار حفظ أو تجويد على الأقل'; end if;
 if not exists(select 1 from public.competitions c where c.id=p_competition_id and c.status='active') then raise exception 'لا يوجد تحدي صفوة نشط للاختبارات'; end if;
 if not exists(select 1 from public.students s where s.id=p_student_id and s.is_active) then raise exception 'الطالب غير موجود أو غير نشط'; end if;
 if exists(select 1 from public.student_tests t where t.competition_id=p_competition_id and t.student_id=p_student_id) then raise exception 'تم إسناد اختبارات لهذا الطالب في هذه النسخة بالفعل'; end if;
 for v_test_id in select null::uuid where false loop null; end loop;
 if p_hifz_count>=1 then insert into public.student_tests(competition_id,student_id,test_type,test_number,created_by) values(p_competition_id,p_student_id,'hifz',1,v_user); v_created:=v_created+1; end if;
 if p_hifz_count=2 then insert into public.student_tests(competition_id,student_id,test_type,test_number,created_by) values(p_competition_id,p_student_id,'hifz',2,v_user); v_created:=v_created+1; end if;
 if coalesce(p_tajweed,false) then insert into public.student_tests(competition_id,student_id,test_type,test_number,created_by) values(p_competition_id,p_student_id,'tajweed',1,v_user); v_created:=v_created+1; end if;
 return jsonb_build_object('created',v_created);
end;
$function$;

create or replace function public.admin_list_student_tests(p_competition_id uuid, p_student_id uuid default null)
returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_result jsonb;
begin
 if (select auth.uid()) is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح بعرض الاختبارات'; end if;
 select jsonb_build_object(
   'competition_id',c.id,'competition_title',c.title,
   'tests',coalesce((
     select jsonb_agg(jsonb_build_object(
       'id',t.id,'student_id',t.student_id,'student_name',s.full_name,'student_code',s.student_code,
       'test_type',t.test_type,'test_number',t.test_number,'extra_attempt_type',t.extra_attempt_type,
       'approved_at',t.approved_at,'attempts',coalesce((select jsonb_agg(jsonb_build_object(
         'attempt_number',a.attempt_number,'attempt_kind',a.attempt_kind,'percentage',a.percentage,
         'recorded_at',a.recorded_at) order by a.attempt_number) from public.student_test_attempts a where a.test_id=t.id),'[]'::jsonb)
     ) order by s.full_name,t.test_type,t.test_number)
     from public.student_tests t join public.students s on s.id=t.student_id
     where t.competition_id=c.id and (p_student_id is null or t.student_id=p_student_id)
   ),'[]'::jsonb)
 ) into v_result from public.competitions c where c.id=p_competition_id;
 return coalesce(v_result,jsonb_build_object('competition_id',p_competition_id,'tests','[]'::jsonb));
end;
$function$;

create or replace function public.admin_open_extra_test_attempt(p_test_id uuid,p_attempt_type text)
returns void
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=(select auth.uid()); v_test public.student_tests%rowtype;
begin
 if v_user is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح بإدارة الاختبارات'; end if;
 if p_attempt_type is null or p_attempt_type not in ('second_chance','improvement') then raise exception 'نوع الفرصة الإضافية غير صحيح'; end if;
 select * into v_test from public.student_tests where id=p_test_id for update;
 if not found then raise exception 'الاختبار غير موجود'; end if;
 if exists(select 1 from public.student_test_attempts where test_id=p_test_id and attempt_number=2) or v_test.extra_attempt_type is not null then raise exception 'تم استخدام الفرصة الإضافية لهذا الاختبار بالفعل'; end if;
 if not exists(select 1 from public.student_test_attempts where test_id=p_test_id and attempt_number=1) then raise exception 'سجل نتيجة الاختبار الأساسي أولًا'; end if;
 update public.student_tests set extra_attempt_type=p_attempt_type,approved_at=null,approved_by=null where id=p_test_id;
end;
$function$;

create or replace function public.admin_record_test_attempt(p_test_id uuid,p_attempt_number integer,p_percentage numeric)
returns void
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=(select auth.uid()); v_test public.student_tests%rowtype; v_kind text;
begin
 if v_user is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح بتسجيل نتائج الاختبارات'; end if;
 if p_attempt_number is null or p_attempt_number not in (1,2) or p_percentage is null or p_percentage<0 or p_percentage>100 then raise exception 'النسبة يجب أن تكون من 0 إلى 100'; end if;
 select * into v_test from public.student_tests where id=p_test_id for update;
 if not found then raise exception 'الاختبار غير موجود'; end if;
 if p_attempt_number=2 and v_test.extra_attempt_type is null then raise exception 'يجب تحديد نوع الفرصة الإضافية أولًا'; end if;
 if p_attempt_number=1 and v_test.extra_attempt_type is not null then raise exception 'تم فتح فرصة إضافية؛ لا يمكن تعديل نوع المحاولة الأساسية الآن'; end if;
 v_kind:=case when p_attempt_number=1 then 'base' else v_test.extra_attempt_type end;
 insert into public.student_test_attempts(test_id,attempt_number,attempt_kind,percentage,recorded_by)
 values(p_test_id,p_attempt_number,v_kind,p_percentage,v_user)
 on conflict(test_id,attempt_number) do update set percentage=excluded.percentage,recorded_at=now(),recorded_by=v_user,attempt_kind=excluded.attempt_kind;
 update public.student_tests set approved_at=null,approved_by=null where id=p_test_id;
end;
$function$;

create or replace function public.admin_approve_test(p_test_id uuid)
returns void
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=(select auth.uid()); v_test public.student_tests%rowtype;
begin
 if v_user is null or not coalesce((select private.is_active_admin()),false) then raise exception 'غير مصرح باعتماد الاختبارات'; end if;
 select * into v_test from public.student_tests where id=p_test_id for update;
 if not found then raise exception 'الاختبار غير موجود'; end if;
 if not exists(select 1 from public.student_test_attempts where test_id=p_test_id and attempt_number=1) then raise exception 'سجل النتيجة الأساسية أولًا'; end if;
 if v_test.extra_attempt_type is not null and not exists(select 1 from public.student_test_attempts where test_id=p_test_id and attempt_number=2) then raise exception 'سجل نتيجة الفرصة الإضافية أو ألغِ فتحها قبل الاعتماد'; end if;
 update public.student_tests set approved_at=now(),approved_by=v_user where id=p_test_id;
end;
$function$;

create or replace function public.student_tests_by_code(p_student_code text)
returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare v_code text:=btrim(coalesce(p_student_code,'')); v_student_id uuid; v_competition_id uuid; v_payload jsonb;
begin
 if v_code !~ '^[0-9]{5}$' then raise exception 'كود الطالب غير صحيح'; end if;
 select id into v_student_id from public.students where student_code=v_code and is_active=true limit 1;
 if v_student_id is null then return jsonb_build_object('tests','[]'::jsonb,'hifz_final_percent',null,'hifz_complete',false); end if;
 select id into v_competition_id from public.competitions where status='active' order by month_start desc,created_at desc limit 1;
 if v_competition_id is null then select id into v_competition_id from public.competitions order by created_at desc limit 1; end if;
 if v_competition_id is null then return jsonb_build_object('tests','[]'::jsonb,'hifz_final_percent',null,'hifz_complete',false); end if;
 select jsonb_build_object(
  'tests',coalesce((select jsonb_agg(jsonb_build_object(
    'test_type',t.test_type,'test_number',t.test_number,'approved',t.approved_at is not null,
    'attempts',coalesce((select jsonb_agg(jsonb_build_object('attempt_number',a.attempt_number,'percentage',a.percentage) order by a.attempt_number) from public.student_test_attempts a where a.test_id=t.id),'[]'::jsonb)
  ) order by t.test_type,t.test_number) from public.student_tests t where t.competition_id=v_competition_id and t.student_id=v_student_id),'[]'::jsonb),
  'hifz_complete',coalesce((select count(*)>0 and bool_and(t.approved_at is not null) from public.student_tests t where t.competition_id=v_competition_id and t.student_id=v_student_id and t.test_type='hifz'),false),
  'hifz_final_percent',(select round(avg((select a.percentage from public.student_test_attempts a where a.test_id=t.id order by a.attempt_number desc limit 1)),2)
    from public.student_tests t where t.competition_id=v_competition_id and t.student_id=v_student_id and t.test_type='hifz'
    and t.approved_at is not null
    and (select count(*) from public.student_tests h where h.competition_id=v_competition_id and h.student_id=v_student_id and h.test_type='hifz')=
        (select count(*) from public.student_tests h where h.competition_id=v_competition_id and h.student_id=v_student_id and h.test_type='hifz' and h.approved_at is not null)
  ))
 into v_payload;
 return coalesce(v_payload,jsonb_build_object('tests','[]'::jsonb,'hifz_final_percent',null,'hifz_complete',false));
end;
$function$;

revoke all on function public.admin_assign_student_tests(uuid,uuid,integer,boolean) from public,anon;
revoke all on function public.admin_list_student_tests(uuid,uuid) from public,anon;
revoke all on function public.admin_open_extra_test_attempt(uuid,text) from public,anon;
revoke all on function public.admin_record_test_attempt(uuid,integer,numeric) from public,anon;
revoke all on function public.admin_approve_test(uuid) from public,anon;
revoke all on function public.student_tests_by_code(text) from public,anon,authenticated;
grant execute on function public.admin_assign_student_tests(uuid,uuid,integer,boolean) to authenticated;
grant execute on function public.admin_list_student_tests(uuid,uuid) to authenticated;
grant execute on function public.admin_open_extra_test_attempt(uuid,text) to authenticated;
grant execute on function public.admin_record_test_attempt(uuid,integer,numeric) to authenticated;
grant execute on function public.admin_approve_test(uuid) to authenticated;
grant execute on function public.student_tests_by_code(text) to service_role;
