'use client'

import { useId, useState, type KeyboardEvent } from 'react'
import { LoadingAnnouncement } from './loading-announcement'
import { classNames } from '@/utils/class-names'
import styles from './tabs.module.css'

export interface TabItem {
  content: React.ReactNode
  label: React.ReactNode
  value: string
  disabled?: boolean
}

export interface TabsProps {
  items: TabItem[]
  label: string
  className?: string
  defaultValue?: string
  loading?: boolean
  onValueChange?: (value: string) => void
  value?: string
}

export function Tabs({
  className,
  defaultValue,
  items,
  label,
  loading = false,
  onValueChange,
  value,
}: TabsProps) {
  const id = useId()
  const firstEnabledValue = items.find((item) => !item.disabled)?.value || items[0]?.value || ''
  const [internalValue, setInternalValue] = useState(defaultValue || firstEnabledValue)
  const selectedValue = value ?? internalValue
  const selectedItem = items.find((item) => item.value === selectedValue) || items.find((item) => !item.disabled)

  const handleSelect = (nextValue: string) => {
    if (loading || nextValue === selectedItem?.value) return
    setInternalValue(nextValue)
    onValueChange?.(nextValue)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
    if (!keys.includes(event.key)) return

    event.preventDefault()
    const tabs = Array.from(event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'))
    const index = tabs.indexOf(event.currentTarget)
    const offset = event.key === 'ArrowLeft' ? -1 : 1
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + offset + tabs.length) % tabs.length
    tabs[next]?.focus()
  }

  return (
    <div className={classNames(styles.tabs, className)}>
      <div className={styles.list} role="tablist" aria-label={label}>
        {items.map((item) => {
          const isSelected = item.value === selectedItem?.value
          const tabId = `${id}-tab-${item.value}`
          const panelId = `${id}-tab-panel-${item.value}`

          return (
            <button
              key={item.value}
              id={tabId}
              className={classNames(styles.tab, isSelected && styles.active)}
              type="button"
              role="tab"
              aria-controls={panelId}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              disabled={item.disabled}
              aria-disabled={loading || undefined}
              onKeyDown={handleKeyDown}
              onClick={() => handleSelect(item.value)}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      {loading ? <LoadingAnnouncement message="Loading tab…" /> : null}

      {selectedItem ? (
        <div
          id={`${id}-tab-panel-${selectedItem.value}`}
          className={styles.panel}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${selectedItem.value}`}
          aria-busy={loading}
        >
          {selectedItem.content}
        </div>
      ) : null}
    </div>
  )
}
