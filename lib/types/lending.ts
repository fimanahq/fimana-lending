import type { PaymentFrequency, SettingsCurrency } from './shared'

export type LoanApplicationPaymentType = PaymentFrequency
export type LoanCalculationMethod =
  | 'reducing_balance'
  | 'flat_rate'
  | 'interest_only'
  | 'simple_interest'
  | 'fixed_total_interest'
export type PostInterestOnlyMethod = 'bullet' | 'amortizing'
export type SimpleInterestMethod = 'equal_principal' | 'equal_payment'
export type LoanApplicationCutoffPatternCode = '5_20' | '15_month_end'
export type LoanApplicationSource = 'internal' | 'public'
export type LoanStatus = 'pending_disbursement' | 'active' | 'completed' | 'cancelled' | 'defaulted'
export type LoanInstallmentStatus = 'pending' | 'partial' | 'paid'
export type LoanDisbursementMethod = 'cash' | 'bank_transfer' | 'ewallet' | 'check' | 'internal_transfer' | 'general'
export type LoanPaymentMethod = 'cash' | 'bank_transfer' | 'ewallet' | 'internal_offset'
export type LoanPaymentAllocationStatus = 'unallocated' | 'partially_allocated' | 'fully_allocated'
export type LoanPaymentStatus = 'posted' | 'reversed'
export type LoanAdjustmentStatus = 'posted'
export type LoanAdjustmentType =
  | 'payment_adjustment'
  | 'balance_adjustment'
  | 'schedule_adjustment'
  | 'rounding_adjustment'
  | 'referral_adjustment'
  | 'reward_adjustment'
export type LoanRewardType = 'referral' | 'bonus'
export type LoanAdjustmentComponent =
  | 'principal'
  | 'interest'
  | 'penalty'
  | 'fees'
  | 'total'
export type LoanAdjustmentDirection = 'increase' | 'decrease'
export type LoanScheduleRowStatus = 'pending' | 'partial' | 'paid' | 'cancelled'
export type LoanApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'withdrawn'
  | 'expired'
export type LoanApplicationRecordStatus = LoanApplicationStatus | 'pending'
export type InterestMode = 'rules' | 'manual'
export type DashboardReceivableStatus = 'overdue' | 'current' | 'upcoming' | 'paid'
export type LoanReferralStatus = 'none' | 'pending' | 'applied' | 'partially_applied'

export interface AddressDetails {
  line1: string
  line2: string
  city: string
  province: string
  postalCode?: string
}

export interface LoanReferral {
  referrerBorrowerId: string | null
  referrerBorrowerNumber: string
  referrerDisplayName: string
  rewardAmountMinor: number
  appliedAmountMinor: number
  unappliedAmountMinor: number
  appliedAdjustmentId: string | null
  status: LoanReferralStatus
}

export interface LoanInterestRulesConfig {
  thresholdAmount: number
  smallLoanRates: {
    oneGive: number
    twoGives: number
    threePlusGives: number
  }
  largeLoanRates: {
    oneGive: number
    twoGives: number
    threePlusGives: number
  }
}

export interface LoanSchedulePreviewRow {
  sequence: number
  dueDate: string
  beginningBalance: number
  interest: number
  principalPaid: number
  endingBalance: number
  totalPayment: number
}

export interface Borrower {
  id: string
  borrowerNumber: string
  fullName: string
  contactNumber: string
  email: string
  address: string
  addressDetails?: AddressDetails | null
  employmentOrIncomeSource: string
  income: number | null
  notes: string
  status: 'active' | 'inactive' | 'blacklisted'
  hasDefaultedLoan: boolean
  defaultedLoanCount: number
  defaultedPrincipalAmountMinor: number
  createdAt: string
  updatedAt?: string
}

export interface LoanBorrower {
  _id: string
  firstName: string
  lastName: string
  fullName: string
  email?: string
  phone?: string
}

export interface LoanInstallment {
  _id: string
  sequence: number
  dueDate: string
  beginningBalance: number
  interest: number
  principalPaid: number
  endingBalance: number
  totalPayment: number
  status: LoanInstallmentStatus
  paidAt?: string | null
  paidAmount: number
}

