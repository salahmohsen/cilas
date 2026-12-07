import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import type { HomeHeroDescription } from '@/api/home.api'
import { PubChevron } from '@/components/pub-chevron'
import { RichTextField } from '@/components/RichTextField'
import { Link } from '@/i18n/navigation'
import { BRIDGE_PATH } from '@/lib/paths'

/**
 * The home page's opening: the slogan, the description and one action, set
 * as laravel.com's top fold. The description is the one editors write in
 * Site settings; without one, three default paragraphs stand in. The text
 * sits in one `.hero-editorial-richtext` block styled through its tags (h1,
 * p, strong, a), so both read the same.
 */
export async function HomeEditorialHero({
  action,
  description,
}: {
  action: { label: string; href: string }
  description: HomeHeroDescription | null
}) {
  const t = await getTranslations('Home.heroEditorial')
  const link = (href: string) =>
    function HeroLink(chunks: ReactNode) {
      return <Link href={href}>{chunks}</Link>
    }

  return (
    <section
      aria-labelledby="home-intro-title"
      className="home-editorial-hero relative flex flex-col justify-start px-(--pub-content-padding) pt-24 md:pt-50 lg:px-(--pub-gutter)"
    >
      <div className="hero-editorial-enter">
        <div className="hero-editorial-richtext">
          <h1 id="home-intro-title">
            {t.rich('title', { br: () => <br className="max-sm:hidden" /> })}
          </h1>
          {description ? (
            <RichTextField data={description} plain className="" />
          ) : (
            <>
              <p>{t.rich('bridge', { bridge: link(BRIDGE_PATH) })}</p>
              <p>
                {t.rich('open', {
                  thematic: link('/study?type=thematic'),
                  labs: link('/study?type=lab'),
                  workshops: link('/study?type=workshop'),
                  short: link('/study?type=short'),
                })}
              </p>
              <p>{t('together')}</p>
            </>
          )}
        </div>
        <div className="mt-8">
          <Link className="pub-button" data-size="lg" href={action.href}>
            {action.label}
            <PubChevron />
          </Link>
        </div>
      </div>
    </section>
  )
}
