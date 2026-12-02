import type { EventText } from './use-event-text'
import styles from './age.module.css'

/** The age in a few letters; the full time shows on hover and is what a screen reader says. */
export function Age({ at, text }: { at: string; text: EventText }): React.JSX.Element {
  return (
    <time className={styles.age} dateTime={at} title={text.fullTime(at)}>
      <span aria-hidden="true">{text.shortAge(at)}</span>
      <span className="sr-only">{text.ago(at)}</span>
    </time>
  )
}
