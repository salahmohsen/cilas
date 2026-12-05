import { useTranslations } from 'next-intl'

import { Announce } from '@/portal/feedback/announce'
import { PortalPageHeader } from '@/portal/lists/page-header'
import { HOME_SLOTS, HomeBoard, HomeCardSkeleton, HomeSlotBox } from './card-boundary'
import { GreetingHeading } from './greeting-heading'

export function HomeLoading() {
  const t = useTranslations('Portal.home')
  const tHeader = useTranslations('Portal.header')
  return (
    <div aria-busy="true">
      <Announce message={t('loading')} />
      <PortalPageHeader title={tHeader('root')} home />
      <GreetingHeading greeting={t('greeting')} />
      <HomeBoard>
        {HOME_SLOTS.map((slot) => (
          <HomeSlotBox key={slot} slot={slot}>
            <HomeCardSkeleton slot={slot} />
          </HomeSlotBox>
        ))}
      </HomeBoard>
    </div>
  )
}
