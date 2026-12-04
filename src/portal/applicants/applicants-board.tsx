'use client'

import { CircleCheck, CircleMinus, Clock3 } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { Button } from '@/components/arc/button/button'
import { Board, type BoardHandle } from '@/components/board/ui/board'
import type { BoardAnnouncement, BoardMove } from '@/components/board/ui/board-model'
import type { ApplicantsData } from '@/forms/applicants'
import type { ChoiceDecision } from '@/forms/application-status'
import { isRtl } from '@/i18n/routing'
import { numberingSystemOf } from '@/lib/digits'
import { preloadable } from '@/lib/preloadable'
import { announce } from '@/portal/feedback/announce'
import { PortalPageHeader } from '@/portal/lists/page-header'

import { ApplicantCardView, useApplicantName } from './applicant-card'
import styles from './applicants.module.css'
import { ApplicantsToolbar } from './applicants-toolbar'
import {
  cardsOf,
  holdsMembership,
  inCycle,
  inLaneOrder,
  laneOf,
  LANES,
  matches,
  mayMove,
  nextAfter,
  openingOf,
  type ApplicantCard,
  type DeepLink,
  type Filters,
  type Subject,
} from './model'
import { filtersFromQuery, replaceFilters, replaceGroup, replaceQuery, type GroupBy } from './query'
import type { Attention } from './use-card-attention'
import { announceLast, useDecisions } from './use-decisions'
import { useReturnFocus } from './use-return-focus'

const ApplicantPanel = preloadable(() => import('./applicant-panel').then((m) => m.ApplicantPanel))

const LANE_ICONS = { pending: Clock3, accepted: CircleCheck, rejected: CircleMinus }

/** Wider than this the board has columns side by side and the panel stands beside them; board.module.css and
 *  applicants.module.css break at the same 613px. */
const WIDE = '(width > 613px)'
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
  /** The cycle the board opens on. Null when no application names one. */
  activeCycle: number | null
  /** An admin decides. A Fellow reads. */
  admin: boolean
  now: string
  /** What a shared address names. */
  initial?: DeepLink
}

const NO_LINK: DeepLink = { application: null, subjects: [] }
const NOTHING_DONE = { outcomes: {}, conflicts: new Set<string>(), queue: new Map() }

/**
 * Applications as a kanban board: one card per course choice or programme application in
 * the lanes Waiting, Accepted and Declined, with a panel for the whole application.
 */
