'use client'

import { ArrowLeftRight, HandCoins, ListChecks, PlusCircle, RefreshCw, RotateCcw, Save, Scale, SlidersHorizontal, SquarePen, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  Badge,
  Button,
  Card,
  ConfirmationDialog,
  Dialog,
  EmptyState,
  ErrorBanner,
  ErrorState,
  Input,
  LoadingState,
  PageContainer,
  Pagination,
  ProtectedLink,
  SearchableSelect,
  Select,
  TableShell,
  Textarea,
  useToast,
} from '@/components/shared'
import { DeleteIcon } from '@/components/shared/table-icons'
import { formatCurrency, formatDateTime } from '@/lib/format'
import type {
  Treasury,
  TreasuryMovement,
  TreasuryMovementCategory,
  TreasuryMovementDirection,
  TreasuryMovementFilters,
} from '@/lib/types/shared'
import {
  createTreasuryAdjustment,
  createTreasuryCapitalMovement,
  createTreasuryPosting,
  deleteTreasuryMovement,
  getTreasury,
  getTreasuryMovements,
  reverseTreasuryInterest,
  updateTreasury,
} from '@/services/treasury'
import styles from './treasury-workspace.module.css'

interface TreasuryFormState {
  name: string
  openingBalance: string
}

interface InterestFormState {
  amount: string
  occurredAt: string
  description: string
}

interface AdjustmentFormState {
  direction: 'credit' | 'debit'
  amount: string
  occurredAt: string
  reason: string
}

type CapitalMovementDirection = 'deposit' | 'withdrawal' | 'expense'
const CAPITAL_MOVEMENT_QUICK_AMOUNTS = [500, 1000, 5000, 10000] as const

interface CapitalMovementFormState {
  direction: CapitalMovementDirection
  amount: string
  occurredAt: string
  reason: string
}

function buildInitialForm(treasury: Treasury | null): TreasuryFormState {
  return {
    name: treasury?.account?.name ?? 'FiMana Lending Treasury',
    openingBalance: '',
  }
}

function buildInitialInterestForm(): InterestFormState {
  return {
    amount: '',
    occurredAt: toDateInputValue(new Date()),
    description: '',
  }
}

function buildInitialAdjustmentForm(): AdjustmentFormState {
  return { direction: 'credit', amount: '', occurredAt: toDateInputValue(new Date()), reason: '' }
}

function buildInitialCapitalMovementForm(): CapitalMovementFormState {
  return { direction: 'deposit', amount: '', occurredAt: toDateInputValue(new Date()), reason: '' }
}

function getCapitalMovementActionLabel(direction: CapitalMovementDirection) {
  if (direction === 'deposit') return 'capital deposit'
  if (direction === 'withdrawal') return 'capital withdrawal'
  return 'business expense'
}

function addCapitalMovementAmount(currentAmount: string, amount: number) {
  const parsedAmount = Number(currentAmount)
  const currentMinor = Number.isFinite(parsedAmount) && parsedAmount > 0
    ? Math.round(parsedAmount * 100)
    : 0
  return String((currentMinor + amount * 100) / 100)
}

function exceedsTreasuryBalance(amount: string, direction: CapitalMovementDirection, balanceMinor: number) {
  const parsedAmount = Number(amount)
  return direction !== 'deposit'
    && Number.isFinite(parsedAmount)
    && parsedAmount > 0
    && Math.round(parsedAmount * 100) > balanceMinor
}

function toDateInputValue(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 10)
}

function parseAmount(value: string) {
  const trimmed = value.trim()
  if (!trimmed) {
    return { error: 'Opening balance is required.' }
  }

  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) {
    return { error: 'Enter a valid opening balance.' }
  }

  if (parsed < 0) {
    return { error: 'Opening balance cannot be negative.' }
  }

  return { value: Number(parsed.toFixed(2)) }
}

function parsePositiveAmount(value: string, label = 'Interest amount') {
  const trimmed = value.trim()
  if (!trimmed) {
    return { error: `${label} is required.` }
  }

  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) {
    return { error: `Enter a valid ${label.toLowerCase()}.` }
  }

  if (parsed <= 0) {
    return { error: `${label} must be greater than zero.` }
  }

  return { value: Number(parsed.toFixed(2)) }
}

function parsePostingDate(value: string) {
  if (!value) {
    return { error: 'Posting date is required.' }
  }

  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) {
    return { error: 'Enter a valid posting date.' }
  }

  return { value: date.toISOString() }
}

function formatMovementType(movement: TreasuryMovement) {
  if (movement.type === 'treasury_profit_reclassification') {
    return movement.reversalOfTransactionId
      ? 'Excess profit reversal'
      : 'Excess profit reclassification'
  }
  if (movement.type === 'lending_disbursement') {
    return 'Loan disbursement'
  }

  if (movement.type === 'lending_payment' && movement.reversalOfTransactionId) {
    return 'Payment reversal'
  }

  if (movement.type === 'lending_payment') {
    return 'Loan payment'
  }

  if (movement.type === 'lending_reward_expense') {
    return 'Reward expense'
  }

  if (movement.type === 'treasury_adjustment') {
    return movement.adjustmentDirection === 'debit' ? 'Reconciliation debit' : 'Reconciliation credit'
  }

  if (movement.type === 'treasury_capital_movement') {
    if (movement.capitalMovementDirection === 'expense') return 'Business expense'
    return movement.capitalMovementDirection === 'withdrawal' ? 'Capital withdrawal' : 'Capital deposit'
  }

  if (movement.type === 'treasury_interest_earned' && movement.reversalOfTransactionId) {
    return 'Interest reversal'
  }

  return 'Interest earned'
}

function formatSignedCurrency(value: number, currency: string) {
  if (value > 0) {
    return `+${formatCurrency(value, currency)}`
  }

  return formatCurrency(value, currency)
}

