import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { clearCache } from '../lib/fetcher'
import {
  formatDistance,
  formatHeight,
  formatPrecipitation,
  formatSpeed,
  formatTemperature,
  QUANTITIES,
  QUANTITY_LABELS,
  UNIT_CHOICES,
  UNIT_NAMES,
  UNIT_SYSTEMS,
  unitSystemOf,
  type Quantity,
  type UnitSystem,
} from '../lib/units'
import { useAppStore } from '../state/store'
import { readThemeFile } from '../theme/importTheme'
import {
  BUILT_IN_THEMES,
  DARK_THEME,
  LIGHT_THEME,
  SYSTEM_THEME_ID,
  ThemeError,
  type Theme,
} from '../theme/themes'
import { formatClock } from '../time/time'
import { CREDITS } from './credits'
import { Dialog, DialogSection } from './Dialog'
import { HoldButton } from './HoldButton'
import { GearIcon } from './icons'
import { ExternalLink, Toggle } from './ui'

const SYSTEMS = Object.keys(UNIT_SYSTEMS) as UnitSystem[]

/** The gear button in the top bar, and the Settings dialog it opens. */
export function SettingsMenu() {
  const [open, setOpen] = useState(false)
  return (
    <div className="settings-menu panel">
      <button
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Settings"
        title="Settings"
        onClick={() => setOpen(true)}
      >
        <GearIcon />
      </button>
      <SettingsDialog open={open} onClose={() => setOpen(false)} />
    </div>
  )
}

/** Per-device preferences: theme, units and clock. None of them go into shared links. */
function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} title="Settings" onClose={onClose} className="settings-dialog">
      <p className="muted small settings-intro">
        These stay on this device and are left out of shared links.
      </p>
      <DialogSection title="Appearance">
        <ThemeSettings />
      </DialogSection>
      <DialogSection title="Units">
        <UnitSettings />
      </DialogSection>
      <DialogSection title="Date and time">
        <ClockSetting />
      </DialogSection>
      <DialogSection title="Stored data">
        <StoredData />
      </DialogSection>
      <DialogSection title="About">
        <About />
      </DialogSection>
    </Dialog>
  )
}

/** A setting's name and what it does, beside (or, when narrow, above) its control. */
function Row({ name, about, children }: { name: string; about?: ReactNode; children: ReactNode }) {
  return (
    <div className="setting-row">
      <div className="setting-text">
        <span className="setting-name">{name}</span>
        {about && <span className="muted small">{about}</span>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  )
}

/** The theme, among the built-in ones and those imported from a file. */
function ThemeSettings() {
  const theme = useAppStore((s) => s.theme)
  const importedThemes = useAppStore((s) => s.importedThemes)
  const { setTheme, addTheme, removeTheme } = useAppStore.getState()
  const fileInput = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const imported = importedThemes.find((t) => t.id === theme)
  // A theme since removed resolves to the device's (see resolveTheme).
  const selected = (imported ?? BUILT_IN_THEMES.find((t) => t.id === theme))?.id ?? SYSTEM_THEME_ID

  async function onFile(file: File) {
    setProblem(null)
    try {
      const kept = addTheme(await readThemeFile(file))
      if (!kept)
        setProblem(
          'This browser won’t keep the theme after you leave. A private window may be the reason.',
        )
    } catch (error) {
      if (!(error instanceof ThemeError)) throw error
      setProblem(error.message)
    }
  }

  const choices: { id: string; name: string; preview: ReactNode }[] = [
    {
      id: SYSTEM_THEME_ID,
      name: 'Match device',
      preview: <ThemePreview theme={LIGHT_THEME} also={DARK_THEME} />,
    },
    ...[...BUILT_IN_THEMES, ...importedThemes].map((t) => ({
      id: t.id,
      name: t.name,
      preview: <ThemePreview theme={t} />,
    })),
  ]

  return (
    <>
      <div className="theme-grid" role="radiogroup" aria-label="Theme">
        {choices.map((c) => (
          <label key={c.id} className="theme-card">
            <input
              type="radio"
              name="theme"
              className="sr-only"
              checked={selected === c.id}
              onChange={() => {
                setProblem(null)
                setTheme(c.id)
              }}
            />
            {c.preview}
            <span className="theme-name">{c.name}</span>
          </label>
        ))}
      </div>
      <div className="theme-actions">
        <button onClick={() => fileInput.current?.click()}>Import a theme…</button>
        {imported && (
          <HoldButton
            action={`remove “${imported.name}”`}
            onConfirm={() => removeTheme(imported.id)}
            onClickInstead={() => removeTheme(imported.id)}
          >
            Remove “{imported.name}”
          </HoldButton>
        )}
      </div>
      <input
        ref={fileInput}
        type="file"
        hidden
        aria-label="Theme file"
        accept=".json,.jsonc,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Cleared, so picking the same file again (after an edit) counts as a change.
          e.target.value = ''
          if (file) void onFile(file)
        }}
      />
      {problem ? (
        <p className="setting-problem small" role="alert">
          {problem}
        </p>
      ) : (
        <p className="muted small">
          A VS Code colour theme file (.json) works too. The map keeps its own colours.
        </p>
      )}
    </>
  )
}

/** A thumbnail of a theme: a panel with a heading, text, a link and the accent; or two, split. */
function ThemePreview({ theme, also }: { theme: Theme; also?: Theme }) {
  return (
    <span className="theme-preview" aria-hidden="true">
      <ThemeHalf theme={theme} />
      {also && <ThemeHalf theme={also} />}
    </span>
  )
}

