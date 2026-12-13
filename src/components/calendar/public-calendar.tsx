'use client'

import { Pencil } from 'lucide-react'
import { useLocale, useMessages, useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, useTransition, type ReactNode } from 'react'

import { Alert } from '@/components/arc/alert/alert'
import { Button } from '@/components/arc/button/button'
import { leave } from '@/lib/leave-guard'
import { Calendar } from '@/components/calendar/ui/calendar'
import type { CalendarView } from '@/components/calendar/ui/calendar-views'
import { useCalendarLabels } from '@/components/calendar/ui/use-calendar-labels'
import { scheduleSaveText, type ScheduleSaveMessages } from '@/components/space/schedule-save-text'
import { useScheduleOffer } from '@/components/space/use-schedule-save'
import { useSessionCancellation } from '@/components/space/use-session-cancellation'
import { Link } from '@/i18n/navigation'
import type { CalendarItem, CalendarTone } from '@/lib/calendar-items'

import { mergePublicEditItems } from './public-items'

import { usePublicCalendarAccess } from './use-public-calendar-access'
import { PublicCalendarEditor } from './public-calendar-editor'
import { CalendarFeed, CalendarJump } from './calendar-tools'
import { calendarQuery, holds, readCalendarUrl, viewDays, type DayRange } from './calendar-url'

import styles from './public-calendar.module.css'

type Props = {
  access?:
    | { mode: 'view'; canEdit: boolean }
    | { mode: 'edit'; canEdit: true; parent: { kind: string; id: string }; items: CalendarItem[] }
  /** The items of the days loaded, `range`. */
  items: CalendarItem[]
  range: DayRange
  /** Today in Cairo, as the server saw it, so the first render matches. */
  today: string
  /**
   * Each kind's name in the legend ("Thematic course"), its link's label ("View course"), and
   * `swatch` when the kind is not a colour: its legend swatch takes that tone instead of the one
   * its items share (the tower's Your courses and Other courses, whose blocks take their type's ink).
   */
  kinds: Record<string, { name: string; open: string; swatch?: CalendarTone }>
  /** The months that have something, `YYYY-MM`, oldest first: the way out of an empty view. */
  months: string[]
  /** The page's path without its locale, such as `/calendar`: every URL the calendar writes starts with it. */
  path: string
  /** No Edit button and no Cancel session: the calendar only shows. */
  readOnly?: boolean
  /** Legend kinds that start off; read once. */
  defaultHiddenKinds?: readonly string[]
  /** Draws the title row in place of the page's own, for a page with its own header. */
  header?: (parts: { title: string; feed: ReactNode }) => ReactNode
}

type Labels = ReturnType<typeof useCalendarLabels>

/** Cancels a session, or restores it; true once it changed. `returnTo` takes focus back after the offer. */
type Cancel = (
  session: { id: string; courseId: string; cancelled: boolean },
  returnTo: () => HTMLElement | null,
) => Promise<boolean>

const monthOfDay = (day: string) => day.slice(0, 7)

/** Fired after the page writes its own URL, so the URL it reads is never behind. */
const PUSHED = 'calendar:pushed'

const onHistory = (change: () => void) => {
  window.addEventListener('popstate', change)
  window.addEventListener(PUSHED, change)
  return () => {
    window.removeEventListener('popstate', change)
    window.removeEventListener(PUSHED, change)
  }
}

/**
 * The calendar of the site and of the tower: its view and day live in the
 * URL, the month and year jump sits in its toolbar and the colour key in a
 * strip under it, edge to edge (`data-calendar-frame`). A move within the
 * days loaded only writes the URL; a move past them asks the server for the
 * days around the new place. A read-only calendar never mounts the hooks
 * that change a session.
 */
export function PublicCalendar(props: Props) {
  const labels = usePublicLabels(props.kinds, props.access?.mode === 'edit')
  return props.readOnly ? (
    <CalendarBody {...props} labels={labels} />
  ) : (
    <EditableCalendar {...props} labels={labels} />
  )
}

