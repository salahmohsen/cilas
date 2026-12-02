import { ArrowRight } from 'lucide-react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { Avatar } from '@/components/arc/avatar/avatar'
import { Link } from '@/i18n/navigation'

import type { ChangeOp, ChangePart, ContentLang, CoverRef, Segment } from '@/lib/thread-parts'
import styles from './thread.module.css'

type PartOf<Op extends ChangeOp> = Extract<ChangePart, { op: Op }>
type ViewProps<Op extends ChangeOp> = { part: PartOf<Op>; readHref: string | null }

/** The language and direction of a piece of content, whatever the page's own are. */
const contentProps = (lang: ContentLang | undefined) =>
  lang === 'ar'
    ? { lang, dir: 'rtl' as const }
    : lang === 'en'
      ? { lang, dir: 'ltr' as const }
      : { dir: 'auto' as const }

/**
 * An added or removed run. `<ins>` and `<del>` carry a line, not only a colour, but
 * most screen readers do not speak them: words for the start and the end do.
 */
function Mark({ op, children }: { op: 'add' | 'remove'; children: ReactNode }) {
  const t = useTranslations('Portal.oneInbox.change')
  const Tag = op === 'add' ? 'ins' : 'del'
  return (
    <Tag>
      <span className="sr-only">{t(op === 'add' ? 'addedStart' : 'removedStart')} </span>
      {children}
      <span className="sr-only"> {t(op === 'add' ? 'addedEnd' : 'removedEnd')} </span>
    </Tag>
  )
}

/** Word marks as text nodes. */
function Marks({ segments }: { segments: readonly Segment[] }) {
  return segments.map(({ op, text }, index) =>
    op === 'keep' ? (
      <span key={index}>{text}</span>
    ) : (
      <Mark key={index} op={op}>
        {text}
      </Mark>
    ),
  )
}

/** A value before and after a save, with the words "changed to" for a screen reader. */
function BeforeAfter({ from, to }: { from?: string; to?: string }) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <>
      {from && (
        <Mark op="remove">
          <bdi>{from}</bdi>
        </Mark>
      )}
      {from && to && (
        <span className={styles.arrow}>
          <ArrowRight size={14} aria-hidden="true" />
          <span className="sr-only">{t('to')}</span>
        </span>
      )}
      {to && (
        <Mark op="add">
          <bdi>{to}</bdi>
        </Mark>
      )}
    </>
  )
}

function PartSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <div className={styles.part}>
      <p className={styles.partHeading}>{heading}</p>
      {children}
    </div>
  )
}

function Submission({ part, readHref }: ViewProps<'submission'>) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <div className={styles.part}>
      {part.excerpt && (
        <p className={styles.excerpt} {...contentProps(part.lang)}>
          {part.excerpt}
        </p>
      )}
      {readHref && (
        <Link href={readHref} className={styles.readLink}>
          {t('readFull')}
        </Link>
      )}
    </div>
  )
}

function TextBlock({ part }: ViewProps<'text'>) {
  const t = useTranslations('Portal.oneInbox.change')
  const values = { paragraph: part.paragraph, language: t(`language.${part.lang}`) }
  const where = part.added
    ? t('newParagraph', values)
    : part.of === undefined
      ? t('paragraph', values)
      : t('paragraphOf', { ...values, of: part.of })
  return (
    <div className={styles.block} data-added={part.added || undefined}>
      <p className={styles.partHeading}>{where}</p>
      <p className={styles.paragraph} {...contentProps(part.lang)}>
        <Marks segments={part.segments} />
      </p>
    </div>
  )
}

function Title({ part }: ViewProps<'title'>) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <PartSection heading={t('titleHeading')}>
      <p className={styles.values} {...contentProps(part.lang)}>
        <BeforeAfter from={part.from} to={part.to} />
      </p>
    </PartSection>
  )
}

function Details({ part }: ViewProps<'details'>) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <PartSection heading={t('detailsHeading')}>
      <dl className={styles.fields}>
        {part.rows.map((row) => (
          <div key={row.field}>
            <dt>{t(`field.${row.field}`)}</dt>
            <dd className={styles.values}>
              <BeforeAfter from={row.from} to={row.to} />
            </dd>
          </div>
        ))}
      </dl>
    </PartSection>
  )
}

function CoverFigure({ cover, caption }: { cover: CoverRef | null; caption: string }) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <figure className={styles.cover}>
      {cover ? (
        <Image
          src={cover.src}
          alt={cover.alt}
          width={136}
          height={102}
          className={styles.coverImage}
        />
      ) : (
        <span className={styles.noCover}>{t('noCover')}</span>
      )}
      <figcaption>{caption}</figcaption>
    </figure>
  )
}

