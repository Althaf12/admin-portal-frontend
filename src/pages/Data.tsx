import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import { api, type ApiError, type Column, type Database, type Rows } from '../api'
import { conditions, moment, needsValue, question, sorted, target, TESTS, written, type Test } from '../data'
import { count } from '../format'
import styles from './Data.module.css'

/** The apps' databases, to look at only. What is secret never leaves the server. */
export default function Data() {
  const { database, table } = useParams()
  const [databases, setDatabases] = useState<Database[] | null>(null)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    api<Database[]>('/data').then(setDatabases, (e: ApiError) => setProblem(e.message))
  }, [])

  const chosen = databases?.find((d) => d.id === database)
  return (
    <div className={`${styles.layout} ${table ? styles.chosen : ''}`}>
      <Tables databases={databases} problem={problem} current={database} />
      {database && table ? <Table key={`${database}/${table}`} database={database} table={table} from={chosen?.name ?? ''} /> : (
        <section className={styles.start}>
          <h1>Choose a table</h1>
          <p>You can look at everything the apps have stored, but not change it.</p>
          <p className="quiet">Passwords, keys, sign-in tokens, receipt pictures and what people keep in Password Vault are left out. Every table you open is noted under Visits.</p>
        </section>
      )}
    </div>
  )
}

function Tables({ databases, problem, current }: { databases: Database[] | null; problem: string; current?: string }) {
  const [find, setFind] = useState('')
  const wanted = find.trim().toLowerCase()
  const shown = databases?.map((d) => ({ ...d, tables: d.tables.filter((t) => t.name.includes(wanted) || d.name.toLowerCase().includes(wanted)) })).filter((d) => d.tables.length)
  return (
    <nav className={styles.tables} aria-label="Tables">
      {problem && <p className="problem" role="alert">{problem}</p>}
      {!databases && !problem && <p className="quiet" role="status">Reading the list of tables</p>}
      {databases && <input className={styles.find} type="search" placeholder="Find a table" aria-label="Find a table" value={find} onChange={(e) => setFind(e.target.value)} />}
      {shown?.map((d) => (
        <details key={`${d.id}${wanted ? '-found' : ''}`} className={styles.group} open={!!wanted || d.id === (current ?? 'expense')}>
          <summary><Icon name="next" size={16} />{d.name}</summary>
          <ul>
            {d.tables.map((t) => <li key={t.name}><NavLink to={`/data/${d.id}/${t.name}`}>{t.name}<span title="About this many rows">{count(t.rows)}</span></NavLink></li>)}
          </ul>
        </details>
      ))}
      {shown?.length === 0 && <p className="quiet">No table has this in its name.</p>}
    </nav>
  )
}

