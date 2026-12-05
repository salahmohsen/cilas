'use client'

import { useTranslations } from 'next-intl'

import {
  CommentThread,
  type CommentThreadLabels,
  type CommentThreadProps,
} from '@/components/arc/comment-thread/comment-thread'
import { PersonHover } from '@/components/space/person-hover'
import { REACTION_ICON } from '@/components/space/reaction-icons'
import type { PersonCard } from '@/lib/space-members'
import { REACTION_KINDS, type ReactionCounts, type ReactionKind } from '@/lib/space-reactions'

import styles from './people-thread.module.css'

/** Arc's thread keys a reaction by an emoji; each kind has one, drawn as its icon. */
const EMOJI: Record<ReactionKind, string> = {
  agree: '👍',
  thank_you: '❤️',
  celebrate: '🎉',
  insightful: '💡',
  same_question: '❓',
  rocket: '🚀',
}
const KIND_OF = new Map(REACTION_KINDS.map((kind) => [EMOJI[kind], kind]))

/** The reaction kind of an Arc reaction event. */
export const reactionKindOf = (emoji: string): ReactionKind | undefined => KIND_OF.get(emoji)

/** A comment the server has: one still on its way has a temporary id, so nothing can act on it. */
export const isSaved = (comment: { id: string }) => /^\d+$/.test(comment.id)

export type ReactionState = { counts: ReactionCounts; mine: ReactionKind[] }

/**
 * A comment's reactions as Arc counts them. Arc counts people; names stay private,
 * so everyone but the reader is a placeholder.
 */
export const arcReactions = ({ counts, mine }: ReactionState, me: string) =>
  REACTION_KINDS.filter((kind) => (counts[kind] ?? 0) > 0).map((kind) => {
    const own = mine.includes(kind)
    const others = Array.from(
      { length: (counts[kind] ?? 0) - (own ? 1 : 0) },
      (_, i) => `${kind}-${i}`,
    )
    return { emoji: EMOJI[kind], users: own ? [me, ...others] : others }
  })

/** A name that opens the person's card, or the plain name when there is no card. */
export function PersonName({
  person,
  name,
  id,
}: {
  person: PersonCard | undefined
  name: string
  id?: string
}) {
  if (!person)
    return (
      <span id={id} className={styles.name}>
        <bdi>{name}</bdi>
      </span>
    )
  return (
    <PersonHover person={person}>
      <button type="button" id={id} className={styles.name}>
        <bdi>{name}</bdi>
      </button>
    </PersonHover>
  )
}

/** An "@Name" in a text: the person's page or card. */
export function PersonMention({ person, text }: { person: PersonCard | undefined; text: string }) {
  if (!person)
    return (
      <span className={styles.mention} data-mention="">
        <bdi>{text}</bdi>
      </span>
    )
  return (
    <PersonHover person={person}>
      {person.href ? (
        <a href={person.href} className={styles.mention} data-mention="">
          <bdi>{text}</bdi>
        </a>
      ) : (
        <button type="button" className={styles.mention} data-mention="">
          <bdi>{text}</bdi>
        </button>
      )}
    </PersonHover>
  )
}

export type PeopleThreadProps = Omit<
  CommentThreadProps,
  | 'flush'
  | 'inlineActions'
  | 'maxDepth'
  | 'resolvable'
  | 'reactions'
  | 'renderReaction'
  | 'renderName'
  | 'renderMention'
  | 'canReactTo'
> & {
  /** The card of each author and mentioned person, by `CommentAuthor.id`. */
  cards: ReadonlyMap<string, PersonCard>
  /** The words that differ from one thread to another; the shared ones come from here. */
  labels: Pick<
    Required<CommentThreadLabels>,
    'thread' | 'commentCount' | 'empty' | 'deletedText' | 'deletedComment' | 'showReplies'
  > &
    CommentThreadLabels
}

/**
 * The site's comment thread, in a space and on the applicants board: Arc's thread one
 * level deep, with the composer's buttons inside the field, the six reactions, and names
 * and mentions that open the person's card.
 */
export function PeopleThread({ cards, labels, ...props }: PeopleThreadProps) {
  const t = useTranslations('CommentThread')
  const tr = useTranslations('SpaceReactions')
  const kindName = (emoji: string) => tr(KIND_OF.get(emoji) ?? 'agree')
  return (
    <CommentThread
      flush
      inlineActions
      maxDepth={1}
      resolvable={false}
      placeholder={t('placeholder')}
      nowLabel={t('now')}
      reactions={REACTION_KINDS.map((kind) => EMOJI[kind])}
      canReactTo={isSaved}
      renderReaction={(emoji) => {
        const Icon = REACTION_ICON[KIND_OF.get(emoji) ?? 'agree']
        return <Icon aria-hidden="true" />
      }}
      renderName={(author) => <PersonName person={cards.get(author.id)} name={author.name} />}
      renderMention={(person, text) => <PersonMention person={cards.get(person.id)} text={text} />}
      {...props}
      labels={{
        reply: t('reply'),
        edit: t('edit'),
        delete: t('delete'),
        cancel: t('cancel'),
        send: t('send'),
        save: t('save'),
        editComment: t('editComment'),
        edited: t('edited'),
        deleteConfirm: t('deleteConfirm'),
        replyingTo: (name) => t('replyingTo', { name }),
        cancelReply: t('cancelReply'),
        hideReplies: t('hideReplies'),
        addReaction: t('addReaction'),
        closeReactions: t('closeReactions'),
        reactions: t('reactions'),
        reactWith: kindName,
        reactionCount: (emoji, count, you) =>
          t('reactionCount', { reaction: kindName(emoji), count, you: String(you) }),
        ...labels,
      }}
    />
  )
}
