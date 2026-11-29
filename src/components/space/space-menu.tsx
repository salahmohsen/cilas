'use client'

import { ChevronLeft, ChevronRight, Ellipsis } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useRef, useState, type ComponentProps, type ReactNode } from 'react'

import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import coverStyles from '@/components/cover.module.css'
import { isRtl } from '@/i18n/routing'
import type { SpacePanel } from '@/lib/space-menu'
import type { Participation } from '@/lib/spaces-data'
import { useNarrow } from '@/lib/use-narrow'

import { AboutSheet } from './about-sheet'
import { ParticipationDialog } from './participation-dialog'
import { useSpaceMenuEntries } from './space-menu-entries'
import { SpaceSettings } from './space-settings'
import { SheetMenu } from './space-sheet-menu'
import { useSheetNames } from './use-sheet-labels'
import styles from './space.module.css'

export type SettingsProps = Omit<
  ComponentProps<typeof SpaceSettings>,
  'open' | 'onOpenChange' | 'onCloseAutoFocus'
>

/**
 * The space's one menu (`useSpaceMenuEntries`). A phone shows the same entries
 * in a sheet. A panel opens once the menu is gone, and closing it returns focus
 * to the menu button.
 */
export function SpaceMenu({
  coursePage,
  studyPath,
  rail,
  participation,
  now,
  settings,
}: {
  coursePage: string | null
  /** The course page the study partners read, or null when the space has no AI buttons. */
  studyPath: string | null
  rail: ReactNode
  participation: Participation | null
  now: string
  settings: SettingsProps | null
}) {
  const t = useTranslations('Spaces')
  const locale = useLocale()
  const narrow = useNarrow()
  const sheetNames = useSheetNames()
  const [panel, setPanel] = useState<SpacePanel | null>(null)
  const [sheet, setSheet] = useState(false)
  const asked = useRef<SpacePanel | null>(null)
  const button = useRef<HTMLButtonElement>(null)

  const ask = (next: SpacePanel) => () => {
    asked.current = next
  }
  const change = (name: SpacePanel) => (open: boolean) => setPanel(open ? name : null)
  /** Neither a panel nor the phone's sheet has a trigger of its own, so focus comes back to the menu button. */
  const focusButton = (event: Event) => {
    event.preventDefault()
    button.current?.focus()
  }
  const openAsked = (event: Event) => {
    if (!asked.current) return focusButton(event)
    event.preventDefault()
    setPanel(asked.current)
    asked.current = null
  }

  const entries = useSpaceMenuEntries({
    moderator: Boolean(participation && settings),
    coursePage,
    studyPath,
    panel: (name) => ({ onSelect: ask(name) }),
  })

  const className = `${styles.headMenu} ${coverStyles.glass}`
  const glyph = <Ellipsis size={20} aria-hidden="true" />

  return (
    <>
      {narrow ? (
        <>
          <button
            ref={button}
            type="button"
            className={className}
            aria-label={t('menu')}
            aria-haspopup="dialog"
            aria-expanded={sheet}
            onClick={() => setSheet(true)}
          >
            {glyph}
          </button>
          <BottomSheet
            title={t('menu')}
            {...sheetNames}
            fit
            open={sheet}
            onOpenChange={setSheet}
            onCloseAutoFocus={openAsked}
          >
            <SheetMenu
              entries={entries}
              onDone={() => setSheet(false)}
              back={<ChevronLeft size={18} aria-hidden="true" className={styles.sheetChevron} />}
              forward={
                <ChevronRight size={18} aria-hidden="true" className={styles.sheetChevron} />
              }
            />
          </BottomSheet>
        </>
      ) : (
        <DropdownMenu
          label={t('menu')}
          dir={isRtl(locale) ? 'rtl' : 'ltr'}
          items={entries}
          onCloseAutoFocus={openAsked}
          trigger={
            <button ref={button} type="button" className={className} aria-label={t('menu')}>
              {glyph}
            </button>
          }
        />
      )}
      <AboutSheet
        open={panel === 'about'}
        onOpenChange={change('about')}
        onCloseAutoFocus={focusButton}
      >
        {rail}
      </AboutSheet>
      {participation && (
        <ParticipationDialog
          data={participation}
          now={now}
          open={panel === 'participation'}
          onOpenChange={change('participation')}
          onCloseAutoFocus={focusButton}
        />
      )}
      {settings && (
        <SpaceSettings
          {...settings}
          open={panel === 'settings'}
          onOpenChange={change('settings')}
          onCloseAutoFocus={focusButton}
        />
      )}
    </>
  )
}
