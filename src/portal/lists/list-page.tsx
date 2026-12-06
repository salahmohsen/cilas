import config from '@payload-config'
import { Plus } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getFormatter, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { PORTAL_PATH } from '@/lib/portal-path'
import { numberingSystemOf } from '@/lib/digits'
import { readOwnedDocument } from '@/portal/document/read-owned'

import type { Locale } from '@/i18n/routing'
import { currentReader } from '@/lib/reader'
import type { User } from '@/payload-types'
import { PortalEmptyState } from '@/portal/feedback/empty-state'

import { createActionOf, headerCreateOf } from './create-action'
import { emptyStateOf, titleKeyOf } from './empty-states'
import { GROUPS, MAX_PAGES, PAGE_SIZE, pagedOf, type ListCollection, type ListKind } from './groups'
import { ListTabs, ViewSwitch } from './list-controls'
import { ListMotion } from './list-motion'
import { ListPanel } from './list-panel'
import { ListPanelBody } from './list-panel-body'
import { ListTable } from './list-table'
import { tableColumnsOf, tableRowOf } from './list-table-cells'
import { rowMetaOf, untitledKeyOf } from './list-row'
import { listPanelAction } from './panel-action'
import {
  controlsShown,
  DEFAULT_PARAMS,
  hrefOf,
  LIST_VIEWS,
  moreKindOf,
  nextPages,
  parseListParams,
  searchKeeps,
  type ListParams,
} from './list-params'
import { ListSearch } from './list-search'
import { failureOf, ListViewBody, resultOrFailed, secondaryButton } from './list-view'
import styles from './lists.module.css'
import { PortalPageHeader } from './page-header'
import { listKindOf, loadList, type ListGroup, type ListResult } from './rows'
import { NewRowsFocus } from './show-more'

type SearchParams = Record<string, string | string[] | undefined>

const pathOf = (collection: ListCollection) => `${PORTAL_PATH}/${collection}`

/** The document title of a list: its H1, then the site. Nothing when the reader may not open it. */
export const listMetadata = async (collection: ListCollection): Promise<Metadata> => {
  const user = await currentReader()
  const kind = user && listKindOf(user, collection)
  if (!kind) return {}
  const t = await getTranslations('Portal')
  return {
    title: t('lists.metaTitle', { name: t(titleKeyOf(collection, kind)) }),
    robots: { index: false },
  }
}

/** The body of a list with its slots filled: the empty state, Show more or the cap line, and the focus after Show more. */
async function ListView({
  result,
  params,
  collection,
  kind,
  user,
  locale,
}: {
  result: ListResult | 'failed'
  params: ListParams
  collection: ListCollection
  kind: ListKind
  user: User
  locale: Locale
}): Promise<React.JSX.Element> {
  const [t, tStudy, format] = await Promise.all([
    getTranslations('Portal'),
    getTranslations('Study.filters'),
    getFormatter(),
  ])
  const path = pathOf(collection)
  const href = (next: Partial<ListParams>) =>
    hrefOf(path, { ...params, focus: null, ...next }, locale)
  const empty = emptyStateOf(collection, kind, createActionOf(collection, user)?.href ?? null)
  const moreOf = (group: ListGroup) => {
    if (!pagedOf(group.id)) return null
    const paged = group.id
    const pages = params.pages[paged] ?? 1
    const next = nextPages(params, paged)
    const firstNewIndex = (pages - 1) * PAGE_SIZE
    const more = moreKindOf(params, paged)
    return (
      <>
        {group.hasMore &&
          (more === 'link' && next !== null ? (
            <Link
              href={href({ pages: { ...params.pages, [paged]: next }, focus: paged })}
              scroll={false}
              className={`${secondaryButton} ${styles.more}`}
              aria-label={t('lists.showMoreIn', { group: t(`lists.group.${group.id}`) })}
            >
              {t('lists.showMore')}
            </Link>
          ) : (
            <p className={styles.cap}>
              {t(more === 'pageCapSearch' ? 'lists.pageCapSearch' : 'lists.pageCap', {
                count: PAGE_SIZE * MAX_PAGES,
              })}
            </p>
          ))}
        {pages > 1 && (
          <NewRowsFocus
            group={paged}
            firstNewIndex={firstNewIndex}
            message={t('lists.moreRows', { count: Math.max(0, group.rows.length - firstNewIndex) })}
            focus={params.focus}
          />
        )}
      </>
    )
  }
  const viewer = kind === 'admin' ? 'admin' : 'owner'
  const intl = { t, tStudy, format, locale, now: new Date() }
  const columns = tableColumnsOf(collection, viewer, intl)
  const sortHrefs = Object.fromEntries(
    columns.flatMap(({ key, sortsBy }) =>
      sortsBy
        ? [
            [
              key,
              {
                asc: href({ sort: { key: sortsBy, direction: 'asc' }, pages: {}, open: null }),
                desc: href({ sort: { key: sortsBy, direction: 'desc' }, pages: {}, open: null }),
              },
            ],
          ]
        : [],
    ),
  )
  const tableOf = (group: ListGroup) => (
    <ListTable
      caption={t('lists.table.caption', { collection, group: t(`lists.group.${group.id}`) })}
      columns={columns}
      rows={group.rows.map((row) => tableRowOf(row, viewer, intl))}
      sort={params.sort}
      sortHrefs={sortHrefs}
    />
  )
  return (
    <ListViewBody
      result={result}
      viewer={kind === 'admin' ? 'admin' : 'owner'}
      query={{ q: params.q, show: params.show }}
      view={params.view}
      hrefs={{
        retry: href({}),
        clearSearch: href({ q: null }),
        showAll: href({ show: null }),
      }}
      empty={
        <PortalEmptyState
          title={t(empty.titleKey)}
          body={t(empty.bodyKey)}
          next={empty.nextKey && t(empty.nextKey)}
          action={
            empty.action && {
              label: t(empty.action.labelKey),
              href: empty.action.href,
              external: true,
            }
          }
        />
      }
      moreOf={moreOf}
      tableOf={tableOf}
      t={t}
      tStudy={tStudy}
      format={format}
      locale={locale}
      now={new Date()}
    />
  )
}

