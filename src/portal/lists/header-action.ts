import buttonStyles from '@/components/arc/button/button.module.css'

import styles from './page-header.module.css'

/** The class of a link in a page header's action row: 32px, the 2px corner, regular weight. One home for both looks, outside the client header. */
export const headerAction = {
  primary: `${buttonStyles.button} ${buttonStyles.primary} ${buttonStyles.sm} ${styles.action}`,
  secondary: `${buttonStyles.button} ${buttonStyles.secondary} ${buttonStyles.sm} ${styles.action}`,
}