function Table({ database, table, from }: { database: string; table: string; from: string }) {
  const [address, setAddress] = useSearchParams()
  const [data, setData] = useState<Rows | null>(null)
  const [problem, setProblem] = useState('')
  const [asked, setAsked] = useState('')
  const [again, setAgain] = useState(0)
  const [building, setBuilding] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const wanted = question(address)
  const busy = !problem && asked !== `${wanted}#${again}`
  const filters = conditions(address)
  const search = address.get('search') ?? ''

  useEffect(() => {
    const stop = new AbortController()
    api<Rows>(`/data/${database}/${encodeURIComponent(table)}?${wanted}`, { signal: stop.signal }).then((rows) => {
      setData(rows)
      setProblem('')
      setAsked(`${wanted}#${again}`)
      top.current?.scrollTo({ top: 0 })
    }, (e: ApiError) => {
      if (e.name !== 'AbortError') setProblem(e.message)
    })
    return () => stop.abort()
  }, [database, table, wanted, again])

  const change = (edit: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(address)
    edit(next)
    next.delete('page')
    setProblem('')
    setAddress(next)
  }
  const refilter = (list: string[]) => change((next) => {
    next.delete('where')
    list.forEach((one) => next.append('where', one))
  })
  const find = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const text = String(new FormData(e.currentTarget).get('search')).trim()
    change((next) => (text ? next.set('search', text) : next.delete('search')))
  }
  const turn = (page: number) => {
    const next = new URLSearchParams(address)
    next.set('page', String(page))
    setProblem('')
    setAddress(next)
  }

  // The open row is a step in the browser's history, so that a phone's back button closes it
  const open = (location.state as { row?: number } | null)?.row
  const show = (row: number) => void navigate({ search: location.search }, { state: { row }, replace: open !== undefined })
  const press = (e: MouseEvent, row: number) => {
    if (!(e.target as HTMLElement).closest('a') && !window.getSelection()?.toString()) show(row)
  }
  const first = data ? (data.page - 1) * data.size + 1 : 0

  return (
    <section aria-label={table}>
      <div className={styles.title}>
        <Link className={`button ${styles.icon} ${styles.back}`} to="/data" aria-label="All tables"><Icon name="back" /></Link>
        <h1>{table}</h1>
        <button className={`plain ${styles.icon}`} onClick={() => { setProblem(''); setAgain(again + 1) }} aria-label="Read again" title="Read again"><Icon name="again" /></button>
        <p>{from}</p>
      </div>

      <div className={styles.tools}>
        <form className={styles.search} role="search" onSubmit={find}>
          <Icon name="search" />
          <input key={search} name="search" type="search" enterKeyHint="search" placeholder="Search every column" aria-label="Search every column" defaultValue={search} maxLength={200} />
        </form>
        <button className={`plain ${styles.filter}`} aria-expanded={building} aria-label="Add a filter" onClick={() => setBuilding(!building)}><Icon name="filter" /><span>Add a filter</span></button>
      </div>
      {building && data && <Build columns={data.columns} onClose={() => setBuilding(false)} onAdd={(one) => { refilter([...filters.map(written), one]); setBuilding(false) }} />}
      {(filters.length > 0 || search) && (
        <ul className={styles.chips} aria-label="Filters in use">
          {search && <li><button onClick={() => change((next) => next.delete('search'))} title="Remove">Any column contains {search}<Icon name="close" size={16} /></button></li>}
          {filters.map((c, i) => (
            <li key={written(c)}>
              <button onClick={() => refilter(filters.filter((_, n) => n !== i).map(written))} title="Remove">
                {c.column} {TESTS[c.test]} {needsValue(c.test) && (data?.people[c.value] ?? c.value)}<Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {problem && <p className="problem" role="alert">{problem}</p>}
      {!data && !problem && <p className="quiet" role="status">Reading the table</p>}
      {data && data.rows.length > 0 && (
        <div className={`${styles.scroll} ${busy ? styles.busy : ''}`} ref={top} tabIndex={0} role="region" aria-label={`Rows of ${table}`} aria-busy={busy}>
          <table className={styles.grid}>
            <thead>
              <tr>
                {data.columns.map((c) => (
                  <th key={c.name} scope="col" className={c.number ? styles.number : undefined} aria-sort={data.sort === c.name ? (data.descending ? 'descending' : 'ascending') : undefined}>
                    <button onClick={() => { setProblem(''); setAddress(sorted(address, c, data)) }} title={c.type}>
                      {c.name}{data.sort === c.name && <Icon name={data.descending ? 'down' : 'up'} size={14} />}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, r) => (
                <tr key={r} onClick={(e) => press(e, r)}>
                  {row.map((value, i) => {
                    const cell = <Cell column={data.columns[i]} value={value} people={data.people} />
                    return (
                      <td key={i} className={data.columns[i].number ? styles.number : undefined}>
                        {i === 0 ? <button className={styles.open} aria-label={`Open row ${value ?? r + 1}`}>{value ?? 'Open'}</button> : cell}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.rows.length === 0 && <p className={styles.empty}>{filters.length || search ? 'No row matches. Remove a filter to see more.' : 'This table is empty.'}</p>}

      {data && data.total > 0 && (
        <div className={styles.foot}>
          <p className="quiet" role="status">{data.rows.length ? `${count(first)} to ${count(first + data.rows.length - 1)} of ${count(data.total)}` : `${count(data.total)} rows`}</p>
          <button className="plain" disabled={busy || data.page <= 1} onClick={() => turn(data.page - 1)}>Previous</button>
          <button className="plain" disabled={busy || first + data.rows.length > data.total || !data.rows.length} onClick={() => turn(data.page + 1)}>Next</button>
        </div>
      )}
      {data && open !== undefined && data.rows[open] && (
        <Record data={data} row={open} name={table} onClose={() => void navigate(-1)} onShow={show} />
      )}
    </section>
  )
}

function Cell({ column, value, people }: { column: Column; value: string | null; people: Record<string, string> }) {
  if (value === null) return <span className={styles.none}>null</span>
  const to = target(column, value)
  const text = people[value] && column.links?.table === 'users' ? people[value] : value.slice(0, 160)
  if (to) return <Link to={to} title={value}>{text}</Link>
  return <>{moment(column, value) ?? text}</>
}

function Build({ columns, onAdd, onClose }: { columns: Column[]; onAdd: (one: string) => void; onClose: () => void }) {
  const [column, setColumn] = useState(columns[0].name)
  const [test, setTest] = useState<Test>('contains')
  const [value, setValue] = useState('')
  const add = (e: FormEvent) => {
    e.preventDefault()
    onAdd(written({ column, test, value: needsValue(test) ? value.trim() : '' }))
  }
  return (
    <form className={styles.build} onSubmit={add}>
      <label>Column<select value={column} onChange={(e) => setColumn(e.target.value)} autoFocus>{columns.map((c) => <option key={c.name}>{c.name}</option>)}</select></label>
      <label>Test<select value={test} onChange={(e) => setTest(e.target.value as Test)}>{Object.entries(TESTS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label>Value<input value={value} onChange={(e) => setValue(e.target.value)} disabled={!needsValue(test)} required={needsValue(test)} maxLength={200} placeholder={/date|time/.test(columns.find((c) => c.name === column)?.type ?? '') ? '2026-12-30' : undefined} /></label>
      <button>Add</button>
      <button type="button" className="plain" onClick={onClose}>Cancel</button>
    </form>
  )
}

function Record({ data, row, name, onClose, onShow }: { data: Rows; row: number; name: string; onClose: () => void; onShow: (row: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    dialog.current?.scrollTo({ top: 0 })
  }, [row])
  return (
    <dialog className={styles.record} ref={dialog} aria-label={`One row of ${name}`}
      onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === dialog.current) onClose() }}>
      <header>
        <h2>{name}</h2>
        <button className={`plain ${styles.icon}`} disabled={row === 0} onClick={() => onShow(row - 1)} aria-label="Row above"><Icon name="up" /></button>
        <button className={`plain ${styles.icon}`} disabled={row === data.rows.length - 1} onClick={() => onShow(row + 1)} aria-label="Row below"><Icon name="down" /></button>
        <button className={`plain ${styles.icon}`} onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      </header>
      <dl>
        {data.columns.map((c, i) => {
          const value = data.rows[row][i]
          const to = value === null ? null : target(c, value)
          const person = value !== null && c.links?.table === 'users' ? data.people[value] : undefined
          return (
            <div key={c.name}>
              <dt>{c.name}<span>{c.type}</span></dt>
              <dd>
                {value === null ? <span className={styles.none}>null</span> : value === '' ? <span className={styles.none}>empty text</span>
                  : to ? <Link to={to}>{person ?? value}</Link> : value}
                {person && <small>{value}</small>}
                {value !== null && moment(c, value) && <small>{moment(c, value)}</small>}
              </dd>
            </div>
          )
        })}
      </dl>
    </dialog>
  )
}
