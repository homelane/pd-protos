// Prototype controls, not product UI. Persona stands in for login, device for the device.
import { useState } from 'react'
import { extraCount, resetDemo } from '../lib/api.js'
export function DemoBar({ persona, onPersona, device, onDevice, options, note, brand, onSwitchBrand }) {
  const n = extraCount()
  const [q, setQ] = useState('')
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()) || o.value === persona) : options
  return (
    <div className="demobar">
      <span className="demobar__tag">Prototype</span>
      {brand && (
        <button type="button" className="demobar__reset" onClick={onSwitchBrand} title="Back to the brand choice">
          {brand === 'designcafe' ? 'DesignCafe' : 'HomeLane'} · switch brand
        </button>
      )}
      <span className="demobar__hint">Role and device live here, outside the product</span>
      <label className="demobar__field">
        <span>View as</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`find a person or role (${options.length})`}
          style={{
            font: 'inherit',
            fontSize: 12,
            padding: '2px 6px',
            borderRadius: 6,
            border: '1px solid #555',
            background: '#2a2a2c',
            color: '#fff',
            width: 150,
            marginRight: 6,
          }}
        />
        <select value={persona} onChange={(e) => onPersona(e.target.value)}>
          {Object.entries(
            shown.reduce((m, o) => {
              const g = o.label.split(' · ')[0]
              ;(m[g] = m[g] || []).push(o)
              return m
            }, {})
          ).map(([g, list]) => (
            <optgroup key={g} label={g}>
              {list.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label.split(' · ').slice(1).join(' · ') || o.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="seg" role="group" aria-label="Device">
        <button aria-pressed={device === 'laptop'} onClick={() => onDevice('laptop')}>
          Laptop
        </button>
        <button aria-pressed={device === 'phone'} onClick={() => onDevice('phone')}>
          Phone
        </button>
      </div>
      <span className="demobar__note">{note}</span>
      {n > 0 && (
        <button type="button" className="demobar__reset" onClick={resetDemo} title="Forget the events recorded in this browser and reload">
          {n} recorded here · reset
        </button>
      )}
    </div>
  )
}
