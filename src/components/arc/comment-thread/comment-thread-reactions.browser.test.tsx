import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import '@/components/arc/foundation.css'

import { CommentThread, type CommentThreadEvent } from './comment-thread'

afterEach(cleanup)

const me = { id: '1', name: 'Mona Member' }
const other = { id: '2', name: 'Omar Other' }

const thread = (events: CommentThreadEvent[], users: string[]) =>
  render(
    <CommentThread
      currentUser={me}
      people={[me, other]}
      canReactTo={() => false}
      onCommentsChange={(_next, event) => events.push(event)}
      defaultComments={[
        {
          id: '9',
          author: other,
          body: 'Waiting',
          createdAt: '1h',
          reactions: [{ emoji: '👍', users }],
        },
      ]}
    />,
  )

describe('a comment that offers no new reaction', () => {
  it('does not let a reaction another person made be added to', async () => {
    const events: CommentThreadEvent[] = []
    thread(events, ['2'])
    await userEvent.click(await screen.findByRole('button', { pressed: false, name: /👍/ }))
    expect(events).toEqual([])
  })

  it('still lets a person take back their own reaction', async () => {
    const events: CommentThreadEvent[] = []
    thread(events, ['1', '2'])
    await userEvent.click(await screen.findByRole('button', { pressed: true, name: /👍/ }))
    expect(events).toEqual([{ type: 'react', id: '9', emoji: '👍', added: false }])
  })
})
