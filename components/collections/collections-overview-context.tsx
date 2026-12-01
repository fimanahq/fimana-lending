'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import type { CollectionsOverview } from '@/lib/types/lending'

type SectionCounts = CollectionsOverview['sectionCounts']

const CollectionsOverviewContext = createContext<{
  sectionCounts: SectionCounts | null
  setSectionCounts: (counts: SectionCounts) => void
} | null>(null)

export function CollectionsOverviewProvider({ children }: { children: React.ReactNode }) {
  const [sectionCounts, setSectionCounts] = useState<SectionCounts | null>(null)
  return (
    <CollectionsOverviewContext.Provider value={{ sectionCounts, setSectionCounts }}>
      {children}
    </CollectionsOverviewContext.Provider>
  )
}

export function CollectionsOverviewCounts({ counts }: { counts: SectionCounts }) {
  const setSectionCounts = useContext(CollectionsOverviewContext)?.setSectionCounts
  useEffect(() => {
    setSectionCounts?.(counts)
  }, [setSectionCounts, counts])
  return null
}

export function useCollectionsSectionCounts() {
  return useContext(CollectionsOverviewContext)?.sectionCounts ?? null
}
