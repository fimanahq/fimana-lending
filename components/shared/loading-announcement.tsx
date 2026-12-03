'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

type Announcement = { id: symbol; message: string }
type Announce = (message: string) => () => void

const LoadingAnnouncementContext = createContext<Announce | null>(null)

export function LoadingAnnouncementProvider({ children }: { children: ReactNode }) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const announce = useCallback((message: string) => {
    const id = Symbol()
    setAnnouncements((current) => [...current, { id, message }])

    return () => setAnnouncements((current) => current.filter((item) => item.id !== id))
  }, [])

  const message = announcements[announcements.length - 1]?.message ?? ''

  return (
    <LoadingAnnouncementContext.Provider value={announce}>
      <span className="ui-sr-only" role="status" aria-live="polite" aria-atomic="true">{message}</span>
      {children}
    </LoadingAnnouncementContext.Provider>
  )
}

export function LoadingAnnouncement({ message }: { message: string }) {
  const announce = useContext(LoadingAnnouncementContext)
  const [localMessage, setLocalMessage] = useState('')

  useEffect(() => {
    if (announce) {
      return announce(message)
    }

    setLocalMessage(message)
    return () => setLocalMessage('')
  }, [announce, message])

  return announce ? null : (
    <span className="ui-sr-only" role="status" aria-live="polite" aria-atomic="true">{localMessage}</span>
  )
}
