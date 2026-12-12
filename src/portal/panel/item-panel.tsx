import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, type ReactNode } from 'react'

import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'
import { Button } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { Drawer, DrawerContent } from '@/components/arc/drawer/drawer'
import { isRtl } from '@/i18n/routing'

import styles from './item-panel.module.css'
import { useWide } from './use-wide'

/** Where the item is in the list it steps through, and the words of its buttons. */
export type ItemPanelNav = {
  /** From zero. -1 when the item is no longer in the list. */
  position: number
  total: number
  onStep: (by: 1 | -1) => void
  /** The whole address of this very item, for Copy link; empty hides it. */
  link: string
  labels: {
    previous: string
    next: string
    /** Read by screen readers only (T-037): "2 of 14". */
    position: (position: number, total: number) => string
    copy: string
    copied: string
    failed: string
  }
}

export type ItemPanelProps = {
  open: boolean
  title: string
  /** The body shows the title itself: the header keeps it for screen readers only, so it shows once. */
  titleInBody?: boolean
  description?: string
  nav: ItemPanelNav
  onClose: () => void
  /** The panel has no trigger of its own, so its owner says where focus goes back. */
  onCloseAutoFocus: (event: Event) => void
  children: ReactNode
}

/** Typing in a field types the letter; J and K step only outside one. */
const typesText = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

/**
 * The read-only side panel of a portal list or board: a drawer from the end
 * side on a wide window, a bottom sheet on a phone. Its header holds previous,
 * next and Copy link beside the close button; J and K step too.
 */
export function ItemPanel({
  open,
  title,
  titleInBody = false,
  description,
  nav,
  onClose,
  onCloseAutoFocus,
  children,
}: ItemPanelProps): React.JSX.Element {
  const t = useTranslations('Portal.panel')
  const rtl = isRtl(useLocale())
  const wide = useWide()
  const { position, total, onStep } = nav
  const first = position <= 0
  const last = position === -1 || position >= total - 1

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (typesText(event.target)) return
      const key = event.key.toLowerCase()
      if (key === 'j' && !last) onStep(1)
      else if (key === 'k' && !first) onStep(-1)
      else return
      event.preventDefault()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, first, last, onStep])

  const onOpenChange = (next: boolean) => {
    if (!next) onClose()
  }
  const actions = <PanelNav nav={nav} first={first} last={last} rtl={rtl} />
  const quietTitle = titleInBody ? ` ${styles.titleInBody}` : ''
  const body = (
    <div className={styles.body} dir={rtl ? 'rtl' : 'ltr'}>
      {children}
    </div>
  )
  if (wide)
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          className={`arc-scope ${styles.drawer}${quietTitle}`}
          side={rtl ? 'left' : 'right'}
          dir={rtl ? 'rtl' : 'ltr'}
          title={title}
          description={description}
          closeLabel={t('close')}
          actions={actions}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          {body}
        </DrawerContent>
      </Drawer>
    )
  return (
    <BottomSheet
      className={`arc-scope ${styles.sheet}${quietTitle}`}
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      detents={[0.6, 0.94]}
      initialDetent={1}
      closeLabel={t('close')}
      actions={actions}
      labels={{
        expand: t('expand'),
        collapse: t('collapse'),
        expanded: t('expanded'),
        collapsed: t('collapsed'),
        height: (percent) => t('height', { percent }),
      }}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      {body}
    </BottomSheet>
  )
}

/** Previous, next and Copy link. The group names the place in the list for screen readers. */
export function PanelNav({
  nav,
  first,
  last,
  rtl,
}: {
  nav: ItemPanelNav
  first: boolean
  last: boolean
  rtl: boolean
}) {
  const { position, total, onStep, link, labels } = nav
  const [Back, Forward] = rtl ? [ChevronRight, ChevronLeft] : [ChevronLeft, ChevronRight]
  return (
    <div
      role="group"
      className={styles.nav}
      aria-label={position === -1 ? undefined : labels.position(position + 1, total)}
    >
      {/* Not `disabled`: focus would drop out of the panel at the end of the list. */}
      <Button
        variant="secondary"
        size="sm"
        aria-label={labels.previous}
        aria-disabled={first || undefined}
        onClick={() => {
          if (!first) onStep(-1)
        }}
      >
        <Back size={16} strokeWidth={1.75} aria-hidden />
      </Button>
      <Button
        variant="secondary"
        size="sm"
        aria-label={labels.next}
        aria-disabled={last || undefined}
        onClick={() => {
          if (!last) onStep(1)
        }}
      >
        <Forward size={16} strokeWidth={1.75} aria-hidden />
      </Button>
      {/* Keyed by the address, so "Link copied" never stays on another item's link. None until the item has one. */}
      {link ? (
        <CopyButton
          key={link}
          iconOnly
          value={link}
          label={labels.copy}
          copiedLabel={labels.copied}
          failedLabel={labels.failed}
        />
      ) : null}
    </div>
  )
}
