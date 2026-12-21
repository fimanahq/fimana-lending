'use client'

import { LoadingAnnouncement } from '@/components/shared/loading-announcement'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, Checkbox, EmptyState, ErrorBanner, Input, LoadingState, PageContainer, ProtectedLink, Select } from '@/components/shared'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/format'
import type { CollectionHistory, RenewalCandidate, RenewalCandidatesPage, TreasuryCutoffForecast, TreasuryCutoffPreviewInput } from '@/lib/types/forecast'
import type { LoanRecord } from '@/lib/types/lending'
import { getApprovedPendingLoans, getCollectionHistory, getRenewalCandidates, getTreasuryCutoffForecast, previewTreasuryCutoff } from '@/services/forecast'
import styles from './treasury-forecast-workspace.module.css'

type AssumptionDraft = {
  collectionRate: string
  overdueRecoveryRate: string
  treasuryCreditShare: string
  reserve: string
}
type MovementDraft = { id: number; direction: 'inflow' | 'expense'; amount: string; plannedDate: string; description: string }
type RenewalDraft = { amount: string; plannedDate: string; recordedAmount: string }

function recordedAmount(candidate: RenewalCandidate): string {
  const minor = candidate.recordedNetReleaseMinor
  if (typeof minor !== 'number' || !Number.isSafeInteger(minor) || minor <= 0) return ''
  const digits = String(minor).padStart(3, '0')
  return digits.slice(0, -2) + '.' + digits.slice(-2)
}

function money(amountMinor: number | null, currency: string) {
  return amountMinor === null ? 'Unavailable' : formatCurrency(amountMinor / 100, currency)
}

function dateLabel(dateKey: string) {
  return formatDate(`${dateKey}T12:00:00.000Z`)
}

function parseMinor(value: string, label: string, allowZero = true): number {
  const trimmed = value.trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) throw new Error(`${label} must be a nonnegative amount with at most two decimal places.`)
  const [whole, fraction = ''] = trimmed.split('.')
  const minor = BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, '0'))
  if (minor > BigInt(Number.MAX_SAFE_INTEGER) || (!allowZero && minor === BigInt(0))) {
    throw new Error(`${label} must be greater than zero and within the supported amount range.`)
  }
  return Number(minor)
}

function parseRate(value: string, label: string): number {
  const trimmed = value.trim()
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(trimmed)) throw new Error(`${label} must be a percentage from 0 to 100 with at most two decimal places.`)
  const rate = Math.round(Number(trimmed) * 100)
  if (rate > 10_000) throw new Error(`${label} cannot exceed 100%.`)
  return rate
}

function draftFromForecast(forecast: TreasuryCutoffForecast): AssumptionDraft {
  return {
    collectionRate: String(forecast.assumptions.collectionRateBps / 100),
    overdueRecoveryRate: String(forecast.assumptions.overdueRecoveryRateBps / 100),
    treasuryCreditShare: String(forecast.assumptions.treasuryCreditShareBps / 100),
    reserve: String(forecast.assumptions.reserveMinor / 100),
  }
}

function availabilityMessage(forecast: TreasuryCutoffForecast) {
  if (forecast.availability === 'treasury_unconfigured') return 'Set up Treasury before planning cash for a cutoff.'
  if (forecast.availability === 'currency_mismatch') return `Treasury uses ${forecast.treasuryCurrency ?? 'another currency'} while lending uses ${forecast.currency}. The amounts cannot be combined without an exchange-rate decision.`
  return 'There is no upcoming unpaid cutoff in the current lending currency.'
}

function matchesForecast(page: RenewalCandidatesPage, forecast: TreasuryCutoffForecast) {
  return page.currency === forecast.currency && page.referenceCutoffDate === forecast.cutoffDate && page.asOfDate === forecast.asOfDate
}

function signalLabel(candidate: RenewalCandidate) {
  if (candidate.reviewSignal === 'consider_renewal') return 'Consider renewal'
  if (candidate.reviewSignal === 'do_not_recommend_yet') return 'Do not recommend yet'
  return 'Review carefully'
}

function signalTone(candidate: RenewalCandidate): 'success' | 'warning' | 'danger' {
  if (candidate.reviewSignal === 'consider_renewal') return 'success'
  if (candidate.reviewSignal === 'do_not_recommend_yet') return 'danger'
  return 'warning'
}

