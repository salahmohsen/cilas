import { AvatarImage } from '@/components/arc/lib/avatar-image'
import { personLinks, SocialLinks } from '@/components/person/social-links'
import { isRtl, type Locale, otherLocale } from '@/i18n/routing'
import { personAvatarSeed } from '@/lib/avatar'
import { pathOf } from '@/lib/paths'
import config from '@payload-config'
import { getFormatter, getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import { getPeoplePages } from '@/api/people-pages.api'
import {
  getCommunityWriting,
  getContributions,
  getPerson,
  getPersonAffiliations,
  type Affiliations,
} from '@/api/people.api'
import { LanguageChip, type ArticleListLabels } from '@/components/article/article-list'
import { CourseRail } from '@/components/course/course-rail'
import { CourseToc } from '@/components/course/course-toc'
import {
  PersonContributions,
  type ContributionSection,
} from '@/components/person/person-contributions'
import { PERSON_ROWS_SHOWN, PersonRows, type PersonRow } from '@/components/person/person-rows'
import { ResolvedRichTextField as RichTextField } from '@/components/resolved-rich-text-field'
import { Schema } from '@/components/schema'
import { Link } from '@/i18n/navigation'
import { articleDateLabel, toArticleCard, type ArticleCard } from '@/lib/article-cards'
import { courseTerm } from '@/lib/course-search'
import { localDigits } from '@/lib/digits'
import { toEventCard } from '@/lib/event-cards'
import { focalPointStyle } from '@/lib/media-image'
import { PEOPLE_PAGES } from '@/lib/people-pages'
import {
  CONTRIBUTION_KINDS,
  governanceTerm,
  personDirectory,
  personRoles,
  profileIsEmpty,
  type ContributionKind,
} from '@/lib/person-profile'
import { breadcrumbSchema, personSchema } from '@/lib/schema'
import type { Reader } from '@/lib/reader'
import type { Article, Media } from '@/payload-types'

/**
 * A person's page, as the course, article and event pages: a header band
 * (breadcrumb, name, roles and counts, once), then their bio and work in two
 * thirds beside a dashed rail with their portrait, "On this page", their
 * places at CILAS and their links. Work is one section a kind, as the index
 * pages' rows.
 */
export async function PersonPage({
  locale: siteLocale,
  slug,
  user,
}: {
  locale: string
  slug: string
  user: Reader
}) {
  const locale = siteLocale as Locale
  const payload = await getPayload({ config })
  const person = await getPerson(payload, slug, locale)
  if (!person) notFound()

  const other: Locale = otherLocale(locale)
  const [
    t,
    tArticle,
    tArticles,
    tEvents,
    tEventTypes,
    tStudy,
    tFellows,
    tGovernance,
    tCilasians,
    tMeta,
    format,
    pages,
    contributions,
    affiliations,
    otherName,
    community,
  ] = await Promise.all([
    getTranslations('Person'),
    getTranslations('Article'),
    getTranslations('Articles'),
    getTranslations('Events'),
    getTranslations('Calendar.eventTypes'),
    getTranslations('Study.filters'),
    getTranslations('Fellows'),
    getTranslations('Governance'),
    getTranslations('Cilasians'),
    getTranslations('Meta'),
    getFormatter(),
    getPeoplePages(),
    getContributions(payload, person, locale),
    getPersonAffiliations(payload, person.id, locale),
    payload
      .findByID({
        collection: 'people',
        id: person.id,
        locale: other,
        fallbackLocale: false,
        depth: 0,
        select: { name: true },
      })
      .then((p) => p?.name ?? null)
      .catch(() => null),
    user ? getCommunityWriting(payload, person.id, locale, user) : [],
  ])

  const { written, credited, taught, events } = contributions
  const { governance, memberships } = affiliations
  const counts = {
    taught: taught.length,
    written: written.length,
    credited: credited.length,
    events: events.length,
    community: community.length,
    governance,
    memberships: memberships.length,
  }
  const roles = personRoles(counts)
  const directory = personDirectory(roles, pages)
  const directoryPage = PEOPLE_PAGES.find(({ key }) => key === directory)
  const directoryLabel = directory
    ? { fellows: tFellows, governance: tGovernance, cilasians: tCilasians }[directory]('title')
    : null

  const path = pathOf('people', person, locale) ?? `/${locale}/people/${slug}`
  const crumbs = breadcrumbSchema([
    { name: tMeta('siteName'), path: '/' },
    ...(directoryPage && directoryLabel
      ? [{ name: directoryLabel, path: `/${locale}${directoryPage.path}` }]
      : []),
    { name: person.name, path },
  ])

  const photo =
    typeof person.photo === 'object' && person.photo ? (person.photo as Media) : undefined
  const portrait = (sizes: string) => (
    <AvatarImage
      alt={photo?.alt || person.name}
      className="h-full w-full object-cover"
      fallbackSeed={personAvatarSeed(person.id)}
      sizes={sizes}
      src={photo?.url}
      style={focalPointStyle(photo)}
    />
  )

  // The work, each kind as the index pages' rows.
  const listLabels: ArticleListLabels = {
    read: tArticles('readArticle'),
    language: { ar: tArticles('language.ar'), en: tArticles('language.en') },
  }
  const articleRow = (
    a: Article,
    columns: (card: ArticleCard) => Pick<PersonRow, 'kind' | 'aside' | 'asideFigures'> = (
      card,
    ) => ({ kind: card.category, aside: card.readTimeLabel, asideFigures: true }),
  ): PersonRow => {
    const card = toArticleCard(a, {
      locale,
      format,
      minutesLabel: (m) => tArticle('minutes', { count: m }),
      and: tArticle('and'),
      otherCategory: tArticles('notes'),
    })
    return {
      id: card.id,
      href: card.href,
      title: card.title,
      when: articleDateLabel(a.published_date ?? a.createdAt, locale, format),
      dateTime: card.date,
      ...columns(card),
      chip: <LanguageChip card={card} labels={listLabels} locale={locale} />,
      excerpt: card.excerpt,
      image: card.image,
    }
  }
  const now = new Date()
  const eventWords = {
    type: (type: (typeof events)[number]['event_type']) => tEventTypes(type),
    dateSoon: tEvents('dateSoon'),
    online: tEvents('online'),
  }
  const work: Record<ContributionKind, { rows: PersonRow[]; action: string }> = {
    taught: {
      action: tStudy('viewCourse'),
      rows: taught.map((row) => ({
        id: String(row.id),
        href: row.href,
        title: row.title,
        when: courseTerm(row, locale),
        kind: row.type.label,
        aside: row.place,
        excerpt: row.description,
        image: row.image ? { src: row.image, ...row.imageFocalPoint } : undefined,
      })),
    },
    written: { action: listLabels.read, rows: written.map((a) => articleRow(a)) },
    credited: {
      action: listLabels.read,
      rows: credited.map(({ article, role, label }) => {
        // The credit, and whose work it was: the original's author for a translation.
        const row = articleRow(article, (card) => ({
          kind: label || tArticle(`roles.${role}`),
          aside: card.author.name,
        }))
        return { ...row, id: `${row.id}-${role}` }
      }),
    },
    events: {
      action: tEvents('viewEvent'),
      rows: events.map((event) => {
        const card = toEventCard(event, { now, locale, words: eventWords })
        return {
          id: String(card.id),
          href: card.href,
          title: card.title,
          when: card.dateLabel,
          dateTime: card.day,
          kind: card.typeLabel,
          aside: card.place,
          excerpt: card.excerpt,
          image: card.image,
        }
      }),
    },
    community: { action: listLabels.read, rows: community.map((a) => articleRow(a)) },
  }
  const sectionLabels: Record<ContributionKind, string> = {
    taught: t('taught'),
    written: t('written'),
    credited: t('credited'),
    events: t('events'),
    community: t('community'),
  }
  const sections: ContributionSection[] = CONTRIBUTION_KINDS.filter(
    (kind) => work[kind].rows.length,
  ).map((kind) => {
    const { rows, action } = work[kind]
    return {
      kind,
      id: `person-${kind}`,
      label: sectionLabels[kind],
      count: localDigits(rows.length, locale),
      ...(rows.length > PERSON_ROWS_SHOWN ? { showAll: t('showAll', { count: rows.length }) } : {}),
      rows: <PersonRows action={action} rows={rows} />,
    }
  })
  const total = sections.reduce((n, s) => n + work[s.kind].rows.length, 0)

  const facts = [
    ...(roles.length
      ? [
          {
            key: 'role',
            label: t('facts.role'),
            value: roles.map((r) => t(`roles.${r}`)).join(' · '),
          },
        ]
      : []),
    ...sections.map((s) => ({ key: s.kind, label: t(`facts.${s.kind}`), value: s.count })),
  ]

  const bio = person.bio?.root?.children?.length ? person.bio : null
  const toc = [
    ...(bio ? [{ id: 'person-about', label: t('about') }] : []),
    ...sections.map(({ id, label }) => ({ id, label })),
  ]
  const hasLinks = personLinks(person).length > 0

  const aside = (prefix: string) => (
    <>
      {governance.length || memberships.length ? (
        <section aria-labelledby={`${prefix}-affiliations`}>
          <h2 className="pub-course-rail-heading" id={`${prefix}-affiliations`}>
            {t('affiliations')}
          </h2>
          <Places affiliations={affiliations} locale={locale} words={{ tGovernance, tCilasians }} />
        </section>
      ) : null}
      {hasLinks ? (
        <section aria-labelledby={`${prefix}-links`}>
          <h2 className="pub-course-rail-heading" id={`${prefix}-links`}>
            {t('links')}
          </h2>
          <div className="pub-person-links">
            <SocialLinks person={person} websiteLabel={t('website')} />
          </div>
        </section>
      ) : null}
    </>
  )
  const hasAside = governance.length > 0 || memberships.length > 0 || hasLinks

  return (
    <div className="pub-course">
      {/* The person, as data a search engine reads. */}
      <Schema data={[personSchema({ person, locale }), crumbs]} />
      <article aria-labelledby="person-title">
        <header className="pub-course-band pub-course-pad">
          <nav aria-label={t('breadcrumb')}>
            <ol className="pub-course-crumbs" role="list">
              <li>
                {directoryPage && directoryLabel ? (
                  <Link href={directoryPage.path}>{directoryLabel}</Link>
                ) : (
                  t('profiles')
                )}
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page" className="text-pub-ink" dir="auto">
                {person.name}
              </li>
            </ol>
          </nav>
          <div className="pub-person-head">
            <div aria-hidden className="pub-person-portrait pub-person-portrait-small lg:hidden">
              {portrait('72px')}
            </div>
            <div className="min-w-0">
              <h1 className="pub-course-title" dir="auto" id="person-title">
                {person.name}
              </h1>
              {otherName && otherName !== person.name ? (
                <p
                  className="pub-person-other-name"
                  dir={isRtl(other) ? 'rtl' : 'ltr'}
                  lang={other}
                >
                  {otherName}
                </p>
              ) : null}
            </div>
          </div>
          {facts.length ? (
            <div className="pub-course-actions">
              <dl className="pub-course-facts">
                {facts.map(({ key, label, value }) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}
        </header>

        <div className="pub-course-split">
          <div className="pub-course-main pub-course-pad">
            {bio ? (
              <section
                aria-labelledby="person-about-heading"
                className="pub-course-measure"
                id="person-about"
              >
                <h2 className="pub-course-h2" id="person-about-heading">
                  {t('about')}
                </h2>
                <RichTextField className="article-prose pub-course-prose mt-4" data={bio} />
              </section>
            ) : null}
            {hasAside ? <div className="pub-person-aside">{aside('person-narrow')}</div> : null}
            {sections.length ? (
              <PersonContributions
                labels={{ all: t('all'), total: localDigits(total, locale), group: t('work') }}
                sections={sections}
              />
            ) : null}
            {profileIsEmpty(counts) ? <p className="pub-person-nothing">{t('nothing')}</p> : null}
          </div>

          <aside aria-label={t('details')} className="pub-course-rail max-lg:hidden">
            <CourseRail>
              <div>
                <div className="pub-person-portrait">{portrait('220px')}</div>
              </div>
              {toc.length >= 2 ? (
                <div>
                  <CourseToc heading={t('onThisPage')} sections={toc} />
                </div>
              ) : null}
              {aside('person-wide')}
            </CourseRail>
          </aside>
        </div>
      </article>
    </div>
  )
}

/** Their governance terms and programme places, each a name over its details. */
function Places({
  affiliations: { governance, memberships },
  locale,
  words: { tGovernance, tCilasians },
}: {
  affiliations: Affiliations
  locale: string
  words: {
    tGovernance: Awaited<ReturnType<typeof getTranslations<'Governance'>>>
    tCilasians: Awaited<ReturnType<typeof getTranslations<'Cilasians'>>>
  }
}) {
  return (
    <ul className="pub-person-places" role="list">
      {governance.map((g, i) => {
        const term = governanceTerm(g.termFrom, g.termTo, locale, (year) =>
          tGovernance('since', { year }),
        )
        return (
          <li key={`governance-${i}`}>
            <span className="pub-course-person-name">
              {[tGovernance(`roles.${g.role}`), g.boardRole].filter(Boolean).join(' · ')}
            </span>
            {g.title ? (
              <span className="pub-course-person-role" dir="auto">
                {g.title}
              </span>
            ) : null}
            {g.advisesOn ? (
              <span className="pub-course-person-role" dir="auto">
                {tGovernance('advisesOn')} {g.advisesOn}
              </span>
            ) : null}
            {term ? <span className="pub-course-person-role tabular-nums">{term}</span> : null}
          </li>
        )
      })}
      {memberships.map((m, i) => (
        <li key={`membership-${i}`}>
          <span className="pub-course-person-name" dir="auto">
            {m.programme ?? tCilasians(`roles.${m.role}`)}
          </span>
          {m.programme || m.title ? (
            <span className="pub-course-person-role" dir="auto">
              {[m.programme ? tCilasians(`roles.${m.role}`) : null, m.title]
                .filter(Boolean)
                .join(' · ')}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
