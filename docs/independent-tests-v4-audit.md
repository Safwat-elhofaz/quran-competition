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

The supplied Library HTML file `نظام-اختبارات-صفوة-الحفاظ-واجهة-مرتبة_2.html` is 362,823 bytes and 2,314 lines. SHA-256: `1cbe3cea725899f64a0e82fdad4f560c3e98d293e6dd17e391b5bd546af2bd1a`. It is a single-file application with inline styles and scripts.

- It has a draft-resume UI and stores substantial state in browser `localStorage`. This is device/browser-local, not shared across administrators or devices.
- It includes Quran page/ayah fetches from external endpoints (including quran.com / alim.org page views, jsDelivr/raw GitHub Mushaf images, and api.quran.com verse/line metadata endpoints). It also contains external Matn text downloads. This does not meet the agreed requirement for an internally hosted Quran library at runtime. The internal-library mode needs a preloaded page-image + ayah-text + page-line metadata package and must not fall back to remote URLs.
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

## Implementation progress (feature branch only)

- Added `supabase/migrations/20261209120000_add_independent_tests_v4.sql` on this feature branch. It creates a separate `public.independent_tests` table with draft/completed/cancelled states, V4 draft/result JSON, student name/code snapshots, admin attribution, result summary fields, indexes, RLS, and a draft version counter for optimistic concurrency.
- The migration does not alter `student_tests`, `student_test_attempts`, challenge assignment functions, approval logic, or challenge archives.
- Copied the supplied V4 HTML into `tests/engine-v4.original.html` on this feature branch as a preserved source snapshot. The supplied file is 362,823 bytes / 2,314 lines (335,964 Unicode characters); its SHA-256 is `1cbe3cea725899f64a0e82fdad4f560c3e98d293e6dd17e391b5bd546af2bd1a`. The repository copy retains the original `finish()` and `safwa_exam_draft_v1` implementation markers.
- The migration has **not** been applied to the live Supabase project.
- Added `tests/engine-v4-contract.test.mjs` with Node test-runner checks for the original engine lifecycle functions, local draft/history keys, scoring/grading entry points, and known external Quran dependencies. This is a baseline guard only; it does not claim the engine is integrated.
- Added `tests/independent-tests-v4-bridge.js`, an isolated persistence adapter for `independent_tests`: create draft, shared autosave with optimistic `draft_version` compare-and-swap, complete, cancel, list/filter, edit result in place, and create a new retest linked to the previous completed record. Every operation verifies the authenticated user against an active `admin_profiles` row and records the actor name automatically. It does not import or modify challenge-test tables.
- Added `tests/independent-tests-v4-bridge.test.mjs` as static contract coverage for table isolation, draft concurrency, safe completion, retest separation, and active-admin checks. The five bridge contract tests have been authored but have not yet been executed in a CI/runtime environment. The four original-engine baseline tests were executed locally with Node's test runner and passed 4/4 (lifecycle markers, persistence keys, scoring formula, and external-source detection).
- Loaded the isolated bridge before `app.js` and added a separate `الاختبارات المستقلة` dashboard page. The page reads the independent table and provides newest-first unified rows with search across student name/code/type/scope plus type and status filters. It does not add controls that cannot yet safely launch or resume the V4 engine. Styling is isolated in `independent-tests.css`.
- Added `tests/independent-tests-admin-ui.test.mjs` for page separation, script loading, filters, and list wiring. The bridge/UI contract tests are authored; only the four original-engine baseline tests have been executed locally so far.
- The V4 `finish()` currently deletes its local draft before building the final detailed activity record and before calling local-only `saveResult()`. Integration must reverse that ordering in a thin host wrapper: persist the full final activity record first, then clear the local/server draft only after the server confirms success. Scoring and question-generation functions must remain untouched.
- V4 stores attached audio blobs in browser-local IndexedDB while shared draft JSON contains only audio metadata. Cross-admin/device resume therefore cannot promise the original audio attachment unless a permitted shared storage route is added; this limitation must be handled explicitly rather than silently dropping audio.
- This new UI cannot load records until the additive Supabase migration is applied in a controlled environment. It is still only a read/list view: creating and resuming actual V4 exams, student-file stats, edit/retest buttons, and challenge-result mapping are not yet connected.
- No production application behavior or deployment has been changed yet.

