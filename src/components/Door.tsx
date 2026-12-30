import { useState, type FormEvent } from 'react'
import { api, signInUrl, type ApiError, type Gate } from '../api'
import { Keyhole } from './Icon'
import styles from './Door.module.css'

interface Props {
  gate: Gate
  onGate: (gate: Gate) => void
  onRetry: () => void
}

/** Everything that can be between the visitor and the portal. */
export default function Door({ gate, onGate, onRetry }: Props) {
  return (
    <main className={styles.door}>
      <p className={styles.name}><Keyhole size={40} />Eternivity admin</p>
      {gate === 'loading' ? <p className={styles.waiting} role="status">Checking your sign-in</p> : <div className={styles.sheet}>
      {gate === 'signed-out' && (
        <>
          <h1>Sign in first</h1>
          <p>Use your Eternivity account. You come back here afterwards.</p>
          <a className="button" href={signInUrl()}>Sign in</a>
        </>
      )}
      {gate === 'not-admin' && (
        <>
          <h1>This account can't open the admin portal</h1>
          <p>Sign in with the admin account to go on.</p>
          <a className="button" href={signInUrl()}>Use another account</a>
        </>
      )}
      {gate === 'unreachable' && (
        <>
          <h1>The server did not answer</h1>
          <p>Check your connection. If other sites work, the admin server itself may be down.</p>
          <button onClick={onRetry}>Try again</button>
        </>
      )}
      {gate === 'code' && <Code onOpen={() => onGate('open')} />}
      {gate === 'setup' && <Setup onOpen={() => onGate('open')} />}
      </div>}
    </main>
  )
}

function CodeField({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  return (
    <label>
      Code from your authenticator app
      <input
        className={styles.code} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric" autoComplete="one-time-code" autoFocus required pattern="[0-9]{6}" title="6 digits"
      />
    </label>
  )
}

function useSending() {
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)
  const send = async (work: () => Promise<void>) => {
    setSending(true)
    setProblem('')
    try {
      await work()
    } catch (e) {
      setProblem((e as ApiError).message)
    } finally {
      setSending(false)
    }
  }
  return { problem, sending, send }
}

function Code({ onOpen }: { onOpen: () => void }) {
  const [code, setCode] = useState('')
  const { problem, sending, send } = useSending()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void send(async () => {
      try {
        await api('/session/open', { body: { code } })
        onOpen()
      } catch (error) {
        setCode('')
        throw error
      }
    })
  }
  return (
    <form onSubmit={submit}>
      <h1>Enter your code</h1>
      <CodeField value={code} onChange={setCode} />
      <p className="problem" role="alert">{problem}</p>
      <button disabled={sending || code.length !== 6}>{sending ? 'Opening' : 'Open the portal'}</button>
      <p className="quiet">It is the entry named Eternivity Admin.</p>
    </form>
  )
}

function Setup({ onOpen }: { onOpen: () => void }) {
  const [setupKey, setSetupKey] = useState('')
  const [scan, setScan] = useState<{ secret: string; qrImage: string } | null>(null)
  const [code, setCode] = useState('')
  const { problem, sending, send } = useSending()

  if (!scan) {
    return (
      <form onSubmit={(e) => { e.preventDefault(); void send(async () => setScan(await api('/session/setup', { body: { setupKey } }))) }}>
        <h1>Set up your authenticator</h1>
        <p>This happens once. The setup key is on the server, so only someone who can reach it can register a phone.</p>
        <label>
          Setup key
          <input value={setupKey} onChange={(e) => setSetupKey(e.target.value)} type="password" autoComplete="off" autoFocus required />
        </label>
        <p className="problem" role="alert">{problem}</p>
        <button disabled={sending || !setupKey}>Continue</button>
      </form>
    )
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(async () => { await api('/session/register', { body: { setupKey, code } }); onOpen() }) }}>
      <h1>Scan this with Google Authenticator</h1>
      <img className={styles.qr} src={scan.qrImage} alt="QR code for your authenticator app" />
      <p className="quiet">On this phone already? Add this key by hand instead:</p>
      <p className={styles.secret}>{scan.secret}</p>
      <CodeField value={code} onChange={setCode} />
      <p className="problem" role="alert">{problem}</p>
      <button disabled={sending || code.length !== 6}>Finish and open the portal</button>
    </form>
  )
}
