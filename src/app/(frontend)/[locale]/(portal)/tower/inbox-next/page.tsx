import { redirect } from 'next/navigation'

import { INBOX_PATH, inboxLinkOf } from '@/lib/reviewed-collections'

type Props = {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** The preview address of the Inbox. It keeps the item that is open. */
export default async function InboxNextRoute({ params, searchParams }: Props) {
  const [{ locale }, { item }] = await Promise.all([params, searchParams])
  const [collection, id] = typeof item === 'string' ? item.split(':') : []
  redirect(`/${locale}${collection ? inboxLinkOf(collection, id ?? '') : INBOX_PATH}`)
}
