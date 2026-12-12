import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'

import { Accordion } from '@/components/arc/accordion/accordion'
import { PubChevron } from '@/components/pub-chevron'
import type { preferenceSetAction } from '@/lib/space-actions'
import type { NoticePart } from '@/lib/space-consent'
import type { CoursePlace } from '@/lib/spaces-data'
import quiet from '@/portal/theme/quiet-link.module.css'

import { DigestForm } from './digest-form'
import { NoticeText } from './notice-text'
import styles from './space.module.css'

/**
 * The space's standing facts (spec §2, §9, §13): what it is for, how posting
 * works, privacy and the digest; where a course meets.
 */
export function SpaceRail({
  about,
  posting,
  notice,
  digest,
  saveDigest,
  place = null,
}: {
  about: ReactNode
  posting: string
  notice: NoticePart[]
  digest: 'daily' | 'weekly' | 'off' | null
  saveDigest: typeof preferenceSetAction
  /** Where an in-person course meets */
  place?: CoursePlace | null
}) {
  const t = useTranslations('Spaces')
  return (
    <>
      <section className={styles.group}>
        <div className={styles.groupHead}>
          <h2 className={styles.sectionTitle}>{t('aboutSpace')}</h2>
        </div>
        <div className={styles.groupBody}>
          {about}
          <div className={styles.accordionFlush}>
            <Accordion
              defaultOpen={-1}
              items={[
                {
                  title: t('howPosting'),
                  content: <p className={styles.prose}>{t(`posting_${posting}`)}</p>,
                },
                { title: t('privacy'), content: <NoticeText notice={notice} /> },
                {
                  title: t('emailDigest'),
                  content: <DigestForm digest={digest} save={saveDigest} />,
                },
              ]}
            />
          </div>
        </div>
      </section>

      {place && (
        <section className={styles.group}>
          <div className={styles.groupHead}>
            <h2 className={styles.sectionTitle}>{t('place')}</h2>
          </div>
          <div className={styles.groupBody}>
            {place.embed && (
              <iframe
                className={styles.placeMap}
                src={place.embed}
                title={t('placeMap', { name: place.name })}
                loading="lazy"
                referrerPolicy="no-referrer"
              />
            )}
            <div className={styles.placeText}>
              <p dir="auto" className={styles.placeName}>
                {place.name}
              </p>
              {place.address && (
                <p dir="auto" className={styles.placeAddress}>
                  {place.address}
                </p>
              )}
            </div>
            {/* The embedded map carries its own "Open in Maps" link. */}
            {!place.embed && place.mapUrl && (
              <a
                className={quiet.link}
                href={place.mapUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{t('openInMaps')}</span>
                <PubChevron />
              </a>
            )}
          </div>
        </section>
      )}
    </>
  )
}
