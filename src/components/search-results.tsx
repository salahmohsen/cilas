'use client'

import { SearchResultContent } from '@/components/search-result-content'
import { personAvatarSeed } from '@/lib/avatar'
import { useSlashFocus } from '@/lib/use-slash-focus'

import { Highlight, Snippet } from 'react-instantsearch'
import { useLocale, useTranslations } from 'next-intl'
import { RotateCw, Search, SlidersHorizontal, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'

import { Kbd } from '@/components/arc/kbd/kbd'
import { Avatar } from '@/components/arc/avatar/avatar'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Checkbox } from '@/components/arc/checkbox/checkbox'
import { SearchField } from '@/components/arc/search-field/search-field'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'
import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import SlotText from '@/components/arc/slot-text/slot-text'
import TextMorph from '@/components/arc/text-morph/text-morph'
import { localDigits } from '@/lib/digits'
import type { SearchLocale, SearchSort } from '@/lib/search-config'
import {
  contributorsOf,
  isSearchLocale,
  scriptOf,
  shapeSnippet,
  snippetFieldOf,
  titleFieldOf,
  titleOf,
  type SearchHit,
  type SearchRow,
} from '@/lib/search-rows'
import styles from './search-results.module.css'

/** One checkbox in the Type filter: a course kind or a collection. */
export type SearchFacet = {
  id: string
  label: string
  /** Matches for the query, counted whatever the checkboxes say. */
  found?: number
}

/** What a row shows of the facet it belongs to. */
export type RowSection = { label: string; icon: ReactNode }

const formatCount = (value: number) => value.toLocaleString('en')

