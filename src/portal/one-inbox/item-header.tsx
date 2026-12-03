import { ChevronDown, ChevronLeft, ChevronUp, Eye, PanelRight, PenLine } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRef, type ReactNode, type Ref } from 'react'

import { AvatarGroup } from '@/components/arc/avatar-group/avatar-group'
import { Button } from '@/components/arc/button/button'
import { ButtonGroup, type ButtonGroupItem } from '@/components/arc/button-group/button-group'
import { PersonHover } from '@/components/space/person-hover'
import { preloadable } from '@/lib/preloadable'

import { faceOf, usePersonCard } from './person-row'
import type { RowType } from './thread-model'
import { TypeIcon } from './type-icon'
import type { ItemStatus, ItemThread } from './types'
import { useOverlay } from './use-overlay'
import styles from './thread.module.css'

const ThreadPeopleDialog = preloadable(() =>
  import('./thread-people-dialog').then((m) => m.ThreadPeopleDialog),
)

/** The faces the header shows before the rest become a count. */
const FACES = 5

/** The type of the open item: its glyph and its word. */
export function TypeLabel({ type }: { type: RowType }): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox.types')
  return (
    <span className={styles.type}>
      <TypeIcon type={type} size={14} />
      {t(type)}
    </span>
  )
}

/**
 * The faces of the owners and the assigned reviewers, once the item has a
 * reviewer. Each face opens its person's card; the count of the rest opens
 * everyone in a dialog.
 */
export function ThreadPeople({ thread }: { thread: ItemThread }): React.JSX.Element | null {
  const t = useTranslations('Portal.oneInbox.item')
  const cardOf = usePersonCard()
  const dialog = useOverlay()
  const opener = useRef<HTMLButtonElement>(null)
  const { owners, reviewers } = thread
  if (reviewers.length === 0) return null
  const people = [
    ...owners.map((member, index) => ({ id: `owner:${index}:${member.name}`, member })),
    ...reviewers.map((member) => ({ id: `reviewer:${member.assignedAt}:${member.name}`, member })),
  ]
  const byId = new Map(people.map(({ id, member }) => [id, member]))
  const intent = people.length > FACES ? ThreadPeopleDialog.preload : undefined
  return (
    <span className={styles.faces} onPointerEnter={intent} onPointerDown={intent} onFocus={intent}>
      <AvatarGroup
        members={people.map(({ id, member }) => ({ id, ...faceOf(member) }))}
        size="sm"
        max={FACES}
        label={t('people', { count: people.length })}
        overflowLabel={(count) => t('morePeople', { count })}
        wrap={({ id }, face) => (
          <PersonHover person={cardOf(byId.get(String(id))!)}>{face}</PersonHover>
        )}
        onOverflowClick={(event) => {
          // The pressed button itself: not every browser focuses a button on a click.
          opener.current = event.currentTarget
          dialog.show()
        }}
      />
      {dialog.used && (
        <ThreadPeopleDialog
          open={dialog.open}
          thread={thread}
          onOpenChange={dialog.change}
          // The dialog has no trigger of its own: focus goes back to the count.
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            opener.current?.focus()
          }}
        />
      )}
    </span>
  )
}

export type DetailsButton = {
  status: ItemStatus
  ref: Ref<HTMLButtonElement>
  expanded: boolean
  /** With room for the Details column the button shows and hides it; else it opens an overlay. */
  column: { id: string } | null
  onPress: () => void
  onIntent: () => void
}

/** Where the open item opens: its draft preview and its dashboard page, when the viewer has them. */
export type ItemOpen = {
  dashboard: string | null
  preview: string | null
  onPreview: () => void
  /** The pointer or focus is on Preview: fetch its dialog. */
  onPreviewIntent: () => void
}

/**
 * Preview and Edit (the dashboard page, in a new tab) side by side, each only
 * for a viewer who has it.
 */
function OpenButtons({ dashboard, preview, onPreview, onPreviewIntent }: ItemOpen) {
  const t = useTranslations('Portal.oneInbox')
  const items: ButtonGroupItem[] = []
  if (preview) {
    items.push({
      id: 'preview',
      label: t('preview.open'),
      icon: <Eye size={16} aria-hidden="true" />,
      onSelect: onPreview,
    })
  }
  if (dashboard) {
    items.push({
      id: 'edit',
      label: t('item.edit'),
      name: t('item.editNewTab'),
      icon: <PenLine size={16} aria-hidden="true" />,
      href: dashboard,
      target: '_blank',
    })
  }
  if (items.length === 0) return null
  const intent = preview ? onPreviewIntent : undefined
  return (
    <span
      className={styles.openGroup}
      onPointerEnter={intent}
      onPointerDown={intent}
      onFocus={intent}
    >
      <ButtonGroup label={t('preview.actions')} size="sm" collapseLabels items={items} />
    </span>
  )
}

/**
 * The header of the open item. One slim row: the way around the list (back,
 * previous, next, the place in it), then the buttons of the item, with the
 * Details button last, beside the panel it opens. Then the title, and one line of what the item is, which the caller writes.
 */
export function ItemHeader({
  title,
  position,
  details,
  open,
  children,
  onBack,
  onPrevious,
  onNext,
}: {
  title: string
  /** The place of the item among the shown rows, from 1; absent when it is not among them. */
  position: { at: number; of: number } | null
  /** Opens Details where it has no column. */
  details?: DetailsButton
  open?: ItemOpen
  children?: ReactNode
  onBack: () => void
  onPrevious: (() => void) | undefined
  onNext: (() => void) | undefined
}): React.JSX.Element {
  const t = useTranslations('Portal.oneInbox')
  return (
    <header className={styles.itemHeader}>
      <div className={styles.bar}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.back}
          aria-label={t('item.back')}
          onClick={onBack}
        >
          <ChevronLeft className={styles.backIcon} size={18} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.step}
          aria-label={t('item.previous')}
          disabled={!onPrevious}
          onClick={onPrevious}
        >
          <ChevronUp size={16} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.step}
          aria-label={t('item.next')}
          disabled={!onNext}
          onClick={onNext}
        >
          <ChevronDown size={16} aria-hidden="true" />
        </Button>
        {position && <span className={styles.position}>{t('item.position', position)}</span>}
        <span className={styles.grow} />
        {open && <OpenButtons {...open} />}
        {details && (
          <Button
            ref={details.ref}
            type="button"
            variant="secondary"
            size="sm"
            data-inbox-status-button
            aria-haspopup={details.column ? undefined : 'dialog'}
            aria-controls={details.column?.id}
            aria-expanded={details.expanded}
            aria-label={
              details.column
                ? t(details.expanded ? 'item.hideDetails' : 'item.showDetails')
                : t('item.statusButton', { status: t(`status.${details.status}`) })
            }
            aria-keyshortcuts="I"
            onClick={details.onPress}
            onPointerEnter={details.onIntent}
            onPointerDown={details.onIntent}
            onFocus={details.onIntent}
          >
            <PanelRight size={16} aria-hidden="true" />
          </Button>
        )}
      </div>
      <div className={styles.itemTitle}>
        <h2 tabIndex={-1} dir="auto" data-inbox-focus="title">
          {title}
        </h2>
        <div className={styles.itemMeta}>{children}</div>
      </div>
    </header>
  )
}
