import { Banknote, BookOpen, Ellipsis, GraduationCap, Layers, MailCheck, MailX } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useCallback, useRef, type ReactNode } from 'react'

import { Avatar } from '@/components/arc/avatar/avatar'
import { DropdownMenu, type DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'
import { HoverCard } from '@/components/arc/hover-card/hover-card'
import type { ChoiceDecision } from '@/forms/application-status'
import { isRtl } from '@/i18n/routing'
import { numberingSystemOf } from '@/lib/digits'
import { PendingRing } from '@/portal/pending/pending-ring'

import styles from './applicants.module.css'
import { Contribution, PendingText, StatusBadge } from './card-parts'
import { amountOf, movesFrom, type ApplicantCard } from './model'
import { useCardAttention, type Attention } from './use-card-attention'

/** A control of its own inside a card. The board lifts it above the card's trigger. */
function Own({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={[styles.own, className].filter(Boolean).join(' ')}>{children}</span>
}

/** What a card is called: the applicant's name, else their email, else that they gave neither. */
export function useApplicantName() {
  const t = useTranslations('Portal.applicants.card')
  return useCallback(
    ({ name, email }: { name: string; email: string }) => name.trim() || email || t('noName'),
    [t],
  )
}

/** The colour of an icon that says what kind of fact it marks. The text beside it says the same. */
type Tone = 'sky' | 'violet' | 'amber' | 'rose'

/** One fact of a card: an icon and a short label. */
function Chip({ icon, tone, children }: { icon: ReactNode; tone: Tone; children: ReactNode }) {
  return (
    <span className={styles.chip} data-tone={tone}>
      {icon}
      {children}
    </span>
  )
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
 * One course choice or programme application: what it is for, its number and when, the
 * applicant's name, then the course, then its facts, a row that is left out when there are none. While a decision waits, that row is
 * its countdown and Undo takes the place of the menu.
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
  const name = useApplicantName()(application)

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

  // The one status an admin reads on the card; without one, the money.
  const status = !admin
    ? null
    : card.conflict
      ? 'conflict'
      : card.email === 'sent' || card.email === 'decided' || card.email === 'failed'
        ? card.email
        : null
  const money = !!choice && amountOf(choice) !== null
  const Kind = subject.kind === 'programme' ? GraduationCap : BookOpen
  const facts = subject.kind === 'programme' || !!status || money || (admin && others.length > 0)

  return (
    <div
      ref={root}
      className={styles.card}
      aria-busy={pending ? true : undefined}
      data-applicant-card={card.key}
      data-sibling-highlight={sibling ? 'true' : undefined}
    >
      <div className={styles.head}>
        <span className={styles.tone} data-tone={subject.kind === 'programme' ? 'violet' : 'sky'}>
          <Kind size={14} strokeWidth={1.75} aria-hidden />
        </span>
        <span className={styles.number}>#{format.number(application.id, 'digits')}</span>
        <time className={styles.time} dateTime={application.submitted}>
          {format.relativeTime(new Date(application.submitted), {
            now: new Date(now),
            numberingSystem: numberingSystemOf(locale),
            style: 'narrow',
          })}
        </time>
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
        <span className={styles.face} aria-hidden="true">
          <Avatar name={name} size="sm" />
        </span>
      </div>
      <span className={styles.name} dir="auto">
        <bdi>{name}</bdi>
      </span>
      {showSubject ? (
        <p className={styles.course} dir="auto" data-course-name>
          <bdi>{subject.title}</bdi>
        </p>
      ) : null}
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
      ) : facts ? (
        <div className={styles.foot} data-card-foot>
          {subject.kind === 'programme' ? (
            <Chip tone="violet" icon={<GraduationCap size={12} strokeWidth={1.75} aria-hidden />}>
              <span>{t('card.programme')}</span>
            </Chip>
          ) : null}
          {status === 'conflict' ? (
            <span className={styles.failed}>{t('card.conflict')}</span>
          ) : status === 'sent' || status === 'decided' ? (
            <Chip tone="sky" icon={<MailCheck size={12} strokeWidth={1.75} aria-hidden />}>
              <span>{t(status === 'sent' ? 'card.emailSent' : 'card.decided')}</span>
            </Chip>
          ) : status === 'failed' ? (
            <Own className={styles.shrink}>
              <button type="button" className={`${styles.undo} ${styles.retry}`} onClick={onResend}>
                <MailX size={12} strokeWidth={1.75} aria-hidden />
                <span>{t('card.failedSendAgain')}</span>
              </button>
            </Own>
          ) : money && choice ? (
            <Chip tone="amber" icon={<Banknote size={12} strokeWidth={1.75} aria-hidden />}>
              <Contribution choice={choice} />
            </Chip>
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
                  <Layers size={12} strokeWidth={1.75} aria-hidden />
                  {t('card.courses', { n: others.length + 1 })}
                </button>
              </HoverCard>
            </Own>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
