import { Fragment, useEffect, useState } from 'react'
import { api, type ApiError, type Visit } from '../api'
import { clock, dayOf } from '../format'
import styles from './Activity.module.css'

const ACTIONS: Record<string, string> = {
  opened: 'Opened the portal', closed: 'Locked the portal', refused: 'Refused', registered: 'Set up the authenticator', logs: 'Read logs', data: 'Looked at a table',
}

/** "Chrome on Windows" from a browser's long description of itself. */
function device(agent: string | null): string {
  if (!agent) return 'Unknown device'
  const find = (names: [RegExp, string][]) => names.find(([pattern]) => pattern.test(agent))?.[1]
  const browser = find([[/Edg/, 'Edge'], [/OPR/, 'Opera'], [/Firefox/, 'Firefox'], [/Chrome/, 'Chrome'], [/Safari/, 'Safari']])
  const system = find([[/Android/, 'Android'], [/iPhone|iPad/, 'iOS'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/Linux/, 'Linux']])
  return browser && system ? `${browser} on ${system}` : agent
}

export default function Activity() {
  const [visits, setVisits] = useState<Visit[] | null>(null)
  const [problem, setProblem] = useState('')
  useEffect(() => {
    api<Visit[]>('/activity').then(setVisits, (e: ApiError) => setProblem(e.message))
  }, [])
  return (
    <>
      <h1>Visits</h1>
      <p className={styles.intro}>Every time someone opened this portal or was refused, and which logs and tables were looked at. If you see an address or device you don't know, change your password.</p>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <ol className={styles.list}>
        {visits?.map((v, i) => (
          <Fragment key={i}>
            {(i === 0 || dayOf(visits[i - 1].at) !== dayOf(v.at)) && <li className={styles.day}>{dayOf(v.at)}</li>}
            <li className={v.action === 'refused' ? styles.refused : undefined}>
              <time dateTime={new Date(v.at).toISOString()}>{clock(v.at)}</time>
              <span><strong>{ACTIONS[v.action] ?? v.action}</strong>{v.detail && v.action !== 'registered' && <span className={styles.detail}>{v.detail}</span>}</span>
              <span className={styles.device}>{device(v.device)} <br />{v.address}</span>
            </li>
          </Fragment>
        ))}
      </ol>
    </>
  )
}
