import { useCallback, useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { api, IS_TEST, PLACE, whenLocked, type Gate } from './api'
import Door from './components/Door'
import Icon, { Keyhole, type IconName } from './components/Icon'
import Activity from './pages/Activity'
import Data from './pages/Data'
import Logs from './pages/Logs'
import Overview from './pages/Overview'
import styles from './App.module.css'

const PAGES: [path: string, name: string, icon: IconName][] = [
  ['/', 'Overview', 'overview'], ['/logs', 'Logs', 'logs'], ['/data', 'Data', 'data'], ['/activity', 'Visits', 'visits'],
]

export default function App() {
  const [gate, setGate] = useState<Gate>('loading')

  const look = useCallback(() => {
    api<{ state: Gate }>('/session').then((s) => setGate(s.state), (e: { status: number }) => {
      if (e.status !== 401 && e.status !== 403) setGate('unreachable')
    })
  }, [])

  useEffect(() => {
    whenLocked(setGate)
    look()
  }, [look])

  if (gate !== 'open') return <Door gate={gate} onGate={setGate} onRetry={look} />

  const close = () => {
    api('/session/close', { body: {} }).then(() => setGate('code'), () => setGate('unreachable'))
  }

  return (
    <div className={styles.shell}>
      <header className={styles.frame}>
        <div className={styles.name}>
          <Keyhole />
          <span>Eternivity admin <span className={`${styles.place} ${IS_TEST ? styles.test : ''}`}>{PLACE}</span></span>
        </div>
        <nav className={styles.nav} aria-label="Pages">
          {PAGES.map(([path, name, icon]) => <NavLink key={path} to={path} end={path === '/'}><Icon name={icon} />{name}</NavLink>)}
        </nav>
        <button className={styles.lock} onClick={close}><Icon name="lock" />Lock</button>
      </header>
      <main className={styles.main}>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/data" element={<Data />} />
          <Route path="/data/:database/:table" element={<Data />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
