import Icon from './ui/Icon'
import { MODULES } from '../lib/modules'

// The fitted parts of a sensor node as checkboxes, grouped Actuators / Sensors.
// values: modulesOf(device) plus edits; onChange(key, checked).
export default function ModuleList({ values, onChange, className = '' }) {
  return ['Actuators', 'Sensors'].map((group) => (
    <div key={group} className={className}>
      <p className="text-label-lg text-on-surface-variant mt-2 mb-1">{group}</p>
      {MODULES.filter((m) => m.group === group).map((m) => (
        <label key={m.key} className="state-layer flex items-center gap-3 h-12 px-2 -mx-2 rounded-lg cursor-pointer">
          <Icon name={m.icon} size={20} className="text-on-surface-variant" />
          <span className="flex-1 text-body-lg text-on-surface">{m.label}</span>
          <input type="checkbox" checked={!!values[m.key]} onChange={(e) => onChange(m.key, e.target.checked)} className="checkbox" />
        </label>
      ))}
    </div>
  ))
}
