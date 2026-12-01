import { redirect } from 'next/navigation'
import { CollectionsWorkspace } from '@/components/collections/collections-workspace'
import { parseCollectionSection } from '@/components/collections/collections-data'
import { authorizedBackendRequestWithCurrentAccess } from '@/lib/server/backend'
import type { CollectionsSectionPage, CurrentCollectionCutoffResponse } from '@/lib/types/lending'

export default async function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ currency?: string; page?: string; section?: string; cursor?: string; direction?: string }>
}) {
  const { currency, page, section, cursor, direction } = await searchParams
  const initialSection = parseCollectionSection(section ?? null)
  const requestedPage = Number(page)
  const initialPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1

  if (currency !== undefined) {
    const cleanQuery = new URLSearchParams({ section: initialSection })
    if (initialPage > 1) cleanQuery.set('page', String(initialPage))
    if (initialSection === 'closed' && cursor) {
      cleanQuery.set('cursor', cursor)
      if (direction === 'newer') cleanQuery.set('direction', 'newer')
    }
    redirect(`/collections?${cleanQuery.toString()}`)
  }

  try {
    if (initialSection === 'current-cutoff') {
      const currentQuery = new URLSearchParams({ page: String(initialPage), itemsPerPage: '20' })
      const currentCollection = await authorizedBackendRequestWithCurrentAccess<CurrentCollectionCutoffResponse>(
        `/loans/collections-summary/current-cutoff?${currentQuery.toString()}`,
      )
      return (
        <CollectionsWorkspace
          data={null}
          currentCollection={currentCollection}
          initialPage={initialPage}
          initialSection={initialSection}
          showSummaryCards={false}
        />
      )
    }

    const apiQuery = new URLSearchParams({ section: initialSection, page: String(initialPage), itemsPerPage: '20' })
    if (initialSection === 'closed' && cursor) {
      apiQuery.set('cursor', cursor)
      if (direction === 'newer') apiQuery.set('direction', 'newer')
    }
    const data = await authorizedBackendRequestWithCurrentAccess<CollectionsSectionPage>(
      `/loans/collections-sections?${apiQuery.toString()}`,
    )
    return (
      <CollectionsWorkspace
        data={data}
        initialCursor={initialSection === 'closed' ? cursor : undefined}
        initialDirection={direction === 'newer' ? 'newer' : 'older'}
        initialPage={initialPage}
        initialSection={initialSection}
        showSummaryCards={false}
      />
    )
  } catch (error) {
    return (
      <CollectionsWorkspace
        data={null}
        initialCursor={initialSection === 'closed' ? cursor : undefined}
        initialDirection={direction === 'newer' ? 'newer' : 'older'}
        error={initialSection === 'current-cutoff' ? undefined : error instanceof Error ? error.message : 'Collections data is unavailable.'}
        currentCollectionError={initialSection === 'current-cutoff' ? error instanceof Error ? error.message : 'Current cutoff data is unavailable.' : undefined}
        initialPage={initialPage}
        initialSection={initialSection}
        showSummaryCards={false}
      />
    )
  }
}
