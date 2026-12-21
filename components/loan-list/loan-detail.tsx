'use client'

import { LoadingAnnouncement } from '@/components/shared/loading-announcement'
import { useEffect, useState } from 'react'
import { CheckCircle2, X } from 'lucide-react'
import { EditIcon, DeleteIcon, PenaltyIcon } from '@/components/shared/table-icons'
import { LoanAdjustmentDialog, LoanPaymentDialog } from '@/components/payments'
import {
  Button,
  Card,
  ConfirmationDialog,
  DataTable,
  Dialog,
  EmptyState,
  ErrorBanner,
  ErrorState,
  Input,
  LoadingState,
  ProtectedLink as Link,
  SearchableSelect,
  Select,
  Switch,
  TableShell,
  Textarea,
  useToast,
} from '@/components/shared'
import { formatCurrency, formatDate, formatPaymentDay } from '@/lib/format'
import type { LoanDetailBackNavigation } from '@/lib/loan-navigation'
import { getStatusClassName } from '@/lib/status'
import type { LoanAdjustmentComponent, LoanAdjustmentRecord, LoanPaymentHistory, LoanPaymentMethod, LoanRecord, LoanRewardType, LoanScheduleRow } from '@/lib/types/lending'
import { getSettings } from '@/services'
import { getLoan, postLoanReward, updateLoan } from '@/services/loans'
import {
  deleteLoanAdjustment,
  deleteLoanPayment,
  getLoanAdjustmentDetail,
  getLoanPaymentDetail,
  postLoanAdjustment,
  updateLoanAdjustment,
  updateLoanPayment,
} from '@/services/payments'
import styles from './loan-list.module.css'

interface LoanDetailProps {
  loanId: string
  backNavigation: LoanDetailBackNavigation
}

const PAYMENT_TOLERANCE_MINOR = 500
const DEFAULT_PENALTY_REASON = 'Manual penalty'

function formatMinorCurrency(value: number, currency: string) {
  return formatCurrency(value / 100, currency)
}

function formatPercentage(value: number) {
  return `${value.toFixed(2)}%`
}

function formatLoanStatus(status: LoanRecord['status']) {
  return status.split('_').map((part) => part[0]?.toUpperCase() + part.slice(1)).join(' ')
}

function formatReleaseMethod(method?: LoanRecord['disbursement']['releaseMethod']) {
  if (!method) {
    return 'Not recorded'
  }

  return method
    .split('_')
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(' ')
}

function formatPaymentMethod(value: string) {
  return value
    .split('_')
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(' ')
}

function formatLoanNextDue(loan: LoanRecord) {
  if (loan.status === 'completed') {
    return 'Completed'
  }

  if (loan.status === 'defaulted') {
    return 'Defaulted'
  }

  if (loan.nextDueDate) {
    return formatDate(loan.nextDueDate)
  }

  return 'Not scheduled'
}

function getPaymentStatusClassName(status: LoanPaymentHistory['status']) {
  return status === 'posted' ? 'status-active' : 'status-cancelled'
}

function getAdjustmentStatusClassName(status: LoanAdjustmentRecord['status']) {
  return status === 'posted' ? 'status-active' : 'status-cancelled'
}

const adjustmentTypeLabels: Record<LoanAdjustmentRecord['type'], string> = {
  payment_adjustment: 'Payment adjustment',
  balance_adjustment: 'Balance adjustment',
  schedule_adjustment: 'Schedule adjustment',
  rounding_adjustment: 'Rounding adjustment',
  referral_adjustment: 'Referral adjustment',
  reward_adjustment: 'Reward expense',
}

const adjustmentReasonLabels: Record<string, string> = {
  rounding_shortage_write_off: 'Rounding shortage write-off',
  rounding_overpayment_income: 'Rounding overpayment income',
  referral_reward: 'Referral reward',
  bonus_reward: 'Bonus reward',
}

const rewardTypeLabels: Record<LoanRewardType, string> = {
  referral: 'Referral reward expense',
  bonus: 'Bonus reward expense',
}

function getAdjustmentTypeLabel(adjustment: LoanAdjustmentRecord) {
  if (adjustment.type === 'reward_adjustment') {
    const rewardType = adjustment.rewardType ?? adjustment.rewardKind ?? null
    return rewardType ? rewardTypeLabels[rewardType] : 'Reward expense'
  }

  if (adjustment.type === 'referral_adjustment') {
    return 'Referral interest waiver'
  }

  return adjustmentTypeLabels[adjustment.type]
}

function formatAdjustmentMeta(adjustment: LoanAdjustmentRecord) {
  const component = adjustment.component[0]?.toUpperCase() + adjustment.component.slice(1)
  return `${getAdjustmentTypeLabel(adjustment)} · ${component} ${adjustment.direction}${adjustment.isSystemGenerated ? ' · System' : ''}`
}

function toAmountMinor(amount: string) {
  const parsed = Number(amount)
  if (!Number.isFinite(parsed)) {
    return null
  }

  return Math.round(parsed * 100)
}

function toPercentageRateBps(rateBps: number) {
  return `${(rateBps / 100).toFixed(2)}%`
}

function toPenaltyRateBps(rate: string) {
  const parsed = Number(rate)
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null
  }

  return Math.round(parsed * 100)
}

function getPaymentAllocatedAmountMinor(payment: LoanPaymentHistory) {
  return payment.allocations.reduce((sum, allocation) => sum + allocation.totalAmountMinor, 0)
}

const paymentMethodOptions: Array<{ value: LoanPaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'ewallet', label: 'E-wallet' },
  { value: 'internal_offset', label: 'Internal offset' },
]

