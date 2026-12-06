'use client'

import { AvatarImage } from '@/components/arc/lib/avatar-image'

import {
  Fragment,
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'motion/react'
import type { Transition, Variants } from 'motion/react'
import { Check, ChevronRight, CornerDownRight, RotateCcw, Send, SmilePlus, X } from 'lucide-react'
import { motionTokens } from '../lib/motion-tokens'
import { ArcImage } from '../lib/arc-provider'
import styles from './comment-thread.module.css'

export interface CommentAuthor {
  id: string
  name: string
  /** Square image URL. Initials are shown without one. */
  avatar?: string
  fallbackSeed?: string
}

export interface CommentReaction {
  emoji: string
  /** Ids of the people who reacted. */
  users: string[]
}

export interface ThreadComment {
  id: string
  author: CommentAuthor
  /** Plain text. "@Full Name" mentions of known people are highlighted. */
  body: string
  /** Display label such as "2h" or "Sep 18". */
  createdAt: string
  edited?: boolean
  /** A deleted comment that still has replies keeps its place as a quiet placeholder. */
  deleted?: boolean
  reactions?: CommentReaction[]
  replies?: ThreadComment[]
  /** The people behind the "@Name" mentions in `body`, in order, so two people with one name stay apart. */
  mentions?: CommentAuthor[]
}

const escapeName = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Finds every "@Name" of a known person in `text`. Each one takes the first
 * unused person of `mentions` with that name (the order they were picked in),
 * then the first person of `people` with that name.
 */
export function matchMentions(
  text: string,
  mentions: CommentAuthor[],
  people: CommentAuthor[] = [],
): { start: number; end: number; person: CommentAuthor }[] {
  const names = [...new Set([...mentions, ...people].map((person) => person.name))]
    .sort((a, b) => b.length - a.length)
    .map(escapeName)
  if (!names.length) return []
  const unused = [...mentions]
  const found: { start: number; end: number; person: CommentAuthor }[] = []
  for (const match of text.matchAll(new RegExp(`@(${names.join('|')})`, 'g'))) {
    const name = match[1]!
    const at = unused.findIndex((person) => person.name === name)
    const person = at >= 0 ? unused.splice(at, 1)[0] : people.find((p) => p.name === name)
    if (person) found.push({ start: match.index, end: match.index + match[0].length, person })
  }
  return found
}

/** Something a comment can name with "#", such as a course session. Its `name` follows the "#" in the text. */
export interface CommentTopic {
  id: string
  name: string
  /** A quiet second line in the suggestions, such as a date. */
  hint?: string
}

/** Finds every "#name" of a known topic in `text`, longest names first. */
export function matchTopics(
  text: string,
  topics: CommentTopic[],
): { start: number; end: number; topic: CommentTopic }[] {
  const byName = new Map(topics.map((topic) => [topic.name, topic]))
  const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(escapeName)
  if (!names.length) return []
  return [...text.matchAll(new RegExp(`#(${names.join('|')})`, 'g'))].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    topic: byName.get(match[1]!)!,
  }))
}

/** The "#" topics, shared by every body and composer of one thread. */
const TopicsContext = createContext<{
  topics: CommentTopic[]
  label: string
  render?: (topic: CommentTopic, text: string) => ReactNode
}>({ topics: [], label: 'Topics' })

/** What changed, for syncing to a server. `comments` on `onCommentsChange` is always the full next tree. */
export type CommentThreadEvent =
  | { type: 'reply'; comment: ThreadComment; parentId: string | null }
  | { type: 'edit'; id: string; body: string; mentions: CommentAuthor[] }
  | { type: 'delete'; id: string }
  | { type: 'react'; id: string; emoji: string; added: boolean }

/** Every word the thread shows or announces. Each one has an English default; words with a count or a name are functions, so an app can apply its own plural rules. */
export interface CommentThreadLabels {
  /** Accessible name of the whole thread. */
  thread?: string
  /** Header and resolved chip, such as "3 comments". */
  commentCount?: (count: number) => string
  /** Resolved chip, such as "2 people". */
  peopleCount?: (count: number) => string
  resolve?: string
  /** Title of the resolved chip. */
  resolved?: string
  reopen?: string
  /** Shown when there are no comments. */
  empty?: string
  reply?: string
  edit?: string
  delete?: string
  cancel?: string
  send?: string
  /** Saves an edit. */
  save?: string
  /** Placeholder and accessible name of the edit field. */
  editComment?: string
  /** After the time of an edited comment. */
  edited?: string
  deleteConfirm?: string
  /** Placeholder text of a deleted comment that still has replies. */
  deletedText?: string
  /** Accessible name of that placeholder. */
  deletedComment?: string
  /** Above the composer while replying. The name inside it is highlighted. */
  replyingTo?: (name: string) => string
  cancelReply?: string
  showReplies?: (count: number) => string
  hideReplies?: string
  addReaction?: string
  closeReactions?: string
  /** Accessible name of the reaction picker. */
  reactions?: string
  /** Accessible name of an emoji in the picker. */
  reactWith?: (emoji: string) => string
  /** Accessible name of a reaction under a comment. */
  reactionCount?: (emoji: string, count: number, includesYou: boolean) => string
  /** Accessible name of the @mention suggestions. */
  mentions?: string
  /** Accessible name of the #topic suggestions. */
  topics?: string
}

const DEFAULT_LABELS: Required<CommentThreadLabels> = {
  thread: 'Comment thread',
  commentCount: (count) => `${count} ${count === 1 ? 'comment' : 'comments'}`,
  peopleCount: (count) => `${count} ${count === 1 ? 'person' : 'people'}`,
  resolve: 'Resolve',
  resolved: 'Resolved',
  reopen: 'Reopen',
  empty: 'No comments yet. Start the conversation below.',
  reply: 'Reply',
  edit: 'Edit',
  delete: 'Delete',
  cancel: 'Cancel',
  send: 'Send',
  save: 'Save',
  editComment: 'Edit comment',
  edited: 'edited',
  deleteConfirm: 'Delete this comment?',
  deletedText: 'This comment was deleted',
  deletedComment: 'Deleted comment',
  replyingTo: (name) => `Replying to ${name}`,
  cancelReply: 'Cancel reply',
  showReplies: (count) => `Show ${count} ${count === 1 ? 'reply' : 'replies'}`,
  hideReplies: 'Hide replies',
  addReaction: 'Add reaction',
  closeReactions: 'Close reactions',
  reactions: 'Reactions',
  reactWith: (emoji) => `React with ${emoji}`,
  reactionCount: (emoji, count, includesYou) =>
    `${emoji} ${count}${includesYou ? ', including you' : ''}`,
  mentions: 'People',
  topics: 'Topics',
}