function getMovementStatus(movement: TreasuryMovement) {
  if (movement.type === 'treasury_profit_reclassification') {
    if (movement.reversalOfTransactionId) return 'Reversal posted'
    if (movement.reversedByTransactionId) return 'Reversed'
    return 'Reclassified'
  }
  if (movement.type === 'lending_disbursement') {
    return 'Completed'
  }

  if (movement.type === 'lending_payment' && movement.reversalOfTransactionId) {
    return 'Reversed'
  }

  if (movement.type === 'lending_payment') {
    return 'Settled'
  }

  if (movement.type === 'lending_reward_expense') {
    return 'Paid'
  }

  if (movement.type === 'treasury_capital_movement') {
    if (movement.capitalMovementDirection === 'expense') return 'Paid'
    return movement.capitalMovementDirection === 'withdrawal' ? 'Withdrawn' : 'Deposited'
  }

  if (movement.type === 'treasury_interest_earned' && movement.reversalOfTransactionId) {
    return 'Reversal posted'
  }

  if (movement.type === 'treasury_interest_earned' && movement.reversedByTransactionId) {
    return 'Reversed'
  }

  return 'Posted'
}

function canReverseInterest(movement: TreasuryMovement) {
  return movement.type === 'treasury_interest_earned'
    && !movement.reversalOfTransactionId
    && !movement.reversedByTransactionId
}

function canDeleteMovement(movement: TreasuryMovement) {
  return (movement.type === 'treasury_adjustment' || movement.type === 'treasury_capital_movement')
    && !movement.reversalOfTransactionId
    && !movement.reversedByTransactionId
}

const MOVEMENT_CATEGORY_OPTIONS: Array<{ label: string; value: TreasuryMovementCategory }> = [
  { label: 'Loan disbursements', value: 'loan_disbursement' },
  { label: 'Disbursement reversals', value: 'disbursement_reversal' },
  { label: 'Loan payments', value: 'loan_payment' },
  { label: 'Payment reversals', value: 'payment_reversal' },
  { label: 'Interest earned', value: 'interest_earned' },
  { label: 'Interest reversals', value: 'interest_reversal' },
  { label: 'Reconciliation credits', value: 'reconciliation_credit' },
  { label: 'Reconciliation debits', value: 'reconciliation_debit' },
  { label: 'Capital deposits', value: 'capital_deposit' },
  { label: 'Capital withdrawals', value: 'capital_withdrawal' },
  { label: 'Business expenses', value: 'business_expense' },
  { label: 'Profit reclassifications', value: 'excess_profit_reclassification' },
  { label: 'Profit reclassification reversals', value: 'excess_profit_reversal' },
  { label: 'Reward expenses', value: 'reward_expense' },
]

const MOVEMENT_DIRECTION_OPTIONS: Array<{ label: string; value: TreasuryMovementDirection }> = [
  { label: 'Money in', value: 'in' },
  { label: 'Money out', value: 'out' },
  { label: 'Neutral', value: 'neutral' },
]

