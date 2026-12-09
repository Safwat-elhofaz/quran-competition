
create or replace function public.admin_current_challenge_honor_boards()
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare v_user uuid := (select auth.uid()); v_result jsonb;
begin
  if v_user is null or not coalesce((select private.is_active_admin()),false) then
    raise exception 'غير مصرح بعرض لوحات الشرف';
  end if;
  with active_challenge as (
    select c.id,c.title from public.competitions c
    where c.status='active' order by c.created_at desc limit 1
  ),
  base as (
    select s.id student_id,s.full_name student_name,
      coalesce(mt.total_points,0)::integer points,
      coalesce(nullif(btrim(s.group_level),''),'غير محددة') group_name
    from active_challenge c
    join public.students s on s.is_active=true
    left join public.student_monthly_totals mt
      on mt.competition_id=c.id and mt.student_id=s.id
  ),
  overall_ranked as (
    select student_name,points,dense_rank() over(order by points desc)::integer rank from base
  ),
  overall as (
    select coalesce(jsonb_agg(jsonb_build_object('name',student_name,'points',points,'rank',rank)
      order by rank,student_name collate "C"),'[]'::jsonb) items
    from overall_ranked where rank<=10
  ),
  group_ranked as (
    select group_name,student_name,points,
      dense_rank() over(partition by group_name order by points desc)::integer rank from base
  ),
  groups as (
    select coalesce(jsonb_object_agg(group_name,items),'{}'::jsonb) items
    from (
      select group_name,jsonb_agg(jsonb_build_object('name',student_name,'points',points,'rank',rank)
        order by rank,student_name collate "C") items
      from group_ranked where rank<=10 group by group_name
    ) g
  )
  select jsonb_build_object('competition_id',c.id,'competition_title',c.title,
    'overall',(select items from overall),'groups',(select items from groups),'generated_at',now())
  into v_result from active_challenge c;
  if v_result is null then
    return jsonb_build_object('competition_id',null,'competition_title',null,
      'overall','[]'::jsonb,'groups','{}'::jsonb,'generated_at',now());
  end if;
  return v_result;
end;
$function$;
revoke all on function public.admin_current_challenge_honor_boards() from public,anon;
grant execute on function public.admin_current_challenge_honor_boards() to authenticated;
