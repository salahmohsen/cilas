import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { MovieCard } from '@/components/movie/movie-card'
import type { MovieSnapshot } from '@/lib/movie'
import type { Locale } from '@/i18n/routing'

import { movie } from '../../../testing/movie.fixture'
import { IntlProvider } from '../../../testing/intl.test-utils'

const render = (value: MovieSnapshot = movie, locale: Locale = 'en', subtitles: string[] = []) =>
  new JSDOM(
    renderToStaticMarkup(
      <IntlProvider locale={locale}>
        <MovieCard movie={value} subtitleLanguages={subtitles} />
      </IntlProvider>,
    ),
  ).window.document

const leaderLinks = (page: Document) => [...page.querySelectorAll('article > div:first-child a')]

const cast = ['A', 'B', 'C', 'D', 'E', 'F'].map((name) => ({ name, character: '' }))

describe('movie card', () => {
  it('leads with year, runtime and country, and links to IMDb and TMDB', () => {
    const page = render()
    expect(page.querySelector('article p')?.textContent).toBe(
      '1968 · 130 minutes · United States of America',
    )
    const links = leaderLinks(page).map((a) => [
      a.textContent,
      a.getAttribute('href'),
      a.getAttribute('target'),
    ])
    expect(links).toEqual([
      ['IMDb ↗', 'https://www.imdb.com/title/tt0062952/', '_blank'],
      ['TMDB ↗', 'https://www.themoviedb.org/movie/753', '_blank'],
    ])
  })

  it('titles the film without the year and names the director once when they also wrote it', () => {
    const page = render()
    expect(page.querySelector('h3')?.textContent).toBe('Faces')
    expect(page.body.textContent).toContain('Directed by John Cassavetes')
    expect(page.body.textContent).not.toContain('Written by')
    expect(page.body.textContent).not.toContain('Original title')
  })

  it('shows the original title and writers when they differ', () => {
    const page = render({ ...movie, originalTitle: 'Visages', writers: ['Someone Else'] })
    expect(page.querySelector('hgroup p')?.textContent).toBe('Visages')
    expect(page.body.textContent).toContain('Written by Someone Else')
  })

  it('names only the four lead actors among the screening facts', () => {
    const page = render({ ...movie, cast }, 'en', ['ar'])
    const facts = [...page.querySelectorAll('dl > div')].map((d) => [
      d.querySelector('dt')?.textContent,
      d.querySelector('dd')?.textContent,
    ])
    expect(facts).toEqual([
      ['Cast', 'A, B, C, D'],
      ['Languages', 'English'],
      ['Screening subtitles', 'Arabic'],
      ['Genres', 'Drama'],
    ])
  })

  it('leaves out budget, rating, studios, crew, tagline and the details dialog', () => {
    const page = render({ ...movie, tagline: 'The acclaimed motion picture', budget: 1_000_000 })
    const text = page.body.textContent ?? ''
    for (const gone of ['Budget', 'TMDB rating', 'Faces International Films', 'Crew', 'acclaimed'])
      expect(text).not.toContain(gone)
    expect(page.querySelector('button')).toBeNull()
  })

  it('keeps the TMDB mark, with the disclaimer in its tooltip, without a poster too', () => {
    const page = render({ ...movie, posterPath: null, imdbId: null })
    const mark = page.querySelector('footer a')!
    expect(mark.getAttribute('href')).toBe('https://www.themoviedb.org/')
    expect(mark.querySelector('img')?.getAttribute('alt')).toBe('TMDB')
    expect(page.body.textContent).not.toContain('not endorsed')
    expect(page.querySelectorAll('img')).toHaveLength(1)
    expect(leaderLinks(page).map((a) => a.textContent)).toEqual(['TMDB ↗'])
  })

  it('writes the specs in Arabic-Indic digits on Arabic pages', () => {
    const page = render(movie, 'ar')
    expect(page.querySelector('article p')?.textContent).toBe(
      '١٩٦٨ · ١٣٠ دقيقة · United States of America',
    )
    expect(page.body.textContent).toContain('إخراج John Cassavetes')
  })
})
