'use client'

import Image from 'next/image'
import { useState, type CSSProperties, type ReactNode } from 'react'

import styles from './shell.module.css'

/**
 * A cover in a slot the caller sizes. With no cover, or one that fails to load,
 * the slot shows `fallback`, or stays empty.
 */
export function SpaceCover({
  src,
  sizes,
  className,
  imageStyle,
  fallback,
  preload = false,
}: {
  src: string | null
  sizes: string
  className: string
  imageStyle?: CSSProperties
  fallback?: ReactNode
  /** The page's largest picture: fetch it before the rest. */
  preload?: boolean
}) {
  const [failed, setFailed] = useState<string | null>(null)
  return (
    <span className={className} aria-hidden="true">
      {src && failed !== src ? (
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          preload={preload}
          style={imageStyle}
          onError={() => setFailed(src)}
        />
      ) : (
        fallback
      )}
    </span>
  )
}

/**
 * The red numbered circle of a space. Decorative: the caller names the count in
 * text. Only the digits are left to right: the circle takes the page's
 * direction, so its logical insets and margins put it at the row's end.
 */
export function UnreadCircle({ shown }: { shown: string }) {
  return (
    <span className={styles.count} aria-hidden="true">
      <span dir="ltr">{shown}</span>
    </span>
  )
}
