/* Independent V4 test persistence bridge.
 * This module is intentionally isolated from tests.js (challenge-test lifecycle).
 * It does not calculate scores or generate questions; V4 remains the source of truth.
 */
(() => {
  "use strict";

  const TABLE = "independent_tests";
  const fail = (message) => { throw new Error(message); };

  async function requireAdmin(db) {
    const auth = await db.auth.getUser();
    if (auth.error || !auth.data?.user) fail("انتهت جلسة المشرف. سجل الدخول مرة أخرى.");
    const user = auth.data.user;
    const profile = await db.from("admin_profiles")
      .select("user_id,display_name,is_active")
      .eq("user_id", user.id)
      .maybeSingle();
    if (profile.error) throw profile.error;
    if (!profile.data?.is_active) fail("الحساب غير مصرح له بإدارة الاختبارات المستقلة.");
    return {
      id: user.id,
      name: profile.data.display_name || user.email || "مشرف"
    };
  }

  function required(value, label) {
    if (value === undefined || value === null || String(value).trim() === "") {
      fail("بيانات ناقصة: " + label);
    }
    return value;
  }

  async function createDraft(db, input) {
    const actor = await requireAdmin(db);
    required(input?.studentId, "الطالب");
    required(input?.studentName, "اسم الطالب");
    required(input?.studentCode, "كود الطالب");
    const row = {
      student_id: input.studentId,
      student_name: String(input.studentName),
      student_code: String(input.studentCode),
      student_group: String(input.studentGroup || "غير محددة"),
      test_type: String(input.testType || "غير محدد"),
      scope_label: String(input.scopeLabel || ""),
      retest_of: input.retestOf || null,
      status: "draft",
      draft_state: input.draftState || {},
      draft_version: 1,
      created_by: actor.id,
      updated_by: actor.id,
      created_by_name: actor.name
    };
    const result = await db.from(TABLE).insert(row).select("*").single();
    if (result.error) throw result.error;
    return result.data;
  }

  // Compare-and-swap: a stale tab/admin cannot overwrite a newer shared draft.
  async function saveDraft(db, id, expectedVersion, draftState, metadata = {}) {
    const actor = await requireAdmin(db);
    if (!Number.isInteger(expectedVersion) || expectedVersion < 1) fail("إصدار المسودة غير صالح.");
    const patch = {
      draft_state: required(draftState, "بيانات المسودة"),
      draft_version: expectedVersion + 1,
      updated_by: actor.id
    };
    if (metadata.testType) patch.test_type = String(metadata.testType);
    if (metadata.scopeLabel !== undefined) patch.scope_label = String(metadata.scopeLabel);
    const result = await db.from(TABLE).update(patch)
      .eq("id", id).eq("status", "draft").eq("draft_version", expectedVersion)
      .select("*").maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) fail("المسودة اتحدثت من مشرف آخر. حدّث القائمة وافتح أحدث نسخة قبل الاستكمال.");
    return result.data;
  }

  async function complete(db, id, expectedVersion, finalRecord) {
    const actor = await requireAdmin(db);
    required(finalRecord, "النتيجة النهائية");
    if (typeof finalRecord !== "object" || Array.isArray(finalRecord)) fail("صيغة سجل النتيجة غير صحيحة.");
    const current = await db.from(TABLE)
      .select("id,status,draft_version,student_id,student_name,student_code,student_group,test_type,scope_label")
      .eq("id", id).maybeSingle();
    if (current.error) throw current.error;
    if (!current.data) fail("سجل الاختبار غير موجود في قاعدة بيانات الموقع.");
    // A repeated completion request is safe: return the already completed row.
    if (current.data.status === "completed") return current.data;
    if (current.data.status !== "draft") fail("هذا الاختبار لم يعد مسودة قابلة للإنهاء.");
    const versionToComplete = Number(current.data.draft_version || expectedVersion || 1);
    const percentage = Number(finalRecord.percentage);
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) fail("النسبة النهائية غير صحيحة.");
    // Keep the original result object intact for callers while enriching it with
    // the authoritative student snapshot from the site database when available.
    if (current.data.student_id != null) finalRecord.student_id = current.data.student_id;
    if (current.data.student_name != null) finalRecord.student_name = current.data.student_name;
    if (current.data.student_code != null) finalRecord.student_code = current.data.student_code;
    if (current.data.student_group != null) finalRecord.student_group = current.data.student_group;
    if ((finalRecord.test_type == null || finalRecord.test_type === "") && current.data.test_type != null) finalRecord.test_type = current.data.test_type;
    if (finalRecord.scope_label == null && current.data.scope_label != null) finalRecord.scope_label = current.data.scope_label;
    finalRecord.percentage = percentage;
    const patch = {
      status: "completed",
      engine_version: "v4",
      test_type: finalRecord.test_type || current.data.test_type || "غير محدد",
      scope_label: finalRecord.scope_label ?? current.data.scope_label ?? "",
      draft_state: null,
      result_data: finalRecord,
      earned_score: Number.isFinite(Number(finalRecord.earned_score)) ? Number(finalRecord.earned_score) : null,
      total_score: Number.isFinite(Number(finalRecord.total_score)) ? Number(finalRecord.total_score) : null,
      percentage,
      grade: finalRecord.grade == null ? null : String(finalRecord.grade),
      question_count: Number.isInteger(finalRecord.question_count) ? finalRecord.question_count : null,
      answered_count: Number.isInteger(finalRecord.answered_count) ? finalRecord.answered_count : null,
      draft_version: versionToComplete + 1,
      completed_by: actor.id,
      completed_by_name: actor.name,
      updated_by: actor.id,
      updated_at: new Date().toISOString(),
      completed_at: new Date().toISOString()
    };
    if (current.data.student_name != null) patch.student_name = current.data.student_name;
    if (current.data.student_code != null) patch.student_code = current.data.student_code;
    if (current.data.student_group != null) patch.student_group = current.data.student_group;
    const result = await db.from(TABLE).update(patch)
      .eq("id", id).eq("status", "draft").eq("draft_version", versionToComplete)
      .select("*").maybeSingle();
    if (result.error) throw result.error;
    if (result.data) return result.data;
    const latest = await db.from(TABLE).select("*").eq("id", id).maybeSingle();
    if (latest.error) throw latest.error;
    if (latest.data?.status === "completed") return latest.data;
    fail("لم تُحفظ النتيجة النهائية؛ السجل ما زال مسودة. لم نحذف نسخة المسودة المحلية. أعد المحاولة من نفس الاختبار.");
  }

  async function cancelDraft(db, id) {
    const actor = await requireAdmin(db);
    const result = await db.from(TABLE).update({
      status: "cancelled",
      draft_state: null,
      cancelled_at: new Date().toISOString(),
      updated_by: actor.id
    }).eq("id", id).eq("status", "draft").select("id").maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) fail("المسودة غير موجودة أو تم إنهاؤها بالفعل.");
    return true;
  }

  async function list(db, filters = {}) {
    await requireAdmin(db);
    let query = db.from(TABLE).select("*").order("created_at", { ascending: false });
    if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);
    if (filters.testType && filters.testType !== "all") query = query.eq("test_type", filters.testType);
    if (filters.studentId) query = query.eq("student_id", filters.studentId);
    if (filters.search) {
      const term = String(filters.search).trim().replace(/[,%()_*]/g, " ");
      if (term) query = query.or("student_name.ilike.%"+term+"%,student_code.ilike.%"+term+"%,test_type.ilike.%"+term+"%,scope_label.ilike.%"+term+"%");
    }
    const result = await query;
    if (result.error) throw result.error;
    return result.data || [];
  }

  async function updateResult(db, id, resultData) {
    const actor = await requireAdmin(db);
    let earned = resultData?.earned_score == null || resultData.earned_score === "" ? null : Number(resultData.earned_score);
    let total = resultData?.total_score == null || resultData.total_score === "" ? null : Number(resultData.total_score);
    let percentage = Number(resultData?.percentage);
    if (earned !== null || total !== null) {
      if (!Number.isFinite(earned) || !Number.isFinite(total) || total <= 0 || earned < 0 || earned > total) {
        fail("درجة الطالب والدرجة الكلية غير صحيحتين؛ تأكد أن درجة الطالب بين صفر والدرجة الكلية.");
      }
      percentage = Number((earned / total * 100).toFixed(2));
    }
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) fail("النسبة النهائية غير صحيحة.");
    const normalized = { ...resultData, earned_score: earned, total_score: total, percentage };
    const result = await db.from(TABLE).update({
      result_data: normalized,
      earned_score: earned,
      total_score: total,
      percentage,
      grade: resultData.grade == null ? null : String(resultData.grade),
      question_count: Number.isInteger(resultData.question_count) ? resultData.question_count : null,
      answered_count: Number.isInteger(resultData.answered_count) ? Number(resultData.answered_count) : null,
      updated_by: actor.id,
      updated_at: new Date().toISOString()
    }).eq("id", id).eq("status", "completed").select("*").single();
    if (result.error) throw result.error;
    return result.data;
  }

  async function createRetest(db, oldRecord, initialDraftState = {}) {
    await requireAdmin(db);
    if (!oldRecord || oldRecord.status !== "completed") fail("يمكن إعادة اختبار سجل مكتمل فقط.");
    return createDraft(db, {
      studentId: oldRecord.student_id,
      studentName: oldRecord.student_name,
      studentCode: oldRecord.student_code,
      studentGroup: oldRecord.student_group || "غير محددة",
      testType: oldRecord.test_type,
      scopeLabel: oldRecord.scope_label,
      draftState: initialDraftState,
      retestOf: oldRecord.id
    });
  }

  window.SafwaIndependentTests = Object.freeze({
    createDraft, saveDraft, complete, cancelDraft, list, updateResult, createRetest, requireAdmin
  });
})();
