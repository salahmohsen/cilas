'use client'

import { useState } from 'react'
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type TargetAndTransition,
  type Transition,
} from 'motion/react'
import { CircleAlert, Copy } from 'lucide-react'
import { motionTokens } from '../lib/motion-tokens'
import { JOINING } from '../lib/text-units'
import { useCopyFeedback } from '../lib/use-copy-feedback'
import { Tooltip } from '../tooltip/tooltip'
import styles from './copy-button.module.css'

export interface CopyButtonProps {
  value: string
  label?: string
  /** Shown after a copy; for other languages. */
  copiedLabel?: string
  /** Shown when copying fails; for other languages. */
  failedLabel?: string
  className?: string
  iconOnly?: boolean
  variant?: 'outline' | 'plain'
  disabled?: boolean
  onCopied?: () => void
}

/** Copy feedback is deliberately unhurried: a slow, almost critically damped spring and long, soft crossfades read as calm, never busy.
 *  The same motion plays in reverse when the confirmation hands back to idle, so nothing ever snaps. */
const settle = { type: 'spring', visualDuration: 0.5, bounce: 0.06 } as const
const enter = { duration: 0.36, ease: [...motionTokens.ease.enter] } as const
const leave = { duration: 0.2, ease: [...motionTokens.ease.standard] } as const
const instant = { duration: motionTokens.duration.instant } as const
const soft = `blur(${motionTokens.blur.soft}px)`
const rest: TargetAndTransition = { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
const fadeIn: TargetAndTransition = { ...rest, opacity: 0 }
const fadeOut: TargetAndTransition = { opacity: 0, transition: instant }
/** Icons trade places in one soft breath: the old glyph shrinks into a blur while the new one grows out of it on the slow spring. */
const iconIn: TargetAndTransition = { opacity: 0, scale: 0.6, filter: soft }
const iconOut: TargetAndTransition = {
  opacity: 0,
  scale: 0.6,
  filter: soft,
  transition: { duration: 0.24, ease: [...motionTokens.ease.standard] },
}
const iconEnter: Transition = {
  scale: settle,
  opacity: { ...enter, delay: 0.03 },
  filter: { ...enter, delay: 0.03 },
}
/** Letters rise about .3em out of a soft blur; the outgoing ones lift away a little faster. */
const glyphIn: TargetAndTransition = { opacity: 0, y: 4, filter: soft }
const glyphOut: TargetAndTransition = { opacity: 0, y: -3, filter: soft, transition: leave }

/** The success tick draws itself from its short stroke, the way a hand would write it: quick to start, then easing into place while the icon settles. */
function DrawnCheck({ reduced }: { reduced: boolean }) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <motion.path
        d="M4 12l5 5L20 6"
        initial={reduced ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{
          pathLength: { duration: 0.5, ease: [...motionTokens.ease.standard], delay: 0.05 },
          opacity: { duration: 0.01, delay: 0.05 },
        }}
      />
    </svg>
  )
}

type Glyph = { id: string; char: string; order: number }
const toGlyphs = (chars: string[], seq: number): Glyph[] =>
  chars.map((char, order) => ({ id: `${seq}:${order}`, char, order }))

/** Shared leading and trailing characters keep their identity, so "Copy" to "Copied" only replaces the changed letters. */
function useGlyphs(text: string) {
  const [state, setState] = useState(() => ({ text, seq: 0, glyphs: toGlyphs([...text], 0) }))
  if (state.text === text) return state.glyphs
  const prev = [...state.text],
    next = [...text]
  let start = 0,
    end = 0
  while (start < prev.length && start < next.length && prev[start] === next[start]) start++
  while (
    end < prev.length - start &&
    end < next.length - start &&
    prev[prev.length - 1 - end] === next[next.length - 1 - end]
  )
    end++
  if (start < 2) start = 0
  if (end < 2) end = 0
  const seq = state.seq + 1
  const glyphs = [
    ...state.glyphs.slice(0, start),
    ...toGlyphs(next.slice(start, next.length - end), seq),
    ...state.glyphs.slice(state.glyphs.length - end),
  ]
  setState({ text, seq, glyphs })
  return glyphs
}

