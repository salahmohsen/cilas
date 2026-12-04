# Sources and open-source check

Checked 2026-12-04 with the GitHub API.

| Candidate                                                                                                         | What it gives                                                               | Stars   | Contributors (first page) | Last push  | License                     |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------- | ------------------------- | ---------- | --------------------------- |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable)                                                       | PRODUCT.md and DESIGN.md files, design playbooks                            | 121,961 | 65                        | 2026-12-04 | Apache-2.0                  |
| [google-labs-code/design.md](https://github.com/google-labs-code/design.md)                                       | DESIGN.md format spec and linter (spec marked alpha, per secondary sources) | 29,449  | 26                        | 2026-11-18 | Apache-2.0                  |
| [emilkowalski/skills](https://github.com/emilkowalski/skills), `learn-taste` (already installed for the operator) | Turns design corrections into rules with a why                              | 62,700  | 3                         | 2026-12-02 | MIT                         |
| [anthropics/skills](https://github.com/anthropics/skills), `skill-creator`                                        | Skill structure and trigger descriptions                                    | 204,323 | 16                        | 2026-12-04 | none detected at repo level |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill)                                                   | Fixed design guidance; from its description it does not learn one user      | 125,535 | 24                        | 2026-12-04 | MIT                         |
| [skeltonmedia/design-taste-skills](https://github.com/skeltonmedia/design-taste-skills)                           | Taste file, interview, rejection log                                        | 0       | 1                         | 2026-10-26 | MIT                         |
| [krispuckett/prefer](https://github.com/krispuckett/prefer)                                                       | Infers taste from old chats                                                 | 0       | 1                         | 2026-11-03 | MIT                         |

Stars and push dates do not prove quality. Open issues and security posture were not reviewed in depth: every candidate is instruction text, and this skill adds no dependency and runs no third-party code.

## Recommendation: extend

Keep a small repo skill of our own that uses the DESIGN.md split and borrows the method of `learn-taste`.

- From impeccable and the DESIGN.md format: the system file, separate from preferences, with the canonical headings. Our DESIGN.md lives in this folder and only points to tokens, so impeccable's context loader does not pick it up by itself.
- From `learn-taste`: capture the user's own words, write at the class level, mark an inferred why, treat a repeated correction as a failed rule, prefer a check over a sentence.
- From the skill-creator and write-a-skill patterns: a description that names its triggers, a short SKILL.md, detail in separate files.

Why not adopt `learn-taste` as it is: it runs only when the user calls it, it proposes and waits for approval, and it keeps no ids, confidence, supersede links or changelog. The operator asked for a skill that captures automatically and keeps new notes in harmony with old ones. It stays useful for a manual pass over old sessions.

Not found in this brief search: a maintained skill that does that reconcile step. The search was not exhaustive.