/** A key passed as undefined keeps its default too. */
const withDefaults = <T extends object>(defaults: Required<T>, given?: T): Required<T> => ({
  ...defaults,
  ...Object.fromEntries(Object.entries(given ?? {}).filter(([, value]) => value !== undefined)),
})

/**
 * A threaded discussion: replies nest under their comment and collapse, reactions toggle with a count that rolls,
 * authors edit and delete their own comments in place, mentions autocomplete in the composer, and resolving folds the
 * whole thread into a single chip that reopens it. Controlled with `comments` and `resolved`, or uncontrolled.
 */
export interface CommentThreadProps {
  comments?: ThreadComment[]
  defaultComments?: ThreadComment[]
  onCommentsChange?: (comments: ThreadComment[], event: CommentThreadEvent) => void
  /** The person writing. Their comments can be edited and deleted. */
  currentUser: CommentAuthor
  /** People who can be mentioned. Defaults to everyone in the thread. */
  people?: CommentAuthor[]
  resolved?: boolean
  defaultResolved?: boolean
  onResolvedChange?: (resolved: boolean) => void
  /** What the thread is about, shown in its header, such as "Hero headline". */
  title?: ReactNode
  /** Emoji offered by the reaction picker. */
  reactions?: string[]
  /** Draws a reaction in the picker and under a comment. Defaults to the emoji itself. */
  renderReaction?: (emoji: string) => ReactNode
  placeholder?: string
  /** Replies deeper than this attach to the deepest allowed parent. Defaults to 2. */
  maxDepth?: number
  /** Label for comments written now. */
  nowLabel?: string
  /** Words for localization. Leave out any key to keep its English default. */
  labels?: CommentThreadLabels
  /** Shows Resolve in the header. Defaults to true. */
  resolvable?: boolean
  /** Shows the header with the comment count. Defaults to true; a thread that shows only part of its comments can hide it. */
  showHeader?: boolean
  /** Content inside the thread, above the comments, such as a button that reveals earlier ones. */
  listHeader?: ReactNode
  /** Shows the composer and Reply. False leaves the thread to read and react to. Defaults to true. */
  canReply?: boolean
  /** Which comments offer a new reaction, such as only saved ones. Defaults to all. */
  canReactTo?: (comment: ThreadComment) => boolean
  /** Which comments offer Reply, such as only saved ones. Defaults to all. */
  canReplyTo?: (comment: ThreadComment) => boolean
  /** Who may edit or delete a comment. Defaults to its author. */
  canEdit?: (comment: ThreadComment) => boolean
  canDelete?: (comment: ThreadComment) => boolean
  /** Renders an author's name, such as inside a hover card. */
  renderName?: (author: CommentAuthor) => ReactNode
  /** Renders a highlighted "@Full Name", such as a link. */
  renderMention?: (person: CommentAuthor, text: string) => ReactNode
  /** Renders the plain text between mentions, such as turning an address into a link. */
  renderText?: (text: string) => ReactNode
  /** Things a comment can name with "#"; without them "#" stays an ordinary character. */
  topics?: CommentTopic[]
  /** Renders a highlighted "#name", such as a link. */
  renderTopic?: (topic: CommentTopic, text: string) => ReactNode
  /** Extra content under a comment's body, such as an attachment. */
  renderExtra?: (comment: ThreadComment) => ReactNode
  /** Extra content beside the composer's send button, such as an attach button. */
  composerExtra?: ReactNode
  /** Content under the composer, such as previews of attached files. */
  composerAttachments?: ReactNode
  /** Change it to move focus into the composer, such as from a Comment button outside the thread. */
  composerFocusKey?: number
  /** Text that did not save. Each new object puts it back: a new comment into the composer, an edit into its comment's editor. */
  unsent?: UnsentComment | null
  /** The new-comment composer's send and extra buttons float inside the field as icons, leaving the text the full width. */
  inlineActions?: boolean
  /** Drops the panel's border, background and side padding, for a thread that sits inside another card. */
  flush?: boolean
  className?: string
}

type Bezier = [number, number, number, number]
const enter = [...motionTokens.ease.enter] as Bezier
const standard = [...motionTokens.ease.standard] as Bezier
const physical = (visualDuration: number, bounce: number): Transition => {
  const root = (2 * Math.PI) / (visualDuration * 1.2)
  return { type: 'spring', stiffness: root * root, damping: 2 * (1 - bounce) * root, mass: 1 }
}
const HEIGHT = physical(0.42, 0)
const DEFAULT_REACTIONS = ['👍', '❤️', '🎉', '👀', '🚀', '✅']

const subscribe = () => () => {}
function useReducedFlag() {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
  return !!useReducedMotion() && hydrated
}

/* Tree helpers. Every change returns a new tree so controlled parents can store it as is. */
const mapTree = (
  list: ThreadComment[],
  id: string,
  fn: (comment: ThreadComment) => ThreadComment | null,
): ThreadComment[] =>
  list.flatMap((comment) => {
    if (comment.id === id) {
      const next = fn(comment)
      return next ? [next] : []
    }
    return comment.replies?.length
      ? [{ ...comment, replies: mapTree(comment.replies, id, fn) }]
      : [comment]
  })
const countTree = (list: ThreadComment[]): number =>
  list.reduce(
    (sum, comment) => sum + (comment.deleted ? 0 : 1) + countTree(comment.replies ?? []),
    0,
  )
const authorsOf = (list: ThreadComment[], into = new Map<string, CommentAuthor>()) => {
  list.forEach((comment) => {
    if (!comment.deleted) into.set(comment.author.id, comment.author)
    authorsOf(comment.replies ?? [], into)
  })
  return into
}
/** Path of ids from the root to `id`. */
const pathTo = (list: ThreadComment[], id: string, trail: string[] = []): string[] | null => {
  for (const comment of list) {
    if (comment.id === id) return [...trail, id]
    const found = pathTo(comment.replies ?? [], id, [...trail, comment.id])
    if (found) return found
  }
  return null
}
/** The ids of the comments above one, outermost first; empty when it is not in the list. */
const ancestorsOf = (list: ThreadComment[], id: string, above: string[] = []): string[] => {
  for (const comment of list) {
    if (comment.id === id) return above
    const found = ancestorsOf(comment.replies ?? [], id, [...above, comment.id])
    if (found.length) return found
  }
  return []
}

/** Ui with one comment's editor open, and its thread expanded so the editor shows. */
const openEditor = (ui: Ui, list: ThreadComment[], id: string | null): Ui => ({
  ...ui,
  editing: id,
  confirming: null,
  picker: null,
  collapsed: id
    ? { ...ui.collapsed, ...Object.fromEntries(ancestorsOf(list, id).map((a) => [a, false])) }
    : ui.collapsed,
})

