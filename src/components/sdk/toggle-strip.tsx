'use client'

import { Toggle, ToggleGroup } from '@ui-sdk/react/toggle'
import type { ReactNode } from 'react'

import styles from './toggle-strip.module.css'

/**
 * A row of toggles with exactly one pressed. `tiles` (the default): tall
 * tiles side by side, the pressed one inverted. `segmented`: Arc's segmented
 * control, small labels on a muted track, the pressed one raised. Either way
 * the arrow keys follow the reading direction.
 */
export function ToggleStrip({
  labelledBy,
  value,
  onValueChange,
  items,
  look = 'tiles',
  className,
}: {
  labelledBy: string
  value: string
  onValueChange: (value: string) => void
  items: readonly { value: string; current?: 'date'; content: ReactNode }[]
  look?: 'tiles' | 'segmented'
  className?: string
}): React.JSX.Element {
  return (
    <ToggleGroup
      aria-labelledby={labelledBy}
      className={[styles.strip, className].filter(Boolean).join(' ')}
      data-look={look}
      deselectable={false}
      value={[value]}
      onValueChange={([next]) => {
        if (next !== undefined) onValueChange(next)
      }}
    >
      {items.map((item) => (
        <Toggle
          key={item.value}
          value={item.value}
          aria-current={item.current}
          className={styles.toggle}
        >
          {item.content}
        </Toggle>
      ))}
    </ToggleGroup>
  )
}
