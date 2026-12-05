import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/arc/button/button'
import {
  matchMentions,
  type CommentAuthor,
  type CommentThreadEvent,
  type ThreadComment,
  type UnsentComment,
} from '@/components/arc/comment-thread/comment-thread'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import {
  PeopleThread,
  arcReactions,
  isSaved,
  reactionKindOf,
} from '@/components/comments/people-thread'
import type { PersonCard } from '@/lib/space-members'

import type { Discussion } from './discussion'
import styles from './applicant-discussion.module.css'

const API = '/api/applicant-comments'
const REACTIONS = '/api/applicant-comment-reactions'

const send = async (url: string, method: string, body?: unknown) => {
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null)
  return res?.ok ? res : null
}

type Loaded = Discussion & { at: Date }

const findComment = (list: ThreadComment[], id: string): ThreadComment | undefined => {
  for (const comment of list) {
    const found = comment.id === id ? comment : findComment(comment.replies ?? [], id)
    if (found) return found
  }
}

/** `before`'s text back on its comment, unless a later edit has replaced the `failed` one. */
const withTextOf = (
  list: ThreadComment[],
  before: ThreadComment,
  failed: string,
): ThreadComment[] =>
  list.map((comment) => ({
    ...comment,
    ...(comment.id === before.id && comment.body === failed
      ? { body: before.body, mentions: before.mentions, edited: before.edited }
      : {}),
    replies: withTextOf(comment.replies ?? [], before, failed),
  }))

/**
 * What admins and the Fellows of one chosen course say about the applicant, with @mentions.
 * Mount it with the application and the choice as its key: it holds one thread.
 */
