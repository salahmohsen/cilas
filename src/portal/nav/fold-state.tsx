'use client'

import { useMotionValue, type MotionValue } from 'motion/react'
import { useTranslations } from 'next-intl'
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react'

import { usePlatform } from '@/components/arc/kbd/kbd'
import { announce } from '@/portal/feedback/announce'

import { NARROW, WIDE } from './breakpoint'
import { writeFold } from './fold'
import { isFoldKey, overlayOpen } from './fold-key'
import { springFold } from './fold-motion'

/** What moves the rail right now: a spring toward an end, or the pointer. */
export type FoldMoving = 'opening' | 'closing' | 'drag'

type Fold = {
  folded: boolean
  /**
   * The one value the rail's width, its covers' corners, the fold tab's place
   * and the reveal of its words all follow: 0 open, 1 folded. A drag may carry
   * it a little past either end.
   */
  progress: MotionValue<number>
  moving: FoldMoving | null
  /** Folded and still: the only time the rail takes its folded layout, with its words out of sight. */
  restingFolded: boolean
  /** A click or the fold key. It does nothing while a drag holds the rail. */
  toggle: () => void
  /** Hands `progress` to the pointer. */
  drag: () => void
  /**
   * The pointer lets go: springs to `to`, folding or unfolding when that is a change. `velocity` is the pointer's, in
   * progress per second. Also puts a spring back after a press that stopped it.
   */
  release: (to: boolean, velocity?: number) => void
}

const FoldContext = createContext<Fold | null>(null)

const subscribeNarrow = (change: () => void) => {
  const media = matchMedia(NARROW)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
const isNarrow = () => matchMedia(NARROW).matches
const notNarrow = () => false

/** The fold state where a shell may be absent, as in a component test. */
export const useFoldIfAny = (): Fold | null => use(FoldContext)

/** The fold state of the portal shell. Only a component inside `FoldProvider` may call it. */
export const useFold = (): Fold => {
  const fold = use(FoldContext)
  if (!fold) throw new Error('useFold needs a FoldProvider above it')
  return fold
}

/**
 * Owns whether the sidebar is folded (the server reads the cookie, so the
 * first paint is right) and the fold key, which folds from anywhere on the
 * page that is not a text field, menu or dialog. A click and the key go through
 * `toggle`, which ends in `release` as a drag does, so each change writes the
 * cookie and announces. In a narrow window the rail starts folded, whatever the
 * cookie says, and a fold or unfold there lasts only while the window is narrow.
 */
export function FoldProvider({
  folded: foldedAtLoad,
  accountId,
  children,
}: {
  folded: boolean
  accountId: number
  children: React.ReactNode
}) {
  const t = useTranslations('Portal')
  const platform = usePlatform()
  const [stored, setStored] = useState(foldedAtLoad)
  const narrow = useSyncExternalStore(subscribeNarrow, isNarrow, notNarrow)
  const [openedNarrow, setOpenedNarrow] = useState(false)
  if (!narrow && openedNarrow) setOpenedNarrow(false)
  const folded = narrow ? !openedNarrow : stored
  const progress = useMotionValue(foldedAtLoad ? 1 : 0)
  const [moving, setMoving] = useState<FoldMoving | null>(null)
  const glide = (to: boolean, velocity: number) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      progress.jump(to ? 1 : 0)
      setMoving(null)
      return
    }
    setMoving(to ? 'closing' : 'opening')
    springFold(progress, to, velocity, () => setMoving(null))
  }
  const release = (to: boolean, velocity = 0) => {
    if (to !== folded) {
      if (narrow) setOpenedNarrow(!to)
      else {
        writeFold(accountId, to)
        setStored(to)
      }
      announce(t(to ? 'fold.folded' : 'fold.unfolded'))
    }
    glide(to, velocity)
  }
  const toggle = () => {
    // WARNING: while a drag holds the rail, only its release may start a spring, or two writers fight over it.
    if (moving === 'drag') return
    release(!folded, progress.getVelocity())
  }
  const drag = () => {
    progress.stop()
    setMoving('drag')
  }
  useEffect(() => () => progress.stop(), [progress])
  // The window crossed the narrow width: the rail takes its new end at once, with no spring.
  // A drag keeps the rail, and its release springs to an end of the new width.
  const settle = useEffectEvent(() => {
    if (moving === 'drag') return
    progress.jump(folded ? 1 : 0)
    setMoving(null)
  })
  useLayoutEffect(() => settle(), [narrow])
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const context = {
      overlayOpen: () => overlayOpen(document),
      wide: matchMedia(WIDE).matches,
      platform,
    }
    if (!isFoldKey(event, context)) return
    event.preventDefault()
    toggle()
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [])

  const restingFolded = folded && moving === null
  return (
    <FoldContext value={{ folded, progress, moving, restingFolded, toggle, drag, release }}>
      {children}
    </FoldContext>
  )
}
