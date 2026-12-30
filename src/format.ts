const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const exact = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })

export const clock = (at: number) => exact.format(at)
export const dayOf = (at: number) => day.format(at)
export const dayAndTime = (at: number) => `${day.format(at)}, ${time.format(at)}`

export function size(bytes: number): string {
  const gb = bytes / 1024 ** 3
  return gb >= 1 ? `${gb >= 10 ? Math.round(gb) : gb.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`
}

/** "3 days", "5 h", "12 min" */
export function span(millis: number): string {
  const minutes = Math.floor(millis / 60_000)
  if (minutes < 1) return 'under a minute'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `${hours} h`
  return `${Math.floor(hours / 24)} days`
}

export const count = (n: number) => n.toLocaleString()

export const hour = (at: number) => time.format(at)

/** The value of a date and time field, in this device's time. */
export function localInput(at: number): string {
  const d = new Date(at)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
}