export interface LoanRecordBorrower {
  id: string
  borrowerNumber: string
  displayName: string
  mobileNumber: string
  email: string
}

export interface LoanRecordProduct {
  id: string
  code: string
  name: string
  currency: string
  productType: string
  version: number
  matchedPricingRuleId: string | null
}

export interface LoanRecordBalances {
  principalOutstandingAmountMinor: number
  interestOutstandingAmountMinor: number
  penaltyOutstandingAmountMinor: number
  totalOutstandingAmountMinor: number
  principalPaidAmountMinor: number
  interestPaidAmountMinor: number
  penaltyPaidAmountMinor: number
  totalPaidAmountMinor: number
}

export interface LoanOverdueSummary {
  asOfDate: string
  totalAmountMinor: number
  principalAmountMinor: number
  interestAmountMinor: number
  penaltyAmountMinor: number
  unitemizedAmountMinor: number
  oldestUnpaidDueDate: string | null
}

export interface LoanDisbursementDeduction {
  code: string
  description: string
  amountMinor: number
}

export interface LoanDisbursementRecord {
  disbursedAt?: string | null
  releaseAmountMinor: number
  deductions: LoanDisbursementDeduction[]
  totalDeductionsAmountMinor: number
  netReleasedAmountMinor: number
  releaseMethod?: LoanDisbursementMethod | null
  accountId: string | null
  transactionId: string | null
  referenceNo: string
  notes: string
}

export interface LoanScheduleRow {
  id: string
  sequence: number
  dueDate: string
  openingPrincipalBalanceMinor: number
  scheduledPrincipalAmountMinor: number
  scheduledInterestAmountMinor: number
  scheduledPenaltyAmountMinor: number
  scheduledTotalAmountMinor: number
  paidPrincipalAmountMinor: number
  paidInterestAmountMinor: number
  paidPenaltyAmountMinor: number
  paidTotalAmountMinor: number
  outstandingPrincipalAmountMinor: number
  outstandingInterestAmountMinor: number
  outstandingPenaltyAmountMinor: number
  outstandingTotalAmountMinor: number
  closingPrincipalBalanceMinor: number
  status: LoanScheduleRowStatus
  paymentDate?: string | null
  lastAppliedPaymentAt?: string | null
  closedAt?: string | null
}

export interface LoanRecord {
  id: string
  loanNumber: string
  loanApplicationId: string
  borrowerId: string
  loanProductId: string
  borrower: LoanRecordBorrower
  loanProduct: LoanRecordProduct
  status: LoanStatus
  remarks: string
  principalAmountMinor: number
  disbursedAmountMinor: number
  installmentCount: number
  interestRate: number
  paymentFrequency: LoanApplicationPaymentType
  paymentDays: string[]
  firstDueDate: string
  nextDueDate?: string | null
  maturityDate: string
  totalInterestAmountMinor: number
  totalPenaltyAmountMinor: number
  grossProfitAmountMinor?: number
  referralRewardExpenseMinor?: number
  bonusRewardExpenseMinor?: number
  rewardExpenseMinor?: number
  netProfitAmountMinor?: number
  totalProfitAmountMinor: number
  lossAmountMinor: number
  defaultedAt?: string | null
  balances: LoanRecordBalances
  overdue?: LoanOverdueSummary
  disbursement: LoanDisbursementRecord
  referral: LoanReferral
  createdAt: string
  updatedAt?: string | null
  scheduleVersion: number
  schedule?: LoanScheduleRow[]
}

export interface LoanPaymentQueueItem {
  loanId: string
  loanNumber: string
  borrowerId: string
  borrowerNumber: string
  borrowerDisplayName: string
  currency: string
  nextDueDate?: string | null
  totalOutstandingAmountMinor: number
  status: LoanStatus
}

export interface LoanPaymentAllocation {
  loanScheduleId: string
  sequence: number
  principalAmountMinor: number
  interestAmountMinor: number
  penaltyAmountMinor: number
  totalAmountMinor: number
}

