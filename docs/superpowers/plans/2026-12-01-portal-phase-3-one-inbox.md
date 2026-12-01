# Portal phase 3: One Inbox. Plan

> **For agentic workers:** use the pstack poteto-mode skill and its Feature playbook. Use only pstack/poteto skills for workflow. Never use superpowers or caveman (`docs/superpowers/` is only a folder name). UI skills for P1: `modern-web-guidance`, `arc`, `ui-sdk`.

**Goal:** Merge Inbox and To review into one Inbox. Each reviewed item is one chat thread between its owner and the admins. Every change to the document is an event in that thread. A decision is a button, not a message.

**Design source:** the operator's clickable prototype and its notes, Round 5 and 5b (outside the repo). The decisions that bind are copied below.

## Check open source first

| Need                   | Candidates                                                              | Decision                                                                                                                           |
| ---------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Thread with event rows | Arc `chat-thread` and `comment-thread`; ui-sdk (no thread or chat part) | **Own `ol`** built from Arc parts. Neither Arc part has event rows (their rows are messages and days, or comments).                |
| List with one Tab stop | Arc (no listbox); ui-sdk `listbox`                                      | **ui-sdk `listbox`** behind a wrapper in `src/components/sdk/` (ADR 0012).                                                         |
| Word marks             | Code-diff view components; CSS Custom Highlight API; installed `diff`   | **`diff` 8.0.4** `diffWords` with `Intl.Segmenter`, shown as `<ins>`/`<del>`. Code-diff views mark lines. Highlights are not read. |
| History column         | Arc `timeline`                                                          | **Arc `timeline`** with two optional props (a select callback and labels).                                                         |
| Review or ticket app   | Chatwoot, Zammad and others                                             | **Not suitable.** The thread is part of the Payload documents, their access rules and their versions.                              |

## Phases

| PR  | Content                                                                                                                                                                                                   | Screen                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| P1  | This UI on typed sample data. No database, API, realtime or write. Route `/spaces/inbox-next`, admin only, behind `PORTAL_INBOX_NEXT=1`. No nav entry.                                                    | new, hidden              |
| P2  | Data model and migration: `thread-events` (replaces `review-events`), `thread-reads`, a `thread_status` field written by one hook. Remove the owner edit lock during review in `src/lib/review-hooks.ts`. | none                     |
| P3  | Saves write change events. The hook runs the diff once, at save time, and stores the parts. The part types and the word-mark helper move to `src/lib`, so the hook does not import `src/portal`.          | none                     |
| P4  | Decisions and messages go to the server. Decisions use the pending provider and the phase 2 review endpoint (`/api/{collection}/{id}/review`).                                                            | the hidden route is live |
| P5  | Realtime on the notifications SSE stream.                                                                                                                                                                 | live updates             |
| P6  | `/spaces/inbox` and `/spaces/review` become the new Inbox, with redirects. Review links keep working.                                                                                                     | everyone                 |

## Data model (P2)

- `thread-events`: `document` (articles, courses or publications), `at`, `actor`, `side` (set by the server), `kind` (`message`, `change`, `status`), `body`, `status` + `tier` + `note`, `source` + `version` + `parts` (json) + `payload_version`.
- Only an owner's **Send new version** makes an owner change event (version n+1). Owner draft saves and autosave make none. An admin's manual dashboard save on a document with an open thread makes one `dashboard-edit` event. More saves by that admin within 10 minutes update it.
- Status events come only from decision moves, in the same transaction as the document change. `thread_status` caches the status that the events give, so the list needs no event scan.
- `thread-reads`: `user`, `document`, `last_read_event`. Unread is the entries by other people after it.
- Access: all admins and the document owners read the thread and write messages (a named rule, `adminOrDocumentOwners`). `change` and `status` events come only from server hooks (`nobody` over REST). No update or delete. A thread is never public, in search or in an export.
- Migration: each `review-events` row becomes an event. A submit becomes a change with no parts. An admin's "changes requested" note becomes a message. The other decisions become status events. `thread_status` is computed once.

- Open question: fellow reviewers for course-space articles (waiting on the operator).

## Realtime (P5)

- The same stream with a new event name, `thread`. The save hook sends one `pg_notify` with a `recipients` list (all admins and the owners). The hub delivers to each.
- The payload carries a short message body and no parts. Over 7800 bytes the tab fetches the events after its last one.
- At the bottom of a thread a new event is followed. Scrolled up, a "new messages" button shows and the view stays. The tab that caused the event skips it by `origin`.
- On `resync`, reconnect, the 15-minute stream end and tab focus: fetch the open thread after its last event, and the list counts.
- No typing indicator. A thread event shows no toast in a tab with that thread open. The bell keeps one unread row per item and updates it. A push goes only on create.

## Contract (P1, `src/portal/one-inbox/types.ts`)

- `InboxSource` has one method, `load()`, which returns `InboxData`: the viewer, the time, the list rows, the threads, and the feeds that did not load. P1 has a fixture source. A later PR replaces the source. It may load threads one at a time, behind the same types.
- `ThreadEvent` is a union on `kind`: `message`, `status` (`published`, `declined`, `removed`, `kept`, `withdrawn`) and `change` (`owner-send`, `dashboard-edit`, `removal-request`) with `parts: ChangePart[]`.
- `ChangePart` is a union on `op`, one per operation: `submission`, `text`, `title`, `details`, `cover`, `sessions`, `people`, `order`, `removal`.
- `InboxRow` is a union on `nature`: `thread`, `applicants`, `update`. `threadRow()` derives a thread row from its thread, the same rule for the fixture and for a local change.
- `ItemThread` holds the item facts, its events, the last read event, the decision options and the owner's unsent draft.
- What the viewer may do is data on each item (`decision.canDecide`, `decision.canSend`, `decision.tiers`). No component asks which role the viewer has.
- Components take props and never fetch.

## Rules (P1)

- Status comes from events, never from who wrote last. An owner send gives Draft sent (Edits sent on a live item). The first message after it gives In discussion, which stays until a status event.
- Badge: each item once, when it has unread activity for the viewer or needs the viewer's decision. For an admin that is every open thread. Unread updates are not counted.
- The thread opens at the New line, else at the newest event.
- Layout follows the room of the Inbox, not the window: three columns from 1000 px, list and thread from 720 px (details in a drawer), one pane below (details in a bottom sheet).
- Keys J, K, Enter, ? and Esc work only while focus is in the list or the thread, never in a text field.
- A decision waits 5 s with Undo. In P1 every move changes local state only, and the page says that it is a preview.
