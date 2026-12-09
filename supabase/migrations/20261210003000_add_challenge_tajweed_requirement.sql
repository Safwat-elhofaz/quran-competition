
-- Per-student, per-challenge tajweed requirement with editable admin history.
create table if not exists public.student_test_requirements (
  competition_id uuid not null references public.competitions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  tajweed_required boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  primary key (competition_id, student_id)
);
alter table public.student_test_requirements enable row level security;
revoke all on public.student_test_requirements from public, anon, authenticated;

insert into public.student_test_requirements (competition_id, student_id, tajweed_required)
select distinct competition_id, student_id, true
from public.student_tests
on conflict (competition_id, student_id) do nothing;

create or replace function private.ensure_student_test_requirement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.student_test_requirements (competition_id, student_id, tajweed_required)
  values (new.competition_id, new.student_id, true)
  on conflict (competition_id, student_id) do nothing;
  return new;
end;
$$;
drop trigger if exists student_tests_ensure_requirement on public.student_tests;
create trigger student_tests_ensure_requirement
after insert on public.student_tests
for each row execute function private.ensure_student_test_requirement();

create or replace function public.admin_set_student_tajweed_requirement(
  p_competition_id uuid, p_student_id uuid, p_tajweed_required boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_user uuid := (select auth.uid()); v_saved boolean;
begin
  if v_user is null or not coalesce((select private.is_active_admin()), false) then
    raise exception 'غير مصرح بتعديل حالة التجويد';
  end if;
  if p_tajweed_required is null then raise exception 'حدد حالة التجويد'; end if;
  if not exists (select 1 from public.competitions c where c.id=p_competition_id and c.status='active') then
    raise exception 'لا يمكن تعديل حالة التجويد إلا في التحدي النشط';
  end if;
  if not exists (select 1 from public.student_tests t where t.competition_id=p_competition_id and t.student_id=p_student_id) then
    raise exception 'لا توجد اختبارات مسندة لهذا الطالب في التحدي الحالي';
  end if;
  insert into public.student_test_requirements
    (competition_id,student_id,tajweed_required,updated_at,updated_by)
  values (p_competition_id,p_student_id,p_tajweed_required,now(),v_user)
  on conflict (competition_id,student_id) do update
    set tajweed_required=excluded.tajweed_required,updated_at=now(),updated_by=v_user
  returning tajweed_required into v_saved;
  insert into public.admin_audit_logs(admin_user_id,action,entity_type,entity_id,details)
  values(v_user,'update','student_test_requirement',p_student_id::text,
    jsonb_build_object('competition_id',p_competition_id,'tajweed_required',p_tajweed_required,'updated_at',now()));
  return jsonb_build_object('tajweed_required',v_saved,'updated_at',now());
end;
$$;
revoke all on function public.admin_set_student_tajweed_requirement(uuid,uuid,boolean) from public,anon;
grant execute on function public.admin_set_student_tajweed_requirement(uuid,uuid,boolean) to authenticated;

create or replace function public.admin_list_student_tests(p_competition_id uuid,p_student_id uuid default null)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_result jsonb;
begin
 if (select auth.uid()) is null or not coalesce((select private.is_active_admin()),false) then
   raise exception 'غير مصرح بعرض الاختبارات';
 end if;
 select jsonb_build_object('competition_id',c.id,'competition_title',c.title,'tests',coalesce((
   select jsonb_agg(jsonb_build_object(
     'id',t.id,'student_id',t.student_id,'student_name',s.full_name,'student_code',s.student_code,
     'test_type',t.test_type,'test_number',t.test_number,'extra_attempt_type',t.extra_attempt_type,
     'approved_at',t.approved_at,'v4_drafts',t.v4_drafts,
     'tajweed_required',coalesce(r.tajweed_required,true),'tajweed_updated_at',r.updated_at,'tajweed_updated_by',r.updated_by,
     'attempts',coalesce((select jsonb_agg(jsonb_build_object(
       'attempt_number',a.attempt_number,'attempt_kind',a.attempt_kind,'percentage',a.percentage,
       'recorded_at',a.recorded_at,'engine_version',a.engine_version,'result_data',a.result_data
     ) order by a.attempt_number) from public.student_test_attempts a where a.test_id=t.id),'[]'::jsonb)
   ) order by s.full_name,t.test_type,t.test_number)
   from public.student_tests t join public.students s on s.id=t.student_id
   left join public.student_test_requirements r on r.competition_id=t.competition_id and r.student_id=t.student_id
   where t.competition_id=c.id and (p_student_id is null or t.student_id=p_student_id)
 ),'[]'::jsonb)) into v_result from public.competitions c where c.id=p_competition_id;
 return coalesce(v_result,jsonb_build_object('competition_id',p_competition_id,'tests','[]'::jsonb));
end;
$function$;
revoke all on function public.admin_list_student_tests(uuid,uuid) from public,anon;
grant execute on function public.admin_list_student_tests(uuid,uuid) to authenticated;
