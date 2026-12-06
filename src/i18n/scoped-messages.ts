import type { AbstractIntlMessages } from 'next-intl'

/**
 * Words of one page that no other page needs. The root provider leaves them out,
 * and the page gives them to its own provider, so a visitor of another page does
 * not download them. Each entry is the path of a message group.
 */
const SCOPED_PATHS = [
  ['Portal', 'oneInbox'],
  ['Portal', 'applicants'],
] as const

const isGroup = (value: unknown): value is AbstractIntlMessages =>
  typeof value === 'object' && value !== null

/** Every message except the scoped groups: for the root provider. */
export function rootMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  return SCOPED_PATHS.reduce<AbstractIntlMessages>((rest, [parent, leaf]) => {
    const group = rest[parent]
    if (!isGroup(group)) return rest
    const { [leaf]: _scoped, ...others } = group
    return { ...rest, [parent]: others }
  }, messages)
}

/** Only the scoped group at `path`, at its place in the tree: for the page's own provider. */
export function scopedMessages(
  messages: AbstractIntlMessages,
  path: (typeof SCOPED_PATHS)[number],
): AbstractIntlMessages {
  const [parent, leaf] = path
  const group = messages[parent]
  return { [parent]: { [leaf]: isGroup(group) ? group[leaf] : {} } }
}

export const INBOX_MESSAGES = SCOPED_PATHS[0]
export const APPLICANTS_MESSAGES = SCOPED_PATHS[1]

/**
 * A page's own provider replaces the root's `Portal` words, so the words of what
 * every portal page draws come along: the page header, the sidebar toggle, the
 * pending toasts and the item panel's frame.
 */
export function portalShellMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  const portal = messages.Portal as AbstractIntlMessages
  const { header, fold, pending, panel } = portal
  return { header, fold, pending, panel } as AbstractIntlMessages
}

/**
 * The words of the applicants page's own provider: the board's scoped words, the portal
 * shell, the read-only application form, and the comment thread of its discussion with
 * the role names on a person's card.
 */
export function applicantsPageMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  const spaces = messages.Spaces as AbstractIntlMessages
  return {
    Portal: {
      ...(scopedMessages(messages, APPLICANTS_MESSAGES).Portal as object),
      ...(portalShellMessages(messages) as object),
    },
    Forms: messages.Forms as AbstractIntlMessages,
    CommentThread: messages.CommentThread as AbstractIntlMessages,
    SpaceReactions: messages.SpaceReactions as AbstractIntlMessages,
    Spaces: { team: spaces.team, fellow: spaces.fellow } as AbstractIntlMessages,
  }
}

/**
 * The words of the Inbox page's own provider: its scoped words, the portal shell, the
 * kinds of notification, and the owner's "Not sent" line (`useMissingText`).
 */
export function inboxPageMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  const portal = messages.Portal as AbstractIntlMessages
  const { incomplete, missing } = portal.document as AbstractIntlMessages
  return {
    Portal: {
      ...(scopedMessages(messages, INBOX_MESSAGES).Portal as object),
      ...(portalShellMessages(messages) as object),
      document: { incomplete, missing },
    },
    Notifications: { kinds: (messages.Notifications as AbstractIntlMessages).kinds },
  } as AbstractIntlMessages
}
