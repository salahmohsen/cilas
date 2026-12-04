import { Ellipsis } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useRef, type ReactNode } from 'react'

import { DropdownMenu, type DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import { HoverCard } from '@/components/arc/hover-card/hover-card'
import type { ChoiceDecision } from '@/forms/application-status'
import { isRtl } from '@/i18n/routing'
import { numberingSystemOf } from '@/lib/digits'
import { PendingRing } from '@/portal/pending/pending-ring'

import styles from './applicants.module.css'
import { Contribution, PendingText, ProgrammeBadge, StatusBadge } from './card-parts'
import { movesFrom, type ApplicantCard } from './model'
import { useCardAttention, type Attention } from './use-card-attention'

/** A control of its own inside a card. The board lifts it above the card's trigger. */
function Own({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={[styles.own, className].filter(Boolean).join(' ')}>{children}</span>
}

export type ApplicantCardProps = {
  card: ApplicantCard
  /** The same application's other cards. */
  others: readonly ApplicantCard[]
  admin: boolean
  /** Name the course or programme. False where the lane or the filter already does. */
  showSubject: boolean
  now: string
  /** Another card of the same applicant has the reader's attention. */
  sibling: boolean
  onMove: (to: ChoiceDecision) => void
  onResend: () => void
  onRetry: () => void
  onUndo: () => void
  onAttend: (cause: Attention, on: boolean) => void
  onMenuOpen: () => void
  onMenuCloseAutoFocus: (event: Event) => void
  onPreload: () => void
}

/**
 * One course choice or programme application, in three rows: who, what and when, then
 * at most two quiet facts. While a decision waits, the third row is its countdown and Undo
 * takes the place of the menu.
 */
export function ApplicantCardView({
  card,
  others,
  admin,
  showSubject,
  now,
  sibling,
  onMove,
  onResend,
  onRetry,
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
  const { application, subject, choice, pending } = card
  const name = application.name

  useCardAttention(root, {
    onAttend: (cause, on) => {
      if (on) onPreload()
      onAttend(cause, on)
    },
    onEscape: () => {
      if (pending) onUndo()
    },
    onPress: onPreload,
  })

  const moves = movesFrom(card)
  const items: DropdownItem[] = [
    ...moves.map((to) => ({
      label: t(`move.${to}`),
      onSelect: () => onMove(to),
    })),
    ...(card.decision !== 'pending' && (card.email === null || card.email === 'sent')
      ? [{ label: t('move.emailSent'), disabled: true, separatorBefore: moves.length > 0 }]
      : []),
  ]

  return (
    <div
      ref={root}
      className={styles.card}
      aria-busy={pending ? true : undefined}
      data-applicant-card={card.key}
      data-sibling-highlight={sibling ? 'true' : undefined}
    >
      <div className={styles.head}>
        <span className={styles.name} dir="auto">
          <bdi>{name}</bdi>
        </span>
        {!admin ? null : pending ? (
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
        ) : items.length ? (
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
        ) : null}
      </div>
      <p className={styles.meta}>
        {showSubject ? (
          <>
            <span className={styles.course} data-course-name>
              <bdi>{subject.title}</bdi>
            </span>
            <span aria-hidden> · </span>
          </>
        ) : null}
        {subject.kind === 'programme' ? (
          <>
            <ProgrammeBadge />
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
            {pending.state === 'failed' ? (
              <button type="button" className={styles.undo} onClick={onRetry}>
                {t('card.tryAgain')}
              </button>
            ) : (
              <PendingRing itemKey={card.key} label={t(`ring.${pending.to}`, { name })} />
            )}
          </Own>
        </div>
      ) : (
        <div className={styles.foot} data-card-foot>
          {admin && card.conflict ? (
            <span className={styles.failed}>{t('card.conflict')}</span>
          ) : admin && (card.email === 'sent' || card.email === 'decided') ? (
            <span className={styles.money}>
              {t(card.email === 'sent' ? 'card.emailSent' : 'card.decided')}
            </span>
          ) : admin && card.email === 'failed' ? (
            <Own className={styles.shrink}>
              <button type="button" className={`${styles.undo} ${styles.retry}`} onClick={onResend}>
                <span>{t('card.failedSendAgain')}</span>
              </button>
            </Own>
          ) : choice ? (
            <Contribution choice={choice} />
          ) : null}
          {admin && others.length ? (
            <Own className={styles.end}>
              <HoverCard
                className="arc-scope"
                content={
                  <div className={styles.others} dir={dir}>
                    <p className={styles.money}>{t('card.otherCourses', { name })}</p>
                    <ul>
                      {others.map((other) => (
                        <li key={other.key}>
                          <bdi>{other.subject.title}</bdi>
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
