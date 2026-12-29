import { useCallback, useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { api, whenLocked, type Gate } from './api'
import Door from './components/Door'
import Activity from './pages/Activity'
import Logs from './pages/Logs'
import Overview from './pages/Overview'
import styles from './App.module.css'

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
    <>
      <header className={styles.header}>
        <span className={styles.name}>Eternivity admin</span>
        <nav className={styles.nav} aria-label="Pages">
          <NavLink to="/" end>Overview</NavLink>
          <NavLink to="/logs">Logs</NavLink>
          <NavLink to="/activity">Visits</NavLink>
        </nav>
        <button className={`plain ${styles.close}`} onClick={close}>Lock</button>
      </header>
      <main className={styles.main}>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/logs" element={<Logs />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  )
}
