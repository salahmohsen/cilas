import { describe, expect, it } from 'vitest'

import { mergeHref } from './list-motion'

const SHOWN = 'https://cilas.test/en/tower/articles?published=2'
const PATH = '/en/tower/articles'

describe('mergeHref', () => {
  it('a tab chosen before Grid arrives keeps Grid', () => {
    expect(mergeHref(SHOWN, `${PATH}?published=2&view=grid`, `${PATH}?show=closed`)).toBe(
      `${PATH}?view=grid&show=closed`,
    )
  })

  it('Grid chosen before a tab arrives keeps the tab', () => {
    expect(mergeHref(SHOWN, `${PATH}?show=closed`, `${PATH}?published=2&view=grid`)).toBe(
      `${PATH}?show=closed&view=grid`,
    )
  })

  it('a second tab replaces the first', () => {
    expect(mergeHref(SHOWN, `${PATH}?show=closed`, `${PATH}?show=published`)).toBe(
      `${PATH}?show=published`,
    )
  })
})
