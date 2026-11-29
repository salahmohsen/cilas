'use client'

import type { SpacePanelData } from '@/actions/load-space-panel'
import { RichTextReferencesProvider } from '@/components/rich-text-references'
import { AboutSheet } from '@/components/space/about-sheet'
import { ParticipationDialog } from '@/components/space/participation-dialog'
import { SpaceAbout } from '@/components/space/space-about'
import { SpaceRail } from '@/components/space/space-rail'
import { SpaceSettings } from '@/components/space/space-settings'
import type { preferenceSetAction, SpacesWriteState } from '@/lib/space-actions'

/** The space page's own panel for what was read. Loaded only through `space-panels.tsx`. */
export function SpacePanelView({
  data,
  save,
  saveDigest,
  ...panel
}: {
  data: SpacePanelData
  save: (form: FormData) => Promise<SpacesWriteState>
  saveDigest: typeof preferenceSetAction
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (event: Event) => void
}) {
  switch (data.panel) {
    case 'about':
      return (
        <AboutSheet {...panel}>
          <RichTextReferencesProvider references={data.references}>
            <SpaceRail
              about={<SpaceAbout {...data.about} />}
              posting={data.posting}
              notice={data.notice}
              digest={data.digest}
              saveDigest={saveDigest}
              place={data.place}
            />
          </RichTextReferencesProvider>
        </AboutSheet>
      )
    case 'participation':
      return <ParticipationDialog data={data.numbers} now={data.now} {...panel} />
    case 'settings':
      return <SpaceSettings {...data.settings} {...panel} save={save} />
    default: {
      const never: never = data
      return never
    }
  }
}
