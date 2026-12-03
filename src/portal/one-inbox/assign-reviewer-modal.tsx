'use client'

import { X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

import { Button } from '@/components/arc/button/button'
import { Combobox } from '@/components/arc/combobox/combobox'
import { SearchField } from '@/components/arc/search-field/search-field'
import { ResponsiveDialog } from '@/components/responsive-dialog'
import { announce } from '@/portal/feedback/announce'

import { ReviewersHeading } from './reviewer-list'
import { ReviewerRows } from './reviewer-rows'
import type { Candidate } from './thread-writes'
import type { ItemThread } from './types'
import type { CandidateTarget } from './use-reviewer-moves'
import { useSheetLabels } from './use-sheet-labels'
import styles from './details.module.css'

/** The wait after the last key before the search runs. */
const SEARCH_DELAY_MS = 250

/** Above this many assigned reviewers, the list gets a field that filters it. */
const FILTER_ABOVE = 5

type Search = { query: string; state: 'idle' | 'loading' | 'done' | 'failed'; found: Candidate[] }

const nameOf = (candidate: Candidate) => candidate.name || candidate.email

/**
 * Manages the reviewers of an item: a dialog, a bottom sheet on a phone. The
 * admin types to find active accounts by name or email, queues them and assigns
 * them in one press, which closes the dialog, and removes the assigned ones below. The search asks the server for
 * at most 20 accounts; whoever reads the thread already is not among them.
 */
export function AssignReviewerModal({
  open,
  thread,
  search,
  onAssign,
  onUnassign,
  onOpenChange,
}: {
  open: boolean
  thread: ItemThread
  search: (target: CandidateTarget, query: string, signal: AbortSignal) => Promise<Candidate[]>
  /** Assigns the accounts and answers the ones that did not go through. */
  onAssign: (accounts: number[]) => Promise<number[]>
  onUnassign: (account: number) => Promise<void>
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.reviewers')
  const sheetLabels = useSheetLabels()
  const headingId = useId()
  const searchInput = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<Search>({ query: '', state: 'idle', found: [] })
  const [queued, setQueued] = useState<Candidate[]>([])
  const [filter, setFilter] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [failed, setFailed] = useState(false)
  const [said, setSaid] = useState('')

  const { collection, documentId, reviewers } = thread
  const words = query.trim()
  useEffect(() => {
    // Type to search: an empty field asks the server nothing and shows no list.
    if (!open || !words) {
      setResult({ query: '', state: 'idle', found: [] })
      return
    }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setResult((last) => ({ ...last, state: 'loading' }))
      search({ collection, documentId }, words, controller.signal).then(
        (found) => setResult({ query: words, state: 'done', found }),
        () => !controller.signal.aborted && setResult({ query: words, state: 'failed', found: [] }),
      )
    }, SEARCH_DELAY_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, words, search, collection, documentId])

  const taken = new Set([
    ...queued.map(({ id }) => id),
    ...reviewers.flatMap(({ account }) => account ?? []),
  ])
  const found = result.found.filter(({ id }) => !taken.has(id))

  const queue = (value: string) => {
    const candidate = found.find(({ id }) => String(id) === value)
    if (!candidate || assigning) return
    setQueued((was) => [...was, candidate])
    // The Combobox empties its own words on a pick, with no input event.
    setQuery('')
    setFailed(false)
  }

  const drop = (candidate: Candidate) => {
    setQueued((was) => was.filter(({ id }) => id !== candidate.id))
    setSaid(t('dequeued', { name: nameOf(candidate) }))
  }

  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const last = queued.at(-1)
    const input = event.target
    if (event.key !== 'Backspace' || !last || assigning) return
    if (input !== searchInput.current || searchInput.current.value !== '') return
    event.preventDefault()
    drop(last)
  }

  const submit = async () => {
    if (assigning || queued.length === 0) return
    setAssigning(true)
    setFailed(false)
    try {
      const refused = new Set(await onAssign(queued.map(({ id }) => id)))
      const added = queued.filter(({ id }) => !refused.has(id))
      const text = added.map((candidate) => t('added', { name: nameOf(candidate) })).join(' ')
      setQueued((was) => was.filter(({ id }) => refused.has(id)))
      // All assigned: the work here is done, and the page's live region says so. A refusal
      // keeps the dialog open on its chips.
      if (refused.size === 0) {
        announce(text)
        onOpenChange(false)
        return
      }
      setSaid(text)
      setFailed(true)
    } catch {
      // The queue stays, so the reader can try again.
      setFailed(true)
    } finally {
      setAssigning(false)
    }
  }

  const wanted = filter.trim().toLocaleLowerCase()
  const shown =
    reviewers.length > FILTER_ABOVE && wanted
      ? reviewers.filter(({ name }) => name.toLocaleLowerCase().includes(wanted))
      : reviewers
  const focusSearch = useCallback(() => searchInput.current?.focus(), [])

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('assignTitle')}
      description={t('assignDescription', { title: thread.title })}
      closeLabel={t('close')}
      sheetLabels={sheetLabels}
    >
      <div className={styles.assign}>
        <div className={styles.picker} onKeyDown={onKeys}>
          <Combobox
            ref={searchInput}
            label={t('searchLabel')}
            placeholder={t('searchPlaceholder')}
            description={t('searchHint')}
            emptyMessage={t(
              // Until the answer for the typed words arrives, the search is still on.
              result.state === 'loading' || result.query !== words
                ? 'searching'
                : result.state === 'failed'
                  ? 'searchFailed'
                  : 'noMatch',
            )}
            autoFocus
            openOnEmpty={false}
            value=""
            // The server already matched these to the query: keep each through the local filter.
            options={found.map((candidate) => ({
              value: String(candidate.id),
              label: candidate.name ? `${candidate.name} · ${candidate.email}` : candidate.email,
              keywords: [result.query],
            }))}
            onInput={(event) => setQuery(event.currentTarget.value)}
            onValueChange={queue}
          />
        </div>
        {queued.length > 0 && (
          <ul className={styles.chips} aria-label={t('queued')}>
            {queued.map((candidate) => (
              <li key={candidate.id}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={t('dequeue', { name: nameOf(candidate) })}
                  onClick={() => {
                    if (assigning) return
                    drop(candidate)
                    focusSearch()
                  }}
                >
                  <bdi className={styles.chipName}>{nameOf(candidate)}</bdi>
                  <X size={14} aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <Button
          type="button"
          disabled={queued.length === 0}
          loading={assigning}
          onClick={() => void submit()}
        >
          {t('submit', { count: queued.length })}
        </Button>
        <p className="sr-only" role="status" aria-live="polite">
          {said}
        </p>
        {failed && (
          <p className={`${styles.line} ${styles.error}`} role="alert">
            {t('assignFailed')}
          </p>
        )}
        <section className={styles.assigned} aria-labelledby={headingId}>
          <ReviewersHeading id={headingId} count={reviewers.length} />
          {reviewers.length > FILTER_ABOVE && (
            <SearchField
              label={t('filter')}
              labelHidden
              placeholder={t('filter')}
              clearLabel={t('filterClear')}
              value={filter}
              onValueChange={setFilter}
            />
          )}
          <ReviewerRows
            thread={thread}
            shown={shown}
            onUnassign={onUnassign}
            onRemoved={(name) => setSaid(t('removed', { name }))}
            onEmptyFocus={focusSearch}
          />
        </section>
        <p className={styles.line}>{t('applied')}</p>
      </div>
    </ResponsiveDialog>
  )
}
