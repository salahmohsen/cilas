import { RichTextField } from '@/components/RichTextField'
import { directionOf, lineOf } from '@/lib/course-language'

import { AboutClamp } from './about-clamp'
import type { SpaceAboutText } from './space-panel-data'
import styles from './space.module.css'

/**
 * A space's About text. A moderator's text wins; without one a course shows its
 * description, with links, bold, italic and lists only.
 */
export function SpaceAbout({ custom, description, fallback }: SpaceAboutText) {
  const own = custom.trim()
  const described = lineOf(description)
  const plain = own || (described ? '' : fallback)
  const body = plain ? (
    <p dir="auto" className={`${styles.prose} ${styles.aboutText}`}>
      {plain}
    </p>
  ) : described ? (
    <div dir={directionOf(described)} className={`${styles.prose} ${styles.richAbout}`}>
      <RichTextField plain data={description} className={styles.richAboutBody} />
    </div>
  ) : null
  return body && <AboutClamp text={own || described || fallback}>{body}</AboutClamp>
}
