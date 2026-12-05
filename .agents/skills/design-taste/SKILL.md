---
name: design-taste
description: Applies and maintains the operator's design taste for CILAS. Use before any UI work (components, pages, layout, type, spacing, filters, boards, panels, motion, copy on screen, responsive or Arabic/RTL behavior), on every design note, correction or approval from the operator, and after each UI PR the operator approves or corrects.
---

# Design taste

Two files, two jobs:

- [DESIGN.md](DESIGN.md): the system. Tokens, components, where they live.
- [taste.md](taste.md): the operator's preferences. One entry per rule, with its evidence.

## Before UI work

1. Read [taste.md](taste.md) in full. Apply every `live` entry whose scope covers the work.
2. Read [DESIGN.md](DESIGN.md) and follow its links for the parts you touch.
3. Follow `AGENTS.md` for the order of choice of a UI part.

`live` entries beat general design advice from other skills (arc, impeccable and the like). If an operator brief for the current task says otherwise, follow the brief and reconcile it.

An entry with confidence `low` or `medium` is a default, not a law. If it fights the task, say so and ask.

When you think the operator's idea is wrong, say so plainly with data, give one recommendation, and let the operator decide.

## Reconcile

Run this on **each new operator design note**: a request, a correction, a "no", an approval of a choice that a new agent would not make by default, or a value the operator changed by hand. Run it in the same task, without being asked.

1. **Capture** the operator's exact words (keep their spelling), the date, and the PR or thread.
2. **Filter.** Skip functional bugs and facts about one screen's content. Keep what a new agent would get wrong again on a different component.
3. **Find related entries.** Search `taste.md` by element (card, filter, button, panel), property (size, spacing, label, order) and scope. Also check `superseded` entries, so an old idea does not come back unnoticed.
4. **Classify** the note:

   | Class      | Meaning                                      | Action                                     |
   | ---------- | -------------------------------------------- | ------------------------------------------ |
   | new        | No entry covers it                           | Add an entry with the next free id         |
   | reinforce  | Says what an entry says                      | Add the evidence, raise the confidence     |
   | refine     | Narrows, widens or adds a value or exception | Edit that entry in place, add the evidence |
   | contradict | Cannot both be true                          | See step 5                                 |

5. **Contradiction.** An explicit, newer operator statement wins. Set the old entry to `superseded`, add `Superseded by` to it and `Supersedes` to the new one. If the newer note is not explicit (an implied change, a one-off screen, your own reading of it), keep the old entry and ask the operator. **Never leave two `live` entries that disagree.**
6. **Write at the class level.** "Toolbar controls are 32px", not "the Applicants filter button is 32px". Use the operator's reason as `Why`. If they gave none, write your best reason and start it with `Inferred:`.
7. **Log** one dated line in the changelog at the end of `taste.md`: ids, class, and a few words.
8. **Report** the ids you added or changed in your reply, so the operator can correct them.

Only the operator's taste goes in. Good practice that the operator never expressed or approved does not. A study finding is `low` or `medium` until the operator confirms it.

If a script or lint rule can catch a violation, propose it too: a check holds better than a sentence.

## After a UI PR (self-improvement)

After the operator approves or corrects a UI PR:

1. Collect every correction and approval from the thread, the PR comments and the run notes.
2. Run Reconcile on each one.
3. An approval of a choice that rests on a `low` or `medium` entry raises it to `high`.
4. A correction of something an entry already said means the entry failed: rewrite it stricter (a number, a token, "never"). Do not add a duplicate.

The operator tests and approves a UI PR before it merges.

## Entry shape

```md
### T-00N: short name

- Rule: one line.
- Why: the operator's reason, or "Inferred: ...".
- Evidence: "exact quote" (YYYY-MM-DD, PR or thread link).
- Scope: site-wide, portal-wide, or one surface.
- Confidence: high | medium | low
- Status: live | superseded
- Supersedes: T-00X (only when it does)
- Superseded by: T-00Y (only when it is)
```

When parts of a rule differ, name them: `high (44px), medium (16px inputs)`. `high`: the operator stated or approved it. `medium`: derived from a study or a record that the operator ordered you to follow. `low`: your reading, not confirmed.

Never invent a quote. If only "yes" or "agree" was recorded, write "approved" and say what was proposed.
