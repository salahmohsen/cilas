import type { ReactNode } from 'react'

/** A whole-page message inside the portal's frame (a missing page, a failed one): the words, then the ways on. */
export function PageMessage({
  title,
  text,
  children,
}: {
  title: string
  text: string
  children: ReactNode
}) {
  return (
    <div className="mx-auto flex min-h-centered-page max-w-xl flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-medium text-balance text-foreground">{title}</h1>
        <p className="text-pretty text-(--text-secondary)">{text}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">{children}</div>
    </div>
  )
}
