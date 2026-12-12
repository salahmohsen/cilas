import { useTranslations } from 'next-intl'

import { Announce } from '@/portal/feedback/announce'
import { PortalHomeHeader } from '@/portal/lists/page-header'

import { HOME_SLOTS, HomeBoard, HomeCardSkeleton, HomeSlotBox } from './card-boundary'
import { GreetingHeading } from './greeting-heading'

/** The Home while it loads: the loaded page's masthead and its "Hello." heading, then the bands' outlines. */
export function HomeLoading() {
  const t = useTranslations('Portal.home')
  return (
    <div aria-busy="true">
      <Announce message={t('loading')} />
      <HomeBoard
        header={<PortalHomeHeader heading={<GreetingHeading greeting={t('greeting')} />} />}
        bodyHidden
      >
        {HOME_SLOTS.map((slot) => (
          <HomeSlotBox key={slot} slot={slot}>
            <HomeCardSkeleton slot={slot} />
          </HomeSlotBox>
        ))}
      </HomeBoard>
    </div>
  )
}
