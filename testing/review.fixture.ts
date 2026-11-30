import type { Payload } from 'payload'

import { latestVersionOf } from '../src/lib/latest-version'
import type { ReviewedCollection } from '../src/lib/reviewed-fields'
import { createTracker, uniq } from './payload.fixture'
import { trustedWrites, writePublishedArticle } from './portal-lists.fixture'
import { account, type PortalAccount } from './portal.fixture'

type Doc = { id: number; updatedAt: string }

let worlds = 0

/**
 * Documents at each state the review pages show, with the accounts that own
 * them and each document's latest version `updatedAt` (what a decision names
 * as the copy it saw). Everything is tracked: `cleanup()` deletes it.
 */
export const reviewWorld = async (payload: Payload) => {
  const tracker = createTracker()
  try {
    return await buildWorld(payload, tracker)
  } catch (error) {
    await tracker.cleanup(payload).catch(() => undefined)
    throw error
  }
}

const buildWorld = async (payload: Payload, tracker: ReturnType<typeof createTracker>) => {
  const world = `w${(worlds += 1)}`
  const own = (base: string) => uniq(`${base}-${world}`)
  const slugOf = (label: string) => own(`review-${label}`)
  const { track, cleanup } = tracker
  const { create, edit, submit } = trustedWrites(payload, track)

  const admin = await account(payload, track, 'admin', `review-admin-${world}`)
  const fellow = await account(payload, track, 'fellow', `review-fellow-${world}`)
  const coFellow = await account(payload, track, 'fellow', `review-co-fellow-${world}`)
  const student = await account(payload, track, 'student', `review-student-${world}`)
  const stranger = await account(payload, track, 'student', `review-stranger-${world}`)
  const person = (owner: PortalAccount) => Number(owner.person)

  const docOf = async (collection: ReviewedCollection, id: number) => {
    const latest = await latestVersionOf(payload, collection, id, { overrideAccess: true })
    if (!latest) throw new Error(`${collection} ${id} has no version`)
    return { id, updatedAt: latest.updatedAt } satisfies Doc
  }

  const place = track(
    'places',
    await payload.create({
      collection: 'places',
      data: { name: 'Review place', slug: slugOf('place'), city: own('Reviewville') },
      overrideAccess: true,
    }),
  ).id
  const cycle = track(
    'cycles',
    await payload.create({
      collection: 'cycles',
      data: { season: 'spring', start_year: 2036, place, start_date: '2036-03-04' },
      overrideAccess: true,
    }),
  ).id

  const course = await create('courses', {
    title: own('Review course'),
    slug: slugOf('course'),
    course_type: 'THEMATIC',
    tier: 'owner',
    cycle,
    fellows: [person(fellow), person(coFellow)],
    review: { status: 'draft' },
  })
  await submit('courses', course)

  const submittedArticle = await create('articles', {
    title: own('Review submitted article'),
    slug: slugOf('submitted'),
    authors: [person(student)],
    tier: 'owner',
    requested_tier: 'community',
    review: { status: 'draft' },
  })
  await submit('articles', submittedArticle)

  const liveArticle = (label: string) =>
    writePublishedArticle(create, person(student), own(`Review ${label}`), {
      slug: slugOf(label),
    })

  const unsentEdits = await liveArticle('unsent edits')
  await edit('articles', unsentEdits, { title: own('Review unsent edits, edited') })

  const editsInReview = await liveArticle('edits in review')
  await edit('articles', editsInReview, { title: own('Review edits in review, edited') })
  await submit('articles', editsInReview, 'changes')

  const removalRequest = await liveArticle('removal request')
  await submit('articles', removalRequest, 'removal')

  const publication = track(
    'publications',
    await payload.create({
      collection: 'publications',
      data: {
        title: own('Review publication'),
        slug: slugOf('publication'),
        kind: 'research',
        editors: [person(student)],
        review: { status: 'draft' },
      } as never,
      overrideAccess: true,
    }),
  ).id
  await payload.update({
    collection: 'publications',
    id: publication,
    data: { review: { status: 'submitted' } },
    overrideAccess: true,
  })

  return {
    accounts: { admin, fellow, coFellow, student, stranger },
    course: await docOf('courses', course),
    articles: {
      submitted: await docOf('articles', submittedArticle),
      unsentEdits: await docOf('articles', unsentEdits),
      editsInReview: await docOf('articles', editsInReview),
      removalRequest: await docOf('articles', removalRequest),
    },
    publication: await docOf('publications', publication),
    cleanup: () => cleanup(payload),
  }
}

export type ReviewWorld = Awaited<ReturnType<typeof reviewWorld>>
