import { redirect } from 'next/navigation'
import { CollectionCutoffDetail } from '@/components/collections/collection-cutoff-detail'
import { parseCollectionSection } from '@/components/collections/collections-data'
import { authorizedBackendRequestWithCurrentAccess } from '@/lib/server/backend'
import type { CollectionCutoffDetailResponse } from '@/lib/types/lending'

export default async function CollectionCutoffPage({
  params,
  searchParams,
}: {
  params: Promise<{ cutoffDate: string }>
  searchParams: Promise<{ currency?: string; page?: string; section?: string; cursor?: string; direction?: string }>
}) {
  const [{ cutoffDate }, query] = await Promise.all([params, searchParams])
  const section = parseCollectionSection(query.section ?? null)
  const requestedPage = Number(query.page)
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 1 ? requestedPage : 1
  const returnQuery = new URLSearchParams({ section })
  if (page > 1) returnQuery.set('page', String(page))
  if (section === 'closed' && query.cursor) {
    returnQuery.set('cursor', query.cursor)
    if (query.direction === 'newer') returnQuery.set('direction', 'newer')
  }
  const returnPath = `/collections?${returnQuery.toString()}`
  const detailQuery = new URLSearchParams(returnQuery)
  const detailPath = `/collections/${encodeURIComponent(cutoffDate)}?${detailQuery.toString()}`

  if (query.currency !== undefined) redirect(detailPath)

  try {
    const endpoint = `/loans/collections-summary/cutoffs/${encodeURIComponent(cutoffDate)}`
    const data = await authorizedBackendRequestWithCurrentAccess<CollectionCutoffDetailResponse>(endpoint)
    return (
      <CollectionCutoffDetail
        currency={data.currency}
        cutoff={data.cutoff}
        detailPath={detailPath}
        returnPath={returnPath}
      />
    )
  } catch (error) {
    return (
      <CollectionCutoffDetail
        currency="PHP"
        cutoff={null}
        detailPath={detailPath}
        error={error instanceof Error ? error.message : 'Cutoff detail is unavailable.'}
        returnPath={returnPath}
      />
    )
  }
}
