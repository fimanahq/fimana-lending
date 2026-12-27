import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CalculatorPage from '@/app/(app)/calculator/page'

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByRole('button', { name: `Toggle ${label}` }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

describe('Calculator payment days', () => {
  beforeEach(() => {
    vi.setSystemTime(new Date('2024-01-30T12:00:00Z'))
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it.each([
    ['2024-02-14T15:59:59Z', '2024-02-29'],
    ['2024-02-14T16:00:00Z', '2024-03-15'],
    ['2024-02-29T15:59:59Z', '2024-03-15'],
    ['2024-02-29T16:00:00Z', '2024-03-31'],
    ['2024-12-31T15:59:59Z', '2025-01-15'],
    ['2024-12-31T16:00:00Z', '2025-01-31'],
  ])('counts 15 calendar days from the Manila date at %s', (instant, expected) => {
    vi.setSystemTime(new Date(instant))
    render(<CalculatorPage />)
    expect(screen.getByLabelText('First payment date')).toHaveValue(expected)
  })

  it('pauses automatic recommendations on duplicate days and resumes after correction', async () => {
    render(<CalculatorPage />)
    const date = screen.getByLabelText('First payment date')
    expect(date).toHaveValue('2024-02-15')

    await choose('Second payment day', '15')
    expect(screen.getByLabelText('Second payment day')).toBeInvalid()
    expect(screen.getByRole('alert')).toHaveTextContent('Choose two different payment days.')
    expect(date).toHaveValue('')
    expect(screen.getByText('Complete the inputs to generate the table.')).toBeInTheDocument()

    await choose('Second payment day', '20')
    expect(screen.getByLabelText('Second payment day')).toBeValid()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(date).toHaveValue('2024-02-15')
    expect(screen.getByText('Feb 20, 2024')).toBeInTheDocument()
  })

  it('allows a payment day to be cleared and reselected without using an incomplete pair', async () => {
    render(<CalculatorPage />)
    const firstDay = screen.getByLabelText('First payment day')
    await userEvent.clear(firstDay)
    expect(firstDay).toBeInvalid()
    expect(screen.getByLabelText('First payment date')).toHaveValue('')

    await userEvent.type(firstDay, '20{Enter}')
    expect(screen.getByLabelText('First payment date')).toHaveValue('2024-02-20')
    expect(screen.getByText('Feb 29, 2024')).toBeInTheDocument()
  })

  it('preserves a manual leap-day date through duplicate month ends and a frequency switch', async () => {
    render(<CalculatorPage />)
    const date = screen.getByLabelText('First payment date')
    fireEvent.change(date, { target: { value: '2024-02-29' } })
    await choose('First payment day', 'Month end')
    expect(screen.getByLabelText('Second payment day')).toBeInvalid()
    expect(date).toHaveValue('2024-02-29')

    await choose('Payment frequency', 'Monthly')
    expect(screen.getByText('Feb 29, 2024')).toBeInTheDocument()
    expect(screen.getByText('Mar 31, 2024')).toBeInTheDocument()

    await choose('Payment frequency', 'Semi-monthly')
    await choose('First payment day', '15')
    expect(date).toHaveValue('2024-02-29')
    expect(screen.getByText('Mar 15, 2024')).toBeInTheDocument()
  })
})
