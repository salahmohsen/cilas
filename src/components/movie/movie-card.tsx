import { listSeparator } from '@/lib/locale-format'
import { Film } from 'lucide-react'
import Image from 'next/image'
import { useFormatter, useLocale, useTranslations } from 'next-intl'

import { Tooltip } from '@/components/arc/tooltip/tooltip'
import { moviePosterUrl, type MovieSnapshot } from '@/lib/movie'
import { subtitleLanguageNames } from '@/lib/subtitle-languages'
import styles from './movie-card.module.css'

/** How many lead actors the facts strip names. */
const LEAD_CAST = 4

export function MovieCard({
  movie,
  subtitleLanguages = [],
}: {
  movie: MovieSnapshot
  subtitleLanguages?: string[]
}) {
  const t = useTranslations('Movie')
  const locale = useLocale()
  const format = useFormatter()
  const join = (items: string[]) => items.join(listSeparator(locale))
  const poster = moviePosterUrl(movie.posterPath)
  const year = /^\d{4}/.test(movie.releaseDate) ? Number(movie.releaseDate.slice(0, 4)) : 0
  const specs = [
    year ? format.number(year, 'digits') : '',
    movie.runtime ? t('minutes', { count: format.number(movie.runtime, 'digits') }) : '',
    join(movie.countries),
  ].filter(Boolean)
  const directors = join(movie.directors)
  const writers = join(movie.writers)
  const credits = [
    [t('director'), directors],
    [t('writers'), writers !== directors ? writers : ''],
  ].filter(([, value]) => value)
  const facts = [
    [t('cast'), join(movie.cast.slice(0, LEAD_CAST).map((c) => c.name))],
    [t('languages'), join(movie.languages)],
    [t('subtitles'), join(subtitleLanguageNames(subtitleLanguages, locale))],
    [t('genres'), join(movie.genres)],
  ].filter(([, value]) => value)
  const links = [
    ['IMDb', movie.imdbId ? `https://www.imdb.com/title/${movie.imdbId}/` : ''],
    [t('source'), `https://www.themoviedb.org/movie/${movie.id}`],
  ].filter(([, href]) => href)
  return (
    <article className={`movie-card ${styles.card} not-prose`}>
      <div className={styles.leader}>
        {specs.length > 0 && <p className={styles.specs}>{specs.join(' · ')}</p>}
        <p className={styles.links}>
          {links.map(([label, href]) => (
            <a href={href} key={label} rel="noopener noreferrer" target="_blank">
              {label}
              <span aria-hidden> ↗</span>
            </a>
          ))}
        </p>
      </div>
      <div className={styles.main}>
        <div className={styles.frame}>
          {poster ? (
            <Image
              src={poster}
              alt={movie.title}
              width={312}
              height={468}
              sizes="(min-width: 40rem) 156px, 187px"
            />
          ) : (
            <Film size={32} strokeWidth={1.25} aria-hidden />
          )}
        </div>
        <div className={styles.note}>
          <hgroup className={styles.titles}>
            <h3 dir="auto">{movie.title}</h3>
            {movie.originalTitle && movie.originalTitle !== movie.title && (
              <p dir="auto">{movie.originalTitle}</p>
            )}
          </hgroup>
          {credits.map(([label, value]) => (
            <p className={styles.credit} key={label}>
              {label} <span dir="auto">{value}</span>
            </p>
          ))}
          {movie.overview && (
            <p className={styles.synopsis} dir="auto">
              {movie.overview}
            </p>
          )}
        </div>
      </div>
      {facts.length > 0 && (
        <dl className={styles.facts}>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd dir="auto">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <footer className={styles.attribution}>
        <Tooltip
          content={
            <span dir="ltr" lang="en">
              This product uses the TMDB API but is not endorsed or certified by TMDB.
            </span>
          }
        >
          <a href="https://www.themoviedb.org/" rel="noopener noreferrer" target="_blank">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="TMDB" height={10} src="/assets/images/tmdb.svg" />
          </a>
        </Tooltip>
      </footer>
    </article>
  )
}
