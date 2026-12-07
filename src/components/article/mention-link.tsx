'use client'

import Image from 'next/image'

import { HoverCard } from '@/components/arc/hover-card/hover-card'
import { Link } from '@/i18n/navigation'

import type { MentionPreview } from '@/lib/mentions'

import styles from './mention-link.module.css'

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

/**
 * A mention in an article's text: a real link (crawlers and keyboards follow
 * it like any other) whose hover card, built only when it opens, previews
 * what it points to. On touch a tap follows the link.
 */
export function MentionLink({
  label,
  href,
  preview,
  kindLabel,
}: {
  label: string
  href: string
  preview: MentionPreview
  /** The preview's small first line: "Course", "Article"… in the page's language. */
  kindLabel: string
}) {
  const bio = preview.text ? (
    <div className={styles.band}>
      <p className={styles.text} dir="auto">
        {preview.text}
      </p>
    </div>
  ) : null
  const content =
    preview.kind === 'person' ? (
      <>
        <div className={styles.person}>
          <span className={styles.avatar} aria-hidden="true">
            {preview.image ? (
              <Image src={preview.image} alt="" width={44} height={44} sizes="44px" />
            ) : (
              <span className={styles.initials}>{initialsOf(preview.title)}</span>
            )}
          </span>
          <span className={styles.identity}>
            <span className={styles.kicker}>{kindLabel}</span>
            <span className={styles.title} dir="auto">
              {preview.title}
            </span>
          </span>
        </div>
        {bio}
      </>
    ) : (
      <>
        {preview.image ? (
          <span className={styles.cover}>
            <Image fill sizes="312px" alt="" decoding="async" src={preview.image} />
          </span>
        ) : null}
        <div className={styles.head}>
          <span className={styles.kicker}>{kindLabel}</span>
          <span className={styles.title} dir="auto">
            {preview.title}
          </span>
          {preview.meta ? (
            <span className={styles.meta} dir="auto">
              {preview.meta}
            </span>
          ) : null}
        </div>
        {bio}
      </>
    )
  return (
    <HoverCard className={styles.card} content={content} side="top">
      <Link className="article-mention" href={href}>
        {label}
      </Link>
    </HoverCard>
  )
}
