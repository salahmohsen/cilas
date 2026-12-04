# Operator taste

Preferences of the operator for CILAS UI. Maintain this file with the Reconcile workflow in [SKILL.md](SKILL.md).

"Operator decision" means a recorded decision without verbatim words. Text in quotation marks after `Evidence:` is the operator's own words, spelling kept, unless it is a UI label.

Sources used below:

- PR #110: https://github.com/salahmohsen/cilas/pull/110
- PR #113: https://github.com/salahmohsen/cilas/pull/113
- "Arc study": a measured study of Arc's kanban, inbox and filter demos against our portal, 2026-12-04, ordered by the operator for PR #113.

## Sizing and type

### T-001: Arc compact scale, whole site

- Rule: Text steps are 11px chips, 12px meta, 13px body and controls, 15px emphasis, 18px page and panel titles, on the whole site, public pages included, set once through foundation tokens.
- Why: Arc's slightly smaller sizes feel better and more professional.
- Evidence: "i like how sizes in in their ui is slightly smaller and feels more good and profissinal thak my portal features designs are lacking! i want my elemnts zises and font sizes align with arc defaults in the kanaban board example." (2026-12-04, PR #113). Operator decision on scope: the whole site, in `foundation.css` (2026-12-04, PR #113).
- Scope: site-wide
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

- Rule: Toolbar and header controls are 32px high; a segmented control has a 40px track with 32px items.
- Why: One compact size makes a bar read as one row.
- Evidence: Operator size quote in T-001 and decision on control and segmented track heights (2026-12-04, PR #113).
- Scope: site-wide
- Confidence: high
- Status: live

### T-004: Touch targets stay large

- Rule: On touch screens, every hit area is at least 44px, even where Arc stays at 32px, and text inputs use 16px text so iOS does not zoom.
- Why: Compact looks must not cost touch accuracy.
- Evidence: Operator decision on 44px touch hit areas (2026-12-04, PR #113). The 16px input detail is from the Arc study.
- Scope: site-wide
- Confidence: high (44px), medium (16px inputs)
- Status: live

### T-005: Keep our radii

- Rule: Adopting Arc sizes does not change our radius tokens.
- Why: Inferred: the operator asked for Arc's sizes and fonts, not its shapes.
- Evidence: Operator decision on the type scale: our radii stay (2026-12-04, PR #113).
- Scope: site-wide
- Confidence: high
- Status: live

## Cards and labels

### T-006: Cards carry rich metadata with icons

- Rule: A card shows its useful metadata on the card itself, composed with icons and small graphics, so that it can be scanned without opening it.
- Why: Arc cards feel more informative.
- Evidence: "check why the arc components feels has better infromativein it's their metadata about the card in the main card, with good compositioning the lelements with their usage of icons and graphics with well short and concice elemnts name" (2026-12-04, PR #113).
- Scope: portal-wide
- Confidence: high
- Status: live

### T-007: Card composition

- Rule: Show a footer or extra row only when it has content, never cut the time or a chip, give a missing name a fallback, and use color only to carry state.
- Why: Inferred: empty space and cut text make a card harder to scan.
- Evidence: Arc study, card findings (2026-12-04, PR #113).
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

- Rule: Each filter field is one visible control; two clicks apply a value (field, then value), the menu stays open for more, and each option shows a live count.
- Why: Direct filtering is better than a field picker behind one "Filter" button.
- Evidence: "how their filters are better than our filter fields with thier filters offering more direct way for filtering" (2026-12-04, PR #113). Two clicks and counts: Arc study.
- Scope: portal-wide
- Confidence: high (direct), medium (click and count details)
- Status: live

### T-010: Compact one-row filter bar

- Rule: Search, filters and the segmented control sit in one row with small text where the width allows, with no bordered filter box and no "No filters applied" line; the active state shows on the filter button and "Clear" shows only when a filter is active.
- Why: Less chrome above the work.
- Evidence: "how the filter issues field well presented with it's small text and segment control" (2026-12-04, PR #113). Layout details: Arc study.
- Scope: portal-wide
- Confidence: high (small text, segmented control), medium (layout details)
- Status: live

### T-011: Share and discuss from the item

- Rule: A record that people decide on has a "Copy link" action in its header that opens that exact record for those who may see it, and a place to discuss it.
- Why: An admin and a fellow must know which record they talk about before they confirm or change its status.
- Evidence: "i think i need the share option too in the header but i wanted to be able to chate the applicant, maybe i'm admin i want to discuss with a fellow about certain applican if i confirm or i change it's status, so admin and fellow need a link so theiy can tell which we're talking about." (2026-12-04, PR #113).
- Scope: portal-wide
- Confidence: high (applicants), medium (other records)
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

- Rule: A details sidebar splits into `Details | History` tabs under the status summary, and History is a compact one-line list (day groups, time at the end).
- Why: Inferred: history must not push the details out of view.
- Evidence: Approved proposal (2026-12-03, PR #110).
- Scope: portal details panels
- Confidence: high
- Status: live

### T-017: Preview and Edit as a plain button group

- Rule: Side-by-side actions are an Arc `ButtonGroup` with no menu; never hide a single action behind an arrow menu.
- Why: Inferred: a menu with one item costs a click and hides the action.
- Evidence: Approved proposal, the operator answered "agree" (2026-12-03, PR #110): `Preview` and `Edit`, replacing a split button.
- Scope: portal-wide
- Confidence: high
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

## Changelog

- 2026-12-04: Seeded T-001 to T-023 from operator notes and the Arc study (PR #110, PR #113).
- 2026-12-04: T-001 refine. Scale scope widened from the portal to the whole site. T-002 new (Arabic step). T-005 new (radii stay).
- 2026-12-04: T-008 reinforce. Concise-labels note matches the earlier "Edit" rename.
