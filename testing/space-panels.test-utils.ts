import type { SpacePanelActions } from '@/portal/home/space-panels'

/** For a test that draws space tiles and opens none of their panels. */
export const unopenedSpacePanels: SpacePanelActions = {
  loadSpacePanel: async () => {
    throw new Error('This test opens no space panel')
  },
  saveSettings: async () => {
    throw new Error('This test saves no space settings')
  },
  saveDigest: async () => {
    throw new Error('This test saves no email digest')
  },
}
