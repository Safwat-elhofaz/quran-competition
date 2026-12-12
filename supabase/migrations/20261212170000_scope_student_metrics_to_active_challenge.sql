-- Preserve stable student identity and historical records; calculate all challenge metrics from the active challenge.
do $migration$
declare
  v_internal text;
  v_public text;
  v_old_totals constant text := $old_totals$
  with totals as (
    select s.id,s.full_name,s.student_code,s.group_level,coalesce(sum(pe.points_delta),0)::integer as total_points
    from public.students s left join public.point_entries pe on pe.student_id=s.id
    where s.is_active group by s.id,s.full_name,s.student_code,s.group_level
  ), classified as (
$old_totals$;
  v_new_totals constant text := $new_totals$
  with monthly_active as (
    select id,title,month_start from public.competitions
    where status='active' order by month_start desc,created_at desc limit 1
  ), totals as (
    select s.id,s.full_name,s.student_code,s.group_level,
      coalesce(mt.total_points,0)::integer as total_points
    from public.students s
    left join monthly_active ma on true
    left join public.student_monthly_totals mt
      on mt.competition_id=ma.id and mt.student_id=s.id and mt.is_active
    where s.is_active
  ), classified as (
$new_totals$;
  v_old_monthly constant text := $old_monthly$
  monthly_active as (select id,title,month_start from public.competitions where status='active' order by month_start desc,created_at desc limit 1),
$old_monthly$;
  v_old_weekly constant text := $old_weekly$
  ), weekly_active as (
    select id,title,week_number,week_start,week_end,competition_id
    from public.weekly_challenges where status='active' order by created_at desc limit 1
  ),
$old_weekly$;
  v_new_weekly constant text := $new_weekly$
  ), weekly_active as (
    select w.id,w.title,w.week_number,w.week_start,w.week_end,w.competition_id
    from public.weekly_challenges w
    join monthly_active ma on ma.id=w.competition_id
    where w.status='active' order by w.created_at desc limit 1
  ),
$new_weekly$;
  v_old_fallback constant text := $old_fallback$
  if v_active_competition_id is null then
    select id into v_active_competition_id from public.competitions
     order by month_start desc,created_at desc limit 1;
  end if;
$old_fallback$;
  v_old_new_awards constant text := $old_new_awards$
      from public.achievement_awards a where a.student_id=v_student_id and a.status='active' and a.greeting_seen_at is null
$old_new_awards$;
  v_new_new_awards constant text := $new_new_awards$
      from public.achievement_awards a where a.student_id=v_student_id and a.status='active'
        and a.competition_id=v_active_competition_id and a.greeting_seen_at is null
$new_new_awards$;
begin
  select pg_get_functiondef('private.student_lookup_by_code_internal(text)'::regprocedure) into v_internal;
  if position(v_old_totals in v_internal)>0 then
    v_internal:=replace(v_internal,v_old_totals,v_new_totals);
  elsif position(v_new_totals in v_internal)=0 then
    raise exception 'Unexpected student totals query; migration stopped safely.';
  end if;
  if position(v_old_monthly in v_internal)>0 then
    v_internal:=replace(v_internal,v_old_monthly,'');
  elsif position(v_old_monthly in v_internal)=0 then
    raise exception 'Unexpected monthly_active CTE; migration stopped safely.';
  end if;
  if position(v_old_weekly in v_internal)>0 then
    v_internal:=replace(v_internal,v_old_weekly,v_new_weekly);
  elsif position(v_new_weekly in v_internal)=0 then
    raise exception 'Unexpected weekly_active CTE; migration stopped safely.';
  end if;
  execute v_internal;

  select pg_get_functiondef('public.student_lookup_by_code(text)'::regprocedure) into v_public;
  if position(v_old_fallback in v_public)>0 then
    v_public:=replace(v_public,v_old_fallback,'');
  end if;
  if position(v_old_new_awards in v_public)>0 then
    v_public:=replace(v_public,v_old_new_awards,v_new_new_awards);
  elsif position(v_new_new_awards in v_public)=0 then
    raise exception 'Unexpected new-award query; migration stopped safely.';
  end if;
  execute v_public;
end;
$migration$;
