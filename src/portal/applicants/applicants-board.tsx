'use client'

import { CircleCheck, CircleX, Clock3 } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { Board, type BoardHandle } from '@/components/board/ui/board'
import type { BoardAnnouncement, BoardMove } from '@/components/board/ui/board-model'
import type { ApplicantsData } from '@/forms/applicants'
import type { ChoiceDecision } from '@/forms/application-status'
import { isRtl } from '@/i18n/routing'
import { numberingSystemOf } from '@/lib/digits'
import { preloadable } from '@/lib/preloadable'
import { announce } from '@/portal/feedback/announce'

import { ApplicantCardView } from './applicant-card'
import styles from './applicants.module.css'
import { ApplicantsToolbar, type GroupBy } from './applicants-toolbar'
import {
  cardKey,
  cardsOf,
  inCycle,
  inLaneOrder,
  laneOf,
  LANES,
  matches,
  mayMove,
  nextAfter,
  type ApplicantCard,
  type Filters,
} from './model'
import { replaceQuery } from './query'
import type { Attention } from './use-card-attention'
import { announceLast, useDecisions } from './use-decisions'
import { useReturnFocus } from './use-return-focus'

const ApplicantPanel = preloadable(() => import('./applicant-panel').then((m) => m.ApplicantPanel))

const LANE_ICONS = { pending: Clock3, accepted: CircleCheck, rejected: CircleX }

const WIDE = '(width >= 768px)'
const subscribeWide = (change: () => void) => {
  const media = matchMedia(WIDE)
  media.addEventListener('change', change)
  return () => media.removeEventListener('change', change)
}
const isWide = () => matchMedia(WIDE).matches
const noSubscription = () => () => {}
const yes = () => true
const no = () => false

export type ApplicantsBoardProps = {
  data: ApplicantsData
  activeCycle: number
  /** An admin decides. A Fellow reads. */
  canDecide: boolean
  now: string
  /** The application a shared address opens. */
  initialApplication?: number | null
}

/**
 * Applications as a kanban board: one card per course choice in the lanes Waiting,
 * Accepted and Declined, with a panel for the whole application.
 */