export interface LoanPaymentHistory {
  id: string
  loanId: string
  borrowerId: string
  receiptNumber: string
  paymentDate: string
  postedAt: string
  amountMinor: number
  currency: string
  method: LoanPaymentMethod
  referenceNo: string
  notes: string
  accountId: string | null
  transactionId: string | null
  allocationStatus: LoanPaymentAllocationStatus
  allocations: LoanPaymentAllocation[]
  unallocatedAmountMinor: number
  excessProfitAmountMinor: number
  status: LoanPaymentStatus
}

export interface LoanPaymentDetail {
  loan: LoanRecord
  payments: LoanPaymentHistory[]
}

export interface PostLoanPaymentInput {
  paymentDate: string
  amountMinor: number
  method: LoanPaymentMethod
  referenceNo?: string
  notes?: string
  treatExcessAsProfit?: boolean
}

export interface UpdateLoanPaymentInput {
  paymentDate: string
  amountMinor: number
  method: LoanPaymentMethod
  referenceNo?: string
  notes?: string
  includeInTreasury?: boolean
  treatExcessAsProfit?: boolean
}

export interface LoanPaymentPostResponse {
  payment: LoanPaymentHistory
  payments: LoanPaymentHistory[]
  loan: LoanRecord
  updatedScheduleRows: LoanScheduleRow[]
}

export interface LoanAdjustmentAllocation {
  loanScheduleId: string
  sequence: number
  principalAmountMinor: number
  interestAmountMinor: number
  penaltyAmountMinor: number
  totalAmountMinor: number
}

export interface LoanAdjustmentRecord {
  id: string
  loanId: string
  borrowerId: string
  adjustmentDate: string
  postedAt: string
  amountMinor: number
  currency: string
  reason: string
  notes: string
  type: LoanAdjustmentType
  component: LoanAdjustmentComponent
  direction: LoanAdjustmentDirection
  rewardType?: LoanRewardType | null
  rewardKind?: LoanRewardType | null
  isSystemGenerated: boolean
  relatedPaymentId?: string | null
  accountId?: string | null
  transactionId?: string | null
  scheduleRowId?: string | null
  penaltyRateBps?: number | null
  allocations: LoanAdjustmentAllocation[]
  capitalLossAmountMinor: number
  status: LoanAdjustmentStatus
}

export interface LoanAdjustmentDetail {
  loan: LoanRecord
  adjustments: LoanAdjustmentRecord[]
}

export interface PostLoanAdjustmentInput {
  adjustmentDate: string
  amountMinor: number
  reason: string
  notes?: string
  scheduleRowId?: string
  penaltyRateBps?: number
  type?: LoanAdjustmentType
  component: LoanAdjustmentComponent
  direction?: LoanAdjustmentDirection
}

export interface UpdateLoanAdjustmentInput {
  adjustmentDate: string
  amountMinor: number
  reason: string
  notes?: string
  scheduleRowId?: string
  penaltyRateBps?: number
  type?: LoanAdjustmentType
  component: LoanAdjustmentComponent
  direction?: LoanAdjustmentDirection
}

export interface LoanAdjustmentPostResponse {
  adjustment: LoanAdjustmentRecord
  loan: LoanRecord
  updatedScheduleRows: LoanScheduleRow[]
}

export interface Loan {
  _id: string
  userId: string
  contactId: string
  borrower: LoanBorrower | null
  principal: number
  currency: string
  gives: number
  paymentFrequency: PaymentFrequency
  paymentDays: string[]
  firstPaymentDate: string
  interestRate: number
  totalInterest: number
  totalPayment: number
  status: LoanStatus
  notes?: string
  installments: LoanInstallment[]
  createdAt: string
  updatedAt?: string
}

export interface DashboardCutoffReceivableLoan {
  loanId: string
  loanNumber: string
  borrowerId: string
  borrowerDisplayName: string
  borrowerNumber: string
  loanStatus: Extract<LoanStatus, 'active' | 'completed'>
  principalDueMinor: number
  interestDueMinor: number
  penaltyDueMinor: number
  totalReceivableMinor: number
  totalCollectedMinor: number
  remainingMinor: number
  overdueMinor?: number
  firstUnpaidCutoffDate?: string | null
  creditedInstallmentCount?: number
  installmentCount?: number
}

