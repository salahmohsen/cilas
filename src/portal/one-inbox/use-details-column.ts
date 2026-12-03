import { useCallback, useEffect, useState } from 'react'

const KEY = 'portal.inbox.details-column'

const read = (): boolean => {
  try {
    return window.localStorage.getItem(KEY) !== 'hidden'
  } catch {
    return true
  }
}

const write = (shown: boolean) => {
  try {
    window.localStorage.setItem(KEY, shown ? 'shown' : 'hidden')
  } catch {
    // Storage can be blocked: the column then keeps its state for this visit only.
  }
}

/**
 * Whether the Details column shows, where there is room for it. The reader's
 * choice stays in this browser. The first render, on the server too, shows it.
 * `toggled` is true once the reader pressed it: only then does the column move,
 * so a stored choice applies at once on a visit.
 */
export function useDetailsColumn(): [shown: boolean, toggle: () => void, toggled: boolean] {
  const [shown, setShown] = useState(true)
  const [toggled, setToggled] = useState(false)
  useEffect(() => setShown(read()), [])
  const toggle = useCallback(() => {
    setToggled(true)
    setShown((was) => {
      write(!was)
      return !was
    })
  }, [])
  return [shown, toggle, toggled]
}
