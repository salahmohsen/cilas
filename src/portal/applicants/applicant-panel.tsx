import { useLocale, useTranslations } from 'next-intl'
import { useLayoutEffect, useRef } from 'react'

import { Button } from '@/components/arc/button/button'
import { reviewOf } from '@/components/forms/applicant-review'
import { PayloadForm } from '@/components/forms/payload-form'
import type { ChoiceDecision } from '@/forms/application-status'
import { applicantsHref } from '@/lib/document-href'
import { ItemPanel } from '@/portal/panel/item-panel'

import { ApplicantDiscussion } from './applicant-discussion'
import styles from './applicants.module.css'
import { Contribution, PendingText, ProgrammeBadge, StatusBadge } from './card-parts'
import { holdsMembership, movesFrom, type ApplicantCard } from './model'

export type ApplicantPanelProps = {
  open: boolean
  /** The course choice or programme application the panel is about. */
  card: ApplicantCard
  others: readonly ApplicantCard[]
  admin: boolean
  /** Where the card is in the filtered queue, from zero. -1 when a filter now hides it. */
  position: number
  total: number
  onStep: (by: 1 | -1) => void
  onSwitch: (key: string) => void
  onClose: () => void
  onDecide: (to: ChoiceDecision) => void
  onResend: () => void
  onRetry: () => void
  onUndo: () => void
  onCloseAutoFocus: (event: Event) => void
}

export function ApplicantPanel({
  open,
  position,
  total,
  onStep,
  onClose,
  onCloseAutoFocus,
  ...body
}: ApplicantPanelProps): React.JSX.Element {
  const t = useTranslations('Portal.applicants')
  const locale = useLocale()
  const { card } = body
  // The panel mounts in the browser only, so the address of this very card can be whole.
  const link = new URL(
    `/${locale}${applicantsHref({ application: card.application.id, choice: card.subject.key })}`,
    window.location.origin,
  ).href
  return (
    <ItemPanel
      open={open}
      title={card.application.name}
      description={card.application.email}
      nav={{
        position,
        total,
        onStep,
        link,
        labels: {
          previous: t('panel.previous'),
          next: t('panel.next'),
          position: (at, of) => t('panel.position', { position: at, total: of }),
          copy: t('share.copy'),
          copied: t('share.copied'),
          failed: t('share.failed'),
        },
      }}
      onClose={onClose}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <PanelBody {...body} />
    </ItemPanel>
  )
}

function scrollerOf(el: HTMLElement | null) {
  for (let node = el?.parentElement; node; node = node.parentElement)
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node
  return null
}

type BodyProps = Omit<
  ApplicantPanelProps,
  'open' | 'position' | 'total' | 'onStep' | 'onClose' | 'onCloseAutoFocus'
>

function PanelBody({
  card,
  others,
  admin,
  onSwitch,
  onDecide,
  onResend,
  onRetry,
  onUndo,
}: BodyProps) {
  const t = useTranslations('Portal.applicants')
  const locale = useLocale()
  const { application, subject, choice, pending } = card
  const canReopen = movesFrom(card).includes('pending')
  const root = useRef<HTMLDivElement>(null)

  // The panel stays open as it steps, so each card would start where the last one was read.
  useLayoutEffect(() => {
    const scroller = scrollerOf(root.current)
    if (scroller) scroller.scrollTop = 0
  }, [card.key])

  return (
    <div ref={root} className={styles.panel}>
      {/* Not a landmark: the form below has a region with the course's name. */}
      <div className={styles.decision}>
        <h3 className={styles.courseTitle}>
          <bdi>{subject.title}</bdi>
        </h3>
        <p className={styles.facts}>
          {choice?.cycle ? <span className={styles.meta}>{choice.cycle.title}</span> : null}
          {subject.kind === 'programme' ? <ProgrammeBadge /> : null}
          <StatusBadge decision={card.decision} />
          {choice ? <Contribution choice={choice} /> : null}
          {admin && card.conflict ? (
            <span className={styles.failed}>{t('card.conflict')}</span>
          ) : admin && card.email ? (
            <span className={card.email === 'failed' ? styles.failed : styles.meta}>
              {t(
                card.email === 'failed'
                  ? 'card.emailFailed'
                  : card.email === 'sent'
                    ? 'card.emailSent'
                    : 'card.decided',
              )}
            </span>
          ) : null}
        </p>
        {!admin ? null : pending ? (
          <div className={styles.actions}>
            <PendingText itemKey={card.key} waiting={pending} />
            {pending.state === 'failed' ? (
              <Button onClick={onRetry}>{t('card.tryAgain')}</Button>
            ) : null}
            <Button
              variant="secondary"
              aria-disabled={pending.state === 'committing' || undefined}
              onClick={onUndo}
            >
              {t('card.undo')}
            </Button>
          </div>
        ) : card.decision === 'pending' ? (
          <div className={styles.actions}>
            <Button onClick={() => onDecide('accepted')}>{t('panel.accept')}</Button>
            <Button variant="secondary" onClick={() => onDecide('rejected')}>
              {t('panel.decline')}
            </Button>
          </div>
        ) : (
          <div className={styles.actions}>
            {card.email === 'failed' ? (
              <Button variant="secondary" onClick={onResend}>
                {t('card.sendAgain')}
              </Button>
            ) : null}
            {canReopen ? (
              <Button variant="secondary" onClick={() => onDecide('pending')}>
                {t('panel.reopen')}
              </Button>
            ) : null}
            {holdsMembership(card) ? (
              <p className={styles.meta}>{t('announce.membership')}</p>
            ) : null}
          </div>
        )}
      </div>

      {admin && others.length ? (
        <section className={styles.siblings} aria-label={t('panel.otherChoices')}>
          <h4 className={styles.meta}>{t('panel.otherChoices')}</h4>
          <ul>
            {others.map((other) => (
              <li key={other.key}>
                <button type="button" onClick={() => onSwitch(other.key)}>
                  <bdi>{other.subject.title}</bdi>
                  <StatusBadge decision={other.decision} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={`pub-form ${styles.review}`} aria-label={t('panel.answers')}>
        {/* The form reads its values once, so each application mounts its own. */}
        <PayloadForm key={application.id} {...reviewOf(application)} lang={locale} />
      </section>

      <ApplicantDiscussion
        key={`${application.id}:${subject.key}`}
        application={application.id}
        choice={subject.key}
      />
    </div>
  )
}