/** "3 hours ago", in the site language; past four weeks, the date. */
function relativeTime(timestamp: number | undefined, locale: string): string | null {
  if (!timestamp) return null
  const seconds = Math.max(1, Math.round((Date.now() - timestamp) / 1000))
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const steps: Array<[Intl.RelativeTimeFormatUnit, number, number]> = [
    ['second', 1, 60],
    ['minute', 60, 60],
    ['hour', 3600, 24],
    ['day', 86400, 7],
    ['week', 604800, 5],
  ]
  for (const [unit, size, limit] of steps) {
    const value = Math.round(seconds / size)
    if (value < limit) return format.format(-value, unit)
  }
  return new Date(timestamp).toLocaleDateString(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

/** A copy of the hit whose snippet is re-cut at sentence boundaries:
 * InstantSearch's `Snippet` reads the snippet straight off the hit. */
function withShapedSnippet(hit: SearchHit, attribute: string): SearchHit {
  const entry = hit._snippetResult?.[attribute]
  if (!entry?.value) return hit
  return {
    ...hit,
    _snippetResult: {
      ...hit._snippetResult,
      [attribute]: { ...entry, value: shapeSnippet(entry.value) },
    },
  }
}

/* ------------------------------------------------------------------ */
/* Filters                                                             */
/* ------------------------------------------------------------------ */

type FilterProps = {
  filterLabel?: string
  filterDescription?: string
  facets: SearchFacet[]
  hiddenFacets: ReadonlySet<string>
  onToggleFacet: (id: string) => void
  onClearFilters: () => void
}

/** One filter in either tab: a chip in the desktop strip, a row in the
 * mobile sheet. Private options omit counts because their match totals are
 * unknown. */
function SearchFilterRow({
  label,
  checked,
  found,
  onToggle,
}: {
  label: string
  checked: boolean
  found?: number
  onToggle: () => void
}) {
  const locale = useLocale()
  const disabled = found === 0 && checked
  return (
    <div className={styles.filter} data-disabled={disabled || undefined}>
      <Checkbox
        checked={checked}
        disabled={disabled}
        onCheckedChange={onToggle}
        aria-label={label}
      />
      <span
        className="min-w-0 flex-1 break-words"
        aria-hidden="true"
        onClick={() => {
          if (!disabled) onToggle()
        }}
      >
        {label}
      </span>
      {found != null ? (
        <span className={styles.count}>{localDigits(formatCount(found), locale)}</span>
      ) : null}
    </div>
  )
}

function FilterChoices(props: FilterProps) {
  const t = useTranslations('Search')
  return (
    <fieldset className={styles.choices}>
      <legend className="sr-only">{props.filterLabel ?? t('type')}</legend>
      {props.facets.map((facet) => (
        <SearchFilterRow
          key={facet.id}
          label={facet.label}
          found={facet.found}
          checked={!props.hiddenFacets.has(facet.id)}
          onToggle={() => props.onToggleFacet(facet.id)}
        />
      ))}
    </fieldset>
  )
}

/** The mobile filters sheet: the facets, then clear and show actions pinned
 * to the bottom of the sheet. */
function FilterSheetBody({
  total,
  onClose,
  ...props
}: FilterProps & { total: number | null; onClose: () => void }) {
  const t = useTranslations('Search')
  return (
    <div className={styles.sheet}>
      <FilterChoices {...props} />
      <div className={styles.sheetActions}>
        <button
          type="button"
          onClick={() => {
            props.onClearFilters()
            onClose()
          }}
          disabled={props.hiddenFacets.size === 0}
          className={styles.action}
        >
          {t('clearAll')}
        </button>
        <button type="button" onClick={onClose} className={styles.action} data-primary="">
          {total == null ? t('showPrivateResults') : t('showResults', { count: total })}
        </button>
      </div>
    </div>
  )
}

/** The desktop filter strip under the query bar. */
function FiltersStrip(props: FilterProps) {
  const t = useTranslations('Search')
  return (
    <aside className={`${styles.strip} hidden md:flex`} aria-label={t('filters')}>
      <FilterChoices {...props} />
      {props.hiddenFacets.size > 0 ? (
        <button type="button" onClick={props.onClearFilters} className={styles.clearAll}>
          {t('clearAll')}
        </button>
      ) : null}
    </aside>
  )
}

/* ------------------------------------------------------------------ */
/* Results: header, states, rows, footer                               */
/* ------------------------------------------------------------------ */

/** The found-count line and the sort control. */
function ResultsHeader({
  locale,
  searching,
  seconds,
  total,
  sort,
  onSortChange,
}: {
  locale: SearchLocale
  searching: boolean
  seconds: number | null
  total: number | null
  sort: SearchSort
  onSortChange: (sort: SearchSort) => void
}) {
  const t = useTranslations('Search')
  const count = total ?? 0
  return (
    <div className={styles.header}>
      <p className="min-w-0 flex-1">
        {/* A clean sentence for screen readers: the slot's rolling strips
            would otherwise be read out digit by digit. */}
        <span className="sr-only" role="status">
          {searching
            ? t('searching')
            : total == null
              ? t('privateIncomplete')
              : seconds == null
                ? t('showing', { shown: count, total: count })
                : t('announce', { count, seconds: seconds.toFixed(2) })}
        </span>
        <strong className={styles.total} aria-hidden="true">
          {total == null && !searching ? (
            t('privateIncomplete')
          ) : searching ? (
            // The morph only renders Latin glyphs cleanly.
            locale === 'ar' ? (
              t('searching')
            ) : (
              <TextMorph>{t('searching')}</TextMorph>
            )
          ) : locale === 'ar' ? (
            // Arabic reads the digits inside the sentence, so it stays one
            // plain line rather than a rolling reel.
            localDigits(t('resultsOnly', { count }), locale)
          ) : (
            <>
              <SlotText value={count} format={formatCount} spins={0} />{' '}
              <span>{t('resultsOnly', { count })}</span>
            </>
          )}
        </strong>
      </p>
      <div className={styles.sort} data-search-sort="">
        <SegmentedControl
          label={t('sortLabel')}
          value={sort}
          onValueChange={(value) => onSortChange(value as SearchSort)}
          touchTargets
          options={[
            { value: 'relevance', label: t('sortRelevance') },
            { value: 'newest', label: t('sortNewest') },
            { value: 'alpha', label: t('sortAlpha') },
          ]}
        />
      </div>
    </div>
  )
}

/** Nothing to list: still searching, no match, or Typesense unreachable. */
export function SearchEmptyState({
  searching,
  failed,
  query,
}: {
  searching: boolean
  failed: boolean
  query: string
}) {
  const t = useTranslations('Search')
  const [title, hint] = searching
    ? [t('searching'), null]
    : failed
      ? [t('errorTitle'), t('errorHint')]
      : query.trim().length < 2
        ? [t('emptyHint'), null]
        : [t('noResultsTitle', { query }), t('noResultsHint')]
  return (
    <div className="grid place-items-center gap-3 px-6 py-20 text-center" role="status">
      <span className="text-muted-foreground" aria-hidden="true">
        {failed && !searching ? (
          <RotateCw width={20} height={20} strokeWidth={1.75} />
        ) : (
          <Search width={20} height={20} strokeWidth={1.75} />
        )}
      </span>
      <strong className="text-base font-medium" dir="auto">
        {title}
      </strong>
      {hint ? <small className="max-w-sm text-sm text-muted-foreground">{hint}</small> : null}
    </div>
  )
}

/** One result in three short lines: the highlighted title with its kind,
 * one line of snippet, then the contributors and the last edit. */
function SearchRowItem({
  row,
  index,
  section,
  active,
  locale,
  inputId,
  onHover,
  onOpen,
}: {
  row: SearchRow
  index: number
  section: RowSection
  active: boolean
  locale: SearchLocale
  inputId: string
  onHover: (index: number) => void
  onOpen: (row: SearchRow) => void
}) {
  const t = useTranslations('Search')
  const { hit } = row
  const isPerson = row.collection === 'people'
  const titleField = titleFieldOf(row, locale)
  const title = titleOf(row, locale)
  const snippetField = snippetFieldOf(row, locale)
  const owner = contributorsOf(hit, locale)
    .map((entry) => entry.name)
    .join(', ')
  const when = relativeTime(hit.updatedAt, locale)
  const updated = when && localDigits(when, locale)
  // The tag follows what the eye sees: a title in the other script says so.
  const titleLocale = scriptOf(title)
  const otherLanguage = titleLocale !== locale

  return (
    <li
      id={`${inputId}-row-${row.id}`}
      role="option"
      aria-selected={active}
      onMouseMove={() => {
        if (!active) onHover(index)
      }}
      onClick={() => onOpen(row)}
      className={styles.row}
    >
      <SearchResultContent
        image={hit.coverImage}
        icon={section.icon}
        active={active}
        leading={
          isPerson ? (
            <Avatar
              fallbackSeed={personAvatarSeed(hit.objectID)}
              name={title}
              src={hit.coverImage || undefined}
              size="md"
              className={styles.personAvatar}
            />
          ) : undefined
        }
      >
        <div className={styles.rowHead}>
          <p className={styles.title} lang={titleLocale} dir="auto">
            <Highlight attribute={titleField} hit={hit as never} />
          </p>
          <span className={styles.kind}>
            {otherLanguage ? (
              <>
                <span aria-hidden="true">{titleLocale.toUpperCase()}</span>
                <span className="sr-only" lang={locale}>
                  {t(titleLocale === 'ar' ? 'tagArabic' : 'tagEnglish')}
                </span>
                <span aria-hidden="true"> · </span>
              </>
            ) : null}
            {section.label}
          </span>
        </div>
        {snippetField ? (
          <p className={styles.snippet} dir="auto">
            <Snippet attribute={snippetField} hit={withShapedSnippet(hit, snippetField) as never} />
          </p>
        ) : null}
        {owner || updated ? (
          <p className={styles.meta}>
            {owner ? (
              <span className="min-w-0 truncate" dir="auto">
                {owner}
              </span>
            ) : null}
            {owner && updated ? <span aria-hidden="true">·</span> : null}
            {updated ? (
              <span className={styles.when}>
                {owner ? t('editedSuffix', { when: updated }) : t('updated', { when: updated })}
              </span>
            ) : null}
          </p>
        ) : null}
      </SearchResultContent>
      {active ? (
        <span className={styles.enter} aria-hidden="true">
          ↵
        </span>
      ) : null}
    </li>
  )
}

/** How many rows show out of all matches, and the way to load more. */
export function ResultsFooter({
  shown,
  total,
  hasMore,
  searching,
  onShowMore,
}: {
  shown: number
  total?: number
  hasMore: boolean
  searching: boolean
  onShowMore: () => void
}) {
  const t = useTranslations('Search')
  const locale = useLocale()
  return (
    <div className={styles.footer}>
      <p className={styles.showing}>
        {localDigits(
          total == null ? t('showingLoaded', { count: shown }) : t('showing', { shown, total }),
          locale,
        )}
      </p>
      {hasMore ? (
        // Never disabled: a disabled button drops focus out of the panel,
        // and Escape with it. A click while loading is ignored.
        <button
          type="button"
          onClick={() => {
            if (!searching) onShowMore()
          }}
          aria-busy={searching}
          className={styles.action}
        >
          {t('showMore')}
        </button>
      ) : null}
    </div>
  )
}

/** The keys the panel answers to, for a reader with a keyboard. */
function KeyHints() {
  const t = useTranslations('Search')
  return (
    <p className={styles.hints} aria-hidden="true">
      <span>
        <Kbd size="sm">↑</Kbd>
        <Kbd size="sm">↓</Kbd> {t('hintMove')}
      </span>
      <span>
        <Kbd size="sm">↵</Kbd> {t('hintOpen')}
      </span>
      <span>
        <Kbd size="sm">Esc</Kbd> {t('close')}
      </span>
    </p>
  )
}

/* ------------------------------------------------------------------ */
/* Query bar                                                           */
/* ------------------------------------------------------------------ */

/** The Arc search field with the `/` hint, the mobile filters sheet and
 * the close button. */
function SearchQueryBar({
  query,
  onQueryChange,
  inputId,
  inputRef,
  activeId,
  hasRows,
  total,
  onClose,
  privateScope,
  placeholder,
  ...filters
}: FilterProps & {
  query: string
  onQueryChange: (query: string) => void
  inputId: string
  inputRef: RefObject<HTMLInputElement | null>
  activeId: string | undefined
  hasRows: boolean
  privateScope: boolean
  placeholder?: string
  total: number | null
  onClose: () => void
}) {
  const t = useTranslations('Search')
  const locale = useLocale()
  // Rides on state so Show results closes the sheet.
  const [filtersOpen, setFiltersOpen] = useState(false)
  const applied = filters.hiddenFacets.size

  return (
    <div className={styles.bar}>
      <div className="min-w-0 flex-1">
        <SearchField
          label={t('fieldLabel')}
          labelHidden
          bare
          placeholder={placeholder ?? t('placeholder')}
          hint={
            <span className="hidden sm:inline-flex">
              <Kbd size="sm">/</Kbd>
            </span>
          }
          value={query}
          onValueChange={onQueryChange}
          clearLabel={t('clearField')}
          role={privateScope ? 'searchbox' : 'combobox'}
          aria-expanded={privateScope ? undefined : hasRows}
          aria-controls={hasRows ? `${inputId}-rows` : undefined}
          aria-activedescendant={activeId}
          ref={inputRef}
        />
      </div>
      {/* Mobile has no filter strip: the same facets open in a bottom sheet,
          tall enough that its actions show without a drag. */}
      {filters.facets.length > 0 && (
        <BottomSheet
          title={t('filters')}
          description={filters.filterDescription ?? t('filtersDescription')}
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          detents={[0.9]}
          fit
          className={styles.sheetFrame}
          trigger={
            <button type="button" aria-label={t('filters')} className={styles.square}>
              <SlidersHorizontal width={18} height={18} strokeWidth={1.75} aria-hidden="true" />
              {applied > 0 ? (
                <span className={styles.badge} aria-hidden="true">
                  {localDigits(applied, locale)}
                </span>
              ) : null}
            </button>
          }
        >
          <FilterSheetBody {...filters} total={total} onClose={() => setFiltersOpen(false)} />
        </BottomSheet>
      )}
      {/* A full-screen panel has no backdrop to click away to, so on
          desktop leaving it takes a word, paired with its Escape key. On
          phones the icon keeps the field wide. */}
      <button
        type="button"
        onClick={onClose}
        aria-label={t('closeSearch')}
        aria-keyshortcuts="Escape"
        className={styles.close}
      >
        <X width={18} height={18} strokeWidth={1.75} aria-hidden="true" className="md:hidden" />
        <span className="hidden md:inline">{t('close')}</span>
        <span aria-hidden="true" className="hidden md:inline-flex">
          <Kbd size="sm">Esc</Kbd>
        </span>
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Hooks: the gliding cursor fill, the `/` shortcut                    */
/* ------------------------------------------------------------------ */

/** One neutral fill glides between rows. Measured imperatively, so a cursor
 * move never re-renders the list; reduced motion drops the transition. */
function useCursorFill(inputId: string, activeRow: SearchRow | null, hasList: boolean) {
  const listRef = useRef<HTMLDivElement>(null)
  const fillRef = useRef<HTMLDivElement>(null)
  // The scroll listener reads the latest cursor through this ref.
  const activeRowRef = useRef<SearchRow | null>(null)

  const measure = useCallback(
    (current: SearchRow | null) => {
      activeRowRef.current = current
      const fill = fillRef.current
      const list = listRef.current
      if (!fill || !list) return
      const row = current ? document.getElementById(`${inputId}-row-${current.id}`) : null
      if (!row) {
        fill.style.opacity = '0'
        return
      }
      const rect = row.getBoundingClientRect()
      fill.style.transform = `translateY(${rect.top - list.getBoundingClientRect().top}px)`
      fill.style.height = `${rect.height}px`
      fill.style.opacity = '1'
    },
    [inputId],
  )

  useLayoutEffect(() => measure(activeRow), [activeRow, measure])

  // Scrolling, resizing and expanding snippets move rows under the fill.
  useEffect(() => {
    const list = listRef.current
    const scroller = list?.parentElement
    if (!list || !scroller) return
    const remeasure = () => measure(activeRowRef.current)
    const observer = new ResizeObserver(remeasure)
    observer.observe(scroller)
    observer.observe(list)
    scroller.addEventListener('scroll', remeasure, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', remeasure)
      observer.disconnect()
    }
  }, [measure, hasList])

  return { listRef, fillRef }
}

/* ------------------------------------------------------------------ */
/* The panel                                                           */
/* ------------------------------------------------------------------ */

export interface SearchResultsProps {
  filterLabel?: string
  filterDescription?: string
  placeholder?: string
  privateContent?: ReactNode
  scopeControl?: ReactNode
  query: string
  onQueryChange: (query: string) => void
  facets: SearchFacet[]
  /** Unchecked facets: their rows hide while their counts still show. */
  hiddenFacets: ReadonlySet<string>
  onToggleFacet: (id: string) => void
  onClearFilters: () => void
  rows: SearchRow[]
  sectionOf: (row: SearchRow) => RowSection
  /** All matches across the checked facets. */
  total: number | null
  hasMore: boolean
  onShowMore: () => void
  seconds: number | null
  searching: boolean
  failed: boolean
  sort: SearchSort
  onSortChange: (sort: SearchSort) => void
  onOpen: (row: SearchRow) => void
  onClose: () => void
}

/**
 * The faceted search panel: a query bar, a filter strip, and one list of
 * mixed results with the matched words marked and a keyboard cursor that
 * glides between rows. Presentation only; the Typesense wiring arrives
 * through props, inside the InstantSearch context the panel is mounted in.
 */
export function SearchResults({
  filterLabel,
  filterDescription,
  placeholder,
  privateContent,
  scopeControl,
  query,
  onQueryChange,
  facets,
  hiddenFacets,
  onToggleFacet,
  onClearFilters,
  rows,
  sectionOf,
  total,
  hasMore,
  onShowMore,
  seconds,
  searching,
  failed,
  sort,
  onSortChange,
  onOpen,
  onClose,
}: SearchResultsProps) {
  const t = useTranslations('Search')
  const siteLocale = useLocale()
  const locale = isSearchLocale(siteLocale) ? siteLocale : 'en'
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  // What the list answers: a new query, sort, filter set or scope is a new
  // question. "Show more" keeps the question, so it keeps the scroll.
  const question = JSON.stringify([query, sort, [...hiddenFacets].sort(), Boolean(privateContent)])
  // The cursor belongs to one question; a stale one would also pull the
  // scroll back down to a row of the old results.
  const [active, setActive] = useState<{ question: string; index: number } | null>(null)
  const activeIndex = active?.question === question ? active.index : null
  const setActiveIndex = (index: number) => setActive({ question, index })
  const filters = {
    facets,
    hiddenFacets,
    onToggleFacet,
    onClearFilters,
    filterLabel,
    filterDescription,
  }

  // Fresh results can leave the cursor out of range: clamp while rendering.
  const cursor =
    activeIndex == null || rows.length === 0 ? null : Math.min(activeIndex, rows.length - 1)
  const activeRow = cursor == null ? null : rows[cursor]
  const activeId = activeRow ? `${inputId}-row-${activeRow.id}` : undefined

  const { listRef, fillRef } = useCursorFill(inputId, activeRow, rows.length > 0 && !privateContent)
  useSlashFocus(inputRef)

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
  }, [])

  // Keep the cursor's row in view as the keyboard moves it.
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  // New results start at the top, not at the old offset.
  useLayoutEffect(() => {
    viewportRef.current?.scrollTo({ top: 0 })
  }, [question])

  const move = (to: number | null) =>
    setActive(rows.length && to != null ? { question, index: to } : null)

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement
    // In the field, j/k are letters and Home/End move the caret; the
    // arrows still step into the list, as in any combobox.
    const typing = Boolean(target.closest('input, textarea, [contenteditable="true"]'))
    const key = event.key
    // Composite controls own their arrows; the sheet owns Escape.
    if (target.closest('[role="dialog"]') !== event.currentTarget.closest('[role="dialog"]')) return
    if (
      key !== 'Escape' &&
      target.closest('button, input[type="radio"], [role="radiogroup"], [role="tablist"]') &&
      !target.closest('[data-search-result]')
    )
      return
    const resultKey =
      !typing && key === 'j' ? 'ArrowDown' : !typing && key === 'k' ? 'ArrowUp' : key
    if (privateContent && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(resultKey)) {
      if (typing && (resultKey === 'Home' || resultKey === 'End')) return
      const items = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>('[data-search-result]'),
      )
      if (!items.length) return
      const current = items.indexOf(target.closest('[data-search-result]') as HTMLElement)
      const next =
        resultKey === 'Home'
          ? 0
          : resultKey === 'End'
            ? items.length - 1
            : resultKey === 'ArrowDown'
              ? Math.min(current + 1, items.length - 1)
              : current - 1
      event.preventDefault()
      if (next < 0) inputRef.current?.focus()
      else items[next]?.focus()
      return
    }
    if (target.closest('select') && key !== 'Escape') return
    if (key === 'ArrowDown' || (!typing && key === 'j')) {
      event.preventDefault()
      move(Math.min((cursor ?? -1) + 1, rows.length - 1))
    } else if (key === 'ArrowUp' || (!typing && key === 'k')) {
      event.preventDefault()
      // Up from the first row returns to the query.
      if (cursor === 0) {
        move(null)
        inputRef.current?.focus()
      } else {
        move(Math.max((cursor ?? 0) - 1, 0))
      }
    } else if (!typing && key === 'Home') {
      event.preventDefault()
      move(0)
    } else if (!typing && key === 'End') {
      event.preventDefault()
      move(rows.length - 1)
    } else if (key === 'Enter' || (!typing && key === ' ')) {
      // Focused buttons (Read more, Show more, the bar's controls) act
      // for themselves; the cursor never opens a row from under them.
      if (target.closest('button') || !activeRow) return
      event.preventDefault()
      onOpen(activeRow)
    } else if (key === 'Escape') {
      event.preventDefault()
      if (query) {
        onQueryChange('')
        inputRef.current?.focus()
      } else {
        onClose()
      }
    }
  }

  return (
    <div tabIndex={-1} onKeyDown={onKeyDown} className={styles.panel} data-search-panel="">
      <SearchQueryBar
        {...filters}
        query={query}
        onQueryChange={onQueryChange}
        inputId={inputId}
        inputRef={inputRef}
        activeId={activeId}
        privateScope={Boolean(privateContent)}
        placeholder={placeholder}
        hasRows={rows.length > 0}
        total={total}
        onClose={onClose}
      />

      {scopeControl ? <div className={styles.scope}>{scopeControl}</div> : null}
      <FiltersStrip {...filters} />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col pb-safe" aria-busy={searching}>
        <ResultsHeader
          locale={locale}
          searching={searching}
          seconds={seconds}
          total={total}
          sort={sort}
          onSortChange={onSortChange}
        />

        <ScrollArea
          className="flex-1"
          fade={0}
          viewportRef={viewportRef}
          viewportClassName="overscroll-contain"
          viewportTabIndex={-1}
        >
          {privateContent ||
            (rows.length === 0 ? (
              <SearchEmptyState searching={searching} failed={failed} query={query} />
            ) : (
              <div ref={listRef} className="relative">
                <div
                  ref={fillRef}
                  aria-hidden="true"
                  className={`${styles.selection} pointer-events-none absolute inset-x-0 top-0 opacity-0 transition duration-150`}
                />
                <ul
                  id={`${inputId}-rows`}
                  role="listbox"
                  aria-label={t('resultsLabel')}
                  className="flex flex-col"
                >
                  {rows.map((row, index) => (
                    <SearchRowItem
                      key={row.id}
                      row={row}
                      index={index}
                      section={sectionOf(row)}
                      active={cursor === index}
                      locale={locale}
                      inputId={inputId}
                      onHover={setActiveIndex}
                      onOpen={onOpen}
                    />
                  ))}
                </ul>
              </div>
            ))}
        </ScrollArea>
        {privateContent ? null : (
          <div className={styles.bottom}>
            <KeyHints />
            {rows.length > 0 ? (
              <ResultsFooter
                shown={rows.length}
                total={total ?? undefined}
                hasMore={hasMore}
                searching={searching}
                onShowMore={onShowMore}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
