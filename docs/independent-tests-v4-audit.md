# Independent Tests + V4 Integration — Initial Audit

Branch: `feature/independent-tests-v4-integration`

## Scope protection

- Keep the existing challenge-test administration and challenge result lifecycle unchanged.
- Add a separate independent-test administration area and separate student-profile history.
- Both paths may launch the V4 engine, but each launch must carry an explicit origin and record identifier.
- Challenge results returned by V4 are written to the exact attempt slot and remain unapproved until an administrator approves them.
- Independent results are saved as completed independent records. Editing replaces the current result; retesting creates a new record.
- All authenticated admins share the agreed independent-test permissions. The actor who started each test is captured from the authenticated session, not manually selected.

## Repository observations

- The existing admin dashboard and student profile are in `index.html` / `app.js`.
- Existing challenge-test UI and behavior are in `tests.js`; do not repurpose this module for independent tests.
- Existing public schema includes `students`, `admin_profiles`, `student_tests`, and `student_test_attempts`. The current student table uses UUID `id`, five-character `student_code`, `full_name`, `is_active`, and `group_level`.
- Existing tables have RLS enabled. Any new persistence must use explicit RLS policies and authenticated-admin checks; do not expose independent test data through the public student lookup RPC.
- Current dashboard auth/session and admin identity must be traced before wiring actor attribution or shared draft access.

## V4 file observations

The supplied Library HTML file `نظام-اختبارات-صفوة-الحفاظ-واجهة-مرتبة.html` is 362,823 bytes and 2,314 lines. It is a single-file application with inline styles and scripts.

- It has a draft-resume UI and stores substantial state in browser `localStorage`. This is device/browser-local, not shared across administrators or devices.
- It includes Quran page/ayah fetches from external endpoints (including quran.com / alim.org page views and api.quran.com verse endpoints). This does not meet the agreed requirement for an internally hosted Quran library at runtime.
- It also has user-selectable local/downloaded Quran sources and separate Matn downloads. These flows need review so the integrated exam can rely on the approved internal Quran assets and not unexpectedly call third-party Quran services during an exam.
- The HTML file currently exists as a Library upload, not as a repository source file. It must be version-pinned and copied into the feature branch only after the full source is reviewed and a baseline regression test is recorded.

## Required integration architecture

1. Preserve an immutable copy of the supplied V4 source and record its checksum before integration.
2. Add a small host bridge around V4 for context (student, actor, origin, linked record) and result/draft persistence. Do not change question generation, memorization-range rules, timer rules, deductions, marking, grading, or certificate behavior.
3. Persist independent tests in new, separate tables; do not place independent rows in `student_tests` / `student_test_attempts` if those tables drive challenge workflows.
4. Persist draft snapshots server-side with versioning/locking so a second admin can safely resume; browser localStorage may remain a convenience cache only.
5. Challenge launch context must include the exact challenge-test/attempt identifiers; result callback updates only that exact attempt and leaves approval false.
6. Independent-test completion creates a new completed record. Editing changes that record's current result; retest creates a new record and retains the prior record.
7. Add independent-test list/search/filter UI, student profile entry, and exactly three independent-file statistics: completed count, counts by type, latest result.
8. Host Quran page images, ayah text, and surah/ayah/page metadata internally. Confirm the edition and usage rights before packaging assets.
9. Add tests for RLS, cross-admin draft resume, duplicate submit protection, challenge/independent isolation, exact attempt mapping, and preservation of V4 scoring/timing behavior.

## Not yet changed

No application files or database schema have been modified. No production migration has been applied. This audit document is the only intended repository change at this stage.
