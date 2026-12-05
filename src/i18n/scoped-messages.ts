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
 * every portal page draws come along: the page header, the sidebar toggle and the
 * pending toasts.
 */
export function portalShellMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  const portal = messages.Portal as AbstractIntlMessages
  const { header, fold, pending } = portal
  return { header, fold, pending } as AbstractIntlMessages
}