export function ApplicantsBoard({
  data,
  activeCycle,
  admin,
  now,
  initial = NO_LINK,
}: ApplicantsBoardProps): React.JSX.Element {
  const t = useTranslations('Portal.applicants')
  const nameOf = useApplicantName()
  const locale = useLocale()
  const dir = isRtl(locale) ? 'rtl' : 'ltr'
  const wide = useSyncExternalStore(subscribeWide, isWide, yes)
  const mounted = useSyncExternalStore(noSubscription, yes, no)
  const board = useRef<BoardHandle>(null)
  const focus = useReturnFocus(board)
  const decisions = useDecisions(data.applications, focus.restore)
  const { outcomes, conflicts, queue } = decisions

  const [opening] = useState(() =>
    openingOf(cardsOf(data.applications, { admin, ...NOTHING_DONE }), initial, activeCycle),
  )
  const params = useSearchParams()
  const [saved] = useState(() =>
    filtersFromQuery(params, [
      ...(activeCycle === null ? [] : [activeCycle]),
      ...data.applications.flatMap((application) =>
        application.choices.flatMap((choice) => (choice.cycle ? [choice.cycle.id] : [])),
      ),
    ]),
  )
  const [filters, setFilters] = useState<Filters>(() => ({
    query: saved.query,
    subjects: opening.subjects,
    reductions: saved.reductions,
    // The address may name a cycle. Without one, a linked card keeps its own cycle in sight.
    cycle: saved.cycle ?? opening.cycle,
  }))
  const [group, setGroup] = useState<GroupBy>(saved.group)
  const [openKey, setOpenKey] = useState<string | null>(opening.open)
  // The panel keeps its content while it leaves.
  const [lastKey, setLastKey] = useState<string | null>(openKey)
  if (openKey && openKey !== lastKey) setLastKey(openKey)
  const [attended, setAttended] = useState<Record<Attention, string | null>>({
    hover: null,
    focus: null,
  })

  const cards = useMemo(
    () => cardsOf(data.applications, { admin, outcomes, conflicts, queue }),
    [data.applications, admin, outcomes, conflicts, queue],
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

  // The courses in the server's order, then the programmes.
  const subjects = useMemo(() => {
    const found = new Map<string, Subject>()
    for (const card of cards)
      if (inCycle(card, filters.cycle, activeCycle)) found.set(card.subject.key, card.subject)
    const place = ({ kind, id }: Subject) =>
      kind === 'course' ? data.courses.findIndex((c) => c.id === id) : data.courses.length
    return [...found.values()].sort((a, b) => place(a) - place(b))
  }, [cards, data.courses, filters.cycle, activeCycle])

  const shown = useMemo(
    () => cards.filter((card) => matches(card, filters, activeCycle)),
    [cards, filters, activeCycle],
  )
  const lanes = useMemo(
    () =>
      group === 'course'
        ? subjects.filter((subject) => shown.some((card) => card.subject.key === subject.key))
        : [],
    [subjects, group, shown],
  )
  const rows = useMemo(
    () =>
      lanes.length
        ? lanes.map((subject) => ({
            id: subject.key,
            title:
              subject.kind === 'programme'
                ? `${subject.title} · ${t('card.programme')}`
                : subject.title,
          }))
        : undefined,
    [lanes, t],
  )
  // In reading order, so the panel's stepper walks the cards the way the board shows them.
  const items = useMemo(
    () =>
      (lanes.length ? lanes : [null]).flatMap((subject) =>
        LANES.flatMap((lane) =>
          inLaneOrder(
            shown.filter(
              (card) =>
                laneOf(card, wide) === lane && (!subject || card.subject.key === subject.key),
            ),
            wide,
          ).map((card) => ({
            id: card.key,
            column: lane,
            row: subject?.key,
            label: nameOf(card.application),
            card,
          })),
        ),
      ),
    [lanes, shown, wide, nameOf],
  )
  const columns = useMemo(
    () =>
      LANES.map((lane) => {
        const Icon = LANE_ICONS[lane]
        return {
          id: lane,
          title: t(`lane.${lane}`),
          icon: (
            <Icon
              size={14}
              strokeWidth={1.75}
              aria-hidden
              className={styles.tone}
              data-lane={lane}
            />
          ),
        }
      }),
    [t],
  )

  const open = (key: string) => {
    const card = byKey.get(key)
    if (!card) return
    setOpenKey(key)
    replaceQuery({ application: String(card.application.id), choice: card.subject.key })
  }
  const close = () => {
    setOpenKey(null)
    replaceQuery({ application: null, choice: null })
  }

  const filterBy = (next: Filters) => {
    // A pick in a menu or Clear glides the cards to their new places; typing in the search does not.
    if (
      next.subjects !== filters.subjects ||
      next.reductions !== filters.reductions ||
      next.cycle !== filters.cycle
    )
      board.current?.glide()
    setFilters(next)
    replaceFilters(next, activeCycle)
  }
  const clearFilters = () =>
    filterBy({ query: '', subjects: [], reductions: [], cycle: activeCycle })
  const groupBy = (next: GroupBy) => {
    setGroup(next)
    replaceGroup(next)
  }

  const menuDecided = useRef(false)
  /** The one way a card is decided: from its menu, a drop or the panel. */
  const decide = (card: ApplicantCard, to: ChoiceDecision, via: 'menu' | 'drop' | 'panel') => {
    if (to === 'pending') {
      // A menu that closes returns focus to the card; `restore` covers a card that moved after.
      menuDecided.current = via === 'menu'
      if (via === 'menu') focus.remember({ item: card.key, column: card.decision })
      // The panel stays on a reopened card. From the board, that card keeps focus.
      void decisions.reopen(card).then((saved) => {
        if (saved && via !== 'panel') focus.restore(card.key)
      })
      return
    }
    const left = items.filter((item) => item.column === card.decision).map((item) => item.card)
    const next = nextAfter(left, card.key)
    if (!decisions.decide(card, to)) return
    menuDecided.current = via === 'menu'
    focus.remember({ item: next, column: card.decision })
    if (via === 'panel') close()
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
      !!card && !card.pending && from.row === to.row && mayMove(card, to.column as ChoiceDecision)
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
  const filtered = !!filters.query || filters.reductions.length > 0 || filters.subjects.length > 0

  return (
    <section className={styles.applicants} dir={dir} aria-label={t('title')}>
      <PortalPageHeader
        title={t('title')}
        meta={t('headerMeta', {
          total: shown.length,
          waiting: shown.filter((card) => card.decision === 'pending').length,
        })}
        share
        toolbar={
          <ApplicantsToolbar
            cards={cards}
            filters={filters}
            onFilters={filterBy}
            onClear={clearFilters}
            subjects={subjects}
            cycles={cycles}
            activeCycle={activeCycle}
            group={group}
            onGroup={groupBy}
          />
        }
      />
      {admin ? null : <p className={styles.intro}>{t('fellowIntro')}</p>}

      <div className={styles.boardArea}>
        <Board
          ref={board}
          label={t('boardLabel')}
          dir={dir}
          numberingSystem={numberingSystemOf(locale)}
          columns={columns}
          rows={rows}
          items={items}
          dragDisabled={!admin}
          canMove={canMove}
          onRefuse={({ item, from, to }) => {
            const card = byKey.get(item)
            if (!card || card.pending || from.row !== to.row || to.column === card.decision) return
            if (holdsMembership(card)) announceLast(t('announce.membership'))
            else if (card.decision !== 'pending' && to.column !== 'pending')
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
            rows || (filtered && !shown.length)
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
              admin={admin}
              showSubject={group === 'status' && filters.subjects.length !== 1}
              now={now}
              sibling={
                admin &&
                attendedCards.some(
                  (other) => other.application.id === card.application.id && other.key !== card.key,
                )
              }
              onMove={(to) => decide(card, to, 'menu')}
              onResend={() => void decisions.resend(card)}
              onRetry={() => decisions.retry(card.key)}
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
        {filtered && !shown.length ? (
          <div className={styles.noMatch}>
            <p role="status">{t('empty.search')}</p>
            <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
              {t('filter.clearFilters')}
            </Button>
          </div>
        ) : null}
      </div>

      {mounted && panelCard ? (
        <ApplicantPanel
          open={openKey !== null}
          wide={wide}
          card={panelCard}
          others={siblingsOf(panelCard)}
          admin={admin}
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
          onResend={() => void decisions.resend(panelCard)}
          onRetry={() => decisions.retry(panelCard.key)}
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
