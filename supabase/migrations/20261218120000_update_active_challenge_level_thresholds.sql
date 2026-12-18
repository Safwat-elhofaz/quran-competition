-- Apply the new achievement-level thresholds from the currently active challenge onward.
-- Historical challenge snapshots and archived challenge records are intentionally untouched.
do $migration$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  -- Student profile classification and next-level progress (active challenge totals).
  select pg_get_functiondef('private.student_lookup_by_code_internal(text)'::regprocedure) into v_def;
  v_old := 'case when total_points>=400 then ''السلطاني'' when total_points>=300 then ''الملكي'' when total_points>=250 then ''الماسي''
      when total_points>=200 then ''الذهبي'' when total_points>=150 then ''الفضي''
      when total_points>=100 then ''البرونزي'' when total_points>=75 then ''الساعي'' else ''بدون مستوى'' end';
  v_new := 'case when total_points>=500 then ''السلطاني'' when total_points>=400 then ''الملكي'' when total_points>=300 then ''الماسي''
      when total_points>=250 then ''الذهبي'' when total_points>=200 then ''الفضي''
      when total_points>=150 then ''البرونزي'' when total_points>=100 then ''الساعي'' else ''بدون مستوى'' end';
  if position(v_old in v_def)=0 then raise exception 'Unexpected student level classification; stopped safely.'; end if;
  v_def := replace(v_def,v_old,v_new);
  v_old := '''next_level'',case when t.total_points<75 then ''الساعي'' when t.total_points<100 then ''البرونزي''
        when t.total_points<150 then ''الفضي'' when t.total_points<200 then ''الذهبي''
        when t.total_points<250 then ''الماسي'' when t.total_points<300 then ''الملكي'' when t.total_points<400 then ''السلطاني'' else null end';
  v_new := '''next_level'',case when t.total_points<100 then ''الساعي'' when t.total_points<150 then ''البرونزي''
        when t.total_points<200 then ''الفضي'' when t.total_points<250 then ''الذهبي''
        when t.total_points<300 then ''الماسي'' when t.total_points<400 then ''الملكي'' when t.total_points<500 then ''السلطاني'' else null end';
  if position(v_old in v_def)=0 then raise exception 'Unexpected next-level labels; stopped safely.'; end if;
  v_def := replace(v_def,v_old,v_new);
  v_old := '''next_level_points'',case when t.total_points<75 then 75 when t.total_points<100 then 100
        when t.total_points<150 then 150 when t.total_points<200 then 200 when t.total_points<250 then 250
        when t.total_points<300 then 300 when t.total_points<400 then 400 else null end';
  v_new := '''next_level_points'',case when t.total_points<100 then 100 when t.total_points<150 then 150
        when t.total_points<200 then 200 when t.total_points<250 then 250 when t.total_points<300 then 300
        when t.total_points<400 then 400 when t.total_points<500 then 500 else null end';
  if position(v_old in v_def)=0 then raise exception 'Unexpected next-level points; stopped safely.'; end if;
  execute replace(v_def,v_old,v_new);

  -- Target-group progress in the student profile.
  select pg_get_functiondef('public.student_lookup_by_code(text)'::regprocedure) into v_def;
  v_old := 'case v_group
    when ''الساعي'' then 75 when ''البرونزي'' then 100 when ''الفضي'' then 150
    when ''الذهبي'' then 200 when ''الماسي'' then 250 when ''السلطاني'' then 400 when ''الملكي'' then 300 else null end';
  v_new := 'case v_group
    when ''الساعي'' then 100 when ''البرونزي'' then 150 when ''الفضي'' then 200
    when ''الذهبي'' then 250 when ''الماسي'' then 300 when ''الملكي'' then 400 when ''السلطاني'' then 500 else null end';
  if position(v_old in v_def)=0 then raise exception 'Unexpected target group thresholds; stopped safely.'; end if;
  execute replace(v_def,v_old,v_new);

  -- Public leaderboard: its source is already scoped to the active challenge.
  select pg_get_functiondef('private.public_leaderboards()'::regprocedure) into v_def;
  v_old := 'when coalesce(mt.total_points,0)>=400 then ''السلطاني''
        when coalesce(mt.total_points,0)>=300 then ''الملكي''
        when coalesce(mt.total_points,0)>=250 then ''الماسي''
        when coalesce(mt.total_points,0)>=200 then ''الذهبي''
        when coalesce(mt.total_points,0)>=150 then ''الفضي''
        when coalesce(mt.total_points,0)>=100 then ''البرونزي''
        when coalesce(mt.total_points,0)>=75 then ''الساعي''';
  v_new := 'when coalesce(mt.total_points,0)>=500 then ''السلطاني''
        when coalesce(mt.total_points,0)>=400 then ''الملكي''
        when coalesce(mt.total_points,0)>=300 then ''الماسي''
        when coalesce(mt.total_points,0)>=250 then ''الذهبي''
        when coalesce(mt.total_points,0)>=200 then ''الفضي''
        when coalesce(mt.total_points,0)>=150 then ''البرونزي''
        when coalesce(mt.total_points,0)>=100 then ''الساعي''';
  if position(v_old in v_def)=0 then raise exception 'Unexpected active leaderboard thresholds; stopped safely.'; end if;
  execute replace(v_def,v_old,v_new);

  -- Target achievement issuance uses the same active challenge points.
  select pg_get_functiondef('private.issue_target_achievement_awards_internal(uuid,uuid,boolean)'::regprocedure) into v_def;
  v_old := 'when ''الساعي'' then 1 when ''البرونزي'' then 2 when ''الفضي'' then 3
    when ''الذهبي'' then 4 when ''الماسي'' then 5 when ''السلطاني'' then 7 when ''الملكي'' then 6 else null end';
  v_new := 'when ''الساعي'' then 1 when ''البرونزي'' then 2 when ''الفضي'' then 3
    when ''الذهبي'' then 4 when ''الماسي'' then 5 when ''الملكي'' then 6 when ''السلطاني'' then 7 else null end';
  if position(v_old in v_def)=0 then raise exception 'Unexpected target award rank mapping; stopped safely.'; end if;
  v_def := replace(v_def,v_old,v_new);
  v_old := 'when v_points>=400 then 7 when v_points>=300 then 6 when v_points>=250 then 5
    when v_points>=200 then 4 when v_points>=150 then 3
    when v_points>=100 then 2 when v_points>=75 then 1 else 0 end';
  v_new := 'when v_points>=500 then 7 when v_points>=400 then 6 when v_points>=300 then 5
    when v_points>=250 then 4 when v_points>=200 then 3
    when v_points>=150 then 2 when v_points>=100 then 1 else 0 end';
  if position(v_old in v_def)=0 then raise exception 'Unexpected target award point thresholds; stopped safely.'; end if;
  execute replace(v_def,v_old,v_new);

  -- Rank awards for a challenge being finalized use that challenge's own points.
  select pg_get_functiondef('private.issue_competition_rank_awards(uuid)'::regprocedure) into v_def;
  v_old := 'case when coalesce(mt.total_points,0)>=400 then 7 when coalesce(mt.total_points,0)>=300 then 6 when coalesce(mt.total_points,0)>=250 then 5
        when coalesce(mt.total_points,0)>=200 then 4 when coalesce(mt.total_points,0)>=150 then 3
        when coalesce(mt.total_points,0)>=100 then 2 when coalesce(mt.total_points,0)>=75 then 1 else 0 end';
  v_new := 'case when coalesce(mt.total_points,0)>=500 then 7 when coalesce(mt.total_points,0)>=400 then 6 when coalesce(mt.total_points,0)>=300 then 5
        when coalesce(mt.total_points,0)>=250 then 4 when coalesce(mt.total_points,0)>=200 then 3
        when coalesce(mt.total_points,0)>=150 then 2 when coalesce(mt.total_points,0)>=100 then 1 else 0 end';
  if position(v_old in v_def)=0 then raise exception 'Unexpected challenge award level thresholds; stopped safely.'; end if;
  execute replace(v_def,v_old,v_new);
end;
$migration$;