const find = (list: ThreadComment[], id: string): ThreadComment | null => {
  for (const comment of list) {
    if (comment.id === id) return comment
    const found = find(comment.replies ?? [], id)
    if (found) return found
  }
  return null
}

/** Whether a comment is in the list and not deleted, so its editor can open. */
const shown = (list: ThreadComment[], id: string) => {
  const comment = find(list, id)
  return comment !== null && !comment.deleted
}
/** Wraps the first `part` inside `text`, so a translated sentence keeps its highlighted name wherever the language puts it. */
const highlight = (text: string, part: string, className?: string): ReactNode => {
  const at = part ? text.indexOf(part) : -1
  return at < 0 ? (
    text
  ) : (
    <>
      {text.slice(0, at)}
      <span className={className}>{part}</span>
      {text.slice(at + part.length)}
    </>
  )
}
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
let serial = 0
const newId = () => `c-${Date.now().toString(36)}-${(serial++).toString(36)}`

function Avatar({ author, size = 28 }: { author: CommentAuthor; size?: number }) {
  if (author.fallbackSeed)
    return (
      <AvatarImage
        src={author.avatar}
        fallbackSeed={author.fallbackSeed}
        className={styles.avatar}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        aria-hidden="true"
      />
    )
  return author.avatar ? (
    <ArcImage
      className={styles.avatar}
      src={author.avatar}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      className={styles.avatar}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden="true"
    >
      {initials(author.name)}
    </span>
  )
}

/** Highlights "@Full Name" for known people. */
function Body({
  text,
  people,
  mentions,
  renderMention,
  renderText,
}: {
  text: string
  people: CommentAuthor[]
  mentions?: CommentAuthor[]
  renderMention?: (person: CommentAuthor, text: string) => ReactNode
  renderText?: (text: string) => ReactNode
}) {
  const topics = useContext(TopicsContext)
  const parts = useMemo(() => {
    const found = [
      ...matchMentions(text, mentions ?? [], people),
      ...matchTopics(text, topics.topics),
    ].sort((a, b) => a.start - b.start)
    const out: (
      | string
      | { person: CommentAuthor; text: string }
      | { topic: CommentTopic; text: string }
    )[] = []
    let from = 0
    for (const hit of found) {
      if (hit.start < from) continue
      const part = text.slice(hit.start, hit.end)
      out.push(
        text.slice(from, hit.start),
        'person' in hit ? { person: hit.person, text: part } : { topic: hit.topic, text: part },
      )
      from = hit.end
    }
    out.push(text.slice(from))
    return out
  }, [mentions, people, text, topics.topics])
  return (
    <p className={styles.body} dir="auto">
      {parts.map((part, index) =>
        typeof part === 'string' ? (
          renderText ? (
            <Fragment key={index}>{renderText(part)}</Fragment>
          ) : (
            part
          )
        ) : (
          <span key={index} className={styles.mention}>
            {'topic' in part
              ? topics.render
                ? topics.render(part.topic, part.text)
                : part.text
              : renderMention
                ? renderMention(part.person, part.text)
                : part.text}
          </span>
        ),
      )}
    </p>
  )
}

const roll: Variants = {
  hidden: (dir: number) => ({ y: `${dir * 70}%`, opacity: 0 }),
  shown: { y: 0, opacity: 1 },
  gone: (dir: number) => ({ y: `${dir * -70}%`, opacity: 0 }),
}
const rollReduced: Variants = {
  hidden: { opacity: 0 },
  shown: { opacity: 1 },
  gone: { opacity: 0 },
}