## Current verified V4 execution path

- The exam completion path computes `totals()`, obtains `gradeName()`, writes the existing local activity log, calls `saveResult(name, totals, grade)`, then renders the result view.
- `saveResult()` writes only a compact summary into `localStorage.safwa_students`; the full question-by-question detail is already assembled in the activity log record inside `finish()`. A server bridge therefore needs the full final record, not only the three arguments passed to `saveResult()`.
- `draftSave()` serializes the current exam state (ranges, pages, questions, deductions, order, current question, completion flags, timings, student, type, and other settings) to `safwa_exam_draft_v1`. `resumeDraft()` restores that payload. Shared drafts must preserve this exact state shape and must not replace V4's resume flow.
- `finish()` clears the local draft before calculating/rendering the final result. The host integration must only mark a server-side draft completed after the result payload has been durably accepted; otherwise a transient network failure could lose the only resumable copy.
- The V4 source exposes multiple external Quran paths and selectable sources. A hosted exam mode must force internal assets and block external requests at the source-selection and fetch layers, not merely hide the source button.

## Remaining integration blockers

- The exact approved Quran library edition/source and assets are not yet packaged in the repository. The integrated exam must force internal assets and fail clearly if an internal page/text asset is missing; it must not silently fall back to remote Quran endpoints.
- The V4 source's final-result handler and all source-selection paths still need a complete baseline trace before adding the host bridge. The original V4 exam rules remain untouched until that trace and regression fixtures are ready.


## Detailed V4 host-bridge findings

The preserved source has a single finalization path:
- `finish()` calculates the final totals and grade, writes a local history row, calls `saveResult(name, totals, grade)`, then displays the result screen.
- `saveResult()` currently writes only to `localStorage.safwa_students`; it does not persist to Supabase.
- Drafts use `localStorage` key `safwa_exam_draft_v1`. This is device/browser-local and cannot satisfy shared administrator resume by itself.
- The least invasive result bridge point is the existing `saveResult(name, totals, grade)` boundary. A host wrapper can receive the full finalized record there without rewriting scoring or question generation.
- Draft synchronization must capture the existing draft payload and use `draft_version` compare-and-swap updates; do not replace V4's draft object or exam state machine.

## External Quran dependencies found in V4

The source contains external fallbacks for page images (Quran.com, Alim, jsDelivr/raw GitHub), external verse text from `api.quran.com`, and external verse-line metadata from `api.quran.com`. It also supports external Matn downloads and arbitrary Matn URLs. The exam-hosted mode must remove/disable those remote options and resolve all exam content from a preloaded internal asset package. The library manager's existing online download controls must not be exposed in the exam runtime.

## Repository asset check

The current repository tree has no Mushaf image files or Quran-library asset directory. The existing app therefore cannot satisfy the no-external-Quran-calls requirement by simply switching a URL. An internal asset package and its source/edition metadata must be added before enabling the exam launch.

## Storage safeguards

The independent-tests migration now also:
- Records `retest_of` so retesting creates a new row while preserving the original.
- Records the completing administrator's display name separately from the creator.
- Updates `updated_at` automatically on row edits.
- Uses `draft_version` for optimistic concurrency. The client must include the previous version in its update filter and increment it on successful save; a zero-row update is a conflict, not a successful save.


## Candidate internal Quran asset sources (research only; not imported yet)

