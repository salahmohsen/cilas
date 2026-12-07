import Image from 'next/image'
import type { ComponentProps, CSSProperties } from 'react'

import { focalPointStyle, type FocalPoint } from '@/lib/media-image'

/** The cover's width on a Bridge year: the two-thirds column from 1024px (772px in the 1280px frame), the padded column below it. */
export const COVER_SIZES =
  '(min-width: 80rem) 48.25rem, (min-width: 64rem) calc(66.67vw - 5rem), (min-width: 48rem) calc(100vw - 6rem), calc(100vw - 3rem)'

type CoverImageProps = Omit<ComponentProps<typeof Image>, 'width' | 'height' | 'fill' | 'style'> & {
  width: number
  height: number
  focal?: FocalPoint | null
}

/**
 * A page's cover, shown whole at its own proportions. The box takes the
 * column's width and stops at a height cap, so a tall poster narrows instead
 * of being cropped or letterboxed. The width comes from the image's ratio, not
 * from the file's pixels: a source smaller than the srcset entry the browser
 * picks would otherwise show at a fraction of the column.
 */
export function CoverImage({ alt, width, height, focal, className, ...props }: CoverImageProps) {
  return (
    <Image
      {...props}
      alt={alt}
      className={className ? `cover-image ${className}` : 'cover-image'}
      height={height}
      style={
        { ...focalPointStyle(focal), '--cover-ratio': `${width} / ${height}` } as CSSProperties
      }
      width={width}
    />
  )
}
