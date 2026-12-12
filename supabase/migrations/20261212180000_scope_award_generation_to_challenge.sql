-- Keep every award tied to progress in its own challenge, never lifetime points.
-- Existing archived challenge awards are untouched. Only initial carry-over awards on the active
-- challenge are revoked; their rows remain available for audit/history.

do $migration$
declare
  v_target_fn text;
  v_rank_fn text;
  v_old_target constant text := $old_target$
  select coalesce(total_points,0)::integer into v_points
   from public.student_lifetime_totals where student_id=p_student_id;
$old_target$;
  v_new_target constant text := $new_target$
  select coalesce(mt.total_points,0)::integer into v_points
   from public.student_monthly_totals mt
   where mt.student_id=p_student_id and mt.competition_id=p_competition_id and mt.is_active;
$new_target$;
  v_old_rank constant text := $old_rank$
  with lifetime as (
    select s.id,s.full_name,s.student_code,s.group_level,coalesce(lt.total_points,0)::integer as lifetime_points,
      case when coalesce(lt.total_points,0)>=400 then 7 when coalesce(lt.total_points,0)>=300 then 6 when coalesce(lt.total_points,0)>=250 then 5
        when coalesce(lt.total_points,0)>=200 then 4 when coalesce(lt.total_points,0)>=150 then 3
        when coalesce(lt.total_points,0)>=100 then 2 when coalesce(lt.total_points,0)>=75 then 1 else 0 end as current_level_rank
    from public.students s left join public.student_lifetime_totals lt on lt.student_id=s.id
    where s.is_active=true and s.group_level is not null
  ), ranked as (
    select *,dense_rank() over(partition by current_level_rank order by lifetime_points desc) as level_leader_rank
    from lifetime where current_level_rank>0
  )
$old_rank$;
  v_new_rank constant text := $new_rank$
  with challenge_totals as (
    select s.id,s.full_name,s.student_code,s.group_level,coalesce(mt.total_points,0)::integer as challenge_points,
      case when coalesce(mt.total_points,0)>=400 then 7 when coalesce(mt.total_points,0)>=300 then 6 when coalesce(mt.total_points,0)>=250 then 5
        when coalesce(mt.total_points,0)>=200 then 4 when coalesce(mt.total_points,0)>=150 then 3
        when coalesce(mt.total_points,0)>=100 then 2 when coalesce(mt.total_points,0)>=75 then 1 else 0 end as current_level_rank
    from public.students s
    left join public.student_monthly_totals mt
      on mt.student_id=s.id and mt.competition_id=p_competition_id and mt.is_active
    where s.is_active=true and s.group_level is not null
  ), ranked as (
    select *,dense_rank() over(partition by current_level_rank order by challenge_points desc) as level_leader_rank
    from challenge_totals where current_level_rank>0 and challenge_points>0
  )
$new_rank$;
  v_old_select constant text := $old_select$
  select id,full_name,student_code,p_competition_id,v_competition.title,v_competition.month_start,
    'higher_group_leader','وسام التميز',group_level,level_leader_rank,lifetime_points
  from ranked
$old_select$;
  v_new_select constant text := $new_select$
  select id,full_name,student_code,p_competition_id,v_competition.title,v_competition.month_start,
    'higher_group_leader','وسام التميز',group_level,level_leader_rank,challenge_points
  from ranked
$new_select$;
begin
  select pg_get_functiondef('private.issue_target_achievement_awards_internal(uuid,uuid,boolean)'::regprocedure)
    into v_target_fn;
  if position(v_old_target in v_target_fn)>0 then
    v_target_fn:=replace(v_target_fn,v_old_target,v_new_target);
  elsif position(v_new_target in v_target_fn)=0 then
    raise exception 'Unexpected target award points source; migration stopped safely.';
  end if;
  execute v_target_fn;

  select pg_get_functiondef('private.issue_competition_rank_awards(uuid)'::regprocedure)
    into v_rank_fn;
  if position(v_old_rank in v_rank_fn)>0 then
    v_rank_fn:=replace(v_rank_fn,v_old_rank,v_new_rank);
  elsif position(v_new_rank in v_rank_fn)=0 then
    raise exception 'Unexpected rank award points source; migration stopped safely.';
  end if;
  if position(v_old_select in v_rank_fn)>0 then
    v_rank_fn:=replace(v_rank_fn,v_old_select,v_new_select);
  elsif position(v_new_select in v_rank_fn)=0 then
    raise exception 'Unexpected higher-group award insert; migration stopped safely.';
  end if;
  execute v_rank_fn;
end;
$migration$;

-- Remove carry-over awards that were seeded at the exact start of the current challenge
-- using the previous lifetime total. Keep the rows and reason for audit; do not touch archives.
with active_challenge as (
  select id,created_at from public.competitions
  where status='active' order by month_start desc,created_at desc limit 1
)
update public.achievement_awards a
set status='revoked',
    revoked_at=now(),
    revoked_by=null,
    revoke_reason='تصحيح تلقائي: أوسمة النسخة السابقة لا تنتقل إلى تحدٍ جديد؛ يُحتفظ بالسجل للأرشيف.'
from active_challenge c
where a.competition_id=c.id
  and a.status='active'
  and a.earned_at<=c.created_at + interval '1 minute'
  and a.points_at_award>coalesce((
    select mt.total_points from public.student_monthly_totals mt
    where mt.competition_id=c.id and mt.student_id=a.student_id and mt.is_active
  ),0);
