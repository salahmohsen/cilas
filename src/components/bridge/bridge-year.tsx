import { getContactEmail } from '@/api/contact.api'
import { type BridgeYear } from '@/api/programmes.api'
import { BridgeYearPage } from '@/components/bridge/bridge-year-page'
import { ResolvedRichTextField as RichTextField } from '@/components/resolved-rich-text-field'
import { richTextHasContent } from '@/lib/rich-text-content'

/**
 * A Bridge year's page (`BridgeYearPage`), with its rich text resolved and the
 * institute's email for the share bar. `years` lists the years with something
 * to show, latest first.
 */
export async function BridgeYearView({
  year,
  current,
  years,
  preview = false,
}: {
  year: BridgeYear
  current: boolean
  years: ReadonlyArray<{ slug: string; title: string }>
  preview?: boolean
}) {
  const { overview, requirements } = year.programme
  // A failed read leaves the mail unaddressed.
  const email = await getContactEmail()
  return (
    <BridgeYearPage
      current={current}
      email={email}
      overview={
        richTextHasContent(overview) ? (
          <RichTextField className="article-prose pub-course-prose" data={overview!} />
        ) : null
      }
      preview={preview}
      requirements={
        richTextHasContent(requirements) ? (
          <RichTextField className="grid gap-2 [&_p]:m-0" data={requirements!} />
        ) : null
      }
      year={year}
      years={years}
    />
  )
}
