import { act } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { renderWithIntl } from '../../../testing/intl.test-utils'
import { PreviewDialog } from './preview-dialog'

const settle = () => act(async () => {})

const dialog = (open: boolean, onEnd: () => void) => (
  <StrictMode>
    <PreviewDialog
      open={open}
      title="Walking"
      src="about:blank"
      onOpenChange={() => {}}
      onEnd={onEnd}
    />
  </StrictMode>
)

describe('the Preview dialog', () => {
  it('stays open through the Strict Mode mount, and ends once when it closes', async () => {
    const onEnd = vi.fn()
    const view = renderWithIntl(dialog(true, onEnd), { locale: 'en' })
    await settle()
    expect(onEnd).not.toHaveBeenCalled()
    view.rerender(dialog(false, onEnd))
    await settle()
    expect(onEnd).toHaveBeenCalledOnce()
  })

  it('ends when it unmounts while open', async () => {
    const onEnd = vi.fn()
    const view = renderWithIntl(dialog(true, onEnd), { locale: 'en' })
    await settle()
    view.unmount()
    await settle()
    expect(onEnd).toHaveBeenCalledOnce()
  })
})