export interface DashboardCutoffReceivable {
  cutoffDate: string
  principalDueMinor: number
  interestDueMinor: number
  penaltyDueMinor: number
  totalReceivableMinor: number
  principalCollectedMinor: number
  interestCollectedMinor: number
  penaltyCollectedMinor: number
  totalCollectedMinor: number
  remainingMinor: number
  borrowerCount: number
  unpaidBorrowerCount: number
  loanCount: number
  status: DashboardReceivableStatus
  loans: DashboardCutoffReceivableLoan[]
}

export interface CollectionsSummaryTotals {
  dueNowMinor: number
  upcomingMinor: number
  overdueMinor: number
  remainingToCollectMinor: number
}

export interface CollectionsDefaultedLoan {
  loanId: string
  loanNumber: string
  borrowerId: string
  borrowerDisplayName: string
  borrowerNumber: string
  defaultedAt: string | null
  writtenOffPrincipalMinor: number
  collectedProfitMinor: number
  netDefaultLossMinor: number
}

export type CollectionsSection = 'current-upcoming' | 'overdue' | 'closed' | 'defaulted'

export interface CollectionsPagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

export interface CollectionsSummary {
  currency: string
  section: CollectionsSection
  sectionCounts: Record<CollectionsSection, number>
  pagination: CollectionsPagination
  currentCutoffDate: string | null
  summary: CollectionsSummaryTotals
  receivableByCutoff: DashboardCutoffReceivable[]
  exceptions: CollectionsDefaultedLoan[]
}

export interface CollectionsOverview {
  currency: string
  currentCutoffDate: string | null
  summary: CollectionsSummaryTotals
  sectionCounts: Record<CollectionsSection, number>
}

export interface CollectionsSectionPage {
  currency: string
  section: CollectionsSection
  pagination: CollectionsPagination | Pick<CollectionsPagination, 'page' | 'limit'>
  cursorPagination?: {
    hasOlder: boolean
    hasNewer: boolean
    olderCursor: string | null
    newerCursor: string | null
  }
  receivableByCutoff: DashboardCutoffReceivable[]
  exceptions: CollectionsDefaultedLoan[]
}

export interface CollectionCutoffDetailResponse {
  currency: string
  cutoff: DashboardCutoffReceivable
}

export interface CurrentCollectionLoan {
  loanId: string
  loanNumber: string
  borrowerId: string
  borrowerDisplayName: string
  borrowerNumber: string
  loanStatus: Extract<LoanStatus, 'active' | 'completed'>
  creditedInstallmentCount: number
  installmentCount: number
  firstUnpaidCutoffDate: string | null
  currentDueMinor: number
  carriedOverdueMinor: number
  totalToCollectMinor: number
}

export interface CurrentCollectionCutoffResponse {
  currency: string
  asOfDate: string
  currentCutoffDate: string | null
  currentDueMinor: number
  carriedOverdueMinor: number
  totalToCollectMinor: number
  borrowerCount: number
  loanCount: number
  pagination: CollectionsPagination
  loans: CurrentCollectionLoan[]
}

export interface DashboardInterestByCutoff {
  cutoffDate: string
  interestDueMinor: number
  interestCollectedMinor: number
  remainingInterestMinor: number
  borrowerCount: number
  loanCount: number
  status: DashboardReceivableStatus
}

export interface DashboardMonthlyProfitSource {
  monthKey: string
  expectedReceivableMinor?: number
  expectedReceivableToDateMinor?: number
  actualReceivableMinor?: number
  interestDueMinor: number
  interestCollectedMinor: number
  penaltyCollectedMinor: number
  excessProfitMinor?: number
  treasuryInterestEarnedMinor?: number
  referralRewardExpenseMinor?: number
  bonusRewardExpenseMinor?: number
  rewardExpenseMinor?: number
  businessExpenseMinor?: number
  totalProfitMinor: number
  netProfitMinor?: number
  principalWriteOffLossMinor?: number
  netProfitAfterWriteOffMinor?: number
  paymentCount: number
}

