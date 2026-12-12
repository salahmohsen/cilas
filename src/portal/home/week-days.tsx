'use client'

import { CalendarDays } from 'lucide-react'
import Link from 'next/link'
import { useState, useSyncExternalStore, type CSSProperties } from 'react'

import { ToggleStrip } from '@/components/sdk/toggle-strip'
import { cairoDay } from '@/lib/cairo-day'
import { announce } from '@/portal/feedback/announce'

import styles from './home.module.css'
import { TileEmpty } from './tile-empty'
import { WEEK_HEADING_ID } from './week'

export type RowView = {
  key: string
  href: string
  time: string
  dateTime: string
  title: string
  context: string | null
  place: string | null
  /** The portal calendar's course kind: its ink, its bar (none for another's course), and its name. */
  mark: { tone: string; edge?: string; name: string } | null
}

export type DayView = {
  date: string
  weekday: string
  number: string
  count: number
  countLabel: string
  listLabel: string
  rows: RowView[]
}

const MOST_DOTS = 3

const onReturn = (changed: () => void) => {
  document.addEventListener('visibilitychange', changed)
  return () => document.removeEventListener('visibilitychange', changed)
}

const cairoToday = () => cairoDay(new Date())!

// WARNING: keep the name one string. A browser can add a space between separate spans, so the name would not match the label.
function DayCell({ day }: { day: DayView }) {
  return (
    <>
      <span className={styles.dayLabel} aria-hidden="true">
        <span>{day.weekday}</span>
        <span className={styles.dayNumber}>{day.number}</span>
      </span>
      <span className={styles.dayDots} aria-hidden="true" data-week-count={day.count}>
        {Array.from({ length: Math.min(day.count, MOST_DOTS) }, (_, dot) => (
          <span key={dot} />
        ))}
      </span>
      <span className="sr-only">{`${day.weekday} ${day.number}${day.countLabel}`}</span>
    </>
  )
}

export function WeekDays({
  days,
  today,
  empty,
}: {
  days: DayView[]
  today: string
  /** Said instead of the rows of a day with none: it names the day, or the week when the whole week has none. */
  empty: string
}) {
  const now = useSyncExternalStore(onReturn, cairoToday, () => today)
  const [chosen, setChosen] = useState<string | null>(null)
  const dayOn = (date: string | null) => days.find((day) => day.date === date)
  const shown = dayOn(chosen) ?? dayOn(now) ?? dayOn(today)!

  const choose = (date: string) => {
    setChosen(date)
    const day = dayOn(date)!
    announce(`${day.listLabel}${day.countLabel}`)
  }

  return (
    <>
      <ToggleStrip
        labelledBy={WEEK_HEADING_ID}
        className={styles.weekDays}
        look="segmented"
        value={shown.date}
        onValueChange={choose}
        items={days.map((day) => ({
          value: day.date,
          current: day.date === now ? ('date' as const) : undefined,
          content: <DayCell day={day} />,
        }))}
      />
      {shown.rows.length ? (
        <ul className={styles.weekRows} aria-label={shown.listLabel}>
          {shown.rows.map((row) => (
            <li key={row.key}>
              <Link href={row.href} className={styles.weekRow}>
                <time className={styles.weekTime} dateTime={row.dateTime}>
                  {row.time}
                </time>{' '}
                <span
                  className={styles.weekCopy}
                  data-tone={row.mark?.tone}
                  data-edge={row.mark?.edge}
                  style={
                    row.mark?.edge
                      ? ({ '--course-ink': `var(--calendar-${row.mark.tone})` } as CSSProperties)
                      : undefined
                  }
                >
                  <span className={styles.weekTitle}>
                    <bdi>{row.title}</bdi>
                  </span>{' '}
                  {(row.context || row.place) && (
                    <span className={styles.weekMeta}>
                      {row.context && (
                        <span>
                          <bdi>{row.context}</bdi>
                        </span>
                      )}{' '}
                      {row.place && (
                        <span>
                          <bdi>{row.place}</bdi>
                        </span>
                      )}
                    </span>
                  )}{' '}
                  {row.mark && <span className="sr-only">{row.mark.name}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <TileEmpty icon={CalendarDays}>{empty}</TileEmpty>
      )}
    </>
  )
}
