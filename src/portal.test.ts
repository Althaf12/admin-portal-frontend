import { describe, expect, it } from 'vitest'
import type { AppStatus, Column, LogEntry, Overview } from './api'
import { conditions, question, sorted, target } from './data'
import { addNew, query } from './logs'
import { summarise } from './summary'

const app = (name: string, state: AppStatus['state']): AppStatus => ({
  id: name, name, app: true, state, startedAt: 1, restarts: 0, memoryBytes: 1, answerMillis: 1, version: null, installedAt: null, errorsByHour: null, requests: null,
})
const at = Date.UTC(2026, 11, 29)
const overview = (apps: AppStatus[], backupAge = 3600_000): Overview => ({
  at, environment: 'production', apps,
  machine: { processors: 2, load: 0.1, memoryBytes: 100, memoryFreeBytes: 50, diskBytes: 100, diskFreeBytes: 50, upSeconds: 1 },
  backup: { result: 'ok', lastAt: at - backupAge },
})

describe('the sentence on the overview', () => {
  it('says so when all is well', () => {
    expect(summarise(overview([app('A', 'up')]))).toEqual({ tone: 'fine', sentence: 'Everything is running', notes: [] })
  })
  it('puts what is down first and keeps the rest', () => {
    const s = summarise(overview([app('A', 'down'), app('B', 'failing'), app('C', 'down')], 72 * 3600_000))
    expect(s).toEqual({ tone: 'fault', sentence: 'A and C are down', notes: ['B is not answering', 'The last backup is 3 days old'] })
  })
  it('notices a missing backup', () => {
    expect(summarise(overview([app('A', 'up')], 30 * 3600_000)).sentence).toBe('The last backup is 30 h old')
  })
})

describe('log filters', () => {
  it('turns a range into a start time', () => {
    expect(query(new URLSearchParams('service=auth&range=hour&level=ERROR'), at).toString()).toBe(`service=auth&level=ERROR&from=${at - 3600_000}`)
  })
  it('ignores chosen times unless they are in use', () => {
    expect(query(new URLSearchParams('from=2026-12-01T10:00'), at).toString()).toBe('service=all')
    expect(query(new URLSearchParams('range=pick&from=2026-12-01T10:00'), at).get('from')).toBe(String(new Date(2026, 11, 1, 10).getTime()))
  })
})

describe('live lines', () => {
  const line = (service: string, message: string, rest: Partial<LogEntry> = {}): LogEntry => ({
    cursor: message, at: 1, service, level: 'INFO', source: '', request: null, message, detail: null, continued: false, ...rest,
  })
  it('go on top, and late stack trace lines join their entry', () => {
    const list = addNew([line('a', 'old')], [line('a', 'broken', { detail: 'one' }), line('b', 'other')])
    const joined = addNew(list, [line('a', '', { detail: 'two', continued: true })])
    expect(joined.map((e) => e.message)).toEqual(['other', 'broken', 'old'])
    expect(joined[1].detail).toBe('one\ntwo')
  })
})

describe('looking into a table', () => {
  const column = (name: string, rest: Partial<Column> = {}): Column => ({ name, type: 'varchar(100)', key: false, number: false, links: null, ...rest })
  it('asks for what the address says, and leaves out what it can not read', () => {
    const address = new URLSearchParams('search=milk&page=2&other=1&where=name~is~a~b&where=broken&where=x~drop~y')
    expect(conditions(address)).toEqual([{ column: 'name', test: 'is', value: 'a~b' }])
    expect(new URLSearchParams(question(address)).toString()).toBe('search=milk&page=2&where=name%7Eis%7Ea%7Eb')
  })
  it('sorts numbers and times from the highest, words from A, and turns round the second time', () => {
    const start = new URLSearchParams('page=3')
    expect(sorted(start, column('amount', { number: true }), { sort: 'id', descending: true }).toString()).toBe('sort=amount&descending=true')
    expect(sorted(start, column('day', { type: 'date' }), { sort: 'id', descending: true }).get('descending')).toBe('true')
    expect(sorted(start, column('name'), { sort: 'id', descending: true }).get('descending')).toBe('false')
    expect(sorted(start, column('name'), { sort: 'name', descending: false }).get('descending')).toBe('true')
  })
  it('follows a value to its row', () => {
    expect(target(column('user_id', { links: { database: 'auth', table: 'users', column: 'user_id' } }), 'a&b')).toBe('/data/auth/users?where=user_id%7Eis%7Ea%26b')
    expect(target(column('name'), 'x')).toBeNull()
  })
})
