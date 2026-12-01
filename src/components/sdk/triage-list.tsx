'use client'

import { Listbox, ListboxGroup, ListboxGroupLabel, ListboxItem } from '@ui-sdk/react/listbox'
import { useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'

import styles from './triage-list.module.css'

export type TriageGroup = {
  id: string
  heading: ReactNode
  items: readonly {
    value: string
    /** The words typing finds. */
    textValue: string
    content: ReactNode
  }[]
}

export type TriageListHandle = { focus(value: string | null): void }

/**
 * A list of items in groups, with one Tab stop. Arrow keys and typing move the
 * selection (`onSelect`). A press, Enter or Space opens the item (`onOpen`).
 */
export function TriageList({
  ref,
  label,
  value,
  groups,
  onSelect,
  onOpen,
}: {
  ref?: Ref<TriageListHandle>
  label: string
  value: string | null
  groups: readonly TriageGroup[]
  onSelect: (value: string) => void
  onOpen: (value: string) => void
}): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  useImperativeHandle(
    ref,
    () => ({
      // Without a match, focus goes to the option that holds the Tab stop.
      focus(target) {
        const options = [...(root.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])]
        const match =
          options.find((option) => option.dataset.value === target) ??
          options.find((option) => option.tabIndex === 0) ??
          options[0]
        match?.focus()
      },
    }),
    [],
  )
  return (
    <Listbox
      ref={root}
      aria-label={label}
      className={styles.list}
      value={value}
      onValueChange={(next, details) => {
        if (next !== null && details.reason === 'list-navigation') onSelect(next)
      }}
    >
      {groups.map((group) => (
        <ListboxGroup key={group.id} className={styles.group}>
          <ListboxGroupLabel className={styles.heading}>{group.heading}</ListboxGroupLabel>
          {group.items.map((item) => (
            <ListboxItem
              key={item.value}
              value={item.value}
              label={item.textValue}
              className={styles.option}
              data-value={item.value}
              onClick={() => onOpen(item.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                onOpen(item.value)
              }}
            >
              {item.content}
            </ListboxItem>
          ))}
        </ListboxGroup>
      ))}
    </Listbox>
  )
}
