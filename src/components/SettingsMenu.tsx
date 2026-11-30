import { useState } from 'react'
import { useDismiss } from '../lib/useDismiss'
import {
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
import { BUILT_IN_THEMES, SYSTEM_THEME_ID } from '../theme/themes'
import { Toggle } from './ui'

const SYSTEMS = Object.keys(UNIT_SYSTEMS) as UnitSystem[]

/** Per-device preferences: theme, units and clock. None of them go into shared links. */
export function SettingsMenu() {
  const [open, setOpen] = useState(false)
  const menu = useDismiss<HTMLDivElement>(open, setOpen)
  const theme = useAppStore((s) => s.theme)
  const units = useAppStore((s) => s.units)
  const clock = useAppStore((s) => s.clock)
  const { setTheme, setUnits, setClock } = useAppStore.getState()
  const system = unitSystemOf(units)

  return (
    <div className="settings-menu panel" ref={menu}>
      <button
        aria-expanded={open}
        aria-label="Settings"
        title="Settings"
        onClick={() => setOpen(!open)}
      >
        <GearIcon />
      </button>
      {open && (
        <div className="menu-list settings-list" role="group" aria-label="Settings">
          <fieldset>
            <legend>Appearance</legend>
            <label className="setting">
              <span>Theme</span>
              <select value={theme} onChange={(e) => setTheme(e.target.value)}>
                {BUILT_IN_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
                <option value={SYSTEM_THEME_ID}>Match device</option>
              </select>
            </label>
          </fieldset>

          <fieldset>
            <legend>Units</legend>
            <Toggle<UnitSystem | 'custom'>
              label="Unit system"
              value={system ?? 'custom'}
              options={SYSTEMS.map((s) => ({ value: s, label: UNIT_SYSTEMS[s].label }))}
              onChange={(s) => s !== 'custom' && setUnits(UNIT_SYSTEMS[s].units)}
            />
            {system === null && <p className="muted small">A mix of systems, set below.</p>}
            <details className="advanced">
              <summary>Advanced</summary>
              {QUANTITIES.map((q) => (
                <UnitSelect key={q} quantity={q} />
              ))}
            </details>
          </fieldset>

          <fieldset>
            <legend>Time</legend>
            <Toggle
              label="Clock"
              value={clock}
              onChange={setClock}
              options={[
                { value: '24h', label: '24-hour' },
                { value: '12h', label: '12-hour' },
              ]}
            />
          </fieldset>
        </div>
      )}
    </div>
  )
}

/** One quantity's unit, on its own. */
function UnitSelect({ quantity }: { quantity: Quantity }) {
  const units = useAppStore((s) => s.units)
  const setUnits = useAppStore((s) => s.setUnits)
  return (
    <label className="setting">
      <span>{QUANTITY_LABELS[quantity]}</span>
      <select
        value={units[quantity]}
        onChange={(e) => setUnits({ ...units, [quantity]: e.target.value })}
      >
        {UNIT_CHOICES[quantity].map((u) => (
          <option key={u} value={u}>
            {UNIT_NAMES[u]}
          </option>
        ))}
      </select>
    </label>
  )
}

function GearIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 2.5v2.6M12 18.9v2.6M21.5 12h-2.6M5.1 12H2.5M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8M18.7 18.7l-1.8-1.8M7.1 7.1 5.3 5.3" />
      <circle cx="12" cy="12" r="6.6" />
    </svg>
  )
}
