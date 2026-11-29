'use client'

import {
  ArrowUpRight,
  BookOpen,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  Info,
  Settings,
  Sparkles,
} from 'lucide-react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { useRef, useState, type ComponentProps, type ReactNode } from 'react'

import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { DropdownMenu, type DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import coverStyles from '@/components/cover.module.css'
import { useStudyPartners } from '@/components/study-with-ai'
import { isRtl } from '@/i18n/routing'
import type { Participation } from '@/lib/spaces-data'
import { useNarrow } from '@/lib/use-narrow'

import { ParticipationDialog } from './participation-dialog'
import { SpaceSettings } from './space-settings'
import { SheetMenu } from './space-sheet-menu'
import styles from './space.module.css'

type Panel = 'about' | 'participation' | 'settings'
export type SettingsProps = Omit<
  ComponentProps<typeof SpaceSettings>,
  'open' | 'onOpenChange' | 'onCloseAutoFocus'
>

/**
 * The space's one menu: About, the moderators' participation and settings, the
 * course page, and the study partners in a submenu. A phone shows the same
 * entries in a sheet. A panel opens once the menu is gone, and closing it
 * returns focus to the menu button.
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
  const tp = useTranslations('Participation')
  const locale = useLocale()
  const narrow = useNarrow()
  const partners = useStudyPartners('course', studyPath ?? '')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [sheet, setSheet] = useState(false)
  const asked = useRef<Panel | null>(null)
  const button = useRef<HTMLButtonElement>(null)

  const ask = (next: Panel) => () => {
    asked.current = next
  }
  const change = (name: Panel) => (open: boolean) => setPanel(open ? name : null)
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

  const entries: DropdownItem[] = [
    { label: t('about'), icon: <Info size={17} />, onSelect: ask('about') },
    ...(participation
      ? [{ label: tp('title'), icon: <ChartColumn size={17} />, onSelect: ask('participation') }]
      : []),
    ...(settings
      ? [
          {
            label: t('settingsForModerator'),
            icon: <Settings size={17} />,
            onSelect: ask('settings'),
          },
        ]
      : []),
    ...(coursePage
      ? [
          {
            label: t('coursePage'),
            icon: <BookOpen size={17} />,
            render: <Link href={coursePage} />,
          },
        ]
      : []),
    ...(studyPath
      ? [
          {
            label: t('studyPartner'),
            icon: <Sparkles size={17} />,
            separatorBefore: true,
            hint: t('studyPartnerHint'),
            items: partners.map((partner) => ({
              label: partner.label,
              icon: partner.icon,
              trailing: <ArrowUpRight size={14} />,
              onSelect: partner.open,
            })),
          },
        ]
      : []),
  ]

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
      <BottomSheet
        title={t('about')}
        detents={[0.6, 0.92]}
        open={panel === 'about'}
        onOpenChange={change('about')}
        onCloseAutoFocus={focusButton}
      >
        <div className={styles.column}>{rail}</div>
      </BottomSheet>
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
