'use client'

import { ArrowUpRight, BookOpen, ChartColumn, Info, Settings, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'

import type { DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import { useStudyPartners } from '@/components/study-with-ai'
import type { SpaceMenuFacts, SpacePanel } from '@/lib/space-menu'

/**
 * The one list of a space's menu: About, the moderators' participation and
 * settings, the course page, and the study partners in a submenu. The space
 * page's menu and a space tile's context menu both show it. `panel` says what
 * a panel's row does where the menu is.
 */
export function useSpaceMenuEntries({
  moderator,
  coursePage,
  studyPath,
  panel,
}: SpaceMenuFacts & {
  panel: (name: SpacePanel) => Pick<DropdownItem, 'onSelect' | 'onPreload'>
}): DropdownItem[] {
  const t = useTranslations('Spaces')
  const tp = useTranslations('Participation')
  const partners = useStudyPartners('course', studyPath ?? '')
  return [
    { label: t('about'), icon: <Info size={17} />, ...panel('about') },
    ...(moderator
      ? [
          { label: tp('title'), icon: <ChartColumn size={17} />, ...panel('participation') },
          {
            label: t('settingsForModerator'),
            icon: <Settings size={17} />,
            ...panel('settings'),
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
}