export function TreasuryWorkspace() {
  const { dismiss, loading: showLoading, update } = useToast()
  const [treasury, setTreasury] = useState<Treasury | null>(null)
  const [movements, setMovements] = useState<TreasuryMovement[]>([])
  const [movementPage, setMovementPage] = useState(1)
  const [movementTotal, setMovementTotal] = useState(0)
  const [movementTotalPages, setMovementTotalPages] = useState(0)
  const [form, setForm] = useState<TreasuryFormState>(() => buildInitialForm(null))
  const [interestForm, setInterestForm] = useState<InterestFormState>(() => buildInitialInterestForm())
  const [adjustmentForm, setAdjustmentForm] = useState<AdjustmentFormState>(() => buildInitialAdjustmentForm())
  const [capitalMovementForm, setCapitalMovementForm] = useState<CapitalMovementFormState>(() => buildInitialCapitalMovementForm())
  const [selectedInterest, setSelectedInterest] = useState<TreasuryMovement | null>(null)
  const [selectedDeleteMovement, setSelectedDeleteMovement] = useState<TreasuryMovement | null>(null)
  const [reversalReason, setReversalReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [posting, setPosting] = useState(false)
  const [adjusting, setAdjusting] = useState(false)
  const [movingCapital, setMovingCapital] = useState(false)
  const [reversing, setReversing] = useState(false)
  const [deletingMovement, setDeletingMovement] = useState(false)
  const [editAccountOpen, setEditAccountOpen] = useState(false)
  const [postInterestOpen, setPostInterestOpen] = useState(false)
  const [adjustmentOpen, setAdjustmentOpen] = useState(false)
  const [capitalMovementOpen, setCapitalMovementOpen] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [postingError, setPostingError] = useState('')
  const [adjustmentError, setAdjustmentError] = useState('')
  const [capitalMovementError, setCapitalMovementError] = useState('')
  const [reversalError, setReversalError] = useState('')
  const [nameError, setNameError] = useState('')
  const [openingBalanceError, setOpeningBalanceError] = useState('')
  const [interestAmountError, setInterestAmountError] = useState('')
  const [interestDateError, setInterestDateError] = useState('')
  const [reloadToken, setReloadToken] = useState(0)
  const [movementCategory, setMovementCategory] = useState('all')
  const [movementDirection, setMovementDirection] = useState('all')
  const [movementFrom, setMovementFrom] = useState('')
  const [movementTo, setMovementTo] = useState('')
  const [movementSearchQuery, setMovementSearchQuery] = useState('')
  const [movementSearch, setMovementSearch] = useState('')
  const [movementFiltersOpen, setMovementFiltersOpen] = useState(false)

  const movementFilters: TreasuryMovementFilters = useMemo(() => ({
    categories: movementCategory !== 'all' ? [movementCategory as TreasuryMovementCategory] : undefined,
    directions: movementDirection !== 'all' ? [movementDirection as TreasuryMovementDirection] : undefined,
    from: movementFrom || undefined,
    to: movementTo || undefined,
    search: movementSearch || undefined,
  }), [movementCategory, movementDirection, movementFrom, movementSearch, movementTo])
  const activeMovementFilterCount = [
    movementFilters.categories?.length,
    movementFilters.directions?.length,
    movementFilters.from,
    movementFilters.to,
    movementFilters.search,
  ].filter(Boolean).length
  const hasActiveMovementFilters = Boolean(
    movementFilters.categories?.length
    || movementFilters.directions?.length
    || movementFilters.from
    || movementFilters.to
    || movementFilters.search,
  )
  const movementDateRangeError = movementFrom && movementTo && movementFrom > movementTo
    ? 'Start date cannot be after the end date.'
    : ''

  const loadVersion = useRef(0)
  const loadTreasuryData = useCallback(async () => {
    const version = ++loadVersion.current
    const nextTreasury = await getTreasury()
    if (version !== loadVersion.current) return
    const movementResult = nextTreasury.isConfigured && nextTreasury.account && !movementDateRangeError
      ? await getTreasuryMovements(movementPage, 25, movementFilters)
      : { items: [], total: 0, totalPages: 0 }

    if (version !== loadVersion.current) return
    setTreasury(nextTreasury)
    setMovements(movementResult.items)
    setMovementTotal(movementResult.total)
    setMovementTotalPages(movementResult.totalPages)
    setForm(buildInitialForm(nextTreasury))
    setNameError('')
    setOpeningBalanceError('')
  }, [
    movementDateRangeError,
    movementFilters,
    movementPage,
  ])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      setLoading(true)
      setLoadError('')

      try {
        await loadTreasuryData()
      } catch (caughtError) {
        if (!cancelled) {
          setLoadError(caughtError instanceof Error ? caughtError.message : 'Unable to load Treasury.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void load()

    return () => {
      cancelled = true
      loadVersion.current += 1
    }
  }, [loadTreasuryData, reloadToken])

  const updateField = (field: keyof TreasuryFormState, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setSubmitError('')
    if (field === 'name') {
      setNameError('')
    }
    if (field === 'openingBalance') {
      setOpeningBalanceError('')
    }
  }

  const changeMovementFilter = (apply: () => void) => {
    apply()
    setMovementPage(1)
  }

  const applyMovementSearch = () => {
    changeMovementFilter(() => setMovementSearch(movementSearchQuery.trim()))
  }

  const resetMovementFilters = () => {
    setMovementCategory('all')
    setMovementDirection('all')
    setMovementFrom('')
    setMovementTo('')
    setMovementSearchQuery('')
    setMovementSearch('')
    setMovementPage(1)
  }

  const updateInterestField = (field: keyof InterestFormState, value: string) => {
    setInterestForm((current) => ({ ...current, [field]: value }))
    setPostingError('')
    if (field === 'amount') {
      setInterestAmountError('')
    }
    if (field === 'occurredAt') {
      setInterestDateError('')
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const name = form.name.trim()
    if (!name) {
      setNameError('Treasury name is required.')
      return
    }

    const isConfigured = treasury?.isConfigured && treasury.account
    const parsedOpeningBalance = isConfigured ? null : parseAmount(form.openingBalance)
    if (parsedOpeningBalance?.error) {
      setOpeningBalanceError(parsedOpeningBalance.error)
      return
    }

    setSaving(true)
    setSubmitError('')
    const toastId = showLoading(isConfigured ? 'Saving Treasury...' : 'Creating Treasury...')

    try {
      const nextTreasury = await updateTreasury({
        name,
        openingBalance: isConfigured ? undefined : parsedOpeningBalance?.value,
      })
      setTreasury(nextTreasury)
      setForm(buildInitialForm(nextTreasury))
      if (isConfigured) {
        setEditAccountOpen(false)
      }
      update(toastId, isConfigured ? 'Treasury updated.' : 'Treasury created.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setSubmitError(caughtError instanceof Error ? caughtError.message : 'Unable to save Treasury.')
    } finally {
      setSaving(false)
    }
  }

  const handlePostInterest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const parsedAmount = parsePositiveAmount(interestForm.amount)
    if (parsedAmount.error) {
      setInterestAmountError(parsedAmount.error)
      return
    }

    const parsedDate = parsePostingDate(interestForm.occurredAt)
    if (parsedDate.error) {
      setInterestDateError(parsedDate.error)
      return
    }

    setPosting(true)
    setPostingError('')
    const toastId = showLoading('Posting interest...')

    try {
      await createTreasuryPosting({
        kind: 'interest_earned',
        amount: parsedAmount.value!,
        occurredAt: parsedDate.value!,
        description: interestForm.description.trim() || undefined,
      })
      await loadTreasuryData()
      setInterestForm(buildInitialInterestForm())
      setPostInterestOpen(false)
      update(toastId, 'Interest posted.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setPostingError(caughtError instanceof Error ? caughtError.message : 'Unable to post interest.')
    } finally {
      setPosting(false)
    }
  }

  const handleAdjustment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsedAmount = parsePositiveAmount(adjustmentForm.amount, 'Adjustment amount')
    const parsedDate = parsePostingDate(adjustmentForm.occurredAt)
    if (parsedAmount.error || parsedDate.error || !adjustmentForm.reason.trim()) {
      setAdjustmentError(parsedAmount.error || parsedDate.error || 'Adjustment reason is required.')
      return
    }
    setAdjusting(true)
    setAdjustmentError('')
    const toastId = showLoading('Posting reconciliation adjustment...')
    try {
      await createTreasuryAdjustment({
        direction: adjustmentForm.direction,
        amount: parsedAmount.value!,
        occurredAt: parsedDate.value!,
        reason: adjustmentForm.reason.trim(),
      })
      await loadTreasuryData()
      setAdjustmentForm(buildInitialAdjustmentForm())
      setAdjustmentOpen(false)
      update(toastId, 'Reconciliation adjustment posted.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setAdjustmentError(caughtError instanceof Error ? caughtError.message : 'Unable to post adjustment.')
    } finally {
      setAdjusting(false)
    }
  }

  const handleCapitalMovement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsedAmount = parsePositiveAmount(capitalMovementForm.amount, 'Treasury movement amount')
    const parsedDate = parsePostingDate(capitalMovementForm.occurredAt)
    if (parsedAmount.error || parsedDate.error || !capitalMovementForm.reason.trim()) {
      setCapitalMovementError(parsedAmount.error || parsedDate.error || 'Treasury movement reason is required.')
      return
    }
    if (exceedsTreasuryBalance(capitalMovementForm.amount, capitalMovementForm.direction, treasury?.account?.balanceMinor ?? 0)) {
      setCapitalMovementError('Amount cannot exceed the available Treasury balance.')
      return
    }

    setMovingCapital(true)
    setCapitalMovementError('')
    const actionLabel = getCapitalMovementActionLabel(capitalMovementForm.direction)
    const toastId = showLoading(`Posting ${actionLabel}...`)
    try {
      await createTreasuryCapitalMovement({
        direction: capitalMovementForm.direction,
        amount: parsedAmount.value!,
        occurredAt: parsedDate.value!,
        reason: capitalMovementForm.reason.trim(),
      })
      await loadTreasuryData()
      setCapitalMovementForm(buildInitialCapitalMovementForm())
      setCapitalMovementOpen(false)
      update(toastId, `${actionLabel.charAt(0).toUpperCase()}${actionLabel.slice(1)} posted.`, { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setCapitalMovementError(caughtError instanceof Error ? caughtError.message : 'Unable to post Treasury movement.')
    } finally {
      setMovingCapital(false)
    }
  }

  const openCapitalMovement = () => {
    setCapitalMovementForm(buildInitialCapitalMovementForm())
    setCapitalMovementError('')
    setCapitalMovementOpen(true)
  }

  const closeCapitalMovement = () => {
    if (!movingCapital) setCapitalMovementOpen(false)
  }

  const openAdjustment = () => {
    setAdjustmentForm(buildInitialAdjustmentForm())
    setAdjustmentError('')
    setAdjustmentOpen(true)
  }

  const closeAdjustment = () => {
    if (!adjusting) setAdjustmentOpen(false)
  }

  const openInterestReversal = (movement: TreasuryMovement) => {
    setSelectedInterest(movement)
    setReversalReason('')
    setReversalError('')
  }

  const closeInterestReversal = () => {
    if (!reversing) {
      setSelectedInterest(null)
      setReversalReason('')
      setReversalError('')
    }
  }

  const handleInterestReversal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedInterest) return
    const reason = reversalReason.trim()
    if (!reason) {
      setReversalError('Reversal reason is required.')
      return
    }

    setReversing(true)
    setReversalError('')
    const toastId = showLoading('Reversing Treasury interest...')
    try {
      await reverseTreasuryInterest(selectedInterest.id, reason)
      await loadTreasuryData()
      setSelectedInterest(null)
      setReversalReason('')
      update(toastId, 'Treasury interest reversed.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      dismiss(toastId)
      setReversalError(caughtError instanceof Error ? caughtError.message : 'Unable to reverse Treasury interest.')
    } finally {
      setReversing(false)
    }
  }

  const handleDeleteMovement = async () => {
    if (!selectedDeleteMovement) return

    setDeletingMovement(true)
    const toastId = showLoading('Deleting Treasury movement...')
    try {
      await deleteTreasuryMovement(selectedDeleteMovement.id)
      setSelectedDeleteMovement(null)

      if (movements.length === 1 && movementPage > 1) {
        setMovementPage((current) => Math.max(current - 1, 1))
      } else {
        await loadTreasuryData()
      }

      update(toastId, 'Treasury movement deleted.', { tone: 'success', title: 'Success' })
    } catch (caughtError) {
      update(
        toastId,
        caughtError instanceof Error ? caughtError.message : 'Unable to delete Treasury movement.',
        { tone: 'error', title: 'Delete failed' },
      )
    } finally {
      setDeletingMovement(false)
    }
  }

  const openPostInterest = () => {
    setInterestForm(buildInitialInterestForm())
    setPostingError('')
    setInterestAmountError('')
    setInterestDateError('')
    setPostInterestOpen(true)
  }

  const openEditAccount = () => {
    setForm(buildInitialForm(treasury))
    setSubmitError('')
    setNameError('')
    setEditAccountOpen(true)
  }

  const closeEditAccount = () => {
    if (saving) {
      return
    }

    setEditAccountOpen(false)
  }

  const closePostInterest = () => {
    if (posting) {
      return
    }

    setPostInterestOpen(false)
  }

  const hasAccount = Boolean(treasury?.isConfigured && treasury.account && treasury.capitalSummary)
  if (loading && !hasAccount) {
    return (
      <PageContainer className="stack">
        <LoadingState title="Loading Treasury" description="Fetching the lending fund account." />
      </PageContainer>
    )
  }

  if (loadError && !hasAccount) {
    return (
      <PageContainer className="stack">
        <ErrorState
          title="Unable to load Treasury"
          description={loadError}
          action={(
            <Button
              className={styles.iconButton}
              onClick={() => setReloadToken((current) => current + 1)}
              aria-label="Try again"
              title="Try again"
            >
              <RefreshCw aria-hidden="true" size={16} />
            </Button>
          )}
        />
      </PageContainer>
    )
  }

  const isConfigured = Boolean(treasury?.isConfigured && treasury.account)
  const account = treasury?.account ?? null
  const capitalSummary = treasury?.capitalSummary ?? null
  const hasNameChange = isConfigured && account ? form.name.trim() !== account.name : true
  const capitalMovementExceedsBalance = account
    ? exceedsTreasuryBalance(capitalMovementForm.amount, capitalMovementForm.direction, account.balanceMinor)
    : false

  return (
    <PageContainer className="stack">
      {isConfigured && account && capitalSummary ? (
        <section className={styles.bankTile} aria-label="Treasury fund account">
          <div className={styles.bankTileContent}>
            <div>
              <span className={styles.balanceLabel}>
                Available balance{loadError ? ' (last loaded)' : ''}
              </span>
              <strong className={styles.balanceValue}>{formatCurrency(account.balance, account.currency)}</strong>
            </div>

            <dl className={styles.bankMetaGrid}>
              <div>
                <dt>Reference ID</dt>
                <dd>**** {account.id.slice(-4).toUpperCase()}</dd>
              </div>
              <div>
                <dt>Account type</dt>
                <dd>{account.type}</dd>
              </div>
              <div>
                <dt>Currency</dt>
                <dd>{account.currency}</dd>
              </div>
            </dl>
          </div>

          <div className={styles.bankActions}>
            <Button
              className={`${styles.bankActionButton} ${styles.bankActionEdit} ${styles.iconButton}`}
              onClick={openEditAccount}
              disabled={loading || Boolean(loadError)}
              aria-label="Edit account"
              title="Edit account"
            >
              <SquarePen aria-hidden="true" size={16} />
              <span className={styles.bankActionLabel}>Edit account</span>
            </Button>
            <Button
              className={`${styles.bankActionButton} ${styles.bankActionInterest} ${styles.iconButton}`}
              onClick={openPostInterest}
              disabled={loading || Boolean(loadError)}
              aria-label="Post interest"
              title="Post interest"
            >
              <HandCoins aria-hidden="true" size={16} />
              <span className={styles.bankActionLabel}>Post interest</span>
            </Button>
            <Button
              className={`${styles.bankActionButton} ${styles.bankActionCapital} ${styles.iconButton}`}
              onClick={openCapitalMovement}
              disabled={loading || Boolean(loadError)}
              aria-label="Treasury movement"
              title="Deposit capital, withdraw capital, or post a business expense"
            >
              <ArrowLeftRight aria-hidden="true" size={16} />
              <span className={styles.bankActionLabel}>Treasury movement</span>
            </Button>
            <Button
              className={`${styles.bankActionButton} ${styles.bankActionAdjustment} ${styles.iconButton}`}
              onClick={openAdjustment}
              disabled={loading || Boolean(loadError)}
              aria-label="Reconciliation adjustment"
              title="Reconciliation adjustment"
            >
              <Scale aria-hidden="true" size={16} />
              <span className={styles.bankActionLabel}>Reconciliation adjustment</span>
            </Button>
            <ProtectedLink
              href="/treasury/historical-excess"
              className={`button-secondary ui-button ${styles.bankActionButton} ${styles.bankActionReview} ${styles.iconLink}`}
              aria-label="Historical excess review"
              title="Historical excess review"
            >
              <ListChecks aria-hidden="true" size={16} />
              <span className={styles.bankActionLabel}>Historical excess review</span>
            </ProtectedLink>
          </div>

          <div className={styles.bankDecoration} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </section>
      ) : (
        <Card
          title="Set up fund account"
          description="Create the internal bank account used for lending cash movement."
        >
            {submitError ? <ErrorBanner title="Unable to save Treasury" message={submitError} /> : null}

            <div className="notice">
              Treasury is not configured. Loan approvals and payments require a Treasury account.
            </div>

            <form className="stack" onSubmit={(event) => void handleSubmit(event)}>
              <div className="grid two">
                <Input
                  id="treasury-name"
                  label="Treasury name"
                  value={form.name}
                  error={nameError}
                  onChange={(event) => updateField('name', event.target.value)}
                />
                <Input
                  id="treasury-opening-balance"
                  label="Opening balance"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={form.openingBalance}
                  error={openingBalanceError}
                  hint="Initial cash on hand for Treasury. This is separate from the Original capital accounting baseline in Settings."
                  onChange={(event) => updateField('openingBalance', event.target.value)}
                />
              </div>

              <div className={`ui-card__actions ${styles.formActions}`}>
                <Button
                  type="submit"
                  className={styles.iconButton}
                  disabled={saving}
                  aria-label="Create Treasury"
                  title="Create Treasury"
                >
                  <PlusCircle aria-hidden="true" size={16} />
                </Button>
              </div>
            </form>
        </Card>
      )}

      {isConfigured && account && capitalSummary ? (
        <>
          <section className={styles.capitalOverview} aria-label="Capital overview">
            <span className={styles.capitalOverviewEyebrow}>Capital overview</span>
            <dl className={styles.capitalSummaryGrid}>
              <div>
                <dt>Original capital</dt>
                <dd>{formatCurrency(capitalSummary.originalCapitalMinor / 100, account.currency)}</dd>
              </div>
              <div>
                <dt>Capital deposits</dt>
                <dd>{formatCurrency(capitalSummary.capitalDepositsMinor / 100, account.currency)}</dd>
              </div>
              <div>
                <dt>Capital withdrawals</dt>
                <dd>{formatCurrency(capitalSummary.capitalWithdrawalsMinor / 100, account.currency)}</dd>
              </div>
              <div className={styles.currentContributedCapital}>
                <dt>Current contributed capital</dt>
                <dd>{formatCurrency(capitalSummary.currentContributedCapitalMinor / 100, account.currency)}</dd>
              </div>
            </dl>
          </section>

          <div className={styles.movementToolbar}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={movementFiltersOpen}
              onClick={() => setMovementFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal aria-hidden="true" size={15} />
              {activeMovementFilterCount > 0 ? `Filters (${activeMovementFilterCount})` : 'Filters'}
            </Button>
          </div>

          {movementFiltersOpen ? (
            <Card className={styles.filterCard}>
              <form
                className={styles.filterBar}
                role="search"
                aria-label="Filter Treasury transactions"
                onSubmit={(event: FormEvent<HTMLFormElement>) => {
                  event.preventDefault()
                  applyMovementSearch()
                }}
              >
                <Select
                  id="treasuryMovementCategory"
                  label="Category"
                  value={movementCategory}
                  onChange={(event) => changeMovementFilter(() => setMovementCategory(event.target.value))}
                >
                  <option value="all">All categories</option>
                  {MOVEMENT_CATEGORY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </Select>
                <Select
                  id="treasuryMovementDirection"
                  label="Direction"
                  value={movementDirection}
                  onChange={(event) => changeMovementFilter(() => setMovementDirection(event.target.value))}
                >
                  <option value="all">All directions</option>
                  {MOVEMENT_DIRECTION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </Select>
                <Input
                  id="treasuryMovementFrom"
                  label="From date"
                  type="date"
                  value={movementFrom}
                  onChange={(event) => changeMovementFilter(() => setMovementFrom(event.target.value))}
                />
                <Input
                  id="treasuryMovementTo"
                  label="To date"
                  type="date"
                  value={movementTo}
                  error={movementDateRangeError || undefined}
                  onChange={(event) => changeMovementFilter(() => setMovementTo(event.target.value))}
                />
                <Input
                  id="treasuryMovementSearch"
                  label="Search description"
                  type="search"
                  autoComplete="off"
                  placeholder="Description keyword"
                  value={movementSearchQuery}
                  onChange={(event) => setMovementSearchQuery(event.target.value)}
                />
                <div className={styles.filterActions}>
                  <Button type="submit" variant="secondary" disabled={Boolean(movementDateRangeError)}>
                    Apply filters
                  </Button>
                  <Button type="button" variant="ghost" onClick={resetMovementFilters}>
                    Reset
                  </Button>
                </div>
              </form>
            </Card>
          ) : null}

          {loading && movements.length === 0 ? (
            <LoadingState title="Loading transactions" variant="table" />
          ) : loadError ? (
            <ErrorState
              title="Unable to refresh Treasury"
              description={loadError}
              action={<Button variant="secondary" onClick={() => setReloadToken((current) => current + 1)}>Retry</Button>}
            />
          ) : movements.length === 0 ? (
            <EmptyState
              title={movementDateRangeError
                ? 'Check your date range'
                : hasActiveMovementFilters ? 'No movements match your filters' : 'No Treasury movements yet'}
              description={movementDateRangeError
                ? 'The selected start date is after the end date, so no results are shown.'
                : hasActiveMovementFilters
                  ? 'Adjust the category, direction, dates, or description search and try again.'
                  : 'Disbursements, payments, capital movements, reversals, and earned interest will appear here.'}
              action={movementDateRangeError || hasActiveMovementFilters
                ? <Button variant="secondary" onClick={resetMovementFilters}>Clear filters</Button>
                : undefined}
            />
          ) : (
            <TableShell label="Treasury transaction ledger" title="Transaction Ledger" aria-busy={loading} inert={loading}>
              <table>
                <thead>
                  <tr>
                    <th>Recorded</th>
                    <th>Description</th>
                    <th>Type</th>
                    <th className={styles.amountColumn}>Amount</th>
                    <th>Status</th>
                    <th className={styles.actionColumn}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((movement) => (
                    <tr key={movement.id}>
                      <td>
                        <div>{formatDateTime(movement.createdAt)}</div>
                      </td>
                      <td>
                        <div className={styles.movementDescriptionContent}>
                          <div className={styles.movementDescription}>
                            {movement.description || formatMovementType(movement)}
                          </div>
                          {movement.borrowerDisplayName ? (
                            <div className="micro-copy">{movement.borrowerDisplayName}</div>
                          ) : null}
                          {movement.loanId && movement.loanNumber ? (
                            <div className="micro-copy">
                              <ProtectedLink href={`/loans/${movement.loanId}`} className={styles.loanLink}>
                                {movement.loanNumber}
                              </ProtectedLink>
                            </div>
                          ) : null}
                          {movement.reversalOfTransactionId ? (
                            <div className="muted micro-copy">Reversal movement</div>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        <Badge tone={movement.direction === 'neutral' ? 'neutral' : movement.direction === 'in' ? 'success' : 'warning'}>
                          {formatMovementType(movement)}
                        </Badge>
                      </td>
                      <td
                        className={
                          movement.direction === 'neutral'
                            ? styles.neutralAmount
                            : movement.direction === 'in' ? styles.positiveAmount : styles.negativeAmount
                        }
                      >
                        {movement.direction === 'neutral'
                          ? formatCurrency(movement.amount, account.currency)
                          : formatSignedCurrency(movement.signedAmount, account.currency)}
                      </td>
                      <td>
                        <span className={styles.statusText}>{getMovementStatus(movement)}</span>
                      </td>
                      <td className={styles.actionColumn}>
                        <div className={styles.rowActions}>
                          {canReverseInterest(movement) ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => openInterestReversal(movement)}
                              aria-label={`Reverse ${movement.description || 'interest posting'}`}
                              title="Reverse interest posting"
                            >
                              <RotateCcw aria-hidden="true" size={15} />
                            </Button>
                          ) : null}
                          {canDeleteMovement(movement) ? (
                            <Button
                              type="button"
                              variant="ghost"
                              className={`table-action-icon ${styles.deleteIconButton}`}
                              onClick={() => setSelectedDeleteMovement(movement)}
                              aria-label={`Delete ${movement.description || formatMovementType(movement)}`}
                              title="Delete Treasury movement"
                            >
                              <DeleteIcon />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableShell>
          )}

          {!loading && !loadError && movementTotal > 0 ? (
            <Pagination
              page={movementPage}
              totalPages={movementTotalPages}
              totalItems={movementTotal}
              itemLabel="movements"
              loading={loading}
              onPageChange={setMovementPage}
            />
          ) : null}

          <Dialog
            id="treasury-interest-reversal-dialog"
            open={Boolean(selectedInterest)}
            title="Reverse interest posting?"
            description="This debits Treasury and removes the selected amount from recognized interest profit."
            onClose={closeInterestReversal}
          >
            <form className="stack" onSubmit={(event) => void handleInterestReversal(event)}>
              {reversalError ? <ErrorBanner title="Interest reversal failed" message={reversalError} /> : null}
              {selectedInterest ? (
                <div className="notice danger">
                  {formatCurrency(selectedInterest.amount, account.currency)} will be reversed with a linked audit entry.
                </div>
              ) : null}
              <Textarea
                id="treasury-interest-reversal-reason"
                label="Required reason"
                rows={3}
                value={reversalReason}
                onChange={(event) => setReversalReason(event.target.value)}
              />
              <div className={`ui-card__actions ${styles.modalActions}`}>
                <Button type="button" variant="secondary" disabled={reversing} onClick={closeInterestReversal}>Cancel</Button>
                <Button type="submit" disabled={reversing}>{reversing ? 'Reversing…' : 'Reverse interest'}</Button>
              </div>
            </form>
          </Dialog>

          <ConfirmationDialog
            open={Boolean(selectedDeleteMovement)}
            title="Delete Treasury movement?"
            message={selectedDeleteMovement && account
              ? `Delete ${formatMovementType(selectedDeleteMovement).toLowerCase()} of ${formatCurrency(selectedDeleteMovement.amount, account.currency)}? Its Treasury balance effect will be undone. This action cannot be reversed.`
              : 'Delete this Treasury movement? Its balance effect will be undone. This action cannot be reversed.'}
            confirmLabel={deletingMovement ? 'Deleting…' : 'Delete'}
            cancelLabel="Cancel"
            destructive
            confirmDisabled={deletingMovement}
            onConfirm={() => void handleDeleteMovement()}
            onClose={() => {
              if (!deletingMovement) setSelectedDeleteMovement(null)
            }}
          />

          <Dialog
            id="treasury-capital-movement-dialog"
            open={capitalMovementOpen}
            title="Treasury movement"
            description="Record owner capital or business expenses moving through the lending fund. This updates calculated lending cash."
            onClose={closeCapitalMovement}
          >
            <form className="stack" onSubmit={(event) => void handleCapitalMovement(event)}>
              {capitalMovementError ? <ErrorBanner title="Treasury movement failed" message={capitalMovementError} /> : null}
              <div className="grid two">
                <SearchableSelect
                  id="treasury-capital-movement-direction"
                  label="Type"
                  options={[
                    { value: 'deposit', label: 'Deposit capital' },
                    { value: 'withdrawal', label: 'Withdraw capital' },
                    { value: 'expense', label: 'Business expense' },
                  ]}
                  value={capitalMovementForm.direction}
                  onChange={(value) => setCapitalMovementForm((current) => ({ ...current, direction: value as CapitalMovementDirection }))}
                />
                <Input
                  id="treasury-capital-movement-date"
                  label="Posting date"
                  type="date"
                  value={capitalMovementForm.occurredAt}
                  onChange={(event) => setCapitalMovementForm((current) => ({ ...current, occurredAt: event.target.value }))}
                />
              </div>
              <div className={styles.amountField}>
                <Input
                  id="treasury-capital-movement-amount"
                  label="Amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  value={capitalMovementForm.amount}
                  error={capitalMovementExceedsBalance ? 'Amount cannot exceed the available Treasury balance.' : undefined}
                  onChange={(event) => setCapitalMovementForm((current) => ({ ...current, amount: event.target.value }))}
                />
                <span className={styles.quickAmountHint}>
                  {capitalMovementForm.direction === 'deposit'
                    ? 'Add to amount · Max is available for withdrawals and expenses'
                    : `Add to amount · Available: ${formatCurrency(account.balanceMinor / 100, account.currency)}`}
                </span>
                <div className={styles.quickAmounts} role="group" aria-label="Treasury movement amount shortcuts">
                  {CAPITAL_MOVEMENT_QUICK_AMOUNTS.map((amount) => (
                    <Button
                      key={amount}
                      type="button"
                      size="sm"
                      variant="secondary"
                      aria-label={`Add ${formatCurrency(amount, account.currency)} to amount`}
                      disabled={movingCapital || exceedsTreasuryBalance(
                        addCapitalMovementAmount(capitalMovementForm.amount, amount),
                        capitalMovementForm.direction,
                        account.balanceMinor,
                      )}
                      onClick={() => setCapitalMovementForm((current) => ({
                        ...current,
                        amount: addCapitalMovementAmount(current.amount, amount),
                      }))}
                    >
                      {formatCurrency(amount, account.currency)}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label={capitalMovementForm.direction === 'deposit'
                      ? 'Max is available for withdrawals and expenses'
                      : `Set amount to available balance ${formatCurrency(account.balanceMinor / 100, account.currency)}`}
                    disabled={movingCapital || capitalMovementForm.direction === 'deposit' || account.balanceMinor <= 0}
                    onClick={() => setCapitalMovementForm((current) => ({
                      ...current,
                      amount: String(account.balanceMinor / 100),
                    }))}
                  >
                    Max
                  </Button>
                </div>
              </div>
              <Textarea
                id="treasury-capital-movement-reason"
                label="Required reason"
                rows={3}
                value={capitalMovementForm.reason}
                onChange={(event) => setCapitalMovementForm((current) => ({ ...current, reason: event.target.value }))}
              />
              <div className={`ui-card__actions ${styles.modalActions}`}>
                <Button type="button" variant="secondary" disabled={movingCapital} onClick={closeCapitalMovement}>Cancel</Button>
                <Button type="submit" disabled={movingCapital || capitalMovementExceedsBalance}>{movingCapital ? 'Posting…' : 'Post Treasury movement'}</Button>
              </div>
            </form>
          </Dialog>

          <Dialog
            id="treasury-reconciliation-adjustment-dialog"
            open={adjustmentOpen}
            title="Reconciliation adjustment"
            description="Correct the recorded balance after verifying Treasury. Do not use this for owner deposits or withdrawals."
            onClose={closeAdjustment}
          >
            <form className="stack" onSubmit={(event) => void handleAdjustment(event)}>
              {adjustmentError ? <ErrorBanner title="Reconciliation action failed" message={adjustmentError} /> : null}
              <div className="grid two">
                <SearchableSelect
                  id="treasury-adjustment-direction"
                  label="Direction"
                  options={[{ value: 'credit', label: 'Credit Treasury' }, { value: 'debit', label: 'Debit Treasury' }]}
                  value={adjustmentForm.direction}
                  onChange={(value) => setAdjustmentForm((current) => ({ ...current, direction: value as 'credit' | 'debit' }))}
                />
                <Input
                  id="treasury-adjustment-amount"
                  label="Amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  value={adjustmentForm.amount}
                  onChange={(event) => setAdjustmentForm((current) => ({ ...current, amount: event.target.value }))}
                />
                <Input
                  id="treasury-adjustment-date"
                  label="Posting date"
                  type="date"
                  value={adjustmentForm.occurredAt}
                  onChange={(event) => setAdjustmentForm((current) => ({ ...current, occurredAt: event.target.value }))}
                />
              </div>
              <Textarea
                id="treasury-adjustment-reason"
                label="Required reason"
                rows={3}
                value={adjustmentForm.reason}
                onChange={(event) => setAdjustmentForm((current) => ({ ...current, reason: event.target.value }))}
              />
              <div className={`ui-card__actions ${styles.modalActions}`}>
                <Button type="button" variant="secondary" disabled={adjusting} onClick={closeAdjustment}>Cancel</Button>
                <Button type="submit" disabled={adjusting}>{adjusting ? 'Posting…' : 'Post adjustment'}</Button>
              </div>
            </form>
          </Dialog>

          <Dialog
            id="treasury-edit-account-dialog"
            open={editAccountOpen}
            title="Edit account"
            description="Update the Treasury account name shown on this fund tile."
            onClose={closeEditAccount}
          >
            <form className="stack" onSubmit={(event) => void handleSubmit(event)}>
              {submitError ? <ErrorBanner title="Unable to save Treasury" message={submitError} /> : null}

              <Input
                id="treasury-edit-name"
                label="Account name"
                value={form.name}
                error={nameError}
                onChange={(event) => updateField('name', event.target.value)}
              />

              <div className={`ui-card__actions ${styles.modalActions}`}>
                <Button
                  type="button"
                  variant="secondary"
                  className={styles.iconButton}
                  disabled={saving}
                  onClick={closeEditAccount}
                  aria-label="Cancel"
                  title="Cancel"
                >
                  <X aria-hidden="true" size={16} />
                </Button>
                <Button
                  type="submit"
                  className={styles.iconButton}
                  disabled={saving || !hasNameChange}
                  aria-label="Save account"
                  title="Save account"
                >
                  <Save aria-hidden="true" size={16} />
                </Button>
              </div>
            </form>
          </Dialog>

          <Dialog
            id="treasury-post-interest-dialog"
            open={postInterestOpen}
            title="Post interest"
            description="Record earned interest from the real digital bank account."
            onClose={closePostInterest}
          >
            <form className="stack" onSubmit={(event) => void handlePostInterest(event)}>
              {postingError ? <ErrorBanner title="Unable to post interest" message={postingError} /> : null}

              <div className={styles.postInterestIntro}>
                <div className={styles.postInterestBadge} aria-hidden="true">
                  <HandCoins size={18} />
                </div>
                <div className={styles.postInterestCopy}>
                  <strong>Direct Treasury credit</strong>
                  <p>Use this when the bank account has already earned interest and Treasury needs the matching ledger entry.</p>
                </div>
              </div>

              <div className="grid two">
                <Input
                  id="treasury-interest-amount"
                  label="Interest amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  value={interestForm.amount}
                  error={interestAmountError}
                  onChange={(event) => updateInterestField('amount', event.target.value)}
                />
                <Input
                  id="treasury-interest-date"
                  label="Posting date"
                  type="date"
                  value={interestForm.occurredAt}
                  error={interestDateError}
                  onChange={(event) => updateInterestField('occurredAt', event.target.value)}
                />
              </div>

              <Textarea
                id="treasury-interest-description"
                label="Description"
                rows={3}
                value={interestForm.description}
                onChange={(event) => updateInterestField('description', event.target.value)}
              />

              <div className={`ui-card__actions ${styles.modalActions}`}>
                <Button
                  type="button"
                  variant="secondary"
                  className={styles.postInterestAction}
                  disabled={posting}
                  onClick={closePostInterest}
                  title="Cancel"
                >
                  <X aria-hidden="true" size={16} />
                  <span>Cancel</span>
                </Button>
                <Button
                  type="submit"
                  className={`${styles.postInterestAction} ${styles.postInterestActionPrimary}`}
                  disabled={posting}
                  title="Post interest"
                >
                  <HandCoins aria-hidden="true" size={16} />
                  <span>{posting ? 'Posting…' : 'Save interest'}</span>
                </Button>
              </div>
            </form>
          </Dialog>
        </>
      ) : null}
    </PageContainer>
  )
}