export function ApplicantsBoard({
  data,
  activeCycle,
  canDecide,
  now,
  initialApplication = null,
}: ApplicantsBoardProps): React.JSX.Element {
  const t = useTranslations('Portal.applicants')
  const locale = useLocale()
  const dir = isRtl(locale) ? 'rtl' : 'ltr'
  const wide = useSyncExternalStore(subscribeWide, isWide, yes)
  const mounted = useSyncExternalStore(noSubscription, yes, no)
  const board = useRef<BoardHandle>(null)
  const focus = useReturnFocus(board)
  const decisions = useDecisions(focus.restore)
  const { outcomes, queue } = decisions

  const linked = data.applications.find((a) => a.id === initialApplication)?.choices[0]
  const [filters, setFilters] = useState<Filters>(() => ({
    query: '',
    course: null,
    reduction: null,
    cycle: linked?.cycle?.id ?? activeCycle,
  }))
  const [group, setGroup] = useState<GroupBy>('status')
  const [openKey, setOpenKey] = useState(() =>
    linked && initialApplication ? cardKey(initialApplication, linked.course) : null,
  )
  // The panel keeps its content while it leaves.
  const [lastKey, setLastKey] = useState(openKey)
  if (openKey && openKey !== lastKey) setLastKey(openKey)
  const [attended, setAttended] = useState<Record<Attention, string | null>>({
    hover: null,
    focus: null,
  })

  const cards = useMemo(
    () => cardsOf(data.applications, outcomes, queue),
    [data.applications, outcomes, queue],
  )
  const byKey = useMemo(() => new Map(cards.map((card) => [card.key, card])), [cards])
  const siblingsOf = (card: ApplicantCard) =>
    cards.filter((other) => other.application.id === card.application.id && other.key !== card.key)

  const cycles = useMemo(() => {
    const found = new Map<number, string>()
    for (const application of data.applications)
      for (const choice of application.choices)
        if (choice.cycle?.title) found.set(choice.cycle.id, choice.cycle.title)
    return [...found]
      .map(([id, title]) => ({ id, title }))
      .sort((a, b) => Number(b.id === activeCycle) - Number(a.id === activeCycle) || b.id - a.id)
  }, [data.applications, activeCycle])

  const courses = useMemo(
    () =>
      data.courses.flatMap((course) => {
        const count = cards.filter(
          (card) => inCycle(card, filters.cycle) && card.choice.course === course.id,
        ).length
        return count ? [{ id: course.id, title: course.title, count }] : []
      }),
    [cards, data.courses, filters.cycle],
  )

  const shown = useMemo(() => cards.filter((card) => matches(card, filters)), [cards, filters])
  const lanes = useMemo(
    () =>
      group === 'course'
        ? courses.filter((course) => shown.some((card) => card.choice.course === course.id))
        : [],
    [courses, group, shown],
  )
  const rows = useMemo(
    () =>
      lanes.length
        ? lanes.map((course) => ({ id: String(course.id), title: course.title }))
        : undefined,
    [lanes],
  )
  // In reading order, so the panel's stepper walks the cards the way the board shows them.
  const items = useMemo(
    () =>
      (lanes.length ? lanes : [null]).flatMap((course) =>
        LANES.flatMap((lane) =>
          inLaneOrder(
            shown.filter(
              (card) =>
                laneOf(card, wide) === lane && (!course || card.choice.course === course.id),
            ),
            wide,
          ).map((card) => ({
            id: card.key,
            column: lane,
            row: course ? String(course.id) : undefined,
            label: card.application.name,
            card,
          })),
        ),
      ),
    [lanes, shown, wide],
  )
  const columns = useMemo(
    () =>
      LANES.map((lane) => {
        const Icon = LANE_ICONS[lane]
        return {
          id: lane,
          title: t(`lane.${lane}`),
          icon: <Icon size={14} strokeWidth={1.75} aria-hidden />,
        }
      }),
    [t],
  )

  const open = (key: string) => {
    const card = byKey.get(key)
    if (!card) return
    setOpenKey(key)
    replaceQuery({ application: String(card.application.id) })
  }
  const close = () => {
    setOpenKey(null)
    replaceQuery({ application: null })
  }

  const menuDecided = useRef(false)
  /** The one way a card is decided: from its menu, a drop or the panel. */
  const decide = (card: ApplicantCard, to: ChoiceDecision, via: 'menu' | 'drop' | 'panel') => {
    const left = items.filter((item) => item.column === card.decision).map((item) => item.card)
    const next = nextAfter(left, card.key)
    if (!decisions.decide(card, to)) return
    menuDecided.current = via === 'menu'
    if (to === 'pending') {
      // The panel stays on a reopened card. From the board, that card keeps focus.
      if (via === 'panel') return
      focus.remember({ item: card.key, column: to })
    } else {
      focus.remember({ item: next, column: card.decision })
      if (via === 'panel') close()
    }
    focus.applySoon()
  }

  const attend = (key: string, cause: Attention, on: boolean) => {
    setAttended((was) => {
      if (on) return was[cause] === key ? was : { ...was, [cause]: key }
      return was[cause] === key ? { ...was, [cause]: null } : was
    })
    decisions.hold(key, cause, on)
  }
  const attendedCards = [attended.hover, attended.focus].flatMap((key) => {
    const card = key ? byKey.get(key) : undefined
    return card ? [card] : []
  })

  const canMove = ({ item, from, to }: BoardMove) => {
    if (from.column === to.column && from.row === to.row) return true
    const card = byKey.get(item)
    return (
      !!card &&
      !card.pending &&
      from.row === to.row &&
      mayMove(card.decision, to.column as ChoiceDecision)
    )
  }

  const where = ({ column, row }: BoardAnnouncement) => (row ? `${row}, ${column}` : column)
  const said = (step: 'lift' | 'move' | 'drop') => (message: BoardAnnouncement) =>
    t(`board.${step}`, {
      name: message.item,
      where: where(message),
      position: message.position,
      total: message.total,
    })
  const stayed = (step: 'cancel' | 'refuse') => (message: BoardAnnouncement) =>
    t(`board.${step}`, { name: message.item, column: message.column })

  const panelCard = openKey ? byKey.get(openKey) : lastKey ? byKey.get(lastKey) : undefined
  const position = panelCard ? items.findIndex((item) => item.id === panelCard.key) : -1
  const filtered = !!filters.query || !!filters.reduction || filters.course !== null

  return (
    <section className={styles.applicants} dir={dir} aria-labelledby="applicants-title">
      <header className={styles.header}>
        <h1 id="applicants-title">{t('title')}</h1>
        {canDecide ? null : <p>{t('fellowIntro')}</p>}
      </header>

      <ApplicantsToolbar
        filters={filters}
        onFilters={setFilters}
        courses={courses}
        cycles={cycles}
        activeCycle={activeCycle}
        group={group}
        onGroup={setGroup}
      />

      <div className={styles.boardArea}>
        <Board
          ref={board}
          label={t('boardLabel')}
          dir={dir}
          numberingSystem={numberingSystemOf(locale)}
          columns={columns}
          rows={rows}
          items={items}
          dragDisabled={!canDecide}
          canMove={canMove}
          onRefuse={({ item, from, to }) => {
            const card = byKey.get(item)
            if (!card || card.pending || card.decision === 'pending' || from.row !== to.row) return
            if (to.column !== 'pending' && to.column !== card.decision)
              announceLast(t('announce.reopenFirst'))
          }}
          onMove={({ item, to }) => {
            const card = byKey.get(item)
            if (card && to.column !== card.decision)
              decide(card, to.column as ChoiceDecision, 'drop')
          }}
          onActivate={(item) => open(item.id)}
          onAnnounce={announce}
          instructions={t('board.instructions')}
          messages={{
            lift: said('lift'),
            move: said('move'),
            drop: said('drop'),
            cancel: stayed('cancel'),
            refuse: stayed('refuse'),
          }}
          columnEmpty={
            rows
              ? undefined
              : (column) => (
                  <p className={styles.empty}>
                    {filtered ? t('empty.search') : t(`empty.${column.id as ChoiceDecision}`)}
                  </p>
                )
          }
          renderItem={({ card }) => (
            <ApplicantCardView
              card={card}
              others={siblingsOf(card)}
              canDecide={canDecide}
              showCourse={group === 'status' && filters.course === null}
              now={now}
              sibling={
                canDecide &&
                attendedCards.some(
                  (other) => other.application.id === card.application.id && other.key !== card.key,
                )
              }
              onMove={(to) => decide(card, to, 'menu')}
              onResend={() => decisions.resend(card)}
              onUndo={() => decisions.undo(card.key)}
              onAttend={(cause, on) => attend(card.key, cause, on)}
              onMenuOpen={() => {
                menuDecided.current = false
              }}
              onMenuCloseAutoFocus={(event) => {
                // The menu would give focus back to a button that has left its lane.
                if (!menuDecided.current) return
                event.preventDefault()
                focus.apply()
              }}
              onPreload={ApplicantPanel.preload}
            />
          )}
        />
      </div>

      {mounted && panelCard ? (
        <ApplicantPanel
          open={openKey !== null}
          wide={wide}
          card={panelCard}
          others={siblingsOf(panelCard)}
          canDecide={canDecide}
          position={position}
          total={items.length}
          onStep={(by) => {
            const next = items[position + by]
            if (next) open(next.id)
          }}
          onSwitch={open}
          onClose={() => {
            // The reader closed it: back to the card the panel was on.
            focus.remember({ item: panelCard.key, column: panelCard.decision })
            close()
          }}
          onDecide={(to) => decide(panelCard, to, 'panel')}
          onResend={() => decisions.resend(panelCard)}
          onUndo={() => decisions.undo(panelCard.key)}
          onCloseAutoFocus={(event) => {
            // The panel has no trigger of its own: focus goes back to the board.
            event.preventDefault()
            focus.apply()
          }}
        />
      ) : null}
    </section>
  )
}
