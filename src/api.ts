export const API: string = import.meta.env.VITE_API_BASE
const AUTH: string = import.meta.env.VITE_AUTH_BASE_URL
const MAIN_SITE: string = import.meta.env.VITE_MAIN_SITE_URL

/** Which server this website belongs to, always in sight so that the two are not mixed up. */
export const IS_TEST = !MAIN_SITE.endsWith('//eternivity.com')
export const PLACE = !IS_TEST ? 'Production' : MAIN_SITE.includes('localhost') ? 'This computer' : 'Test server'

export type Gate = 'loading' | 'signed-out' | 'not-admin' | 'setup' | 'code' | 'open' | 'unreachable'

export interface AppStatus {
  id: string
  name: string
  app: boolean
  state: 'up' | 'starting' | 'failing' | 'down'
  startedAt: number | null
  restarts: number | null
  memoryBytes: number | null
  answerMillis: number | null
  version: string | null
  installedAt: number | null
  /** The last 24 hours, the oldest first. */
  errorsByHour: number[] | null
  requests: { total: number; failed: number } | null
}

export interface Overview {
  at: number
  environment: 'production' | 'test'
  apps: AppStatus[]
  machine: {
    processors: number
    load: number | null
    memoryBytes: number | null
    memoryFreeBytes: number | null
    diskBytes: number
    diskFreeBytes: number
    upSeconds: number | null
  }
  backup: { result: 'ok' | 'failed' | 'none'; lastAt: number | null }
}

export interface LogEntry {
  cursor: string
  at: number
  service: string
  level: 'INFO' | 'WARN' | 'ERROR'
  source: string
  /** Shared by all lines that were logged during one request. */
  request: string | null
  message: string
  detail: string | null
  continued: boolean
}

export interface LogPage {
  entries: LogEntry[]
  next: string | null
  complete: boolean
}

export interface Database {
  id: string
  name: string
  tables: { name: string; rows: number; bytes: number }[]
}

export interface Column {
  name: string
  type: string
  key: boolean
  number: boolean
  /** Where this column's value leads. */
  links: { database: string; table: string; column: string } | null
}

export interface Rows {
  columns: Column[]
  rows: (string | null)[][]
  total: number
  page: number
  size: number
  sort: string
  descending: boolean
  /** The usernames behind the user IDs on this page. */
  people: Record<string, string>
}

export interface Visit {
  at: number
  action: string
  detail: string | null
  address: string | null
  device: string | null
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

let refreshing: Promise<boolean> | null = null

function refresh(): Promise<boolean> {
  refreshing ??= fetch(`${AUTH}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then((r) => r.ok, () => false)
    .finally(() => { refreshing = null })
  return refreshing
}

/** Told when an answer shows that the portal is no longer open, so that the right screen comes up. */
let onLocked: (gate: Gate) => void = () => undefined
export function whenLocked(listener: (gate: Gate) => void) {
  onLocked = listener
}

interface Options {
  body?: unknown
  /** The page asks by itself, nobody clicked: this does not keep the portal open. */
  background?: boolean
  signal?: AbortSignal
}

export async function api<T>(path: string, { body, background, signal }: Options = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (background) headers['X-Background'] = '1'
  const send = () => fetch(`${API}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'include',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })
  let answer: Response
  try {
    answer = await send()
    if (answer.status === 401) {
      // Another tab may have renewed the sign-in at the same moment, so try again either way
      await refresh()
      answer = await send()
    }
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError(0, 'UNREACHABLE', 'The server did not answer. Check your connection and try again')
  }
  if (answer.ok) return (await answer.json()) as T
  const problem = (await answer.json().catch(() => null)) as { code?: string; message?: string } | null
  const code = answer.status === 401 ? 'SIGNED_OUT' : (problem?.code ?? 'ERROR')
  const gates: Record<string, Gate> = { SIGNED_OUT: 'signed-out', NOT_ADMIN: 'not-admin', CODE_NEEDED: 'code' }
  if (gates[code]) onLocked(gates[code])
  throw new ApiError(answer.status, code, problem?.message ?? 'Something went wrong on the server')
}

export function signInUrl(): string {
  return `${MAIN_SITE}/login?redirect_uri=${encodeURIComponent(window.location.href)}`
}
