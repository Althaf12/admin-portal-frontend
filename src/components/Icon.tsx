const PATHS = {
  overview: 'M4 13h3l2.5-7 4 13 2.5-6h4',
  logs: 'M4 6h16M4 12h10M4 18h13',
  data: 'M4 5h16v14H4zM4 10h16M10 10v9',
  visits: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c1-3.5 4-5 7.5-5s6.5 1.5 7.5 5',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  search: 'M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM15.5 15.5 20 20',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M14 6l-6 6 6 6',
  next: 'M10 6l6 6-6 6',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  filter: 'M4 6h16M7 12h10M10 18h4',
  again: 'M19 12a7 7 0 1 1-2-5M19 4v4h-4',
} as const

export type IconName = keyof typeof PATHS

/** Decoration next to a word, or inside a button that has a name of its own. */
export default function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      <path d={PATHS[name]} />
    </svg>
  )
}

/** Eternivity's keyhole, the mark of this portal. */
export function Keyhole({ size = 28 }: { size?: number }) {
  return (
    <svg width={size * 0.55} height={size} viewBox="0 0 11 20" aria-hidden="true" style={{ flex: 'none' }}>
      <path d="M5.5.5a5.5 5.5 0 0 1 2.9 10.200l1.9 8.800H.7l1.9-8.800A5.5 5.5 0 0 1 5.5.5z" fill="var(--brass)" />
    </svg>
  )
}
