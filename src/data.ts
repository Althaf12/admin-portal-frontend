import type { Column, Rows } from './api'
import { dayAndTime } from './format'

export const TESTS = {
  contains: 'contains', is: 'is exactly', from: 'is at least', to: 'is at most', empty: 'is empty', filled: 'is not empty',
} as const
export type Test = keyof typeof TESTS

export interface Condition {
  column: string
  test: Test
  value: string
}

export const needsValue = (test: Test) => test !== 'empty' && test !== 'filled'
export const written = (c: Condition) => `${c.column}~${c.test}~${c.value}`

/** The conditions in the page's own address; anything unreadable is left out. */
export function conditions(address: URLSearchParams): Condition[] {
  return address.getAll('where').flatMap((one) => {
    const [column, test, ...value] = one.split('~')
    return column && test in TESTS ? [{ column, test: test as Test, value: value.join('~') }] : []
  })
}

/** What to ask the server for. The page's address holds the same things under the same names. */
export function question(address: URLSearchParams): string {
  const out = new URLSearchParams()
  for (const name of ['search', 'sort', 'descending', 'page']) {
    const value = address.get(name)
    if (value) out.set(name, value)
  }
  for (const c of conditions(address)) out.append('where', written(c))
  return out.toString()
}

/** Pressing a column's name sorts by it, pressing again turns it round. Numbers and times start with the highest. */
export function sorted(address: URLSearchParams, column: Column, now: Pick<Rows, 'sort' | 'descending'>): URLSearchParams {
  const next = new URLSearchParams(address)
  const highFirst = column.number || /^(date|time|datetime|timestamp|year)/.test(column.type)
  next.set('sort', column.name)
  next.set('descending', String(now.sort === column.name ? !now.descending : highFirst))
  next.delete('page')
  return next
}

/** The page that a value leads to: the row it names, in the other table. */
export function target(column: Column, value: string): string | null {
  const to = column.links
  return to && `/data/${to.database}/${to.table}?${new URLSearchParams({ where: `${to.column}~is~${value}` })}`
}

/** Some tables keep times as milliseconds since 1970; shown as a time next to the number. */
export function moment(column: Column, value: string): string | null {
  return column.type.startsWith('bigint') && /(^|_)at$/.test(column.name) && /^1\d{12}$/.test(value) ? dayAndTime(Number(value)) : null
}
