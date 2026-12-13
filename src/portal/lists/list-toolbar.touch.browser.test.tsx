import { cleanup, render, screen } from '@testing-library/react'
import { Eye } from 'lucide-react'
import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'

import '../../components/arc/foundation.css'
import '../../app/(frontend)/skin.css'
import '../../app/(frontend)/public-theme.css'
import '../theme/tokens.css'

import {
  BrowserNavigation,
  type BrowserRouter,
} from '../../../testing/browser-navigation.test-utils'
import { IntlProvider, messagesOf } from '../../../testing/intl.test-utils'
import { ListTabs, ViewSwitch } from './list-controls'
import { ListFilters, SortMenu } from './list-filters'
import { ListMotion } from './list-motion'
import { ListSearch } from './list-search'
import styles from './lists.module.css'
import { PortalPageHeader } from './page-header'

const tailwind = document.createElement('style')
tailwind.textContent = `*, ::before, ::after { box-sizing: border-box; }
.sr-only { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }`
document.head.append(tailwind)

afterEach(cleanup)

const PATH = '/en/tower/articles'
const t = messagesOf.en.Portal.lists
const noop = () => {}
const router = {
  back: noop,
  forward: noop,
  refresh: noop,
  prefetch: noop,
  push: noop,
  replace: noop,
  bfcacheId: 'test',
}

const renderHeader = () =>
  render(
    <BrowserNavigation browser={{ router } as unknown as BrowserRouter}>
      <IntlProvider locale="en">
        <div className={styles.page}>
          <ListMotion>
            <PortalPageHeader
              title={t.allArticles}
              actions={
                <ListSearch
                  q={null}
                  keep={{}}
                  action={PATH}
                  label={t.search}
                  clearLabel={t.clearSearch}
                />
              }
              primary={{
                label: t.newArticle,
                href: '#new',
                icon: <svg width={16} height={16} />,
              }}
              toolbar={
                <div className={styles.controls}>
                  <ListTabs
                    label={t.tabs.label}
                    value="all"
                    options={[
                      { value: 'all', label: t.tabs.all, count: '205', href: PATH },
                      { value: 'needsYou', label: t.group.needsYou, count: '8', href: PATH },
                      { value: 'published', label: t.group.published, count: '190', href: PATH },
                    ]}
                  />
                  <div className="pub-study-bar-end">
                    <ListFilters
                      fields={[
                        {
                          id: 'tier',
                          label: t.filter.tier,
                          icon: <Eye size={16} aria-hidden />,
                          options: [{ value: 'public', label: t.tier.public }],
                          values: [],
                        },
                      ]}
                      clear={{ label: t.filter.clear, href: PATH }}
                    >
                      <SortMenu
                        label={t.sort.label}
                        value="suggested"
                        options={[{ value: 'suggested', label: t.sort.suggested, href: PATH }]}
                      />
                    </ListFilters>
                    <ViewSwitch
                      label={t.view.label}
                      value="grid"
                      options={[
                        { value: 'grid', label: t.view.grid, href: PATH },
                        { value: 'list', label: t.view.list, href: PATH },
                      ]}
                    />
                  </div>
                </div>
              }
            />
          </ListMotion>
        </div>
      </IntlProvider>
    </BrowserNavigation>,
  )

const box = (el: Element) => el.getBoundingClientRect()

describe('the list toolbar under a finger', () => {
  it('keeps every toolbar control a 44px target, on one row that fits 360', async () => {
    await page.viewport(360, 800)
    const view = renderHeader()
    const controls = [
      screen.getByRole('button', { name: new RegExp(t.filter.tier) }),
      screen.getByRole('button', { name: new RegExp(t.sort.label) }),
      screen.getByRole('button', { name: t.view.grid }),
      screen.getByRole('button', { name: t.view.list }),
    ]
    for (const control of controls) expect(box(control).height).toBeGreaterThanOrEqual(44)
    const row = view.container.querySelector(`.${styles.controls}`)!
    for (const control of controls) {
      expect(box(control).top).toBeGreaterThanOrEqual(box(row).top)
      expect(box(control).bottom).toBeLessThanOrEqual(box(row).bottom)
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
  })

  it('rests the phone search as a 32px glass whose 44px area is the field', async () => {
    await page.viewport(390, 844)
    const view = renderHeader()
    expect(box(view.container.querySelector('header > div')!).height).toBe(36)
    const field = screen.getByRole('searchbox', { name: t.search })
    const glass = field.parentElement!
    const { left, top, width, height } = box(glass)
    expect([width, height]).toEqual([32, 32])
    const [x, y] = [left + width / 2, top + height / 2]
    expect(document.elementFromPoint(x, y)).toBe(field)
    expect(document.elementFromPoint(left - 5, y)).toBe(field)
    expect(document.elementFromPoint(left + width + 5, y)).toBe(field)
    expect(document.elementFromPoint(left - 8, y)).not.toBe(field)
  })
})