function ThemeHalf({ theme }: { theme: Theme }) {
  const c = theme.colors
  return (
    <span
      className="theme-half"
      style={{ background: c.background, borderColor: c['panel.border'] }}
    >
      <span style={{ background: c.foreground, width: '70%' }} />
      <span style={{ background: c.descriptionForeground, width: '50%' }} />
      <span style={{ background: c['textLink.foreground'], width: '60%' }} />
      <span className="theme-accent" style={{ background: c.accent }} />
    </span>
  )
}

function UnitSettings() {
  const units = useAppStore((s) => s.units)
  const setUnits = useAppStore((s) => s.setUnits)
  const system = unitSystemOf(units)
  const sample = [
    formatTemperature(21, units),
    formatPrecipitation(12, units),
    formatDistance(8, units),
    formatHeight(1200, units),
    formatSpeed(15, units),
  ].join(' · ')

  return (
    <>
      <Row name="Measurements" about={`For example ${sample}`}>
        <Toggle<UnitSystem | 'custom'>
          label="Unit system"
          value={system ?? 'custom'}
          options={SYSTEMS.map((s) => ({ value: s, label: UNIT_SYSTEMS[s].label }))}
          onChange={(s) => s !== 'custom' && setUnits(UNIT_SYSTEMS[s].units)}
        />
      </Row>
      <details className="advanced" open={system === null || undefined}>
        <summary>Choose each unit{system === null && ' (a mix of systems)'}</summary>
        {QUANTITIES.map((q) => (
          <UnitSelect key={q} quantity={q} />
        ))}
      </details>
    </>
  )
}

/** One quantity's unit, on its own. */
function UnitSelect({ quantity }: { quantity: Quantity }) {
  const units = useAppStore((s) => s.units)
  const setUnits = useAppStore((s) => s.setUnits)
  const id = useId()
  return (
    <div className="setting-row compact">
      <label className="setting-name" htmlFor={id}>
        {QUANTITY_LABELS[quantity]}
      </label>
      <select
        id={id}
        value={units[quantity]}
        onChange={(e) => setUnits({ ...units, [quantity]: e.target.value })}
      >
        {UNIT_CHOICES[quantity].map((u) => (
          <option key={u} value={u}>
            {UNIT_NAMES[u]}
          </option>
        ))}
      </select>
    </div>
  )
}

/** An afternoon time, to show the difference. */
const SAMPLE_MINUTES = 18 * 60 + 5

function ClockSetting() {
  const clock = useAppStore((s) => s.clock)
  const setClock = useAppStore((s) => s.setClock)
  return (
    <Row name="Clock" about="For sunrise, moonrise and other times of day.">
      <Toggle
        label="Clock"
        value={clock}
        onChange={setClock}
        options={[
          { value: '24h', label: formatClock(SAMPLE_MINUTES, '24h') },
          { value: '12h', label: formatClock(SAMPLE_MINUTES, '12h') },
        ]}
      />
    </Row>
  )
}

/** What the browser says this site keeps on the device, in bytes, if it says. */
async function storedBytes(): Promise<number | null> {
  if (!navigator.storage?.estimate) return null
  const { usage } = await navigator.storage.estimate()
  return usage ?? null
}

function formatBytes(bytes: number): string {
  const mb = bytes / 1e6
  return mb < 1 ? 'under 1 MB' : `about ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}

/** The on-device cache of answers from data services, and resetting the settings. */
function StoredData() {
  const resetPreferences = useAppStore((s) => s.resetPreferences)
  const [bytes, setBytes] = useState<number | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    storedBytes().then(
      (b) => !cancelled && setBytes(b),
      (e: unknown) => console.warn('PhiloTerra: no storage estimate', e),
    )
    return () => {
      cancelled = true
    }
  }, [status])

  async function clear() {
    setBusy(true)
    try {
      await clearCache()
      setStatus('The cache is empty, so places will load from the network again.')
    } catch (e) {
      console.warn('PhiloTerra: clearing the cache failed', e)
      setStatus('This browser didn’t let the cache be cleared.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Row
        name="Cached data"
        about={
          <>
            Weather, articles and other answers are kept for a while, so places you revisit open
            quickly and free services get fewer requests.
            {bytes !== null && ` This site stores ${formatBytes(bytes)} on this device.`}
          </>
        }
      >
        <button onClick={clear} disabled={busy}>
          {busy ? 'Clearing…' : 'Clear cache'}
        </button>
      </Row>
      {status && (
        <p className="muted small" role="status">
          {status}
        </p>
      )}
      <Row
        name="Reset settings"
        about="Puts the theme, units and clock back as they were on your first visit. Hold the button down to reset."
      >
        <HoldButton
          action="reset your settings"
          onConfirm={resetPreferences}
          onClickInstead={resetPreferences}
        >
          Reset
        </HoldButton>
      </Row>
    </>
  )
}

function About() {
  return (
    <>
      <p className="small">
        PhiloTerra shows what is known about any place on Earth at any moment: its articles, weather
        and climate, night sky, history and land. It is a personal, non-commercial project built on
        free and open data.
      </p>
      <dl className="credits small">
        {CREDITS.map((c) => (
          <div key={c.what}>
            <dt className="muted">{c.what}</dt>
            <dd>
              {c.sources.map((s, i) => (
                <span key={s.name}>
                  {i > 0 && ', '}
                  <ExternalLink href={s.url}>{s.name}</ExternalLink>
                  {s.note && <span className="muted"> ({s.note})</span>}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}