- Page images candidate: `Miftah-Fentaw/Quran-Images`, 604 compact PNG pages (~32 MB) under an MIT repository license, with upstream page-image attribution noted by its README. It also offers a larger transparent WebP rendition; PNG is the practical initial choice for web storage.
- Quran text and structural metadata candidate: `Mushaf-Learning/quran-text`, including Uthmani text, 114-surah metadata, 604-page Madinah mapping, and structural data. The repository is MIT, while the underlying Tanzil text requires CC BY 3.0 attribution.
- Verse-to-line overlay candidate: `GitCreativeCode/quran-ayah-coords`, which describes per-page ayah line/bounding-box coordinates for the King Fahd Complex old Madani scans under CC BY-SA 4.0. This requires a compatibility check against the chosen page images before it can be used for V4 line highlighting.

These are candidates, not approved production assets. Before packaging, compare page landmarks and ayah boundaries across the chosen image/text/line datasets, record all required attribution notices, and run automated checks for exactly 604 pages, all 114 surahs, and 6,236 ayat. Do not enable exam launch if any page or metadata check fails.


## V4 host implementation update (feature branch)

- Added `tests/engine-v4.host.html` as a same-origin host shell around the preserved V4 source. The original source file remains unchanged.
- The host waits for the original engine document to finish loading before installing a small wrapper. The wrapper injects the selected student's name/code context and keeps the student name locked in the engine UI.
- The wrapper intercepts only the existing final `finish()` entry point. It collects the already-computed V4 totals, grade, question order, answers/completion flags, deductions, question timings, ranges, and pages, then waits for the admin page to confirm the server save. Only after successful confirmation does it call the original V4 `finish()`, which then performs its normal local history/result display. If the server save fails, the original finish function is not called and the local draft remains available.
- The wrapper also observes the existing `draftSave()` boundary, leaves V4's local draft behavior intact, and synchronizes the same draft payload to the independent record using optimistic version checks.
- The independent-test admin page now has a student picker and a new-test launch button, an embedded V4 runner, and draft resume/cancel actions. Completion is routed only through `SafwaIndependentTests.complete()`; draft synchronization uses `saveDraft()`. This does not yet implement the challenge-test launch path.
- Added a Node CI workflow at `.github/workflows/independent-tests-v4.yml` and static host-contract tests at `tests/engine-v4-host.test.mjs`. The workflow/test suite has not yet been confirmed green; do not describe it as passing until a GitHub Actions run is observed.
- The host runner currently depends on the additive migration being applied before an administrator can create or save records. The migration remains unapplied to live Supabase.
- Audio remains browser-local in V4 IndexedDB; shared draft synchronization carries only its metadata. A draft resumed on another device/admin cannot restore the attached audio blob yet.
- The hosted runner still loads the original V4 content and has not yet been converted to the required internal-only Quran library. It may still request remote Quran/Matn resources. Do not use it for a real exam until the internal library and remote-request blocking are completed.
- The student profile's independent file and its three agreed statistics, completed-record detail/edit, retest action, and challenge result mapping are still pending.
- No production deployment, merge, or live database migration was performed.


## Student-file and CI update

- Added the separate independent-test section inside the existing admin student profile. It filters records by that student's UUID and shows exactly the three agreed statistics: completed-test count, count by test type, and latest result. It does not mix in challenge-test data.
- Each completed independent record now exposes its saved result details, in-place result editing, and a retest action that creates a new linked draft while retaining the prior completed row.
- The independent management list now supports resuming and cancelling drafts. Starting a new test requires selecting an existing active student; the selected student's name is prefilled and locked in V4.
- The final record also stores the test type and scope from the V4 result payload, even if the most recent autosave has not yet synchronized.
- Added static contract tests for the host handshake and student-file behavior. GitHub Actions run 48338728987 completed the Node test step successfully; post-job cleanup was still running when last checked. This confirms the static Node suite, not browser end-to-end behavior or Supabase integration.

- Added syntax-level checks that compile both the host shell script and the injected V4 hook script. The first run exposed a malformed newline in the test file; it was corrected, and GitHub Actions run 48339287211 completed successfully with all Node tests passing.

## Challenge V4 integration update

