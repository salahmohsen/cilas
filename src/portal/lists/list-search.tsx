'use client'

import { useRef, useState } from 'react'

import { Kbd } from '@/components/arc/kbd/kbd'
import { SearchField } from '@/components/arc/search-field/search-field'

import type { Chip } from './groups'
import styles from './lists.module.css'
import { useSlashFocus } from '@/lib/use-slash-focus'

/** A click on the field's padding or its icon is a click on the field: the input takes focus, as it does in a native search box. */
const focusInputOutsideControls = (event: React.MouseEvent<HTMLFormElement>) => {
  if (event.target instanceof Element && !event.target.closest('input, button'))
    event.currentTarget.querySelector('input')?.focus()
}

/**
 * The list search: a GET form to the list path, so it works with no
 * script. It keeps the chosen chip. A new search starts at page 1.
 */
export function ListSearch({
  q,
  show,
  action,
  label,
  clearLabel,
}: {
  q: string | null
  show: Chip | null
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
      className={styles.search}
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
      {show && <input type="hidden" name="show" value={show} />}
    </form>
  )
}
