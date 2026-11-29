'use client'

import { useLocale, useTranslations } from 'next-intl'

import { ChevronIcon } from '@/components/arc/icon-morph/icon-morph'
import { ShortcutKeys, usePlatform } from '@/components/arc/kbd/kbd'
import { Tooltip } from '@/components/arc/tooltip/tooltip'
import { isRtl } from '@/i18n/routing'

import { PORTAL_NAV_ID } from './fold'
import { FOLD_ARIA_KEYS, FOLD_SHORTCUT } from './fold-key'
import { useFold } from './fold-state'
import { useRailDrag } from './rail-drag'
import styles from './shell.module.css'

/** The fold button, where focus goes when the More sheet closes because the window grew past the phone layout. */
export const foldButton = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('[data-portal-fold]')

/**
 * The rail's own ground, 36 by 44: the first 8px cross the gap to the page, with
 * rounded joins into it, and the part over the page is 28 wide and 36 tall.
 */
const TAB_SHAPE =
  'M0 0 L8 0 A4 4 0 0 0 12 4 L32 4 A4 4 0 0 1 36 8 L36 36 A4 4 0 0 1 32 40 L12 40 A4 4 0 0 0 8 44 L0 44 Z'

/**
 * Folds and unfolds the sidebar: a tab on the rail edge, and a strip along
 * that edge. A click toggles; a drag of either moves the edge. The strip is
 * for pointers only, so a keyboard and a screen reader meet one button.
 */
export function FoldButton() {
  const t = useTranslations('Portal')
  const locale = useLocale()
  const { folded, toggle } = useFold()
  const platform = usePlatform()
  const drag = useRailDrag()
  const label = t(folded ? 'fold.unfold' : 'fold.fold')
  return (
    <>
      <div
        className={styles.railEdge}
        aria-hidden="true"
        data-portal-rail-edge
        {...drag.handlers(toggle)}
      />
      <Tooltip
        side={isRtl(locale) ? 'left' : 'right'}
        // The button's name and its aria-keyshortcuts already say both.
        describes={false}
        content={
          <span className={styles.foldTip}>
            {label} <ShortcutKeys shortcut={FOLD_SHORTCUT} size="sm" />
          </span>
        }
      >
        <button
          type="button"
          className={styles.fold}
          aria-expanded={!folded}
          aria-controls={PORTAL_NAV_ID}
          aria-keyshortcuts={FOLD_ARIA_KEYS[platform]}
          aria-label={label}
          data-portal-fold
          {...drag.handlers()}
          onClick={(event) => {
            if (!drag.endsDrag(event.detail)) toggle()
          }}
        >
          <span className={styles.foldTab}>
            <svg viewBox="0 0 36 44" width="36" height="44" aria-hidden="true">
              <path d={TAB_SHAPE} />
            </svg>
            <span className={styles.foldIcon}>
              <ChevronIcon
                pointing="right"
                state={!folded}
                size={12}
                strokeWidth={2}
                viewBox="6 6 12 12"
              />
            </span>
          </span>
        </button>
      </Tooltip>
    </>
  )
}
