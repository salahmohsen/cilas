import config from '@payload-config'
import { Plus } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getFormatter, getTranslations } from 'next-intl/server'
import { getPayload } from 'payload'
import { PORTAL_PATH } from '@/lib/portal-path'
import { numberingSystemOf } from '@/lib/digits'

import type { Locale } from '@/i18n/routing'
import { currentReader } from '@/lib/reader'
import type { User } from '@/payload-types'
import { readOwnedDocument } from '@/portal/document/read-owned'
import { PortalEmptyState } from '@/portal/feedback/empty-state'

import { createActionOf, headerCreateOf } from './create-action'
import { emptyStateOf, titleKeyOf } from './empty-states'
import { GROUPS, MAX_PAGES, PAGE_SIZE, type ListCollection, type ListKind } from './groups'
import { ListTabs, ViewSwitch } from './list-controls'
import { ListFilters, SortMenu } from './list-filters'
import { filterFieldsOf, sortLabelOf } from './list-toolbar'
import { ListMotion } from './list-motion'
import { ListPanel, PanelToggle } from './list-panel'
import { PanelStateProvider } from './list-panel-state'
import { ListPanelBody } from './list-panel-body'
import { panelFactsOf, untitledKeyOf } from './list-row'
import { listPanelAction } from './panel-action'
import {
  controlsShown,
  DEFAULT_PARAMS,
  hrefOf,
  LIST_VIEWS,
  SORT_CHOICES,
  sortParamOf,
  moreKindOf,
  nextPage,
  filtered,
  parseListParams,
  searchKeeps,
  type ListParams,
} from './list-params'
import { ListSearch } from './list-search'
import { failureOf, ListViewBody, resultOrFailed, secondaryButton } from './list-view'
import styles from './lists.module.css'
import { PortalPageHeader } from './page-header'
import { listKindOf, loadList, shownCopy, type ListResult } from './rows'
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
    hrefOf(path, { ...params, focus: false, ...next }, locale)
  const empty = emptyStateOf(collection, kind, createActionOf(collection, user)?.href ?? null)
  const firstNewIndex = (params.page - 1) * PAGE_SIZE
  const next = nextPage(params)
  const more =
    result === 'failed' ? null : (
      <>
        {result.hasMore &&
          (moreKindOf(params) === 'link' && next !== null ? (
            <Link
              href={href({ page: next, focus: true })}
              scroll={false}
              className={`${secondaryButton} ${styles.more}`}
            >
              {t('lists.showMore')}
            </Link>
          ) : (
            <p className={styles.cap}>
              {t(moreKindOf(params) === 'pageCapSearch' ? 'lists.pageCapSearch' : 'lists.pageCap', {
                count: PAGE_SIZE * MAX_PAGES,
              })}
            </p>
          ))}
        {params.page > 1 && (
          <NewRowsFocus
            firstNewIndex={firstNewIndex}
            message={t('lists.moreRows', {
              count: Math.max(0, result.rows.length - firstNewIndex),
            })}
            focus={params.focus}
          />
        )}
      </>
    )
  const viewer = kind === 'admin' ? 'admin' : 'owner'
  const intl = { t, tStudy, format, locale, now: new Date() }
  return (
    <ListViewBody
      result={result}
      viewer={viewer}
      query={{ q: params.q, narrowed: params.show !== null || filtered(params.filters) }}
      view={params.view}
      hrefs={{
        retry: href({}),
        clearSearch: href({ q: null }),
        showAll: href({ show: null, filters: DEFAULT_PARAMS.filters }),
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
      more={more}
      {...intl}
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
 * The frame of a list route, its loading skeleton included: the reader's gate
 * (a real 404 before the skeleton streams), then the page flush on the ground
 * (`data-portal-ground`, which the shell reads) with the list's side inset.
 */
export async function ListGround({
  collection,
  children,
}: {
  collection: ListCollection
  children: React.ReactNode
}): Promise<React.JSX.Element> {
  await listGate(collection)
  return (
    <div className={styles.page} data-portal-ground>
      {children}
    </div>
  )
}

/**
 * A portal list page: the header with the search beside New, the toolbar row
 * (the status tabs, then the filters, sort and view switch at its end) when
 * they show, then the list and its side panel.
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
  const params = parseListParams(searchParams, kind, collection)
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
            filters: params.filters,
            sort: params.sort,
            page: params.page,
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
  const rows = result === 'failed' ? [] : result.rows
  const filterFields = await filterFieldsOf(collection, params.filters, { t, tStudy, locale }, () =>
    payload.find({
      collection: 'cycles',
      select: { season: true, start_year: true },
      sort: ['-start_year', 'season'],
      pagination: false,
      depth: 0,
      overrideAccess: false,
      user,
    }),
  )
  const untitled = t(untitledKeyOf(collection))
  const viewer = kind === 'admin' ? 'admin' : 'owner'
  const openTitle = opened
    ? shownCopy(viewer, opened.key, opened.main, opened.latest).title || untitled
    : null
  const intl = { t, tStudy, format, locale, now: new Date() }
  const panelRows = rows.map((row) => ({
    id: row.id,
    title: row.title ?? untitled,
    facts: panelFactsOf(row, viewer, intl),
    applicants: row.course?.waitingApplicants ?? 0,
  }))
  const openRow = panelRows.find((row) => row.id === params.open)
  /** The loaded list when the toolbar and the search show (`controlsShown`), else null. */
  const shown = result !== 'failed' && controlsShown(result.total, params) ? result : null
  return (
    <PanelStateProvider>
      <ListMotion>
        <PortalPageHeader
          title={t(titleKeyOf(collection, kind))}
          meta={
            result !== 'failed' && result.total > 0
              ? t(`lists.total.${collection}`, { count: result.total })
              : undefined
          }
          trailing={
            <PanelToggle ids={panelRows.map((row) => row.id)} label={t('lists.panel.toggle')} />
          }
          actions={
            shown ? (
              <ListSearch
                key={params.q ?? ''}
                q={params.q}
                keep={searchKeeps(params)}
                action={hrefOf(path, DEFAULT_PARAMS, locale)}
                label={t('lists.search')}
                clearLabel={t('lists.clearSearch')}
              />
            ) : undefined
          }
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
            shown ? (
              <div className={styles.controls}>
                <ListTabs
                  label={t('lists.tabs.label')}
                  value={params.show ?? 'all'}
                  options={[
                    {
                      value: 'all',
                      label: t('lists.tabs.all'),
                      count: format.number(shown.total, digits),
                      href: href({ show: null, page: 1, focus: false, open: null }),
                    },
                    ...GROUPS[kind].map((id) => ({
                      value: id,
                      label: t(`lists.group.${id}`),
                      count: format.number(
                        shown.counts.find((count) => count.id === id)?.count ?? 0,
                        digits,
                      ),
                      href: href({ show: id, page: 1, focus: false, open: null }),
                    })),
                  ]}
                />
                <div className="pub-study-bar-end">
                  <ListFilters
                    fields={filterFields}
                    clear={{
                      label: t('lists.filter.clear'),
                      href: href({
                        filters: DEFAULT_PARAMS.filters,
                        page: 1,
                        focus: false,
                        open: null,
                      }),
                    }}
                  >
                    <SortMenu
                      label={t('lists.sort.label')}
                      value={sortParamOf(params.sort)}
                      options={SORT_CHOICES.map((sort) => ({
                        value: sortParamOf(sort),
                        label: t(`lists.sort.${sortLabelOf(sort)}`),
                        href: href({ sort, page: 1, focus: false, open: null }),
                      }))}
                    />
                  </ListFilters>
                  <ViewSwitch
                    label={t('lists.view.label')}
                    value={params.view}
                    options={LIST_VIEWS.map((view) => ({
                      value: view,
                      label: t(`lists.view.${view}`),
                      href: href({ view, focus: false, open: null }),
                    }))}
                  />
                </div>
              </div>
            ) : undefined
          }
        />
        <div className={styles.layout}>
          <div className={styles.main}>
            <ListView
              result={result}
              params={params}
              collection={collection}
              kind={kind}
              user={user}
              locale={locale}
            />
          </div>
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
                  facts={openRow?.facts ?? []}
                  applicants={openRow?.applicants ?? 0}
                  viewer={viewer}
                  locale={locale}
                />
              ) : null
            }
          />
        </div>
      </ListMotion>
    </PanelStateProvider>
  )
}
