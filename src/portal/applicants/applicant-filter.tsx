import { Check, ChevronDown } from 'lucide-react'
import { useFormatter, useLocale } from 'next-intl'
import { useRef, useState, type ReactNode } from 'react'

import { DropdownMenu } from '@/components/arc/dropdown-menu/dropdown-menu'
import { isRtl } from '@/i18n/routing'

import styles from './applicants.module.css'

export type FilterOption = {
  value: string
  label: string
  /** A second line, such as that the row is a programme and not a course. */
  note?: string
  count: number
}

/**
 * One field as one button: a click opens its values with their counts and a second picks
 * one. The menu stays open, and the chosen value picked again clears the field.
 */
export function ApplicantFilter({
  label,
  icon,
  options,
  value,
  onChange,
}: {
  label: string
  icon: ReactNode
  options: readonly FilterOption[]
  value: string | null
  onChange: (value: string | null) => void
}): React.JSX.Element {
  const format = useFormatter()
  const dir = isRtl(useLocale()) ? 'rtl' : 'ltr'
  const [open, setOpen] = useState(false)
  // Radix closes a menu after a pick; this one close is refused.
  const picked = useRef(false)
  const chosen = options.find((option) => option.value === value)
  return (
    <DropdownMenu
      label={label}
      dir={dir}
      align="start"
      open={open}
      onOpenChange={(next) => {
        const keep = !next && picked.current
        picked.current = false
        if (!keep) setOpen(next)
      }}
      items={options.map((option) => ({
        label: option.label,
        description: option.note,
        checked: option.value === value,
        icon: option.value === value ? <Check size={14} strokeWidth={2} /> : <span />,
        trailing: format.number(option.count, 'digits'),
        onSelect: () => {
          picked.current = true
          onChange(option.value === value ? null : option.value)
        },
      }))}
      trigger={
        <button type="button" className={styles.filter} data-active={chosen ? '' : undefined}>
          {icon}
          <span>{label}</span>
          {chosen ? (
            <bdi className={styles.filterValue} title={chosen.label}>
              {chosen.label}
            </bdi>
          ) : (
            <ChevronDown size={12} strokeWidth={1.75} aria-hidden />
          )}
        </button>
      }
    />
  )
}
