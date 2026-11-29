'use client'

import { forwardRef, useSyncExternalStore } from 'react'
import type { HTMLAttributes, ReactNode } from 'react'
import styles from './kbd.module.css'

/* A shortcut is a string such as "mod+shift+k". `mod` is ⌘ on Apple platforms and Ctrl elsewhere,
 * so one binding reads right everywhere. */

export type Platform = 'mac' | 'other'
export interface ShortcutToken {
  /** What the key cap shows. */ label: string
  /** Physical key id, matched against held keys. */ id: string
  spoken: string
}

const MODIFIER_ORDER = ['mod', 'ctrl', 'alt', 'shift', 'meta'] as const
type Modifier = (typeof MODIFIER_ORDER)[number]
const isModifier = (part: string): part is Modifier =>
  (MODIFIER_ORDER as readonly string[]).includes(part)

export function splitShortcut(shortcut: string) {
  const parts = shortcut
    .toLowerCase()
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean)
  const key = parts.filter((part) => !isModifier(part)).pop() ?? ''
  return { mods: new Set(parts.filter(isModifier)), key }
}

/** One spelling per combination: on a Mac, Command is `mod`; elsewhere, Ctrl is. Modifiers come in a fixed order. */
export function normalizeShortcut(shortcut: string, platform: Platform) {
  const { mods, key } = splitShortcut(shortcut)
  if (platform === 'mac' && mods.delete('meta')) mods.add('mod')
  if (platform === 'other' && mods.delete('ctrl')) mods.add('mod')
  return [...MODIFIER_ORDER.filter((mod) => mods.has(mod)), key].filter(Boolean).join('+')
}

const MAC_KEYS: Record<string, [string, string]> = {
  enter: ['↩', 'Return'],
  backspace: ['⌫', 'Delete'],
  delete: ['⌦', 'Forward delete'],
  tab: ['⇥', 'Tab'],
  escape: ['esc', 'Escape'],
}
const SHARED_KEYS: Record<string, [string, string]> = {
  space: ['Space', 'Space'],
  enter: ['Enter', 'Enter'],
  escape: ['Esc', 'Escape'],
  backspace: ['Backspace', 'Backspace'],
  delete: ['Del', 'Delete'],
  tab: ['Tab', 'Tab'],
  up: ['↑', 'Up arrow'],
  down: ['↓', 'Down arrow'],
  left: ['←', 'Left arrow'],
  right: ['→', 'Right arrow'],
  home: ['Home', 'Home'],
  end: ['End', 'End'],
  pageup: ['PgUp', 'Page up'],
  pagedown: ['PgDn', 'Page down'],
  ',': [',', 'Comma'],
  '.': ['.', 'Period'],
  '/': ['/', 'Slash'],
  ';': [';', 'Semicolon'],
  "'": ["'", 'Quote'],
  '[': ['[', 'Left bracket'],
  ']': [']', 'Right bracket'],
  '\\': ['\\', 'Backslash'],
  '-': ['-', 'Minus'],
  '=': ['=', 'Equals'],
  '`': ['`', 'Backtick'],
}

/** Key caps for a shortcut in platform order: ⌃ ⌥ ⇧ ⌘ on a Mac, Ctrl Alt Shift Win elsewhere. */
export function shortcutTokens(shortcut: string, platform: Platform): ShortcutToken[] {
  const { mods, key } = splitShortcut(normalizeShortcut(shortcut, platform))
  const tokens: ShortcutToken[] = []
  if (platform === 'mac') {
    if (mods.has('ctrl')) tokens.push({ label: '⌃', id: 'ctrl', spoken: 'Control' })
    if (mods.has('alt')) tokens.push({ label: '⌥', id: 'alt', spoken: 'Option' })
    if (mods.has('shift')) tokens.push({ label: '⇧', id: 'shift', spoken: 'Shift' })
    if (mods.has('mod') || mods.has('meta'))
      tokens.push({ label: '⌘', id: 'meta', spoken: 'Command' })
  } else {
    if (mods.has('mod') || mods.has('ctrl'))
      tokens.push({ label: 'Ctrl', id: 'ctrl', spoken: 'Control' })
    if (mods.has('alt')) tokens.push({ label: 'Alt', id: 'alt', spoken: 'Alt' })
    if (mods.has('shift')) tokens.push({ label: 'Shift', id: 'shift', spoken: 'Shift' })
    if (mods.has('meta')) tokens.push({ label: 'Win', id: 'meta', spoken: 'Windows' })
  }
  if (key) {
    const named = (platform === 'mac' ? MAC_KEYS[key] : undefined) ?? SHARED_KEYS[key]
    tokens.push(
      named
        ? { label: named[0], id: key, spoken: named[1] }
        : { label: key.toUpperCase(), id: key, spoken: key.toUpperCase() },
    )
  }
  return tokens
}

const subscribe = () => () => {}
const detectPlatform = (): Platform => {
  if (typeof navigator === 'undefined') return 'mac'
  const hint =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform ??
    navigator.userAgent
  return /mac|iphone|ipad|ipod/i.test(hint) ? 'mac' : 'other'
}
/** The viewer's platform. Server renders assume a Mac and settle on the first client render. */
export function usePlatform(override?: Platform): Platform {
  const detected = useSyncExternalStore(subscribe, detectPlatform, () => 'mac' as Platform)
  return override ?? detected
}

export interface KbdProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode
  /** Draws the key pushed down and lit, such as while it is held. */
  pressed?: boolean
  size?: 'sm' | 'md'
}

/** One key cap. Use `ShortcutKeys` for a whole combination, and `KbdGroup` for caps you list yourself. */
export const Kbd = forwardRef<HTMLElement, KbdProps>(function Kbd(
  { children, pressed = false, size = 'md', className, ...props },
  ref,
) {
  return (
    <kbd
      ref={ref}
      dir="ltr"
      {...props}
      className={[styles.kbd, className].filter(Boolean).join(' ')}
      data-size={size}
      data-pressed={pressed || undefined}
    >
      {children}
    </kbd>
  )
})
Kbd.displayName = 'Kbd'

/** A row of caps. It keeps their left-to-right order on a right-to-left page. */
export function KbdGroup({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <bdi {...props} dir="ltr" className={[styles.keys, className].filter(Boolean).join(' ')} />
}

export interface ShortcutKeysProps {
  shortcut: string
  platform?: Platform
  /** Held key ids from `usePressedKeys`; matching caps light up. */
  pressed?: ReadonlySet<string>
  size?: 'sm' | 'md'
  className?: string
}

/** A shortcut as key caps, with a spoken label for assistive technology. */
export function ShortcutKeys({
  shortcut,
  platform: platformProp,
  pressed,
  size = 'md',
  className,
}: ShortcutKeysProps) {
  const platform = usePlatform(platformProp)
  const tokens = shortcutTokens(shortcut, platform)
  return (
    <KbdGroup
      className={className}
      role="img"
      aria-label={tokens.map((token) => token.spoken).join(' ')}
    >
      {tokens.map((token, index) => (
        <Kbd
          key={`${index}-${token.id}`}
          size={size}
          pressed={pressed?.has(token.id)}
          aria-hidden="true"
        >
          {token.label}
        </Kbd>
      ))}
    </KbdGroup>
  )
}
