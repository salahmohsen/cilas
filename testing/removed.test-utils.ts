export const removed = (element: Element) =>
  new Promise<void>((resolve) => {
    const observer = new MutationObserver(() => check())
    const check = () => {
      if (element.isConnected) return
      observer.disconnect()
      resolve()
    }
    observer.observe(document, { childList: true, subtree: true })
    check()
  })
