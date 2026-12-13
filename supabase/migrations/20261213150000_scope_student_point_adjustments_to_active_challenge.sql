-- Scope student point adjustments strictly to the active challenge.
-- Repair the 14 entries created in the active challenge while preserving the archived challenge ledger.
create or replace function public.admin_adjust_student_points(
  p_student_id uuid,
  p_mode text,
  p_points integer,
  p_reason text default null
)
returns table(
  previous_total integer,
  new_total integer,
  points_delta integer,
  monthly_challenge_id uuid,
  weekly_challenge_id uuid
)
language plpgsql
set search_path to ''
as $function$
declare
  v_previous bigint;
  v_new bigint;
  v_delta integer;
  v_monthly uuid;
  v_weekly uuid;
begin
  if (select auth.uid()) is null
     or not coalesce((select private.is_active_admin()), false) then
    raise exception 'غير مصرح بتنفيذ تعديل النقاط';
  end if;

  if p_student_id is null or p_mode is null
     or p_mode not in ('add','subtract','set_total') or p_points is null then
    raise exception 'بيانات تعديل النقاط غير صحيحة';
  end if;

  perform 1 from public.students where id = p_student_id for update;
  if not found then raise exception 'الطالب غير موجود'; end if;

  -- Resolve and lock the active challenge before reading its ledger.
  select c.id into v_monthly
  from public.competitions c
  where c.status = 'active'
  order by c.month_start desc, c.created_at desc
  limit 1
  for update;

  if v_monthly is null then
    raise exception 'لا يوجد تحدٍ نشط؛ تم إيقاف تسجيل النقاط';
  end if;

  select coalesce(sum(pe.points_delta), 0)::bigint into v_previous
  from public.point_entries pe
  where pe.student_id = p_student_id
    and pe.competition_id = v_monthly;

  if p_mode = 'add' then
    if p_points <= 0 then raise exception 'عدد النقاط المضافة يجب أن يكون أكبر من صفر'; end if;
    v_delta := p_points;
  elsif p_mode = 'subtract' then
    if p_points <= 0 then raise exception 'عدد النقاط المخصومة يجب أن يكون أكبر من صفر'; end if;
    v_delta := -p_points;
  else
    if p_points < 0 then raise exception 'الإجمالي الجديد لا يمكن أن يكون سالبًا'; end if;
    v_delta := p_points - v_previous;
  end if;

  v_new := v_previous + v_delta;
  if v_new < 0 then raise exception 'لا يمكن أن يصبح إجمالي نقاط الطالب أقل من صفر'; end if;
  if v_new > 2147483647 then raise exception 'إجمالي النقاط أكبر من الحد المسموح'; end if;

  select w.id into v_weekly
  from public.weekly_challenges w
  where w.status = 'active' and w.competition_id = v_monthly
  order by w.created_at desc
  limit 1;

  if v_delta <> 0 then
    insert into public.point_entries (
      student_id, points_delta, competition_id, weekly_challenge_id,
      created_by, entry_type, adjustment_reason, previous_total, new_total
    ) values (
      p_student_id, v_delta, v_monthly, v_weekly,
      (select auth.uid()), 'adjustment', nullif(btrim(p_reason), ''),
      v_previous::integer, v_new::integer
    );
  end if;

  return query select v_previous::integer, v_new::integer, v_delta, v_monthly, v_weekly;
end;
$function$;

-- Rebuild the active challenge's ledger totals from the actual admin intent:
-- additions remain additions; "set total" rows represent the requested absolute total.
with ordered as (
  select pe.id, pe.student_id, pe.created_at, pe.points_delta,
         pe.new_total, pe.adjustment_reason,
         row_number() over (
           partition by pe.student_id order by pe.created_at, pe.id
         ) as rn,
         sum(case when pe.adjustment_reason like 'تعديل إجمالي%' then 1 else 0 end)
           over (
             partition by pe.student_id
             order by pe.created_at, pe.id
             rows between unbounded preceding and current row
           ) as set_group
  from public.point_entries pe
  where pe.competition_id = (select c.id from public.competitions c where c.status = 'active' order by c.month_start desc, c.created_at desc limit 1)
),
desired as (
  select o.*,
         sum(case
               when o.adjustment_reason like 'تعديل إجمالي%' then o.new_total
               else o.points_delta
             end) over (
               partition by o.student_id, o.set_group
               order by o.created_at, o.id
               rows between unbounded preceding and current row
             )::integer as corrected_total
  from ordered o
),
corrected as (
  select d.*,
         coalesce(lag(d.corrected_total) over (
           partition by d.student_id order by d.created_at, d.id
         ), 0)::integer as corrected_previous
  from desired d
)
update public.point_entries pe
set previous_total = c.corrected_previous,
    new_total = c.corrected_total,
    points_delta = c.corrected_total - c.corrected_previous
from corrected c
where pe.id = c.id
  and (
    pe.previous_total is distinct from c.corrected_previous
    or pe.new_total is distinct from c.corrected_total
    or pe.points_delta is distinct from (c.corrected_total - c.corrected_previous)
  );
