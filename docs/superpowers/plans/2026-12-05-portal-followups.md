# Portal follow-ups and the two server rules: one PR

Brief for the builder. Branch: `portal/followups-no-editor`, which already holds the spec decision D19 and this brief. One PR to `main`.

**Rules.** Use only pstack/poteto skills; never superpowers or caveman. No `LEFTHOOK=0` or `--no-verify`. Never read or copy the main `.env`. No migration. The PR changes screens, so **do not merge**: the operator tests it first. One Opus code and security review plus CodeRabbit, one fix round. Update `docs/user-guide/` as the last commit, after review and code CI pass.

**Open source check.** This PR adds no tool, library or service.

## Server rules

Build from [the 4a-4c plan](2026-11-29-portal-phases-4a-4c-schedule-lock-gate.md). Ignore its 4a tasks and every mention of phase 4e: both are dropped (spec D19). Its "one PR per phase" split does not apply.

1. **4b, session lock:** Task L1. A non-admin cannot change the sessions of a never-published course that is `submitted` or `rejected` (D2).
2. **4c, submit gate:** Tasks G1 and G2. A submit with no title and description in one language, no course type, or no session is refused (D4). Open questions 1 and 2 take their defaults. Check how the refusal reads in `/admin`, which is now the only place a fellow submits from.

Run `pnpm audit:access` and commit the snapshot.

## Follow-ups from #113

Reproduce each one before the fix. Each fix gets a test that fails without it. If one does not reproduce, say so and change nothing.

3. **Mention note.** Deleting an applicant comment also removes the "mentioned you" Inbox note it made (`notifyMentioned`, `src/collections/ApplicantComments.ts`). The note links to an application and a choice, not to a comment, so keep it while another live comment there still mentions that account. A push already sent stays sent.
4. **Failed edit.** When saving an edit of a comment fails, the new text is kept (`src/portal/applicants/applicant-discussion.tsx`; a failed new reply already does this).
5. **Skip link on phones.** The focused skip link must not cover the logo or the title.
6. **Applicants heading, 600 to 699px.** Measure first. The target is 200px from the top. This was only an estimate.
7. **Arabic, 1280px.** The filter button is 33px tall against 32px.
8. **Mention pick by mouse.** One fast keystroke after the pick is lost.
9. **"/" key.** `src/components/search-results.tsx` has its own copy of `useSlashFocus`. Keep one rule. Move the hook where public and portal code can both import it; public components must not import from `src/portal`.
10. **`shortcut-spots`.** The en and ar cases of `src/components/shortcut-spots.browser.test.tsx` fail on the operator's Mac, also on the old base, while CI passes. Find the cause. Do not skip or loosen the test.

## Done

Typecheck, lint, unit, int and browser tests pass on the Mac. E2e runs in CI only. Report each item as fixed, not reproduced, or open, in Simplified Technical English.
