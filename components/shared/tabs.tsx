'use client'

import { useState } from 'react'
import { LoadingIndicator } from './display'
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
  const firstEnabledValue = items.find((item) => !item.disabled)?.value || items[0]?.value || ''
  const [internalValue, setInternalValue] = useState(defaultValue || firstEnabledValue)
  const selectedValue = value ?? internalValue
  const selectedItem = items.find((item) => item.value === selectedValue) || items.find((item) => !item.disabled)

  const handleSelect = (nextValue: string) => {
    setInternalValue(nextValue)
    onValueChange?.(nextValue)
  }

  return (
    <div className={classNames(styles.tabs, className)}>
      <div className={styles.list} role="tablist" aria-label={label}>
        {items.map((item) => {
          const isSelected = item.value === selectedItem?.value
          const tabId = `tab-${item.value}`
          const panelId = `tab-panel-${item.value}`

          return (
            <button
              key={item.value}
              id={tabId}
              className={classNames(styles.tab, isSelected && styles.active)}
              type="button"
              role="tab"
              aria-controls={panelId}
              aria-selected={isSelected}
              disabled={item.disabled || loading}
              onClick={() => handleSelect(item.value)}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      {loading ? <div className={styles.loading}><LoadingIndicator label="Loading tab…" /></div> : null}

      {selectedItem ? (
        <div
          id={`tab-panel-${selectedItem.value}`}
          className={styles.panel}
          role="tabpanel"
          aria-labelledby={`tab-${selectedItem.value}`}
          aria-busy={loading}
        >
          {selectedItem.content}
        </div>
      ) : null}
    </div>
  )
}
