import type { Platform } from '@/components/arc/kbd/kbd'

/** The fold key, as key caps draw it and as `aria-keyshortcuts` names it on each platform. */
export const FOLD_SHORTCUT = 'mod+\\'
export const FOLD_ARIA_KEYS = {
  mac: 'Meta+\\',
  other: 'Control+\\',
} as const satisfies Record<Platform, string>

export type FoldKeyEvent = Pick<
  KeyboardEvent,
  | 'code'
  | 'shiftKey'
  | 'altKey'
  | 'ctrlKey'
  | 'metaKey'
  | 'repeat'
  | 'isComposing'
  | 'defaultPrevented'
  | 'target'
>

/** Elements that hold the keyboard: inside one, the key belongs to the field or the widget, not the fold. */
const TYPING = [
  'input:not([type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="reset"], [type="image"], [type="file"], [type="color"], [type="range"])',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"]',
  '[role="searchbox"]',
  '[role="combobox"]',
  '[role="spinbutton"]',
  '[role="listbox"]',
  '[role="grid"]',
  '[role="treegrid"]',
  '[role="tree"]',
  '[role="slider"]',
  '[role="tablist"]',
  'tr[tabindex]',
  '[role="menu"]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  'dialog',
].join(', ')

/** An open dialog, sheet, popover panel or menu: the page under it takes no fold key. */
const OVERLAY =
  'dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

/** Whether a dialog or a menu shows anywhere under `root`. */
export const overlayOpen = (root: ParentNode): boolean =>
  [...root.querySelectorAll(OVERLAY)].some((element) => element.checkVisibility())

const typingTarget = (target: EventTarget | null) =>
  target instanceof Element &&
  ((target instanceof HTMLElement && target.isContentEditable) || target.closest(TYPING) !== null)

/**
 * Command on a Mac, Ctrl elsewhere, with the physical Backslash key, so every
 * keyboard layout folds with the same key. Alt is refused: Windows reports
 * AltGr as Ctrl plus Alt, and AltGr types characters.
 */
const foldChord = (event: FoldKeyEvent, platform: Platform) =>
  event.code === 'Backslash' &&
  (platform === 'mac' ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) &&
  !event.altKey &&
  !event.shiftKey

/**
 * Whether a key press folds or unfolds the sidebar: Mod+\ from anywhere on a
 * wide page, except while typing, while a dialog or menu is open, or on a
 * repeat or IME composition. `overlayOpen` is a function, called last: a page
 * search that another key never pays for.
 */
export const isFoldKey = (
  event: FoldKeyEvent,
  {
    overlayOpen,
    wide,
    platform,
  }: { overlayOpen: () => boolean; wide: boolean; platform: Platform },
): boolean =>
  wide &&
  foldChord(event, platform) &&
  !event.repeat &&
  !event.isComposing &&
  !event.defaultPrevented &&
  !typingTarget(event.target) &&
  !overlayOpen()
