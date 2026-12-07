import { cleanup, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { RichTextField } from '@/components/RichTextField'
import { moviePosterUrl } from '@/lib/movie'
import { movie } from '../../testing/movie.fixture'
import { renderWithIntl } from '../../testing/intl.test-utils'

afterEach(cleanup)
const data = (value: unknown, subtitleLanguages?: string[]) => ({
  root: {
    type: 'root',
    version: 1,
    direction: null,
    format: '',
    indent: 0,
    children: [
      {
        type: 'block',
        version: 2,
        fields: { blockType: 'movie', movie: value, subtitleLanguages },
      },
    ],
  },
})
const renderMovie = (value: unknown, plain = false, subtitleLanguages?: string[]) =>
  renderWithIntl(<RichTextField data={data(value, subtitleLanguages)} plain={plain} />)

describe('movie editor blocks', () => {
  it('shows every selected screening subtitle language separately from the film’s spoken languages', () => {
    renderMovie(movie, false, ['ar', 'fr'])
    expect(screen.getByText('Screening subtitles').nextElementSibling).toHaveTextContent(
      'Arabic, French',
    )
    expect(screen.getByText('Languages').nextElementSibling).toHaveTextContent('English')
  })
  it('keeps older movie blocks without screening subtitles usable', () => {
    renderMovie(movie)
    expect(screen.queryByText('Screening subtitles')).toBeNull()
  })
  it('renders the saved film and all its metadata on the card, with no details dialog', () => {
    renderMovie(movie)
    const card = screen.getByRole('article')
    expect(screen.getByRole('heading', { name: 'Faces' })).toBeInTheDocument()
    const poster = new URL(screen.getByAltText('Faces').getAttribute('src')!, 'http://localhost')
    expect(poster.pathname).toBe('/_next/image')
    expect(poster.searchParams.get('url')).toBe('https://image.tmdb.org/t/p/w500/poster.jpg')
    expect(screen.getByText(movie.overview)).toBeInTheDocument()
    expect(screen.getByText('1968 · 130 minutes · United States of America')).toBeInTheDocument()
    expect(card).toHaveTextContent('Directed by John Cassavetes')
    expect(screen.getByText('Cast').nextElementSibling).toHaveTextContent('Gena Rowlands')
    expect(screen.getByRole('link', { name: 'IMDb' })).toHaveAttribute(
      'href',
      'https://www.imdb.com/title/tt0062952/',
    )
    expect(
      screen.getAllByRole('link', { name: 'TMDB' }).map((a) => a.getAttribute('href')),
    ).toEqual(['https://www.themoviedb.org/movie/753', 'https://www.themoviedb.org/'])
    expect(screen.getByRole('img', { name: 'TMDB' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('keeps missing posters usable and rejects malformed saved metadata', () => {
    const { container } = renderMovie({ ...movie, posterPath: null })
    expect(screen.queryByRole('img', { name: 'Faces' })).toBeNull()
    expect(container.querySelector('svg')).toBeTruthy()
    cleanup()
    expect(renderMovie({ ...movie, id: -1 }).container.querySelector('article')).toBeNull()
    expect(moviePosterUrl('//untrusted.example/image.jpg')).toBeUndefined()
  })
  it('omits the movie card from plain text presentations', () => {
    expect(renderMovie(movie, true).container.querySelector('article')).toBeNull()
  })
})
