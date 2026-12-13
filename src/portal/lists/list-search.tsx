'use client'

import { useRef, useState } from 'react'

import { Kbd } from '@/components/arc/kbd/kbd'
import { SearchField } from '@/components/arc/search-field/search-field'

import styles from './lists.module.css'
import toolbarStyles from './toolbar.module.css'
import { useSlashFocus } from '@/lib/use-slash-focus'

/** A click on the field's padding or its icon is a click on the field: the input takes focus, as it does in a native search box. */
const focusInputOutsideControls = (event: React.MouseEvent<HTMLFormElement>) => {
  if (event.target instanceof Element && !event.target.closest('input, button'))
    event.currentTarget.querySelector('input')?.focus()
}

/**
 * The list search, in the page header beside New, in the toolbar's look: a GET
 * form to the list path, so it works with no script. It keeps the chosen tab and view (`keep`). A new search starts at
 * page 1 with the panel closed.
 */
export function ListSearch({
  q,
  keep,
  action,
  label,
  clearLabel,
}: {
  q: string | null
  keep: Record<string, string | null>
  action: string
  label: string
  clearLabel: string
}) {
  const [value, setValue] = useState(q ?? '')
  const field = useRef<HTMLInputElement>(null)
  useSlashFocus(field)
  return (
    <form
      role="search"
      method="get"
      action={action}
      className={`${toolbarStyles.toolbar} ${styles.search}`}
      onClick={focusInputOutsideControls}
    >
      <SearchField
        ref={field}
        name="q"
        label={label}
        labelHidden
        value={value}
        onValueChange={setValue}
        clearLabel={clearLabel}
        enterKeyHint="search"
        hint={<Kbd>/</Kbd>}
      />
      {Object.entries(keep).map(([name, value]) =>
        value === null ? null : <input key={name} type="hidden" name={name} value={value} />,
      )}
    </form>
  )
}
