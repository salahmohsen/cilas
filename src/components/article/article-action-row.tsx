import type { ReactNode } from 'react'

import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'

export function ArticleActionRow({
  children,
  flush,
  label,
}: {
  children: ReactNode
  flush?: boolean
  label: string
}) {
  return (
    <div className={flush ? 'side-card-action-row min-w-0' : 'min-w-0'}>
      <ScrollArea fade={0} label={label} orientation="horizontal">
        {children}
      </ScrollArea>
    </div>
  )
}
