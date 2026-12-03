import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { createElement, type ReactNode } from 'react'

import { numberingSystemOf } from '@/lib/digits'
import type { ChangePart } from '@/lib/thread-parts'
import type { Actor, ChangeEvent, ReviewerEvent, StatusEvent, ThreadEvent, Viewer } from './types'

/** The words of the thread: who acted, what they did and what a save changed. */
export function useEventText(viewer: Viewer, now: string) {
  const t = useTranslations('Portal.oneInbox')
  const format = useFormatter()
  const numberingSystem = numberingSystemOf(useLocale())

  const isSelf = (actor: Actor) => actor.id === viewer.id
  const name = (actor: Actor) => (isSelf(actor) ? t('you') : actor.name)

  /** One part's summary, such as "Title changed". */
  const partSummary = (part: ChangePart, textPlaces: number): string => {
    switch (part.op) {
      case 'submission':
        return [
          t('summary.submission'),
          part.words === undefined ? null : t('summary.words', { n: part.words }),
          part.requestedTier
            ? t('summary.asksTier', { tier: t(`tier.${part.requestedTier}`) })
            : null,
        ]
          .filter(Boolean)
          .join(' · ')
      case 'text':
        return t('summary.text', { n: textPlaces })
      case 'sessions':
        return part.allNew
          ? t('summary.sessionsNew', { n: part.items.length })
          : t('summary.sessions', {
              n: part.items.filter((item) => item.change !== 'kept').length,
            })
      case 'reading':
        return part.allNew
          ? t('summary.readingNew', { n: part.items.length })
          : t('summary.reading', {
              n: part.items.filter((item) => item.change !== 'kept').length,
            })
      case 'people':
        return part.role === 'fellows' && part.added.length > 0
          ? t('summary.fellows', { n: part.added.length })
          : t('summary.people')
      case 'order':
        return part.allNew ? t('summary.orderNew', { n: part.items.length }) : t('summary.order')
      default:
        return t(`summary.${part.op}`)
    }
  }

  /** All parts of one save on one line; the changed paragraphs count as one entry. */
  const summary = (parts: readonly ChangePart[]) => {
    const places = parts.filter((part) => part.op === 'text').length
    const firstText = parts.findIndex((part) => part.op === 'text')
    return parts
      .filter((part, index) => part.op !== 'text' || index === firstText)
      .map((part) => partSummary(part, places))
      .join(' · ')
  }

  const verbOf = (event: ChangeEvent | StatusEvent | ReviewerEvent) => {
    const values = { self: String(isSelf(event.actor)), name: name(event.actor) }
    if (event.kind === 'reviewer') {
      const reviewer = { ...values, reviewer: event.reviewer.name }
      if (event.move === 'assigned')
        return { key: 'verb.reviewerAssigned' as const, values: reviewer }
      if (event.move === 'unassigned') {
        return { key: 'verb.reviewerUnassigned' as const, values: reviewer }
      }
      return {
        key: 'verb.initialApproved' as const,
        values: { ...values, version: event.version ?? 0 },
      }
    }
    if (event.kind === 'status') {
      if (event.status !== 'published') return { key: `verb.${event.status}` as const, values }
      if (event.tier && event.cycle) {
        return {
          key: 'verb.publishedAsCycle' as const,
          values: { ...values, tier: t(`tier.${event.tier}`), cycle: event.cycle },
        }
      }
      return event.tier
        ? {
            key: 'verb.publishedAs' as const,
            values: { ...values, tier: t(`tier.${event.tier}`) },
          }
        : { key: 'verb.published' as const, values }
    }
    if (event.source === 'removal-request') return { key: 'verb.removalAsked' as const, values }
    if (event.source === 'dashboard-edit') return { key: 'verb.edited' as const, values }
    return event.parts.some((part) => part.op === 'submission')
      ? { key: 'verb.submitted' as const, values }
      : { key: 'verb.version' as const, values: { ...values, version: event.version ?? 1 } }
  }

  /** "You sent version 2", with the name marked. */
  const sentence = (event: ChangeEvent | StatusEvent | ReviewerEvent): ReactNode => {
    const { key, values } = verbOf(event)
    return t.rich(key, {
      ...values,
      who: (chunks) => createElement('b', null, createElement('bdi', null, chunks)),
    })
  }

  /** The same sentence as plain text. */
  const plainSentence = (event: ChangeEvent | StatusEvent | ReviewerEvent): string => {
    const { key, values } = verbOf(event)
    return t.markup(key, { ...values, who: (chunks) => chunks })
  }

  /**
   * The latest thing that happened, on one line, for a list row. The line does
   * not repeat `shownName`, which the row already writes above it.
   */
  const preview = (event: ThreadEvent, shownName?: string): string => {
    const repeats = !isSelf(event.actor) && event.actor.name === shownName
    if (event.kind === 'message') {
      const internal = event.visibility === 'internal'
      if (repeats) return internal ? t('internalPreviewBare', { body: event.body }) : event.body
      return t.markup(internal ? 'internalPreview' : 'messagePreview', {
        name: name(event.actor),
        body: event.body,
        who: (chunks) => chunks,
      })
    }
    if (!repeats) return plainSentence(event)
    const { key, values } = verbOf(event)
    const bare = t.markup(key, { ...values, who: () => '' }).trim()
    return bare.charAt(0).toLocaleUpperCase() + bare.slice(1)
  }

  const ago = (at: string) =>
    format.relativeTime(new Date(at), { now: new Date(now), style: 'short', numberingSystem })

  /** The age in the fewest letters, such as "20h". */
  const shortAge = (at: string) => {
    const minutes = Math.floor((Date.parse(now) - Date.parse(at)) / 60_000)
    if (minutes < 1) return t('age.now')
    if (minutes < 60) return t('age.minutes', { n: minutes })
    if (minutes < 1440) return t('age.hours', { n: Math.floor(minutes / 60) })
    return t('age.days', { n: Math.floor(minutes / 1440) })
  }

  /** The day of a decision. */
  const day = (at: string) =>
    format.dateTime(new Date(at), { dateStyle: 'medium', numberingSystem })

  /** The day and the time of an event, in full. */
  const fullTime = (at: string) =>
    format.dateTime(new Date(at), { dateStyle: 'medium', timeStyle: 'short', numberingSystem })

  return { isSelf, name, summary, sentence, plainSentence, preview, ago, shortAge, day, fullTime }
}

export type EventText = ReturnType<typeof useEventText>
