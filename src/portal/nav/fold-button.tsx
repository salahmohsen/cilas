'use client'

import { PanelLeft } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'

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
 * Folds and unfolds the sidebar. Open, it is the panel icon at the end of the
 * header, beside the area menu. Folded, the same button covers the mark and
 * shows the panel icon while the pointer or the keyboard is on it. A strip
 * along the rail edge toggles too; a click toggles, a drag of either moves the
 * edge. The strip is for pointers only, so a keyboard and a screen reader meet one button.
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
          <PanelLeft className={styles.foldIcon} size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </Tooltip>
    </>
  )
}
