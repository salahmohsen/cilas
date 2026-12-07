'use client'

import { BRIDGE_PATH } from '@/lib/paths'
import { useTranslations } from 'next-intl'
import { Heart } from 'lucide-react'

import { siCreativecommons } from 'simple-icons'

import type { Place } from '@/api/place.api'
import { CilasLogo } from '@/components/cilas-logo'
import { NewsletterForm } from '@/components/newsletter-form'
import { Link } from '@/i18n/navigation'
import { ALL_ON, livePeoplePages, type PeoplePages } from '@/lib/people-pages'
import type { SocialLink } from '@/api/social.api'
import { SocialIcon, SOCIAL_LABELS } from '@/components/person/social-icon'

type FooterLink = { label: string; href: string; external?: boolean }

/**
 * laravel.com's footer: the brand in the rail's 213px column from 1280px,
 * four link columns beside it, then the licence, the signature and the
 * social accounts. The newsletter band (laravel.com/blog's) comes first.
 */
export function SiteFooter({
  socials = [],
  place = null,
  newsletter = true,
  peoplePages = ALL_ON,
  year = new Date().getFullYear(),
}: {
  socials?: SocialLink[]
  place?: Place | null
  /** Whether signup is set up (a signup Mailing list and the Resend key); off, the band is left out. */
  newsletter?: boolean
  /** Which people pages are on (Site settings → People pages). */
  peoplePages?: PeoplePages
  /** Computed on the server, so the client renders the year the HTML has. */
  year?: number
}) {
  const t = useTranslations('Footer')
  const header = useTranslations('Header')

  const columns: { title: string; links: FooterLink[] }[] = [
    {
      title: header('study.label'),
      links: [
        { label: t('allCourses'), href: '/study' },
        { label: header('study.thematic'), href: '/study?type=thematic' },
        { label: header('study.labs'), href: '/study?type=lab' },
        { label: header('study.workshops'), href: '/study?type=workshop' },
        { label: header('study.short'), href: '/study?type=short' },
        { label: header('study.featureTitle'), href: BRIDGE_PATH },
      ],
    },
    {
      title: header('people.label'),
      links: livePeoplePages(peoplePages).map(({ key, path }) => ({
        label: header(`people.${key}`),
        href: path,
      })),
    },
    {
      title: t('explore'),
      links: [
        { label: t('articles'), href: '/articles' },
        { label: t('events'), href: '/events' },
        { label: t('calendar'), href: '/calendar' },
      ],
    },
    {
      title: t('institute'),
      links: [
        // The current place's address, linked to its map (Places → Google Maps link).
        ...(place?.mapUrl ? [{ label: place.address, href: place.mapUrl, external: true }] : []),
        { label: t('contact'), href: '/contact' },
      ],
    },
  ].filter((column) => column.links.length > 0)

  return (
    <>
      {newsletter ? <NewsletterBand /> : null}
      <footer className="border-t border-pub-rule pt-8">
        <div className="flex flex-col gap-16">
          <nav aria-label={t('label')} className="pub-footer-split flex flex-col gap-y-10">
            <div className="px-(--pub-content-padding) lg:px-(--pub-gutter)">
              <div className="flex flex-col gap-3.5">
                <Link
                  aria-label={header('brand').replace(/\n/g, ' ')}
                  className="-mx-1 self-start p-1 text-pub-muted transition-colors hover:text-pub-ink"
                  href="/"
                >
                  <CilasLogo height={24} width={14} />
                </Link>
                <p className="text-(length:--pub-text-sm)/5 text-pretty text-pub-subtle">
                  {t('tagline')}
                </p>
              </div>
            </div>
            <div className="px-(--pub-content-padding) lg:px-(--pub-gutter)">
              <div className="grid grid-cols-2 gap-x-18 gap-y-10 lg:grid-cols-4 lg:gap-x-6">
                {columns.map((column, i) => (
                  <div className="flex flex-col gap-4" key={column.title}>
                    <p
                      className="flex h-6 items-center text-(length:--pub-text-sm)/5 font-medium text-pub-ink"
                      id={`footer-column-${i}`}
                    >
                      {column.title}
                    </p>
                    <ul
                      aria-labelledby={`footer-column-${i}`}
                      className="flex flex-col"
                      role="list"
                    >
                      {column.links.map((link) => (
                        <li key={link.href}>
                          <FooterLinkItem {...link} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </nav>

          <div className="pub-footer-split flex flex-col gap-y-4 text-(length:--pub-text-xs) leading-normal text-pub-subtle">
            <div className="flex flex-col gap-1.5 px-(--pub-content-padding) max-xl:order-last lg:px-(--pub-gutter)">
              <p>{t('rights', { year })}</p>
            </div>
            <div className="px-(--pub-content-padding) lg:px-(--pub-gutter)">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <a
                  className="relative inline-flex items-center gap-1.5 transition-colors after:absolute after:-inset-1 hover:text-pub-ink pointer-coarse:after:-inset-3.5"
                  href="https://creativecommons.org/licenses/"
                  rel="license noopener"
                  target="_blank"
                >
                  <svg
                    aria-hidden
                    className="size-3.5 shrink-0"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d={siCreativecommons.path} />
                  </svg>
                  {t('license')}
                </a>
                {socials.length ? (
                  // Icons only, from Site settings; the platform names each link.
                  <ul className="flex items-center gap-5" role="list">
                    {socials.map(({ platform, url }) => (
                      <li className="flex" key={url}>
                        <a
                          className="relative flex text-pub-secondary transition-colors after:absolute after:-inset-1 hover:text-pub-ink pointer-coarse:after:-inset-3.5"
                          href={url}
                          rel="noopener"
                          target="_blank"
                        >
                          <SocialIcon kind={platform} size={16} />
                          <span className="sr-only">{SOCIAL_LABELS[platform]}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          </div>
        </div>
        {/* Not translated: a signature, the same on every page, always on the physical left. */}
        <div
          className="px-(--pub-content-padding) py-8 text-left text-(length:--pub-text-xs) leading-normal text-pub-subtle lg:px-(--pub-gutter)"
          dir="ltr"
        >
          <span className="footer-signature inline-block whitespace-nowrap" lang="en">
            Made with{' '}
            <Heart
              aria-label="love"
              className="footer-signature-heart inline-block size-3 -translate-y-px fill-current text-red-500"
              role="img"
            />{' '}
            by{' '}
            <a
              className="footer-signature-name"
              href="https://salahmohsen.com"
              rel="noopener"
              target="_blank"
            >
              Salah Mohsen
            </a>
          </span>
        </div>
      </footer>
    </>
  )
}

/** A footer link: the site's own through the locale-aware Link, any other in a new tab. */
function FooterLinkItem({ label, href, external }: FooterLink) {
  const className =
    'flex min-h-8 w-fit items-center text-(length:--pub-text-sm)/5 font-medium text-pub-muted transition-colors hover:text-pub-ink pointer-coarse:min-h-11'
  const text = <span className="hover-underline">{label}</span>
  return external ? (
    <a className={className} href={href} rel="noopener" target="_blank">
      {text}
    </a>
  ) : (
    <Link className={className} href={href}>
      {text}
    </Link>
  )
}

/**
 * laravel.com/blog's newsletter band, above the footer: the title, a line
 * on what comes, then the form (newsletter-form.tsx).
 */
function NewsletterBand() {
  const t = useTranslations('Footer')

  return (
    <section
      aria-labelledby="newsletter-title"
      className="flex flex-col gap-12 border-t border-pub-rule px-(--pub-content-padding) py-16 lg:px-(--pub-gutter) lg:py-20"
      id="newsletter"
    >
      <div className="flex max-w-3xl flex-col gap-4">
        <h2
          className="pub-newsletter-title font-sans font-medium text-pretty text-pub-ink"
          id="newsletter-title"
        >
          {t('newsletterTitle')}
        </h2>
        <p className="text-(length:--pub-text-sm)/5 text-pretty text-pub-muted">
          {t('newsletterText')}
        </p>
      </div>
      <NewsletterForm source="footer" variant="band" />
    </section>
  )
}
