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
    <div className={flush ? 'article-action-row side-card-action-row' : 'article-action-row'}>
      <ScrollArea fade={0} label={label} orientation="horizontal" viewportTabIndex={-1}>
        {children}
      </ScrollArea>
    </div>
  )
}
