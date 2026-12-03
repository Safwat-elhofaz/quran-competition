begin;

-- Keep the currently running cycle and all of its points/weeks intact.
-- Only rename its display title to the agreed pilot-edition name.
update public.competitions
set title = 'النسخة التجريبية'
where status = 'active'
  and title is distinct from 'النسخة التجريبية';

update public.achievement_awards a
set competition_title = 'النسخة التجريبية'
from public.competitions c
where a.competition_id = c.id
  and c.status = 'active'
  and a.competition_title is distinct from 'النسخة التجريبية';

-- Extend the existing weekly-number constraint from five to six.
alter table public.weekly_challenges
  drop constraint if exists weekly_challenges_week_number_check;

alter table public.weekly_challenges
  add constraint weekly_challenges_week_number_check
  check (week_number >= 1 and week_number <= 6);

-- Preserve the existing weekly-start flow and validations; allow week six.
create or replace function public.admin_start_weekly_challenge(
  p_week_number smallint,
  p_week_start date,
  p_week_end date
)
returns table(
  id uuid,
  competition_id uuid,
  week_number smallint,
  title text,
  week_start date,
  week_end date
)
language plpgsql
set search_path to ''
as $function$
declare
  v_competition_id uuid;
  v_month_start date;
  v_month_end date;
  v_title text;
  v_id uuid;
begin
  if (select auth.uid()) is null or not coalesce((select private.is_active_admin()),false) then
    raise exception 'غير مصرح ببدء التحدي الأسبوعي';
  end if;
  if p_week_number is null or p_week_number < 1 or p_week_number > 6 then
    raise exception 'اختر أسبوعًا من الأول إلى السادس';
  end if;
  if p_week_start is null or p_week_end is null or p_week_end < p_week_start then
    raise exception 'تأكد من صحة تاريخ البداية والنهاية';
  end if;
  select c.id,c.month_start,c.month_end into v_competition_id,v_month_start,v_month_end
  from public.competitions c where c.status='active'
  order by c.created_at desc limit 1 for update;
  if v_competition_id is null then raise exception 'ابدأ تحدي الصفوة أولًا قبل بدء الأسابيع'; end if;
  if p_week_start < v_month_start or (v_month_end is not null and p_week_end > v_month_end) then
    raise exception 'يجب أن تكون فترة الأسبوع داخل فترة تحدي الصفوة المحددة';
  end if;
  if exists(select 1 from public.weekly_challenges w where w.status='active') then
    raise exception 'يوجد أسبوع نشط بالفعل؛ أنهِه أولًا';
  end if;
  if exists(select 1 from public.weekly_challenges w where w.competition_id=v_competition_id and w.week_number=p_week_number) then
    raise exception 'هذا الأسبوع تم استخدامه بالفعل في تحدي الصفوة';
  end if;
  v_title := 'الأسبوع ' || (array['الأول','الثاني','الثالث','الرابع','الخامس','السادس'])[p_week_number];
  insert into public.weekly_challenges(competition_id,week_number,week_start,week_end,title,status,created_by)
  values(v_competition_id,p_week_number,p_week_start,p_week_end,v_title,'active',(select auth.uid()))
  returning weekly_challenges.id into v_id;
  return query select w.id,w.competition_id,w.week_number,w.title,w.week_start,w.week_end
  from public.weekly_challenges w where w.id=v_id;
end;
$function$;

-- The current row is the pilot edition. Future rows receive sequential edition names.
create or replace function public.admin_start_monthly_challenge(
  p_month_start date,
  p_month_end date
)
returns public.competitions
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_row public.competitions;
  v_version integer;
  v_version_label text;
begin
  if (select auth.uid()) is null or not coalesce((select private.is_active_admin()),false) then
    raise exception 'غير مصرح ببدء تحدي الصفوة';
  end if;
  if p_month_start is null or p_month_end is null or p_month_end < p_month_start then
    raise exception 'تأكد من صحة تاريخ بداية ونهاية تحدي الصفوة';
  end if;
  if exists(select 1 from public.competitions where status='active') then
    raise exception 'يوجد تحدي صفوة نشط بالفعل';
  end if;

  select count(*)::integer + 1
  into v_version
  from public.competitions
  where title <> 'النسخة التجريبية';

  v_version_label := (array[
    'الأولى','الثانية','الثالثة','الرابعة','الخامسة',
    'السادسة','السابعة','الثامنة','التاسعة','العاشرة'
  ])[v_version];

  if v_version_label is null then
    v_version_label := 'رقم ' || v_version::text;
  end if;

  insert into public.competitions(month_start,month_end,title,status)
  values(
    p_month_start,
    p_month_end,
    'تحدي الصفوة – النسخة ' || v_version_label,
    'active'
  )
  returning * into v_row;

  return v_row;
end;
$function$;

commit;