export interface DashboardMonthlyProfitResponse {
  year: number
  currency: SettingsCurrency
  timezone: string
  rows: DashboardMonthlyProfitSource[]
}

export interface DashboardMonthlyProfitDetailSummary {
  interestDueMinor: number
  interestCollectedMinor: number
  penaltyCollectedMinor: number
  excessProfitMinor: number
  treasuryInterestEarnedMinor: number
  referralRewardExpenseMinor?: number
  bonusRewardExpenseMinor?: number
  rewardExpenseMinor?: number
  businessExpenseMinor?: number
  totalProfitMinor: number
  netProfitMinor?: number
  principalWriteOffLossMinor?: number
  netProfitAfterWriteOffMinor?: number
  paymentCount: number
}

export interface DashboardMonthlyInterestDueLoan {
  loanId: string
  loanNumber: string
  borrowerDisplayName: string
  borrowerNumber: string
  loanStatus: LoanStatus
  cutoffCount: number
  interestDueMinor: number
}

export interface DashboardMonthlyRealizedPayment {
  paymentId: string
  receiptNumber: string
  paymentDate: string
  loanId: string
  loanNumber: string
  borrowerDisplayName: string
  borrowerNumber: string
  loanStatus: LoanStatus
  interestCollectedMinor: number
  penaltyCollectedMinor: number
  excessProfitMinor: number
  totalProfitMinor: number
}

export interface DashboardMonthlyProfitDetailResponse {
  year: number
  month: number
  monthKey: string
  currency: SettingsCurrency
  timezone: string
  summary: DashboardMonthlyProfitDetailSummary
  interestDueLoans: DashboardMonthlyInterestDueLoan[]
  realizedPayments: DashboardMonthlyRealizedPayment[]
}

export interface DashboardMonthlyProfitRow extends DashboardMonthlyProfitSource {
  monthLabel: string
  comparisonExpectedReceivableMinor: number
}

export interface LoanDashboardSummary {
  currency: SettingsCurrency
  startingCapitalMinor: number
  collectedInterestMinor: number
  collectedPenaltyMinor: number
  collectedProfitMinor: number
  collectedExcessProfitMinor: number
  treasuryInterestEarnedMinor: number
  referralRewardExpenseMinor: number
  bonusRewardExpenseMinor: number
  rewardExpenseMinor: number
  businessExpenseMinor: number
  netCollectedProfitMinor: number
  netTotalProjectedProfitMinor: number
  netCollectedProfitVsCapitalBps: number
  netProjectedProfitVsCapitalBps: number
  currentContributedCapitalMinor: number
  capitalDepositsMinor: number
  capitalWithdrawalsMinor: number
  netCapitalMovementMinor: number
  activeCollectedInterestMinor: number
  activeCollectedPenaltyMinor: number
  activeCollectedProfitMinor: number
  collectedProfitVsCapitalBps: number
  projectedProfitVsCapitalBps: number
  currentCapitalBasisMinor: number
  principalWriteOffLossMinor: number
  cashOnHandMinor: number
  calculatedCashOnHandMinor: number
  treasuryCashOnHandMinor: number | null
  cashReconciliationDifferenceMinor: number | null
  cashReconciliationStatus: 'balanced' | 'variance' | 'treasury_unconfigured'
  projectedNetWorthMinor: number
  historicalUnallocatedAmountMinor: number
  historicalUnallocatedPaymentCount: number
  outstandingPrincipalMinor: number
  moneyWithBorrowersMinor: number
  defaultedLoanCount: number
  writtenOffPrincipalMinor: number
  defaultedCollectedProfitMinor: number
  netDefaultLossMinor: number
  nextCutoffReceivableMinor: number
  overdueReceivableMinor: number
  overduePrincipalMinor: number
  overdueInterestMinor: number
  overduePenaltyMinor: number
  overdueLoanCount: number
  overdueBorrowerCount: number
  oldestUnpaidDueDate: string | null
  remainingProjectedInterestMinor: number
  outstandingPenaltyMinor: number
  remainingProjectedProfitMinor: number
  totalProjectedInterestMinor: number
  totalPenaltyMinor: number
  totalProjectedProfitMinor: number
  ownerLoanInterestExcluded: boolean
  ownerLoanInterestExcludedAmountMinor: number
  profitOutlookCollectedInterestMinor: number
  profitOutlookCollectedPenaltyMinor: number
  profitOutlookCollectedProfitMinor: number
  profitOutlookRemainingProjectedInterestMinor: number
  profitOutlookOutstandingPenaltyMinor: number
  profitOutlookRemainingProjectedProfitMinor: number
  profitOutlookTotalProjectedInterestMinor: number
  profitOutlookTotalPenaltyMinor: number
  profitOutlookTotalProjectedProfitMinor: number
  profitOutlookReferralRewardExpenseMinor: number
  profitOutlookBonusRewardExpenseMinor: number
  profitOutlookRewardExpenseMinor: number
  profitOutlookBusinessExpenseMinor: number
  profitOutlookNetCollectedProfitMinor: number
  profitOutlookNetTotalProjectedProfitMinor: number
  profitOutlookNetCollectedProfitVsCapitalBps: number
  profitOutlookNetProjectedProfitVsCapitalBps: number
  profitOutlookCollectedProfitVsCapitalBps: number
  profitOutlookProjectedProfitVsCapitalBps: number
  activeLoanCount: number
  currentCutoffReceivable: DashboardCutoffReceivable | null
  receivableByCutoff: DashboardCutoffReceivable[]
  interestByCutoff: DashboardInterestByCutoff[]
}

