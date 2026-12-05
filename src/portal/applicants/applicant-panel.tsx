import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useLayoutEffect, useRef } from 'react'

import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { Drawer, DrawerContent } from '@/components/arc/drawer/drawer'
import { reviewOf } from '@/components/forms/applicant-review'
import { PayloadForm } from '@/components/forms/payload-form'
import type { ChoiceDecision } from '@/forms/application-status'
import { isRtl } from '@/i18n/routing'
import { applicantsHref } from '@/lib/document-href'

import { ApplicantDiscussion } from './applicant-discussion'
import styles from './applicants.module.css'
import { Contribution, PendingText, ProgrammeBadge, StatusBadge } from './card-parts'
import { holdsMembership, movesFrom, type ApplicantCard } from './model'

export type ApplicantPanelProps = {
  open: boolean
  /** A side drawer on a wide screen, a bottom sheet on a phone. */
  wide: boolean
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
  wide,
  onClose,
  onCloseAutoFocus,
  ...body
}: ApplicantPanelProps): React.JSX.Element {
  const t = useTranslations('Portal.applicants.panel')
  const rtl = isRtl(useLocale())
  const { name, email } = body.card.application
  const onOpenChange = (next: boolean) => {
    if (!next) onClose()
  }
  const actions = <PanelNav {...body} />
  if (wide)
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          className={`arc-scope ${styles.drawer}`}
          side={rtl ? 'left' : 'right'}
          dir={rtl ? 'rtl' : 'ltr'}
          title={name}
          description={email}
          closeLabel={t('close')}
          actions={actions}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <PanelBody {...body} />
        </DrawerContent>
      </Drawer>
    )
  return (
    <BottomSheet
      className="arc-scope"
      open={open}
      onOpenChange={onOpenChange}
      title={name}
      description={email}
      detents={[0.6, 0.94]}
      initialDetent={1}
      closeLabel={t('close')}
      actions={actions}
      labels={{
        expand: t('expand'),
        collapse: t('collapse'),
        expanded: t('expanded'),
        collapsed: t('collapsed'),
        height: (percent) => t('height', { percent }),
      }}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <PanelBody {...body} />
    </BottomSheet>
  )
}

function scrollerOf(el: HTMLElement | null) {
  for (let node = el?.parentElement; node; node = node.parentElement)
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node
  return null
}

type BodyProps = Omit<ApplicantPanelProps, 'open' | 'wide' | 'onClose' | 'onCloseAutoFocus'>

/**
 * Previous, next and Copy link, beside the panel's close button. The place in the queue
 * names the group for screen readers.
 */
function PanelNav({ card, position, total, onStep }: BodyProps) {
  const t = useTranslations('Portal.applicants')
  const locale = useLocale()
  const rtl = isRtl(locale)
  const first = position <= 0
  const last = position === -1 || position >= total - 1
  const [Back, Forward] = rtl ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight]
  // The panel mounts in the browser only, so the address of this very card can be whole.
  const link = new URL(
    `/${locale}${applicantsHref({ application: card.application.id, choice: card.subject.key })}`,
    window.location.origin,
  ).href
  return (
    <div
      role="group"
      className={styles.panelNav}
      aria-label={
        position === -1 ? undefined : t('panel.position', { position: position + 1, total })
      }
    >
      {/* Not `disabled`: focus would drop out of the panel at the end of the queue. */}
      <Button
        variant="secondary"
        size="sm"
        aria-label={t('panel.previous')}
        aria-disabled={first || undefined}
        onClick={() => {
          if (!first) onStep(-1)
        }}
      >
        <Back size={16} strokeWidth={1.75} aria-hidden />
      </Button>
      <Button
        variant="secondary"
        size="sm"
        aria-label={t('panel.next')}
        aria-disabled={last || undefined}
        onClick={() => {
          if (!last) onStep(1)
        }}
      >
        <Forward size={16} strokeWidth={1.75} aria-hidden />
      </Button>
      {/* Keyed by the address, so "Link copied" never stays on another card's link. */}
      <CopyButton
        key={link}
        iconOnly
        value={link}
        label={t('share.copy')}
        copiedLabel={t('share.copied')}
        failedLabel={t('share.failed')}
      />
    </div>
  )
}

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
  const rtl = isRtl(locale)
  const { application, subject, choice, pending } = card
  const canReopen = movesFrom(card).includes('pending')
  const root = useRef<HTMLDivElement>(null)

  // The panel stays open as it steps, so each card would start where the last one was read.
  useLayoutEffect(() => {
    const scroller = scrollerOf(root.current)
    if (scroller) scroller.scrollTop = 0
  }, [card.key])

  return (
    <div ref={root} className={styles.panel} dir={rtl ? 'rtl' : 'ltr'}>
      {/* Not a landmark: the form below has a region with the course's name. */}
      <div className={styles.decision}>
        <h3 className={styles.courseTitle}>
          <bdi>{subject.title}</bdi>
        </h3>
        <p className={styles.facts}>
          {choice?.cycle ? <span className={styles.money}>{choice.cycle.title}</span> : null}
          {subject.kind === 'programme' ? <ProgrammeBadge /> : null}
          <StatusBadge decision={card.decision} />
          {choice ? <Contribution choice={choice} /> : null}
          {admin && card.conflict ? (
            <span className={styles.failed}>{t('card.conflict')}</span>
          ) : admin && card.email ? (
            <span className={card.email === 'failed' ? styles.failed : styles.money}>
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
            <Button variant="secondary" onClick={() => onDecide('rejected')}>
              {t('panel.decline')}
            </Button>
            <Button onClick={() => onDecide('accepted')}>{t('panel.accept')}</Button>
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
              <p className={styles.money}>{t('announce.membership')}</p>
            ) : null}
          </div>
        )}
      </div>

      {admin && others.length ? (
        <section className={styles.siblings} aria-label={t('panel.otherChoices')}>
          <h4 className={styles.money}>{t('panel.otherChoices')}</h4>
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

      <section className={styles.review} aria-label={t('panel.answers')}>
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
