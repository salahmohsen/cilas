import { useTranslations } from 'next-intl'

import styles from './details.module.css'

/** The heading of a group of people: the word, then how many. */
export function CountedHeading({
  id,
  label,
  count,
}: {
  id: string
  label: string
  count: number
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.reviewers')
  return (
    <h3 className={`${styles.heading} ${styles.countedHeading}`} id={id}>
      <span>{label}</span> <span className={styles.count}>{t('count', { count })}</span>
    </h3>
  )
}
