export type ForecastAvailability = 'ready' | 'treasury_unconfigured' | 'no_upcoming_cutoff' | 'currency_mismatch'
export type RenewalReviewSignal = 'consider_renewal' | 'review_carefully' | 'do_not_recommend_yet'

export interface CollectionHistory {
  currency: string
  asOfDate: string
  limited: boolean
  excludedCutoffs: number
  cutoffCount: number
  installmentCount: number
  from: string | null
  through: string | null
  dueMinor: number | null
  collectedMinor: number | null
  suggestedRateBps: number | null
}

export interface ForecastAssumptions {
  collectionRateBps: number
  overdueRecoveryRateBps: number
  treasuryCreditShareBps: number
  reserveMinor: number
}

export interface ForecastScenarioItem {
  kind: 'planned_inflow' | 'planned_expense' | 'approved_disbursement' | 'proposed_renewal'
  referenceId: string | null
  description: string
  plannedDate: string
  amountMinor: number
  includedByCutoff: boolean
  timingNote: string | null
}

export interface TreasuryCutoffForecast {
  availability: ForecastAvailability
  generatedAt: string
  asOfDate: string
  cutoffOptions: string[]
  timeline?: Array<{ cutoffDate: string; projectedTreasuryCashMinor: number; reserveShortfallMinor: number }>
  cutoffDate: string | null
  currency: string
  treasuryCurrency: string | null
  assumptions: ForecastAssumptions
  amounts: {
    treasuryCashNowMinor: number | null
    currentCutoffOutstandingMinor: number
    carriedOverdueOutstandingMinor: number
    currentCutoffTreasuryReceiptsMinor: number
    overdueTreasuryReceiptsMinor: number
    plannedOtherInflowsMinor: number
    plannedExpensesMinor: number
    selectedApprovedDisbursementsMinor: number
    proposedRenewalDisbursementsMinor: number
    projectedTreasuryCashMinor: number | null
    cashAvailableAboveReserveMinor: number | null
    reserveShortfallMinor: number | null
  }
  demand?: {
    additionalCount: number
    estimatedMinor: number
    totalRenewalMinor: number
    stressCashMinor: number
    stressRequiredMinor: number
  }
  scenarioItems: ForecastScenarioItem[]
}

export interface RenewalCandidate {
  loanId: string
  loanNumber: string
  loanStatus: 'active' | 'completed'
  maturityDate: string
  completedAt: string | null
  recordedNetReleaseMinor?: number | null
  currentOutstandingMinor: number
  borrowerId: string
  borrowerNumber: string
  borrowerDisplayName: string
  borrowerStatus: 'active' | 'inactive' | 'blacklisted' | null
  reviewSignal: RenewalReviewSignal
  reviewReasons: string[]
  evidence: {
    activeLoanCount: number
    otherCurrencyActiveLoanCount: number
    activeOutstandingMinor: number
    completedLoanCount: number
    defaultedLoanCount: number
    paidInstallmentCount: number
    onTimePaidInstallmentCount: number
    latePaidInstallmentCount: number
    unknownTimingPaidInstallmentCount: number
    overdueInstallmentCount: number
    overdueAmountMinor: number
    reportedMonthlyIncomeMinor: number | null
    affordabilityAssessed: false
  }
}

export interface RenewalCandidatesPage {
  currency: string
  generatedAt: string
  asOfDate: string
  referenceCutoffDate: string | null
  windowDays: number
  pagination: { page: number; limit: number; total: number; totalPages: number }
  candidates: RenewalCandidate[]
}

export interface TreasuryCutoffPreviewInput extends ForecastAssumptions {
  throughCutoff?: string
  renewalCount: number
  typicalNetMinor: number
  cutoffOffsetMinor: number
  overdueOffsetMinor: number
  cutoffDate: string
  currency: string
  plannedMovements: Array<{ direction: 'inflow' | 'expense'; amountMinor: number; plannedDate: string; description: string }>
  approvedDisbursements: Array<{ loanId: string; plannedDate: string }>
  renewals: Array<{ sourceLoanId: string; useRecordedNet?: boolean; amountMinor: number; plannedDate: string }>
}
