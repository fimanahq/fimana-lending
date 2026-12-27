let revision = 0
const listeners = new Set<() => void>()

export function getMonthlyReportRevision() {
  return revision
}

export function invalidateMonthlyReports() {
  revision += 1
  listeners.forEach((listener) => listener())
}

function onPageShow(event: PageTransitionEvent) {
  if (event.persisted) {
    invalidateMonthlyReports()
  }
}

export function subscribeMonthlyReports(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    window.addEventListener('pageshow', onPageShow)
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      window.removeEventListener('pageshow', onPageShow)
    }
  }
}
