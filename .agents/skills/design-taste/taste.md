# Operator taste

Preferences of the operator for CILAS UI. Maintain this file with the Reconcile workflow in [SKILL.md](SKILL.md).

"Operator decision" means a recorded decision without verbatim words. Text in quotation marks after `Evidence:` is the operator's own words, spelling kept, unless it is a UI label.

Sources used below:

- PR #110: https://github.com/salahmohsen/cilas/pull/110
- PR #113: https://github.com/salahmohsen/cilas/pull/113
- PR #144: https://github.com/salahmohsen/cilas/pull/144 (the Pigeon Tower redesign; the operator's decisions D1 to D4 of 2026-12-07)
- "Arc study": a measured study of Arc's kanban, inbox and filter demos against our portal, 2026-12-04, ordered by the operator for PR #113.
- "Public redesign brief": the operator-ordered redesign of the public site to the Laravel architectural theme, branch `feat/public-redesign-laravel-theme`, milestones M1 to M18 (2026-12, before its PR).

Two looks share the code. The admin follows Arc (`src/components/admin/dashboard/arc-scope.css`). Every frontend page, the public site and the portal (`/tower`), shares the Laravel architectural skin in `src/app/(frontend)/skin.css`: warm stone grounds, monochrome ink, square surfaces, 2px controls and no resting shadows (T-028, T-047, T-048). The public site adds its frame layout inside `[data-site-frame]` (`src/components/site-frame.tsx`, `src/app/(frontend)/public-theme.css`), and the portal adds its shell and boards in `src/portal/theme/tokens.css`. The entries under "Arc surfaces and shapes" hold Arc's sizes and behavior for the portal; their colors, radii and shadows yield to the skin entries. Where two entries disagree, the entry whose scope names the surface wins.

## Sizing and type

### T-001: Arc compact scale, whole site

