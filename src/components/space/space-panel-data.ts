import { createTranslator } from 'next-intl'
import type { ComponentProps } from 'react'
import type { Payload } from 'payload'

import type { Locale } from '@/i18n/routing'
import { aiButtonsOn, hasAiButtons } from '@/lib/ai-buttons'
import { lineOf } from '@/lib/course-language'
import { plainRichText } from '@/lib/plain-rich-text'
import type { SpaceLanding } from '@/lib/spaces-data'
import type { SpacesSettings } from '@/lib/spaces'
import type { Course, Space, User } from '@/payload-types'

import type { SpaceSettings } from './space-settings'

/** What a space's About text is made of: the moderator's own, else the course's description, else `fallback`. */
export type SpaceAboutText = {
  custom: string
  description: Course['description'] | undefined
  fallback: string
}

export const spaceAboutText = async (
  payload: Payload,
  user: User,
  { space, course, programme }: SpaceLanding,
  locale: Locale,
): Promise<SpaceAboutText> => {
  const [custom, { default: messages }] = await Promise.all([
    // Each language keeps its own text, so an empty one shows the default, not the other language's.
    payload
      .findByID({
        collection: 'spaces',
        id: space.id,
        user,
        depth: 0,
        locale,
        fallbackLocale: false,
        overrideAccess: false,
        select: { about: true },
      })
      .then((row) => row.about ?? '')
      .catch(() => ''),
    import(`../../../messages/${locale}.json`),
  ])
  const t = createTranslator({ locale, messages: messages as Messages, namespace: 'Spaces' })
  const fallback =
    lineOf(course?.description) ||
    course?.subtitle ||
    programme?.tagline ||
    (space.kind === 'community'
      ? t(
          space.audience === 'fellows'
            ? 'communityAboutFellows'
            : space.audience === 'admins'
              ? 'communityAboutAdmins'
              : 'communityAbout',
        )
      : '')
  return { custom, description: plainRichText(course?.description), fallback }
}

type Messages = typeof import('../../../messages/en.json')

/** The space settings form's starting values. Only a moderator may be given them. */
export type SpaceSettingsData = Omit<
  ComponentProps<typeof SpaceSettings>,
  'open' | 'onOpenChange' | 'onCloseAutoFocus' | 'save'
>

export const spaceSettingsData = ({
  space,
  site,
  archived,
  about,
  rules,
}: {
  space: Space
  site: SpacesSettings
  archived: boolean
  about: SpaceAboutText
  rules: { custom: string; fallback: string }
}): SpaceSettingsData => ({
  space: space.id,
  posting: space.posting ?? 'open',
  events: space.events ?? 'members',
  archived,
  about: about.custom,
  aboutDefault: about.fallback,
  rules: rules.custom,
  rulesDefault: rules.fallback,
  aiButtons: hasAiButtons(space)
    ? { space: aiButtonsOn(space), site: aiButtonsOn(site) }
    : undefined,
})
