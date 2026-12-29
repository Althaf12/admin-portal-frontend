import type { Overview } from './api'
import { span } from './format'

export interface Summary {
  tone: 'fine' | 'caution' | 'fault'
  sentence: string
  notes: string[]
}

const BACKUP_LATE = 26 * 3600_000

function list(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** The one sentence at the top: what is broken comes first, then what is worth a look. */
export function summarise({ at, apps, machine, backup }: Overview): Summary {
  const named = (...states: string[]) => apps.filter((a) => states.includes(a.state)).map((a) => a.name)
  const down = named('down')
  const failing = named('failing')
  const starting = named('starting')
  const notes: string[] = []
  if (backup.result === 'failed') notes.push('The last backup failed')
  else if (backup.result === 'ok' && (backup.lastAt === null || at - backup.lastAt > BACKUP_LATE)) {
    notes.push(backup.lastAt === null ? 'It is not known when the last backup ran' : `The last backup is ${span(at - backup.lastAt)} old`)
  }
  if (machine.diskFreeBytes / machine.diskBytes < 0.1) notes.push('The disk is more than 90% full')
  if (machine.memoryBytes && machine.memoryFreeBytes !== null && machine.memoryFreeBytes / machine.memoryBytes < 0.1) {
    notes.push('Less than 10% of the memory is free')
  }
  const is = (names: string[]) => (names.length === 1 ? 'is' : 'are')
  if (down.length) {
    if (failing.length) notes.unshift(`${list(failing)} ${is(failing)} not answering`)
    return { tone: 'fault', sentence: `${list(down)} ${is(down)} down`, notes }
  }
  if (failing.length) return { tone: 'fault', sentence: `${list(failing)} ${is(failing)} not answering`, notes }
  if (starting.length) return { tone: 'caution', sentence: `${list(starting)} ${is(starting)} starting`, notes }
  if (notes.length) return { tone: 'caution', sentence: notes[0], notes: notes.slice(1) }
  return { tone: 'fine', sentence: 'Everything is running', notes }
}
