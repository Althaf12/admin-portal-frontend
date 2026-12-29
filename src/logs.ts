import type { LogEntry } from './api'

export const RANGES = { latest: 'Latest', hour: 'Last hour', day: 'Last 24 hours', week: 'Last 7 days', month: 'Last 30 days', pick: 'Choose times' } as const
export type Range = keyof typeof RANGES

const HOURS: Partial<Record<Range, number>> = { hour: 1, day: 24, week: 168, month: 720 }

/** The filters as the server wants them. The page's own address holds the same filters, so it can be bookmarked. */
export function query(filters: URLSearchParams, now: number): URLSearchParams {
  const out = new URLSearchParams({ service: filters.get('service') ?? 'all' })
  for (const name of ['level', 'search']) {
    const value = filters.get(name)
    if (value) out.set(name, value)
  }
  const range = (filters.get('range') ?? 'latest') as Range
  const hours = HOURS[range]
  if (hours) out.set('from', String(now - hours * 3600_000))
  if (range === 'pick') {
    for (const name of ['from', 'to']) {
      const at = Date.parse(filters.get(name) ?? '')
      if (!Number.isNaN(at)) out.set(name, String(at))
    }
  }
  return out
}

const MOST = 2000

/** Puts lines that just arrived (oldest first) on top of the list (newest first). */
export function addNew(shown: LogEntry[], arrived: LogEntry[]): LogEntry[] {
  let list = shown
  for (const entry of arrived) {
    if (!entry.continued) list = [entry, ...list]
    else {
      // The rest of a stack trace whose first line came a moment ago
      const i = list.findIndex((e) => e.service === entry.service)
      if (i >= 0) list = list.map((e, n) => (n === i ? { ...e, detail: [e.detail, entry.detail].filter(Boolean).join('\n') } : e))
    }
  }
  return list.slice(0, MOST)
}