export interface DashboardKpis {
  currency: SettingsCurrency
  startingCapitalMinor: number
  currentCapitalBasisMinor: number
  currentContributedCapitalMinor: number
  capitalDepositsMinor: number
  capitalWithdrawalsMinor: number
  netCapitalMovementMinor: number
  collectedProfitMinor: number
  netCollectedProfitMinor: number
  rewardExpenseMinor: number
  businessExpenseMinor: number
  writtenOffPrincipalMinor: number
  principalWriteOffLossMinor: number
  cashOnHandMinor: number
  calculatedCashOnHandMinor: number
  treasuryCashOnHandMinor: number | null
  cashReconciliationDifferenceMinor: number | null
  cashReconciliationStatus: 'balanced' | 'variance' | 'treasury_unconfigured'
  moneyWithBorrowersMinor: number
  activeLoanCount: number
  nextCutoffReceivableMinor: number
  currentCutoffDate: string | null
  overdueReceivableMinor: number
  oldestUnpaidDueDate: string | null
  projectedNetWorthMinor: number
  netProjectedProfitVsCapitalBps: number
  historicalUnallocatedAmountMinor: number
  historicalUnallocatedPaymentCount: number
  outstandingPrincipalMinor: number
  remainingProjectedProfitMinor: number
}

export interface DashboardKpiResponse extends DashboardKpis {
  viewerUserId: string
}

export interface LoanApplication {
  id: string
  applicationNumber?: string
  borrowerId?: string
  loanProductId?: string | null
  borrower?: LoanApplicationBorrower
  loanProduct?: LoanApplicationProductSnapshot | null
  loanAmountMinor?: number
  numberOfCutoffs?: number
  startDate?: string
  paymentType?: LoanApplicationPaymentType
  cutoffPatternCode?: LoanApplicationCutoffPatternCode | null
  purpose?: string
  addressSnapshot?: AddressDetails | null
  source?: LoanApplicationSource
  computedPreviewSnapshot?: LoanApplicationComputedPreviewSnapshot | null
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  principal?: number
  gives?: number
  paymentFrequency?: PaymentFrequency
  paymentDays: string[]
  firstPaymentDate?: string
  interestRate?: number | null
  calculationMethod?: LoanCalculationMethod | string | null
  interestOnlyPeriod?: number | null
  postInterestOnlyMethod?: PostInterestOnlyMethod | string | null
  simpleInterestMethod?: SimpleInterestMethod | string | null
  notes?: string
  status: LoanApplicationRecordStatus
  previewSnapshot?: LoanApplicationPreviewSnapshot | null
  decisionNotes?: string | null
  approvalNotes?: string
  rejectionReason?: string
  reviewerRemarks?: string
  referral?: LoanReferral
  createdAt: string
  updatedAt?: string
  submittedAt?: string | null
  reviewedAt?: string | null
  reviewedBy?: string | null
  contactId?: string | null
  loanId?: string | null
}

