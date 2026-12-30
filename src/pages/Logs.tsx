import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import { api, type ApiError, type AppStatus, type LogEntry, type LogPage, type Overview } from '../api'
import { clock, dayOf } from '../format'
import { addNew, query, RANGES, type Range } from '../logs'
import styles from './Logs.module.css'

const LEVELS = { '': 'Everything', WARN: 'Warnings', ERROR: 'Errors' }

export default function Logs() {
  const [filters, setFilters] = useSearchParams()
  const [services, setServices] = useState<Pick<AppStatus, 'id' | 'name'>[]>([])
  const key = filters.toString()
  const range = (filters.get('range') ?? 'latest') as Range

  useEffect(() => {
    api<Overview>('/overview', { background: true }).then((o) => setServices(o.apps), () => undefined)
  }, [])

  const set = (changes: Record<string, string>) => {
    setFilters((old) => {
      const next = new URLSearchParams(old)
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value)
        else next.delete(name)
      }
      return next
    }, { replace: true })
  }

  const search = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    set({ search: String(new FormData(e.currentTarget).get('search')).trim() })
  }

  return (
    <>
      <h1>Logs</h1>
      <div className={styles.filters}>
        <form className={styles.search} onSubmit={search} role="search">
          <Icon name="search" />
          <input key={filters.get('search') ?? ''} name="search" type="search" enterKeyHint="search" placeholder="Search for a word or request ID"
            aria-label="Search the logs" defaultValue={filters.get('search') ?? ''} maxLength={200} />
        </form>
        <select aria-label="App" value={filters.get('service') ?? 'all'} onChange={(e) => set({ service: e.target.value })}>
          <option value="all">All apps</option>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="Time" value={range} onChange={(e) => set({ range: e.target.value === 'latest' ? '' : e.target.value })}>
          {Object.entries(RANGES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
        <div className={styles.levels} role="radiogroup" aria-label="Show">
          {Object.entries(LEVELS).map(([value, name]) => (
            <label key={value}>
              <input type="radio" name="level" checked={(filters.get('level') ?? '') === value} onChange={() => set({ level: value })} />
              {name}
            </label>
          ))}
        </div>
        {range === 'pick' && (
          <div className={styles.times}>
            <label>From<input type="datetime-local" value={filters.get('from') ?? ''} onChange={(e) => set({ from: e.target.value })} /></label>
            <label>To<input type="datetime-local" value={filters.get('to') ?? ''} onChange={(e) => set({ to: e.target.value })} /></label>
          </div>
        )}
      </div>
      {/* A new list for new filters: nothing of the old one can arrive late and mix in */}
      <List key={key} filters={filters} names={Object.fromEntries(services.map((s) => [s.id, s.name]))} canFollow={range !== 'pick'} />
    </>
  )
}

function List({ filters, names, canFollow }: { filters: URLSearchParams; names: Record<string, string>; canFollow: boolean }) {
  const [asked] = useState(() => query(filters, Date.now()))
  const [entries, setEntries] = useState<LogEntry[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [state, setState] = useState<'loading' | 'ready'>('loading')
  const [complete, setComplete] = useState(true)
  const [problem, setProblem] = useState('')
  const [live, setLive] = useState(false)
  const newest = useRef<string | null>(null)
  const several = (filters.get('service') ?? 'all') === 'all'

  const load = async (cursor: string | null, signal?: AbortSignal) => {
    setState('loading')
    setProblem('')
    try {
      const params = new URLSearchParams(asked)
      if (cursor) params.set('cursor', cursor)
      else {
        // Where the live lines go on from is fixed before the list is read, so that no line is missed in between
        const place = await api<LogPage>(`/logs/new?${new URLSearchParams({ service: asked.get('service')! })}`, { background: true, signal })
        newest.current = place.next
      }
      const page = await api<LogPage>(`/logs?${params}`, { signal })
      setEntries((old) => (cursor ? [...old, ...page.entries] : page.entries))
      setNext(page.next)
      setComplete(page.complete)
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setProblem((e as ApiError).message)
    }
    setState('ready')
  }

  useEffect(() => {
    const stop = new AbortController()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading what the filters ask for
    void load(null, stop.signal)
    return () => stop.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per list; new filters make a new list
  }, [])

  useEffect(() => {
    if (!live) return
    const stop = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const look = async () => {
      if (!document.hidden) {
        try {
          const params = new URLSearchParams(asked)
          params.delete('from')
          if (newest.current) params.set('cursor', newest.current)
          const page = await api<LogPage>(`/logs/new?${params}`, { background: true, signal: stop.signal })
          newest.current = page.next ?? newest.current
          const known = new Set<string>()
          setEntries((old) => {
            old.slice(0, 50).forEach((e) => known.add(e.cursor))
            return addNew(old, page.entries.filter((e) => !known.has(e.cursor)))
          })
          setProblem('')
        } catch (e) {
          if ((e as Error).name === 'AbortError') return
          setProblem((e as ApiError).message)
        }
      }
      timer = setTimeout(look, 3000)
    }
    void look()
    return () => {
      stop.abort()
      clearTimeout(timer)
    }
  }, [live, asked])

  return (
    <>
      <div className={styles.bar}>
        <p className="quiet" role="status">
          {live ? 'New lines appear on top every few seconds' : state === 'loading' && entries.length === 0 ? 'Reading the logs' : 'Newest first'}
        </p>
        {canFollow && (
          <button className={`${styles.live} ${live ? '' : 'plain'}`} aria-pressed={live} disabled={state !== 'ready' && !live} onClick={() => setLive(!live)}>
            {live ? 'Stop' : 'Watch live'}
          </button>
        )}
      </div>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <ol className={`${styles.list} ${several ? '' : styles.single}`}>
        {entries.map((e, i) => (
          <Entry key={e.cursor} entry={e} name={several ? (names[e.service] ?? e.service) : null}
            day={i === 0 || dayOf(entries[i - 1].at) !== dayOf(e.at) ? dayOf(e.at) : null} />
        ))}
      </ol>
      {state === 'ready' && !problem && entries.length === 0 && complete && (
        <p className={styles.end}>No lines match. Try a longer time, or show everything.</p>
      )}
      {state === 'ready' && !complete && (
        <p className={styles.end}>Searched part of the logs so far, because there are many lines. Load older lines to search on.</p>
      )}
      {next && (
        <button className={`plain ${styles.more}`} disabled={state === 'loading'} onClick={() => void load(next)}>
          {state === 'loading' ? 'Reading' : 'Load older lines'}
        </button>
      )}
      {!next && entries.length > 0 && <p className={`quiet ${styles.end}`}>That is everything from this time.</p>}
    </>
  )
}

function Entry({ entry, name, day }: { entry: LogEntry; name: string | null; day: string | null }) {
  const [open, setOpen] = useState(false)
  const lines = entry.detail?.split('\n').length ?? 0
  return (
    <>
      {day && <li className={styles.day}>{day}</li>}
      <li className={`${styles.entry} ${styles[entry.level]}`}>
        <time dateTime={new Date(entry.at).toISOString()}>{clock(entry.at)}</time>
        {name && <span className={styles.app}>{name}</span>}
        <span className={styles.message} title={entry.source}>
          {entry.level !== 'INFO' && <span className={styles.level}>{entry.level === 'ERROR' ? 'Error' : 'Warning'}</span>}
          {entry.message}
        </span>
        <span className={styles.side}>
          {entry.request && (
            <Link to={`/logs?service=${entry.service}&search=${entry.request}`} title="Show every line of this request">{entry.request}</Link>
          )}
          {lines > 0 && (
            <button className={styles.toggle} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? 'Hide' : `${lines} more ${lines === 1 ? 'line' : 'lines'}`}
            </button>
          )}
        </span>
        {open && <pre className={styles.detail} tabIndex={0}>{entry.source}{'\n'}{entry.detail}</pre>}
      </li>
    </>
  )
}
