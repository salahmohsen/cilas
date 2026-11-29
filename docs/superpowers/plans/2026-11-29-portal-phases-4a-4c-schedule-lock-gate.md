# Portal phases 4a to 4c: schedule host, session lock and submit gate. Implementation plan

> **For agentic workers:** use the pstack poteto-mode skill and its Feature playbook (`<newest pstack>/skills/poteto-mode/playbooks/feature.md`). For workflow skills, use only pstack/poteto skills. Never use superpowers or caveman (`docs/superpowers/` is only a folder name). The repo skills named in each task's Skills line are allowed for that task: `payload`, `ui-sdk`, `arc`, `modern-web-guidance`, `better-accessibility`, `break-ui`, `ux-auditor`, `better-interface`, `code-review`, `security-review`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give phase 4e the three parts that its course form stands on. 4a moves the space calendar editor into one shared schedule host that takes a calendar parent (a space or a course), and adds **Add session**: a fellow makes an untitled session in the Unscheduled tray and places it from the drawer, with the keyboard only. 4b stops a non-admin from changing the sessions of a course proposal that waits for an admin or was declined (D2). 4c refuses a fellow's submit of a course that has no title and description in one language, no course type, or no session (D4).

**Architecture:** Four PRs. PR 4a-1 moves `SpaceCalendarEditor` to `schedule-host.tsx` as `ScheduleHost` with a `parent` prop, and changes no behavior. PR 4a-2 adds **Add session**, a staged session with no meeting, and the Meetings rows in the staged drawer, so that a meeting set in the drawer becomes a block on the grid before **Save**. PR 4b adds one `while` constraint to the sessions access rule. PR 4c adds the pure `courseSubmitGaps` and calls it from the review path on an owner's move to `submitted`. 4b and 4c have no screen.

**Spec:** `docs/superpowers/specs/2026-11-18-portal-design.md`: Phases (4a, 4b, 4c, 4e), Course form and the sessions calendar (Submit gate (D4), Sessions lock (D2), The calendar), Decisions log (D1, D2, D4), Tests (`course-proposal`), Migrations, UI skills, Lazy loading rule. The spec wins where it and this plan differ, except where Deviations says why.

**Editor gate.** Phases 4d, 4e, 5, 5b and 7 are under the editor gate. This plan plans nothing for them. It names the seams 4e uses (see Seams for phase 4e).

## Check open source first

Rule check-open-source-first. This plan adds no new tool, library or service.

| Need                      | Candidates                                                                       | Decision                                                                                                                                                                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared schedule host (4a) | A calendar library (FullCalendar, react-big-calendar); the installed ui-sdk host | **Reuse.** ADR 0011 already chose ui-sdk for the calendar, and the host is a move of `src/components/space/space-calendar-editor.tsx`. A second calendar library would break the rule "never two primitive families for one job" (`AGENTS.md`).            |
| Add session (4a)          | Same                                                                             | **Reuse.** The edit session (`src/components/calendar/ui/use-edit-session.ts`) and the tray (`unscheduled-tray.tsx`) exist. The change is one more edit operation.                                                                                         |
| Session lock (4b)         | A policy engine (CASL, Casbin); Payload access                                   | **Reuse Payload access.** The rule is one `Where` constraint in the existing `isAdminOrOwn` factory (`src/access.ts:222-244`). A policy engine would be a second access system beside Payload's, and the audit (`pnpm audit:access`) reads only Payload's. |
| Submit gate (4c)          | A schema validator (zod, already a dependency); Payload field `validate`         | **Own pure function, no new package.** The gate reads two locales and a session count, which no field-level `validate` sees. The function is about 40 lines. zod adds nothing for a rule this size.                                                        |

## What each reader sees

- **Fellow, space Calendar tab, edit mode (4a-2).** A new **Add session** button sits in the calendar toolbar beside **New session**, which stays as it is (Open question 3). A press makes "New session" in the Unscheduled tray and moves focus to it. After **Save**, the server names it "Session N" (Task S2). The fellow opens it, adds a meeting in the drawer (date, start, end), and presses **Apply**. The block shows on the grid with the "Unsaved" mark. **Save** sends it with the other changes in one request.
- **Fellow, admin course editor (4a-2).** The same button shows in `/admin` course calendars, because both hosts set `newItemKind` (Deviation 4). That host also passes `edit` to its drawer, so the Meetings rows work there (Task S3). The public calendar editor keeps today's drawer, with no Meetings rows.
- **Fellow, REST or `/api/mcp` (4b).** A write to a session of a never-published course at `submitted` or `rejected` gets 403. On such a course the calendar loads in view mode, because `canEdit` comes from the same rule.
- **Fellow, submit (4c).** A submit of a course with a gap gets a 400 `ValidationError` whose `errors[].path` names each missing field. `/admin` shows the gap names in a toast, because `sessions` is a hidden legacy field there (`Courses.ts:389-395`) and has no field to hold the error. The field-level message is the 4e form's job. The portal form ships in 4e.
- **Admin, student, guest.** No change.

## PRs

| PR                  | Branch                          | Base                            | Tasks              | Screen             | Ends when                                                                                                                                                     |
| ------------------- | ------------------------------- | ------------------------------- | ------------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4a-1. Schedule host | `portal/phase-4a-schedule-host` | `origin/main` now               | H1, H2             | none (a move)      | `schedule-save-hosts.unit.test.ts`, `space-calendar-edit.browser.test.tsx` and `e2e/space-calendar-edit.e2e.test.ts` pass unchanged except paths              |
| 4a-2. Add session   | `portal/phase-4a-add-session`   | `origin/main` after 4a-1 merges | S1, S2, S3, S4, S5 | space Calendar tab | the new cases of `calendar-edit.browser.test.tsx`, `calendar-edits.unit.test.ts`, `save-schedule-edits.int.test.ts` and `e2e/space-calendar-edit.e2e.test.ts` |
| 4b. Session lock    | `portal/phase-4b-session-lock`  | `origin/main` now               | L1, L2             | none               | `src/collections/course-proposal-lock.int.test.ts`, the audit snapshot                                                                                        |
| 4c. Submit gate     | `portal/phase-4c-submit-gate`   | `origin/main` now               | G1, G2, G3         | none               | `src/lib/course-submit-gate.unit.test.ts`, `src/collections/course-proposal-gate.int.test.ts`                                                                 |

### Dependency graph

```
origin/main (843b79f7)
 ├── 4a-1 ── 4a-2
 ├── 4b
 └── 4c
```

- 4a-1, 4b and 4c branch from trunk now and run in parallel. Their file sets do not meet (next table).
- 4a-2 waits for 4a-1, because both edit `schedule-host.tsx`, `space-calendar-tab.tsx` and the browser test of the host.
- 4b and 4c share no file. The spec's one `course-proposal` int spec becomes one file per PR (Deviation 1), so neither waits for the other.
- Merge order among the parallel PRs is free. Each PR rebases on `main` before it opens and before it merges.

### Files each PR may touch