function usePublicLabels(kinds: Props['kinds'], editing: boolean) {
  const ta = useTranslations('CalendarAdmin')
  const kind = useCallback((value: string) => kinds[value]?.name ?? value, [kinds])
  const menu = useMemo(
    () =>
      editing
        ? {
            addNextDay: ta('addMeeting'),
            copyNextWeek: ta('newSessionNextWeek'),
            deleteBlock: ta('deleteMeeting'),
            addedNextDay: (day: string) => ta('addedMeeting', { day }),
            copiedNextWeek: (day: string) => ta('madeSessionNextWeek', { day }),
          }
        : undefined,
    [editing, ta],
  )
  return useCalendarLabels({ kind, newItem: '', menu })
}

/** The calendar with Cancel session and its announcement offer. */
function EditableCalendar(props: Props & { labels: Labels }) {
  const messages = useMessages()
  const locale = useLocale()
  const text = useMemo(
    () => scheduleSaveText(locale, messages as ScheduleSaveMessages, props.labels),
    [locale, messages, props.labels],
  )
  const offering = useScheduleOffer({
    locale,
    language: locale === 'ar' ? 'ar' : 'en',
    text,
  })
  const cancellation = useSessionCancellation({ locale, text, offer: offering.offer })
  return (
    <CalendarBody
      {...props}
      cancel={cancellation.run}
      notices={
        <>
          {cancellation.error ? <Alert tone="danger" title={cancellation.error} /> : null}
          {offering.failed ? <Alert tone="danger" title={text.offerFailed} /> : null}
        </>
      }
      dialog={offering.dialog}
    />
  )
}

