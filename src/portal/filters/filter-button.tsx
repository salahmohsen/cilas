import { Check } from 'lucide-react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'

import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { isRtl } from '@/i18n/routing'

import styles from './filter-button.module.css'

export type FilterOption = {
  value: string
  label: string
  /** A second line, such as that the row is a programme and not a course. */
  note?: string
  /** How many items hold this value; left out when the page does not count them. */
  count?: number
}

/**
 * One filter field as one button (the Applicants board and the portal lists): a click opens its values with their counts and each pick
 * toggles one. The menu stays open. With one value held the button names it; with more
 * it shows their number in place of its icon. A `single` filter holds at most one.
 */
export function FilterButton({
  label,
  icon,
  options,
  values,
  onChange,
  single = false,
}: {
  label: string
  icon: ReactNode
  options: readonly FilterOption[]
  values: readonly string[]
  onChange: (values: string[]) => void
  single?: boolean
}): React.JSX.Element {
  const format = useFormatter()
  const t = useTranslations('Portal.filters')
  const dir = isRtl(useLocale()) ? 'rtl' : 'ltr'
  // The menu stays open: a second pick before the page answers the first builds on both.
  const given = values.join('\u0000')
  const [held, setHeld] = useState<readonly string[]>(values)
  const [from, setFrom] = useState(given)
  if (from !== given) {
    setFrom(given)
    setHeld(values)
  }
  const chosen = options.filter((option) => held.includes(option.value))
  const only = chosen.length === 1 ? chosen[0] : undefined
  const many = chosen.length > 1
  const toggle = (value: string) => {
    const next = held.includes(value)
      ? held.filter((kept) => kept !== value)
      : single
        ? [value]
        : [...held, value]
    setHeld(next)
    onChange(next)
  }
  return (
    <DropdownMenu
      label={label}
      dir={dir}
      align="start"
      items={options.map((option) => {
        const checked = held.includes(option.value)
        return {
          label: option.label,
          description: option.note,
          checked,
          multiple: !single,
          icon: single ? (
            <span className={styles.mark}>
              {checked ? <Check size={16} strokeWidth={1.75} /> : null}
            </span>
          ) : (
            <span className={styles.checkbox} data-checked={checked ? '' : undefined}>
              {checked ? <Check size={11} strokeWidth={2.4} /> : null}
            </span>
          ),
          trailing: option.count === undefined ? undefined : format.number(option.count, 'digits'),
          onSelect: () => toggle(option.value),
        }
      })}
      trigger={
        <button
          type="button"
          className={styles.filter}
          data-toolbar-filter
          data-active={chosen.length ? '' : undefined}
          aria-label={many ? t('selected', { label, count: chosen.length }) : undefined}
        >
          {many ? (
            <span className={styles.badge} aria-hidden>
              {format.number(chosen.length, 'digits')}
            </span>
          ) : (
            icon
          )}
          <span>{label}</span>
          {only ? (
            <bdi className={styles.filterValue} title={only.label}>
              {only.label}
            </bdi>
          ) : null}
        </button>
      }
    />
  )
}
