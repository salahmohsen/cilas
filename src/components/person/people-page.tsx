import { getTranslations } from 'next-intl/server'

import { PeopleWheel, type WheelPerson } from '@/components/person/people-wheel'
import { Link } from '@/i18n/navigation'
import { livePeoplePages, type PeoplePageKey, type PeoplePages } from '@/lib/people-pages'

/** Each people page's messages. */
const NAMESPACES = {
  fellows: 'Fellows',
  cilasians: 'Cilasians',
  governance: 'Governance',
} as const

/**
 * A people directory (/people/fellows, /people/cilasians, /governance): the
 * directory band of /study, a bar of the people pages that are on, then the
 * wheel and the dossier of the person at its marker.
 */
export async function PeoplePage({
  title,
  intro,
  count,
  people,
  page,
  pages,
}: {
  title: string
  intro: string
  count: string
  people: WheelPerson[]
  page: PeoplePageKey
  /** Which people pages are on, for the bar's tabs. */
  pages: PeoplePages
}) {
  const t = await getTranslations('Header.people')
  const live = livePeoplePages(pages)

  return (
    <>
      <header className="border-b border-pub-rule px-(--pub-content-padding) pt-12 pb-8 sm:pt-16 lg:px-(--pub-gutter) lg:pt-24 lg:pb-10">
        <h1 className="pub-study-title">{title}</h1>
        <p className="pub-study-lead mt-5 text-pub-secondary">{intro}</p>
        <p className="mt-6 font-mono text-(length:--pub-text-xs)/5 text-pub-muted tabular-nums rtl:font-sans">
          {count}
        </p>
      </header>
      <PeopleWheel
        // A new directory starts at its first person.
        key={page}
        namespace={NAMESPACES[page]}
        people={people}
        tabs={
          live.length > 1 ? (
            <nav aria-label={t('label')} className="pub-article-tabs">
              {live.map(({ key, path }) => (
                <Link aria-current={key === page ? 'page' : undefined} href={path} key={key}>
                  {t(key)}
                </Link>
              ))}
            </nav>
          ) : null
        }
      />
    </>
  )
}
