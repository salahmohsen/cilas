import { getTranslations } from 'next-intl/server'
import type { CSSProperties } from 'react'

import { PubChevron } from '@/components/pub-chevron'
import { Link } from '@/i18n/navigation'
import { BRIDGE_PATH } from '@/lib/paths'

import { BridgeArt } from './offerings-art/bridge-art'
import { GlobeIcon } from './offerings-art/globe-icon'
import { LabsArt } from './offerings-art/labs-art'
import styles from './offerings-art/offerings-art.module.css'
import { CardNoise } from './offerings-art/primitives'
import { ThematicArt } from './offerings-art/thematic-art'
import { WorkshopsArt } from './offerings-art/workshops-art'

/**
 * The four ways to study, under the hero: laravel.com's product grid. One
 * column on phones, two from 768px, four from 1280px, where the artworks take
 * their staggered heights. Course types map to cards here and only here:
 * Short courses and Workshops share a card, and its link filters on both
 * (`type=short,workshop`, see `chosenValues` in course-search.ts).
 */
const OFFERINGS = [
  { key: 'bridge', href: BRIDGE_PATH, artHeight: 308, Art: BridgeArt },
  { key: 'thematic', href: '/study?type=thematic', artHeight: 400, Art: ThematicArt },
  { key: 'labs', href: '/study?type=lab', artHeight: 216, Art: LabsArt },
  { key: 'short', href: '/study?type=short,workshop', artHeight: 330, Art: WorkshopsArt },
] as const

export async function HomeOfferingsGrid() {
  const t = await getTranslations('Home.offerings')
  return (
    <section aria-label={t('label')}>
      <ul
        className="grid px-(--pub-content-padding) md:grid-cols-2 md:px-0 xl:grid-cols-4"
        role="list"
      >
        {OFFERINGS.map(({ key, href, artHeight, Art }, index) => (
          <li
            className="flex flex-col border-pub-rule max-md:border-t max-md:first:border-t-0 md:max-xl:even:border-s md:max-xl:nth-[n+3]:border-t xl:[&+&]:border-s"
            key={key}
          >
            <Link className="group flex flex-1 flex-col" href={href}>
              <div
                aria-hidden
                className={`relative isolate h-60 overflow-hidden xl:h-(--art-height) ${index ? 'xl:-ms-px' : ''}`}
                style={{ '--art-height': `${artHeight}px` } as CSSProperties}
              >
                <Art />
                <CardNoise />
              </div>
              <div className="offering-text flex flex-col gap-2 pt-6 pb-10">
                <OfferingTitle title={t(`${key}.title`)} />
                <p className="text-(length:--pub-text-base) leading-normal font-medium text-pretty text-pub-secondary">
                  {t(`${key}.description`)}
                </p>
              </div>
            </Link>
            {/* A sibling of the card's link, so its hover leaves the card's alone. */}
            <div className="pb-10 md:ps-(--pub-gutter)">
              <Link
                className="pub-action inline-flex items-center gap-1 text-(length:--pub-text-sm) leading-5 font-medium text-pub-ink"
                href={href}
              >
                <span className="hover-underline">{t(`${key}.action`)}</span>
                <PubChevron />
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * A card's title in the flow of text, with the globe after its last word. The
 * last word and the globe never part, so on a title of two lines the globe
 * ends the second line instead of floating beside the whole block.
 */
function OfferingTitle({ title }: { title: string }) {
  const cut = title.lastIndexOf(' ') + 1
  return (
    <h3
      className={`offering-title ${styles.title} font-sans text-(length:--pub-text-lg) font-medium text-pub-ink`}
    >
      <span className="group-hover:underline">{title.slice(0, cut)}</span>
      <span className="whitespace-nowrap">
        <span className="group-hover:underline">{title.slice(cut)}</span>
        <GlobeIcon className={`ms-2 inline-block size-4 text-pub-secondary ${styles.globe}`} />
      </span>
    </h3>
  )
}