export interface DashboardRecentApplication extends Pick<LoanApplication, 'id' | 'paymentDays' | 'status' | 'createdAt'> {
  borrower?: { displayName: string }
  paymentType?: LoanApplicationPaymentType
  paymentFrequency?: PaymentFrequency
  loanAmountMinor?: number
  principal?: number
  loanProduct?: { currency: string } | null
  firstName?: string
  lastName?: string
}

export interface DashboardApplicationOverview {
  pendingReviewCount: number
  recentApplications: DashboardRecentApplication[]
}

export interface LoanApplicationBorrower {
  id: string
  borrowerNumber: string
  displayName: string
  mobileNumber: string
  email: string
  income?: number | null
  addressDetails?: AddressDetails | null
}

export interface LoanApplicationProductSnapshot {
  id: string
  code: string
  name: string
  currency: string
  productType: string
  version: number
  matchedPricingRuleId: string | null
}

export interface LoanApplicationComputedPreviewInstallment {
  sequence: number
  dueDate: string
  principalAmountMinor: number
  interestAmountMinor: number
  totalAmountMinor: number
  closingPrincipalBalanceMinor: number
}

export interface LoanApplicationComputedPreviewSnapshot {
  currency: string
  principalAmountMinor: number
  processingFeeAmountMinor: number
  netDisbursementAmountMinor: number
  totalPrincipalAmountMinor: number
  totalInterestAmountMinor: number
  totalPaymentAmountMinor: number
  installmentCount: number
  frequency: LoanApplicationPaymentType
  paymentDays: string[]
  firstDueDate: string
  maturityDate: string
  interestRate?: number | null
  interestConfig: {
    method: string
    rateBps: number
    ratePeriod: string
    roundingMode: string
    interestOnlyPeriod?: number | null
    postInterestOnlyMethod?: string | null
    simpleInterestMethod?: string | null
  }
  processingFeeConfig: {
    mode: string
    fixedAmountMinor?: number | null
    rateBps?: number | null
    deductFromDisbursement: boolean
  }
  cutoffPatternCode: LoanApplicationCutoffPatternCode | null
  matchedPricingRuleId: string
  generatedAt: string
  installments: LoanApplicationComputedPreviewInstallment[]
}

export interface LoanApplicationDraftInput {
  borrowerId: string
  addressDetails?: AddressDetails | null
  loanProductId?: string
  loanAmountMinor: number
  numberOfCutoffs: number
  startDate: string
  paymentType: LoanApplicationPaymentType
  paymentDays: string[]
  cutoffPatternCode?: LoanApplicationCutoffPatternCode | null
  interestRate?: number | null
  calculationMethod?: LoanCalculationMethod
  interestOnlyPeriod?: number | null
  postInterestOnlyMethod?: PostInterestOnlyMethod | null
  simpleInterestMethod?: SimpleInterestMethod | null
  purpose?: string
}

export interface LoanApplicationPreviewSnapshot {
  currency?: string
  principal: number
  gives: number
  paymentFrequency: PaymentFrequency
  paymentDays: string[]
  firstPaymentDate: string
  interestRate?: number
  calculationMethod?: LoanCalculationMethod | string | null
  interestOnlyPeriod?: number | null
  postInterestOnlyMethod?: PostInterestOnlyMethod | string | null
  simpleInterestMethod?: SimpleInterestMethod | string | null
  totalInterest?: number
  totalPayment?: number
  schedule?: LoanSchedulePreviewRow[]
  createdAt?: string
}
