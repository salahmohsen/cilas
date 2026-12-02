import { redirect } from 'next/navigation'

import { INBOX_PATH } from '@/lib/reviewed-collections'

type Props = { params: Promise<{ locale: string }> }

/** To review is part of the Inbox: old links and bookmarks go there. */
export default async function ReviewRoute({ params }: Props) {
  redirect(`/${(await params).locale}${INBOX_PATH}`)
}
