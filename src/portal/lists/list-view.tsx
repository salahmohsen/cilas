import buttonStyles from '@/components/arc/button/button.module.css'

import type { ListViewMode } from './list-params'
import { ListCard, ListLine, type RowIntl } from './list-row'
import styles from './lists.module.css'
import type { ListResult } from './rows'

/** The class of a secondary button link, for every portal list link that looks like one. */
export const secondaryButton = `${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.md}`

function Notice({ text, link }: { text: React.ReactNode; link: { label: string; href: string } }) {
  return (
    <div className={styles.notice}>
      <p>{text}</p>
      <a href={link.href} className={secondaryButton}>
        {link.label}
      </a>
    </div>
  )
}

/**
 * The body of a list: the error line with Retry, the empty slot, the no
 * result and no-match lines, or the rows as the public site's hairline grid
 * of cards or its list of rows, then `more` (Show more). The empty state reads only `total` (the reader's
 * rows with no search, filter or tab), so a narrowing never hides its way back.
 */
export function ListViewBody({
  result,
  viewer,
  query,
  view,
  hrefs,
  empty,
  more,
  ...intl
}: {
  result: ListResult | 'failed'
  viewer: 'owner' | 'admin'
  query: { q: string | null; narrowed: boolean }
  view: ListViewMode
  hrefs: { retry: string; clearSearch: string; showAll: string }
  empty: React.ReactNode
  more: React.ReactNode
} & RowIntl): React.JSX.Element {
  const { t } = intl
  if (result === 'failed')
    return (
      <Notice text={t('lists.loadError')} link={{ label: t('lists.retry'), href: hrefs.retry }} />
    )
  if (result.total === 0) return <>{empty}</>
  if (result.rows.length === 0) {
    if (query.q !== null)
      return (
        <Notice
          text={t.rich('lists.noResults', {
            query: query.q,
            bdi: (chunks) => <bdi>{chunks}</bdi>,
          })}
          link={{ label: t('lists.clearSearch'), href: hrefs.clearSearch }}
        />
      )
    if (query.narrowed)
      return (
        <Notice
          text={t('lists.noneFiltered')}
          link={{ label: t('lists.showAll'), href: hrefs.showAll }}
        />
      )
    return <>{empty}</>
  }
  return (
    // Keyed by the view: the views crossfade, their rows do not travel between them.
    <div key={view} className={styles.view} data-view={view} data-list-rows>
      {view === 'list' ? (
        <ol className="pub-reveal-rows" role="list" data-plain>
          {result.rows.map((row) => (
            <ListLine key={row.id} row={row} viewer={viewer} {...intl} />
          ))}
        </ol>
      ) : (
        <ol className="pub-study-grid" role="list" data-fit>
          {result.rows.map((row) => (
            <ListCard key={row.id} row={row} viewer={viewer} {...intl} />
          ))}
        </ol>
      )}
      {more}
    </div>
  )
}

/** The list page's one catch: a load that throws is logged once and shows the error line. */
export const resultOrFailed = async (
  load: () => Promise<ListResult>,
  log: (error: unknown) => void,
): Promise<ListResult | 'failed'> => {
  try {
    return await load()
  } catch (error) {
    log(error)
    return 'failed'
  }
}

/** What a failed load may log: the name, message and code of the error, not its query, parameters or data. */
export const failureOf = (error: unknown) => {
  const code = error instanceof Error && 'code' in error ? error.code : null
  return {
    name: error instanceof Error ? error.name : typeof error,
    message: error instanceof Error ? error.message : String(error),
    code: typeof code === 'string' || typeof code === 'number' ? code : null,
  }
}
