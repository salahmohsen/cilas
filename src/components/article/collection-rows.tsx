import { Link } from '@/i18n/navigation'
import { localDigits } from '@/lib/digits'

export type CollectionCardItem = { id: number; title: string; authors: string; href: string }

/**
 * A collection's articles as ruled rows: a number box, then the title and
 * its authors. On phones, the Card stack block draws its articles so.
 */
export function CollectionRows({ items, locale }: { items: CollectionCardItem[]; locale: string }) {
  return (
    <ol className="collection-card-list">
      {items.map((item, i) => (
        <li key={item.id}>
          <Link className="collection-card-item" href={item.href}>
            <span aria-hidden className="collection-card-number">
              {localDigits(String(i + 1).padStart(2, '0'), locale)}
            </span>
            <span className="collection-card-text">
              <span className="collection-card-item-title" dir="auto">
                {item.title}
              </span>
              {item.authors && (
                <span className="collection-card-authors" dir="auto">
                  {item.authors}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  )
}