- Rule: Text steps are 11px chips, 12px meta, 13px body and controls, 15px emphasis, 18px page and panel titles, on the whole site, public pages included, set once through foundation tokens.
- Why: Arc's slightly smaller sizes feel better and more professional.
- Evidence: "i like how sizes in in their ui is slightly smaller and feels more good and profissinal thak my portal features designs are lacking! i want my elemnts zises and font sizes align with arc defaults in the kanaban board example." (2026-12-04, PR #113). Operator decision on scope: the whole site, in `foundation.css` (2026-12-04, PR #113).
- Scope: site-wide base tokens. Inside `[data-site-frame]` the public theme's `--pub-text-*` steps set the size (T-047).
- Confidence: high
- Status: live

### T-002: Arabic is one text step larger

- Rule: Arabic text is 1px larger at every step (body 14px, meta 13px, chips 12px, and so on) with the same control heights and spacing, set once by token overrides for Arabic.
- Why: Inferred: Arabic reads smaller than Latin at the same size, and the layout must not change between English and Arabic.
- Evidence: Operator decision: Arabic gets one step up with the same heights and spacing (2026-12-04, PR #113).
- Scope: site-wide
- Confidence: high
- Status: live

### T-003: Control heights

- Rule: Toolbar and header controls are 32px high; a segmented control has a 40px track with 32px items. Home's This week day strip is a day grid, not a segmented control (T-054).
- Why: One compact size makes a bar read as one row.
- Evidence: Operator size quote in T-001 and decision on control and segmented track heights (2026-12-04, PR #113).
- Scope: site-wide
- Confidence: high
- Status: live

### T-004: Touch targets stay large

- Rule: On touch screens, every hit area is at least 44px, even where Arc stays at 32px, and text inputs use 16px text so iOS does not zoom.
- Why: Compact looks must not cost touch accuracy.
- Evidence: Operator decision on 44px touch hit areas (2026-12-04, PR #113). The 16px input detail is from the Arc study. "Placeholder in comment composer need to be shorter or with smaller font size to render in full in mobile screen" (2026-12-05, PR #115): the fix shortened the words and kept 16px.
- Scope: site-wide
- Confidence: high (44px), medium (16px inputs)
- Status: live

### T-005: Keep our radii

- Rule: Adopting Arc sizes does not change our radius tokens.
- Why: Inferred: the operator asked for Arc's sizes and fonts, not its shapes.
- Evidence: Operator decision on the type scale: our radii stay (2026-12-04, PR #113).
- Scope: site-wide
- Confidence: high
- Status: superseded
- Superseded by: T-024

## Cards and labels

### T-006: Cards carry rich metadata with icons

- Rule: A card shows its useful metadata on the card itself, composed with icons and small graphics, so that it can be scanned without opening it.
- Why: Arc cards feel more informative.
- Evidence: "check why the arc components feels has better infromativein it's their metadata about the card in the main card, with good compositioning the lelements with their usage of icons and graphics with well short and concice elemnts name" (2026-12-04, PR #113).
- Scope: portal boards and inboxes (Inbox, Applicants, Calendar). Not the Articles and Courses lists: their cards carry one quiet line (T-055).
- Confidence: high
- Status: live

### T-007: Card composition

- Rule: Show a footer or extra row only when it has content, never cut the time or a chip, give a missing name a fallback, and use color only to carry a state or a kind that the text beside it also says.
- Why: Inferred: empty space and cut text make a card harder to scan.
- Evidence: Arc study, card findings (2026-12-04, PR #113). Kind colors on icons: the card notes quoted in T-030.
- Scope: portal-wide
- Confidence: medium
- Status: live

### T-008: Short, concise labels

- Rule: Use the shortest clear label, one word where it works ("Preview", "Edit", "Course").
- Why: Short names make a composition easy to read.
- Evidence: "with well short and concice elemnts name" (2026-12-04, PR #113). Approved 2026-12-03: "Open in dashboard" becomes "Edit" (`تعديل`) (PR #110).
- Scope: site-wide
- Confidence: high
- Status: live

## Filters and headers

### T-009: Direct filters

- Rule: Each filter field is one visible control; two clicks apply a value (field, then value), the menu stays open for more, and each option shows a live count. How several values work is T-031.
- Why: Direct filtering is better than a field picker behind one "Filter" button.
- Evidence: "how their filters are better than our filter fields with thier filters offering more direct way for filtering" (2026-12-04, PR #113). Two clicks and counts: Arc study.
- Scope: portal-wide
- Confidence: high (direct), medium (click and count details)
- Status: live

### T-010: Compact one-row filter bar

- Rule: Search, filters and the segmented control sit in one row with small text where the width allows, with no bordered filter box and no "No filters applied" line; the active state shows on the filter button and "Clear" shows only when a filter or a search is active. The look of the row is T-027.
- Why: Less chrome above the work.
- Evidence: "how the filter issues field well presented with it's small text and segment control" (2026-12-04, PR #113). Layout details: Arc study.
- Scope: portal-wide
- Confidence: high (small text, segmented control), medium (layout details)
- Status: live

### T-011: Share and discuss from the item

- Rule: A record that people decide on has a place to discuss it. Where it opens in a panel, the panel header has "Copy link", an icon button (with a tooltip) beside the previous and next arrows, that opens that exact record for those who may see it. A page header has no copy or share button (T-025).
- Why: An admin and a fellow must know which record they talk about before they confirm or change its status.
- Evidence: "i think i need the share option too in the header but i wanted to be able to chate the applicant, maybe i'm admin i want to discuss with a fellow about certain applican if i confirm or i change it's status, so admin and fellow need a link so theiy can tell which we're talking about." (2026-12-04, PR #113). "keep link should be an icon only and move them to the application header instead for more clean ui" (2026-12-05, PR #115). The page header exception: the copy button quote in T-025 (2026-12-05).
- Scope: portal-wide
- Confidence: high (applicants), medium (other panels)
- Status: live

## Responsive

### T-012: Boards behave like Arc's at every width

- Rule: Board columns have a fixed width, never stack and never become tabs; in a narrow container (about 613px window and below) show one column with scroll snap; use container queries.
- Why: The operator wants Arc's behavior on each screen size.
- Evidence: "did you captured arc kanaban word how it behave on different screens, sm,md,lg,xl if not, do it and implement it in our kanaban?" (2026-12-04, PR #113). Values: Arc study, breakpoints.
- Scope: portal-wide (boards and lists where it fits)
- Confidence: high (follow Arc), medium (values)
- Status: live

### T-013: Detail panel width

- Rule: A detail side panel is about 420px wide, and full width when the container is too narrow for it.
- Why: The board stays visible beside the panel.
- Evidence: Arc study, breakpoints; under the operator order quoted in T-012 (2026-12-04, PR #113).
- Scope: portal-wide
- Confidence: medium
- Status: live

### T-014: Check every breakpoint in both languages

- Rule: Check UI changes in English and Arabic at 360, 390, 640, 768, 1024, 1280, 1536 and 1920px, and 1px around each breakpoint the component uses.
- Why: Phone and desktop checks alone miss the widths between them.
- Evidence: Operator order quoted in T-012; Addendum widths (2026-12-04, PR #113).
- Scope: site-wide
- Confidence: medium
- Status: live

## Item pages and panels

### T-015: Divider under the item title

- Rule: The item title block (`.itemTitle`) has a 1px `--border` divider below it, the same as the item bar.
- Why: Inferred: the title and the content below it are separate regions.
- Evidence: Operator addition, no verbatim quote recorded (2026-12-03, PR #110).
- Scope: portal item pages
- Confidence: high
- Status: live

### T-016: Details and History tabs, compact history

- Rule: A details sidebar splits into `Details | History` tabs under the status summary, and History is a compact one-line list (day groups, time at the end). In the Articles and Courses side panel the tabs are the list tabs' quiet row: words with a 2px ink underline on the held one, no box (`src/portal/theme/underline-tabs.module.css`, one module for both rows).
- Why: Inferred: history must not push the details out of view.
- Evidence: Approved proposal (2026-12-03, PR #110).
- Scope: portal details panels
- Confidence: high
- Status: live

### T-017: Preview and Edit as a plain button group

- Rule: Side-by-side actions are an Arc `ButtonGroup` with no menu; never hide a single action behind an arrow menu. Where one action is the main way on (an item panel's Review or Open), it stands before the group as the one primary button, and the group holds the rest.
- Why: Inferred: a menu with one item costs a click and hides the action. Inferred: one primary tells the reader where to go next.
- Evidence: Approved proposal, the operator answered "agree" (2026-12-03, PR #110): `Preview` and `Edit`, replacing a split button. The primary: the Tower phase 2 brief, "with one clear primary" (2026-12-12, PR #144).
- Scope: portal-wide
- Confidence: high (the group), medium (the primary before it)
- Status: live

### T-018: The Details toggle is last in the bar

- Rule: The panel toggle is the last control in the item bar, in logical order so that Arabic mirrors it.
- Why: Inferred: it sits at the side where the panel opens.
- Evidence: Approved proposal, the operator answered "yes" (2026-12-03, PR #110).
- Scope: portal item bars
- Confidence: high
- Status: live

## Building blocks

### T-019: Arc first, then ui-sdk

- Rule: Use the installed Arc component (do not install it again), then the free Arc registry, then an Arc-styled ui-sdk wrapper in `src/components/sdk/`, then a Radix primitive the repo already uses, then your own code.
- Why: One look and one primitive family for each job.
- Evidence: "for any component that is not included in free arc ... build it with vercel ui sdk" (2026-11-21, ADR `docs/adr/0012-ui-sdk-wrappers.md`).
- Scope: site-wide
- Confidence: high
- Status: live

### T-020: Arc ScrollArea for inner scrollers

- Rule: Every inner region that scrolls (sidebar list, sheet, panel) uses the Arc `ScrollArea`; the page itself scrolls natively.
- Why: Inferred: inner scrollbars must look like part of the design.
- Evidence: "start ScrollArea component in any inner screen that will have scroller.. example for this: the space sidebar" (2026-11-21).
- Scope: portal-wide
- Confidence: high
- Status: live

## Arabic

### T-021: Arabic is right to left with Arabic-Indic digits

- Rule: Arabic screens mirror with logical properties and show counts and dates with Arabic-Indic digits.
- Why: Inferred: Arabic readers must get a native screen, not a translated English one.
- Evidence: Approved earlier choice, listed by the operator's brief (2026-12-04, PR #113). No verbatim quote recorded. Code: `src/lib/digits.ts`.
- Scope: site-wide
- Confidence: high
- Status: live

## Process

### T-022: UI first, with real-looking data

- Rule: For a new screen, build the UI first with rich, long, real-looking examples in English and Arabic, and agree on it before the API; demo data follows real courses, articles and publications.
- Why: Short placeholder data does not show the flow or the features.
- Evidence: "we should start with ui first with real examples and don't start api until we agree on ui" (2026-12-03, PR #113). "i want in my mac database a real examples inspired from real courses / articles / publications instead of short ones to show case the flow and all features" (2026-12-03, PR #110).
- Scope: site-wide
- Confidence: high
- Status: live

### T-023: Extract the reference's behaviors before rebuilding

- Rule: When the operator names a reference design, study its look and behavior closely in a browser and record each behavior before you build; never copy Arc Pro source.
- Why: The operator wants all that makes the reference better, not only its look.
- Evidence: "you must use browser-agent to analyze the style and study the ux and ux deeply to captura all aspects that makes it much better than your way of design." (2026-12-04, PR #113). "make sure to extract every behavior from arc as we need to build it again with vercel ui sdk" (2026-12-03, PR #113).
- Scope: site-wide
- Confidence: high
- Status: live

## Arc surfaces and shapes

### T-024: Arc radii through the tokens

- Rule: The radius tokens hold Arc's values (inner 5px, control 8px, surface 12px, panel 14px; board card 10px) in the admin; chips and badges are rounded rectangles, not pills; only avatars, dots and count badges are round.
- Why: The operator wants Arc's roundness, not ours.
- Evidence: "the kanaban roundness variant also we need to copy it [Arc chip] this ours [our chip] extract all roundness tokens from kanaban component" (2026-12-04, PR #113).
- Scope: admin only (`arc-scope.css`). The public site and the portal take the skin's radii (T-048).
- Confidence: high
- Status: live
- Supersedes: T-005

### T-028: One color system per look, contrast kept

- Rule: Every color token keeps its name and is set only in the token files. In the admin it holds Arc's value in light and dark; on the public site and in the portal it holds the skin's warm stone value (`skin.css`), the shell behind the sidebar included. Where a value fails WCAG AA, keep the passing one. One exception: the rest border of a text field (`--field-border`) is the hairline, although it is under 3:1; `prefers-contrast: more` lifts it to `--border-strong`. A focused field, an open combobox or select, and a picker under the pointer keep a strong border (`--border-strong` or darker, 3:1 or more). Under `prefers-contrast: more` every rule and border takes `--border-strong`. Separators, handles and calendar lines keep `--border-strong` as it was.
- Why: The operator wants the same colors as Arc.
- Evidence: "change our dark app background, the one that has the portal sidebar, to match the kanban background color, actually match all colors system" (2026-12-04, PR #113). "also make sure all my form inputs border match arc on both light and dark screen" (2026-12-05, PR #123). Operator decision: match Arc at rest only, focus and open stay strong, radius stays 8px (2026-12-06, PR #123). D3-A, warm stone tokens in the portal with the hairline field border at rest and `--border-strong` on focus, open and more contrast: approved, "agree" (2026-12-07, PR #144).
- Scope: admin (Arc), and the public site and the portal (the skin). The public site's own ink and grounds are T-047.
- Confidence: high (one token set per look, hairline field border at rest, strong focus), medium (the AA exceptions)
- Status: live

### T-029: Quiet borders, one small shadow

- Rule: A surface is parted by a 1px hairline border, and its border darkens under the pointer. In the admin a resting card adds only `--shadow-resting` and a dragged or floating thing takes `--shadow-floating`. On the public site and in the portal nothing casts a shadow at rest (T-048): only a board card while it is dragged takes `--shadow-drag`. The phone bar is flat too (T-064).
- Why: The operator wants Arc's shadows and border color.
- Evidence: "check also how the kanaban header is designed [column header screenshot] and the design colors of arc and shadows and border color. i wanna copy that also" (2026-12-04, PR #113). Values: Arc study. D4-B, the portal takes the public site's shapes and shadows: "i want this to match public feel and look" (2026-12-07, PR #144).
- Scope: hairlines everywhere; Arc's shadows in the admin; the drag shadow only on the public site and in the portal.
- Confidence: high (copy Arc), medium (values)
- Status: live

## Portal pages and boards

### T-025: One header on every Pigeon Tower page

- Rule: Every tower page uses `PortalPageHeader`: a path "Pigeon Tower > Section > Item" whose current crumb is the page's one `h1`, a muted count and at most one primary action (32px, `--radius-control`, weight 400), then the page's toolbar, closed by one `--border-subtle` hairline. A page's filters may sit in row one after the count (the `filters` slot, the Inbox's types, T-058) instead of a toolbar row, and a list's search sits in row one beside the primary action (T-070). No large page title (Home's masthead and a space's cover head are the exceptions, T-054, T-067). No copy or share button in the header: the address bar already does that. On a phone the path is short (T-044).
- Why: The operator prefers Arc's board header on every page, and a copy button there has no real value.
- Evidence: "kanaban header [Arc] still feels better than ours [Applicants], analyse the styling of the toolbar of arc and how it's different and copy it into our integration. also migrate portal pages titles like inbox, applicants, articles, courses to the exact same breadcrump pattern and styling in the kanaban. you must use browser-agent to extract the styling" (2026-12-04, PR #113). "there is a copy button in many portal screen in it's header, it should be removed. it doesn't has a real value." (2026-12-05, mobile shell).
- Scope: portal-wide
- Confidence: high
- Status: live

### T-026: List group headings are body size

- Rule: The heading of a group in a list is 13px, weight 500, with tabular figures.
- Why: Inferred: with no large page title (T-025), an 18px group heading would be louder than the page's own name.
- Evidence: Builder's choice when Addendum 2 removed the page titles; not yet confirmed by the operator (2026-12-04, PR #113).
- Scope: portal lists
- Confidence: low
- Status: live

### T-027: One toolbar style

- Rule: Every portal filter bar looks the same: search with a leading icon and a `/` keycap (`--border` at rest, `--foreground` under the pointer), filter buttons with an icon and a label, no chevron, weight 400, and the segmented control at the end. A segmented control of words (a board's grouping) takes the lists' underline tabs (`underline-tabs.module.css`); one of icons (grid or list) keeps its track, except on the Articles and Courses lists, whose toolbar is the public bar (T-070).
- Why: The operator found Arc's toolbar better than ours.
- Evidence: The toolbar words in T-025 (2026-12-04, PR #113). Values: Arc study.
- Scope: portal-wide
- Confidence: high
- Status: live

### T-030: Board column and card composition

- Rule: A column header is a name (500) and a muted count in the figure face over one hairline, with "+" only where adding makes sense; no status icon (T-060). A card is: a muted kind icon, a short muted number and time, an avatar at the end; the name as title; its facts as quiet tags and plain figures, no tinted chips (T-060). Real data only. Columns never get narrower than 264px; only a phone window (613px or less) shows one column with snap. A status or action in a card footer wraps to a second line and is never cut.
- Why: The operator wants Arc's header and card composition.
- Evidence: The column header words in T-029 and the chip words in T-024 (2026-12-04, PR #113). Composition: Arc study. Icons and chips quieted by the Tower phase 6 brief (2026-12-12, PR #144).
- Scope: portal boards
- Confidence: high (copy Arc), medium (composition details)
- Status: live

### T-031: Multi-select filters with a count

- Rule: A filter holds several values (checkbox rows, menu stays open; any of them within one filter, all filters together). With one value the button names it; with more it shows their number in place of its icon. One "Clear" drops the filters and the search. Every value is in the address. An empty result keeps the columns and says so once with "Clear filters". A field that can hold one value only (a board's cycle) stays a single choice.
- Why: The operator wants Arc's filter behavior.
- Evidence: "check how the kanban items animate on activating filters and how filters show a number instead of selected text, and how filters can select multiple. also check how it uses icons" (2026-12-04, PR #113).
- Scope: portal-wide
- Confidence: high (multi-select, count), medium (details)
- Status: live

### T-032: Cards glide on a filter pick

- Rule: A filter pick or Clear moves the cards that stay to their new places in about 0.6s, with no overshoot and no stagger; typing in the search does not animate; reduced motion turns it off.
- Why: The operator wants Arc's motion on filtering.
- Evidence: The words in T-031 (2026-12-04, PR #113). Timing: Arc study.
- Scope: portal boards
- Confidence: high (animate), medium (values)
- Status: live

### T-033: Icons mark fields and facts

- Rule: Icons are Lucide with a 1.75 stroke: 16px in toolbars and menus, 12 to 14px on cards, each beside a word that says the same.
- Why: The operator wants Arc's use of icons.
- Evidence: "also check how it uses icons" (2026-12-04, PR #113). Sizes: Arc study.
- Scope: portal-wide
- Confidence: high (use icons), medium (sizes)
- Status: live

### T-036: One comment look across the portal

- Rule: Every discussion (space threads, the applicant panel) uses the same comment thread: one level of replies, buttons inside the field, the six reactions with their icons, names and @mentions that open the person's card. A thread adds only what its place needs, such as who can read it. Its placeholder shows in full on a 360px phone. Here that was done with shorter words ("Write a comment") at the 16px touch size, and a hint like "@mention" goes elsewhere.
- Why: The operator wants the applicant discussion to look and work like space comments, reactions included.
- Evidence: "check comments in space and make discussion in applicant sidebar follow the same comments ui in spaces" and, on the proposal, "agree but add reactions too" (2026-12-05, PR #115). "Placeholder in comment composer need to be shorter or with smaller font size to render in full in mobile screen" (2026-12-05, PR #115): the operator allowed either way.
- Scope: portal-wide
- Confidence: high (one comment look, reactions, placeholder in full at 360px), low (shorter words over smaller type)
- Status: live

### T-037: Panel stepping is arrows in the header

- Rule: An item panel that steps through a list shows previous and next arrow buttons in its header, beside Copy link, with no visible "n of m". Screen readers still hear the position. The title truncates before the controls wrap, and the row mirrors in Arabic.
- Why: The operator wants a cleaner panel.
- Evidence: "i think we need to remove 1 of 1 and just keep the arrow buttons, and keep link should be an icon only and move them to the application header instead for more clean ui" (2026-12-05, PR #115).
- Scope: portal panels
- Confidence: high
- Status: live

### T-038: Emails fit a phone without the stylesheet

- Rule: An email's inline styles are the phone layout: small side padding (8px frame, 20px panel) and a 24px title, so a long course name does not wrap a word or two per line. Wider screens get the desktop spacing and title size from a min-width rule. A mail app that drops the stylesheet still shows a comfortable phone layout, and a desktop client without it shows the same layout at 640px.
- Why: The operator saw a course acceptance email on an iPhone (Gmail app) with wide side padding and a heading that wrapped one or two words per line.
- Evidence: "Emails need better padding to render better on mobile screen" (2026-12-05, PR #115).
- Scope: every email (transactional, newsletter, space)
- Confidence: high (better phone padding), low (24px title, exact values)
- Status: live

## Sidebar

### T-034: The folded rail is filled and centred

- Rule: The page card starts at the sidebar's edge, so the sidebar's own padding is the only gap and each folded item sits in the middle of the room beside the card. The nav list runs down to the account row; a part hidden by the fold holds no room.
- Why: The operator wants the folded icons to use the whole sidebar, centred.
- Evidence: "When portal sidebar is closed the spaces icons doesn't reach the end of the sidebar, this should be fixed" and "The sidebar itself when opened has a small space after the scroll bar and before the portal card, this small space need to be removed so the sidebar items when it's closed is centered right in the available space" (2026-12-05, sidebar rail fixes). "i wanna keep the current space icons reach the end but without the flickers when the sidebar closes." (2026-12-05, PR #118).
- Scope: portal sidebar, and any rail beside a content card
- Confidence: high
- Status: live

### T-035: The sidebar account trigger is Arc's

- Rule: The account trigger is a row as wide as the nav rows, 44px high: the area menu's corners (`--radius-control`), a 28px avatar, the name over the email, an up-down chevron at the end. Folded, it is a 40 by 44 button with the avatar alone, in the icon column.
- Why: The operator wants it the same as the account trigger on Arc's product listing screen.
- Evidence: "the user menu trigger is not right, check how it's rendered in product arc page and fix it to be the same, icon and filling the sidebar should be fixed" (2026-12-05, sidebar rail fixes). Sizes: measured on https://uiarc.dev/components/screens/product-listing.
- Scope: portal sidebar
- Confidence: high (same as Arc, full width, icon), medium (sizes)
- Status: live

### T-039: Nothing jumps when a motion ends

- Rule: While a panel folds or opens, everything that changes place or size moves with it, from the same progress. When it comes to rest, no row, card or heading steps to a new place.
- Why: A step after the motion reads as a flicker.
- Evidence: "i want it smooth as possible including the current next session sidebar tile animation to bottom" (2026-12-05, PR #118).
- Scope: site-wide
- Confidence: high (sidebar), medium (other motion)
- Status: live

### T-040: Marks fit inside their calendar item

- Rule: A mark on a calendar item (icon, word) stays inside the item in every view, size and direction. When room runs out, the mark shrinks or loses its word; it never spills over the edge or crushes the title.
- Why: Inferred: a spilling icon reads as broken.
- Evidence: "Calendar images shows icons that doesn't fit the calendar item and the notes doesn't need a box" (2026-12-06, PR #121).
- Scope: every calendar, and any mark on a small tile
- Confidence: high (icons fit), low (what gives way first)
- Status: live

### T-041: A note has no box

- Rule: An info or warning note inside a page is plain text with a leading icon: no border, no fill. Its action sits beside it.
- Why: Inferred: the box adds weight the sentence does not need.
- Evidence: "Calendar images shows icons that doesn't fit the calendar item and the notes doesn't need a box" (2026-12-06, PR #121).
- Scope: notes and banners inside a page; not toasts, dialogs or cards
- Confidence: high (no box), low (which notes it covers)
- Status: live

### T-042: Undo-like item actions are holds at the bottom, under delete

- Rule: An action that takes something back on an open item (withdraw a change) sits with the panel's bottom actions, under "Hold to delete", as a hold button with the same confirmation dialog, not at the top.
- Why: Inferred: it belongs with the item's other actions and needs the same guard.
- Evidence: "Fellow opens a waiting session drawer, I think we should move with draw this change to the action buttons at the bottom maybe under hold to delete, another hold to withdraw with same confirmation dialog" (2026-12-06, PR #121).
- Scope: item drawers and panels, and other places that withdraw one item's change
- Confidence: high (a hold button with the same dialog, at the bottom), medium (under delete: "maybe"), low (other undo-like actions and places)
- Status: live

## Phone shell

### T-043: The current bottom bar item shows by colour, not a background

- Rule: In the phone bottom bar the current item takes the foreground colour (white in dark mode) and medium weight. It has no background, pill or other shape behind it.
- Why: Inferred: a filled shape is louder than the place it marks.
- Evidence: "for the portal navbar in moibile. selected item should be in a different color white if dark mode activated for example.. not a background color." (2026-12-05, mobile shell). Medium weight: operator decision (2026-12-05).
- Scope: the portal's phone bottom bar
- Confidence: high
- Status: superseded
- Superseded by: T-046

### T-044: No logo header on phones, a short path instead

- Rule: A phone shows no logo header in the portal. The page header carries a short path: "Section › Title" below a section, with the section as the way back, and the title alone elsewhere. A long title is cut at its end. The portal's root name does not show in the path. The header is one 36px row with no count, and its actions are 32px icon buttons with a 44px hit area under a finger. The toolbar row stays.
- Why: The logo header takes space that it should not take.
- Evidence: "also on mobile screen, the whole header that has the logo should be removed it take space that shouldn't take. i think we should use breadcrumb like desktop instead." (2026-12-05, mobile shell). "Section › Title" with the title cut at the end: operator decision (2026-12-05). "remove the header completely from mobile screen as it take a lot of space -> i mean inbox title and header like it.. or convert it to a very narrow height breadcrumb" (2026-12-06, PR #128). The 36px height, the 32px actions and the hit area: master decision on the narrow breadcrumb (2026-12-06).
- Scope: portal-wide, phones
- Confidence: high (a narrow breadcrumb, no count), medium (36px, 32px actions)
- Status: live

### T-045: Our own bottom bar that gets out of the way

- Rule: The phone bottom bar is our own build. It shrinks and hides its labels on scroll down and grows on scroll up, with a spring that does not overshoot (instant under reduced motion), mirrors in Arabic, and is made of links with `aria-current`. Its surface, place and current item are T-064: flat and docked. It hides while an Inbox item is open. A search slot comes only with the command bar. Never copy Arc Pro source (T-023).
- Why: Inferred: the operator likes Arc's glass tab bar, which gives the page more room while reading.
- Evidence: "after analysing the arc glass tab bar rebuild it yourself. you may use ui sdk if it will help" (2026-12-05, mobile shell). Behavior: operator decisions (2026-12-05).
- Scope: the portal's phone bottom bar
- Confidence: high
- Status: live

### T-046: The phone bar floats like Arc's glass bar, and the selected item has Arc's moving pill

- Rule: The phone bottom bar floats on the content as a glass pill, 22px above the bottom edge (8px above the home indicator when that is higher) and centred, and matches Arc's glass tab bar 100% in the numbers measured on its rendered demo: size, radius, glass, edge shadows, icon, label, spring and timing. It stays our own code, never copied from Arc Pro (T-023, T-045). The selected item has Arc's moving pill behind it, a slot wide, that springs to the next item, mirrors in Arabic, and jumps under reduced motion. The pill and the bar are not fully round: 16px and 20px, so a label stays inside the pill. A glass value that breaks 4.5:1 for text keeps the closest passing value. The pill has a 1px edge with 3:1 against the glass, and the current label is weight 500 while the others are 400. Inferred: Arc's pill has neither, and its contrast against the glass is 1.2:1 in light and 1.5:1 in dark (WCAG 1.4.1, 1.4.11). The glass is tinted the skin's warm stone and edged by a crisp 1px hairline; its floating shadow (`--portal-bar-edge`) is the one exception to zero resting shadows (T-048).
- Why: The operator reviewed the docked bar and found it unlike Arc's.
- Evidence: "your work doesn't match arc glass bottom bar, it should float on the content like it and it should match arc glass bottom bar 100% you may need to study it more" (2026-12-06, PR #128). Selected item as Arc's moving background shape: operator decision (2026-12-06). "when calendar selected, it's text seems a bit out of the rounded background, we may reduce the whole rounding of the bar so when we choose any element the roundness of the background feel render right with the icon and it's text inside" (2026-12-06). D1-A, warm stone glass with a hairline edge, the shadow kept as the one exception: approved, "agree" (2026-12-07, PR #144).
- Scope: the portal's phone bottom bar
- Confidence: high (floats like Arc, moving pill, reduced rounding), medium (the measured numbers: the operator never stated them, they come from the Arc study)
- Status: superseded
- Supersedes: T-043
- Superseded by: T-064 (the whole entry: the float, the glass, its shadow, the moving pill and Arc's measured numbers; the tower redesign takes the bar into the hairline language)

### T-064: The phone bar is a flat row docked on the bottom edge

- Rule: The phone bottom bar is full width and fixed to the bottom edge, on the page ground (`--background`) with one 1px hairline on top. It has no glass, no blur, no shadow, no corner and no float, and it pads itself by the home indicator's room. Its items share the row evenly, each at least 44px. The current item takes the ink, weight 500 and a short 2px ink mark on the bar's top edge, with nothing behind it; the others are `--text-secondary` at weight 400. Count badges stay. The room the page keeps for it is one variable, `--portal-bar-height` (the bar's full height and the home indicator's room), which every bottom reservation reads through `--portal-bottom-inset` and `--portal-clearance`. Under a finger it steps aside while a text field has focus, so the keyboard never lifts it over the field.
- Why: Inferred: the tower is one hairline language with the public site (T-048, T-054 to T-062), and a floating glass pill reads as an app card, not a drawn page. It brings back T-043's quiet current item.
- Evidence: Tower phase 11 brief: "the phone bottom navigation bar ... becomes a flat, docked bar in the hairline language: full width, fixed to the bottom edge, a 1px hairline top edge, the page background (no glass blur, no floating pill, no shadow, no rounded corners), safe-area inset respected", current page "quiet: ink colour + a short top hairline or underline mark, not a tinted pill" (2026-12-12, PR #144). The 56px row, the 24px by 2px mark and stepping aside for the keyboard: chosen in that phase, not stated in the brief.
- Scope: the portal's phone bottom bar
- Confidence: high (flat, docked, hairline top, quiet current item), medium (56px row, the mark's size, stepping aside for the keyboard)
- Status: live
- Supersedes: T-046

## Public site

### T-047: Frontend pages are a quiet monochrome ground

- Rule: The ground is `#fdfdfc` (light) and `#0a0a09` (dark), raised surfaces are `#ffffff` and `#111110`, and the chrome (text, rules, controls, primary actions, the current nav row, the focus ring) is monochrome ink `#21201c` / `#eeeeec`. Vermilion (`--brand`, `--danger`) is only for errors and danger, unread dots and the calendar's "now". Other color comes only from content: covers, the risograph inks of the offerings and the calendar's kinds. Set it once in `skin.css`; the public site's `--pub-*` tokens alias it.
- Why: Inferred: a quiet, warm-neutral frame lets the covers and the illustrations carry the color, as in the Laravel reference.
- Evidence: Public redesign brief; no verbatim quote recorded. D2-A, the same monochrome ink chrome in the portal with vermilion kept for danger, unread dots and the calendar's "now": approved, "agree" (2026-12-07, PR #144).
- Scope: every frontend page: the public site and the portal (`/tower`). The admin keeps Arc (T-028).
- Confidence: high (monochrome chrome, vermilion only for danger, unread and "now"), medium (the exact values)
- Status: live

### T-048: Frontend shapes are architectural, with no resting shadows

- Rule: Structural surfaces, sections, cards and covers have 0px corners (`--radius-surface`); controls, inputs, popovers, menus, chips and toasts have 2px (`--radius-control`, `--radius-inner`, `--radius-panel`); only avatars, dots and counts are round (`--radius-pill`, 9999px). The exception is a space page (`data-space-page`): there `--radius-control`, `--radius-inner` and `--radius-panel` are 0px on `:root` (skin.css), so every control, chip, menu and popover on it and opened from it is square (T-067). Nothing casts a shadow at rest: hairline rules and the raised surface color do the parting. Covers stay rimless (PR #139). The one exception is a board card while it is dragged (`--shadow-drag`, T-029). The phone bar has no shadow either (T-064); its floating glass exception (T-046) is superseded.
- Why: Inferred: square edges and rules read as drawn architecture, not floating app cards. For the portal: the operator wants it to match the public site.
- Evidence: Public redesign brief; no verbatim quote recorded. D4-B: "i want this to match public feel and look" (2026-12-07, PR #144). The space page: "you restored the rounded edges. i want the hard edges.." (2026-12-13, PR #144).
- Scope: every frontend page: the public site and the portal (`/tower`). The admin keeps Arc's radii and shadows (T-024, T-029).
- Confidence: high (match the public site in the portal, no resting shadows), medium (the exact values)
- Status: live

### T-049: The serif is for reading titles and the brand

- Rule: The serif (Playfair Display, Amiri in Arabic) is only for a detail page's title, literary accents in running text, the navbar wordmark and the home hero. Directory, utility, sign-in and Apply headers are sans at weight 500. An application form's title (`.pub-apply-title`) is sans even though the page follows the course page's layout (T-050). A public form's messages (`.payload-form-note`, `.payload-form-sent`) are sans too: headings at weight 500 in the ink color, and the body, `strong`, links, lists and quotes share the home hero's rich text tag scale (regular body copy, medium `strong` and links, no bold first paragraph, no box).
- Why: Inferred: the serif marks a work to read; a list, a form or a tool page is navigation.
- Evidence: Public redesign brief; directory titles moved to sans in commit `ce90e542`. Operator decision in the design review of 2026-12-07: Apply form headings are sans, not serif. Operator, on the form messages: "the form heading shouldn't be serif" and "render my text with same styling for any h1 or paragraphs" (as the home hero).
- Scope: public site
- Confidence: high
- Status: live

### T-050: Public detail pages use a dashed-rail split

- Rule: A detail page (course, article, event, person, Bridge year, an application) puts its content in two thirds beside a sticky rail parted by a dashed rule; on a phone the rail's key facts come before the content.
- Why: Inferred: the facts stay in view while the reader reads, as in the Laravel reference.
- Evidence: Public redesign brief, milestones for course, article, profile, Bridge and Apply pages. No verbatim quote recorded.
- Scope: public detail pages
- Confidence: medium
- Status: live

### T-068: Article and course headers take laravel.com's blog post spacing

- Rule: The public article and course pages (`data-header="post"`) space their header as laravel.com's blog post. The title sits 166px under the site header (174px from 640px, 200px from 768px), the breadcrumb 29px above it (37px from 640px). The lead is 24px under the title. With a lead, the title, lead and facts make a block at least 240px tall from 640px, the facts at its foot and at least 40px under the lead; without one the facts come a fixed 40px under the title (32px on a phone). A fact's label is 4px above its value; the facts are 48px apart from 1024px (a two-column grid of 24px below). The band closes 48 / 64 / 80px under the facts (phone / 640px / 1024px), and the text starts 64 / 80px under the rule (below / from 1024px); a cover leads the text and sits 48 / 64px above it. The rail is padded 80px 32px 120px with 32px between its sections, and On this page rows are 36px apart. A course's facts come first, with "Taught by" among them, and the Apply group at the row's inline end. Fonts and title sizes stay (T-049). Event, person, Bridge year and Apply pages keep the shared band until the operator widens this.
- Why: "so our headers has a better layout"; the operator wants laravel's measured rhythm, not our own guesses.
- Evidence: "for public articles and courses in cilas i want you to extract the spaces from original laravel to copy the same spaces in cilas so our headers has a better layout." (2026-12-13, PR #144). Values from the laravel.com study (`~/Backups/cilas/laravel-study-2026-12-13/blog-header/spec.md`).
- Scope: the public article and course pages
- Confidence: high (copy laravel's spacing), medium (the values: the 240px block only with a lead, the facts and Apply order, the "Taught by" fact)
- Status: live

### T-051: Public system screens and notices stay quiet

- Rule: Sign-in, sign-up and the 404 and error pages are a 1:1 split by a hairline. Every one of them (sign in, forgot, reset, welcome, 404, error) centers its content column in the start half beside `pigeons-tower.jpg` as a full-bleed cover anchored to the painting's right edge (where the tower stands, in both directions), in full color with no blend and no shade or inset shadow on it, and no text on the picture. The 404's band of four links puts its middle divider on the split's hairline. The announcement bar is a quiet dark band (`#111110`) with no color fill. Toasts and empty notices may carry a small home-illustration or risograph accent, never a colored box.
- Why: Inferred: the site's own drawings carry the brand on the screens that have little content of their own.
- Evidence: Public redesign brief (auth and system states, notification panel and announcement bar milestones). Operator decisions in the design review of 2026-12-07: centered sign-in form and the pigeon tower cover, then the same cover on the 404 and error pages. No verbatim quote recorded.
- Scope: public site
- Confidence: medium
- Status: live

## Portal shell and Home

### T-052: The tower's main sheet sits flush against the rail

- Rule: On a desktop (700px and wider) the shell's `.main` has no margin, no corners and no shadow. One `1px var(--border)` hairline on its inline start parts it from the rail, on every Pigeon Tower page. Inner pages keep the `--surface` sheet. A page marked `data-portal-ground` (`.main:has([data-portal-ground])`: Home, and the Articles and Courses lists) has no gutter and no padding and takes the `--background` ground (T-047); it sets its own side inset. A space page and its post pages (`data-space-page`) keep the gutter and the `--surface` sheet, and its panels sit on it (T-067). On a phone `.main` has no hairline.
- Why: The public site's drawn frame, not a floating app card.
- Evidence: Operator shell decision 1A (2026-12-08, branch `feat/tower-redesign-laravel-theme`). The lists on the ground: "Courses and articles lists and grids need to be more aligned with the public grids and lists" (2026-12-12, PR #144).
- Scope: portal shell
- Confidence: high, medium (the lists on the ground)
- Status: live

### T-053: Home shows no sidebar Next card, and Dashboard lives in the workspace switcher

- Rule: `NextSlot` renders nothing when the locale-free path is `PORTAL_PATH`, because Home shows the Next session band itself. It stays on every inner tower page. Dashboard (`ADMIN_PATH`) is not a nav row. It is the third row of `WorkspaceSwitcher` and a row below Public website in the phone `MoreSheet`, both only for an account with an admin view. Each switcher row has a short description for the role: the admin manages the site, courses and people; a fellow proposes courses and articles; a student proposes articles; Pigeon Tower is spaces for everyone, plus proposals to review for the admin.
- Why: No duplicate chrome on Home, and one place to change areas for every role.
- Evidence: Operator decisions 2A and the role-based switcher (2026-12-08, branch `feat/tower-redesign-laravel-theme`).
- Scope: portal shell
- Confidence: high
- Status: live

### T-054: Portal Home is hairline bands on the public ground

- Rule: Home's `.canvas` is the `--background` ground from edge to edge. `.frame` stops at 80rem and gets side hairlines when the container is wider than 1280px. Band 0 is the masthead (`.homeBar`): a mono Cairo date line (`mastheadDate`) over a 24px weight-500 greeting (25px in Arabic), closed by a hairline. Below 600px it is T-044's 36px row with no date. This is Home's one exception to T-001's 18px title and T-025's header. Bands are parted by solid 1px hairlines. Above 860px, Next and Needs you, then Latest and This week, share one `7fr / 5fr` spine parted by a 1px dashed rule, and both columns stretch to the same height. Band headings have whole-pixel line heights (20px, 22px in Arabic) so the hairlines and covers stay on the pixel grid. Covers are rimless, with no scrim, no fallback wall and no hover lift (T-048). One Next session puts its words beside a whole 4:3 cover that starts at the band's top edge (a poster's lettering is never cropped); the band is as tall as the taller of the two. Concurrent sessions use the same 4:3 cover. Two or three at the same time are columns, with a `+N more` link. A Your spaces tile is its cover over a hairline and then the info. A tile with no cover prints the public `RisoTile` in the `paper` ink: no fill, a hairline frame and one muted figure for each kind (community, cohort, course). Needs you and Latest rows use bare 16px icons with no box, and quiet `PubChevron` links. The This week day strip is a grid of seven cells parted by hairlines, each 52px high with the weekday over the date. The pressed day is solid ink. It is a day grid, not a segmented control, so T-003's 40px track does not apply.
- Why: Home takes the public home's quiet craft. A coverless tile in full riso ink turns a list of communities into a row of vermilion blocks beside the red unread counts. The paper ink keeps the shape and drops the color.
- Evidence: Operator Home redesign plan 1A 2A 3A (2026-12-08). The paper plate was chosen over the riso ink and a separate blueprint plate from compared screenshots (2026-12-12, branch `feat/tower-redesign-laravel-theme`).
- Scope: portal Home
- Confidence: medium (the paper plate and the 52px strip wait for the operator's screenshot review)
- Status: live

## Articles and Courses lists

### T-055: The Articles and Courses lists are the public grids and rows, with one quiet line

- Rule: The grid view is the public card grid (`.pub-study-grid` with `data-fit`: columns of at least 15rem that follow the list's own width, so the side panel never crushes them; cards as tall as their words). A card is the rimless 4:3 cover, or for an item with none the `paper` `RisoTile` with its collection's figure (an open book for a course, folios for an article; full inks outshout the status); then one quiet line in the figure face (a course's type and cycle; an article's tier, or its authors for an admin, and when it last changed) with one status tag, the one that says what changed last (`leadBadge`); then the title. The list view is the public rows (`.pub-reveal-rows`) with their hover: under a fine pointer from 768px a row grows, opens to its cover (light ink on the shade, its tag and words too) and an Open line, and its neighbours dim, as on the public article index; reduced motion drops the transitions. Keyboard focus opens a row too, a click's focus does not, so the clicked row closes when the pointer leaves while the side panel shows it. At rest: the figure on its rail, the title over its words, the one tag, the chevron. No buttons, no badge stacks on a photo, no other icons, no next-step sentence on a card or row. There is no sortable table: the toolbar's Sort orders the list. A status tag is a hairline tag in ink with its tone only on the icon.
- Why: "Make the noise in the grid and lists less."
- Evidence: "Courses and articles lists and grids need to be more aligned with the public grids and lists of the public courses and articles. Make the noise in the grid and lists less." (2026-12-12, PR #144). The hover: "i'm not yet satisfied with courses and articles pages in the tower, public one has a better animation on hover for list, the sections, all, need you, etc.. need to be in the same row as suggested and layout toggles. and all the buttons should fit like here. for search we might move it next to new article button and keep the visibility at right with the layout toggles and also make sure the header is same width as the rest of the content" (2026-12-13, PR #144; `data-plain` dropped).
- Scope: the Articles and Courses lists (`/tower/articles`, `/tower/courses`)
- Confidence: high (the direction), medium (the details)
- Status: live

### T-056: An item's actions live in its side panel

- Rule: A card or row of the Articles and Courses lists is one target, its title link, whose overlay covers it. A plain click or Enter opens the item in the side panel (beside the list from 1080px, the drawer or sheet below), an item under review too; a click with a modifier opens the page (the Inbox thread for an item under review). The panel holds every status tag, the next-step line, the actions (Review for an item under review, else Open, as the one primary; Preview and Edit beside it, T-017), the applicants that wait and the owner's moves, then Details and History (T-016).
- Why: Inferred: buttons on every card are noise, and one place for the actions is easier to learn.
- Evidence: "Move action buttons to the sidebar if that is the better layout and UX decision" (2026-12-12, PR #144). The orchestrator judged it the better layout.
- Scope: the Articles and Courses lists
- Confidence: medium
- Status: live

### T-070: The lists' toolbar is one row, as the public article index's bar; the search sits by New

- Rule: On `/tower/articles` and `/tower/courses` the header's second row is the public article index's bar: the status tabs (All, Needs you, ...) at the start as laravel's underline tabs, 48px tall with the held tab's 2px ink bar on the header's hairline (`--toolbar-foot: 0px`), and at the end (`.pub-study-bar-end`) the filters (Visibility on Articles; Type and Cycle on Courses) and Sort joined in one 40px hairline strip, then the grid and list switch as the public 40px hairline box with the chosen view filled in ink. No count in the row: the header's count and the All tab already show it. When the row is short the tabs scroll sideways under their edge fade and the end stays whole; below 600px the filters and Sort show their icons only (their words stay their names). The search moves to row one, beside New, a 32px field in the toolbar's look; below 600px it rests as the 32px glass and opens over the path while it has focus or words (`/` and Tab open it). The path's words start on the same inset as the tabs and the rows (the crumbs' padding hangs into it), and the header ends where the content ends.
- Why: The operator wants the public toolbar's fit: everything on one row, the controls joined and square.
- Evidence: "i'm not yet satisfied with courses and articles pages in the tower, public one has a better animation on hover for list, the sections, all, need you, etc.. need to be in the same row as suggested and layout toggles. and all the buttons should fit like here. for search we might move it next to new article button and keep the visibility at right with the layout toggles and also make sure the header is same width as the rest of the content" (2026-12-13, PR #144, with a screenshot of the public Arabic articles bar: tabs at the start, "١٧ مقالًا" and the joined grid and list pair at the end on one hairline).
- Scope: the Articles and Courses lists and their loading state; the header inset rule reaches every tower page header
- Confidence: high (one row, search by New, visibility with the layout toggle, the public hover), medium (the values: the 40px strip, Sort in the strip, no count in the row, the phone search)
- Status: live

### T-057: The document page reads like the public course page

- Rule: `/tower/courses/[id]` and `/tower/articles/[id]` set the body as the public pages do: the course body is the public `.pub-course-*` body (fellows under hairlines with a 72px portrait, the note under a dashed rule, the syllabus across the body's width) and an article is `.pub-article-prose`, both at the 724px text measure, with no Apply bar and no page frame. Above the body: one flat status band (status tags, the next-step line, the latest note; the owner's moves as small secondary buttons at their own width at its end), then History as a quiet disclosure, each closed by one hairline. No alert box, no tint, no fixed-width buttons, no poster cards. A drawer or sheet whose body shows the item's title shows it once: the header keeps it for screen readers only.
- Why: Inferred: the tower and the public site are one language (T-055), and a box around the status and a poster card around a fellow are noise.
- Evidence: Tower phase 3 brief: "a course reads like the public course page", "the banner a flat section (hairline, no tinted Alert box), owner actions quiet and not fixed-width, history a quiet hairline disclosure", "the phone drawer shows the item title twice" (2026-12-12, PR #144).
- Scope: the portal document page and the list side panel
- Confidence: medium
- Status: live

## Inbox

### T-058: The Inbox is one header row and flat hairline columns

- Rule: The Inbox header is one row from the split room up: path, count, the Type chips, then Keys; no toolbar row. The chips scroll sideways in their slot with a fade at the edge that has more (a plain edge where scroll timelines are missing), are 44px targets under a finger, and below the docked room (1000px of Inbox) the Sort menu lists the types too. On one pane the chips and Keys are hidden by the Inbox's container query, never by the window's width. Type chips are quiet: no fill, a hairline at rest, an ink edge and the check when on. All, Unread and Needs you are the lists' underline tabs in the list column, and Details and History in the details column are the same tabs. List, thread and details are parted by 1px dashed `--border-hairline` rails. The changes in a version, a session request's changes, the composer and internal notes are flat sections under hairlines: no box, no fill (a session request's Before and After panes stay filled tiles); an internal note and the note mode of the composer keep an amber start-edge rule and the lock tag. Status, request, reviewer and session tags are the lists' quiet tags (tone on the icon only). Covers are rimless. Avatars, dots and the countdown ring stay round.
- Why: The header's second row took 48px from the list and the thread, and the Inbox should speak the hairline language of Home and the lists (T-054, T-055).
- Evidence: Tower phase 4 brief: "the Type filter chips moved up into the header row next to the breadcrumb on desktop to give the list and thread more height", "dashed column rails", "flat sections divided by hairlines (no bordered, filled, rounded boxes)", "Type chips quiet (no tinted fill when selected: ink underline or ink border)" (2026-12-12, PR #144). The fade and the Sort menu fallback in the split room: measured, the four English chips overflow at 775px and 743px of Inbox.
- Scope: the Inbox (`/tower/inbox`)
- Confidence: high (one header row, flat hairlines, quiet chips), medium (the details: the fade, the amber rule, the docked threshold for the Sort menu)
- Status: live

## Calendar

### T-059: One calendar for the site and the tower, in the riso inks

- Rule: The tower's calendar is the public calendar under `PortalPageHeader`, flush on the ground (`data-portal-ground`) at the lists' side room: the month and year jump in its 48px toolbar, underline view tabs, the colour key as one quiet strip of toggles under the toolbar, hairlines edge to edge (`data-calendar-frame`). Every calendar colours a course type and a family of events with the same risograph ink (`siteLook`), and a type's ink never changes between the site, the tower and Home's This week. The bar on an item's start edge tells the tower's kinds apart: solid for the reader's own course, none for another course, double for an event. A legend kind whose items have more than one ink shows a neutral swatch.
- Why: "unify the Tower calendar with the public calendar, so a course or event looks the same in both". Inferred: a quieter Other course (no bar) keeps the ink legible at the same contrast as the site, where opacity would read as off or cancelled.
- Evidence: Tower phase 5 brief: "the Tower uses the public riso palette for courses and events, so a type has one colour everywhere. Your courses vs Other courses stays distinguishable by the edge" (2026-12-12, PR #144).
- Scope: the public calendar, the tower's calendar, and Home's This week marks
- Confidence: high (one palette, one tree), medium (no bar for another's course)
- Status: live

## Applicants

### T-060: The Applicants board is flat hairline columns, and the answers are the public form

- Rule: Board columns have no well: a heading row (name and figure-face count, no icon) over one hairline, then square hairline cards on the sheet with no fill behind them and no shadow; swimlanes are parted by hairlines. A card's facts are quiet: the status, programme and email state are the lists' quiet tags (tone on the icon only), the contribution is plain figure-face text (a fee reduction says so in words), and the other courses are a quiet text link; no tinted pill, no coloured kind icon. The side panel shows the applicant's answers inside `.pub-form`, as the public Apply page drew them; its decision area is flat under one hairline with the one primary (Accept) first, and its other choices are rows parted by hairlines with a quiet tag each.
- Why: The board should speak the hairline language of Home, the lists and the Inbox (T-054, T-055, T-058), and an admin reads an application as the applicant saw it.
- Evidence: Tower phase 6 brief: "the applicant's answers shown in the public form style", "flat cards with hairlines, no shadows, quiet status via status-tags, no tinted pills, mono figures, quiet lane headings, no coloured icons; keep meaning in words", "siblings section flat; panel decision area flat with one clear primary" (2026-12-12, PR #144).
- Scope: the Applicants board (`/tower/applicants`) and its side panel
- Confidence: high (flat, quiet, public form), medium (the details: hairline under the headings, Accept first)
- Status: live

## Spaces

### T-061: A space's head is the cover beside its title, and its feed is flat hairline rows

- Rule: A space page has no `PortalPageHeader`. Its head is the public course page's: the cover beside the words (a 288px 4:3 box from 720px; 16:9 above the words on a phone), never under them, so there is no scrim, no blur, no rounded corner and no fill; a space with no cover prints the `paper` `RisoTile` with its kind's figure (T-054). The title is the public serif at 36px (28px on a phone), weight 400, shown whole. Under it: open or archived in words beside a small dot, the members' faces with a figure-face `+N`, and the menu as a plain 32px tower control at the head's top end (44px under a finger). One hairline closes the head. The feed's posts, the composer and the pinned row's cards are contained cards on the page's ground (T-066), with no tinted announcement; a post's, a pinned card's and a session's labels are the lists' quiet tags with their words always shown; "New" is a word beside the unread dot. The view switch is the underline tabs. From 1024px the rail sits past a dashed rule that runs the row's height, its parts parted by dashed rules, its Next session and About as underline tabs. A read-only space says so with its icon (T-041), in its own panel (T-067).
- Why: Inferred: the tower and the public site are one language (T-054, T-055, T-057), and words on a picture need a shade that the public covers never use.
- Evidence: Tower phase 7 brief: "Cover: no scrim, no blur, no rounded corners (like the public course/event covers). Put the title and status below or beside the image, not on it", "posts as hairline rows/sections, not boxed cards; pinned items flat with hairlines, no tinted fills", "Labels and chips: quiet tags via status-tags or plain text, meaning in words, not tint", "Rail: dashed split rail as on the public course page" (2026-12-12, PR #144).
- Scope: the space pages (`/tower/community/[id]`, `/tower/course/[slug]`, `/tower/cohort/[slug]`) and their post pages
- Confidence: high (no scrim, quiet tags, dashed rail), medium (the details: 288px 4:3 beside the words, 16:9 on a phone, the serif title)
- Status: live (its flat hairline posts and pinned columns are superseded by T-066, then T-067; its cover beside the title with no scrim, and the plain menu control, by T-067)

### T-066: A space's feed is contained cards on a tinted ground

- Rule: A space page and its post pages (`data-portal-cards`) take the `--surface-ground` ground (light `#f4f3f1`, dark `#000000`). On it, each post (its comments inside it), the pinned post, the composer, each pinned card, the intro lock's post shapes, First steps and the rail's Next session are cards: a `--surface` fill, a 1px `--border` edge, `--radius-panel`, their own padding, and a gap between cards. Inside First steps the step to do now is a filled inner block (`--surface-muted`, `--radius-inner`), and a hovered step takes a lighter tint of it. A block inside a card keeps `--surface-muted`. No shadow; the quiet tags stay.
- Why: "right now all data seems flat and is it hard ux experience"; the original space page read better because each part was contained.
- Evidence: "spaces posts, each need to have a background different than the page background, same for first steps here. right now all data seems flat and is it hard ux experience" and, with a screenshot of the space page before the redesign, "check the original and you can tell that you made it worse not better" (2026-12-13, PR #144).
- Scope: the space pages (`/tower/community/[id]`, `/tower/course/[slug]`, `/tower/cohort/[slug]`), their post pages and their loading state
- Confidence: high (cards with a fill unlike the page, the open step as a filled block), medium (the values: the ground pair, `--radius-panel`)
- Status: superseded
- Supersedes: T-061 (flat hairline posts and pinned columns), T-062 (flat First steps)
- Superseded by: T-067 (the tinted ground with white cards, `--radius-panel` on the cards, the open step on `--surface-muted`); its point, that each part is contained, lives on in T-067.

### T-067: A space page is laravel.com's system: a white page, square panels with a hairline, laravel tabs and a cover head

- Rule: A space page and its post pages (`data-space-page`) sit on the white `--surface` sheet. Each post (its comments inside it), the pinned post and cards, the composer, the intro lock's post shapes, First steps, the phone's Next session and the rail are panels: `--surface-panel`, a 1px `--border-hairline` edge, `--radius-surface` (0px), no shadow. In light a panel is white like the page (`--surface`), so the hairline alone parts them; in dark it is one step up (`#222221`). Inside a panel a nested block (the open step of First steps, an event, a vote, code) takes `--surface-panel-nested` (light `--surface-muted` `#f1f0ef`, dark the page colour), its rules take the hairline, and a hovered row takes `--surface-panel-hover`. The rail is one panel: the Next session and About tabs at its top with a rule under them, or About alone. Every control, chip, reaction, button group, menu and popover on the page is square (T-048); avatars, dots and counts stay round. Both tab rows are laravel's blog tabs (the shared underline tabs): muted words at weight 500, 32px apart (24px on a phone), ink with a 2px ink bar on the held one, a hairline bar rising under a hovered or focused one, and a rule under the feed's row. The head is the cover filling the page column at the width of the feed and rail under it (inside the gutter, never over it; operator, 2026-12-13: "the space header need to be in the same width as rest of the layout"), square, dimmed by `--cover-filter`, with the open or archived label (a small round dot and the word in the small-label face), the serif title and the members' faces at its bottom start in `--band-foreground`, on a shade that grows with the words (`--cover-scrim-words`, 0.55 black or more under every word); the menu sits on its own dark plate (`--cover-plate`) at the top end and inverts when open; the keyboard ring is the light ink. The head is at least `clamp(280px, 32vw, 420px)` tall, 4:5 on a phone, and grows with a long title. A space without a cover prints the obsidian tile with its kind's figure and no shade. A cover fills the head, so a poster's lettering may be cropped there. Tags stay the quiet tags; the reader's own reaction keeps the ink edge (T-062). The rail's Next session has no card inside its panel: the session sits on the panel with its title, like About (operator, 2026-12-13: "next session in space shouldn't has an inner card, remove the inner card and it's border to be like about"). The read-only note of an archived space is its own panel, like a post (operator, 2026-12-13: "this note need to be in it's own box"). A link in a post or a session is the text's ink with a hairline underline, never blue; only a mention keeps its colour (operator, 2026-12-13: "i don't like the blue color for links in session posts").
- Why: "right now all data seems flat and is it hard ux experience"; in light the operator wants white cards with the hairline kept, so the separation is clear; the operator wants the original's white page, contained posts, tabs and About box, the cover filling the head with the words on it, and hard edges, drawn with laravel.com's system and its level of care.
- Evidence: "spaces posts, each need to have a background different than the page background, same for first steps here. right now all data seems flat and is it hard ux experience", "i want the background white as original and use the same paletter as oroginal for posts and tab and make sure the about section has a background too. and for the space header i want to make the image cover fill the header and item on it as original", "you restored the rounded edges. i want the hard edges.. i want you to study laravel to capture the same system design end profissionicy and redeisign the space after that" (2026-12-13, PR #144). "for the spaces in light mode, i wanna keep all cards in white but keep the borders as it is so the seperation is clear" (2026-12-13, PR #144). Values from the laravel.com study (`~/Backups/cilas/laravel-study-2026-12-13/spec.md`, variant B panels).
- Scope: the space pages (`/tower/community/[id]`, `/tower/course/[slug]`, `/tower/cohort/[slug]`), their post pages and their loading state; the tab look reaches every page that uses the underline tabs
- Confidence: high (white page, contained panels, About in a panel, the cover filling the head with the words on it, hard edges), medium (the values: the panel pair, the shades and filter, the tab spacing, the obsidian tile without a cover)
- Status: live
- Supersedes: T-061 (the cover beside the title, no scrim), T-066 (the tinted ground, white cards, `--radius-panel`)

### T-069: A space's event post is laravel's nested block, with no colour band and a segmented answer

- Rule: In a space (the feed, the post page and the Events tab) an event is a nested block in its panel (`--surface-panel-nested`, no edge, 0px; an Events tab row is a panel like a post), with no colour of its own: no palette band, no poster face, no ink grid of boxed cells. Order: the cover whole across the block's top at the composer's 16:9 crop (rimless; that crop is the only one, so a poster's lettering is never cut by the card), or a square hairline date tile (the month as the small label, the day in the figure face) beside the title; the title in the text face at weight 500 (`--text-xl`), with Ended or Public event as a `QuietTag` at its end; the day, time and place as laravel's post meta (label 14/500 ink over a 14px `--text-secondary` value, groups 48px apart, the time in the figure face, the zone muted); the event's words; then one hairline and a footer row. The footer holds the three answers as one joined segmented choice of square hairline segments with their counts in the figure face, the reader's own pressed in an ink fill with light words (`--accent` / `--accent-foreground`, the check kept; nothing changes size), the faces of who is going beside them, and Add to calendar (icon and words) at the end. Once the answers are closed (ended, locked or archived) they read as one quiet line of counts, the reader's own ticked in ink, nothing that looks pressable. One rule only, between the event's facts and its footer. A pinned event card shows the same date tile.
- Why: "figure out why it doesn't align with current laravel theme and redesign it. make sure to not make it uglier but better than the current". Inferred: the saturated band and the boxed cells were the older poster look; laravel's system parts groups with a fill and one rule, keeps colour for content, and shows a pressed choice inverted, so the reader's answer reads at a glance.
- Evidence: "don't you think we should redesign the space event post, figure out why it doesn't align with current laravel theme and redesign it. make sure to not make it uglier but better than the current" (2026-12-13, PR #144, with a screenshot of an event post in a space feed). The pressed ink fill is laravel's pressed chip (`~/Backups/cilas/laravel-study-2026-12-13/spec.md`, 2.5).
- Scope: the event post in a space's feed, its post page and the Events tab (`EventFace`), the public events in that tab, and a pinned event card's date tile. Not the public event page.
- Confidence: high (redesign in laravel's system, no colour band), medium (the values: the nested block, the segmented ink fill, the facts as post meta)
- Status: live

## Overlays and shared parts

### T-062: Overlays are flat, every radius is a token, and a tag has one look

- Rule: On every frontend page a dialog, drawer, bottom sheet, popover, menu, select, combobox, hover card and editor menu is flat: a 1px `--border-hairline` edge, the skin's radius (a drawer's free edge is `--radius-sheet`, the surface's 0px), no shadow and no glass. A modal keeps a plain scrim with no blur (`--scrim-filter: none`): every drawer, dialog and sheet reads one `--scrim` colour, deeper in dark mode, where the colour alone parts the page from the panel. Close buttons are 2px controls; only grabbers, avatars, dots, check circles, spinners and counts stay round. An Arc part the tower renders reads every corner from a radius token, never a px value. First steps is a panel whose open step is a nested block in `--surface-panel-nested` (T-067). In the tower a status or label tag is the lists' `QuietTag` (word, hairline, tone on the icon only) and a choice chip is Arc's ChipGroup, which is quiet itself (word on a hairline, an ink edge and the check when on); a reaction is a square chip on a hairline that takes an ink edge when it is the reader's own (an event's answer, a segmented choice, is pressed in an ink fill instead: T-069), a button group (a post's comments and copy link) and a confirm button are square, an applied filter is a square chip on a hairline with no fill, and a tooltip has square corners; Arc's tinted Badge tones stay for the admin. The syllabus feed (`arc/blocks`, shared with the public course page) follows the same look: its filter chips are quiet chips (an ink edge and a ticked disc when on, no fill) and its month switch is quiet tabs (an ink rule under the held month, no box). Not yet covered: the bare dialog's round glass close over media, which no page uses. The admin keeps Arc's blur, edges and radii through the same tokens' fallbacks.
- Why: Inferred: the tower and the public site are one hairline language (T-048, T-054 to T-061), and blur or a rounded floating sheet reads as an app card, not a drawn page.
- Evidence: Tower phases 8 and 9 brief: "dialog, drawer, sheet, popover/menu surfaces flat in the Tower language: 1px hairline edge, radius from the skin token (no hard-coded px), no glass blur on the panel; a plain scrim stays where it means modal", "Badge / ChipGroup / StatusBadge use quiet tags", "First steps checklist: flat, hairline sections, no boxed card or grey tinted active row" (2026-12-12, PR #144).
- Scope: every frontend page (the public site's overlays included); the Arc parts the tower renders
- Confidence: high (flat overlays, token radii, one tag look), medium (the details: hairline rather than `--border` on modal panels, square close buttons)
- Status: live

## Public forms

### T-063: Public form fields are Arc's, set by tokens, and every text takes its own direction

- Rule: `.pub-form` sets only tokens (`--field-border` and `--border` to the hairline, the raised surface, `--control-height-md` 44px) and 16px text on text fields and select triggers, never a field's border, background or shadow, so Arc's focus (ink edge) and error (danger edge) still show and a select, a phone input and a text field share one height, edge and radius. A chosen course's card is the rimless 16:9 cover, then the course name under it on the surface, with no scrim. An answer, an error and the form's status line each take the direction of their own words, so an Arabic message in an English form, or an English answer on an Arabic page, reads in its own order. Nothing in a form may scroll the page sideways at 360px, in either direction.
- Why: Inferred: a field rule that overrides Arc's border hides focus and errors, and words on a picture need a shade the public covers never use (T-061).
- Evidence: Tower phase 10 brief: "Arc controls inside `.pub-form` (select, combobox, checkbox, date) don't follow the public form field style (height, edge, radius, focus) on a phone", "`.apply-course-cover` still has a scrim over the cover; make it like the other un-scrimmed covers (text not on the image)", "long English answers inside an Arabic page" (2026-12-12, PR #144).
- Scope: the public forms (`.pub-form`: Apply pages, event registration, form previews), the sign-in steps' fields (`.pub-auth-form`, same tokens) and the applicant panel's answers
- Confidence: high (no scrim, Arc's field style, no sideways scroll), medium (the details: 16:9 cover, direction by content)
- Status: live

### T-065: The account page is flat hairline rows with quiet tabs, and its save bar sits flat

- Rule: The account page's sections are words on the page: each group's rows sit between 1px hairlines with no box, fill or corner, and the device row is one more hairline row. Its tabs are words; the held one is ink, weight 500, with a 2px ink mark on its start edge (under it on a phone), never a fill. The unsaved-changes bar is square, on the page ground in a 1px hairline, with no shadow, and keeps its room above the phone bar from `--portal-bottom-inset`. A change count on a tab stays a count. The notification panel's heading is in the text face.
- Why: Inferred: the tower and the public site are one hairline language (T-054 to T-064), and a boxed card or a floating shadowed bar reads as an app card, not a drawn page.
- Evidence: Tower phase 12 brief: "Account page and its save bar: flat, hairline sections, no boxed cards/shadows/rounded floating bar; the save bar sits flat", "the notification bell and its popover/list: flat rows, hairlines, quiet unread mark, mono counts; count badges stay" (2026-12-13, PR #144). The start-edge mark and the text-face heading: chosen in that phase, not stated in the brief.
- Scope: the account page (`/tower/account`) and the notification panel
- Confidence: high (flat rows, flat bar), medium (the tab mark, the heading face)
- Status: live

## Changelog

- 2026-12-04: Seeded T-001 to T-023 from operator notes and the Arc study (PR #110, PR #113).
- 2026-12-04: T-001 refine. Scale scope widened from the portal to the whole site. T-002 new (Arabic step). T-005 new (radii stay).
- 2026-12-04: T-008 reinforce. Concise-labels note matches the earlier "Edit" rename.
- 2026-12-04: T-005 superseded by T-024 (Arc radii). T-025, T-027 new (one page header, one toolbar). T-028, T-029 new (Arc colors, borders, shadows). T-030 to T-033 new (column and card, multi-select filters, card motion, icons). T-007, T-009, T-010 refine. T-026 new at low confidence (list group heading), to be confirmed.
- 2026-12-05: T-034, T-035 new (filled and centred folded rail, Arc account row).
- 2026-12-05: T-011 refine (Copy link is an icon in the panel header). T-036 new (one comment look, with reactions). T-037 new (arrows in the panel header, no "n of m") (PR #115).
- 2026-12-05: T-004 evidence (the placeholder fix kept 16px inputs, still medium). T-036 refine (placeholder in full at 360px) (PR #115).
- 2026-12-05: T-038 new (emails fit a phone without the stylesheet) (PR #115).
- 2026-12-05: T-034 reinforce (no flicker on close). T-039 new (nothing jumps when a motion ends) (PR #118).
- 2026-12-06: T-040 to T-042 new (marks fit their calendar item, notes have no box, withdraw is a hold under delete) (PR #121).
- 2026-12-06: T-028 refine (text field rest border takes Arc's value through `--field-border`; focus and open states stay strong) (PR #123).
- 2026-12-06: T-025 refine (no copy or share button in a page header, no brand mark on phones). T-011 refine (Copy link is for panels). T-043 to T-045 new (bar selection by colour, no phone logo header and a short path, own glass bottom bar). Operator notes of 2026-12-05, mobile shell.
- 2026-12-06: T-043 superseded by T-046 (selected item is Arc's moving pill; the phone bar floats like Arc's glass bar, 100% match, built from our code). T-045 refine (floats, not docked) (PR #128).
- 2026-12-06: T-046 refine (confidence split; the pill edge and the label weight are inferred contrast fixes, not Arc's) (PR #128).
- 2026-12-06: T-044 refine (below 600px the page header is one 36px path row; the operator asked for a narrow breadcrumb or no header) (PR #128).
- 2026-12-07: T-001, T-024, T-028, T-029 refine (scope named: portal and admin follow Arc; the public site inside `[data-site-frame]` follows its own theme). T-047 to T-051 new at medium (public ground and chrome, square shapes with no shadows, serif only for reading titles, dashed-rail detail split, quiet system screens) (public redesign brief).
- 2026-12-07: T-049 reinforce to high (Apply form titles are sans). T-051 refine (sign-in steps center the form beside the full-bleed pigeon tower cover; 404 and error keep the studio drawing). Operator design review of 2026-12-07.
- 2026-12-07: T-051 refine (404 and error pages use the same centered split and pigeon tower cover as the sign-in steps). Operator follow-up.
- 2026-12-08: T-049 refine. Public form messages use sans headings (weight 500) and the hero's rich text tag scale: regular body, medium `strong` and links, no bold first paragraph, no dashed rule above an opening message.
- 2026-12-08: T-046, T-028, T-029 refine; T-047, T-048 refine (scope widened from `[data-site-frame]` to every frontend page); T-024 refine (scope narrowed to the admin). T-025, T-035 refine (radii named by token, not Arc's pixels). The portal takes the shared Laravel skin (`skin.css`): warm stone glass bar with a hairline edge (D1-A), monochrome ink chrome (D2-A), warm stone tokens with the hairline field border at rest (D3-A), the public site's shapes and no resting shadows (D4-B) (PR #144).
- 2026-12-12: T-052, T-053, T-054 new (flush tower sheet; no sidebar Next card on Home and Dashboard in the workspace switcher; Home as hairline bands with the paper RisoTile for coverless spaces). T-003 and T-025 refine (Home's day strip and masthead are the named exceptions) (`feat/tower-redesign-laravel-theme`).
- 2026-12-12: T-055, T-056 new (the lists are the public grids and rows with one quiet line and one status tag; the actions move to the side panel). T-006 refine (scope narrowed to boards and inboxes). T-017 refine (one primary before the group). T-052 refine (the lists take the ground, `data-portal-ground`) (PR #144).
- 2026-12-12: T-057 new (the document page reads like the public course page; flat status band, quiet history, title once in a drawer). T-016 refine (the panel tabs are the list tabs' underline row) (PR #144).
- 2026-12-12: T-058 new (the Inbox is one header row with quiet Type chips, dashed rails and flat hairline sections). T-025 refine (filters may sit in row one through the `filters` slot) (PR #144).
- 2026-12-12: T-059 new (one calendar tree for the site and the tower, riso inks everywhere, the bar tells own, other and event apart) (PR #144).
- 2026-12-12: T-060 new (Applicants as flat hairline columns with quiet tags; answers in the public form style; flat panel, one primary first). T-030 refine (no status icon in a column header, no tinted chips). T-027 refine (a grouping of words takes the underline tabs) (PR #144).
- 2026-12-12: T-061 new (a space's head is the cover beside its title with no scrim, the paper tile without a cover, flat hairline posts and pinned columns, quiet tags in words, underline tabs, the dashed rail). T-025 refine (a space's head is the second named exception to the page header) (PR #144).
- 2026-12-12: T-062 new (flat overlays with a hairline edge and no blur, token radii in every Arc part the tower renders, a flat First steps checklist, QuietTag as the one tag look) (PR #144).
- 2026-12-12: T-063 new (public form fields are Arc's through tokens, so focus and errors show; the course name under a rimless cover; answers and messages take the direction of their own words; no sideways scroll) (PR #144).
- 2026-12-12: T-064 new (the phone bar is a flat row docked on the bottom edge with a hairline top and a short ink mark on the current item; it steps aside for the keyboard). T-046 superseded by T-064 (floating glass bar and moving pill). T-045 refine (no blur surface, no float). T-048, T-029 refine (the phone bar is no longer a shadow exception) (PR #144).
- 2026-12-13: T-065 new (the account page as flat hairline rows, quiet tabs with an ink mark, a flat save bar; the notification panel's heading in the text face). T-062 refine (reactions, button groups, confirm buttons, applied filter chips and tooltips are square; the reader's reaction an ink edge, no tint). T-063 refine (the sign-in steps' fields take the public form tokens). T-051 refine (no shade or inset shadow on the sign-in cover) (PR #144).
- 2026-12-13: T-062 refine (the syllabus feed's chips are quiet chips and its month switch quiet tabs, on the course page and in the tower; the modal scrim keeps a plain colour with no blur) (PR #144).
- 2026-12-13: T-066 new (a space's feed is contained cards on a tinted ground: posts, the composer, pinned cards, First steps with a filled open step, Next session). T-048, T-052, T-061 and T-062 refine (a space page takes the card ground through `data-portal-cards`; feed cards take `--radius-panel`; their flat posts, pinned columns and flat First steps are superseded by T-066) (PR #144).
- 2026-12-13: T-067 new (a space page in laravel.com's system: white page, square `--surface-panel` panels with a hairline, the rail as one panel, square controls and menus through `data-space-page`, laravel tabs, the cover filling the head with a shade under the words). T-066 superseded; T-061's head superseded (its page-header, dashed rail, "New" and read-only rules stay live). T-048 refine (the space page's radius exception). T-052 refine (`data-space-page`, no tinted ground). T-025 and T-062 refine (pointers to T-067) (PR #144).
- 2026-12-13: T-067 refine (in light a space's panels are white like the page, parted by the hairline alone; a nested block takes `--surface-panel-nested`, `#f1f0ef` in light, the page colour in dark). T-062 refine (the open step's fill names the nested token) (PR #144).
- 2026-12-13: T-068 new (article and course headers take laravel.com's blog post spacing through `data-header="post"`: title 166/200px under the site header, the 240px block only with a lead, 4px fact label gap, 48px fact columns, 48/64/80px band foot, 64/80px rule to text, rail 80/120px; course facts first with "Taught by", Apply at the inline end) (PR #144).
- 2026-12-13: T-067 refine (the rail's Next session has no inner card; the session sits on the rail panel like About).
- 2026-12-13: T-067 refine (an archived space's read-only note is its own panel); T-061's plain read-only line superseded.
- 2026-12-13: T-067 refine (the space head is as wide as the feed and rail, inside the gutter).
- 2026-12-13: T-067 refine (links in posts and sessions are ink with a hairline underline; only mentions keep their colour).
- 2026-12-13: T-069 new (a space's event post as laravel's nested block: no colour band or boxed cells, the cover at its 16:9 crop or a date tile, the facts as post meta, a segmented answer pressed in ink, one rule before the footer). T-062 refine (an event's answer is the ink-fill exception to the reactions' ink edge) (PR #144).
- 2026-12-13: T-070 new (the lists' toolbar in one row as the public article bar: tabs on the hairline, filters and Sort in a joined 40px strip, the public grid and list box; the search by New, a glass on a phone; the path on the content's inset). T-055 refine (the list view takes the public hover: growth, cover, dimming; no `data-plain`; a click's focus does not hold a row open). T-025, T-027 refine (pointers to T-070) (PR #144).