function CalendarBody({
  items,
  range,
  today,
  kinds,
  months,
  path,
  readOnly,
  defaultHiddenKinds,
  access,
  header,
  labels,
  cancel,
  notices,
  dialog,
}: Props & { labels: Labels; cancel?: Cancel; notices?: ReactNode; dialog?: ReactNode }) {
  const t = useTranslations('Calendar')
  const te = useTranslations('SessionEdit')
  const editing = access?.mode === 'edit'
  const locale = useLocale()
  const viewer = usePublicCalendarAccess(
    [...items, ...(access?.mode === 'edit' ? access.items : [])].flatMap(
      (item) => item.parentId ?? [],
    ),
    locale,
  )
  const router = useRouter()
  const params = useSearchParams()
  const [, startTransition] = useTransition()
  // Next's URL comes with the page it loaded, so it always matches `range`.
  // A write of the page's own or a quick Back moves the window first: the
  // window leads until Next has the URL too. The window never leads a page
  // Next loads, as Next writes the window only after that page shows.
  const committed = `?${params.toString()}`
  const [moved, setMoved] = useState<string | null>(null)
  const [seen, setSeen] = useState(committed)
  if (seen !== committed) {
    setSeen(committed)
    setMoved(null)
  }
  useEffect(() => onHistory(() => setMoved(window.location.search)), [])
  const query = new URLSearchParams(moved ?? committed)
  const { view, day } = readCalendarUrl({ view: query.get('view'), date: query.get('date') }, today)

  const load = useCallback(
    (to: CalendarView, at: string, replace = false) =>
      startTransition(() =>
        router[replace ? 'replace' : 'push'](
          `/${locale}${path}${calendarQuery(to, at)}${editing ? '&edit=1' : ''}`,
          {
            scroll: false,
          },
        ),
      ),
    [router, locale, path, editing],
  )

  // Back or forward to a place the page did not load (a rare history entry): load it.
  useEffect(() => {
    if (!holds(range, view, day)) load(view, day, true)
  }, [range, view, day, load])

  const navigate = (to: CalendarView, at: string) => {
    if (!holds(range, to, at)) return leave(() => load(to, at))
    // A day chosen in the month is not a new place: Back leaves the month, not each day.
    const sameMonth = to === 'month' && view === 'month' && monthOfDay(at) === monthOfDay(day)
    window.history[sameMonth ? 'replaceState' : 'pushState'](
      null,
      '',
      `${calendarQuery(to, at)}${editing ? '&edit=1' : ''}`,
    )
    window.dispatchEvent(new Event(PUSHED))
  }

  // An empty month points to the nearest month that has something.
  const days = viewDays(view, day)
  const empty =
    view === 'month' &&
    !items.some((item) =>
      item.blocks.some((block) => block.date >= days.from && block.date <= days.to),
    )
  const next = months.find((month) => month > monthOfDay(day))
  const last = months.findLast((month) => month < monthOfDay(day))
  const nearest = empty ? (next ?? last) : undefined
  const monthName = (month: string) =>
    new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${month}-01T00:00:00Z`),
    )

  const jump = (
    <CalendarJump
      day={day}
      years={[
        ...new Set([...months, monthOfDay(today)].map((month) => Number(month.slice(0, 4)))),
      ].toSorted()}
      onJump={(at) => leave(() => load(view, at))}
    />
  )
  const feed = (
    <>
      <div className="sm:hidden">
        <CalendarFeed feedPath={`/${locale}/calendar.ics`} iconOnly />
      </div>
      <div className="hidden sm:block">
        <CalendarFeed feedPath={`/${locale}/calendar.ics`} />
      </div>
    </>
  )

  return (
    <div className={styles.frame} data-calendar-frame="">
      {/* On a phone the feed is an icon beside the title. */}
      {header ? (
        header({ title: t('title'), feed })
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="me-auto text-2xl font-medium">{t('title')}</h1>
          {feed}
        </div>
      )}

      {notices}

      {nearest && !editing ? (
        <p className="text-sm text-(--text-secondary)">
          {t('empty')}{' '}
          <Link
            className="underline underline-offset-4"
            href={`${path}${calendarQuery('month', `${nearest}-01`)}`}
            scroll={false}
          >
            {t(next ? 'nextOn' : 'lastOn', { date: monthName(nearest) })}
          </Link>
        </p>
      ) : null}

      {access?.mode === 'edit' ? (
        <PublicCalendarEditor
          key={`${range.from}/${range.to}`}
          items={mergePublicEditItems(access.items, items)}
          parent={access.parent}
          labels={labels}
          day={day}
          view={view}
          onNavigate={navigate}
          heading={jump}
          spaces={viewer.spaces}
          onDone={() =>
            router.push(`/${locale}${path}${calendarQuery(view, day)}`, { scroll: false })
          }
        />
      ) : (
        <Calendar
          mode="view"
          action={
            viewer.canEdit && !readOnly ? (
              <Button
                type="button"
                size="sm"
                aria-label={t('edit')}
                onClick={() =>
                  router.push(`/${locale}${path}${calendarQuery(view, day)}&edit=1`, {
                    scroll: false,
                  })
                }
              >
                <Pencil aria-hidden size={14} />
                <span className="hidden sm:inline">{t('edit')}</span>
              </Button>
            ) : undefined
          }
          items={items}
          labels={labels}
          locale={locale}
          view={view}
          day={day}
          today={today}
          panelOpenInMonth
          defaultHiddenKinds={defaultHiddenKinds}
          heading={jump}
          legendPlacement="bar"
          swatchOf={(kind) => kinds[kind]?.swatch}
          onNavigate={navigate}
          onOpen={(id) => {
            const href = items.find((item) => item.id === id)?.href
            if (href) router.push(href)
          }}
          actionsOf={({ href, kind, parentId, sessionId, cancelled }) => {
            const open = kinds[kind]?.open
            if (!href || !open) return []
            const mayCancel = Boolean(
              cancel && sessionId && parentId && viewer.editable.includes(parentId),
            )
            return [
              { id: 'open', label: open, href },
              ...(parentId && viewer.spaces[parentId]
                ? [{ id: 'space', label: t('goToSpace'), href: viewer.spaces[parentId]! }]
                : []),
              ...(mayCancel
                ? [
                    {
                      id: 'cancel',
                      label: cancelled ? te('restoreSession') : te('cancelSession'),
                      menu: true as const,
                      danger: !cancelled,
                      ...(cancelled
                        ? {}
                        : {
                            confirm: { title: te('cancelSessionTitle'), keep: te('keepSession') },
                          }),
                      run: () =>
                        void cancel!(
                          { id: sessionId!, courseId: parentId!, cancelled: !cancelled },
                          () => document.querySelector<HTMLElement>('[data-panel-heading]'),
                        ).then((done) => done && router.refresh()),
                    },
                  ]
                : []),
            ]
          }}
        />
      )}
      {dialog}
    </div>
  )
}
