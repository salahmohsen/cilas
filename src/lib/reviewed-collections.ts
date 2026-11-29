export const REVIEWED = [
  { kind: 'article', collection: 'articles', owners: 'authors', roles: ['fellow', 'student'] },
  { kind: 'course', collection: 'courses', owners: 'fellows', roles: ['fellow'] },
  {
    kind: 'publication',
    collection: 'publications',
    owners: 'editors',
    roles: ['fellow', 'student'],
  },
] as const

/**
 * The column of `review-events` that names a reviewed document: one foreign
 * key per collection, so the database deletes a document's history with it.
 */
export const REVIEW_EVENT_FIELD = Object.fromEntries(
  REVIEWED.map(({ collection, kind }) => [collection, kind]),
) as { [R in (typeof REVIEWED)[number] as R['collection']]: R['kind'] }