/**
 * The reader and their list of this collection, or null when signed out (the
 * page sends them to log in). A reader with no such list (a student on
 * Courses) gets not found. The list's segment layout calls this before the
 * loading skeleton streams, so that status is a real 404; the call is cached
 * per request, as `currentReader` is.
 */
export const listGate = async (collection: ListCollection) => {
  const user = await currentReader()
  if (!user) return null
  const kind = listKindOf(user, collection)
  if (!kind) notFound()
  return { user, kind }
}

/**
 * A portal list page: the header with the tabs, the search and the view
 * switch when they show, then the list and its side panel.
 */
export async function ListPage({
  collection,
  locale,
  searchParams,
}: {
  collection: ListCollection
  locale: Locale
  searchParams: SearchParams
}): Promise<React.JSX.Element> {
  const path = pathOf(collection)
  const reader = await listGate(collection)
  if (!reader) redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}${path}`)}`)
  const { user, kind } = reader
  const params = parseListParams(searchParams, kind)
  const [t, tStudy, format, payload] = await Promise.all([
    getTranslations('Portal'),
    getTranslations('Study.filters'),
    getFormatter(),
    getPayload({ config }),
  ])
  const [result, opened] = await Promise.all([
    resultOrFailed(
      () =>
        loadList(
          payload,
          user,
          {
            collection,
            search: params.q,
            only: params.show,
            pages: params.pages,
            sort: params.sort,
          },
          locale,
        ),
      (error) => console.error('[portal-lists]', failureOf(error)),
    ),
    params.open === null
      ? null
      : readOwnedDocument(payload, user, collection, params.open, locale).catch((error) => {
          console.error('[portal-lists] panel', failureOf(error))
          return null
        }),
  ])
  const create = createActionOf(collection, user)
  const headerCreate = headerCreateOf(
    create,
    emptyStateOf(collection, kind, create?.href ?? null),
    result === 'failed' ? null : result.total,
  )
  const href = (next: Partial<ListParams>) => hrefOf(path, { ...params, ...next }, locale)
  const digits = { numberingSystem: numberingSystemOf(locale) }
  const rows = result === 'failed' ? [] : result.groups.flatMap((group) => group.rows)
  const untitled = t(untitledKeyOf(collection))
  const openTitle = opened ? opened.latest.title || untitled : null
  const viewer = kind === 'admin' ? 'admin' : 'owner'
  const intl = { t, tStudy, format, locale, now: new Date() }
  const panelRows = rows.map((row) => ({
    id: row.id,
    title: row.title ?? untitled,
    facts: rowMetaOf(row, viewer, intl),
  }))
  return (
    <ListMotion>
      <PortalPageHeader
        title={t(titleKeyOf(collection, kind))}
        meta={
          result !== 'failed' && result.total > 0
            ? t(`lists.total.${collection}`, { count: result.total })
            : undefined
        }
        share
        primary={
          headerCreate
            ? {
                label: t(headerCreate.labelKey),
                href: headerCreate.href,
                icon: <Plus size={16} strokeWidth={1.75} aria-hidden />,
              }
            : undefined
        }
        toolbar={
          result !== 'failed' && controlsShown(result.total, params) ? (
            <div className={styles.controls}>
              <ListTabs
                label={t('lists.tabs.label')}
                value={params.show ?? 'all'}
                options={[
                  {
                    value: 'all',
                    label: t('lists.tabs.all'),
                    count: format.number(result.total, digits),
                    href: href({ show: null, pages: {}, focus: null, open: null }),
                  },
                  ...GROUPS[kind].map((id) => ({
                    value: id,
                    label: t(`lists.group.${id}`),
                    count: format.number(
                      result.counts.find((count) => count.id === id)?.count ?? 0,
                      digits,
                    ),
                    href: href({ show: id, pages: {}, focus: null, open: null }),
                  })),
                ]}
              />
              <div className={styles.controlsEnd}>
                <ListSearch
                  key={params.q ?? ''}
                  q={params.q}
                  keep={searchKeeps(params)}
                  action={hrefOf(path, DEFAULT_PARAMS, locale)}
                  label={t('lists.search')}
                  clearLabel={t('lists.clearSearch')}
                />
                <ViewSwitch
                  label={t('lists.view.label')}
                  value={params.view}
                  options={LIST_VIEWS.map((view) => ({
                    value: view,
                    label: t(`lists.view.${view}`),
                    // Only the table shows the order, so the grid and the list go back to newest first.
                    href: href({
                      view,
                      sort: view === 'table' ? params.sort : DEFAULT_PARAMS.sort,
                      focus: null,
                      open: null,
                    }),
                  }))}
                />
              </div>
            </div>
          ) : undefined
        }
      />
      <ListView
        result={result}
        params={params}
        collection={collection}
        kind={kind}
        user={user}
        locale={locale}
      />
      <ListPanel
        collection={collection}
        open={opened && params.open !== null ? { id: params.open, title: openTitle! } : null}
        rows={panelRows}
        loadBody={listPanelAction}
        body={
          opened && params.open !== null ? (
            <ListPanelBody
              collection={collection}
              id={params.open}
              read={opened}
              facts={panelRows.find((row) => row.id === params.open)?.facts ?? []}
              viewer={viewer}
              locale={locale}
            />
          ) : null
        }
      />
    </ListMotion>
  )
}