export function LoanDetail({ loanId, backNavigation }: LoanDetailProps) {
  const { dismiss, loading: showLoading, update } = useToast()
  const [loan, setLoan] = useState<LoanRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [adjustmentDialogOpen, setAdjustmentDialogOpen] = useState(false)
  const [payments, setPayments] = useState<LoanPaymentHistory[]>([])
  const [adjustments, setAdjustments] = useState<LoanAdjustmentRecord[]>([])
  const [defaultPenaltyRateBps, setDefaultPenaltyRateBps] = useState(0)
  const [selectedPayment, setSelectedPayment] = useState<LoanPaymentHistory | null>(null)
  const [selectedAdjustment, setSelectedAdjustment] = useState<LoanAdjustmentRecord | null>(null)
  const [selectedPenaltyRow, setSelectedPenaltyRow] = useState<LoanScheduleRow | null>(null)
  const [deletePaymentId, setDeletePaymentId] = useState('')
  const [deleteAdjustmentId, setDeleteAdjustmentId] = useState('')
  const [statusAction, setStatusAction] = useState<'default' | 'reopen' | null>(null)
  const [deletingPayment, setDeletingPayment] = useState(false)
  const [deletingAdjustment, setDeletingAdjustment] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [paymentDate, setPaymentDate] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<LoanPaymentMethod>('cash')
  const [paymentReference, setPaymentReference] = useState('')
  const [paymentNotes, setPaymentNotes] = useState('')
  const [paymentIncludeInTreasury, setPaymentIncludeInTreasury] = useState(true)
  const [paymentConfirmExcessProfit, setPaymentConfirmExcessProfit] = useState(false)
  const [adjustmentDate, setAdjustmentDate] = useState('')
  const [adjustmentAmount, setAdjustmentAmount] = useState('')
  const [adjustmentReason, setAdjustmentReason] = useState('')
  const [adjustmentComponent, setAdjustmentComponent] = useState<LoanAdjustmentComponent>('interest')
  const [penaltyRate, setPenaltyRate] = useState('')
  const [penaltyAmount, setPenaltyAmount] = useState('')
  const [penaltyReason, setPenaltyReason] = useState('')
  const [penaltyNotes, setPenaltyNotes] = useState('')
  const [submittingPaymentEdit, setSubmittingPaymentEdit] = useState(false)
  const [submittingAdjustmentEdit, setSubmittingAdjustmentEdit] = useState(false)
  const [submittingPenalty, setSubmittingPenalty] = useState(false)
  const [paymentActionError, setPaymentActionError] = useState('')
  const [adjustmentActionError, setAdjustmentActionError] = useState('')
  const [statusActionError, setStatusActionError] = useState('')
  const [penaltyActionError, setPenaltyActionError] = useState('')
  const [remarksDraft, setRemarksDraft] = useState('')
  const [editingRemarks, setEditingRemarks] = useState(false)
  const [savingRemarks, setSavingRemarks] = useState(false)
  const [remarksActionError, setRemarksActionError] = useState('')
  const [rewardDialogOpen, setRewardDialogOpen] = useState(false)
  const [rewardType, setRewardType] = useState<LoanRewardType>('referral')
  const [rewardAmount, setRewardAmount] = useState('')
  const [rewardNotes, setRewardNotes] = useState('')
  const [submittingReward, setSubmittingReward] = useState(false)
  const [rewardActionError, setRewardActionError] = useState('')

  useEffect(() => {
    const loadLoan = async () => {
      setLoading(true)
      setError('')

      try {
        const [loanRecord, paymentDetail, adjustmentDetail, settings] = await Promise.all([
          getLoan(loanId),
          getLoanPaymentDetail(loanId),
          getLoanAdjustmentDetail(loanId),
          getSettings(),
        ])
        setLoan(loanRecord)
        setRemarksDraft(loanRecord.remarks ?? '')
        setPayments(paymentDetail.payments)
        setAdjustments(adjustmentDetail.adjustments)
        setDefaultPenaltyRateBps(settings.defaultPenaltyRateBps ?? 0)
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : 'Unable to load loan')
      } finally {
        setLoading(false)
      }
    }

    void loadLoan()
  }, [loanId])

  if (loading && loan?.id !== loanId) {
    return <LoadingState title="Loading loan" description="Fetching the loan record." />
  }

  if (error && loan?.id !== loanId) {
    return (
      <ErrorState
        title="Unable to load loan"
        description={error}
        action={<Link href={backNavigation.href} replace className="button-secondary">{backNavigation.label}</Link>}
      />
    )
  }

  if (loan?.id !== loanId) {
    return (
      <EmptyState
        title="Loan not found"
        description="The loan record could not be found."
        action={<Link href={backNavigation.href} replace className="button-secondary">{backNavigation.label}</Link>}
      />
    )
  }

  const currency = loan.loanProduct.currency || 'PHP'
  const schedule = loan.schedule ?? []
  const grossProfitAmountMinor = loan.grossProfitAmountMinor ?? loan.totalProfitAmountMinor ?? loan.totalInterestAmountMinor
  const referralRewardExpenseMinor = loan.referralRewardExpenseMinor ?? 0
  const bonusRewardExpenseMinor = loan.bonusRewardExpenseMinor ?? 0
  const rewardExpenseMinor = loan.rewardExpenseMinor ?? referralRewardExpenseMinor + bonusRewardExpenseMinor
  const overallProfitAmountMinor = loan.netProfitAmountMinor ?? grossProfitAmountMinor - rewardExpenseMinor
  const defaultLossAmountMinor = loan.lossAmountMinor ?? 0
  const defaultCollectedProfitMinor = loan.balances.interestPaidAmountMinor + (loan.balances.penaltyPaidAmountMinor ?? 0)
  const netDefaultLossMinor = Math.max(0, defaultLossAmountMinor - defaultCollectedProfitMinor)
  const overallProfitPercentage = loan.principalAmountMinor > 0
    ? (overallProfitAmountMinor / loan.principalAmountMinor) * 100
    : 0
  const canPostPayment = loan.status === 'active' && loan.balances.totalOutstandingAmountMinor > 0
  const canOpenLoanAdjustment = loan.status === 'active' || loan.status === 'completed'
  const canMarkAsDefaulted = loan.status === 'active' && loan.balances.principalOutstandingAmountMinor > 0
  const canReopenLoan = loan.status === 'defaulted'
  const editPaymentAmountMinor = toAmountMinor(paymentAmount)
  const selectedPaymentAllocatedAmountMinor = selectedPayment ? getPaymentAllocatedAmountMinor(selectedPayment) : 0
  const selectedPaymentRoundingIncomeMinor = selectedPayment
    ? adjustments
      .filter((adjustment) =>
        adjustment.relatedPaymentId === selectedPayment.id
        && adjustment.type === 'rounding_adjustment'
        && adjustment.direction === 'increase'
        && adjustment.reason === 'rounding_overpayment_income',
      )
      .reduce((sum, adjustment) => sum + adjustment.amountMinor, 0)
    : 0
  const editPaymentEffectiveRemainingBalanceMinor = selectedPayment
    ? loan.balances.totalOutstandingAmountMinor
      + selectedPaymentAllocatedAmountMinor
      + selectedPayment.unallocatedAmountMinor
      - selectedPaymentRoundingIncomeMinor
    : 0
  const editPaymentOverpaymentMinor = editPaymentAmountMinor && selectedPayment
    ? editPaymentAmountMinor - editPaymentEffectiveRemainingBalanceMinor
    : 0
  const editPaymentOpenRows = schedule.filter((row) => {
    if (row.outstandingTotalAmountMinor > 0) {
      return true
    }

    return selectedPayment?.allocations.some((allocation) => allocation.loanScheduleId === row.id) ?? false
  })
  const editPaymentNextRelevantBalanceMinor = selectedPayment
    ? editPaymentOpenRows[0]?.outstandingTotalAmountMinor
      ? editPaymentOpenRows[0].outstandingTotalAmountMinor + selectedPayment.allocations
        .filter((allocation) => allocation.loanScheduleId === editPaymentOpenRows[0]?.id)
        .reduce((sum, allocation) => sum + allocation.totalAmountMinor, 0)
      : editPaymentEffectiveRemainingBalanceMinor
    : 0
  const editPaymentRowShortageMinor = editPaymentAmountMinor && editPaymentAmountMinor < editPaymentNextRelevantBalanceMinor
    ? editPaymentNextRelevantBalanceMinor - editPaymentAmountMinor
    : 0
  const editPaymentFinalShortageMinor = editPaymentAmountMinor && editPaymentAmountMinor < editPaymentEffectiveRemainingBalanceMinor
    ? editPaymentEffectiveRemainingBalanceMinor - editPaymentAmountMinor
    : 0
  const editPaymentShortagePreviewMinor = editPaymentRowShortageMinor > 0 && editPaymentRowShortageMinor <= PAYMENT_TOLERANCE_MINOR
    ? editPaymentRowShortageMinor
    : editPaymentFinalShortageMinor > 0 && editPaymentFinalShortageMinor <= PAYMENT_TOLERANCE_MINOR
      ? editPaymentFinalShortageMinor
      : 0
  const hasLargeEditPaymentOverpayment = editPaymentOverpaymentMinor > PAYMENT_TOLERANCE_MINOR
  const editPaymentPreviewMessage = hasLargeEditPaymentOverpayment
    ? `${formatMinorCurrency(editPaymentOverpaymentMinor, currency)} exceeds the receivable and will be permanent, non-refundable profit if confirmed.`
    : editPaymentOverpaymentMinor > 0
      ? `${formatMinorCurrency(editPaymentOverpaymentMinor, currency)} excess will be recorded as rounding income.`
      : editPaymentShortagePreviewMinor > 0
        ? `${formatMinorCurrency(editPaymentShortagePreviewMinor, currency)} shortage will be waived from interest as a rounding adjustment.`
        : ''
  const openRewardDialog = () => {
    setRewardDialogOpen(true)
    setRewardType('referral')
    setRewardAmount('')
    setRewardNotes('')
    setRewardActionError('')
  }

  const handleRewardPost = async () => {
    const rewardAmountMinor = toAmountMinor(rewardAmount)

    if (!rewardAmountMinor || rewardAmountMinor <= 0) {
      setRewardActionError('Enter a reward amount greater than 0')
      return
    }

    setSubmittingReward(true)
    setRewardActionError('')
    const toastId = showLoading(`Posting ${rewardTypeLabels[rewardType].toLowerCase()}...`)
    try {
      const updatedLoan = await postLoanReward(loanId, {
        rewardType,
        rewardAmountMinor,
        notes: rewardNotes.trim() || undefined,
      })
      setLoan(updatedLoan)
      const adjustmentDetail = await getLoanAdjustmentDetail(loanId)
      setAdjustments(adjustmentDetail.adjustments)
      setRewardDialogOpen(false)
      update(toastId, `${rewardTypeLabels[rewardType]} posted.`, { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setRewardActionError(caughtError instanceof Error ? caughtError.message : 'Unable to post reward')
    } finally {
      setSubmittingReward(false)
    }
  }

  const openEditPaymentDialog = (payment: LoanPaymentHistory) => {
    setSelectedPayment(payment)
    setPaymentDate(payment.paymentDate.slice(0, 10))
    setPaymentAmount((payment.amountMinor / 100).toFixed(2))
    setPaymentMethod(payment.method)
    setPaymentReference(payment.referenceNo)
    setPaymentNotes(payment.notes)
    setPaymentIncludeInTreasury(Boolean(payment.accountId && payment.transactionId))
    setPaymentConfirmExcessProfit(false)
    setPaymentActionError('')
  }

  const handlePaymentEdit = async () => {
    if (!selectedPayment) {
      return
    }

    const amountMinor = toAmountMinor(paymentAmount)
    if (!amountMinor || amountMinor <= 0) {
      setPaymentActionError('Enter a payment amount greater than 0')
      return
    }

    const effectiveRemainingBalanceMinor = loan.balances.totalOutstandingAmountMinor
      + getPaymentAllocatedAmountMinor(selectedPayment)
      + selectedPayment.unallocatedAmountMinor
      - adjustments
        .filter((adjustment) =>
          adjustment.relatedPaymentId === selectedPayment.id
          && adjustment.type === 'rounding_adjustment'
          && adjustment.direction === 'increase'
          && adjustment.reason === 'rounding_overpayment_income',
        )
        .reduce((sum, adjustment) => sum + adjustment.amountMinor, 0)
    const overpaymentMinor = amountMinor - effectiveRemainingBalanceMinor
    if (overpaymentMinor > PAYMENT_TOLERANCE_MINOR && !paymentConfirmExcessProfit) {
      setPaymentActionError('Confirm that the excess amount is non-refundable profit before saving.')
      return
    }

    setSubmittingPaymentEdit(true)
    setPaymentActionError('')
    const toastId = showLoading('Updating payment...')
    try {
      const response = await updateLoanPayment(loanId, selectedPayment.id, {
        paymentDate,
        amountMinor,
        method: paymentMethod,
        referenceNo: paymentReference.trim() || undefined,
        notes: paymentNotes.trim(),
        includeInTreasury: paymentIncludeInTreasury,
        treatExcessAsProfit: paymentConfirmExcessProfit,
      })
      setLoan(response.loan)
      setPayments(response.payments)
      const adjustmentDetail = await getLoanAdjustmentDetail(loanId)
      setAdjustments(adjustmentDetail.adjustments)
      setSelectedPayment(null)
      update(toastId, 'Payment updated.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setPaymentActionError(caughtError instanceof Error ? caughtError.message : 'Unable to update payment')
    } finally {
      setSubmittingPaymentEdit(false)
    }
  }

  const handleDeletePayment = async () => {
    if (!deletePaymentId) {
      return
    }

    setDeletingPayment(true)
    setPaymentActionError('')
    const toastId = showLoading('Deleting payment...')
    try {
      const response = await deleteLoanPayment(loanId, deletePaymentId)
      setLoan(response.loan)
      setPayments(response.payments)
      const adjustmentDetail = await getLoanAdjustmentDetail(loanId)
      setAdjustments(adjustmentDetail.adjustments)
      setDeletePaymentId('')
      update(toastId, 'Payment deleted.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setPaymentActionError(caughtError instanceof Error ? caughtError.message : 'Unable to delete payment')
    } finally {
      setDeletingPayment(false)
    }
  }

  const openEditAdjustmentDialog = (adjustment: LoanAdjustmentRecord) => {
    const principalAmountMinor = adjustment.allocations.reduce((sum, allocation) => sum + allocation.principalAmountMinor, 0)
    const interestAmountMinor = adjustment.allocations.reduce((sum, allocation) => sum + allocation.interestAmountMinor, 0)
    if (adjustment.component === 'total' && principalAmountMinor > 0 && interestAmountMinor > 0) {
      setAdjustmentActionError('This legacy adjustment spans principal and interest. Delete and repost it as separate explicit adjustments to change it.')
      return
    }

    const editableComponent = adjustment.component === 'total'
      ? principalAmountMinor > 0 ? 'principal' : 'interest'
      : adjustment.component
    setSelectedAdjustment(adjustment)
    setAdjustmentComponent(editableComponent)
    setAdjustmentDate(adjustment.adjustmentDate.slice(0, 10))
    setAdjustmentAmount((adjustment.amountMinor / 100).toFixed(2))
    setAdjustmentReason(adjustment.reason)
    setAdjustmentActionError('')
  }

  const openPenaltyDialog = (row: LoanScheduleRow) => {
    const penaltyBaseMinor = row.outstandingPrincipalAmountMinor + row.outstandingInterestAmountMinor
    const suggestedPenaltyMinor = Math.round((penaltyBaseMinor * defaultPenaltyRateBps) / 10_000)
    setSelectedPenaltyRow(row)
    setPenaltyRate(defaultPenaltyRateBps > 0 ? (defaultPenaltyRateBps / 100).toFixed(2) : '')
    setPenaltyAmount(suggestedPenaltyMinor > 0 ? (suggestedPenaltyMinor / 100).toFixed(2) : '')
    setPenaltyReason(DEFAULT_PENALTY_REASON)
    setPenaltyNotes('')
    setPenaltyActionError('')
  }

  const handlePenaltyRateChange = (value: string) => {
    setPenaltyRate(value)
    if (!selectedPenaltyRow) {
      return
    }

    const rateBps = toPenaltyRateBps(value)
    if (rateBps === null) {
      setPenaltyAmount('')
      return
    }

    const penaltyBaseMinor = selectedPenaltyRow.outstandingPrincipalAmountMinor + selectedPenaltyRow.outstandingInterestAmountMinor
    const suggestedPenaltyMinor = Math.round((penaltyBaseMinor * rateBps) / 10_000)
    setPenaltyAmount(suggestedPenaltyMinor > 0 ? (suggestedPenaltyMinor / 100).toFixed(2) : '')
  }

  const handlePenaltySubmit = async () => {
    if (!selectedPenaltyRow) {
      return
    }

    const penaltyRateBps = penaltyRate.trim() ? toPenaltyRateBps(penaltyRate) : 0
    if (penaltyRateBps === null) {
      setPenaltyActionError('Enter a valid penalty percentage')
      return
    }

    const amountMinor = toAmountMinor(penaltyAmount)
    if (!amountMinor || amountMinor <= 0) {
      setPenaltyActionError('Enter a penalty amount greater than 0')
      return
    }

    if (!penaltyReason.trim()) {
      setPenaltyActionError('Enter a reason for the penalty')
      return
    }

    setSubmittingPenalty(true)
    setPenaltyActionError('')
    const toastId = showLoading('Adding penalty...')
    try {
      const response = await postLoanAdjustment(loanId, {
        adjustmentDate: new Date().toISOString().slice(0, 10),
        amountMinor,
        reason: penaltyReason.trim(),
        notes: penaltyNotes.trim() || undefined,
        scheduleRowId: selectedPenaltyRow.id,
        penaltyRateBps,
        type: 'schedule_adjustment',
        component: 'penalty',
        direction: 'increase',
      })
      setLoan(response.loan)
      const [paymentDetail, adjustmentDetail] = await Promise.all([
        getLoanPaymentDetail(loanId),
        getLoanAdjustmentDetail(loanId),
      ])
      setPayments(paymentDetail.payments)
      setAdjustments(adjustmentDetail.adjustments)
      setSelectedPenaltyRow(null)
      update(toastId, 'Penalty added.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setPenaltyActionError(caughtError instanceof Error ? caughtError.message : 'Unable to add penalty')
    } finally {
      setSubmittingPenalty(false)
    }
  }

  const handleAdjustmentEdit = async () => {
    if (!selectedAdjustment) {
      return
    }

    const amountMinor = toAmountMinor(adjustmentAmount)
    if (!amountMinor || amountMinor <= 0) {
      setAdjustmentActionError('Enter an adjustment amount greater than 0')
      return
    }

    if (!adjustmentReason.trim()) {
      setAdjustmentActionError('Enter a reason for the loan adjustment')
      return
    }

    setSubmittingAdjustmentEdit(true)
    setAdjustmentActionError('')
    const toastId = showLoading('Updating adjustment...')
    try {
      const response = await updateLoanAdjustment(loanId, selectedAdjustment.id, {
        adjustmentDate,
        amountMinor,
        reason: adjustmentReason.trim(),
        type: selectedAdjustment.component === 'penalty' ? selectedAdjustment.type : 'balance_adjustment',
        component: adjustmentComponent,
        direction: adjustmentComponent === 'penalty' ? 'increase' : 'decrease',
      })
      setLoan(response.loan)
      const adjustmentDetail = await getLoanAdjustmentDetail(loanId)
      setAdjustments(adjustmentDetail.adjustments)
      setSelectedAdjustment(null)
      update(toastId, 'Adjustment updated.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setAdjustmentActionError(caughtError instanceof Error ? caughtError.message : 'Unable to update adjustment')
    } finally {
      setSubmittingAdjustmentEdit(false)
    }
  }

  const handleDeleteAdjustment = async () => {
    if (!deleteAdjustmentId) {
      return
    }

    setDeletingAdjustment(true)
    setAdjustmentActionError('')
    const toastId = showLoading('Deleting adjustment...')
    try {
      const response = await deleteLoanAdjustment(loanId, deleteAdjustmentId)
      setLoan(response.loan)
      const adjustmentDetail = await getLoanAdjustmentDetail(loanId)
      setAdjustments(adjustmentDetail.adjustments)
      setDeleteAdjustmentId('')
      update(toastId, 'Adjustment deleted.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setAdjustmentActionError(caughtError instanceof Error ? caughtError.message : 'Unable to delete adjustment')
    } finally {
      setDeletingAdjustment(false)
    }
  }

  const handleStatusAction = async () => {
    if (!statusAction) {
      return
    }

    const nextStatus = statusAction === 'default' ? 'defaulted' : 'active'
    const toastId = showLoading(statusAction === 'default' ? 'Marking loan as defaulted...' : 'Reopening loan...')
    setUpdatingStatus(true)
    setStatusActionError('')

    try {
      const updatedLoan = await updateLoan(loanId, { status: nextStatus })
      setLoan(updatedLoan)
      setStatusAction(null)
      update(toastId, statusAction === 'default' ? 'Loan marked as defaulted.' : 'Loan reopened.', {
        tone: 'success',
        title: 'Success',
      })
    } catch (caughtError) {
      dismiss(toastId)
      setStatusActionError(caughtError instanceof Error ? caughtError.message : 'Unable to update loan status')
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleRemarksSave = async () => {
    const nextRemarks = remarksDraft.trim()

    setSavingRemarks(true)
    setRemarksActionError('')
    const toastId = showLoading('Saving remarks...')
    try {
      const updatedLoan = await updateLoan(loanId, { remarks: nextRemarks })
      setLoan(updatedLoan)
      setRemarksDraft(updatedLoan.remarks ?? '')
      setEditingRemarks(false)
      update(toastId, 'Remarks saved.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setRemarksActionError(caughtError instanceof Error ? caughtError.message : 'Unable to save remarks')
    } finally {
      setSavingRemarks(false)
    }
  }

  const handleRemarksCancel = () => {
    setRemarksDraft(loan.remarks ?? '')
    setRemarksActionError('')
    setEditingRemarks(false)
  }

  return (
    <div className="stack">
      {loading ? <LoadingAnnouncement message="Refreshing loan details" /> : null}
      <div className="inline-actions">
        <Button variant="secondary" onClick={() => setPaymentDialogOpen(true)} disabled={!canPostPayment}>Post payment</Button>
        <Button variant="secondary" onClick={() => setAdjustmentDialogOpen(true)} disabled={!canOpenLoanAdjustment}>Loan adjustment</Button>
        <Button variant="secondary" onClick={openRewardDialog} disabled={!canOpenLoanAdjustment}>Add reward</Button>
        {canMarkAsDefaulted ? (
          <Button variant="danger" onClick={() => setStatusAction('default')}>Mark as Defaulted</Button>
        ) : null}
        {canReopenLoan ? (
          <Button variant="secondary" onClick={() => setStatusAction('reopen')}>Reopen Loan</Button>
        ) : null}
        <Link href={`/loan-applications/${loan.loanApplicationId}`} className="button-secondary">View application</Link>
        <Link href={backNavigation.href} replace className="button-ghost">{backNavigation.label}</Link>
      </div>

      {error ? (
        <ErrorState
          title="Loan loaded with warnings"
          description={error}
          action={<Button variant="secondary" onClick={() => window.location.reload()}>Reload</Button>}
        />
      ) : null}

      {adjustmentActionError && !selectedAdjustment ? (
        <ErrorBanner title="Unable to update adjustment" message={adjustmentActionError} />
      ) : null}

      {statusActionError ? (
        <ErrorBanner title="Unable to update loan status" message={statusActionError} />
      ) : null}

      <Card
        title={`${loan.borrower.displayName} · ${loan.loanNumber}`}
        description={(
          <>
            Application{' '}
            <Link href={`/loan-applications/${loan.loanApplicationId}`} className="data-card__titleLink">
              {loan.loanApplicationId}
            </Link>
          </>
        )}
        actions={<span className={getStatusClassName(loan.status)}>{formatLoanStatus(loan.status)}</span>}
      >
        <div className="application-summary-grid">
          <div className="data-card">
            <span className="muted">Principal</span>
            <strong>{formatMinorCurrency(loan.principalAmountMinor, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Net disbursed</span>
            <strong>{formatMinorCurrency(loan.disbursedAmountMinor, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Collected</span>
            <strong>{formatMinorCurrency(loan.balances.totalPaidAmountMinor, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Remaining</span>
            <strong>{formatMinorCurrency(loan.balances.totalOutstandingAmountMinor, currency)}</strong>
          </div>
          {loan.status === 'active' && loan.overdue ? (
            <div className="data-card">
              <span className="muted">Overdue</span>
              <strong>{formatMinorCurrency(loan.overdue.totalAmountMinor, currency)}</strong>
            </div>
          ) : null}
          <div className="data-card">
            <span className="muted">Outstanding penalty</span>
            <strong>{formatMinorCurrency(loan.balances.penaltyOutstandingAmountMinor ?? 0, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">{loan.status === 'defaulted' ? 'Projected net profit' : 'Net profit'}</span>
            <strong>{formatMinorCurrency(overallProfitAmountMinor, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Gross profit</span>
            <strong>{formatMinorCurrency(grossProfitAmountMinor, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Total rewards</span>
            <strong>{formatMinorCurrency(rewardExpenseMinor, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Penalty profit</span>
            <strong>{formatMinorCurrency(loan.totalPenaltyAmountMinor ?? 0, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Overall Profit %</span>
            <strong>{formatPercentage(overallProfitPercentage)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Interest Rate</span>
            <strong>{formatPercentage(loan.interestRate)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Next due</span>
            <strong>{formatLoanNextDue(loan)}</strong>
          </div>
        </div>

        {loan.status === 'active' && loan.overdue ? (
          <section className={styles.overdueSummary} aria-label="Overdue breakdown">
            <div className={styles.overdueSummaryHeader}>
              <div>
                <div className="muted">Overdue breakdown</div>
                <strong>{loan.overdue.oldestUnpaidDueDate
                  ? `Oldest unpaid due date: ${formatDate(`${loan.overdue.oldestUnpaidDueDate}T12:00:00.000Z`)}`
                  : 'No overdue installments'}</strong>
              </div>
              <span className="muted">As of {formatDate(`${loan.overdue.asOfDate}T12:00:00.000Z`)}</span>
            </div>
            <div className={styles.overdueSummaryGrid}>
              <div>
                <span className="muted">Principal</span>
                <strong>{formatMinorCurrency(loan.overdue.principalAmountMinor, currency)}</strong>
              </div>
              <div>
                <span className="muted">Interest</span>
                <strong>{formatMinorCurrency(loan.overdue.interestAmountMinor, currency)}</strong>
              </div>
              <div>
                <span className="muted">Posted penalties</span>
                <strong>{formatMinorCurrency(loan.overdue.penaltyAmountMinor, currency)}</strong>
              </div>
              {loan.overdue.unitemizedAmountMinor > 0 ? (
                <div>
                  <span className="muted">Unitemized balance</span>
                  <strong>{formatMinorCurrency(loan.overdue.unitemizedAmountMinor, currency)}</strong>
                </div>
              ) : null}
            </div>
            {loan.overdue.unitemizedAmountMinor > 0 ? (
              <p className={styles.overdueSummaryNote}>
                This amount is in the installment balance but is not assigned to principal, interest, or penalties. Review the repayment schedule.
              </p>
            ) : null}
          </section>
        ) : null}

        {loan.status === 'defaulted' ? (
          <section className={styles.defaultOutcome} aria-label="Default outcome">
            <div className={styles.defaultOutcomeHeader}>
              <div>
                <div className="muted">Default outcome</div>
                <strong>Net principal loss after collected profit</strong>
              </div>
              <span className={getStatusClassName(loan.status)}>{formatLoanStatus(loan.status)}</span>
            </div>
            <div className={styles.defaultOutcomeGrid}>
              <div>
                <span className="muted">Defaulted principal</span>
                <strong>{formatMinorCurrency(defaultLossAmountMinor, currency)}</strong>
              </div>
              <div>
                <span className="muted">Collected profit</span>
                <strong>{formatMinorCurrency(defaultCollectedProfitMinor, currency)}</strong>
              </div>
              <div>
                <span className="muted">Net default loss</span>
                <strong>{formatMinorCurrency(netDefaultLossMinor, currency)}</strong>
              </div>
              <div>
                <span className="muted">Defaulted date</span>
                <strong>{loan.defaultedAt ? formatDate(loan.defaultedAt) : 'Not recorded'}</strong>
              </div>
            </div>
          </section>
        ) : null}

        <div className="grid two">
          <div>
            <div className="muted">Borrower</div>
            <strong>
              <Link href={`/borrowers/${loan.borrower.id}`} className="data-card__titleLink">
                {loan.borrower.displayName}
              </Link>
            </strong>
          </div>
          <div>
            <div className="muted">Borrower number</div>
            <strong>{loan.borrower.borrowerNumber}</strong>
          </div>
          <div>
            <div className="muted">Loan product</div>
            <strong>{loan.loanProduct.name}</strong>
          </div>
          <div>
            <div className="muted">Payment schedule</div>
            <strong>{loan.paymentFrequency === 'monthly' ? 'Monthly' : 'Semi-monthly'} on {loan.paymentDays.map(formatPaymentDay).join(' and ')}</strong>
          </div>
          <div>
            <div className="muted">Maturity date</div>
            <strong>{formatDate(loan.maturityDate)}</strong>
          </div>
        </div>
      </Card>

      <Card
        title="Remarks"
        actions={!editingRemarks ? (
          <button
            type="button"
            className="button-ghost table-action-icon"
            aria-label="Edit loan remarks"
            title="Edit remarks"
            onClick={() => setEditingRemarks(true)}
          >
            <EditIcon />
          </button>
        ) : null}
      >
        {remarksActionError ? <ErrorBanner title="Unable to save remarks" message={remarksActionError} /> : null}
        {editingRemarks ? (
          <div className="stack">
            <Textarea
              id="loan-remarks"
              label="Remarks"
              value={remarksDraft}
              onChange={(event) => setRemarksDraft(event.target.value)}
              placeholder="Add loan remarks, follow-up notes, or borrower context."
              rows={5}
              maxLength={2000}
              disabled={savingRemarks}
            />
            <div className="inline-actions">
              <Button onClick={() => void handleRemarksSave()} disabled={savingRemarks}>
                {savingRemarks ? 'Saving...' : 'Save remarks'}
              </Button>
              <Button variant="secondary" onClick={handleRemarksCancel} disabled={savingRemarks}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <p className={`notice ${styles.remarksText}`}>{loan.remarks || 'No loan remarks recorded yet.'}</p>
        )}
      </Card>

      <Card title="Disbursement" description="Recorded automatically during application approval for this MVP flow.">
        <div className="application-summary-grid">
          <div className="data-card">
            <span className="muted">Release amount</span>
            <strong>{formatMinorCurrency(loan.disbursement.releaseAmountMinor, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Net released</span>
            <strong>{formatMinorCurrency(loan.disbursement.netReleasedAmountMinor, currency)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Release method</span>
            <strong>{formatReleaseMethod(loan.disbursement.releaseMethod)}</strong>
          </div>
          <div className="data-card">
            <span className="muted">Disbursed at</span>
            <strong>{loan.disbursement.disbursedAt ? formatDate(loan.disbursement.disbursedAt) : 'Not recorded'}</strong>
          </div>
        </div>

        <div className="grid two">
          <div>
            <div className="muted">Reference number</div>
            <strong>{loan.disbursement.referenceNo || 'Not provided'}</strong>
          </div>
          <div>
            <div className="muted">Deductions</div>
            <strong>{loan.disbursement.deductions.length}</strong>
          </div>
        </div>

        <div className="notice">
          {loan.disbursement.notes || 'No disbursement notes recorded.'}
        </div>
      </Card>

      <TableShell
        label={`${loan.loanNumber} repayment schedule`}
        title="Installment schedule"
      >
        <table>
          <thead>
            <tr>
              <th>Installment</th>
              <th>Due date</th>
              <th>Principal</th>
              <th>Interest</th>
              <th>Penalty</th>
              <th>Total</th>
              <th>Applied</th>
              <th>Outstanding</th>
              <th>Balance</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {schedule.length === 0 ? (
              <tr>
                <td colSpan={11} className="muted">No schedule rows generated.</td>
              </tr>
            ) : (
              schedule.map((row) => (
                <tr key={row.id}>
                  <td>#{row.sequence}</td>
                  <td>{formatDate(row.dueDate)}</td>
                  <td>{formatMinorCurrency(row.scheduledPrincipalAmountMinor, currency)}</td>
                  <td>{formatMinorCurrency(row.scheduledInterestAmountMinor, currency)}</td>
                  <td>{formatMinorCurrency(row.scheduledPenaltyAmountMinor ?? 0, currency)}</td>
                  <td>{formatMinorCurrency(row.scheduledTotalAmountMinor, currency)}</td>
                  <td>{formatMinorCurrency(row.paidTotalAmountMinor, currency)}</td>
                  <td>{formatMinorCurrency(row.outstandingTotalAmountMinor, currency)}</td>
                  <td>{formatMinorCurrency(row.closingPrincipalBalanceMinor, currency)}</td>
                  <td><span className={getStatusClassName(row.status)}>{row.status}</span></td>
                  <td>
                    <button
                      type="button"
                      className="button-ghost table-action-icon"
                      aria-label={`Add penalty to installment ${row.sequence}`}
                      title="Add penalty"
                      onClick={() => openPenaltyDialog(row)}
                      disabled={loan.status !== 'active' || row.outstandingTotalAmountMinor <= 0 || !['pending', 'partial'].includes(row.status)}
                    >
                      <PenaltyIcon />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </TableShell>

      <TableShell label={`${loan.loanNumber} payment history`} title="Payment history">
        <DataTable>
          <thead>
            <tr>
              <th>Date</th>
              <th>Receipt</th>
              <th>Method</th>
              <th>Allocated</th>
              <th>Unallocated</th>
              <th>Total</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 ? (
              <tr>
                <td colSpan={8} className="muted">No payments have been posted yet.</td>
              </tr>
            ) : (
              payments.map((payment) => {
                const allocatedAmountMinor = payment.allocations.reduce((sum, allocation) => sum + allocation.totalAmountMinor, 0)
                return (
                  <tr key={payment.id}>
                    <td>{formatDate(payment.paymentDate)}</td>
                    <td>
                      <strong>{payment.receiptNumber}</strong>
                      <div className="muted">{payment.referenceNo || 'No reference'}</div>
                      {payment.notes ? <div className="muted">{payment.notes}</div> : null}
                    </td>
                    <td>{formatPaymentMethod(payment.method)}</td>
                    <td>{formatMinorCurrency(allocatedAmountMinor, currency)}</td>
                    <td>{formatMinorCurrency(payment.unallocatedAmountMinor, currency)}</td>
                    <td>{formatMinorCurrency(payment.amountMinor, currency)}</td>
                    <td><span className={getPaymentStatusClassName(payment.status)}>{payment.status}</span></td>
                    <td>
                      <div className={styles.actions}>
                        <button
                          type="button"
                          className="button-ghost table-action-icon"
                          aria-label={`Edit payment ${payment.receiptNumber}`}
                          title="Edit payment"
                          onClick={() => openEditPaymentDialog(payment)}
                          disabled={loan.status === 'defaulted'}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          className="button-ghost table-action-icon"
                          aria-label={`Delete payment ${payment.receiptNumber}`}
                          title="Delete payment"
                          onClick={() => setDeletePaymentId(payment.id)}
                          disabled={loan.status === 'defaulted'}
                        >
                          <DeleteIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </DataTable>
      </TableShell>

      <TableShell label={`${loan.loanNumber} adjustment history`} title="Loan adjustment history">
        <DataTable>
          <thead>
            <tr>
              <th>Date</th>
              <th>Reason</th>
              <th>Applied rows</th>
              <th>Principal</th>
              <th>Interest</th>
              <th>Penalty</th>
              <th>Capital loss</th>
              <th>Total</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {adjustments.length === 0 ? (
              <tr>
                <td colSpan={10} className="muted">No adjustments have been posted yet.</td>
              </tr>
            ) : (
              adjustments.map((adjustment) => {
                const principalAmountMinor = adjustment.allocations.reduce((sum, allocation) => sum + allocation.principalAmountMinor, 0)
                const interestAmountMinor = adjustment.allocations.reduce((sum, allocation) => sum + allocation.interestAmountMinor, 0)
                const penaltyAmountMinor = adjustment.allocations.reduce((sum, allocation) => sum + (allocation.penaltyAmountMinor ?? 0), 0)
                return (
                  <tr key={adjustment.id}>
                    <td>{formatDate(adjustment.adjustmentDate)}</td>
                    <td>
                      <strong>{adjustmentReasonLabels[adjustment.reason] ?? adjustment.reason}</strong>
                      <div className="muted">{formatAdjustmentMeta(adjustment)}</div>
                    </td>
                    <td>{adjustment.allocations.map((allocation) => `#${allocation.sequence}`).join(', ') || 'None'}</td>
                    <td>{formatMinorCurrency(principalAmountMinor, currency)}</td>
                    <td>{formatMinorCurrency(interestAmountMinor, currency)}</td>
                    <td>{formatMinorCurrency(penaltyAmountMinor, currency)}</td>
                    <td>{formatMinorCurrency(adjustment.capitalLossAmountMinor, currency)}</td>
                    <td>{formatMinorCurrency(adjustment.amountMinor, currency)}</td>
                    <td><span className={getAdjustmentStatusClassName(adjustment.status)}>{adjustment.status}</span></td>
                    <td>
                      {adjustment.isSystemGenerated ? (
                        <span className="muted">System</span>
                      ) : (
                        <div className={styles.actions}>
                          <button
                            type="button"
                            className="button-ghost table-action-icon"
                            aria-label={`Edit adjustment ${adjustment.reason}`}
                            title="Edit adjustment"
                            onClick={() => openEditAdjustmentDialog(adjustment)}
                            disabled={loan.status === 'defaulted'}
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            className="button-ghost table-action-icon"
                            aria-label={`Delete adjustment ${adjustment.reason}`}
                            title="Delete adjustment"
                            onClick={() => setDeleteAdjustmentId(adjustment.id)}
                            disabled={loan.status === 'defaulted'}
                          >
                            <DeleteIcon />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </DataTable>
      </TableShell>

      <LoanPaymentDialog
        open={paymentDialogOpen}
        loanId={loanId}
        onClose={() => setPaymentDialogOpen(false)}
        onPaymentPosted={async (updatedLoan) => {
          setLoan(updatedLoan)
          const [paymentDetail, adjustmentDetail] = await Promise.all([
            getLoanPaymentDetail(loanId),
            getLoanAdjustmentDetail(loanId),
          ])
          setPayments(paymentDetail.payments)
          setAdjustments(adjustmentDetail.adjustments)
        }}
      />

      <LoanAdjustmentDialog
        open={adjustmentDialogOpen}
        loanId={loanId}
        onClose={() => setAdjustmentDialogOpen(false)}
        onAdjustmentPosted={async (updatedLoan) => {
          setLoan(updatedLoan)
          const adjustmentDetail = await getLoanAdjustmentDetail(loanId)
          setAdjustments(adjustmentDetail.adjustments)
        }}
      />

      <Dialog
        id="loan-add-penalty-dialog"
        open={Boolean(selectedPenaltyRow)}
        onClose={() => setSelectedPenaltyRow(null)}
        title="Add penalty"
        className={styles.penaltyDialog}
      >
        <div className="stack">
          {penaltyActionError ? <ErrorBanner title="Unable to add penalty" message={penaltyActionError} /> : null}
          {selectedPenaltyRow ? (
            <div className="notice">
              Penalty for installment #{selectedPenaltyRow.sequence}. Default rate: {toPercentageRateBps(defaultPenaltyRateBps)}.
            </div>
          ) : null}
          <div className="grid two">
            <Input
              id="penalty-rate"
              label="Penalty percentage"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={penaltyRate}
              onChange={(event) => handlePenaltyRateChange(event.target.value)}
              placeholder="0.00"
              disabled={submittingPenalty}
            />
            <Input
              id="penalty-amount"
              label="Amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={penaltyAmount}
              onChange={(event) => setPenaltyAmount(event.target.value)}
              disabled={submittingPenalty}
            />
            <Input
              id="penalty-reason"
              label="Reason"
              value={penaltyReason}
              onChange={(event) => setPenaltyReason(event.target.value)}
              placeholder={DEFAULT_PENALTY_REASON}
              disabled={submittingPenalty}
              className="grid-span-2"
            />
            <Input
              id="penalty-notes"
              label="Notes"
              value={penaltyNotes}
              onChange={(event) => setPenaltyNotes(event.target.value)}
              placeholder="Optional"
              disabled={submittingPenalty}
              className="grid-span-2"
            />
          </div>
          <div className="inline-actions">
            <Button onClick={() => void handlePenaltySubmit()} disabled={submittingPenalty}>
              {submittingPenalty ? 'Adding…' : 'Add penalty'}
            </Button>
            <Button variant="secondary" onClick={() => setSelectedPenaltyRow(null)} disabled={submittingPenalty}>
              Cancel
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        id="loan-reward-dialog"
        open={rewardDialogOpen}
        onClose={() => setRewardDialogOpen(false)}
        title="Add reward"
      >
        <div className="stack">
          {rewardActionError ? <ErrorBanner title="Unable to post reward" message={rewardActionError} /> : null}
          <div className="grid two">
            <Select
              id="loan-reward-kind"
              label="Reward type"
              value={rewardType}
              onChange={(event) => setRewardType(event.target.value as LoanRewardType)}
              disabled={submittingReward}
            >
              <option value="referral">Referral reward</option>
              <option value="bonus">Bonus reward</option>
            </Select>
            <Input
              id="loan-reward-amount"
              label="Reward amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={rewardAmount}
              disabled={submittingReward}
              onChange={(event) => setRewardAmount(event.target.value)}
            />
            <Textarea
              id="loan-reward-notes"
              label="Notes"
              value={rewardNotes}
              onChange={(event) => setRewardNotes(event.target.value)}
              placeholder="Optional"
              disabled={submittingReward}
              className="grid-span-2"
            />
          </div>
          <div className="inline-actions">
            <Button onClick={() => void handleRewardPost()} disabled={submittingReward}>
              <CheckCircle2 className={styles.referralButtonIcon} aria-hidden="true" />
              {submittingReward ? 'Posting...' : 'Post reward'}
            </Button>
            <Button variant="secondary" onClick={() => setRewardDialogOpen(false)} disabled={submittingReward}>
              <X className={styles.referralButtonIcon} aria-hidden="true" />
              Cancel
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        id="loan-edit-payment-dialog"
        open={Boolean(selectedPayment)}
        onClose={() => setSelectedPayment(null)}
        title="Edit payment"
      >
        <div className="stack">
          {paymentActionError ? <ErrorBanner title="Unable to update payment" message={paymentActionError} /> : null}
          <div className="grid two">
            <Input
              id="edit-payment-date"
              label="Payment date"
              type="date"
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.target.value)}
            />
            <Input
              id="edit-payment-amount"
              label="Amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
            />
            <SearchableSelect
              id="edit-payment-method"
              label="Method"
              options={paymentMethodOptions}
              value={paymentMethod}
              onChange={(nextValue) => setPaymentMethod(nextValue as LoanPaymentMethod)}
            />
            <Input
              id="edit-payment-reference"
              label="Reference number"
              value={paymentReference}
              onChange={(event) => setPaymentReference(event.target.value)}
              placeholder="Optional"
            />
            <Textarea
              id="edit-payment-notes"
              label="Note"
              value={paymentNotes}
              onChange={(event) => setPaymentNotes(event.target.value)}
              placeholder="Optional"
              maxLength={1000}
              className="grid-span-2"
            />
          </div>
          <Switch
            id="edit-payment-include-in-treasury"
            label="Record payment in Treasury"
            checked={paymentIncludeInTreasury}
            onChange={(event) => setPaymentIncludeInTreasury(event.target.checked)}
            disabled={submittingPaymentEdit}
          />
          {!paymentIncludeInTreasury ? (
            <div className="notice danger">
              This edit will update the loan but not Treasury, creating a cash reconciliation variance.
            </div>
          ) : null}
          {hasLargeEditPaymentOverpayment ? (
            <Switch
              id="edit-payment-confirm-excess-profit"
              label={`Confirm ${formatMinorCurrency(editPaymentOverpaymentMinor, currency)} as non-refundable profit`}
              checked={paymentConfirmExcessProfit}
              onChange={(event) => setPaymentConfirmExcessProfit(event.target.checked)}
              disabled={submittingPaymentEdit}
            />
          ) : null}
          {editPaymentPreviewMessage ? (
            <div className={hasLargeEditPaymentOverpayment ? 'notice danger' : 'notice'}>
              {editPaymentPreviewMessage}
            </div>
          ) : null}
          <div className="inline-actions">
            <Button onClick={() => void handlePaymentEdit()} disabled={submittingPaymentEdit || (hasLargeEditPaymentOverpayment && !paymentConfirmExcessProfit)}>
              {submittingPaymentEdit ? 'Saving…' : 'Save changes'}
            </Button>
            <Button variant="secondary" onClick={() => setSelectedPayment(null)} disabled={submittingPaymentEdit}>
              Cancel
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        id="loan-edit-adjustment-dialog"
        open={Boolean(selectedAdjustment)}
        onClose={() => setSelectedAdjustment(null)}
        title="Edit adjustment"
      >
        <div className="stack">
          {adjustmentActionError ? <ErrorBanner title="Unable to update adjustment" message={adjustmentActionError} /> : null}
          <div className="grid two">
            {adjustmentComponent !== 'penalty' ? (
              <Select
                id="edit-adjustment-component"
                label="Adjustment type"
                value={adjustmentComponent}
                onChange={(event) => setAdjustmentComponent(event.target.value as 'interest' | 'principal')}
              >
                <option value="interest">Interest waiver</option>
                <option value="principal">Principal write-off</option>
              </Select>
            ) : null}
            <Input
              id="edit-adjustment-date"
              label="Adjustment date"
              type="date"
              value={adjustmentDate}
              onChange={(event) => setAdjustmentDate(event.target.value)}
            />
            <Input
              id="edit-adjustment-amount"
              label="Amount"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={adjustmentAmount}
              onChange={(event) => setAdjustmentAmount(event.target.value)}
            />
            <Input
              id="edit-adjustment-reason"
              label="Reason"
              value={adjustmentReason}
              onChange={(event) => setAdjustmentReason(event.target.value)}
              placeholder="Loan adjustment reason"
              className="grid-span-2"
            />
          </div>
          <div className="inline-actions">
            <Button onClick={() => void handleAdjustmentEdit()} disabled={submittingAdjustmentEdit}>
              {submittingAdjustmentEdit ? 'Saving…' : 'Save changes'}
            </Button>
            <Button variant="secondary" onClick={() => setSelectedAdjustment(null)} disabled={submittingAdjustmentEdit}>
              Cancel
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmationDialog
        open={statusAction === 'default'}
        title="Mark loan as defaulted?"
        message="The unpaid principal will be recorded as a loss."
        confirmLabel="Mark as Defaulted"
        cancelLabel="Cancel"
        destructive
        confirmDisabled={updatingStatus}
        onConfirm={() => void handleStatusAction()}
        onClose={() => setStatusAction(null)}
      />

      <ConfirmationDialog
        open={statusAction === 'reopen'}
        title="Reopen loan?"
        message="This will clear the recorded loss and make the loan active again."
        confirmLabel="Reopen Loan"
        cancelLabel="Cancel"
        confirmDisabled={updatingStatus}
        onConfirm={() => void handleStatusAction()}
        onClose={() => setStatusAction(null)}
      />

      <ConfirmationDialog
        open={Boolean(deletePaymentId)}
        title="Delete payment"
        message="Are you sure you want to delete this payment? This action cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        confirmDisabled={deletingPayment}
        onConfirm={() => void handleDeletePayment()}
        onClose={() => setDeletePaymentId('')}
      />

      <ConfirmationDialog
        open={Boolean(deleteAdjustmentId)}
        title="Delete adjustment"
        message="Are you sure you want to delete this adjustment? This action cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        destructive
        confirmDisabled={deletingAdjustment}
        onConfirm={() => void handleDeleteAdjustment()}
        onClose={() => setDeleteAdjustmentId('')}
      />
    </div>
  )
}
