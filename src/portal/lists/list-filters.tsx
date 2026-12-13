'use client'

import { ArrowUpDown, Check } from 'lucide-react'
import { useLocale } from 'next-intl'
import { useOptimistic, type ReactNode } from 'react'

import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { isRtl } from '@/i18n/routing'
import { FilterButton, type FilterOption } from '@/portal/filters/filter-button'

import { useListMotion } from './list-motion'
import styles from './lists.module.css'

/** One filter of the toolbar: its address name, its words, and its values with the ones held. */
export type ListFilterField = {
  id: string
  label: string
  icon: ReactNode
  options: readonly FilterOption[]
  values: readonly string[]
}

/** This list's address with `name` set to `values` (dropped when empty), back on page one with the panel closed. */
const withValues = (name: string, values: readonly string[]) => {
  const url = new URL(window.location.href)
  if (values.length) url.searchParams.set(name, values.join(','))
  else url.searchParams.delete(name)
  for (const reset of ['page', 'focus', 'open']) url.searchParams.delete(reset)
  return `${url.pathname}${url.search}`
}

/**
 * The list's filters, one button each (Product listing's filter row), joined
 * in one hairline strip with `children` (the sort menu) after them, and Clear
 * before the strip when one holds a value. A pick applies at once: the rows
 * follow when the server's list arrives.
 */
export function ListFilters({
  fields,
  clear,
  children,
}: {
  fields: readonly ListFilterField[]
  /** Clear's words and the address with no filter. */
  clear: { label: string; href: string }
  children?: ReactNode
}): React.JSX.Element {
  const { go } = useListMotion()
  const held = fields.some((field) => field.values.length > 0)
  return (
    <>
      {held && (
        <button
          type="button"
          className={styles.clearFilters}
          onClick={() => go(clear.href, { owns: fields.map((field) => field.id) })}
        >
          {clear.label}
        </button>
      )}
      <div className={styles.joined}>
        {fields.map((field) => (
          <FilterButton
            key={field.id}
            label={field.label}
            icon={field.icon}
            options={field.options}
            values={field.values}
            onChange={(values) => go(withValues(field.id, values), { owns: [field.id] })}
          />
        ))}
        {children}
      </div>
    </>
  )
}

/** The sort menu (Product listing's "Featured"): one order at a time, the current one checked. */
export function SortMenu({
  label,
  value,
  options,
}: {
  label: string
  value: string
  options: readonly { value: string; label: string; href: string }[]
}): React.JSX.Element {
  const { go } = useListMotion()
  const dir = isRtl(useLocale()) ? 'rtl' : 'ltr'
  const [shown, setShown] = useOptimistic(value)
  const current = options.find((option) => option.value === shown) ?? options[0]!
  return (
    <DropdownMenu
      label={label}
      dir={dir}
      align="end"
      items={options.map((option) => ({
        label: option.label,
        checked: option.value === shown,
        icon: (
          <span className={styles.mark}>
            {option.value === shown ? <Check size={16} strokeWidth={1.75} /> : null}
          </span>
        ),
        onSelect: () => go(option.href, { during: () => setShown(option.value), owns: ['sort'] }),
      }))}
      trigger={
        <button type="button" data-toolbar-filter aria-label={`${label}: ${current.label}`}>
          <ArrowUpDown size={16} strokeWidth={1.75} aria-hidden />
          <span className={styles.sortLabel}>{current.label}</span>
        </button>
      }
    />
  )
}
