import { TreasuryWorkspace } from '@/components/treasury/treasury-workspace'
import { HistoricalExcessReview } from '@/components/treasury/historical-excess-review'
import { TreasuryForecastWorkspace } from '@/components/treasury/treasury-forecast-workspace'

export function TreasuryModulePage() {
  return <TreasuryWorkspace />
}

export function TreasuryForecastPage() {
  return <TreasuryForecastWorkspace />
}

export function HistoricalExcessReviewPage() {
  return <HistoricalExcessReview />
}
