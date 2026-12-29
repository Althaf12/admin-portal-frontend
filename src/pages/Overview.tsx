import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type ApiError, type AppStatus, type Overview as Data } from '../api'
import { count, dayAndTime, size, span } from '../format'
import { summarise } from '../summary'
import styles from './Overview.module.css'

const STATES = { up: 'Running', starting: 'Starting', failing: 'Not answering', down: 'Down' }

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
  const { machine, backup } = data
  return (
    <>
      <div className={`${styles.summary} ${styles[summary.tone]}`} role="status">
        <h1>{summary.sentence}</h1>
        {summary.notes.map((n) => <p key={n}>{n}</p>)}
      </div>
      <p className="quiet">
        {data.environment === 'test' ? 'Test server' : 'Production server'}, looked at {dayAndTime(data.at)}
        {problem && <span className="problem">. Not updated since: {problem}</span>}
      </p>

      <table className={styles.board}>
        <thead>
          <tr>
            <th scope="col">Service</th><th scope="col">State</th><th scope="col">Errors, 24 h</th><th scope="col">Requests</th>
            <th scope="col">Answers in</th><th scope="col">Memory</th><th scope="col">Version</th>
          </tr>
        </thead>
        <tbody>{data.apps.map((a) => <Row key={a.id} app={a} at={data.at} />)}</tbody>
      </table>
      <p className="quiet">Requests are counted since each app last started. Failed ones are the server's fault, not a visitor's mistake.</p>

      <h2 className={styles.heading}>The server</h2>
      <dl className={styles.machine}>
        <Fact name="Memory in use">
          {machine.memoryBytes !== null && machine.memoryFreeBytes !== null
            ? `${size(machine.memoryBytes - machine.memoryFreeBytes)} of ${size(machine.memoryBytes)}` : 'Not known'}
        </Fact>
        <Fact name="Disk in use">{size(machine.diskBytes - machine.diskFreeBytes)} of {size(machine.diskBytes)}</Fact>
        <Fact name="Processor load">
          {machine.load === null ? 'Not known' : `${Math.round((machine.load / machine.processors) * 100)}% over the last minute`}
        </Fact>
        <Fact name="Running for">{machine.upSeconds === null ? 'Not known' : span(machine.upSeconds * 1000)}</Fact>
        <Fact name="Last backup">
          {backup.result === 'none' ? 'None on this server'
            : `${backup.lastAt === null ? 'Time not known' : dayAndTime(backup.lastAt)}${backup.result === 'failed' ? ', failed' : ''}`}
        </Fact>
      </dl>
    </>
  )
}

function Fact({ name, children }: { name: string; children: React.ReactNode }) {
  return <div><dt>{name}</dt><dd>{children}</dd></div>
}

/** On a phone, a figure that a service doesn't have is left out instead of shown as a dash. */
const none = (value: unknown) => (value === null ? styles.none : undefined)

function Row({ app, at }: { app: AppStatus; at: number }) {
  const { errorsLastDay: errors, requests } = app
  return (
    <tr>
      <th scope="row"><Link to={`/logs?service=${app.id}`}>{app.name}</Link></th>
      <td data-label="State">
        <span className={styles[app.state]}>{STATES[app.state]}</span>
        {app.startedAt !== null && app.state !== 'down' && <span className="quiet"> for {span(at - app.startedAt)}</span>}
        {!!app.restarts && <span className={styles.failing}>, restarted itself {app.restarts} {app.restarts === 1 ? 'time' : 'times'}</span>}
      </td>
      <td data-label="Errors, 24 h" className={none(errors)}>
        {errors === null ? '–' : errors === 0 ? '0' : <Link to={`/logs?service=${app.id}&level=ERROR&range=day`}>{count(errors)}</Link>}
      </td>
      <td data-label="Requests" className={none(requests)}>
        {requests ? count(requests.total) : '–'}
        {!!requests?.failed && <span className={styles.down}>, {count(requests.failed)} failed</span>}
      </td>
      <td data-label="Answers in" className={none(app.answerMillis)}>{app.answerMillis === null ? '–' : `${app.answerMillis} ms`}</td>
      <td data-label="Memory" className={none(app.memoryBytes)}>{app.memoryBytes === null ? '–' : size(app.memoryBytes)}</td>
      <td data-label="Version" className={none(app.version)} title={app.installedAt ? `Installed ${dayAndTime(app.installedAt)}` : undefined}>
        {app.version ? <>{app.version.slice(0, 7)}{app.installedAt && <span className="quiet"> {dayAndTime(app.installedAt)}</span>}</> : '–'}
      </td>
    </tr>
  )
}
