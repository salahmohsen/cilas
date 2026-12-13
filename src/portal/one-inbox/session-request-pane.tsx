'use client'

import {
  Check,
  CircleX,
  PenLine,
  Plus,
  RotateCcw,
  Trash2,
  TriangleAlert,
  Undo2,
  X,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useId, useRef, useState } from 'react'

import { Button } from '@/components/arc/button/button'
import buttonStyles from '@/components/arc/button/button.module.css'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import { ReviewNote } from '@/components/review-note'
import { formatDay, formatTimeRange, toMinutes } from '@/components/calendar/ui/calendar-time'
import type { CalendarBlock } from '@/lib/calendar-items'
import { preloadable } from '@/lib/preloadable'
import type { ScheduleChange } from '@/lib/schedule-changes'
import { QuietTag } from '@/portal/lists/status-tags'

import type { SessionRequestEntry, SessionsRow, SessionTextChange } from './types'
import type { EventText } from './use-event-text'
import { useOverlay } from './use-overlay'
import styles from './session-request-pane.module.css'

const NoteModal = preloadable(() => import('./note-modal').then((m) => m.NoteModal))

/** The admin's two decisions on a request, and the way back from one. */
export type SessionDecisions = {
  decide: (key: string, to: 'approved' | 'declined', note?: string) => void
  undo: (key: string) => void
}

const QUIET_LINK = `${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm}`

const dateOptions = { weekday: 'short', day: 'numeric', month: 'short' } as const

/** A meeting in words: "Tue 3 Nov, 6:00 to 8:00 PM". */
function useMeetingText() {
  const locale = useLocale()
  return ({ date, start_time, end_time }: CalendarBlock) => {
    const day = formatDay(date, locale, dateOptions)
    if (!start_time) return day
    const start = toMinutes(start_time)
    return `${day} · ${formatTimeRange(start, end_time ? toMinutes(end_time) : start + 60, locale)}`
  }
}

/** One value as it is and as it will be. Each side says which it is, in words. */
function BeforeAfter({ before, after }: { before: string[]; after: string[] }) {
  const t = useTranslations('Portal.oneInbox.sessions')
  const side = (label: string, values: string[], which: 'before' | 'after') => (
    <div className={styles.side} data-side={which}>
      <span className={styles.sideLabel}>{label}</span>
      {values.length ? (
        values.map((value, index) => (
          <bdi key={index} className={styles.value}>
            {value}
          </bdi>
        ))
      ) : (
        <span className={styles.none}>{t('none')}</span>
      )}
    </div>
  )
  return (
    <div className={styles.compare}>
      {side(t('before'), before, 'before')}
      {side(t('after'), after, 'after')}
    </div>
  )
}

function Meetings({ changes }: { changes: ScheduleChange[] }) {
  const t = useTranslations('Portal.oneInbox.sessions')
  const meeting = useMeetingText()
  return changes.map((change, index) => {
    const [label, before, after] =
      change.kind === 'moved'
        ? [t('moved'), [change.from], [change.to]]
        : change.kind === 'meeting-added'
          ? [t('added'), [], [change.block]]
          : change.kind === 'meeting-removed'
            ? [t('removed'), [change.block], []]
            : change.kind === 'item-added'
              ? [t('meetings'), [], change.blocks]
              : change.kind === 'item-removed'
                ? [t('meetings'), change.blocks, []]
                : // Cancelled or restored: the meetings stay, and what changes is whether they happen.
                  [
                    t('meetings'),
                    change.kind === 'cancelled' ? change.blocks : [],
                    change.kind === 'restored' ? change.blocks : [],
                  ]
    return (
      <div key={index} className={styles.change}>
        <p className={styles.field}>{label}</p>
        <BeforeAfter before={before.map(meeting)} after={after.map(meeting)} />
      </div>
    )
  })
}

function Text({ change }: { change: SessionTextChange }) {
  const t = useTranslations('Portal.oneInbox.sessions')
  return (
    <div className={styles.change}>
      <p className={styles.field}>
        {t(`field.${change.field}`)} · {t(`language.${change.lang}`)}
      </p>
      <BeforeAfter before={change.before} after={change.after} />
    </div>
  )
}

const opOf = ({ op, meetings }: SessionRequestEntry) =>
  meetings.some(({ kind }) => kind === 'cancelled')
    ? 'cancel'
    : meetings.some(({ kind }) => kind === 'restored')
      ? 'restore'
      : op

/** Each kind of request with its icon; a delete or a cancel is the one that takes the danger tone. */
const OP_ICONS = {
  create: Plus,
  update: PenLine,
  delete: Trash2,
  cancel: CircleX,
  restore: RotateCcw,
} as const satisfies Record<ReturnType<typeof opOf>, unknown>