| PR   | Files                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 4a-1 | Create `src/components/space/schedule-host.tsx`. Delete `src/components/space/space-calendar-editor.tsx`. Modify `src/components/space/space-calendar-tab.tsx`, `src/components/space/schedule-calendar.tsx` (the `useOpenScheduleItem` signature only), `src/components/space/schedule-save-hosts.unit.test.ts`, `src/actions/space-calendar-edit.browser.test.tsx`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 4a-2 | Modify `src/components/calendar/ui/calendar.tsx`, `calendar-toolbar.tsx`, `calendar-labels.ts`, `calendar-edits.ts`, `use-edit-session.ts`, `unscheduled-tray.tsx`, `calendar-edit.browser.test.tsx`, `calendar-edits.unit.test.ts` (all under `src/components/calendar/ui/`), `src/lib/calendar-items.ts`, `src/lib/schedule-edits.ts`, `src/lib/schedule-changes.unit.test.ts`, `src/components/space/session-form.tsx`, `src/components/space/use-schedule-drafts.tsx`, `src/components/space/schedule-host.tsx`, `src/components/space/schedule-calendar.tsx` (labels only), `src/components/admin/course-calendar.tsx` (passes `edit` to its drawer), `src/components/admin/calendar-admin-text.ts` and its unit test (labels only), `src/actions/save-schedule-edits.int.test.ts`, `src/actions/space-calendar-edit.browser.test.tsx`, `e2e/space-calendar-edit.e2e.test.ts`, `messages/en.json`, `messages/ar.json`. |
| 4b   | Modify `src/collections/Sessions.ts`, `scripts/access-audit.snapshot.json`. Create `src/collections/course-proposal-lock.int.test.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 4c   | Create `src/lib/course-submit-gate.ts`, `src/lib/course-submit-gate.unit.test.ts`, `src/collections/course-proposal-gate.int.test.ts`. Modify `src/lib/review-hooks.ts`, `src/collections/Courses.ts`, `.oxlintrc.json` (the Task G1 import-limit override).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

A builder who needs a file outside its row stops and reports it to the orchestrator first.

## Code on main that this plan reuses

Each line was read on `origin/main` at 843b79f7. Each builder re-reads its lines before step 1. A line that no longer holds stops the task (Global Constraints, Premises).

1. `SpaceCalendarEditor` lives in `src/components/space/space-calendar-editor.tsx:27-161`. Its props are `spaceId`, `courseId`, `items`, `day`, `spaceHref`, `onItems`, `onDone`. It already saves through a calendar parent: `useScheduleSave({ parent: { kind: 'space', id: spaceId }, ... })` at `:78-95`, and reloads with `loadCalendarItems({ kind: 'space', id: spaceId }, locale)` at `:87`.
2. Its only app caller is `src/components/space/space-calendar-tab.tsx:14-17`, through `preloadable(() => import('./space-calendar-editor').then((m) => m.SpaceCalendarEditor))`, with `.preload` on the Edit button at `:79-81`. Two tests name its path: `src/components/space/schedule-save-hosts.unit.test.ts:8` and `src/actions/space-calendar-edit.browser.test.tsx:134`.
3. The second schedule host is `src/components/admin/course-calendar.tsx:96-106`, with `parent: { kind: 'course', id }`. It stays as it is in 4a.
4. The save action takes any parent kind: `saveScheduleEdits` (`src/actions/save-schedule-edits.ts:20-70`) asks `calendarSourceOf(parent.kind)` (`src/lib/calendar-sources.ts:522-530`), which has `course`, `space` and `public` adapters. So the host needs no server change for a course parent.
5. `canEdit` of the course adapter is `createSession({ req, data: { course } })` (`calendar-sources.ts:259-261`). The space adapter delegates to it (`:431-433`).
6. A new item with no meeting cannot be sent today. `CalendarChange` types `create-item.blocks` as a non-empty tuple (`src/lib/calendar-items.ts:64`), and the zod schema matches it (`src/lib/schedule-edits.ts:16-21`, `z.tuple([newBlockSchema], newBlockSchema)`). The server create path already works with an empty list: `change.blocks.forEach(checkMeeting)` (`calendar-sources.ts:278`) and `meetings: change.blocks.map(stored)` (`:327`). `meetingsField` has no `minRows` (`src/fields/meetings.ts:59-80`), so a session with no meeting is valid.
7. `changesOf` (`src/components/calendar/ui/calendar-edits.ts:30-80`) makes a `create-item` only from working blocks. An item with no block makes no change.
8. The tray lists items with no block (`calendar.tsx:498-504`) and mounts only when that list is not empty (`calendar.tsx:731-743`, `:873`). A tray entry is an Arc `SplitButton` whose menu places the item on a day (`unscheduled-tray.tsx:89-124`), and its `<li>` has no id attribute (`:84-97`). The tray lists only `session.items` (`calendar.tsx:498-504`), and `Calendar` makes an item for a page-made id only from a live block (`calendar.tsx:276-288`, title `labels.newItem`).
9. `onOpen` already hands the host the item's working blocks, not the loaded ones (`calendar.tsx:330-340`). The staged drawer builds its meeting rows from those (`src/components/space/schedule-edit-drawer.tsx:84-92`).
10. Three hosts open the staged drawer through `useScheduleDrafts`: the space editor (`space-calendar-editor.tsx:71`, `:148`), the `/admin` course calendar (`course-calendar.tsx:63`, `:198`) and the public calendar editor (`public-calendar-editor.tsx:57`, `:133`). The staged drawer hides the Meetings rows: `{!stage && (<form.Field name="meetings" ...` (`src/components/space/session-form.tsx:406-407`). `useScheduleDrafts` drops `meetings` on **Apply** (`src/components/space/use-schedule-drafts.tsx:62-71`). The server refuses meetings in a new session's detail ("A new session needs its calendar meetings.", `calendar-sources.ts:287-290`). So a meeting set in the staged drawer must become a calendar change.
11. `scheduleChanges` keeps only changes with a meeting on today or later (`src/lib/schedule-changes.ts:101-116`). A session added with no meeting opens no announcement.
12. Sessions access: `editsCourse = isAdminOrOwn(ownsViaFellows, { allow: ['fellow'] })` (`src/collections/Sessions.ts:29`). `createSession` (`:36-51`) counts the course under `editsCourse`. `update` and `delete` are `throughRelation('course', editsCourse)` (`:103-104`). `throughRelation` moves each `Where` key under `course.` (`src/access.ts:433-454`). `isAdminOrOwn` takes a `while` constraint (`src/access.ts:222-244`). `createSession` has three callers: `canEdit` of the course adapter, the access rule itself, and `src/actions/public-calendar-access.ts:31`. The third shows live courses, which `SCHEDULE_OPEN` keeps open, so its behavior does not change.
13. Review state of a course that is not live is on its main row. `KEY_WHERE.submitted` and `KEY_WHERE.rejected` query main rows with `NOT_LIVE` (`src/lib/review-status.ts:218-232`). `LIVE_MAIN` is `{ _status: { equals: 'published' } }` (`review-status.ts:176`).
14. Every other session writer: `deleteCourseDependents` deletes with `overrideAccess: true` (`src/lib/course-delete.ts:190-196`), so an owner's delete of a declined course is not refused. The MCP join write uses `overrideAccess: false` (`src/plugins/mcp/draft-write.ts:207-214`), so D2 binds `/api/mcp`.
15. A course update locks the course row: `capturePublishedFellows` calls `lockRow(req, 'courses', id)` (`src/collections/Courses.ts:84-95`), first in `beforeChange` (`:613-614`).
16. The review path: `applyReview` (`src/lib/review-hooks.ts:202-262`) knows `from`, `to`, `trusted` and `live`. `trusted` comes from `req.user` (`:205`). `live`, `draftSave`, `autosave` and `sentRequest` come from `reviewContext(req)`, set in `beforeOperation`. `reviewHooks(kind, extra)` (`:393-409`) takes `onApprove` and `approvalOutcome` as extras. `Courses.ts:120` calls `reviewHooks(courseNoun)`.
17. Payload runs collection `beforeChange` hooks before the field pass that checks required fields (`payload/dist/collections/operations/utilities/update.js:155-200`, `create.js:196-234`, Payload 3.94.2). `course_type` is required (`Courses.ts:271-276`). So on a full save with no type, the gate runs first and names `course_type`. `Courses.ts:616-624` already throws `ValidationError` from a course hook (the cycle check).
18. Audit names: `isAdminOrOwn` writes its `while` value as JSON into the rule name (snapshot row `collection:courses` update, `scripts/access-audit.snapshot.json:1673`). The hash is of the rule's own source (`scripts/access-audit.ts:141-146`). So 4b moves the sessions `update` and `delete` rows. The `create` row (`createSession#28b95dd8`) does not move, because `createSession`'s source does not change.
19. Test fixtures: `account()` and `portalWorld()` (`testing/portal.fixture.ts:93`, `:260`), `trustedWrites()` with `create`, `submit`, `decide` (`testing/portal-lists.fixture.ts:45-101`), `rest()` (`testing/payload-rest.test-utils.ts:11`), `runInRequest` and `signedInHeaders` (used by `src/actions/save-schedule-edits.int.test.ts:12-14`), `createTracker()` (`testing/payload.fixture.ts:59`).
20. The space calendar e2e is `e2e/space-calendar-edit.e2e.test.ts` (serial, four tests at `:242`, `:249`, `:261`, `:282`). Its `beforeAll` makes a course, a session with a meeting on `2034-10-05`, and a course space.
21. The calendar toolbar already has a create button. `CalendarToolbar` renders it when it gets `onCreate` and `labels.create` (`src/components/calendar/ui/calendar-toolbar.tsx:75-80`). `Calendar` passes `onCreate` in edit mode with `newItemKind`, and it calls `session.drawOnDay(anchor)`: a new session with a block in the first free hour of the shown day (`calendar.tsx:717-724`). Its label is `CalendarAdmin.newSession`, "New session" (`schedule-calendar.tsx:30`, `calendar-admin-text.ts:30`). Each day of the week grid also has its own "+" (`week-grid.tsx:132`, `data-add`), which draws a timed session on that day. The browser test of the toolbar button is `calendar-edit.browser.test.tsx:306-315`. The owner decided that both add controls stay: "the day '+' adds on that day; 'New session' is the general action" (`docs/plans/2026-11-15-calendar-redesign.md:63`, decision 12). In edit mode the tray mounts above the grid, the month and the agenda (`calendar.tsx:730-745`), so a tray item shows in every view. Owner decision 12 puts the tray above the grid on phones too (Deviation 8).

## Global Constraints

**Bar (operator rule for this run).** CI is the gate. A PR is READY when every CI check is green (`commit-quality`, `security`, `production-smoke`, the int and e2e shards, CodeQL with no high alert), one Opus review and CodeRabbit have run, and one fixer round has answered them. This plan adds no other gate: no `verify.sh` runs, no `--db migrated`, no live or perf boxes, no operator review before merge. Screenshots only when the operator asks (memory pr-ui-screenshots). The spec's Review line names the skills that the one Opus review loads. It is not a chain of reviews.

**Briefs.** Every delegate brief starts with `Read <pstack>/skills/poteto-mode/worker.md before anything else.` and says "For workflow skills use only pstack/poteto skills; never superpowers or caveman. The repo skills in the task's Skills line are allowed." The orchestrator picks models from the operator's ledger.

**Premises.** Step 1 of each task re-reads the "Code on main" lines that task names. A line that no longer holds stops the task, and the builder reports what changed.

**Access rules (`AGENTS.md`).** Every access function has a name. A rule that one collection owns is a named const beside it. A rule two collections use lives in `src/access.ts`. `pnpm audit:access` regenerates `scripts/access-audit.snapshot.json`. The diff in 4b moves only the `collection:sessions` `update` and `delete` rows. 4a-1, 4a-2 and 4c change no access rule, and `git diff --stat origin/main -- scripts/access-audit.snapshot.json` prints nothing for them.

**Untangle (`AGENTS.md`).** One rule for "a course's sessions may change" (`editsCourse` with `SCHEDULE_OPEN`, 4b). `canEdit`, the REST refusal, the MCP refusal and the public calendar's `createSession` call (`public-calendar-access.ts:31`) all come from it. One gate function (`courseSubmitGaps`). The server hook and the 4e form call it. No copy of either rule in UI code.

**ui-sdk boundary.** Only `src/components/calendar/ui/` and `src/components/sdk/` import `@ui-sdk/*` (lint `no-restricted-imports`). 4a-2 edits `calendar/ui/` and loads the ui-sdk skill first (`.agents/skills/ui-sdk/SKILL.md`). `src/components/space/` never imports `@ui-sdk/*`.

**UI parts order (`AGENTS.md`).** **Add session** is the Arc `Button` that the toolbar already uses for **New session** (`calendar-toolbar.tsx:75-80`). The Meetings rows reuse the existing Arc `DatePicker` and `TimePicker` rows of `session-form.tsx`. No new part.

**Lazy loading.** The host keeps loading late. `space-calendar-tab.tsx` mounts it through `preloadable` after **Edit**, with `.preload` on the button's `onPointerEnter`, `onFocus` and `onPointerDown`. The drawer stays `preloadable` (`use-schedule-drafts.tsx:9-11`).

**Copy.** New strings go in `messages/{en,ar}.json` under `CalendarAdmin`, beside `addMeeting` and `newSessionNextWeek`. Arabic uses gender-neutral noun phrases (D8). The admin text (`calendar-admin-text.ts`) reads the same keys.

**Migrations: one at a time.** Only one open PR may add a Payload migration. A later branch makes its migration after the newest one on `main` (now `src/migrations/20261128_223402_required_fk_actions.ts`). A migration is made with `pnpm db:migrate:create` through `expect`, on a throwaway database copy only. This plan needs none (see Migrations). A builder who finds schema drift stops and reports it.

**Formatting and hooks.** Never commit or push with `LEFTHOOK=0` or `--no-verify`. In a worktree with no `node_modules`, run `/home/salah/cilas/node_modules/.bin/oxfmt --write <changed files>` before each commit.

**Commits.** The operator is the author. Trailers name the agent that did the work (memory commit-coauthors-by-agent).

**Per-PR order.** 1. Premises. 2. Failing tests. 3. Code. 4. `pnpm exec tsgo --noEmit`, `pnpm lint`, the PR's own test files. 5. `pnpm audit:access`, then `git status --short scripts/access-audit.snapshot.json` (prints the file only in 4b). 6. `git diff --stat origin/main -- src/migrations src/payload-types.ts` prints nothing. 7. Open the PR ready for review (title `type(scope): subject`; body sections `Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, `Verification`; 40 lines at most). 8. CI, the one review, CodeRabbit, one fixer round. 9. `gh pr merge <n> --squash --auto`.

## Deviations from the spec

1. **The `course-proposal` int spec is one file per PR.** The spec names one spec for 4b (lock), 4c (gate) and 4e (title-only draft, duplicate). Three PRs in one file would serialize 4b and 4c on a test file only. So 4b creates `src/collections/course-proposal-lock.int.test.ts` (`describe('course-proposal: session lock')`), 4c creates `src/collections/course-proposal-gate.int.test.ts` (`describe('course-proposal: submit gate')`), and 4e later adds its own file under the same `course-proposal:` prefix. `vitest -t 'course-proposal:'` runs the whole named spec. Phase 2 made the same split (phase 2 plan, Deviation 8).
2. **The gate runs inside the review path, not in a separate course hook.** The spec says "a course `beforeChange` hook calls it on an owner's move to `submitted` on a course that is not live". Only `applyReview` knows `from`, `to` and `live` (Code on main 16). A separate hook would read `reviewContext(req)`, which another module sets, a hidden link (`AGENTS.md`). So `reviewHooks` takes a `gateSubmit` extra, and `applyReview` calls it on that move. Courses pass `refuseCourseSubmitGaps`. It is still a course `beforeChange` step, and it binds every API.
3. **The gate also covers create.** A fellow can create a course with `review.status: 'submitted'` through REST, and `applyReview` reads `from` as `draft` on create. The gate runs there too, with a session count of 0, so such a create always fails on the session gap. The spec names only the update.
4. **Add session sits in the calendar toolbar, in every host that sets `newItemKind`.** The spec puts **Add session** in the host header and names the space tab and the course form. The edit session lives in `Calendar`, so the button is a second toolbar button beside **New session**, shown in edit mode when the host sets `newItemKind`. The admin course calendar sets it too (`course-calendar.tsx:203`), so `/admin` fellows get the button. A host flag would be a special case. **New session** stays, by the owner's decision 12 (Code on main 21). See Open question 3. The `/admin` host also passes `edit` to its drawer, so the drawer is its keyboard path (spec, Accessibility baseline).
5. **The tray stays hidden when empty.** The spec says "An empty tray says 'Every session has a time.'" Today the tray does not mount with no unscheduled item (Code on main 8), and 4a's end line does not need the empty text. 4a keeps today's behavior. The line is Open question 4, because it is host behavior that the spec says the course form must not add.
6. **Spec file name.** The spec writes `space-calendar-edit.e2e.spec.ts`. The file is `e2e/space-calendar-edit.e2e.test.ts`.
7. **The 4a e2e runs as a fellow only.** The spec's rule runs every e2e spec as admin, fellow and student. The space calendar e2e already covers the student (no Edit, `:242`). An admin edits through the same host. The new cases run as the fellow, in English at 1440px and in Arabic at 390px.
8. **The tray stays above the grid in edit mode, also at 390px.** The spec (2026-11-18) says "beside the calendar (below it when narrow)". Owner decision 12 (`docs/plans/2026-11-15-calendar-redesign.md`, commit `e73d1255`) says the tray shows above the grid in edit mode, on phones too, so sessions drag onto the grid. It is built so (`calendar.tsx:731-743`). The plan keeps the built layout, because moving it changes an owner decision and waits for the operator (Open question 3 rule). So the 4a tests assert "above the grid". **Apply** on a meeting outside the shown day moves the view to that day (Task S2).

## Migrations

None. Reasons, per PR:

- **4a-1.** A file move. No field, collection or config change.
- **4a-2.** The change widens a TypeScript type and a zod schema (`blocks` may be empty). The `meetings` array already allows zero rows (Code on main 6). No field changes.
- **4b.** An access constraint only. The spec lists "the session lock (D2)" under "No migration".
- **4c.** A pure function and a hook. No field changes.

Proof per PR: CI's "Migrate an empty database" step and the int shards pass, and `git diff --stat origin/main -- src/migrations src/payload-types.ts` prints nothing (Per-PR order step 6). No PR runs `migrate:create`. If `pnpm generate:types` or CI shows schema drift, the builder stops and reports it, because the one-migration rule then applies.

## Seams for phase 4e

4e depends on 2, 4a, 4b, 4c and 4d, and must keep the space calendar e2e green. These are the parts it builds on. Each PR keeps its seam's contract, and the Opus review checks it.

1. **`ScheduleHost` (4a-1).** `src/components/space/schedule-host.tsx`, `'use client'`, one named export with no top-level side effects. So the space tab loads it through `preloadable`, and the course form loads it through `next/dynamic` with a skeleton (spec, Lazy loading rule: the course calendar is main content). Props:
   ```ts
   type ScheduleHostProps = {
     parent: { kind: 'space'; id: string; courseId: string } | { kind: 'course'; id: string }
     items: CalendarItem[]
     day?: string
     /** Where a read-only item opens: a space event's post. A course parent has none. */
     spaceHref?: string
     /** The host's own toolbar buttons, such as the space tab's Done. */
     action?: ReactNode
     /** Where focus goes after a save, when the save bar leaves. */
     returnFocus: () => HTMLElement | null
     onItems: (items: CalendarItem[]) => void
   }
   ```
   The host derives the course id from `parent`: `courseId` for a space, `id` for a course. No second copy of it is a prop. The host owns `useScheduleDrafts`, `useScheduleSave`, the drawer, the leave guard and the announcement offer. The caller owns Done and view mode.
2. **`canEdit` (4b).** `loadCalendarItems({ kind: 'course', id })` returns `canEdit: false` for a never-published course at `submitted` or `rejected`, because it asks `createSession` (Code on main 5). 4e renders the host for `canEdit: true` and the view calendar otherwise. It writes no lock check of its own.
3. **The session refusal (4b).** A refused session write reaches the host as `CalendarSaveError` `{ code: 'forbidden' }` (`calendar-sources.ts:539`). The spec says only a REST caller reaches it, because the form is already locked.
4. **`courseSubmitGaps` (4c).** `src/lib/course-submit-gate.ts` imports nothing from Payload and nothing server-only. 4e's form imports it to show gaps before the request.
5. **The gate refusal (4c).** A 400 `ValidationError` with `errors: { path: SubmitGap['field'], message }[]`. 4e maps each `path` to its field and focuses the first one.
6. **Add session (4a-2).** Any host with `newItemKind` and an `addItem` label gets the button. The Meetings rows in the drawer show only when the host passes `edit` (Task S3). 4e's course form gets it with no code of its own (spec: "The course form adds no calendar behavior of its own").
7. **The offer on a course that is not live (4e checks).** `scheduleOffers` offers one announcement per space of the course where the reader may post (`src/lib/schedule-offer.ts:62-76`). A course that is not live can still have a space from an earlier publish, because a space is made on publish (`src/lib/space-hooks.ts:16-17`) and is not deleted on unpublish. 4e checks that no offer opens on a course that is not live. 4a does not change it.

## Ends when

Phases 4a, 4b and 4c end when all of these hold on `main`:

- [ ] 4a: `e2e/space-calendar-edit.e2e.test.ts` passes, with a session made through **Add session** and placed through the drawer with the keyboard only (spec, Phase 4a), at 1440px in English and at 390px in Arabic.
- [ ] 4a: the review set ran on the space Calendar tab: ux-auditor and better-interface, then break-ui, with no Critical or High finding open.
- [ ] 4b: every case of `describe('course-proposal: session lock')` passes, and the snapshot diff moves only the two sessions rows.
- [ ] 4c: every case of `describe('course-proposal: submit gate')` and `course-submit-gate.unit.test.ts` passes.
- [ ] 4b and 4c: code-review, then security-review, ran with no Critical or High finding open.
- [ ] No migration was added (`git log origin/main --oneline -- src/migrations` shows no commit from these PRs).

## Review Focus

1. **4a-1 is a move.** The diff of `schedule-host.tsx` against the old `space-calendar-editor.tsx` changes only the props named in Seams 1. The existing space calendar tests pass with path edits only.
2. **4a-2, one source for meetings.** A meeting set in the drawer becomes a calendar change (`add-block`, `move-block`, `delete-block`, or a block of `create-item`). It never goes as `detail.meetings` (the server refuses two sources, `calendar-sources.ts:317-318`).
3. **4a-2, Cancel and Delete.** **Cancel** drops an added session. The drawer's **Delete session** on an added session drops it (`keepChange`, `calendar.tsx:258-259`). Neither sends a request.
4. **4b, the create side.** The snapshot does not prove it (Code on main 18). Int cases 4 and 9 prove it.
5. **4b, writes that override access.** The owner's delete of a declined course still deletes its sessions (`deleteCourseDependents`). Int case 10 proves it.
6. **4b, null status.** `not_in` drops SQL nulls, so `SCHEDULE_OPEN` keeps an explicit `exists: false` branch, as `NOT_LIVE` does (`review-status.ts:171-174`).
7. **4c, the gate runs only on an owner's move into `submitted` on a course that is not live.** Admin writes, autosaves, live edit submissions and a stay at `submitted` skip it.
8. **4c, both locales.** The hook reads the stored course with `locale: 'all'` and `draft: true`, and overlays the incoming data for `req.locale`. A title in one language and a description in the other is a gap.
9. **4b and 4c together: a session write against a concurrent submit.** Submit holds the course row lock (Code on main 15). A session write takes no lock on the course. So a session delete can commit after the gate counted sessions. See Open question 1. The review notes it and does not block on it.

## Decision log (structural)

Problems first, then each fix above the problems it solves.

- **Fix: one host with a `parent` prop and an `action` slot (4a-1).** Solves: (a) the course form would otherwise copy the space editor's save, drawer, leave guard and offer wiring; (b) a Done button inside the host would be a parameter only the space tab understands.
- **Fix: Add session inside `Calendar`, keyed on `newItemKind` (4a-2).** Solves: (a) the edit session lives in `Calendar`, so a host button would need a handle into its state; (b) a per-host flag would be a special case.
- **Fix: `setMeetings(itemId, rows)` on the edit session, handed to the host through `onOpen` (4a-2).** Solves: (a) the staged drawer hides meetings; (b) a meeting set in the drawer must show on the grid before **Save**; (c) the server allows one meeting source per save.
- **Fix: `SCHEDULE_OPEN` as the `while` of `editsCourse` (4b).** Solves: (a) `create`, `update` and `delete` must refuse the same set; (b) `canEdit` must agree with the refusal; (c) REST and MCP must be bound with no new code path.
- **Fix: a pure gate plus a `gateSubmit` extra on the review path (4c).** Solves: (a) the 4e form needs the gate on the client; (b) only `applyReview` knows the move and liveness; (c) the gate must bind REST.

## Open questions

Each has a default, so no build waits.

1. **Session write against a concurrent submit.** Session writes do not lock the course row, so a session delete that started before a submit can commit after the gate counted the sessions. The result is a submitted course with no session, or a session change just after the submit. Options: (a) accept it: one fellow, two concurrent requests, a window of milliseconds, and the admin sees the course in To review; (b) add a `beforeOperation` hook on sessions that locks the course row for a non-admin user, so the access check reads a settled status. A refusal in `beforeChange` or `beforeDelete` is not an option, because those hooks get no `overrideAccess` and `deleteCourseDependents` deletes sessions with override on the owner's request. **Default: (a), recorded as the plan's decision for the gate (Task G2).** A course that moves to `submitted` can in this one race end with no session, and an admin then requests changes. If the operator picks (b), it is one follow-up PR after 4b and 4c, and it first checks that Payload 3.94 runs `beforeOperation` before access in `create`, `updateByID` and `deleteByID`. It never refuses in `beforeChange` or `beforeDelete`, and it keeps `deleteCourseDependents` deleting with override.
2. **Gate message language.** The 400 carries English messages, as the cycle check does (`Courses.ts:619-621`). The 4e form shows its own translated copy per `path`. **Default: English messages in the 400.** The alternative is a message key per gap, which only matters if a non-portal client shows the text.
3. **Two create buttons in the toolbar.** After 4a-2 the edit toolbar has **New session** (a timed session on the shown day) and **Add session** (a session in the tray), and each day has its "+". Options: (a) keep both buttons; (b) make the one toolbar button do what **Add session** does, and keep timed creation on the day "+" and the draw. **Default: (a).** The owner decided that "New session" stays as the general action (decision 12, `docs/plans/2026-11-15-calendar-redesign.md:63`), and the spec does not say to remove it. (b) changes an owner decision, so it waits for the operator. If the operator picks (b), Task S2 changes what `onCreate` calls (`calendar.tsx:717-724`) and rewrites the case at `calendar-edit.browser.test.tsx:306-311`. The two toolbar buttons use different icons (Task S2).
4. **An empty tray.** The spec says "An empty tray says 'Every session has a time.'" and lists it in the onboarding copy. The tray mounts only when it has an entry (Code on main 8). Options: (a) keep the hidden tray, and the spec drops the line; (b) in edit mode the tray always mounts above the grid (decision 12) and shows the line when empty, one more row in 4a-2. **Default: (a).** An always-on row above the grid costs vertical space on a 390px phone. The line is host behavior, so 4e does not add it.

## PR 4a-1. Schedule host (`portal/phase-4a-schedule-host`)

Base `origin/main`. No visible change. No migration.

### Task H1: Move the editor to `schedule-host.tsx`

**Skills:** tdd, modern-web-guidance.

**Files:** Create `src/components/space/schedule-host.tsx`. Delete `src/components/space/space-calendar-editor.tsx`. Modify `src/components/space/space-calendar-tab.tsx`, `src/components/space/schedule-calendar.tsx` (the `useOpenScheduleItem` signature only), `src/components/space/schedule-save-hosts.unit.test.ts`, `src/actions/space-calendar-edit.browser.test.tsx`.

**Data shape:** `ScheduleHostProps` (Seams 1).

- [ ] **Step 1: Premises.** Re-read Code on main 1 to 4 and 20.
- [ ] **Step 2: Tests first.** In `schedule-save-hosts.unit.test.ts`, replace the path `src/components/space/space-calendar-editor.tsx` with `src/components/space/schedule-host.tsx`. In `space-calendar-edit.browser.test.tsx:134`, import `ScheduleHost` from `@/components/space/schedule-host`. Run both. Expected: FAIL (no file).
- [ ] **Step 3: Move.** `git mv` the file, rename the export to `ScheduleHost`, and add `'use client'` at the top. Replace `spaceId` with `parent`, and use `parent` in `useScheduleSave` and in `loadCalendarItems`. Replace the Done button with the `action` slot and `returnFocus`. Make `spaceHref` optional, and widen `useOpenScheduleItem(items, spaceHref?: string)` in `schedule-calendar.tsx:52` (today `spaceHref: string` is required): with no `spaceHref`, an item that has no page opens nothing.
- [ ] **Step 4: Caller.** In `space-calendar-tab.tsx`, `preloadable(() => import('./schedule-host').then((m) => m.ScheduleHost), { name: 'ScheduleHost' })`. Pass `parent={{ kind: 'space', id: spaceId, courseId }}`, with the `courseId` the tab already receives (the union in Seams 1 keeps the one copy of it). Render Done as the `action`, with its ref, `leave(onDone)` from `src/lib/leave-guard.ts`, and the focus return after Done (`requestAnimationFrame(() => edit.current?.focus())`). Pass `returnFocus={() => done.current}`.
- [ ] **Step 5: Run.** The two files of step 2 and `src/components/space/space-calendar.browser.test.tsx`. Expected: PASS. `git grep -n space-calendar-editor -- src e2e` prints nothing (plan documents under `docs/` still name the old file, so the check skips them). Commit.

### Task H2: Review and open PR 4a-1

**Skills:** code-review.

- [ ] **Step 1: Review.** code-review with Review Focus 1. This PR has no screen, so the 4a screen review runs in 4a-2.
- [ ] **Step 2: Open** `refactor(space): one schedule host with a calendar parent (portal phase 4a, PR 1)`. Per-PR order. The `e2e/space-calendar-edit.e2e.test.ts` CI shard passes unchanged.

**Verification (4a-1).**

- [ ] **unit and browser:** `schedule-save-hosts.unit.test.ts`, `space-calendar-edit.browser.test.tsx`, `space-calendar.browser.test.tsx`.
- [ ] **e2e:** `e2e/space-calendar-edit.e2e.test.ts` in CI, no test edits.

## PR 4a-2. Add session (`portal/phase-4a-add-session`)

Base `origin/main` after 4a-1 merges. Screen: the space Calendar tab. No migration.

### Task S1: A session with no meeting

**Skills:** tdd, ui-sdk (`.agents/skills/ui-sdk/SKILL.md`).

**Files:** Modify `src/lib/calendar-items.ts`, `src/lib/schedule-edits.ts`, `src/components/calendar/ui/calendar-edits.ts`, `src/components/calendar/ui/calendar-edits.unit.test.ts`, `src/actions/save-schedule-edits.int.test.ts`, `src/lib/schedule-changes.unit.test.ts`.

**Data shape:**

```ts
// calendar-items.ts
| { op: 'create-item'; kind: string; itemId?: string; blocks: NewBlock[] }
// schedule-edits.ts
blocks: z.array(newBlockSchema)
// calendar-edits.ts
changesOf({ items, base, working, newItemKind, added }) // added: readonly string[]
```

`added` holds the ids of items made with **Add session** that are still unsaved. `changesOf` emits one `create-item` per id in `added`, with that item's live working blocks, which may be none. An id in `added` with blocks emits one `create-item`, never two.

- [ ] **Step 1: Premises.** Re-read Code on main 6, 7 and 11.
- [ ] **Step 2: Failing tests.**
  - `calendar-edits.unit.test.ts`: "an added item with no block is one create-item with no blocks"; "an added item with two blocks is one create-item with both"; "an id in added that the host loaded is not created" (the save already returned it).
  - `save-schedule-edits.int.test.ts`: "a fellow creates a session with no meeting": `create-item` with `blocks: []` and an `edit` detail with a title. Expected: one new session with that title and `meetings: []`. "a new session with no meeting and detail meetings is still refused" (the existing rule at `calendar-sources.ts:287-290` holds).
  - `save-schedule-edits.int.test.ts`, per adapter (the shared schema now lets `blocks: []` reach all three): "a space parent creates a session with no meeting" (the space adapter delegates to the course adapter, so it passes `blocks: []` through unchanged, `calendar-sources.ts:441-448`); "a public parent refuses any create-item" (`publicSource.apply` throws `Choose a course to create a session.` before it reads `blocks`, `:487-489`, so an empty list is rejected at its boundary, not a crash); "an admin course parent creates a session with no meeting". No adapter reads `blocks[0]`.
  - `schedule-changes.unit.test.ts`: "a session added with no meeting is no change".
  - Expected: FAIL on the first two files, PASS on the third (it guards today's rule).
- [ ] **Step 3: Implement.** Widen the type and the schema. Add `added` to `changesOf`. Run. Expected: PASS. Commit.

### Task S2: Add session and `setMeetings` in the calendar

**Skills:** tdd, ui-sdk, modern-web-guidance, arc, better-accessibility.

**Files:** Modify `src/components/calendar/ui/use-edit-session.ts`, `calendar.tsx`, `calendar-toolbar.tsx`, `calendar-labels.ts`, `unscheduled-tray.tsx`, `calendar-edit.browser.test.tsx`.

**Data shape:**

```ts
// use-edit-session.ts, new state and operations
added: string[]
addItem(): string // a new item id, pushed to `added`; focus target: its tray entry (`data-tray-id`)
setMeetings(itemId: string, rows: MeetingTimes[]): void
// MeetingTimes = { id?: string; date: string; start_time: string | null; end_time: string | null }
// calendar.tsx, onOpen gets a fourth argument for an editable item
onOpen(id, blockId, item, edit?: { setMeetings(rows: MeetingTimes[]): void })
// calendar-labels.ts, two new labels (`create` stays "New session")
addItem?: string
addedItem: (title: string) => string
// calendar-toolbar.tsx, a second button beside the create button
onAdd?: () => void // set in edit mode with newItemKind; calls session.addItem()
```

`session.items` also holds one synthetic item per id in `added` that has no live block, in the shape of `calendar.tsx:280-288` (`title: labels.newItem`). So the tray lists it (`calendar.tsx:498-504`). An unsaved item shows `labels.newItem`, "New session", as a drawn item does. The server names it "Session N" after **Save** (`numberedSessions`, `calendar-sources.ts:250-257`). The client does not number sessions, because that would copy the server rule.

`setMeetings` makes the item's live working blocks equal to `rows`. A row's `id` matches a working block's `blockId` within the item (`calendar.tsx:331-337` hands rows with `id: block.blockId`, not `EditBlock.id`). `''` and `null` both mean all day (the form uses `''`, `schedule-edit-drawer.tsx:90-91`; `MeetingTimes` uses `null`). A row with an `id` of a working block moves that block. A row with no `id` adds a block (`newBlock`). A working block that no row names is removed with the rule of `removeBlock` (a loaded block stays as a ghost, a page-made block goes). An all-day row (no times) makes an all-day block. A row outside the calendar's hour range is refused, as `move` refuses one (`use-edit-session.ts:153-160`). After `setMeetings`, when the first new block's day is not shown, `Calendar` calls `go(view, day)` (`calendar.tsx:445`, `:462` use the same call), because on a 390px one-day view the placed block is otherwise off screen. `cancel()` also clears `added`, and a save clears it.

- [ ] **Step 1: Premises.** Re-read Code on main 8, 9 and 21. Load the ui-sdk skill. Read `calendar.tsx:255-340` and `:730-745`.
- [ ] **Step 2: Failing browser tests** in `calendar-edit.browser.test.tsx`, each in English and in Arabic (`dir="rtl"`):
  1. "Add session shows beside New session in edit mode with newItemKind, and not in view mode or without newItemKind." The cases at `:306-316` stay unchanged.
  2. "Add session puts 'New session' (`labels.newItem`) in the tray, moves focus to its entry, and announces it" (`addedItem` text in the calendar's live text).
  3. "the save sends one create-item with no blocks for an added session."
  4. "setMeetings from onOpen adds a block that shows on the grid with the Unsaved mark, and the item leaves the tray."
  5. "setMeetings with a moved row sends move-block; with a row left out sends delete-block."
  6. "Cancel drops an added session and its blocks."
  7. "at a 390px container, the tray shows above the grid (Deviation 8), and a meeting on a day outside the one-day view moves the day switcher to that day" (the one-day view, spec "under a 640px container").
  8. "in the Agenda view, Add session shows its entry in the tray, and its menu places it on a day."
  - Expected: FAIL.
- [ ] **Step 3: Implement.** In `calendar-toolbar.tsx`, render **Add session** as an Arc `Button` (`variant="secondary"`, `size="sm"`, the lucide `ListPlus` icon with `aria-hidden`, so it differs from **New session**, which uses `Plus`) before the create button, when `onAdd` and `labels.addItem` are set. On the phone toolbar it follows the existing `createText` rule (`calendar-toolbar.tsx:76-79`): the icon stays, the text hides, and `aria-label` keeps the name. It has no animation, so no reduced-motion branch. The existing `focusTarget` path cannot reach a tray entry: `focusable()` finds only `[data-span-id]`, `[data-allday-id]`, `[data-add]` and `[data-track]` (`use-edit-session.ts:81-92`), and its effect runs only when `working` changes (`:95-100`), which `addItem` does not do. So `unscheduled-tray.tsx` gives each entry `data-tray-id={item.id}`, `addItem` sets a tray focus target, and an effect keyed on `added` focuses it. Run. Expected: PASS. Commit.

### Task S3: Meetings in the staged drawer

**Skills:** tdd, modern-web-guidance, better-accessibility.

**Files:** Modify `src/components/space/session-form.tsx`, `src/components/space/use-schedule-drafts.tsx`, `src/components/space/schedule-host.tsx`, `src/components/admin/course-calendar.tsx`, `src/actions/space-calendar-edit.browser.test.tsx`.

**Data shape:** `useScheduleDrafts().open(item: CalendarItem, edit?: { setMeetings(rows: MeetingTimes[]): void })`. On **Apply**, when the rows differ from `item.blocks`, call `edit.setMeetings(rows)`. The detail keeps no `meetings` (Review Focus 2). `SessionFormStage` gets an optional `setMeetings`. The Meetings rows show only when the stage carries it, so a host that passes no `edit` (the public calendar editor) keeps today's form, and Apply there cannot drop a meeting.

- [ ] **Step 1: Premises.** Re-read Code on main 9 and 10 (three hosts).
- [ ] **Step 2: Failing browser tests** in `space-calendar-edit.browser.test.tsx`:
  1. "the staged drawer shows Meetings, with the item's working blocks as rows."
  2. "Apply with a new meeting row places the session on the grid before Save" (keyboard only: Tab to **Add meeting**, type the date, the start and the end, Enter on **Apply**).
  3. "Apply with no meeting change calls no setMeetings."
  4. "a meeting error (end before start) keeps the drawer open with the field error" (the existing `meetingIssue` check, `session-form.tsx:263-270`).
  5. "a host with no `edit` shows no Meetings rows in the staged drawer."
  - Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the `!stage &&` guard on the Meetings field. Pass `edit` from the `onOpen` of `schedule-host.tsx` and of `course-calendar.tsx:198` to `staged.open`. The public calendar editor stays as it is. Run. Expected: PASS. Commit.

### Task S4: Copy and the e2e

**Skills:** tdd, better-writing, then humanizer (copy only).

**Files:** Modify `messages/en.json`, `messages/ar.json`, `src/components/space/schedule-calendar.tsx` (labels), `src/components/admin/calendar-admin-text.ts` (labels), `src/components/admin/calendar-admin-text.unit.test.ts`, `e2e/space-calendar-edit.e2e.test.ts`.

**Copy:** add `CalendarAdmin.addSession`: "Add session", and `CalendarAdmin.addedSession`: "{title} is in Unscheduled." Both hosts pass them as `addItem` and `addedItem` (`schedule-calendar.tsx:27-32`, `calendar-admin-text.ts:28-31`). `CalendarAdmin.newSession` does not change: it is the **New session** button (`create`), and in the admin host it also names a drawn session (`newItem`, `calendar-admin-text.ts:29`). In the space host `newItem` is `SpacePost.scheduleKind` (`schedule-calendar.tsx:29`). Arabic: gender-neutral noun phrases (D8).

- [ ] **Step 1: Failing e2e cases** in `e2e/space-calendar-edit.e2e.test.ts`, after the existing four, in the same serial block:
  1. "a fellow adds a session, places it through the drawer with the keyboard only, and saves" (English, 1440px). Edit, **Add session**, Enter on the tray entry, add a meeting on `2034-10-06` from 10:00 to 11:00 with the keyboard only, **Apply**. Pass: a block named "New session" with "Unsaved" shows on Friday, October 6. **Save**. Pass: the database holds one more session of the course, named "Session N" by the server, with one meeting on `2034-10-06`, `10:00` to `11:00`. The date is in the future, so the offer opens prefilled, with no branch (the existing case at `:282` shows the pattern).
  2. "the same in Arabic at 390px": the tray shows above the grid (Deviation 8), the drawer is the bottom sheet, and the one-day view shows the new block after **Apply**. Pass: as case 1, and `document.documentElement.scrollWidth <= innerWidth` (no horizontal scroll).
  - The test cleanup finds the course's sessions after each case and tracks each new id with `track` (`createTracker`), because a **Save** returns no id to the test.
  - Expected: FAIL until the copy lands, then PASS.
- [ ] **Step 2: Implement** the copy. Run the e2e file. Expected: PASS. Commit.

### Task S5: Review, fix and open PR 4a-2

**Skills:** ux-auditor, better-interface (full), then break-ui (spec Review line for 4a).

- [ ] **Step 1: Screen review.** ux-auditor and better-interface on the space Calendar tab in edit mode, at 1440px and 390px, in English and Arabic. Check that at 390px the two toolbar buttons (**Add session**, **New session**) look different. Then break-ui with worst-case data: a long Arabic course title, 20 unscheduled sessions (the tray), a session title of 120 characters, a meeting at 23:00 to 23:59, and 3 meetings on one day.
- [ ] **Step 2: Code review** with Review Focus 2 and 3.
- [ ] **Step 3: Fix.** One fixer round. Run the PR's test files.
- [ ] **Step 4: Open** `feat(calendar): Add session and meetings in the staged drawer (portal phase 4a, PR 2)`. Per-PR order.

**Verification (4a-2).**

- [ ] **unit and browser:** `calendar-edits.unit.test.ts`, `schedule-changes.unit.test.ts`, `calendar-edit.browser.test.tsx`, `space-calendar-edit.browser.test.tsx`.
- [ ] **int:** `save-schedule-edits.int.test.ts`.
- [ ] **e2e:** `e2e/space-calendar-edit.e2e.test.ts` in CI, all six cases, and `e2e/course-calendar.e2e.test.ts` (the `/admin` course calendar runs on the toolbar that Deviation 4 changes).

## PR 4b. Session lock (`portal/phase-4b-session-lock`)

Base `origin/main`. No screen. No migration.

### Task L1: `SCHEDULE_OPEN` in the sessions access

**Skills:** tdd, payload (`.agents/skills/payload/SKILL.md`).

**Files:** Modify `src/collections/Sessions.ts`, `scripts/access-audit.snapshot.json`. Create `src/collections/course-proposal-lock.int.test.ts`.

**Data shape:**

```ts
// Sessions.ts, beside editsCourse
/** Review states in which a proposal is with an admin or was declined (D2). */
const PROPOSAL_HELD = ['submitted', 'rejected'] as const
/**
 * Courses whose sessions their fellows may change: a live course (ADR 0011),
 * or one that is not live and not held. `not_in` drops SQL nulls, so a course
 * with no review status has its own branch.
 */
const SCHEDULE_OPEN: Where = {
  or: [
    LIVE_MAIN,
    { 'review.status': { not_in: [...PROPOSAL_HELD] } },
    { 'review.status': { exists: false } },
  ],
}
const editsCourse = isAdminOrOwn(ownsViaFellows, { allow: ['fellow'], while: SCHEDULE_OPEN })
```

`LIVE_MAIN` comes from `src/lib/review-status.ts:176`. `createSession`, `update` and `delete` keep their shape and use the new `editsCourse`.

- [ ] **Step 1: Premises.** Re-read Code on main 5, 12, 13, 14 and 18.
- [ ] **Step 2: Failing int cases** in `src/collections/course-proposal-lock.int.test.ts`, `describe('course-proposal: session lock')`. Accounts: a fellow with a person and an admin (`account()`). Courses through `trustedWrites()`: `create` (draft), then `submit`, `decide(..., 'rejected')` or `decide(..., 'changes_requested')` as each case needs. Sessions made with `overrideAccess: true`. Each case uses its own course.
  1. "a fellow's session update on a submitted, never-published course is refused" (`payload.update` with `user`, `overrideAccess: false`: `Forbidden`).
  2. "the same on a declined, never-published course."
  3. "a fellow's session delete on a submitted course is refused."
  4. "a fellow's session create on a submitted course is refused" (the `createSession` path).
  5. "a fellow updates a session of a draft course, and of one sent back for changes."
  6. "a fellow updates a session of a live course whose draft copy is submitted" (ADR 0011: live sessions need no review).
  7. "an admin updates a session of a submitted course."
  8. "the course calendar of a submitted course loads with canEdit false, and its save is refused with code forbidden" (`saveScheduleEdits` through `runInRequest` with `signedInHeaders` of the fellow, as `save-schedule-edits.int.test.ts` does).
  9. "REST: a fellow's PATCH and POST to `/api/sessions` on a submitted course get 403" (`rest()`).
  10. "the owner's delete of a declined course still deletes its sessions" (the course delete endpoint, `POST /api/courses/:id/delete`, as the fellow: 200, and no session of that course is left).
  - Expected: cases 1 to 4, 8 and 9 FAIL. The others PASS (they guard today's behavior).
- [ ] **Step 3: Implement.** Add the constants, change `editsCourse`. Run. Expected: PASS.
- [ ] **Step 4: Audit.** `pnpm audit:access`. Expected: the snapshot diff changes only the `collection:sessions` `update` and `delete` rows (their names now hold the `while` JSON). The `create` row does not move. Commit.

### Task L2: Reviews and open PR 4b

**Skills:** code-review, then security-review (spec Review line for 4b).

- [ ] **Step 1: code-review** with Review Focus 4, 5 and 6, against spec D2 and "Sessions lock on a proposal with an admin (D2)".
- [ ] **Step 2: security-review** of every write path to `sessions`: Local API with `user`, REST, GraphQL, `/api/mcp` (`draft-write.ts:207-214`), `saveScheduleEdits`, and the session drawer action (`src/actions/session-edit.ts`). Each one passes `overrideAccess: false` or is an admin or system path.
- [ ] **Step 3: Fix.** One fixer round. Run the PR's test file.
- [ ] **Step 4: Open** `feat(sessions): lock a proposal's sessions while an admin holds it (portal phase 4b)`. Per-PR order.

**Verification (4b).**

- [ ] **int:** `src/collections/course-proposal-lock.int.test.ts`, and the existing `save-schedule-edits.int.test.ts`, `session-edit.int.test.ts` and `space-calendar.int.test.ts` (no regression for draft and live courses).
- [ ] **audit:** the snapshot diff of Task L1 step 4.

## PR 4c. Submit gate (`portal/phase-4c-submit-gate`)

Base `origin/main`. No screen. No migration.

### Task G1: `courseSubmitGaps`

**Skills:** tdd.

**Files:** Create `src/lib/course-submit-gate.ts`, `src/lib/course-submit-gate.unit.test.ts`. Modify the lint config (the override).

**Data shape:**

```ts
import type { Locale as Lang } from '@/i18n/routing' // type-only, so the file stays client-safe
/** The fields the gate reads, as a read with `locale: 'all'` returns them. */
export type CourseAllLocales = {
	title?: Partial<Record<Lang, string | null>> | null
	description?: Partial<Record<Lang, unknown>> | null // Lexical JSON
	course_type?: string | null
}
export type SubmitGap = {
	field: 'title' | 'description' | 'course_type' | 'sessions'
	section: 'basics' | 'teaching' | 'sessions'
	message: string
}
export const courseSubmitGaps = (course: CourseAllLocales, sessionCount: number): SubmitGap[]
```

Rules (D4):

- A language is complete when its title has a character that is not white space and its description has a text node with such a character. The description check is a recursive walk of `children` from `root` in this file, because text in a list, a link or a quote is two or more levels down. It does not import `src/lib/plaintext.ts`, which pulls in Payload's Lexical package, because the 4e form imports this file on the client (Seams 4).
- No complete language: when no language has a title, one `title` gap. Then, when no language has both, one `description` gap ("Add a description in the language of the title.").
- No `course_type`: one `course_type` gap.
- `sessionCount < 1`: one `sessions` gap.
- The order is the form's section order: basics, teaching, sessions.

- [ ] **Step 1: Failing unit table** in `course-submit-gate.unit.test.ts`:
  1. Title and description in Arabic, a type, 1 session: `[]`.
  2. Title and description in English, a type, 1 session: `[]`.
  3. Title in English, description in Arabic only: one `description` gap.
  4. No title in either language: `title` and `description` gaps.
  5. A description of empty paragraphs only: `description` gap. A description that is only a bulleted list with text is complete.
  6. A title of spaces only: `title` gap.
  7. No `course_type`: `course_type` gap.
  8. 0 sessions: `sessions` gap.
  9. Every gap at once: four gaps in section order.
  - Expected: FAIL.
  - The import limit (nothing from `payload` or `@payloadcms/*`) is a `no-restricted-imports` override for `src/lib/course-submit-gate.ts` in the lint config, as for `@ui-sdk/*`, not a test.
- [ ] **Step 2: Implement.** Run. Expected: PASS. Commit.

### Task G2: The gate on the review path

**Skills:** tdd, payload.

**Files:** Modify `src/lib/review-hooks.ts`, `src/collections/Courses.ts`. Create `src/collections/course-proposal-gate.int.test.ts`.

**Data shape:**

```ts
// review-hooks.ts
export type ReviewOptions = {
	// ...as today
	/** Refuses an owner's move into `submitted` on a document that is not live. Throws to refuse. */
	gateSubmit?: (args: { id: number | null; data: Record<string, unknown>; req: PayloadRequest }) => Promise<void>
}
// reviewHooks(kind, extra: Pick<ReviewOptions, 'onApprove' | 'approvalOutcome' | 'gateSubmit'>)

// Courses.ts, a named const beside courseReview
const refuseCourseSubmitGaps: NonNullable<ReviewOptions['gateSubmit']>
```

- `applyReview` becomes `async`. It calls `gateSubmit` when `!trusted && !live && from !== 'submitted' && to === 'submitted'`, for `create` and `update`, after the moves are checked and before it returns `data`. `id` is null on create.
- `refuseCourseSubmitGaps`: with an `id`, read the stored course (`req.payload.findByID({ collection: 'courses', id, locale: 'all', draft: true, depth: 0, select: { title: true, description: true, course_type: true }, overrideAccess: true, req })`), and count its sessions (`req.payload.count({ collection: 'sessions', where: { course: { equals: id } }, overrideAccess: true, req })`). With no `id`, the stored course is empty and the count is 0. Overlay `data.title`, `data.description` and `data.course_type` on the stored values for `req.locale`. A `req.locale` other than `en` or `ar` (for example `all`) overlays nothing, and the gate reads only the stored values plus `data.course_type`. This is safe because Payload ignores `locale: 'all'` on `update` (`src/lib/locale-split.ts:1-6`, and `owner-moves.ts:41-42` writes one `update` per locale), and no repo caller writes a course with it. Step 1 re-checks this on Payload 3.94.2 (`updateByID` reads `req.locale` for the write). Call `courseSubmitGaps`. On a gap, `throw new ValidationError({ collection: 'courses', errors: gaps.map((gap) => ({ path: gap.field, message: gap.message })) })`.
- `Courses.ts:120`: `const courseReview = reviewHooks(courseNoun, { gateSubmit: refuseCourseSubmitGaps })`.
- The course row is already locked by `capturePublishedFellows` when the gate counts (Code on main 15).
- **Decision (Open question 1):** a session delete that races a submit is accepted (option a). The gate does not lock sessions.

- [ ] **Step 1: Premises.** Re-read Code on main 15, 16 and 17. Check that Payload 3.94.2 still ignores `locale: 'all'` on `update`. If it writes it, the gate overlays each locale's incoming value, and the stop rule applies.
- [ ] **Step 2: Failing int cases** in `src/collections/course-proposal-gate.int.test.ts`, `describe('course-proposal: submit gate')`. Each submit is the fellow's full save (no `draft` flag), `payload.update({ collection: 'courses', id, data: { _status: 'draft', review: { status: 'submitted' } }, locale, user, overrideAccess: false })`, the same data that `trustedWrites().submit` sends with override (`testing/portal-lists.fixture.ts:61-75`). Each case names the request `locale`. Each course has a `course_type` unless the case says otherwise. `trustedWrites().create` calls `payload.create` with no `draft` flag (`testing/portal-lists.fixture.ts:46-50`), and a full create validates the required `course_type` (`Courses.ts:271-276`). So a case course with no title or no type is made with `payload.create({ ..., draft: true, overrideAccess: true })`.
  1. "refused with no description" (`locale: 'en'`, English title, no description, 1 session): 400 with the path `description`.
  2. "refused with no session" (`locale: 'en'`, English title and description, 0 sessions): 400 with the path `sessions`.
  3. "refused with a title in English and a description in Arabic only" (`locale: 'en'`): 400 with the path `description`.
  4. "accepted with title and description in Arabic and a session with no meeting" (`locale: 'ar'`): the main row is at `submitted`.
  5. "a REST submit is refused the same way" (`rest('PATCH', ...)` as the fellow, `?locale=en`, case 2's course): 400 whose body names `sessions`.
  6. "a REST create at submitted is refused for no session" (`rest('POST', 'courses', ...)` with a title, a description, a type and `review.status: 'submitted'`): 400 with the path `sessions`.
  7. "refused with no course type" (`locale: 'en'`, English title and description, 1 session, no type): 400 with the path `course_type`. The gate runs before Payload's required check (Code on main 17).
  8. "an admin's move to submitted is not gated" (case 2's course, as the admin).
  9. "a live course's edit submission is not gated" (a published course, an edit with a draft save, then the move to `submitted` with no session left): accepted.
  10. "withdraw, then resubmit, is gated again" (case 4's course: withdraw through `ownerMove`, delete its session as the admin, resubmit as the fellow): 400 with the path `sessions`.
  - Expected: cases 1, 2, 3, 5, 6 and 10 FAIL. Cases 4, 7, 8 and 9 PASS (they guard what must not change).
- [ ] **Step 3: Implement.** Run the new file and `src/lib/owner-moves.int.test.ts`, `src/lib/review.unit.test.ts` and the full int project (`pnpm test:int` or the CI shards). The grep `git grep -l "status: 'submitted'" -- '*.int.test.ts' 'testing/*.fixture.ts'` is only a start list, because a status can come from a variable. A fixture that submits a course with `user` and no session or description now fails: add the missing data to that fixture, never a bypass. Expected: PASS. Commit.

### Task G3: Reviews and open PR 4c

**Skills:** code-review, then security-review (spec Review line for 4c).

- [ ] **Step 1: code-review** with Review Focus 7 and 8, against spec D4 and "Submit gate (D4)".
- [ ] **Step 2: security-review:** the gate binds Local API with `user`, REST and GraphQL, and `/api/mcp` (it is a hook, so `overrideAccess` does not skip it); the reads inside the hook pass `req`; an autosave cannot move the status (`applyReview` resets it before the gate).
- [ ] **Step 3: Fix.** One fixer round. Run the PR's test files.
- [ ] **Step 4: Open** `feat(courses): refuse a course submit with blocking gaps (portal phase 4c)`. Per-PR order.

**Verification (4c).**

- [ ] **unit:** `course-submit-gate.unit.test.ts`, `review.unit.test.ts`.
- [ ] **int:** `src/collections/course-proposal-gate.int.test.ts`, `src/lib/owner-moves.int.test.ts`, and the full int project (Task G2 step 3).
