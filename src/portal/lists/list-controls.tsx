'use client'

import { LayoutGrid, List } from 'lucide-react'
import { useOptimistic } from 'react'

import SegmentedControl from '@/components/arc/segmented-control/segmented-control'

import { useListMotion } from './list-motion'
import styles from './lists.module.css'

export type TabOption = { value: string; label: string; count: string; href: string }

/**
 * The status tabs: All, then one tab per group of this list, each with the
 * number of rows the server counted. The highlight moves at once; the rows
 * follow when the server's list arrives.
 */
export function ListTabs({
  label,
  value,
  options,
}: {
  label: string
  value: string
  options: readonly TabOption[]
}): React.JSX.Element {
  const { go } = useListMotion()
  const [shown, setShown] = useOptimistic(value)
  return (
    <SegmentedControl
      label={label}
      touchTargets
      className={styles.tabs}
      value={shown}
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next)
        if (option) go(option.href, { during: () => setShown(next) })
      }}
      options={options.map((option) => ({
        value: option.value,
        label: option.label,
        accessory: (
          <span className={styles.tabCount} data-tab-count>
            {option.count}
          </span>
        ),
      }))}
    />
  )
}

const VIEW_ICONS = { list: List, grid: LayoutGrid }

/** List or grid. Both show the same groups in the same order. */
export function ViewSwitch({
  label,
  value,
  options,
}: {
  label: string
  value: 'list' | 'grid'
  options: readonly { value: 'list' | 'grid'; label: string; href: string }[]
}): React.JSX.Element {
  const { go } = useListMotion()
  const [shown, setShown] = useOptimistic<string>(value)
  return (
    <SegmentedControl
      label={label}
      touchTargets
      value={shown}
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next)
        if (option) go(option.href, { during: () => setShown(next), glide: false })
      }}
      options={options.map((option) => {
        const Icon = VIEW_ICONS[option.value]
        return {
          value: option.value,
          label: option.label,
          icon: <Icon size={16} strokeWidth={1.75} aria-hidden />,
        }
      })}
    />
  )
}
