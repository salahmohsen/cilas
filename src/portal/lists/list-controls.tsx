'use client'

import { LayoutGrid, List } from 'lucide-react'
import { useOptimistic } from 'react'

import SegmentedControl from '@/components/arc/segmented-control/segmented-control'
import underline from '@/portal/theme/underline-tabs.module.css'

import type { ListViewMode } from './list-params'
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
      className={`${underline.tabs} ${styles.tabs}`}
      value={shown}
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next)
        if (option) go(option.href, { during: () => setShown(next), owns: ['show'] })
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

const VIEW_ICONS: Record<ListViewMode, typeof LayoutGrid> = {
  grid: LayoutGrid,
  list: List,
}

/** Grid or list. Both show the same rows in the same order. */
export function ViewSwitch({
  label,
  value,
  options,
}: {
  label: string
  value: ListViewMode
  options: readonly { value: ListViewMode; label: string; href: string }[]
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
        if (option)
          go(option.href, { during: () => setShown(next), glide: false, owns: ['view', 'sort'] })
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