- Added a V4 launch action to each existing challenge assignment card. Each action is bound to the exact `student_tests.id` and attempt number; the V4 test type is mapped to the engine's existing Arabic options (`hifz` → `سرد`, `tajweed` → `تجويد`).
- Challenge completion uses a dedicated admin-only RPC, `admin_complete_v4_challenge_test`, which writes the full V4 result payload into the matching `student_test_attempts.result_data`, records `engine_version='v4'`, and updates the existing percentage field. It deliberately clears approval so the existing review/approval workflow remains in control.
- Added per-attempt server draft persistence on `student_tests.v4_drafts`, with optimistic version checks. First and additional attempts have separate draft slots. Reopening the same attempt restores its own saved V4 draft; finishing the attempt clears only that attempt's draft.
- The admin-only challenge test list now returns V4 result payloads and draft state. Challenge cards expose the saved V4 question/score details without changing the existing final-percentage calculation or archive rules.
- Added a shared V4 runner modal at runtime. Challenge and independent runner messages are isolated so one mode cannot accidentally save into the other's table.
- Added static tests for exact test/attempt mapping, host context, dedicated persistence, draft behavior, and modal setup. Latest GitHub Actions checks are being verified for the newest commit.
- These changes are feature-branch-only. The new migration has not been applied to Supabase, and the site has not been deployed or merged.

## Remaining release blockers

- Bundle and validate the internal 604-page Madinah Mushaf images, Uthmani text, surah/ayah metadata, and any line coordinates; block all remote Quran/Matn network requests in hosted exam mode.
- Audio blobs are still browser-local; metadata alone is synchronized. Cross-device restoration of an attached recording remains unsupported until an approved storage solution is selected.
- Browser end-to-end testing and Supabase integration testing are still required after the migration is reviewed and explicitly approved for application.

## Local-library protection update

- The V4 host now allows the supervisor to prepare/download Quran library content before starting the exam. Once the engine's exam screen is active, external-origin `fetch()` requests are rejected; page navigation is forced to the device library, and missing pages show an explicit local-library error instead of falling back to Quran.com, Alim, or CDN images.
- Quran page text and ayah-line maps fetched during library preparation are additionally cached in a dedicated IndexedDB database (`safwa_v4_offline`) so the exam does not depend on the browser's small localStorage quota. Existing localStorage caches remain readable as a fallback.
- The image pages continue to use the engine's existing device IndexedDB library (`safwa_lib`). The original uploaded V4 file remains preserved unchanged as `tests/engine-v4.original.html`; the host injects the restrictions at runtime.
- This is an offline-on-the-prepared-device safeguard, **not yet a repository-bundled 604-page Mushaf asset pack**. The supervisor must download and verify the required pages on the same device before an exam. A fully bundled same-origin asset pack, license/attribution audit, page completeness verification, and browser end-to-end test remain release blockers.
- Matn files that are not already available locally must be prepared before the exam; external Matn fetches are blocked after the exam begins.
- GitHub Actions run 48343866377 completed successfully with all 28 Node tests passing, including syntax compilation of the host shell and injected script plus checks for local-only exam behavior. This is still static/contract testing, not a live browser or Supabase test.
- The host and admin script cache versions were bumped after the local-library changes. Changes remain on the feature branch only; no merge, deploy, or live migration.


- The V4 library screen now reports local image, verse-text, and ayah-line-map counts against 604 pages and warns the supervisor when image or text coverage is incomplete. It only shows the “library complete” message after all 604 images and all 604 page-text records are present on that device.
- Text and line-map records are written to IndexedDB during pre-exam preparation, avoiding reliance on localStorage capacity for the complete text corpus. The existing image store remains the source for page scans.

## Latest verification

- GitHub Actions run 48344399518 completed successfully: 28 tests passed, 0 failed.
- The source/license review is recorded in `docs/quran-library-sources.md`. The available candidate image repositories do not currently provide sufficient clear permission for redistribution of the underlying page artwork, so no third-party image files were copied into the project.
