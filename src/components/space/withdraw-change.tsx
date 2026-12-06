'use client'

import { Undo2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRef, useState } from 'react'

import { HoldToConfirm } from '@/components/arc/hold-to-confirm/hold-to-confirm'
import { preloadable } from '@/lib/preloadable'

const ConfirmDialog = preloadable(() =>
  import('@/components/confirm-dialog').then((m) => m.ConfirmDialog),
)

/**
 * Takes back a session's waiting change, confirmed as a session delete is:
 * held with a pointer or Space, or asked in a dialog on Enter or a tap.
 */
export function WithdrawChange({
  onWithdraw,
  className,
}: {
  onWithdraw: () => void
  className?: string
}) {
  const t = useTranslations('SessionEdit')
  const [asking, setAsking] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  return (
    <div ref={root}>
      <HoldToConfirm
        data-withdraw-change=""
        onPointerEnter={ConfirmDialog.preload}
        onFocus={ConfirmDialog.preload}
        onPointerDown={ConfirmDialog.preload}
        onActivate={() => setAsking(true)}
        tone="neutral"
        icon={<Undo2 strokeWidth={1.75} />}
        className={className}
        label={t('holdWithdraw')}
        confirmedLabel={t('withdrawn')}
        hint={(seconds) => t('holdHint', { seconds })}
        onConfirm={onWithdraw}
      />
      {asking ? (
        <ConfirmDialog
          title={t('withdrawTitle')}
          safe={t('cancel')}
          danger={t('withdraw')}
          closeLabel={t('leaveClose')}
          onSafe={() => setAsking(false)}
          onDanger={() => {
            setAsking(false)
            onWithdraw()
          }}
          returnFocus={() =>
            root.current?.querySelector<HTMLButtonElement>('[data-withdraw-change]')?.focus()
          }
        />
      ) : null}
    </div>
  )
}
