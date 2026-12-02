import { useTranslations } from 'next-intl'

import { Button } from '@/components/arc/button/button'
import buttonStyles from '@/components/arc/button/button.module.css'
import { ScrollArea } from '@/components/arc/scroll-area/scroll-area'

import type { ApplicantsRow, UpdateRow } from './types'
import styles from './thread.module.css'

const PRIMARY_LINK = `${buttonStyles.button} ${buttonStyles.primary} ${buttonStyles.md}`

/** An update is not a conversation: its one action is at the top, and it has no message box. */
export function UpdatePane({
  row,
  title,
  keptUnread,
  onMarkUnread,
}: {
  title: string
  row: UpdateRow
  keptUnread: boolean
  onMarkUnread: () => void
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  return (
    <ScrollArea className={styles.scroll} fade={0} viewportTabIndex={-1} scrollLabel={title}>
      <div className={styles.plain}>
        <div className={styles.plainActions}>
          {/* A plain load: a soft one to a post from outside the rooms shows its dialog over nothing. */}
          {row.href && (
            <a href={row.href} className={PRIMARY_LINK}>
              {t('update.open')}
            </a>
          )}
          {!row.unread && (
            <Button type="button" variant="ghost" onClick={onMarkUnread}>
              {t('update.markUnread')}
            </Button>
          )}
        </div>
        <p className={styles.partNote} role="status">
          {keptUnread ? t('update.markedUnread') : row.unread ? '' : t('update.read')}
        </p>
      </div>
    </ScrollArea>
  )
}

/** Who waits for each course. The decision stays on the applicants page. */
export function ApplicantsPane({
  row,
  title,
}: {
  row: ApplicantsRow
  title: string
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.applicants')
  return (
    <ScrollArea className={styles.scroll} fade={0} viewportTabIndex={-1} scrollLabel={title}>
      <div className={styles.plain}>
        <div className={styles.plainActions}>
          {/* The admin panel is outside the locale routes. */}
          <a href={row.href} className={PRIMARY_LINK}>
            {t('open')}
          </a>
        </div>
        <p className={styles.partNote}>{t('note')}</p>
        <ul className={styles.courses}>
          {row.courses.map((course) => (
            <li key={course.title}>
              <bdi>{course.title}</bdi>
              <span>{t('count', { n: course.count })}</span>
            </li>
          ))}
        </ul>
      </div>
    </ScrollArea>
  )
}