function Entry({ entry }: { entry: SessionRequestEntry }) {
  const t = useTranslations('Portal.oneInbox.sessions')
  const headingId = useId()
  const op = opOf(entry)
  const OpIcon = OP_ICONS[op]
  return (
    <li className={styles.entry} aria-labelledby={headingId} data-conflict={entry.conflict}>
      <div className={styles.entryHead}>
        <h3 id={headingId} className={styles.entryTitle} dir="auto">
          {entry.title}
        </h3>
        <QuietTag
          tone={op === 'delete' || op === 'cancel' ? 'danger' : 'neutral'}
          icon={<OpIcon size={12} strokeWidth={2} aria-hidden="true" />}
        >
          {t(`op.${op}`)}
        </QuietTag>
      </div>
      {entry.conflict && (
        <p className={styles.conflict}>
          <TriangleAlert size={14} aria-hidden="true" />
          {t(entry.conflict === 'changed' ? 'conflictChanged' : 'conflictDeleted')}
        </p>
      )}
      <Meetings changes={entry.meetings} />
      {entry.texts.map((change) => (
        <Text key={`${change.field}:${change.lang}`} change={change} />
      ))}
    </li>
  )
}

/**
 * One finished course's session changes: what each session was and will be, and
 * the admin's one decision on all of them. Approve is off while a session
 * changed after the request was made.
 */
export function SessionRequestPane({
  row,
  title,
  decisions,
  text,
}: {
  row: SessionsRow
  title: string
  text: EventText
  decisions: SessionDecisions | undefined
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.sessions')
  const locale = useLocale()
  const { course, state, entries, reopensAt, earlier } = row.request
  const blocked = entries.some((entry) => entry.conflict)
  const blockedId = useId()
  const earlierId = useId()
  const noteModal = useOverlay()
  const [note, setNote] = useState('')
  const approve = useRef<HTMLButtonElement>(null)
  const decline = useRef<HTMLButtonElement>(null)
  const undo = useRef<HTMLButtonElement>(null)
  // A decision and its undo each replace the pressed button, so focus goes to what took its place.
  const toUndo = () => requestAnimationFrame(() => undo.current?.focus())
  const toDecision = () =>
    requestAnimationFrame(() => (blocked ? decline : approve).current?.focus())
  return (
    <ScrollArea className={styles.scroll} fade={0} viewportTabIndex={-1} scrollLabel={title}>
      <div className={styles.pane}>
        <div className={styles.head}>
          <p className={styles.intro}>{state === 'waiting' ? t('intro') : t(`decided.${state}`)}</p>
          <a className={QUIET_LINK} href={course.dashboard}>
            {t('openCourse')}
          </a>
        </div>
        {row.request.note && (
          <p className={styles.note}>
            <span className={styles.sideLabel}>{t('note')}</span>
            <bdi>{row.request.note}</bdi>
          </p>
        )}
        {state === 'waiting' && reopensAt && (
          <ReviewNote tone="info">
            {t('reopens', {
              day: formatDay(reopensAt, locale, { day: 'numeric', month: 'long', year: 'numeric' }),
            })}
          </ReviewNote>
        )}

        {state === 'waiting' && decisions && (
          <div className={styles.decide}>
            {blocked && (
              <p id={blockedId} className={styles.conflict}>
                <TriangleAlert size={14} aria-hidden="true" />
                {t('blocked')}
              </p>
            )}
            <div className={styles.buttons}>
              <Button
                ref={approve}
                type="button"
                data-sessions-decide="approve"
                disabled={blocked}
                aria-describedby={blocked ? blockedId : undefined}
                onClick={() => {
                  decisions.decide(row.key, 'approved')
                  toUndo()
                }}
              >
                <Check size={16} aria-hidden="true" />
                {t('approve')}
              </Button>
              <Button
                ref={decline}
                type="button"
                variant="danger"
                data-sessions-decide="decline"
                onPointerEnter={NoteModal.preload}
                onPointerDown={NoteModal.preload}
                onFocus={NoteModal.preload}
                onClick={noteModal.show}
              >
                <X size={16} aria-hidden="true" />
                {t('decline')}
              </Button>
            </div>
          </div>
        )}
        {(state === 'approved' || state === 'declined') && decisions && (
          <div className={styles.buttons}>
            <Button
              ref={undo}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                decisions.undo(row.key)
                toDecision()
              }}
            >
              <Undo2 size={14} aria-hidden="true" />
              {t('undo')}
            </Button>
          </div>
        )}

        <ul className={styles.entries} aria-label={t('entries')}>
          {entries.map((entry) => (
            <Entry key={entry.key} entry={entry} />
          ))}
        </ul>

        {earlier.length > 0 && (
          <section aria-labelledby={earlierId} className={styles.earlier}>
            <h3 id={earlierId} className={styles.earlierTitle}>
              {t('earlier')}
            </h3>
            <ul>
              {earlier.map((request) => (
                <li key={request.at}>
                  <span>
                    {t(request.by ? 'earlierBy' : 'earlierNobody', {
                      state: t(`state.${request.state}`),
                      name: request.by ?? '',
                      date: text.day(request.at),
                    })}
                    {' · '}
                    {t('count', { n: request.entries })}
                  </span>
                  {request.note && <bdi className={styles.earlierNote}>{request.note}</bdi>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {noteModal.used && (
        <NoteModal
          open={noteModal.open && state === 'waiting'}
          move="declineSessions"
          title={course.title}
          note={note}
          onNote={setNote}
          onConfirm={() => {
            noteModal.change(false)
            decisions?.decide(row.key, 'declined', note.trim())
          }}
          onOpenChange={noteModal.change}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            // Declined: the buttons are gone, and Undo takes their place.
            if (decline.current) decline.current.focus()
            else toUndo()
          }}
        />
      )}
    </ScrollArea>
  )
}
