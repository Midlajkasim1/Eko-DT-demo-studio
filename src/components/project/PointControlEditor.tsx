import type { PointControlClass, PointControlRole, PointControlSettings } from '@/types'
import { POINT_CLASSES, POINT_ROLES, rolesFor, storedPointControl } from '@/lib/pointControl'

const ROLE_ORDER: PointControlRole[] = ['setpoint', 'status', 'output', 'choice']
const ADDITIONAL_NAMES = [
  { key: 'setpoints', label: 'Setpoint names' },
  { key: 'statusPoints', label: 'On/off names' },
  { key: 'outputPoints', label: 'Valve, damper, and speed names' },
  { key: 'choicePoints', label: 'Mode names' },
] as const

export function PointControlEditor({
  value,
  onChange,
}: {
  value: PointControlSettings | undefined
  onChange: (next: PointControlSettings | undefined) => void
}) {
  const enabled = value?.enabled !== false
  const commit = (draft: PointControlSettings) => onChange(storedPointControl(draft))
  const toggleRole = (cls: PointControlClass, role: PointControlRole) => {
    const current = rolesFor(value, cls)
    const next = current.includes(role) ? current.filter(item => item !== role) : [...current, role]
    commit({
      ...value,
      equipment: { ...value?.equipment, [cls]: ROLE_ORDER.filter(item => next.includes(item)) },
    })
  }
  const setText = (key: typeof ADDITIONAL_NAMES[number]['key'], text: string) => {
    commit({ ...value, [key]: text })
  }
  return (
    <section className="ds-control-policy">
      <h3 className="ds-section-title" id="ds-control-policy-title">Point control policy</h3>
      <label className="ds-control-enable">
        <input
          type="checkbox"
          checked={enabled}
          onChange={() => commit({ ...value, enabled: enabled ? false : undefined })}
        />
        Enable control for approved FIN points
      </label>
      <p className="ds-control-description">Choose which point types can be approved. Use Save Settings to apply policy changes.</p>
      <fieldset className="ds-control-policy-options" disabled={!enabled} aria-labelledby="ds-control-policy-title">
        <table className="ds-control-policy-table">
          <thead>
            <tr>
              <th scope="col">Equipment</th>
              {POINT_ROLES.map(role => <th key={role.id} scope="col">{role.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {POINT_CLASSES.map(cls => (
              <tr key={cls.id}>
                <th scope="row">{cls.label}</th>
                {POINT_ROLES.map(role => (
                  <td key={role.id}>
                    <input
                      type="checkbox"
                      aria-label={`${cls.label} ${role.label}`}
                      checked={rolesFor(value, cls.id).includes(role.id)}
                      onChange={() => toggleRole(cls.id, role.id)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <details className="ds-control-extra-names">
          <summary>Additional point names</summary>
          <p className="ds-control-description">Enter comma-separated names to match against FIN point names.</p>
          <div className="ds-control-name-fields">
            {ADDITIONAL_NAMES.map(({ key, label }) => (
              <div className="ds-field" key={key}>
                <label htmlFor={`ds-control-name-${key}`}>{label}</label>
                <input id={`ds-control-name-${key}`} type="text" value={value?.[key] || ''}
                  onChange={e => setText(key, e.target.value)} />
              </div>
            ))}
          </div>
        </details>
      </fieldset>
    </section>
  )
}
