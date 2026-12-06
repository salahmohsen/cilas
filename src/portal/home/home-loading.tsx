import { useTranslations } from 'next-intl'

import { PageSkeleton } from '@/portal/feedback/page-skeleton'
import { HOME_SLOTS, HomeBoard, HomeCardSkeleton, HomeSlotBox } from './card-boundary'
import { GreetingHeading } from './greeting-heading'

export function HomeLoading() {
  const t = useTranslations('Portal.home')
  const tHeader = useTranslations('Portal.header')
  return (
    <PageSkeleton label={t('loading')} title={tHeader('root')} home>
      <GreetingHeading greeting={t('greeting')} />
      <HomeBoard>
        {HOME_SLOTS.map((slot) => (
          <HomeSlotBox key={slot} slot={slot}>
            <HomeCardSkeleton slot={slot} />
          </HomeSlotBox>
        ))}
      </HomeBoard>
    </PageSkeleton>
  )
}
