create or replace function private.public_leaderboards()
returns jsonb
language sql
security definer
set search_path=''
as $function$
  with active_challenge as (
    select c.id from public.competitions c where c.status='active' order by c.created_at desc limit 1
  ),
  base as (
    select s.id as student_id,s.full_name,coalesce(mt.total_points,0)::integer total_points,
      case when coalesce(mt.total_points,0)>=400 then 'السلطاني'
        when coalesce(mt.total_points,0)>=300 then 'الملكي'
        when coalesce(mt.total_points,0)>=250 then 'الماسي'
        when coalesce(mt.total_points,0)>=200 then 'الذهبي'
        when coalesce(mt.total_points,0)>=150 then 'الفضي'
        when coalesce(mt.total_points,0)>=100 then 'البرونزي'
        when coalesce(mt.total_points,0)>=75 then 'الساعي' else 'بدون مستوى' end level_name,
      coalesce(nullif(btrim(s.group_level),''),'غير محددة') group_name
    from active_challenge c join public.students s on s.is_active=true
    left join public.student_monthly_totals mt on mt.competition_id=c.id and mt.student_id=s.id and mt.is_active=true
  ),
  overall_ranked as(select dense_rank() over(order by total_points desc) rn,full_name,total_points from base),
  overall as(select jsonb_agg(jsonb_build_object('rank',ranked.rn,'name',ranked.full_name,'points',ranked.total_points) order by ranked.rn,ranked.full_name collate "C") items from (select * from overall_ranked where rn<=10) ranked),
  group_ranked as(select group_name,full_name,total_points,dense_rank() over(partition by group_name order by total_points desc) rn from base),
  groups as(select group_name,jsonb_agg(jsonb_build_object('rank',rn,'name',full_name,'points',total_points) order by rn,full_name collate "C") items from group_ranked where rn<=10 group by group_name),
  level_ranked as(select level_name,full_name,total_points,dense_rank() over(partition by level_name order by total_points desc) rn from base where level_name<>'بدون مستوى'),
  levels as(select level_name,jsonb_agg(jsonb_build_object('rank',rn,'name',full_name,'points',total_points) order by rn,full_name collate "C") items from level_ranked where rn<=10 group by level_name)
  select jsonb_build_object('overall',coalesce((select items from overall),'[]'::jsonb),
    'groups',coalesce((select jsonb_object_agg(group_name,items) from groups),'{}'::jsonb),
    'levels',coalesce((select jsonb_object_agg(level_name,items) from levels),'{}'::jsonb),'updated_at',now());
$function$;
