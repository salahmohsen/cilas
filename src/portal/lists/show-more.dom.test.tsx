import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { LiveRegion } from '../feedback/announce'
import { groupSectionProps } from './group-section'
import { NewRowsFocus } from './show-more'

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

const link = (i: number) => (
  <a href={`/en/tower/articles/${i + 1}`} data-open-id={i + 1}>
    Row {i + 1}
  </a>
)

const rows = (count: number, view: 'list' | 'table' = 'list') => (
  <section {...groupSectionProps('published')}>
    {view === 'list' ? (
      <ol>
        {Array.from({ length: count }, (_, i) => (
          <li key={i}>{link(i)}</li>
        ))}
      </ol>
    ) : (
      <table>
        <tbody>
          {Array.from({ length: count }, (_, i) => (
            <tr key={i}>
              <td>{link(i)}</td>
              <td>
                <a href={`/en/tower/applicants?course=${i + 1}`}>Applicants</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </section>
)

const watchRegion = () => {
  const region = document.querySelector('[data-portal-live]')!
  const seen: string[] = []
  const observer = new MutationObserver(() => {
    if (region.textContent) seen.push(region.textContent)
  })
  observer.observe(region, { childList: true, characterData: true, subtree: true })
  return seen
}

const page = (
  count: number,
  props: { firstNewIndex: number; focus: 'published' | null; message: string },
  view: 'list' | 'table' = 'list',
) => (
  <>
    <LiveRegion />
    {rows(count, view)}
    <NewRowsFocus group="published" {...props} />
  </>
)

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
})

describe('NewRowsFocus', () => {
  it('with focus set, focus moves to the first new row and one announcement says how many', async () => {
    window.history.replaceState(null, '', '/en/tower/articles?published=2&focus=published')
    const seen = (() => {
      const view = render(<LiveRegion />)
      const watched = watchRegion()
      view.rerender(page(60, { firstNewIndex: 50, focus: 'published', message: '10 more rows.' }))
      return watched
    })()
    await nextFrame()
    expect(document.activeElement?.textContent).toBe('Row 51')
    expect(seen).toEqual(['10 more rows.'])
    expect(window.location.search).toBe('?published=2')
  })

  it("in the table view, focus moves to the first new row's title", async () => {
    window.history.replaceState(
      null,
      '',
      '/en/tower/articles?view=table&published=2&focus=published',
    )
    render(page(60, { firstNewIndex: 50, focus: 'published', message: '10 more rows.' }, 'table'))
    await nextFrame()
    expect(document.activeElement?.textContent).toBe('Row 51')
  })

  it('with no focus, a render of page 2 moves no focus', async () => {
    window.history.replaceState(null, '', '/en/tower/articles?published=2')
    render(page(60, { firstNewIndex: 50, focus: null, message: '10 more rows.' }))
    await nextFrame()
    expect(document.activeElement).toBe(document.body)
    expect(document.querySelector('[data-portal-live]')!.textContent).toBe('')
  })

  it('a rerender for page 3 moves focus again', async () => {
    window.history.replaceState(null, '', '/en/tower/articles?published=2&focus=published')
    const view = render(<LiveRegion />)
    const seen = watchRegion()
    view.rerender(page(60, { firstNewIndex: 50, focus: 'published', message: '10 more rows.' }))
    await nextFrame()
    window.history.replaceState(null, '', '/en/tower/articles?published=3&focus=published')
    view.rerender(page(110, { firstNewIndex: 100, focus: 'published', message: '10 more rows.' }))
    await nextFrame()
    expect(document.activeElement?.textContent).toBe('Row 101')
    expect(seen).toEqual(['10 more rows.', '10 more rows.'])
  })

  it('an index past the last row moves no focus', async () => {
    window.history.replaceState(null, '', '/en/tower/articles?published=2&focus=published')
    render(page(20, { firstNewIndex: 50, focus: 'published', message: '0 more rows.' }))
    await nextFrame()
    expect(document.activeElement).toBe(document.body)
    expect(window.location.search).toBe('?published=2&focus=published')
  })
})
