import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Ticket A11 (Ref 1.0 WP-CORE-06C with MED-02/03): FIN's fault rule text on the Alarm tab as possible causes and numbered steps.
// The texts are the Eko Hospital's own, from the saved FIN export (spec/fixtures/eko-hospital/alarms.json).
const win = {}
const load = file => { const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/' + file, import.meta.url), 'utf8'), { module: mod, window: win }); return mod.exports }
win.EKO_ALUI = load('alarm-ui.js')
const A = win.EKO_ALUI, T = load('tabs-ui.js')
const plain = x => JSON.parse(JSON.stringify(x))
const FIN = [...new Set(fs.readFileSync(new URL('./fixtures/eko-hospital/alarms.json', import.meta.url), 'utf8').match(/"[^"]*Possible Faults?[^"]*"/g).map(s => JSON.parse(s)))]

test('every FIN fault rule text in the Hospital export splits into its condition, causes and steps', () => {
  assert.equal(FIN.length, 4, 'the four rule texts of the export')
  const got = Object.fromEntries(FIN.map(t => { const a = plain(A.finAdvice(t)); return [a.condition, [a.causes.length, a.steps.length]] }))
  assert.deepEqual(got, { 'Overcooling': [4, 4], 'Fan Command Status Mismatch': [5, 4], 'Airflow Performance': [6, 5], 'Cooling Performance Not Meeting Setpoint': [6, 4] })
})

test('the forms FIN writes: "Possible Fault :" or "Possible Faults:", ". Recommendation" or ", Recommendation:", a final full stop or none', () => {
  assert.deepEqual(plain(A.finAdvice('Cooling_Performance_Not_Meeting_Setpoint - Possible Faults : Dirty filter, Blocked strainer. Recommendation : Verify valve operation, Inspect coil')),
    { condition: 'Cooling Performance Not Meeting Setpoint', causes: ['Dirty filter', 'Blocked strainer'], steps: ['Verify valve operation', 'Inspect coil'] })
  assert.deepEqual(plain(A.finAdvice('Overcooling - Possible Faults: temperature sensor issue, Manual override, Recommendation: Check for manual overrides')).causes, ['Temperature sensor issue', 'Manual override'])
  assert.deepEqual(plain(A.finAdvice('Airflow Performance - Possible Fault : Low supply airflow. Recommendation : Verify airflow.')).steps, ['Verify airflow'], 'no trailing full stop on a step')
})

test('text that is not a fault rule is left alone (the card shows it as before)', () => {
  for (const t of ['Supply air temperature high', '', null, 'Possible Faults: x', 'Fan trip - Recommendation: reset']) assert.equal(A.finAdvice(t), null, String(t))
})

test('on the Alarm tab: numbered steps, the causes folded with their count and "Not known" (FIN sends no check per cause), the text under technical detail', () => {
  const text = FIN.find(t => /^Cooling/.test(t)), adv = A.finAdvice(text)
  const h = T.alarmTab({ alarms: [{ id: '1', sev: 'critical' }], guide: { source: 'catalogue', steps: adv.steps, causes: adv.causes.map(x => ({ text: x })) }, tech: { code: '', points: [text] } })
  assert.match(h, /<ol class="ekSteps"><li>Verify valve operation<\/li><li>Inspect filter<\/li><li>Verify CHW<\/li><li>Inspect coil<\/li><\/ol>/)
  assert.match(h, /Possible causes and checks <span class="ekCount">6<\/span>/)
  assert.equal((h.match(/<span class="ekPri">Not known<\/span>/g) || []).length, 6)
  assert.match(h, /Show technical detail<\/summary><div class="tMono">Cooling_Performance_Not_Meeting_Setpoint - Possible Faults/)
  assert.doesNotMatch(h, /ruled out|Ruled out|Possible<\/span>/, 'no verdict is claimed without a check')
})

test('a rule text with Possible Faults but no Recommendation: the causes from it, the steps from the alarm\'s own recommendation', () => {
  const a = A.finAdvice('Overcooling - Possible Faults: Incorrect cooling control/PID tuning, Zone temperature sensor issue, Manual override', 'Recommendation: Verify temperature and setpoint, Check for manual overrides')
  assert.deepEqual(plain(a), { condition: 'Overcooling', causes: ['Incorrect cooling control/PID tuning', 'Zone temperature sensor issue', 'Manual override'], steps: ['Verify temperature and setpoint', 'Check for manual overrides'] })
  assert.deepEqual(plain(A.finAdvice('Overcooling - Possible Faults: a, b')).steps, [], 'no recommendation anywhere: causes only')
})
