import { Suspense, type ReactNode } from 'react'

import type { AdminView } from '@/access'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { SectionBoundary } from '@/portal/needs/section-boundary'
import styles from './home.module.css'

/** The five places of the board, in reading order. */
export const HOME_SLOTS = ['needs', 'next', 'spaces', 'latest', 'week'] as const

export type HomeSlot = (typeof HOME_SLOTS)[number]

const SKELETON_LINES: Record<HomeSlot, number> = {
  needs: 4,
  next: 3,
  spaces: 3,
  latest: 5,
  week: 4,
}

/** Decorative: the page announces "Loading Home" once (`HomeLoading`), not once per card. It holds the height its card needs, so what is below moves less when the card arrives. */
export function HomeCardSkeleton({ slot }: { slot: HomeSlot }) {
  return (
    <div className={styles.skeleton} aria-hidden="true">
      <Skeleton lines={SKELETON_LINES[slot]} />
    </div>
  )
}

/**
 * The architectural canvas: full-bleed horizontal bands up to 1280px (framed cleanly on ultrawide
 * monitors) with a shared 7fr / 5fr vertical dashed spine above 860px. `view` sizes the Needs you
 * placeholder: an admin's band is the tall one.
 */
export function HomeBoard({
  view,
  header,
  bodyHidden,
  children,
}: {
  view?: AdminView | null
  header?: ReactNode
  bodyHidden?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={styles.canvas}
      data-portal-home
      data-portal-ground
      data-view={view ?? undefined}
    >
      <div className={styles.frame}>
        {header}
        <div className={styles.board} aria-hidden={bodyHidden || undefined}>
          <div className={styles.bento}>{children}</div>
        </div>
      </div>
    </div>
  )
}

export function HomeSlotBox({ slot, children }: { slot: HomeSlot; children: ReactNode }) {
  return (
    <div className={styles.slot} data-slot={slot}>
      {children}
    </div>
  )
}

export function CardBoundary({ slot, children }: { slot: HomeSlot; children: ReactNode }) {
  return (
    <HomeSlotBox slot={slot}>
      <SectionBoundary>
        <Suspense fallback={<HomeCardSkeleton slot={slot} />}>{children}</Suspense>
      </SectionBoundary>
    </HomeSlotBox>
  )
}