export function ApplicantDiscussion({
  application,
  choice,
}: {
  application: number
  /** The `Subject.key` of the card the panel shows: its thread. */
  choice: string
}): React.JSX.Element {
  const t = useTranslations('Portal.applicants.comments')
  const roles = useTranslations('Spaces')
  const locale = useLocale()
  const format = useFormatter()
  const [data, setData] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState<'load' | 'save' | null>(null)
  const [draft, setDraft] = useState<ThreadComment[] | null>(null)
  // The thread takes one returned text per render, so two that fail together wait in turn here.
  const [returned, setReturned] = useState<UnsentComment[]>([])
  useEffect(() => {
    if (returned.length > 1) setReturned((queue) => queue.slice(1))
  }, [returned])
  const giveBack = (text: UnsentComment) => setReturned((queue) => [...queue, text])
  // Only the newest read may land: an older one would drop what was just written.
  const latest = useRef(0)
  // While a write is on its way, a read does not have it yet: the draft stays.
  const writing = useRef(0)

  const load = useCallback(async () => {
    const read = ++latest.current
    const query = new URLSearchParams({ application: String(application), choice, locale })
    const res = await send(`${API}/thread?${query}`, 'GET')
    const found = res ? ((await res.json()) as Discussion) : null
    if (read !== latest.current) return
    if (found) {
      setData({ ...found, at: new Date() })
      if (writing.current === 0) setDraft(null)
      setFailed((was) => (was === 'load' ? null : was))
    } else setFailed('load')
  }, [application, choice, locale])

  useEffect(() => {
    void load()
  }, [load])

  const retry = (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => {
        setFailed(null)
        void load()
      }}
    >
      {t('retry')}
    </Button>
  )

  if (!data)
    return (
      <section className={styles.discussion} aria-label={t('title')}>
        {failed ? (
          <div className={styles.failed}>
            <p role="alert">{t('loadFailed')}</p>
            {retry}
          </div>
        ) : (
          <Skeleton loading label={t('loading')} lines={3} />
        )}
      </section>
    )

  const authorOf = (id: number | null): CommentAuthor => {
    const person = data.people.find((one) => one.id === id)
    return {
      id: String(id ?? 'gone'),
      name: person?.profile?.name ?? t('unnamed'),
      avatar: person?.profile?.photo ?? undefined,
      fallbackSeed: person?.fallbackSeed ?? 'former-account',
    }
  }
  const cards = new Map<string, PersonCard>(
    data.people.flatMap(({ id, profile, role }) =>
      profile ? [[String(id), { ...profile, role: role ? roles(role) : '' }]] : [],
    ),
  )
  const me = authorOf(data.me)
  const mentionable = data.people
    .filter((person) => person.mentionable && person.profile && person.id !== data.me)
    .map((person) => authorOf(person.id))

  const threadOf = (parent: number | null): ThreadComment[] =>
    data.comments
      .filter((comment) => comment.parent === parent)
      .map((comment) => ({
        id: String(comment.id),
        author: authorOf(comment.author),
        body: comment.body,
        mentions: comment.mentions.map(authorOf),
        createdAt: format.relativeTime(new Date(comment.createdAt), data.at),
        edited: comment.edited,
        deleted: comment.deleted,
        reactions: arcReactions(comment.reactions, me.id),
        replies: threadOf(comment.id),
      }))

  /** The ids of the people the text names. A typed name counts when one person has it. */
  const mentionsIn = (body: string, picked: CommentAuthor[]) => {
    const named = matchMentions(body, picked, mentionable)
      .map(({ person }) => person)
      .filter(
        (person) =>
          picked.some(({ id }) => id === person.id) ||
          mentionable.filter(({ name }) => name === person.name).length === 1,
      )
    return [...new Set(named.map((person) => Number(person.id)))]
  }

  const write = (event: CommentThreadEvent) => {
    switch (event.type) {
      case 'reply':
        return send(`${API}?depth=0`, 'POST', {
          application,
          choice,
          parent: event.parentId ? Number(event.parentId) : null,
          body: event.comment.body,
          mentions: mentionsIn(event.comment.body, event.comment.mentions ?? []),
        })
      case 'edit':
        return send(`${API}/${event.id}?depth=0`, 'PATCH', {
          body: event.body,
          mentions: mentionsIn(event.body, event.mentions),
        })
      case 'delete':
        return send(`${API}/${event.id}/remove`, 'POST')
      case 'react':
        return send(`${REACTIONS}/toggle`, 'POST', {
          comment: Number(event.id),
          reaction: reactionKindOf(event.emoji),
          on: event.added,
        })
    }
  }

  const mine = (comment: ThreadComment) => isSaved(comment) && comment.author.id === me.id
  // The thread is one level deep, so a reply to a reply answers its parent: none under a deleted one.
  const answerable = (comment: ThreadComment) => {
    if (!isSaved(comment)) return false
    const parent = data.comments.find((one) => String(one.id) === comment.id)?.parent
    return !data.comments.some((one) => one.id === parent && one.deleted)
  }

  return (
    <section className={styles.discussion} aria-label={t('title')}>
      <header>
        <h4>{t('title')}</h4>
        <p>{t('note', { kind: choice.split(':')[0]! })}</p>
      </header>
      <PeopleThread
        cards={cards}
        showHeader={false}
        comments={draft ?? threadOf(null)}
        currentUser={me}
        people={mentionable}
        canReplyTo={answerable}
        canEdit={mine}
        canDelete={mine}
        unsent={returned[0] ?? null}
        onCommentsChange={(next, event) => {
          const before =
            event.type === 'edit' ? findComment(draft ?? threadOf(null), event.id) : undefined
          setFailed(null)
          setDraft(next)
          const sending = write(event)
          writing.current += 1
          void sending.then(async (res) => {
            writing.current -= 1
            if (!res) setFailed('save')
            // The draft must not keep a text that did not save: its editor would call it unchanged.
            if (!res && event.type === 'edit' && before)
              setDraft((was) => was && withTextOf(was, before, event.body))
            // The read comes first, so the composer sees whether the comment replied to is still there.
            await load()
            if (!res && event.type === 'reply')
              giveBack({
                body: event.comment.body,
                mentions: event.comment.mentions ?? [],
                parentId: event.parentId,
              })
            if (!res && event.type === 'edit')
              giveBack({ body: event.body, mentions: event.mentions, editId: event.id })
          })
        }}
        labels={{
          thread: t('thread'),
          commentCount: (count) => t('count', { count }),
          empty: t('empty'),
          deletedText: t('deletedText'),
          deletedComment: t('deletedComment'),
          showReplies: (count) => t('showReplies', { count }),
          mentions: t('mentions'),
        }}
      />
      {failed === 'save' ? (
        <p className={styles.error} role="alert">
          {t('saveFailed')}
        </p>
      ) : failed === 'load' ? (
        <div className={styles.failed}>
          <p role="alert">{t('loadFailed')}</p>
          {retry}
        </div>
      ) : null}
    </section>
  )
}
