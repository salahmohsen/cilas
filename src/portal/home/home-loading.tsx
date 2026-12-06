import { useTranslations } from 'next-intl'

import { Announce } from '@/portal/feedback/announce'
import { PortalHomeHeader } from '@/portal/lists/page-header'

import { HOME_SLOTS, HomeBoard, HomeCardSkeleton, HomeSlotBox } from './card-boundary'
import { GreetingHeading } from './greeting-heading'

/** The Home while it loads: the loaded page's header and its "Hello." heading, then the cards' outlines. */
export function HomeLoading() {
  const t = useTranslations('Portal.home')
  return (
    <div aria-busy="true">
      <Announce message={t('loading')} />
      <PortalHomeHeader heading={<GreetingHeading greeting={t('greeting')} />} />
      <div aria-hidden="true">
        <HomeBoard>
          {HOME_SLOTS.map((slot) => (
            <HomeSlotBox key={slot} slot={slot}>
              <HomeCardSkeleton slot={slot} />
            </HomeSlotBox>
          ))}
        </HomeBoard>
      </div>
    </div>
  )
}
