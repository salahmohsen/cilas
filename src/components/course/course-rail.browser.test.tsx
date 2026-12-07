import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CourseRail } from '@/components/course/course-rail'

const HEADER_GAP = 80
const BOTTOM_GAP = 32

const railOf = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('.pub-course-rail-inner')!

describe('CourseRail', () => {
  afterEach(cleanup)

  it('sticks under the header when the rail fits the screen', async () => {
    const { container } = render(
      <CourseRail>
        <div style={{ height: 300 }} />
      </CourseRail>,
    )
    await waitFor(() => expect(railOf(container).style.top).toBe(`${HEADER_GAP}px`))
  })

  it('holds its end above the screen bottom when the rail is taller than the screen', async () => {
    const height = window.innerHeight + 700
    const { container } = render(
      <CourseRail>
        <div style={{ height }} />
      </CourseRail>,
    )
    await waitFor(() =>
      expect(railOf(container).style.top).toBe(`${window.innerHeight - height - BOTTOM_GAP}px`),
    )
  })

  it('places itself again when its content grows', async () => {
    const { container, rerender } = render(
      <CourseRail>
        <div style={{ height: 300 }} />
      </CourseRail>,
    )
    await waitFor(() => expect(railOf(container).style.top).toBe(`${HEADER_GAP}px`))
    const height = window.innerHeight + 200
    rerender(
      <CourseRail>
        <div style={{ height }} />
      </CourseRail>,
    )
    await waitFor(() =>
      expect(railOf(container).style.top).toBe(`${window.innerHeight - height - BOTTOM_GAP}px`),
    )
  })
})