/**
 * The label cell already reserves its widest state, so the row stays put and only the letters move. It is a layout root:
 * the letters measure their glide inside the label only, so when the button itself moves (a page entering, a panel
 * sliding, a list reflowing) they ride along instead of flying in from where the button used to be.
 */
function MorphText({ text, reduced }: { text: string; reduced: boolean }) {
  const glyphs = useGlyphs(text)
  // Joining scripts (Arabic) lose their letter shapes when split into spans,
  // so the whole label crossfades instead of morphing letter by letter.
  if (JOINING.test(text)) {
    return (
      <span className={styles.glyphs}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={text}
            initial={reduced ? fadeIn : glyphIn}
            animate={rest}
            exit={reduced ? fadeOut : glyphOut}
            transition={reduced ? instant : enter}
          >
            {text}
          </motion.span>
        </AnimatePresence>
      </span>
    )
  }
  return (
    <motion.span className={styles.glyphs} layoutRoot>
      <AnimatePresence mode="popLayout" initial={false}>
        {glyphs.map((glyph) => (
          <motion.span
            key={glyph.id}
            className={styles.glyph}
            layout={reduced ? false : 'position'}
            layoutDependency={text}
            initial={reduced ? fadeIn : glyphIn}
            animate={rest}
            exit={reduced ? fadeOut : glyphOut}
            transition={
              reduced
                ? instant
                : { ...enter, delay: Math.min(glyph.order * 0.02, 0.12), layout: settle }
            }
          >
            {glyph.char}
          </motion.span>
        ))}
      </AnimatePresence>
    </motion.span>
  )
}

export function CopyButton({
  value,
  label = 'Copy',
  copiedLabel = 'Copied',
  failedLabel = 'Failed',
  className,
  iconOnly = false,
  variant = 'outline',
  disabled,
  onCopied,
}: CopyButtonProps) {
  const { state, copy } = useCopyFeedback()
  const reduced = useReducedMotion() ?? false
  const text = state === 'copied' ? copiedLabel : state === 'error' ? failedLabel : label

  async function handleCopy() {
    if (await copy(value)) onCopied?.()
  }

  const button = (
    <button
      type="button"
      className={[
        styles.button,
        iconOnly && styles.iconOnly,
        variant === 'plain' && styles.plain,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={() => void handleCopy()}
      aria-label={label}
      data-copy-state={state}
      disabled={disabled}
    >
      <span className={styles.icon} aria-hidden="true">
        <AnimatePresence initial={false}>
          <motion.span
            key={state}
            className={styles.iconInner}
            data-state={state}
            initial={reduced ? fadeIn : iconIn}
            animate={rest}
            exit={reduced ? fadeOut : iconOut}
            transition={reduced ? instant : iconEnter}
          >
            {state === 'copied' ? (
              <DrawnCheck reduced={reduced} />
            ) : state === 'error' ? (
              <CircleAlert size={16} strokeWidth={1.75} />
            ) : (
              <Copy size={16} strokeWidth={1.75} />
            )}
          </motion.span>
        </AnimatePresence>
      </span>
      {!iconOnly && (
        <span className={styles.label} aria-hidden="true">
          <span className={styles.measure}>{label}</span>
          <span className={styles.measure}>{copiedLabel}</span>
          <span className={styles.measure}>{failedLabel}</span>
          <MorphText text={text} reduced={reduced} />
        </span>
      )}
    </button>
  )

  return (
    <>
      {iconOnly ? (
        // The tooltip shows the label the icon stands for; the button already has it as its name.
        <Tooltip content={text} describes={false}>
          {button}
        </Tooltip>
      ) : (
        button
      )}
      <span className={styles.srOnly} role="status" aria-live="polite">
        {state === 'idle'
          ? ''
          : state === 'error'
            ? `${label}: ${failedLabel}`
            : `${label}: ${copiedLabel}`}
      </span>
    </>
  )
}
