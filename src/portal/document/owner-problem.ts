'use client'

import { useFormatter, useTranslations } from 'next-intl'

import type { OwnerMoveResult } from '@/lib/owner-moves'

/** Why an owner move did not go through. */
export type OwnerProblem = Extract<OwnerMoveResult, { ok: false }>

/** "Not sent. Add a description and sessions in the dashboard, then try again." */
export function useMissingText() {
  const t = useTranslations('Portal.document')
  const format = useFormatter()
  return ({ missing }: Extract<OwnerProblem, { reason: 'incomplete' }>) =>
    t('incomplete', {
      missing: format.list(missing.map((field) => t(`missing.${field}`))),
    })
}
