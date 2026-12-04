import type { ReactNode } from 'react'

import styles from './home.module.css'

/** The Home's welcome. The page's heading is its crumb, so this is the first heading under it. */
export function GreetingHeading({ greeting }: { greeting: ReactNode }): React.JSX.Element {
  return <h2 className={styles.greeting}>{greeting}</h2>
}
