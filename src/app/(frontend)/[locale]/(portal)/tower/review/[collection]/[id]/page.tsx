import { redirect } from 'next/navigation'

import { inboxLinkOf } from '@/lib/reviewed-collections'

type Props = { params: Promise<{ locale: string; collection: string; id: string }> }

/** An old review link, as emails and notifications hold it, opens the item in the Inbox. */
export default async function ReviewItemRoute({ params }: Props) {
  const { locale, collection, id } = await params
  redirect(`/${locale}${inboxLinkOf(collection, id)}`)
}