/** Rolls a count up or down in place. */
function Count({ value, reduced }: { value: number; reduced: boolean }) {
  const [last, setLast] = useState(value)
  const [dir, setDir] = useState(1)
  if (value !== last) {
    setDir(value > last ? 1 : -1)
    setLast(value)
  }
  return (
    <span className={styles.count}>
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <motion.span
          key={value}
          custom={dir}
          variants={reduced ? rollReduced : roll}
          initial="hidden"
          animate="shown"
          exit="gone"
          transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Follows its content's height exactly, except when `morphKey` changes: then it springs, so the thread and the resolved chip morph into each other. */
function AutoHeight({
  children,
  reduced,
  morphKey,
}: {
  children: ReactNode
  reduced: boolean
  morphKey: string
}) {
  const inner = useRef<HTMLDivElement>(null)
  const height = useMotionValue(0)
  const [measured, setMeasured] = useState(false)
  const morphing = useRef(false)
  const lastKey = useRef(morphKey)
  useLayoutEffect(() => {
    if (lastKey.current !== morphKey) {
      lastKey.current = morphKey
      morphing.current = true
    }
  }, [morphKey])
  useLayoutEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    // The border box keeps subpixel line heights, so the frame never clips a fraction of the last line.
    const observer = new ResizeObserver(([entry]) => {
      const next = entry?.borderBoxSize?.[0]?.blockSize ?? node.offsetHeight
      if (morphing.current && !reduced) {
        morphing.current = false
        animate(height, next, HEIGHT)
        return
      }
      if (height.isAnimating()) {
        animate(height, next, HEIGHT)
        return
      }
      height.jump(next)
      setMeasured(true)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [height, reduced])
  return (
    <motion.div className={styles.autoHeight} style={{ height: measured ? height : 'auto' }}>
      <div ref={inner} className={styles.autoInner}>
        {children}
      </div>
    </motion.div>
  )
}

/** A new comment that did not save. */
export type UnsentReply = {
  body: string
  mentions: CommentAuthor[]
  parentId: string | null
}

/** An edit of comment `editId` that did not save. */
export type UnsentEdit = {
  body: string
  mentions: CommentAuthor[]
  editId: string
}

export type UnsentComment = UnsentReply | UnsentEdit

interface ComposerProps {
  people: CommentAuthor[]
  initial?: string
  placeholder: string
  submitLabel: string
  autoFocus?: boolean
  focusKey?: number
  onSubmit: (body: string, mentions: CommentAuthor[]) => void
  /** Mentions already in `initial`, in order. */
  initialMentions?: CommentAuthor[]
  /** Starts an empty field with "@Name". The text goes again if the person changes before anything else is typed. */
  prefill?: CommentAuthor | null
  /** Text that did not save. Each new object puts it back, before what was typed since. */
  unsent?: Pick<UnsentComment, 'body' | 'mentions'> | null
  onCancel?: () => void
  leading?: ReactNode
  trailing?: ReactNode
  below?: ReactNode
  compact?: boolean
  /** Send and `trailing` float inside the field as icon buttons; the reply bar's own button cancels. */
  inline?: boolean
  cancelLabel: string
  mentionsLabel: string
}

/** A growing text field with @mention suggestions. ⌘ or Ctrl + Enter sends; Escape cancels. */
/** The picks that still have their "@Name" in the text, in text order. */
const matchedPicks = (text: string, picked: CommentAuthor[]) =>
  matchMentions(text, picked)
    .map((found) => found.person)
    .filter((person) => picked.includes(person))

function Composer({
  people,
  initial = '',
  initialMentions,
  prefill = null,
  unsent = null,
  placeholder,
  submitLabel,
  autoFocus,
  focusKey,
  onSubmit,
  onCancel,
  leading,
  trailing,
  below,
  compact,
  inline,
  cancelLabel,
  mentionsLabel,
}: ComposerProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const reduced = useReducedFlag()
  const field = useRef<HTMLTextAreaElement>(null)
  const floating = useRef<HTMLDivElement>(null)
  // The text stops short of the floating buttons, whatever `trailing` holds.
  const [clear, setClear] = useState<number>()
  useLayoutEffect(() => {
    const node = floating.current
    if (!node) return
    const observer = new ResizeObserver(() => setClear(node.offsetWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const [text, setText] = useState(unsent?.body ?? initial)
  // Picked people, kept in the order their "@Name" appears in the text.
  const [picked, setPicked] = useState<CommentAuthor[]>(unsent?.mentions ?? initialMentions ?? [])
  const [filled, setFilled] = useState(prefill)
  if (prefill !== filled) {
    setFilled(prefill)
    // A draft the person wrote stays; only an empty field or the untouched "@Name" changes.
    if (text.trim() === '' || (filled && text === `@${filled.name} `)) {
      setText(prefill ? `@${prefill.name} ` : '')
      setPicked(prefill ? [prefill] : [])
    }
  }
  const [returned, setReturned] = useState(unsent)
  if (unsent !== returned) {
    setReturned(unsent)
    // Whatever was typed since stays, after the text that comes back. An untouched field
    // takes the returned text alone.
    if (unsent) {
      const typed = text.trim() !== '' && text !== initial && text !== unsent.body
      setText(typed ? `${unsent.body}\n\n${text}` : unsent.body)
      setPicked(typed ? [...unsent.mentions, ...picked] : unsent.mentions)
    }
  }
  const { topics, label: topicsLabel } = useContext(TopicsContext)
  const [query, setQuery] = useState<{ start: number; term: string; marker: '@' | '#' } | null>(
    null,
  )
  const [active, setActive] = useState(0)
  const suggestions = useMemo((): (CommentAuthor | (CommentTopic & { topic: true }))[] => {
    if (!query) return []
    const term = query.term.toLowerCase()
    const fits = (name: string) =>
      name
        .toLowerCase()
        .split(' ')
        .some((part) => part.startsWith(term)) || name.toLowerCase().startsWith(term)
    if (query.marker === '#')
      return topics
        .filter((topic) => fits(`${topic.name} ${topic.hint ?? ''}`))
        .slice(0, 6)
        .map((topic) => ({ ...topic, topic: true as const }))
    return people.filter((person) => fits(person.name)).slice(0, 5)
  }, [people, query, topics])
  const open = !!query && suggestions.length > 0

  useEffect(() => {
    if (!autoFocus && !focusKey) return
    const node = field.current
    if (!node) return
    node.focus({ preventScroll: true })
    node.setSelectionRange(node.value.length, node.value.length)
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth'
    // Does nothing when the field is already in view.
    node.scrollIntoView({ block: 'nearest', behavior })
    const viewport = window.visualViewport
    if (!viewport) return
    // A phone's keyboard opens after the focus and can cover the field.
    const onResize = () => {
      const bottom = viewport.offsetTop + viewport.height
      if (document.activeElement === node && node.getBoundingClientRect().bottom > bottom)
        node.scrollIntoView({ block: 'center', behavior })
    }
    viewport.addEventListener('resize', onResize)
    const stop = () => viewport.removeEventListener('resize', onResize)
    const timer = setTimeout(stop, 1000)
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [autoFocus, focusKey])

  const readQuery = (value: string, caret: number) => {
    // "#" with a space after it stays text; only "#" at a word start followed by letters or digits opens the list.
    const match = /(^|\s)([@#])([\p{L}\p{N}]*)$/u.exec(value.slice(0, caret))
    const marker = match?.[2] as '@' | '#' | undefined
    const term = match?.[3] ?? ''
    setQuery(
      marker && (marker === '#' ? topics.length > 0 : !/\p{N}/u.test(term))
        ? { start: caret - term.length - 1, term, marker }
        : null,
    )
    setActive(0)
  }

  // Set in the commit of the inserted text, before the next key can land at the old caret.
  const caretAfterInsert = useRef<number | null>(null)
  useLayoutEffect(() => {
    const at = caretAfterInsert.current
    const node = field.current
    if (at === null || !node) return
    caretAfterInsert.current = null
    node.focus()
    node.setSelectionRange(at, at)
  }, [text])

  const insert = (choice: CommentAuthor | (CommentTopic & { topic: true })) => {
    const node = field.current
    if (!node || !query) return
    const caret = node.selectionStart ?? text.length
    if ('topic' in choice) {
      const next = `${text.slice(0, query.start)}#${choice.name} ${text.slice(caret)}`
      caretAfterInsert.current = query.start + choice.name.length + 2
      setText(next)
      setQuery(null)
      return
    }
    const person = choice
    const before = text.slice(0, query.start)
    const ahead = matchMentions(before, picked).length
    const kept = matchedPicks(text, picked)
    setPicked([...kept.slice(0, ahead), person, ...kept.slice(ahead)])
    const next = `${before}@${person.name} ${text.slice(caret)}`
    caretAfterInsert.current = query.start + person.name.length + 2
    setText(next)
    setQuery(null)
  }

  const send = () => {
    const body = text.trim()
    if (!body) return
    onSubmit(body, matchedPicks(body, picked))
    setText('')
    setPicked([])
    setQuery(null)
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setActive(
          (index) =>
            (index + (event.key === 'ArrowDown' ? 1 : -1) + suggestions.length) %
            suggestions.length,
        )
        return
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        insert(suggestions[active]!)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setQuery(null)
        return
      }
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      send()
      return
    }
    if (event.key === 'Escape' && onCancel) {
      event.preventDefault()
      event.stopPropagation()
      onCancel()
    }
  }

  return (
    <div
      className={styles.composer}
      data-compact={compact || undefined}
      data-inline={inline || undefined}
    >
      {leading}
      <div className={styles.fieldWrap}>
        <div className={styles.fieldBox}>
          <textarea
            ref={field}
            className={styles.field}
            style={inline && clear ? { paddingInlineEnd: clear + 8 } : undefined}
            value={text}
            placeholder={placeholder}
            rows={1}
            aria-label={placeholder}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={`${uid}-people`}
            aria-haspopup="listbox"
            data-own-escape={open || onCancel ? '' : undefined}
            aria-activedescendant={open ? `${uid}-person-${active}` : undefined}
            onChange={(event) => {
              setText(event.target.value)
              readQuery(event.target.value, event.target.selectionStart)
            }}
            onSelect={(event) =>
              readQuery(event.currentTarget.value, event.currentTarget.selectionStart)
            }
            onBlur={() => setQuery(null)}
            onKeyDown={onKeyDown}
          />
          {inline && (
            <div ref={floating} className={styles.inlineActions}>
              {trailing}
              <button
                type="button"
                className={styles.sendIcon}
                aria-label={submitLabel}
                disabled={!text.trim()}
                onClick={send}
              >
                <Send size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        <AnimatePresence>
          {open && (
            <motion.ul
              key="people"
              id={`${uid}-people`}
              role="listbox"
              aria-label={query?.marker === '#' ? topicsLabel : mentionsLabel}
              className={styles.suggestions}
              initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={
                reduced
                  ? { opacity: 0, transition: { duration: 0 } }
                  : {
                      opacity: 0,
                      height: 0,
                      transition: { duration: motionTokens.duration.instant, ease: standard },
                    }
              }
              transition={
                reduced
                  ? { duration: 0 }
                  : {
                      height: HEIGHT,
                      opacity: { duration: motionTokens.duration.fast, ease: enter },
                    }
              }
            >
              {suggestions.map((item, index) => (
                <li
                  key={'topic' in item ? `t${item.id}` : item.id}
                  id={`${uid}-person-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className={styles.suggestion}
                  onPointerDown={(event) => event.preventDefault()}
                  onPointerMove={() => setActive(index)}
                  onClick={() => insert(item)}
                >
                  {'topic' in item ? (
                    <span className={styles.topic}>
                      <span className={styles.topicName} dir="auto" title={`#${item.name}`}>
                        #{item.name}
                      </span>
                      {item.hint && <span className={styles.topicHint}>{item.hint}</span>}
                    </span>
                  ) : (
                    <>
                      <Avatar author={item} size={20} />
                      {item.name}
                    </>
                  )}
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
      {!inline && (
        <div className={styles.composerActions}>
          {trailing}
          {onCancel && (
            <button type="button" className={styles.ghost} onClick={onCancel}>
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            className={styles.send}
            disabled={!text.trim() || text.trim() === initial.trim()}
            onClick={send}
          >
            {submitLabel}
          </button>
        </div>
      )}
      {below ? <div className={styles.composerBelow}>{below}</div> : null}
    </div>
  )
}

type Ui = {
  editing: string | null
  confirming: string | null
  picker: string | null
  collapsed: Record<string, boolean>
}

export const CommentThread = forwardRef<HTMLElement, CommentThreadProps>(function CommentThread(
  {
    comments,
    defaultComments = [],
    onCommentsChange,
    currentUser,
    people,
    resolved,
    defaultResolved = false,
    onResolvedChange,
    title,
    reactions = DEFAULT_REACTIONS,
    renderReaction,
    placeholder = 'Reply, or @mention someone',
    maxDepth = 2,
    nowLabel = 'Just now',
    labels,
    resolvable = true,
    showHeader = true,
    listHeader,
    canReply = true,
    canReplyTo,
    canReactTo,
    canEdit,
    canDelete,
    renderName,
    renderMention,
    renderText,
    topics,
    renderTopic,
    renderExtra,
    composerExtra,
    composerAttachments,
    composerFocusKey,
    unsent = null,
    inlineActions,
    flush,
    className,
  },
  forwardedRef,
) {
  const t = withDefaults(DEFAULT_LABELS, labels)
  const reduced = useReducedFlag()
  const rootRef = useRef<HTMLElement>(null)
  useImperativeHandle(forwardedRef, () => rootRef.current as HTMLElement)
  const [internal, setInternal] = useState(defaultComments)
  const list = comments ?? internal
  const [internalResolved, setInternalResolved] = useState(defaultResolved)
  const isResolved = resolved ?? internalResolved
  const [ui, setUi] = useState<Ui>({ editing: null, confirming: null, picker: null, collapsed: {} })
  const [replyTo, setReplyTo] = useState<{
    id: string
    name: string
    mention?: CommentAuthor
  } | null>(null)
  const [focusKey, setFocusKey] = useState(0)
  // The picker and the delete prompt take the place of the button that opened them, so when one
  // closes, that button mounts again and takes the focus back.
  const refocus = useRef<string | null>(null)
  const closeInline = (id: string, row: 'picker' | 'confirming') => {
    refocus.current = `${id}:${row}`
    setUi((current) => ({ ...current, [row]: null }))
  }
  const opener = (id: string, row: 'picker' | 'confirming') => (node: HTMLButtonElement | null) => {
    if (node && refocus.current === `${id}:${row}`) {
      refocus.current = null
      node.focus()
    }
  }
  const [returned, setReturned] = useState<UnsentComment | null>(null)
  // Each edit that did not save, by comment, until the reader saves or cancels it.
  const [unsentEdits, setUnsentEdits] = useState<Record<string, UnsentEdit>>({})
  const closeEditor = (id: string) => {
    const { [id]: _closed, ...waiting } = unsentEdits
    setUnsentEdits(waiting)
    // An edit whose comment was deleted meanwhile has no editor to open: it is skipped.
    const next = Object.keys(waiting).find((waitingId) => shown(list, waitingId)) ?? null
    setUi((current) => openEditor(current, list, next))
  }
  // A refresh can take away the comment being edited. Its editor closes as on Cancel, so a
  // waiting edit opens. This runs before a returned edit is queued below, which builds on it.
  if (ui.editing && !shown(list, ui.editing)) closeEditor(ui.editing)
  if (unsent !== returned) {
    setReturned(unsent)
    if (unsent && 'editId' in unsent) {
      // The edit opens again on its comment, with the text that did not save. While the reader
      // edits another comment, it waits for that editor to close, so no text is lost.
      setUnsentEdits((waiting) => ({ ...waiting, [unsent.editId]: unsent }))
      setUi((current) =>
        current.editing && current.editing !== unsent.editId
          ? current
          : openEditor(current, list, shown(list, unsent.editId) ? unsent.editId : null),
      )
    } else {
      // The reply goes back under its comment, unless that comment is gone.
      const parent = unsent?.parentId ? find(list, unsent.parentId) : null
      if (parent && !parent.deleted && !replyTo)
        setReplyTo({ id: parent.id, name: parent.author.name })
    }
  }
  const unsentReply = unsent && 'parentId' in unsent ? unsent : null
  // By text, not id: a refresh gives the new comment its saved id while it is still marked.
  const [fresh, setFresh] = useState<string | null>(null)
  const freshTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const mentionable = useMemo(
    () => people ?? [...authorsOf(list, new Map([[currentUser.id, currentUser]])).values()],
    [currentUser, list, people],
  )
  const total = countTree(list)
  const topicsValue = useMemo(
    () => ({ topics: topics ?? [], label: t.topics, render: renderTopic }),
    [renderTopic, t.topics, topics],
  )
  const participants = useMemo(() => [...authorsOf(list).values()], [list])

  const commit = useCallback(
    (next: ThreadComment[], event: CommentThreadEvent) => {
      if (comments === undefined) setInternal(next)
      onCommentsChange?.(next, event)
    },
    [comments, onCommentsChange],
  )

  const setResolved = (next: boolean) => {
    if (resolved === undefined) setInternalResolved(next)
    onResolvedChange?.(next)
    setUi((current) => ({ ...current, editing: null, confirming: null, picker: null }))
    setReplyTo(null)
    requestAnimationFrame(() =>
      rootRef.current
        ?.querySelector<HTMLElement>(next ? '[data-reopen]' : '[data-resolve]')
        ?.focus({ preventScroll: true }),
    )
  }

  /** A new comment can land far from the composer: show it, and mark it for a moment. */
  const revealNew = (id: string, body: string) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const node = rootRef.current?.querySelector(`[data-comment-id="${id}"]`)
        if (!node) return
        const covered = window.innerHeight - (window.visualViewport?.height ?? window.innerHeight)
        const observer = new IntersectionObserver(
          ([entry]) => {
            observer.disconnect()
            if (entry?.isIntersecting) return
            node.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
            setFresh(body)
            clearTimeout(freshTimer.current)
            freshTimer.current = setTimeout(() => setFresh(null), 1600)
          },
          { rootMargin: `-80px 0px -${Math.max(0, covered)}px 0px` },
        )
        observer.observe(node)
      }),
    )

  const addReply = (body: string, mentions: CommentAuthor[]) => {
    const comment: ThreadComment = {
      id: newId(),
      author: currentUser,
      body,
      mentions,
      createdAt: nowLabel,
      reactions: [],
    }
    let parentId: string | null = null
    if (replyTo) {
      const path = pathTo(list, replyTo.id) ?? []
      parentId = path[Math.min(path.length, maxDepth) - 1] ?? null
    }
    const next = parentId
      ? mapTree(list, parentId, (parent) => ({
          ...parent,
          replies: [...(parent.replies ?? []), comment],
        }))
      : [...list, comment]
    if (parentId)
      setUi((current) => ({ ...current, collapsed: { ...current.collapsed, [parentId!]: false } }))
    commit(next, { type: 'reply', comment, parentId })
    setReplyTo(null)
    revealNew(comment.id, body)
  }

  /** Closes the editor of one comment, and opens an edit that did not save on another. */

  const edit = (id: string, body: string, mentions: CommentAuthor[]) => {
    commit(
      mapTree(list, id, (comment) => ({ ...comment, body, mentions, edited: true })),
      { type: 'edit', id, body, mentions },
    )
    closeEditor(id)
  }

  const remove = (id: string) => {
    commit(
      mapTree(list, id, (comment) =>
        comment.replies?.length ? { ...comment, deleted: true, body: '', reactions: [] } : null,
      ),
      { type: 'delete', id },
    )
    setUi((current) => ({ ...current, confirming: null }))
    if (replyTo?.id === id) setReplyTo(null)
  }

  const react = (id: string, emoji: string) => {
    const target = find(list, id)
    if (!target) return
    const existing = target.reactions?.find((reaction) => reaction.emoji === emoji)
    const added = !existing?.users.includes(currentUser.id)
    if (added && canReactTo && !canReactTo(target)) return
    const nextReactions = existing
      ? (target.reactions ?? [])
          .map((reaction) =>
            reaction.emoji !== emoji
              ? reaction
              : {
                  ...reaction,
                  users: added
                    ? [...reaction.users, currentUser.id]
                    : reaction.users.filter((user) => user !== currentUser.id),
                },
          )
          .filter((reaction) => reaction.users.length)
      : [...(target.reactions ?? []), { emoji, users: [currentUser.id] }]
    commit(
      mapTree(list, id, (comment) => ({ ...comment, reactions: nextReactions })),
      { type: 'react', id, emoji, added },
    )
  }

  const grow = reduced
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: motionTokens.duration.instant },
      }
    : {
        initial: { height: 0, opacity: 0 },
        animate: { height: 'auto', opacity: 1 },
        exit: { height: 0, opacity: 0 },
        transition: {
          height: HEIGHT,
          opacity: { duration: motionTokens.duration.standard, ease: enter },
        },
      }

  const swap = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: {
      opacity: 0,
      transition: { duration: reduced ? 0 : motionTokens.duration.instant, ease: standard },
    },
    transition: { duration: reduced ? 0 : motionTokens.duration.fast, ease: enter },
  }

  const renderComment = (comment: ThreadComment, depth: number): ReactNode => {
    const mine = comment.author.id === currentUser.id
    const editable = canEdit ? canEdit(comment) : mine
    const deletable = canDelete ? canDelete(comment) : mine
    const replies = comment.replies ?? []
    const collapsed = !!ui.collapsed[comment.id]
    const editing = ui.editing === comment.id,
      confirming = ui.confirming === comment.id,
      picking = ui.picker === comment.id,
      returnedEdit = unsentEdits[comment.id] ?? null
    return (
      <motion.li key={comment.id} className={styles.item} {...grow}>
        <article
          className={styles.comment}
          data-comment-id={comment.id}
          data-fresh={(mine && comment.body === fresh) || undefined}
          aria-label={
            comment.deleted ? t.deletedComment : `${comment.author.name}, ${comment.createdAt}`
          }
        >
          {comment.deleted ? (
            <span className={styles.deletedDot} aria-hidden="true" />
          ) : (
            <Avatar author={comment.author} />
          )}
          <div className={styles.main}>
            {comment.deleted ? (
              <p className={styles.deleted}>{t.deletedText}</p>
            ) : (
              <>
                <header className={styles.meta}>
                  <span className={styles.name}>
                    {renderName ? renderName(comment.author) : comment.author.name}
                  </span>
                  <span className={styles.time}>
                    {comment.createdAt}
                    {comment.edited && ` · ${t.edited}`}
                  </span>
                </header>
                {/* Editing swaps the body for a composer in place: the two cross-fade while the comment's height springs between them.
                  The picker and delete prompt can wrap onto a new line on narrow screens, so they spring the height too. */}
                <AutoHeight
                  reduced={reduced}
                  morphKey={editing ? 'edit' : confirming ? 'confirm' : picking ? 'picker' : 'view'}
                >
                  <AnimatePresence mode="popLayout" initial={false}>
                    {editing ? (
                      <motion.div key="edit" {...swap}>
                        <Composer
                          people={mentionable}
                          initial={comment.body}
                          initialMentions={comment.mentions}
                          unsent={returnedEdit}
                          placeholder={t.editComment}
                          submitLabel={t.save}
                          cancelLabel={t.cancel}
                          mentionsLabel={t.mentions}
                          autoFocus
                          compact
                          onSubmit={(body, mentions) => edit(comment.id, body, mentions)}
                          onCancel={() => closeEditor(comment.id)}
                        />
                      </motion.div>
                    ) : (
                      <motion.div key="view" {...swap}>
                        <Body
                          text={comment.body}
                          mentions={comment.mentions}
                          people={mentionable}
                          renderMention={renderMention}
                          renderText={renderText}
                        />
                        {renderExtra?.(comment)}

                        <div className={styles.footer}>
                          {(comment.reactions ?? []).length > 0 && (
                            <div className={styles.reactions}>
                              <AnimatePresence initial={false} mode="popLayout">
                                {(comment.reactions ?? []).map((reaction) => {
                                  const pressed = reaction.users.includes(currentUser.id)
                                  return (
                                    <motion.button
                                      key={reaction.emoji}
                                      type="button"
                                      layout={!reduced}
                                      className={styles.reaction}
                                      aria-pressed={pressed}
                                      aria-label={t.reactionCount(
                                        reaction.emoji,
                                        reaction.users.length,
                                        pressed,
                                      )}
                                      onClick={() => react(comment.id, reaction.emoji)}
                                      initial={
                                        reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7 }
                                      }
                                      animate={{ opacity: 1, scale: 1 }}
                                      exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                                      transition={
                                        reduced ? { duration: 0 } : motionTokens.spring.snappy
                                      }
                                    >
                                      <span className={styles.reactionGlyph} aria-hidden="true">
                                        {renderReaction
                                          ? renderReaction(reaction.emoji)
                                          : reaction.emoji}
                                      </span>
                                      <Count value={reaction.users.length} reduced={reduced} />
                                    </motion.button>
                                  )
                                })}
                              </AnimatePresence>
                            </div>
                          )}

                          <AnimatePresence mode="wait" initial={false}>
                            {confirming ? (
                              <motion.div
                                key="confirm"
                                className={styles.actions}
                                data-open=""
                                initial={reduced ? { opacity: 0 } : { opacity: 0, x: 6 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{
                                  opacity: 0,
                                  transition: {
                                    duration: reduced ? 0 : motionTokens.duration.instant,
                                    ease: standard,
                                  },
                                }}
                                transition={{
                                  duration: reduced ? 0 : motionTokens.duration.fast,
                                  ease: enter,
                                }}
                                data-own-escape=""
                                onKeyDown={(event) => {
                                  if (event.key === 'Escape') {
                                    event.stopPropagation()
                                    closeInline(comment.id, 'confirming')
                                  }
                                }}
                              >
                                <span className={styles.prompt}>{t.deleteConfirm}</span>
                                <button
                                  type="button"
                                  className={styles.action}
                                  onClick={() => closeInline(comment.id, 'confirming')}
                                >
                                  {t.cancel}
                                </button>
                                <button
                                  type="button"
                                  className={styles.action}
                                  data-tone="danger"
                                  autoFocus
                                  onClick={() => remove(comment.id)}
                                >
                                  {t.delete}
                                </button>
                              </motion.div>
                            ) : picking ? (
                              <motion.div
                                key="picker"
                                role="group"
                                aria-label={t.reactions}
                                className={styles.actions}
                                data-open=""
                                data-own-escape=""
                                onKeyDown={(event) => {
                                  if (event.key === 'Escape') {
                                    event.stopPropagation()
                                    closeInline(comment.id, 'picker')
                                  }
                                }}
                                initial={reduced ? { opacity: 0 } : { opacity: 0, x: -6 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{
                                  opacity: 0,
                                  transition: {
                                    duration: reduced ? 0 : motionTokens.duration.instant,
                                    ease: standard,
                                  },
                                }}
                                transition={{
                                  duration: reduced ? 0 : motionTokens.duration.fast,
                                  ease: enter,
                                }}
                              >
                                {reactions.map((emoji, index) => (
                                  <motion.button
                                    key={emoji}
                                    type="button"
                                    className={styles.emoji}
                                    autoFocus={index === 0}
                                    aria-label={t.reactWith(emoji)}
                                    title={renderReaction ? t.reactWith(emoji) : undefined}
                                    aria-pressed={
                                      !!comment.reactions
                                        ?.find((reaction) => reaction.emoji === emoji)
                                        ?.users.includes(currentUser.id)
                                    }
                                    onClick={() => {
                                      react(comment.id, emoji)
                                      closeInline(comment.id, 'picker')
                                    }}
                                    initial={reduced ? false : { opacity: 0, scale: 0.6 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    transition={
                                      reduced
                                        ? { duration: 0 }
                                        : {
                                            ...motionTokens.spring.snappy,
                                            delay: index * motionTokens.stagger.item,
                                          }
                                    }
                                  >
                                    <span className={styles.reactionGlyph} aria-hidden="true">
                                      {renderReaction ? renderReaction(emoji) : emoji}
                                    </span>
                                  </motion.button>
                                ))}
                                <button
                                  type="button"
                                  className={styles.iconAction}
                                  aria-label={t.closeReactions}
                                  onClick={() => closeInline(comment.id, 'picker')}
                                >
                                  <X size={14} strokeWidth={1.75} aria-hidden="true" />
                                </button>
                              </motion.div>
                            ) : (
                              <motion.div
                                key="actions"
                                className={styles.actions}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{
                                  duration: reduced ? 0 : motionTokens.duration.instant,
                                  ease: standard,
                                }}
                              >
                                {/* A thread with no reactions offers none. */}
                                {reactions.length > 0 && (canReactTo?.(comment) ?? true) && (
                                  <button
                                    type="button"
                                    ref={opener(comment.id, 'picker')}
                                    className={styles.iconAction}
                                    aria-label={t.addReaction}
                                    onClick={() =>
                                      setUi((current) => ({
                                        ...current,
                                        picker: comment.id,
                                        confirming: null,
                                      }))
                                    }
                                  >
                                    <SmilePlus size={15} strokeWidth={1.75} aria-hidden="true" />
                                  </button>
                                )}
                                {canReply && (canReplyTo?.(comment) ?? true) && (
                                  <button
                                    type="button"
                                    className={styles.action}
                                    onClick={() => {
                                      setReplyTo({
                                        id: comment.id,
                                        name: comment.author.name,
                                        // This reply will sit under the parent, so the name keeps who it answers.
                                        mention:
                                          depth >= maxDepth && comment.author.id !== currentUser.id
                                            ? mentionable.find((p) => p.id === comment.author.id)
                                            : undefined,
                                      })
                                      setFocusKey((key) => key + 1)
                                    }}
                                  >
                                    {t.reply}
                                  </button>
                                )}
                                {editable && (
                                  <button
                                    type="button"
                                    className={styles.action}
                                    onClick={() =>
                                      setUi((current) => ({
                                        ...current,
                                        editing: comment.id,
                                        confirming: null,
                                        picker: null,
                                      }))
                                    }
                                  >
                                    {t.edit}
                                  </button>
                                )}
                                {deletable && (
                                  <button
                                    type="button"
                                    className={styles.action}
                                    ref={opener(comment.id, 'confirming')}
                                    onClick={() =>
                                      setUi((current) => ({
                                        ...current,
                                        confirming: comment.id,
                                        editing: null,
                                        picker: null,
                                      }))
                                    }
                                  >
                                    {t.delete}
                                  </button>
                                )}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </AutoHeight>
              </>
            )}

            {replies.length > 0 && (
              <button
                type="button"
                className={styles.toggle}
                aria-expanded={!collapsed}
                onClick={() =>
                  setUi((current) => ({
                    ...current,
                    collapsed: { ...current.collapsed, [comment.id]: !collapsed },
                  }))
                }
              >
                <motion.span
                  className={styles.toggleIcon}
                  initial={false}
                  animate={{ rotate: collapsed ? 0 : 90 }}
                  transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
                  aria-hidden="true"
                >
                  <ChevronRight size={13} strokeWidth={1.75} />
                </motion.span>
                {collapsed ? t.showReplies(countTree(replies)) : t.hideReplies}
                {collapsed && (
                  <span className={styles.stack} aria-hidden="true">
                    {[...authorsOf(replies).values()].slice(0, 3).map((author) => (
                      <Avatar key={author.id} author={author} size={18} />
                    ))}
                  </span>
                )}
              </button>
            )}
          </div>
        </article>

        <AnimatePresence initial={false}>
          {replies.length > 0 && !collapsed && (
            <motion.div key="replies" className={styles.repliesWrap} {...grow}>
              <ul className={styles.replies} data-depth={depth + 1}>
                <AnimatePresence initial={false}>
                  {replies.map((reply) => renderComment(reply, depth + 1))}
                </AnimatePresence>
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.li>
    )
  }

  const face = {
    initial: reduced
      ? { opacity: 0 }
      : { opacity: 0, filter: `blur(${motionTokens.blur.subtle}px)` },
    animate: { opacity: 1, filter: 'blur(0px)' },
    exit: { opacity: 0, filter: reduced ? 'blur(0px)' : `blur(${motionTokens.blur.subtle}px)` },
    transition: { duration: reduced ? 0 : motionTokens.duration.standard, ease: enter },
  }

  return (
    <TopicsContext.Provider value={topicsValue}>
      <section
        ref={rootRef}
        className={[styles.root, className].filter(Boolean).join(' ')}
        data-resolved={isResolved || undefined}
        data-flush={flush || undefined}
        aria-label={t.thread}
      >
        <AutoHeight reduced={reduced} morphKey={isResolved ? 'resolved' : 'thread'}>
          <AnimatePresence mode="popLayout" initial={false}>
            {isResolved ? (
              <motion.div key="resolved" className={styles.resolved} {...face}>
                <span className={styles.resolvedIcon} aria-hidden="true">
                  <Check size={14} strokeWidth={2} />
                </span>
                <span className={styles.resolvedText}>
                  <span className={styles.resolvedTitle}>
                    {t.resolved}
                    {title ? (
                      <>
                        {' '}
                        · <span className={styles.resolvedSubject}>{title}</span>
                      </>
                    ) : null}
                  </span>
                  <span className={styles.resolvedMeta}>
                    {t.commentCount(total)} · {t.peopleCount(participants.length)}
                  </span>
                </span>
                <span className={styles.stack} aria-hidden="true">
                  {participants.slice(0, 3).map((author) => (
                    <Avatar key={author.id} author={author} size={22} />
                  ))}
                </span>
                <button
                  type="button"
                  className={styles.reopen}
                  data-reopen
                  onClick={() => setResolved(false)}
                >
                  <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
                  {t.reopen}
                </button>
              </motion.div>
            ) : (
              <motion.div key="thread" className={styles.thread} {...face}>
                {showHeader && (
                  <header className={styles.header}>
                    <div className={styles.heading}>
                      {title && <h3 className={styles.title}>{title}</h3>}
                      <span className={styles.subtitle}>{t.commentCount(total)}</span>
                    </div>
                    {resolvable && (
                      <button
                        type="button"
                        className={styles.resolve}
                        data-resolve
                        disabled={!total}
                        onClick={() => setResolved(true)}
                      >
                        <Check size={15} strokeWidth={1.75} aria-hidden="true" />
                        {t.resolve}
                      </button>
                    )}
                  </header>
                )}
                {listHeader}

                {list.length > 0 ? (
                  <ul className={styles.list}>
                    <AnimatePresence initial={false}>
                      {list.map((comment) => renderComment(comment, 0))}
                    </AnimatePresence>
                  </ul>
                ) : (
                  <p className={styles.empty}>{t.empty}</p>
                )}

                {canReply && (
                  <div className={styles.composerArea}>
                    <AnimatePresence initial={false}>
                      {replyTo && (
                        <motion.div key="replying" className={styles.replying} {...grow}>
                          <span className={styles.replyingInner}>
                            <CornerDownRight size={13} strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              {highlight(
                                t.replyingTo(replyTo.name),
                                replyTo.name,
                                styles.replyingName,
                              )}
                            </span>
                            <button
                              type="button"
                              className={styles.iconAction}
                              aria-label={t.cancelReply}
                              onClick={() => setReplyTo(null)}
                            >
                              <X size={14} strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <Composer
                      people={mentionable}
                      placeholder={placeholder}
                      submitLabel={t.send}
                      cancelLabel={t.cancel}
                      mentionsLabel={t.mentions}
                      focusKey={focusKey + (composerFocusKey ?? 0)}
                      onSubmit={addReply}
                      prefill={replyTo?.mention ?? null}
                      unsent={unsentReply}
                      onCancel={replyTo ? () => setReplyTo(null) : undefined}
                      leading={<Avatar author={currentUser} />}
                      trailing={composerExtra}
                      below={composerAttachments}
                      inline={inlineActions}
                    />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </AutoHeight>
      </section>
    </TopicsContext.Provider>
  )
})

export default CommentThread
