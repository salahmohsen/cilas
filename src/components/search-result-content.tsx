'use client'

import { useState, type ReactNode } from 'react'
import Image from 'next/image'

import styles from './search-results.module.css'

function ResultImage({ src, fallback }: { src: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState(false)
  return failed ? (
    fallback
  ) : (
    <Image
      width={40}
      height={40}
      sizes="40px"
      unoptimized={src.startsWith('/api/space-files/')}
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={styles.media}
    />
  )
}

/** Media lane and content alignment shared by public and private search rows.
 * The row follows the page direction, so every text column starts at the same
 * edge; only the text inside it takes its own direction. */
export function SearchResultContent({
  image,
  icon,
  leading,
  active = false,
  children,
}: {
  image?: string
  icon: ReactNode
  leading?: ReactNode
  active?: boolean
  children: ReactNode
}) {
  const fallback = (
    <span className={styles.media} data-active={active || undefined} aria-hidden="true">
      {icon}
    </span>
  )
  return (
    <div className="flex items-start gap-3 md:gap-4">
      {leading ?? (image ? <ResultImage key={image} src={image} fallback={fallback} /> : fallback)}
      <div className="min-w-0 flex-1 text-start">{children}</div>
    </div>
  )
}
