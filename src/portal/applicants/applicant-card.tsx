import { Ellipsis } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useRef, type ReactNode, type SyntheticEvent } from 'react'

import { DropdownMenu, type DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import { HoverCard } from '@/components/arc/hover-card/hover-card'
import type { ChoiceDecision } from '@/forms/application-status'
import { isRtl } from '@/i18n/routing'
import { numberingSystemOf } from '@/lib/digits'
import { PendingRing } from '@/portal/pending/pending-ring'

import styles from './applicants.module.css'
import { Contribution, PendingText, StatusBadge } from './card-parts'
import { movesFrom, type ApplicantCard } from './model'
import { useCardAttention, type Attention } from './use-card-attention'

const stop = (event: SyntheticEvent) => event.stopPropagation()

/**
 * A control of its own inside a card. The card opens on any click that reaches it,
 * and clicks in a portalled menu reach it too, so they stop here.
 */
function Own({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={[styles.own, className].filter(Boolean).join(' ')}
      data-board-no-drag
      onClick={stop}
      onPointerDown={stop}
    >
      {children}
    </span>
  )
}

export type ApplicantCardProps = {
  card: ApplicantCard
  /** The same application's other choices. */
  others: readonly ApplicantCard[]
  canDecide: boolean
  showCourse: boolean
  now: string
  /** Another card of the same applicant has the reader's attention. */
  sibling: boolean
  onMove: (to: ChoiceDecision) => void
  onResend: () => void
  onUndo: () => void
  onAttend: (cause: Attention, on: boolean) => void
  onMenuOpen: () => void
  onMenuCloseAutoFocus: (event: Event) => void
  onPreload: () => void
}

/**
 * One course choice, in three rows: who, which course and when, then at most two
 * quiet facts. While a decision waits, the third row is its countdown and Undo
 * takes the place of the menu.
 */
export function ApplicantCardView({
  card,
  others,
  canDecide,
  showCourse,
  now,
  sibling,
  onMove,
  onResend,
  onUndo,
  onAttend,
  onMenuOpen,
  onMenuCloseAutoFocus,
  onPreload,
}: ApplicantCardProps): React.JSX.Element {
  const t = useTranslations('Portal.applicants')
  const format = useFormatter()
  const locale = useLocale()
  const dir = isRtl(locale) ? 'rtl' : 'ltr'
  const root = useRef<HTMLDivElement>(null)
  const { application, choice, pending } = card
  const name = application.name

  useCardAttention(root, {
    onAttend: (cause, on) => {
      if (on) onPreload()
      onAttend(cause, on)
    },
    onEscape: () => {
      if (pending) onUndo()
    },
  })

  const items: DropdownItem[] = [
    ...movesFrom(card.decision).map((to) => ({
      label: t(`move.${to}`),
      onSelect: () => onMove(to),
    })),
    ...(card.decision !== 'pending' && card.email !== 'failed'
      ? [{ label: t('move.emailSent'), disabled: true, separatorBefore: true }]
      : []),
  ]

  return (
    <div
      ref={root}
      className={styles.card}
      aria-busy={pending ? true : undefined}
      data-applicant-card={card.key}
      data-sibling-highlight={sibling ? 'true' : undefined}
      onPointerDown={onPreload}
    >
      <div className={styles.head}>
        <span className={styles.name} dir="auto">
          <bdi>{name}</bdi>
        </span>
        {!canDecide ? null : pending ? (
          <Own className={styles.end}>
            <button
              type="button"
              className={styles.undo}
              aria-disabled={pending.state === 'committing' || undefined}
              onClick={onUndo}
            >
              {t('card.undo')}
            </button>
          </Own>
        ) : (
          <Own className={styles.end}>
            <DropdownMenu
              label={t('card.move', { name })}
              dir={dir}
              items={items}
              onOpenChange={(open) => {
                if (open) onMenuOpen()
              }}
              onCloseAutoFocus={onMenuCloseAutoFocus}
              trigger={
                <button type="button" className={styles.more} aria-label={t('card.move', { name })}>
                  <Ellipsis size={16} strokeWidth={1.75} aria-hidden />
                </button>
              }
            />
          </Own>
        )}
      </div>
      <p className={styles.meta}>
        {showCourse ? (
          <>
            <span className={styles.course} data-course-name>
              <bdi>{choice.title}</bdi>
            </span>
            <span aria-hidden> · </span>
          </>
        ) : null}
        <time dateTime={application.submitted}>
          {format.relativeTime(new Date(application.submitted), {
            now: new Date(now),
            numberingSystem: numberingSystemOf(locale),
          })}
        </time>
      </p>
      {pending ? (
        <div className={styles.foot}>
          <PendingText itemKey={card.key} waiting={pending} />
          <Own className={styles.end}>
            <PendingRing itemKey={card.key} label={t(`ring.${pending.to}`, { name })} />
          </Own>
        </div>
      ) : (
        <div className={styles.foot}>
          {canDecide && card.email === 'sent' ? (
            <span className={styles.money}>{t('card.emailSent')}</span>
          ) : null}
          {canDecide && card.email === 'failed' ? (
            <>
              <span className={styles.failed}>{t('card.emailFailed')}</span>
              <Own>
                <button type="button" className={styles.undo} onClick={onResend}>
                  {t('card.sendAgain')}
                </button>
              </Own>
            </>
          ) : (
            <Contribution choice={choice} />
          )}
          {canDecide && others.length ? (
            <Own className={styles.end}>
              <HoverCard
                className="arc-scope"
                content={
                  <div className={styles.others} dir={dir}>
                    <p className={styles.money}>{t('card.otherCourses', { name })}</p>
                    <ul>
                      {others.map((other) => (
                        <li key={other.key}>
                          <bdi>{other.choice.title}</bdi>
                          <StatusBadge decision={other.decision} />
                        </li>
                      ))}
                    </ul>
                  </div>
                }
              >
                <button type="button" className={styles.pill}>
                  {t('card.courses', { n: others.length + 1 })}
                </button>
              </HoverCard>
            </Own>
          ) : null}
        </div>
      )}
    </div>
  )
}
