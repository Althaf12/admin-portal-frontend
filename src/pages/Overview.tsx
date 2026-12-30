import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type ApiError, type AppStatus, type Overview as Data } from '../api'
import { count, dayAndTime, hour, localInput, size, span } from '../format'
import { summarise } from '../summary'
import styles from './Overview.module.css'

const STATES = { up: 'Running', starting: 'Starting', failing: 'Not answering', down: 'Down' }
const HOUR = 3600_000

export default function Overview() {
  const [data, setData] = useState<Data | null>(null)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    let first = true
    const load = () => {
      if (document.hidden && !first) return
      api<Data>('/overview', { background: !first }).then((d) => { setData(d); setProblem('') }, (e: ApiError) => setProblem(e.message))
      first = false
    }
    load()
    const timer = setInterval(load, 15_000)
    return () => clearInterval(timer)
  }, [])

  if (!data) return <p role={problem ? 'alert' : 'status'} className={problem ? 'problem' : 'quiet'}>{problem || 'Asking every app how it is'}</p>

  const summary = summarise(data)
  const { machine, backup, at } = data
  const memory = machine.memoryBytes !== null && machine.memoryFreeBytes !== null ? machine.memoryBytes - machine.memoryFreeBytes : null
  return (
    <>
      <div className={`${styles.summary} ${styles[summary.tone]}`} role="status">
        <h1>{summary.sentence}</h1>
        {summary.notes.map((n) => <p key={n}>{n}</p>)}
      </div>

      <div className={styles.head}>
        <h2>Errors in the last 24 hours</h2>
        <p className="quiet">
          Checked at {dayAndTime(at)}
          {problem && <span className="problem">. Not updated since: {problem}</span>}
        </p>
      </div>
      <ul className={styles.board}>
        <li className={styles.axis} aria-hidden="true">
          <span />
          <span className={styles.hours}><span>{hour(at - 24 * HOUR)}</span><span>{hour(at - 16 * HOUR)}</span><span>{hour(at - 8 * HOUR)}</span><span>now</span></span>
          <span />
        </li>
        {data.apps.map((a) => <Row key={a.id} app={a} at={at} />)}
      </ul>
      <p className={`quiet ${styles.note}`}>Each mark is one hour. A red bar means errors in the logs: press it to read them. Requests are counted since the app last started.</p>

      <h2 className={styles.heading}>The server</h2>
      <dl className={styles.machine}>
        <Fact name="Memory" used={memory !== null ? memory / machine.memoryBytes! : null}>
          {memory === null ? 'Not known' : <>{size(memory)} <small>of {size(machine.memoryBytes!)}</small></>}
        </Fact>
        <Fact name="Disk" used={1 - machine.diskFreeBytes / machine.diskBytes}>
          {size(machine.diskBytes - machine.diskFreeBytes)} <small>of {size(machine.diskBytes)}</small>
        </Fact>
        <Fact name="Processor" used={machine.load === null ? null : machine.load / machine.processors}>
          {machine.load === null ? 'Not known' : <>{Math.round((machine.load / machine.processors) * 100)}% <small>over the last minute</small></>}
        </Fact>
        <Fact name="Running for">{machine.upSeconds === null ? 'Not known' : span(machine.upSeconds * 1000)}</Fact>
        <Fact name="Last backup">
          {backup.result === 'none' ? 'None on this server'
            : <>{backup.lastAt === null ? 'Time not known' : dayAndTime(backup.lastAt)}{backup.result === 'failed' && <span className="problem"> failed</span>}</>}
        </Fact>
      </dl>
    </>
  )
}

function Fact({ name, used, children }: { name: string; used?: number | null; children: React.ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        {children}
        {typeof used === 'number' && <div className={styles.meter}><span className={used > 0.9 ? styles.full : undefined} style={{ width: `${Math.min(100, Math.max(1, used * 100))}%` }} /></div>}
      </dd>
    </div>
  )
}

function Row({ app, at }: { app: AppStatus; at: number }) {
  const { errorsByHour: hours, requests, startedAt } = app
  const errors = hours?.reduce((sum, n) => sum + n, 0) ?? null
  return (
    <li className={styles.row}>
      <div className={styles.who}>
        <Link to={`/logs?service=${app.id}`}>{app.name}</Link>
        <div className={styles.state}>
          <span className={app.state === 'up' ? undefined : styles[app.state]}>{STATES[app.state]}</span>
          {startedAt !== null && (app.state === 'up' || app.state === 'starting') && ` for ${span(at - startedAt)}`}
          {!!app.restarts && <span className={styles.failing}>, restarted itself {app.restarts} {app.restarts === 1 ? 'time' : 'times'}</span>}
        </div>
      </div>
      {hours ? <Day app={app} hours={hours} at={at} /> : <span className={styles.untracked}>Errors are not counted here, but its logs can be read</span>}
      <dl className={styles.figures}>
        {errors !== null && (
          <div><dd>{errors === 0 ? 'No' : <Link to={`/logs?service=${app.id}&level=ERROR&range=day`}>{count(errors)}</Link>}</dd> <dt>{errors === 1 ? 'error' : 'errors'}</dt></div>
        )}
        {requests && (
          <div><dd>{count(requests.total)}</dd> <dt>{requests.total === 1 ? 'request' : 'requests'}{requests.failed > 0 && <span className="problem">, {count(requests.failed)} failed</span>}</dt></div>
        )}
        {app.answerMillis !== null && <div><dt>answers in</dt> <dd>{app.answerMillis} ms</dd></div>}
        {app.memoryBytes !== null && <div><dt>uses</dt> <dd>{size(app.memoryBytes)}</dd></div>}
        {app.version && <div title={app.installedAt ? `Installed ${dayAndTime(app.installedAt)}` : undefined}><dt>version</dt> <dd>{app.version.slice(0, 7)}</dd></div>}
      </dl>
    </li>
  )
}

/** One mark an hour. Only hours with errors can be pressed, so the keyboard doesn't stop 24 times. */
function Day({ app, hours, at }: { app: AppStatus; hours: number[]; at: number }) {
  return (
    <div className={styles.day}>
      {hours.map((errors, i) => {
        const from = at - (hours.length - i) * HOUR
        if (!errors) return <span key={i} className={`${styles.hour} ${app.state === 'down' ? styles.off : ''}`} />
        const name = `${count(errors)} ${errors === 1 ? 'error' : 'errors'} between ${hour(from)} and ${hour(from + HOUR)}`
        const place = new URLSearchParams({ service: app.id, level: 'ERROR', range: 'pick', from: localInput(from), to: localInput(from + HOUR + 60_000) })
        // 1 error is already plain to see, and 100 don't push everything else flat
        const tall = `${Math.min(100, 34 + 33 * Math.log10(errors))}%`
        return <Link key={i} to={`/logs?${place}`} className={`${styles.hour} ${styles.broken}`} style={{ '--tall': tall } as React.CSSProperties} title={name} aria-label={`${app.name}: ${name}`} />
      })}
    </div>
  )
}