const demandFields = {
  count: 'Total proposed renewals by cutoff',
  typical: 'Typical net cash per additional renewal',
  current: 'Noncash offsets against cutoff dues',
  overdue: 'Noncash offsets against overdue dues',
}
const emptyDemand = { count: '0', typical: '0', current: '0', overdue: '0' }

function HistoricalRate({ forecast, onApply }: { forecast: TreasuryCutoffForecast; onApply: (rate: string) => void }) {
  const [history, setHistory] = useState<CollectionHistory | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    getCollectionHistory().then((data) => {
      if (!active) return
      if (data.currency !== forecast.currency || data.asOfDate !== forecast.asOfDate) setFailed(true)
      else setHistory(data)
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [forecast])

  if (failed || history?.limited) return <p className={styles.muted}>{history?.limited
    ? 'History exceeds the safe sample limit.' : 'Collection history unavailable.'} Enter your own cutoff rate.</p>
  if (!history) return <p className={styles.muted}>Checking recent collections…</p>
  const rate = history.suggestedRateBps === null ? null : String(history.suggestedRateBps / 100)
  return (
    <div className={styles.history}>
      <strong>{rate === null ? 'Insufficient history for a suggestion' : `Suggested cutoff collection: ${rate}%`}</strong>
      {history.from && history.through ? <p>{dateLabel(history.from)} – {dateLabel(history.through)} · {history.cutoffCount} cutoffs · {history.installmentCount} installments</p> : null}
      {history.cutoffCount > 0 ? <p>{money(history.collectedMinor, history.currency)} allocated by cutoff ÷ {money(history.dueMinor, history.currency)} scheduled.</p> : null}
      <p>Uses the last 6 eligible Manila cutoffs within 180 days, with at least 3 required. Late postings and reversals do not count. Dates skipped for adjustments, schedule changes or incomplete records: {history.excludedCutoffs}.</p>
      {rate !== null ? <Button variant="secondary" onClick={() => onApply(rate)}>Use suggested rate</Button> : null}
    </div>
  )
}

export function TreasuryForecastWorkspace() {
  const [forecast, setForecast] = useState<TreasuryCutoffForecast | null>(null)
  const [preview, setPreview] = useState<TreasuryCutoffForecast | null>(null)
  const [candidates, setCandidates] = useState<RenewalCandidate[]>([])
  const [candidatePage, setCandidatePage] = useState(1)
  const [candidateTotalPages, setCandidateTotalPages] = useState(1)
  const [pendingLoans, setPendingLoans] = useState<LoanRecord[]>([])
  const [pendingPage, setPendingPage] = useState(1)
  const [pendingTotalPages, setPendingTotalPages] = useState(1)
  const [assumptions, setAssumptions] = useState<AssumptionDraft | null>(null)
  const [movements, setMovements] = useState<MovementDraft[]>([])
  const [renewals, setRenewals] = useState<Record<string, RenewalDraft>>({})
  const [demand, setDemand] = useState(emptyDemand)
  const [approved, setApproved] = useState<Record<string, string>>({})
  const [nextMovementId, setNextMovementId] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState<'candidates' | 'approved' | null>(null)
  const [calculating, setCalculating] = useState(false)
  const [forecastError, setForecastError] = useState('')
  const [candidateError, setCandidateError] = useState('')
  const [pendingError, setPendingError] = useState('')
  const [formError, setFormError] = useState('')
  const [previewError, setPreviewError] = useState('')
  const draftVersion = useRef(0)
  const loadVersion = useRef(0)

  const markDraftChanged = () => {
    draftVersion.current += 1
    setPreview(null)
    setFormError('')
    setPreviewError('')
  }

  const [selected, setSelected] = useState('')

  const load = useCallback(async () => {
    const currentLoad = ++loadVersion.current
    draftVersion.current += 1
    setCalculating(false)
    setLoading(true)
    setFormError('')
    setPreviewError('')
    setForecastError('')
    const [forecastResult, candidatesResult, pendingResult] = await Promise.allSettled([
      getTreasuryCutoffForecast(),
      getRenewalCandidates(),
      getApprovedPendingLoans(),
    ])
    if (currentLoad !== loadVersion.current) return
    if (forecastResult.status === 'rejected') {
      setForecast(null)
      setPreview(null)
      setForecastError(forecastResult.reason instanceof Error ? forecastResult.reason.message : 'Unable to load the Treasury forecast.')
      setLoading(false)
      return
    }
    setPreview(null)
    setSelected(forecastResult.value.cutoffDate ?? '')
    setForecast(forecastResult.value)
    setAssumptions(draftFromForecast(forecastResult.value))
    setDemand(emptyDemand)
    setApproved({})
    setRenewals({})
    setMovements([])
    setCandidatePage(1)
    setPendingPage(1)
    if (candidatesResult.status === 'fulfilled' && matchesForecast(candidatesResult.value, forecastResult.value)) {
      setCandidates(candidatesResult.value.candidates)
      setCandidateTotalPages(candidatesResult.value.pagination.totalPages)
      setCandidateError('')
    } else {
      setCandidates([])
      setCandidateTotalPages(1)
      setCandidateError(candidatesResult.status === 'fulfilled' ? 'Forecast details changed. Refresh to load matching renewal candidates.'
        : candidatesResult.reason instanceof Error ? candidatesResult.reason.message : 'Unable to load renewal candidates.')
    }
    if (pendingResult.status === 'fulfilled') {
      setPendingLoans(pendingResult.value.items)
      setPendingTotalPages(pendingResult.value.totalPages)
      setPendingError('')
    } else {
      setPendingLoans([])
      setPendingTotalPages(1)
      setPendingError(pendingResult.reason instanceof Error ? pendingResult.reason.message : 'Unable to load approved loans.')
    }
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  const loadMore = async (kind: 'candidates' | 'approved') => {
    setLoadingMore(kind)
    try {
      if (kind === 'candidates') {
        const next = await getRenewalCandidates(candidatePage + 1)
        if (!forecast || !matchesForecast(next, forecast)) throw new Error('Forecast details changed. Refresh to load matching renewal candidates.')
        setCandidates((current) => [...current, ...next.candidates])
        setCandidatePage(next.pagination.page)
        setCandidateTotalPages(next.pagination.totalPages)
        setCandidateError('')
      } else {
        const next = await getApprovedPendingLoans(pendingPage + 1)
        setPendingLoans((current) => [...current, ...next.items])
        setPendingPage(next.page)
        setPendingTotalPages(next.totalPages)
        setPendingError('')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load more loans.'
      if (kind === 'candidates') setCandidateError(message)
      else setPendingError(message)
    } finally {
      setLoadingMore(null)
    }
  }

  const addMovement = () => {
    if (!forecast?.cutoffDate) return
    setMovements((current) => [...current, {
      id: nextMovementId,
      direction: 'expense',
      amount: '',
      plannedDate: selected,
      description: '',
    }])
    setNextMovementId((current) => current + 1)
    markDraftChanged()
  }

  const updateMovement = (id: number, patch: Partial<MovementDraft>) => {
    setMovements((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item))
    markDraftChanged()
  }

  const toggleRenewal = (candidate: RenewalCandidate, checked: boolean) => {
    setRenewals((current) => {
      const next = { ...current }
      if (checked && forecast?.cutoffDate) {
        const maturityKey = candidate.maturityDate.slice(0, 10)
        const amount = recordedAmount(candidate)
        next[candidate.loanId] = {
          amount,
          recordedAmount: amount,
          plannedDate: candidate.loanStatus === 'active' && maturityKey > selected ? maturityKey : selected,
        }
      } else delete next[candidate.loanId]
      return next
    })
    markDraftChanged()
  }

  const toggleApproved = (loanId: string, checked: boolean) => {
    setApproved((current) => {
      const next = { ...current }
      if (checked && forecast?.cutoffDate) next[loanId] = selected
      else delete next[loanId]
      return next
    })
    markDraftChanged()
  }

  const calculate = async (through = selected) => {
    if (loading || !through || !forecast?.cutoffDate || !assumptions || forecast.availability !== 'ready') return
    markDraftChanged()
    setCalculating(false)
    let input: TreasuryCutoffPreviewInput
    try {
      if (Object.keys(approved).length > 50 || Object.keys(renewals).length > 50) {
        throw new Error('A scenario can include up to 50 approved releases and 50 proposed renewals.')
      }
      if (!/^\d+$/.test(demand.count) || !Number.isSafeInteger(Number(demand.count))) throw new Error('Enter a whole renewal count.')
      input = {
        renewalCount: Number(demand.count),
        typicalNetMinor: parseMinor(demand.typical, 'Typical net cash'),
        cutoffOffsetMinor: parseMinor(demand.current, 'Cutoff offsets'),
        overdueOffsetMinor: parseMinor(demand.overdue, 'Overdue offsets'),
        cutoffDate: through,
        ...(forecast.cutoffOptions?.length ? { throughCutoff: through } : {}),
        currency: forecast.currency,
        collectionRateBps: parseRate(assumptions.collectionRate, 'Cutoff collection rate'),
        overdueRecoveryRateBps: parseRate(assumptions.overdueRecoveryRate, 'Overdue recovery rate'),
        treasuryCreditShareBps: parseRate(assumptions.treasuryCreditShare, 'Treasury credit share'),
        reserveMinor: parseMinor(assumptions.reserve, 'Reserve'),
        plannedMovements: movements.map((item) => ({
          direction: item.direction,
          amountMinor: parseMinor(item.amount, 'Planned cash movement', false),
          plannedDate: item.plannedDate,
          description: item.description,
        })),
        approvedDisbursements: Object.entries(approved).map(([loanId, plannedDate]) => ({ loanId, plannedDate })),
        renewals: Object.entries(renewals).map(([sourceLoanId, draft]) => {
          const amountMinor = parseMinor(draft.amount, 'Proposed renewal', false)
          const usesOriginal = draft.recordedAmount && amountMinor === parseMinor(draft.recordedAmount, 'Recorded release')
          return {
            sourceLoanId,
            amountMinor,
            ...(usesOriginal ? { useRecordedNet: true } : {}),
            plannedDate: draft.plannedDate,
          }
        }),
      }
      for (const item of [...input.plannedMovements, ...input.approvedDisbursements, ...input.renewals]) {
        if (!item.plannedDate || item.plannedDate < forecast.asOfDate) throw new Error('Planned dates must be today or later.')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Check the scenario amounts and dates.')
      return
    }

    const request = ++requestId.current
    const calculatingVersion = ++draftVersion.current
    setCalculating(true)
    try {
      const result = await previewTreasuryCutoff(input)
      if (result.cutoffDate !== through || result.asOfDate !== forecast.asOfDate || result.currency !== forecast.currency) {
        throw new Error('Forecast changed. Refresh before planning.')
      }
      if (!result.demand) throw new Error('Renewal planning requires the updated forecast API.')
      if (draftVersion.current !== calculatingVersion) return
      setPreview(result)
    } catch (error) {
      if (draftVersion.current === calculatingVersion) {
        setPreviewError(error instanceof Error ? error.message : 'Unable to calculate this scenario.')
      }
    } finally {
      if (requestId.current === request) setCalculating(false)
    }
  }

  const requestId = useRef(0)
  const timeline = preview?.timeline ?? []
  const hasEarlier = (preview?.cutoffOptions?.indexOf(selected) ?? 0) > 0
  const visible = preview ?? (selected === forecast?.cutoffDate || !forecast?.cutoffDate ? forecast : null)
  const currency = forecast?.currency ?? 'PHP'
  const matchingPendingLoans = pendingLoans.filter((loan) => loan.loanProduct.currency === currency)

  return (
    <PageContainer className={styles.page}>
      {loadingMore ? <LoadingAnnouncement message="Loading more forecast results" /> : null}
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Planning</p>
          <h1>Forecast</h1>
          <p className={styles.lead}>Explore collections, planned cash movements, and possible renewals before committing funds.</p>
        </div>
        <div className={styles.headerActions}>

          <Button variant="secondary" onClick={() => void load()} disabled={loading || loadingMore !== null}>{forecast?.availability === 'ready' ? 'Refresh and reset plan' : 'Refresh'}</Button>
        </div>
      </header>

      {forecast?.availability === 'ready' ? (
        <div aria-busy={loading || calculating}>
          <Select id="forecast-through" label="Forecast through cutoff" disabled={loading} value={selected} onChange={event => {
            const date = event.target.value
            setSelected(date)
            void calculate(date)
          }}>
            {(forecast.cutoffOptions ?? [forecast.cutoffDate!]).map(date => <option key={date} value={date}>{dateLabel(date)}</option>)}
          </Select>
          {!forecast.cutoffOptions?.length ? <p role="status">Only the next cutoff is available on this API version.</p> : null}
          <p className={styles.muted}>Includes all unpaid installments from today through this date in Manila. Earlier overdue balances are separate. Renewal candidates use the next cutoff.</p>
          {calculating ? <LoadingAnnouncement message="Updating forecast" /> : null}
          <span>{visible ? 'Forecast through ' + dateLabel(visible.cutoffDate ?? selected) : calculating ? null : 'Check your draft and calculate to see this cutoff.'}</span>
        </div>
      ) : null}
      {loading && forecast ? <LoadingAnnouncement message="Refreshing forecast" /> : null}
      {loading && !forecast ? <LoadingState title="Loading forecast" description="Fetching Treasury, collections, and borrower evidence." /> : null}
      {forecastError ? <ErrorBanner title="Forecast unavailable" message={forecastError} action={<Button variant="secondary" onClick={() => void load()}>Retry</Button>} /> : null}

      {visible ? (
        <div className={styles.page} aria-busy={loading} inert={loading}>
          {visible.availability !== 'ready' ? <EmptyState title="No cash projection available" description={availabilityMessage(visible)} /> : null}
          <section className={styles.hero} aria-label="Forecast summary">
            <div>
              <span className={styles.heroLabel}>Treasury cash now</span>
              <strong>{money(visible.amounts.treasuryCashNowMinor, visible.treasuryCurrency ?? currency)}</strong>
              <small>Account balance · {formatDateTime(visible.generatedAt)}</small>
            </div>
            <div>
              <span className={styles.heroLabel}>At {visible.cutoffDate ? dateLabel(visible.cutoffDate) : 'next cutoff'}</span>
              <strong>{money(visible.amounts.projectedTreasuryCashMinor, currency)}</strong>
              <small>{visible.availability !== 'ready' ? 'Projection unavailable' : preview ? 'Calculated scenario cash' : 'Full scheduled collection scenario'}</small>
            </div>
            <div>
              <span className={styles.heroLabel}>Above reserve</span>
              <strong>{money(visible.amounts.cashAvailableAboveReserveMinor, currency)}</strong>
              <small>Reserve: {money(visible.assumptions.reserveMinor, currency)}</small>
            </div>
          </section>

          {visible.availability === 'ready' ? (
            <>
              {visible.amounts.reserveShortfallMinor !== null && visible.amounts.reserveShortfallMinor > 0 ? (
                <ErrorBanner title="Reserve shortfall" message={`${money(visible.amounts.reserveShortfallMinor, currency)} below the reserve in this scenario.`} />
              ) : null}
              <Card title="How the cash projection is built" description={`Collected by cutoff: ${visible.assumptions.collectionRateBps / 100}% of scheduled amounts and ${visible.assumptions.overdueRecoveryRateBps / 100}% of overdue amounts. Credited to Treasury: ${visible.assumptions.treasuryCreditShareBps / 100}%.`}>
                <dl className={styles.breakdown}>
                  <div><dt>Cash today</dt><dd>{money(visible.amounts.treasuryCashNowMinor, currency)}</dd></div>
                  <div><dt>Outstanding through cutoff</dt><dd>{money(visible.amounts.currentCutoffOutstandingMinor, currency)}</dd></div>
                  <div><dt>Assumed cutoff receipts to Treasury</dt><dd>+ {money(visible.amounts.currentCutoffTreasuryReceiptsMinor, currency)}</dd></div>
                  <div><dt>Carried overdue outstanding</dt><dd>{money(visible.amounts.carriedOverdueOutstandingMinor, currency)}</dd></div>
                  <div><dt>Assumed overdue receipts to Treasury</dt><dd>+ {money(visible.amounts.overdueTreasuryReceiptsMinor, currency)}</dd></div>
                  <div><dt>Planned other inflows</dt><dd>+ {money(visible.amounts.plannedOtherInflowsMinor, currency)}</dd></div>
                  <div><dt>Planned expenses</dt><dd>− {money(visible.amounts.plannedExpensesMinor, currency)}</dd></div>
                  <div><dt>Approved loans selected for disbursement</dt><dd>− {money(visible.amounts.selectedApprovedDisbursementsMinor, currency)}</dd></div>
                  <div><dt>Proposed renewals by cutoff</dt><dd>− {money(visible.amounts.proposedRenewalDisbursementsMinor, currency)}</dd></div>
                  {visible.demand ? <div><dt>Estimated additional renewals ({visible.demand.additionalCount})</dt><dd>− {money(visible.demand.estimatedMinor, currency)}</dd></div> : null}
                  <div className={styles.total}><dt>Projected Treasury cash</dt><dd>{money(visible.amounts.projectedTreasuryCashMinor, currency)}</dd></div>
                </dl>
              </Card>
            </>
          ) : null}
        </div>
      ) : null}

      {preview && hasEarlier ? (
        <Card title="Cash by cutoff" description="Each balance includes all receipts and dated releases through that day. Compare balances without adding them together.">
          {timeline.length === 0 ? <p role="status">{preview.timeline
            ? 'Only the selected total is shown because renewal counts and offsets have no individual dates. Use dated proposals and zero offsets for a cutoff breakdown.'
            : 'Earlier projections require the updated forecast API.'}</p> : (
            <dl className={styles.breakdown}>
              {timeline.map(row => (
                <div key={row.cutoffDate}>
                  <dt>{dateLabel(row.cutoffDate)}</dt>
                  <dd>{money(row.projectedTreasuryCashMinor, currency)}<br />
                    <small>Extra cash needed {money(row.reserveShortfallMinor, currency)}</small>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
      ) : null}

      {forecast?.availability === 'ready' && assumptions ? (
        <form className={styles.planner} aria-busy={loading} inert={loading} onSubmit={(event) => { event.preventDefault(); void calculate() }}>
          <Card title="Scenario assumptions" description="These are your assumptions, not measured probabilities. The default assumes all scheduled cutoff payments arrive and no overdue recovery.">
            <HistoricalRate forecast={forecast} onApply={(collectionRate) => {
              setAssumptions({ ...assumptions, collectionRate })
              markDraftChanged()
            }} />
            <div className={styles.fieldGrid}>
              <Input id="forecast-collection-rate" label="Cutoff collection %" type="number" min="0" max="100" step="0.01" value={assumptions.collectionRate} onChange={(event) => { setAssumptions({ ...assumptions, collectionRate: event.target.value }); markDraftChanged() }} />
              <Input id="forecast-overdue-rate" label="Overdue recovery %" type="number" min="0" max="100" step="0.01" value={assumptions.overdueRecoveryRate} onChange={(event) => { setAssumptions({ ...assumptions, overdueRecoveryRate: event.target.value }); markDraftChanged() }} />
              <Input id="forecast-treasury-share" label="Credited to Treasury %" type="number" min="0" max="100" step="0.01" value={assumptions.treasuryCreditShare} onChange={(event) => { setAssumptions({ ...assumptions, treasuryCreditShare: event.target.value }); markDraftChanged() }} />
              <Input id="forecast-reserve" label="Cash reserve" type="number" min="0" step="0.01" value={assumptions.reserve} onChange={(event) => { setAssumptions({ ...assumptions, reserve: event.target.value }); markDraftChanged() }} />
            </div>
          </Card>

          <Card title="Planned cash movements" description="Add future deposits or expenses. Items after the cutoff stay in the plan but do not change this cutoff's cash.">
            <div className={styles.rows}>
              {movements.length === 0 ? <p className={styles.muted}>No other cash movements in this scenario.</p> : null}
              {movements.map((item) => (
                <div className={styles.movementRow} key={item.id}>
                  <Select id={`movement-type-${item.id}`} label="Type" value={item.direction} onChange={(event) => updateMovement(item.id, { direction: event.target.value as MovementDraft['direction'] })}>
                    <option value="inflow">Inflow</option><option value="expense">Expense</option>
                  </Select>
                  <Input id={`movement-amount-${item.id}`} label="Amount" type="number" min="0.01" step="0.01" value={item.amount} onChange={(event) => updateMovement(item.id, { amount: event.target.value })} />
                  <Input id={`movement-date-${item.id}`} label="Planned date" type="date" min={forecast.asOfDate} value={item.plannedDate} onChange={(event) => updateMovement(item.id, { plannedDate: event.target.value })} />
                  <Input id={`movement-description-${item.id}`} label="Description" maxLength={120} value={item.description} onChange={(event) => updateMovement(item.id, { description: event.target.value })} />
                  <Button variant="ghost" className={styles.removeButton} onClick={() => { setMovements((current) => current.filter((row) => row.id !== item.id)); markDraftChanged() }}>Remove</Button>
                </div>
              ))}
            </div>
            <Button variant="secondary" onClick={addMovement} disabled={movements.length >= 50}>Add cash movement</Button>
          </Card>

          <Card title="Approved loans awaiting disbursement" description="Select planned releases. Their approved net amount comes from the loan record, and a release after the cutoff is excluded from this projection.">
            {pendingError ? <ErrorBanner title="Approved loans could not be loaded" message={pendingError} /> : null}
            {matchingPendingLoans.length === 0 && !pendingError ? <EmptyState title="No approved loans in this currency on the loaded pages" /> : null}
            <div className={styles.rows}>
              {matchingPendingLoans.map((loan) => (
                <div className={styles.selectionRow} key={loan.id}>
                  <Checkbox id={`approved-${loan.id}`} label={`${loan.loanNumber} · ${loan.borrower.displayName} · ${money(loan.disbursedAmountMinor, currency)}`} checked={approved[loan.id] !== undefined} onChange={(event) => toggleApproved(loan.id, event.target.checked)} />
                  {approved[loan.id] !== undefined ? <Input id={`approved-date-${loan.id}`} label="Planned release" type="date" min={forecast.asOfDate} value={approved[loan.id]} onChange={(event) => { setApproved((current) => ({ ...current, [loan.id]: event.target.value })); markDraftChanged() }} /> : null}
                </div>
              ))}
            </div>
            {pendingPage < pendingTotalPages ? <Button variant="secondary" disabled={loadingMore !== null} onClick={() => void loadMore('approved')}>Load more approved loans</Button> : null}
          </Card>

          <Card title="Potential renewals" description="A review signal helps prioritize borrower checks. You still decide whether to approve, and no renewal is committed by this plan.">
            {candidateError ? <ErrorBanner title="Renewal candidates could not be loaded" message={candidateError} /> : null}
            {candidates.length === 0 && !candidateError ? <EmptyState title="No renewal candidates in this window" description="Active loans nearing maturity and recently completed loans will appear here." /> : null}
            <div className={styles.candidateList}>
              {candidates.map((candidate) => (
                <article className={styles.candidate} key={candidate.loanId}>
                  <div className={styles.candidateTop}>
                    <div>
                      <h3>{candidate.borrowerDisplayName}</h3>
                      <p><ProtectedLink href={`/borrowers/${candidate.borrowerId}`}>{candidate.borrowerNumber}</ProtectedLink> · <ProtectedLink href={`/loans/${candidate.loanId}`}>{candidate.loanNumber}</ProtectedLink> · {candidate.loanStatus === 'completed' ? 'Completed' : `Matures ${formatDate(candidate.maturityDate)}`}</p>
                    </div>
                    <Badge tone={signalTone(candidate)}>{signalLabel(candidate)}</Badge>
                  </div>
                  <p className={styles.evidenceSummary}>
                    Paid schedules: {candidate.evidence.onTimePaidInstallmentCount} on time, {candidate.evidence.latePaidInstallmentCount} late, {candidate.evidence.unknownTimingPaidInstallmentCount} with unknown timing · {candidate.evidence.overdueInstallmentCount} overdue ({money(candidate.evidence.overdueAmountMinor, currency)}) · {candidate.evidence.completedLoanCount} completed loans · {candidate.evidence.defaultedLoanCount} defaults
                  </p>
                  <p className={styles.dateHint}>Payment timing uses each schedule’s last applied payment or adjustment date.</p>
                  <p className={styles.evidenceSummary}>This loan: {money(candidate.currentOutstandingMinor, currency)} outstanding · Active debt in {currency}: {money(candidate.evidence.activeOutstandingMinor, currency)} · Reported monthly income: {money(candidate.evidence.reportedMonthlyIncomeMinor, currency)}</p>
                  {candidate.reviewReasons.length > 0 ? <ul className={styles.reasons}>{candidate.reviewReasons.map((reason) => <li key={reason}>{reason}</li>)}</ul> : null}
                  <Checkbox id={`renewal-${candidate.loanId}`} label="Include a proposed renewal in this scenario" checked={renewals[candidate.loanId] !== undefined} onChange={(event) => toggleRenewal(candidate, event.target.checked)} />
                  {renewals[candidate.loanId] ? (
                    <div className={styles.renewalFields}>
                      <Input id={`renewal-amount-${candidate.loanId}`} label="Proposed release amount" type="number" min="0.01" step="0.01" value={renewals[candidate.loanId].amount} onChange={(event) => { setRenewals((current) => ({ ...current, [candidate.loanId]: { ...current[candidate.loanId], amount: event.target.value } })); markDraftChanged() }} />
                      <Input id={`renewal-date-${candidate.loanId}`} label="Planned release date" type="date" min={forecast.asOfDate} value={renewals[candidate.loanId].plannedDate} onChange={(event) => { setRenewals((current) => ({ ...current, [candidate.loanId]: { ...current[candidate.loanId], plannedDate: event.target.value } })); markDraftChanged() }} />
                      <p className={styles.dateHint}>
                        {renewals[candidate.loanId].recordedAmount
                          ? <>Original net release after deductions: {money(candidate.recordedNetReleaseMinor ?? null, currency)}. Editable for this scenario.</>
                          : 'Recorded net release unavailable. Enter the proposed cash payout manually.'}
                        {' '}{renewals[candidate.loanId].plannedDate > selected ? 'After this cutoff: excluded from projected cash.' : 'On or before this cutoff: included in projected cash.'}</p>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
            {candidatePage < candidateTotalPages ? <Button variant="secondary" disabled={loadingMore !== null} onClick={() => void loadMore('candidates')}>Load more candidates</Button> : null}
          </Card>

          <Card title="Renewal cash by selected cutoff" description="Manual estimate · Loan records do not link renewals to earlier loans, so historical take-up and timing are unavailable.">
            <p>Count possible renewals through {dateLabel(selected)} in Manila. Include selected proposals in this count. Each replaces one estimate with its proposed payout. Selected proposals always count if due by cutoff.</p>
            <p>Exclude approved releases and expenses already listed. Proposals use the original net release when available. Override it only for a different cash payout. Remove repayments settled without cash from dues below before collection rates apply.</p>
            <div className={styles.fieldGrid}>
              {(Object.keys(demandFields) as Array<keyof typeof demandFields>).map(key => (
                <Input key={key} id={'demand-' + key} label={demandFields[key]} type="number" min="0" step={key === 'count' ? '1' : '0.01'} value={demand[key]} onChange={event => {
                  setDemand({ ...demand, [key]: event.target.value })
                  markDraftChanged()
                }} />
              ))}
            </div>
            {preview?.demand ? <dl className={styles.breakdown}>
              <div><dt>Renewal cash including proposals</dt><dd>{money(preview.demand.totalRenewalMinor, currency)}</dd></div>
              <div><dt>Extra cash to protect reserve</dt><dd>{money(preview.amounts.reserveShortfallMinor, currency)}</dd></div>
              <div><dt>Stress · cash if no more inflows arrive</dt><dd>{money(preview.demand.stressCashMinor, currency)}</dd></div>
              <div><dt>Stress · extra cash required</dt><dd>{money(preview.demand.stressRequiredMinor, currency)}</dd></div>
            </dl> : null}
          </Card>
          {formError ? <ErrorBanner title="Check the scenario" message={formError} /> : null}
          {previewError ? <ErrorBanner title="Could not calculate scenario" message={previewError} /> : null}
          <div className={styles.calculateBar}>
            <p role="status">
              {preview ? <strong>Projected cash: {money(preview.amounts.projectedTreasuryCashMinor, currency)} · {preview.amounts.reserveShortfallMinor
                ? `Reserve shortfall: ${money(preview.amounts.reserveShortfallMinor, currency)}`
                : `Above reserve: ${money(preview.amounts.cashAvailableAboveReserveMinor, currency)}`}</strong>
                : 'Calculate to include your draft choices.'}
              {' '}This plan is not saved or submitted for approval.
            </p>
            <Button type="submit" disabled={calculating || loading}>Calculate scenario</Button>
          </div>
        </form>
      ) : null}

      {preview && preview.scenarioItems.length > 0 ? (
        <Card title="Scenario timing" description="Only items dated on or before the cutoff affect the cash projection.">
          <ul className={styles.scenarioList}>
            {preview.scenarioItems.map((item, index) => (
              <li key={`${item.kind}-${item.referenceId ?? index}-${item.plannedDate}`}>
                <span><strong>{item.description}</strong><small>{dateLabel(item.plannedDate)} · {item.includedByCutoff ? 'Included by cutoff' : 'After cutoff'}</small>{item.timingNote ? <small>{item.timingNote}</small> : null}</span>
                <strong>{item.kind === 'planned_inflow' ? '+ ' : '− '}{money(item.amountMinor, currency)}</strong>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </PageContainer>
  )
}
