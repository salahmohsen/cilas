'use client'

import { cloneElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'

import type { DropdownItem } from '@/components/arc/dropdown-menu/dropdown-menu'

import styles from './space.module.css'

const content = (item: DropdownItem, end?: ReactNode) => (
  <>
    {item.icon && (
      <span className={styles.sheetIcon} aria-hidden="true">
        {item.icon}
      </span>
    )}
    <span className={styles.sheetLabel}>{item.label}</span>
    {end && (
      <span className={styles.sheetEnd} aria-hidden="true">
        {end}
      </span>
    )}
  </>
)

/**
 * A menu's entries in a phone's sheet. A row with rows of its own drills in to
 * a second page: focus goes to that page's back row, and back returns it to the
 * row that opened the page.
 */
export function SheetMenu({
  entries,
  onDone,
  back,
  forward,
}: {
  entries: DropdownItem[]
  /** A row was chosen, so the sheet closes. */
  onDone: () => void
  back: ReactNode
  forward: ReactNode
}) {
  const [openedBy, setOpenedBy] = useState<string | null>(null)
  const page = entries.find((entry) => entry.label === openedBy)
  const backRow = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const left = useRef<string | null>(null)

  useEffect(() => {
    if (openedBy) backRow.current?.focus()
    else if (left.current) opener.current?.focus()
    left.current = openedBy ?? left.current
  }, [openedBy])

  const row = (item: DropdownItem) => {
    if (item.render)
      return cloneElement(
        item.render as ReactElement<{ className: string; onClick: () => void }>,
        { className: styles.sheetRow!, onClick: onDone },
        content(item, item.trailing),
      )
    if (item.items)
      return (
        <button
          ref={item.label === left.current ? opener : undefined}
          type="button"
          className={styles.sheetRow}
          aria-expanded="false"
          onClick={(event) => {
            opener.current = event.currentTarget
            setOpenedBy(item.label)
          }}
        >
          {content(item, forward)}
        </button>
      )
    return (
      <button
        type="button"
        className={styles.sheetRow}
        onClick={() => {
          item.onSelect?.()
          onDone()
        }}
      >
        {content(item, item.trailing)}
      </button>
    )
  }

  return (
    <div className={styles.sheetMenu}>
      {page ? (
        <>
          <button
            ref={backRow}
            type="button"
            className={`${styles.sheetRow} ${styles.sheetBack}`}
            onClick={() => setOpenedBy(null)}
          >
            {back}
            <span className={styles.sheetLabel}>{page.label}</span>
          </button>
          {page.hint && <p className={styles.sheetHint}>{page.hint}</p>}
          <ul className={styles.sheetList}>
            {page.items!.map((item) => (
              <li key={item.label}>{row(item)}</li>
            ))}
          </ul>
        </>
      ) : (
        <ul className={styles.sheetList}>
          {entries.map((item) => (
            <li key={item.label} data-separated={item.separatorBefore || undefined}>
              {row(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
