'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'

import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import type { Locale } from '@/i18n/routing'
import { PendingProvider } from '@/portal/pending/pending-provider'
import { UndoAllBar } from '@/portal/pending/undo-all-bar'

import { ApplicantsBoard } from './applicants-board'
import styles from './applicants.module.css'
import { sampleApplicants, type SampleDensity, type SampleViewer } from './samples'
import { replaceQuery } from './query'

/** Answers a decision on the page. The preview sends nothing to a server. */
const answerHere =
  (emailed: boolean): typeof fetch =>
  async () =>
    Response.json({ ok: true, emailed })

/** The board on sample data, with a switch for the reader and for the number of cards. */
export function ApplicantsPreview({
  now,
  initialViewer = 'admin',
  initialDensity = 'standard',
  initialApplication = null,
  undoMs,
  emailFails = false,
}: {
  now: string
  initialViewer?: SampleViewer
  initialDensity?: SampleDensity
  initialApplication?: number | null
  /** The undo window. The pending provider's own when absent. */
  undoMs?: number
  /** Every decision's email fails, to look at that state. */
  emailFails?: boolean
}): React.JSX.Element {
  const t = useTranslations('Portal.applicants.preview')
  const locale = useLocale() as Locale
  const [shown, setShown] = useState({
    viewer: initialViewer,
    density: initialDensity,
    application: initialApplication,
  })
  const { viewer, density } = shown
  const sample = useMemo(
    () => sampleApplicants({ locale, viewer, density, now }),
    [locale, viewer, density, now],
  )

  const show = (next: { viewer: SampleViewer; density: SampleDensity }) => {
    setShown({ ...next, application: null })
    replaceQuery({
      as: next.viewer === 'fellow' ? 'fellow' : null,
      density: next.density === 'stress' ? 'stress' : null,
      application: null,
    })
  }

  return (
    <div className={styles.preview}>
      <div className={styles.previewBar} role="group" aria-label={t('label')}>
        <p>{t('note')}</p>
        <SegmentedControl
          label={t('view')}
          touchTargets
          value={viewer}
          onValueChange={(value) => show({ density, viewer: value as SampleViewer })}
          options={[
            { value: 'admin', label: t('admin') },
            { value: 'fellow', label: t('fellow') },
          ]}
        />
        <SegmentedControl
          label={t('data')}
          touchTargets
          value={density}
          onValueChange={(value) => show({ viewer, density: value as SampleDensity })}
          options={[
            { value: 'standard', label: t('standard') },
            { value: 'stress', label: t('stress') },
          ]}
        />
      </div>
      {/* Another reader or another sample is another page: nothing waits across the switch. */}
      <PendingProvider
        key={`${viewer}:${density}`}
        fetcher={answerHere(!emailFails)}
        undoMs={undoMs}
      >
        <ApplicantsBoard
          data={sample.data}
          activeCycle={sample.activeCycle}
          canDecide={viewer === 'admin'}
          now={now}
          initialApplication={shown.application}
        />
        <UndoAllBar />
      </PendingProvider>
    </div>
  )
}
