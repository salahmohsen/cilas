import type { ReactNode } from 'react'

import styles from './home.module.css'

/** The Home's welcome, and the page's one `<h1>`. */
export function GreetingHeading({ greeting }: { greeting: ReactNode }): React.JSX.Element {
  return <h1 className={styles.greeting}>{greeting}</h1>
}
