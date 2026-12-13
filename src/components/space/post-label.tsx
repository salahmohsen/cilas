import type { ReactNode } from 'react'

import { QuietTag } from '@/portal/lists/status-tags'

import styles from './space.module.css'

export type PostLabelTone = 'neutral' | 'info' | 'warning'

export type PostLabelItem = {
  id: string
  label: string
  icon: ReactNode
  tone?: PostLabelTone
}

/** A post's labels as quiet tags: each one's word in ink, its tone only on the icon. */
export function PostLabels({ items }: { items: PostLabelItem[] }) {
  if (items.length === 0) return null
  return (
    <ul className={styles.labelGroup}>
      {items.map((item) => (
        <li key={item.id}>
          <QuietTag tone={item.tone ?? 'neutral'} icon={item.icon}>
            {item.label}
          </QuietTag>
        </li>
      ))}
    </ul>
  )
}