function Cover({ part }: ViewProps<'cover'>) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <PartSection heading={t('coverHeading')}>
      <div className={styles.covers}>
        <CoverFigure cover={part.from} caption={t('oldCover')} />
        <span className={styles.arrow}>
          <ArrowRight size={16} aria-hidden="true" />
        </span>
        <CoverFigure cover={part.to} caption={t('newCover')} />
      </div>
    </PartSection>
  )
}

const SESSION_MARKS = { added: '+', removed: '−', renamed: '~' } as const

function Sessions({ part }: ViewProps<'sessions'>) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <PartSection heading={t('sessionsHeading')}>
      <ol className={styles.entries} {...(part.lang ? contentProps(part.lang) : {})}>
        {part.items.map((item, index) => {
          const change = part.allNew || item.change === 'kept' ? null : item.change
          return (
            <li key={index} data-change={change ?? undefined}>
              <span className={styles.entryMark} aria-hidden="true">
                {change ? SESSION_MARKS[change] : index + 1}
              </span>
              <span className={styles.entryText}>
                {change === 'removed' ? (
                  <del>
                    <bdi>{item.title}</bdi>
                  </del>
                ) : (
                  <bdi>{item.title}</bdi>
                )}
                {item.was && (
                  <span className={styles.was}>
                    {t('was')}{' '}
                    <del>
                      <bdi>{item.was}</bdi>
                    </del>
                  </span>
                )}
              </span>
              {change && <span className={styles.entryTag}>{t(change)}</span>}
            </li>
          )
        })}
      </ol>
    </PartSection>
  )
}

function People({ part }: ViewProps<'people'>) {
  const t = useTranslations('Portal.oneInbox.change')
  const people = [
    ...part.kept.map((name) => ({ name, change: null })),
    ...part.added.map((name) => ({ name, change: 'added' as const })),
    ...part.removed.map((name) => ({ name, change: 'removed' as const })),
  ]
  return (
    <PartSection heading={t(part.role)}>
      <ul className={styles.people}>
        {people.map(({ name, change }) => (
          <li key={name} data-change={change ?? undefined}>
            <Avatar name={name} size="sm" aria-hidden="true" />
            {change === 'removed' ? (
              <del>
                <bdi>{name}</bdi>
              </del>
            ) : (
              <bdi>{name}</bdi>
            )}
            {change && (
              <span className={styles.entryTag}>
                {change === 'added' && part.role === 'fellows' ? t('becomesFellow') : t(change)}
              </span>
            )}
          </li>
        ))}
      </ul>
    </PartSection>
  )
}

function Order({ part }: ViewProps<'order'>) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <PartSection heading={t('orderHeading')}>
      <ol className={styles.entries}>
        {part.items.map((item) => {
          const change = part.allNew || item.from === item.to ? null : item
          return (
            <li key={item.title} data-change={change ? 'renamed' : undefined}>
              <span className={styles.entryMark}>{item.to}</span>
              <span className={styles.entryText}>
                <bdi>{item.title}</bdi>
              </span>
              {change && (
                <span className={styles.entryTag}>
                  {change.from === null
                    ? t('added')
                    : t('moved', { from: change.from, to: change.to })}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </PartSection>
  )
}

function Removal({ part }: ViewProps<'removal'>) {
  const t = useTranslations('Portal.oneInbox.change')
  return (
    <PartSection heading={t('reasonHeading')}>
      <blockquote className={styles.quote} dir="auto">
        {part.reason}
      </blockquote>
      <p className={styles.partNote}>{t('removalEffect')}</p>
    </PartSection>
  )
}

/** One view for each operation a save can make. */
const PART_VIEWS: { [Op in ChangeOp]: (props: ViewProps<Op>) => ReactNode } = {
  submission: Submission,
  text: TextBlock,
  title: Title,
  details: Details,
  cover: Cover,
  sessions: Sessions,
  people: People,
  order: Order,
  removal: Removal,
}

function PartView({ part, readHref }: { part: ChangePart; readHref: string | null }) {
  const View = PART_VIEWS[part.op] as (props: ViewProps<ChangeOp>) => ReactNode
  return <View part={part} readHref={readHref} />
}

type Run = { text: boolean; parts: ChangePart[] }

/** The parts of one save in order. Changed paragraphs that follow each other share one box. */
export function ChangeParts({
  parts,
  readHref,
}: {
  parts: readonly ChangePart[]
  readHref: string | null
}): React.JSX.Element {
  const runs: Run[] = []
  for (const part of parts) {
    const last = runs.at(-1)
    if (part.op === 'text' && last?.text) last.parts.push(part)
    else runs.push({ text: part.op === 'text', parts: [part] })
  }
  return (
    <>
      {runs.map((run, index) =>
        run.text ? (
          <div key={index} className={styles.textGroup}>
            {run.parts.map((part, at) => (
              <PartView key={at} part={part} readHref={readHref} />
            ))}
          </div>
        ) : (
          <PartView key={index} part={run.parts[0]!} readHref={readHref} />
        ),
      )}
    </>
  )
}
