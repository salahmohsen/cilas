import { describe, expect, it } from 'vitest'

import type { Segment } from './thread-parts'
import { wordMarks } from './word-marks'

const marked = (segments: Segment[], op: Segment['op']) =>
  segments.filter((segment) => segment.op === op).map((segment) => segment.text.trim())
const side = (segments: Segment[], gone: Segment['op']) =>
  segments
    .filter((segment) => segment.op !== gone)
    .map((segment) => segment.text)
    .join('')

describe('wordMarks', () => {
  it('marks only the changed word of an English paragraph', () => {
    const before = 'A translator rarely works alone on a long book.'
    const after = 'A translator never works alone on a long book.'
    const segments = wordMarks(before, after, 'en')
    expect(marked(segments, 'remove')).toEqual(['rarely'])
    expect(marked(segments, 'add')).toEqual(['never'])
    expect(side(segments, 'add')).toBe(before)
    expect(side(segments, 'remove')).toBe(after)
  })

  it('keeps whole Arabic words, with their marks, in a changed Arabic paragraph', () => {
    const before = 'المهرجانُ الوحيد في مصر الذي تحتفي فيه محافظةٌ بالحصان.'
    const after = 'المهرجانُ الأكبر في مصر الذي تحتفي فيه محافظةٌ بالحصان.'
    const segments = wordMarks(before, after, 'ar')
    expect(marked(segments, 'remove')).toEqual(['الوحيد'])
    expect(marked(segments, 'add')).toEqual(['الأكبر'])
  })

  it('marks a word in a paragraph that mixes Arabic and English', () => {
    const segments = wordMarks(
      'this is where we roll · إحنا بنتكحرت هنا',
      'this is where we stay · إحنا بنتكحرت هنا',
      'mixed',
    )
    expect(marked(segments, 'remove')).toEqual(['roll'])
    expect(marked(segments, 'add')).toEqual(['stay'])
  })

  it('shows the whole old and new paragraph after a rewrite', () => {
    const before = 'The first walk went to the old city and came back before noon.'
    const after = 'We read letters from students and answered each of them in class.'
    expect(wordMarks(before, after, 'en')).toEqual([
      { op: 'remove', text: before },
      { op: 'add', text: after },
    ])
  })
})
