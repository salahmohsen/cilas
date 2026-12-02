import type { Payload } from 'payload'

/**
 * Documents moved through every review move, so a migration test can compare
 * its SQL with the rows the hooks write. Its imports are dynamic: a caller
 * with a scratch database must not load the Payload config before it.
 */
export const seedReviewMoves = async (payload: Payload) => {
  const { createTracker, uniq } = await import('./payload.fixture')
  const { account } = await import('./portal.fixture')
  const { trustedWrites, writePublishedArticle } = await import('./portal-lists.fixture')
  const { track } = createTracker()
  const login = async (key: 'admin' | 'student', name: string) => {
    const made = await account(payload, track, key, name)
    const { user } = await payload.login({
      collection: 'users',
      data: { email: made.email, password: made.password },
      depth: 0,
    })
    return user!
  }
  const admin = await login('admin', 'migration-admin')
  const owner = await login('student', 'migration-owner')
  const writes = trustedWrites(payload, track)
  const person = Number(owner.person)

  const as = (user: typeof admin) => ({ user, overrideAccess: false, depth: 0 }) as const
  const to = (
    collection: 'articles' | 'publications',
    id: number,
    user: typeof admin,
    status: string,
    extra: Record<string, unknown> = {},
    review_note?: string,
  ) =>
    payload.update({
      collection,
      id,
      data: { review: { status, review_note, ...extra } } as never,
      ...as(user),
    })

  const draft = (label: string, tier = 'owner') =>
    writes.create('articles', {
      title: uniq(label),
      slug: uniq(label),
      authors: [person],
      tier,
      review: { status: 'draft' },
    })
  const published = (label: string) => writePublishedArticle(writes.create, person, uniq(label))

  const flow = await draft('migration-flow')
  await to('articles', flow, owner, 'submitted')
  await to('articles', flow, admin, 'changes_requested', {}, '  Shorten it.  ')
  await to('articles', flow, owner, 'submitted')
  await to('articles', flow, admin, 'changes_requested', {}, ' ')
  await to('articles', flow, owner, 'submitted')
  await to('articles', flow, admin, 'approved')
  const declined = await draft('migration-declined')
  await to('articles', declined, owner, 'submitted')
  await to('articles', declined, admin, 'rejected', {}, 'Not a fit.')
  const withdrawn = await draft('migration-withdrawn')
  await to('articles', withdrawn, owner, 'submitted')
  await to('articles', withdrawn, owner, 'draft')
  const live = await published('migration-live')
  await writes.edit('articles', live, { title: uniq('migration-live-edit') })
  await to('articles', live, owner, 'submitted', { request: 'changes' })
  await to('articles', live, admin, 'changes_requested', {}, 'More detail.')
  await to('articles', live, owner, 'draft')
  await to('articles', live, owner, 'submitted', { request: 'changes' })
  await to('articles', live, admin, 'rejected', {}, 'No.')
  const kept = await published('migration-kept')
  await to('articles', kept, owner, 'submitted', { request: 'removal' })
  await to('articles', kept, admin, 'rejected', {}, 'It stays.')
  const taken = await published('migration-removal-withdrawn')
  await to('articles', taken, owner, 'submitted', { request: 'removal' })
  await to('articles', taken, owner, 'draft')
  const removed = await published('migration-removed')
  await to('articles', removed, owner, 'submitted', { request: 'removal' })
  await to('articles', removed, admin, 'draft', {}, 'Taken down as asked.')
  const unpublished = await published('migration-unpublished')
  await payload.update({
    collection: 'articles',
    id: unpublished,
    data: { _status: 'draft', review: { status: 'draft' } } as never,
    overrideAccess: true,
  })
  const sent = await draft('migration-sent')
  await to('articles', sent, owner, 'submitted')
  const talking = await draft('migration-talking')
  await to('articles', talking, owner, 'submitted')
  await to('articles', talking, admin, 'changes_requested', {}, 'A question.')
  const editing = await published('migration-edits')
  await to('articles', editing, owner, 'submitted', { request: 'changes' })
  const asking = await published('migration-removal-asked')
  await to('articles', asking, owner, 'submitted', { request: 'removal' })
  const returned = await draft('migration-returned')
  await to('articles', returned, owner, 'submitted')
  await to('articles', returned, admin, 'draft')
  const tiered = await draft('migration-tiered', 'community')
  await to('articles', tiered, owner, 'submitted')
  await to('articles', tiered, admin, 'approved')
  const publication = (
    await payload.create({
      collection: 'publications',
      data: {
        title: uniq('Migration publication'),
        slug: uniq('migration-publication'),
        kind: 'research',
        editors: [person],
        review: { status: 'submitted' },
      } as never,
      overrideAccess: true,
    })
  ).id
  await payload.update({
    collection: 'publications',
    id: publication,
    data: { _status: 'published', review: { status: 'approved' } } as never,
    overrideAccess: true,
  })
  const documents = [
    ...[
      flow,
      declined,
      withdrawn,
      live,
      kept,
      taken,
      removed,
      unpublished,
      sent,
      talking,
      editing,
      asking,
      returned,
      tiered,
    ].map((id) => ({
      table: 'articles',
      column: 'article_id',
      id,
    })),
    { table: 'publications', column: 'publication_id', id: publication },
  ]
  return { documents, admin, owner, sent, writes, uniq }
}
