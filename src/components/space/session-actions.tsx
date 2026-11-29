'use client'

import { MessagesSquare, Pencil } from 'lucide-react'
import { useLocale, useMessages, useTranslations } from 'next-intl'
import { useCallback, useRef, useState, useMemo } from 'react'

import { Alert } from '@/components/arc/alert/alert'
import type { CalendarAction } from '@/components/calendar/ui/block-details'
import { ItemActions } from '@/components/calendar/ui/item-actions'
import { localeOf } from '@/i18n/routing'
import { localDigits } from '@/lib/digits'
import { preloadable } from '@/lib/preloadable'

import { useScheduleLabels } from './schedule-calendar'
import { scheduleSaveText, type ScheduleSaveMessages } from './schedule-save-text'
import { sessionPostsHref, useSessionName } from './session-chip'
import { useScheduleOffer } from './use-schedule-save'
import { useSessionCancellation } from './use-session-cancellation'

const ConfirmDialog = preloadable(() =>
  import('@/components/confirm-dialog').then((m) => m.ConfirmDialog),
)

export type ActionSession = {
  id: string
  courseId: string
  /** With `title`, names the group of actions. */
  number: number
  title: string | null | undefined
  cancelled: boolean
  /** The sessions collection's own access: the course's fellows and admins. */
  canEdit: boolean
  /** The course space's page, where the posts about the session are listed; null when the reader may not read it. */
  spaceHref: string | null
  /** How many posts are about the session, when the host counted them. */
  posts?: number
}

/**
 * What a reader can do with one session, for the session drawer and a syllabus
 * row alike: Edit, View posts and, in the overflow menu, Cancel or Restore.
 * Cancel asks first. A change then offers an announcement.
 */
export function useSessionActions({
  session,
  onEdit,
  onPreloadEdit,
  onChanged,
}: {
  /** The session, or null while it is not read yet. */
  session: ActionSession | null
  onEdit: () => void
  onPreloadEdit: () => void
  /** A cancel or restore was saved. */
  onChanged: () => void
}) {
  const t = useTranslations('SpacePost')
  const te = useTranslations('SessionEdit')
  const tc = useTranslations('CalendarUi')
  const { titleOf } = useSessionName()
  const locale = useLocale()
  const language = localeOf(locale)
  const messages = useMessages()
  const labels = useScheduleLabels()
  const text = useMemo(
    // The site's provider holds every message, these among them.
    () => scheduleSaveText(language, messages as ScheduleSaveMessages, labels),
    [language, messages, labels],
  )
  const offering = useScheduleOffer({
    courseId: session?.courseId ?? '',
    locale,
    language,
    text,
  })
  const cancellation = useSessionCancellation({ locale, text, offer: offering.offer })
  /** The id of the session the reader is asked about cancelling. */
  const [askingAbout, setAskingAbout] = useState<string | null>(null)
  const asking = askingAbout !== null && askingAbout === session?.id
  const dropQuestion = useCallback(() => setAskingAbout(null), [])
  const group = useRef<HTMLElement>(null)
  const segment = (key: string) => group.current?.querySelector<HTMLElement>(`[data-key="${key}"]`)
  /** The overflow segment, where focus goes back from the menu's question. */
  const more = () => segment('button-group-menu') ?? null

  const setCancelled = async (cancelled: boolean) => {
    if (!session) return
    const saved = await cancellation.run(
      { id: session.id, courseId: session.courseId, cancelled },
      more,
    )
    if (saved) onChanged()
  }

  const actions: CalendarAction[] = session
    ? [
        ...(session.canEdit
          ? [
              {
                id: 'edit',
                label: te('edit'),
                icon: <Pencil aria-hidden size={16} />,
                preload: () => {
                  onPreloadEdit()
                  offering.preload()
                },
                run: onEdit,
              },
            ]
          : []),
        ...(session.spaceHref
          ? [
              {
                id: 'posts',
                label: session.posts
                  ? `${t('sessionDrawerViewPosts')} (${localDigits(session.posts, language)})`
                  : t('sessionDrawerViewPosts'),
                icon: <MessagesSquare aria-hidden size={16} />,
                href: sessionPostsHref(session.spaceHref, session.id),
              },
            ]
          : []),
        ...(session.canEdit
          ? [
              session.cancelled
                ? {
                    id: 'restore',
                    label: te('restoreSession'),
                    menu: true as const,
                    run: () => void setCancelled(false),
                  }
                : {
                    id: 'cancel',
                    label: te('cancelSession'),
                    menu: true as const,
                    danger: true,
                    preload: ConfirmDialog.preload,
                    run: () => setAskingAbout(session.id),
                  },
            ]
          : []),
      ]
    : []

  return {
    text,
    offering,
    dropQuestion,
    /** The Edit segment, where focus goes back from the form. */
    editSegment: () => segment('edit') ?? null,
    bar: (className: string) =>
      session && actions.length ? (
        <footer ref={group} className={className}>
          <ItemActions
            label={titleOf({ n: session.number, title: session.title ?? null })}
            menuLabel={tc('moreActions')}
            actions={actions}
            onRun={(action) => action.run?.(session.id, null)}
          />
        </footer>
      ) : null,
    alerts: (
      <>
        {offering.failed ? <Alert tone="danger" title={text.offerFailed} /> : null}
        {cancellation.error ? <Alert tone="danger" title={cancellation.error} /> : null}
      </>
    ),
    dialogs: (
      <>
        {asking ? (
          <ConfirmDialog
            title={te('cancelSessionTitle')}
            safe={te('keepSession')}
            danger={te('cancelSession')}
            closeLabel={te('cancelSessionClose')}
            onSafe={dropQuestion}
            onDanger={() => {
              dropQuestion()
              void setCancelled(true)
            }}
            returnFocus={() => more()?.focus()}
          />
        ) : null}
        {offering.dialog}
      </>
    ),
  }
}
