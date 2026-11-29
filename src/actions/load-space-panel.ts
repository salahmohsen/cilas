'use server'

import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import * as z from 'zod'

import {
  spaceAboutText,
  spaceSettingsData,
  type SpaceAboutText,
  type SpaceSettingsData,
} from '@/components/space/space-panel-data'
import { localeOf, type Locale } from '@/i18n/routing'
import { currentReader } from '@/lib/reader'
import { resolveRichTextReferences } from '@/lib/resolve-rich-text-references'
import type { RichTextReferences } from '@/lib/rich-text-references'
import type { NoticePart } from '@/lib/space-consent'
import { SPACE_PANELS, type SpacePanel } from '@/lib/space-menu'
import { membership, spacesSettings } from '@/lib/spaces'
import {
  archiveState,
  coursePlace,
  memberState,
  participation,
  spaceLandingById,
  spaceNotice,
  type CoursePlace,
  type MemberState,
  type Participation,
  type SpaceLanding,
} from '@/lib/spaces-data'
import type { User } from '@/payload-types'

export type SpacePanelData =
  | {
      panel: 'about'
      about: SpaceAboutText
      /** Where the About text's links go, resolved with the reader's own access. */
      references: RichTextReferences
      posting: string
      notice: NoticePart[]
      digest: MemberState['digest']
      place: CoursePlace | null
    }
  | { panel: 'participation'; numbers: Participation; now: string }
  | { panel: 'settings'; settings: SpaceSettingsData }

export type SpacePanelResult =
  | { ok: true; data: SpacePanelData }
  /** `refused`: no such space for this reader, or a panel that is not theirs. */
  | { ok: false; error: 'unauthenticated' | 'refused' | 'failed' }

type Opened = {
  payload: Payload
  user: User
  landing: SpaceLanding
  moderator: boolean
  locale: Locale
}

/** Each panel's one read. Null refuses it. */
const READS: Record<SpacePanel, (opened: Opened) => Promise<SpacePanelData | null>> = {
  about: async ({ payload, user, landing, locale }) => {
    const [about, rules, state, place] = await Promise.all([
      spaceAboutText(payload, user, landing, locale),
      spaceNotice(payload, landing.space.id, locale),
      memberState(payload, user, landing.space.id),
      landing.course ? coursePlace(payload, user, landing.course, locale) : null,
    ])
    return {
      panel: 'about',
      about,
      references: await resolveRichTextReferences(payload, about.description, { locale, user }),
      posting: landing.space.posting ?? 'open',
      notice: rules.parts,
      digest: state.digest,
      place,
    }
  },
  // WARNING: `participation` overrides access, so the moderator check in front of it is its only guard.
  participation: async ({ payload, landing, moderator }) =>
    moderator
      ? {
          panel: 'participation',
          numbers: await participation(payload, landing.space),
          now: new Date().toISOString(),
        }
      : null,
  settings: async ({ payload, user, landing, moderator, locale }) => {
    if (!moderator) return null
    const [about, rules, site, { archived }] = await Promise.all([
      spaceAboutText(payload, user, landing, locale),
      spaceNotice(payload, landing.space.id, locale),
      spacesSettings(payload),
      archiveState(payload, landing.space),
    ])
    return {
      panel: 'settings',
      settings: spaceSettingsData({ space: landing.space, site, archived, about, rules }),
    }
  },
}

const asked = z.object({ space: z.number().int().positive(), panel: z.enum(SPACE_PANELS) })

/**
 * One panel of a space, for a menu on a page other than the space's own. The
 * space page's gate decides who reads it. It records no visit, so unread
 * counts stay.
 */
export async function loadSpacePanel(
  space: number,
  panel: SpacePanel,
  locale = 'en',
): Promise<SpacePanelResult> {
  const user = await currentReader()
  if (!user || user.collection !== 'users') return { ok: false, error: 'unauthenticated' }
  if (!asked.safeParse({ space, panel }).success) return { ok: false, error: 'refused' }
  try {
    const payload = await getPayload({ config })
    const lang = localeOf(locale)
    const landing = await spaceLandingById(payload, user, space, lang)
    if (!landing) return { ok: false, error: 'refused' }
    const { role } = await membership(payload, user, landing.space)
    if (role === 'none') return { ok: false, error: 'refused' }
    const data = await READS[panel]({
      payload,
      user,
      landing,
      moderator: role === 'moderator',
      locale: lang,
    })
    return data ? { ok: true, data } : { ok: false, error: 'refused' }
  } catch (error) {
    console.error('space panel failed', error)
    return { ok: false, error: 'failed' }
  }
}
