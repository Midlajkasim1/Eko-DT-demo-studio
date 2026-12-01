import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Ticket A05 (Ref 1.0 WP-CORE-01A, CORE-01B): one alarm reads the same on every surface. Sample data in the shapes of
// docs/ui-v2-data-contracts.md (the Medical demo: FCU L2-01 with WO-5127, the oxygen line, the medication fridge).
const mod = { exports: {} }
vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/alarm-ui.js', import.meta.url), 'utf8'), { module: mod })
const UI = mod.exports

const NOW = new Date(2026, 10, 5, 10, 0).getTime(), H = 3600000
const FCU = { id: 'FCU L2-01', tag: 'FCU L2-01' }
const O2 = { id: 'O2-LINE-1', tag: 'O2-LINE-1', nameEn: 'Oxygen line, Level 1', nameAr: 'خط الأكسجين، المستوى 1' }
const FR = { id: 'FR-03', tag: 'FR-03', nameEn: 'Medication fridge FR-03' }
const fcuAlarm = { id: 'fin-1', asset: 'FCU L2-01', sev: 'high', ack: null, raisedAt: NOW - 2 * H, wo: { id: 'WO-5127', status: 'Assigned' } }

test('priority chip: "P1 · Critical", "P2 · High", "P3 · Medium"; low and P4 read Medium; outline once acknowledged or shelved', () => {
  assert.equal(UI.priority('critical').label, 'P1 · Critical')
  assert.equal(UI.priority('high').label, 'P2 · High')
  assert.equal(UI.priority('medium').label, 'P3 · Medium')
  assert.equal(UI.priority('low').label, 'P3 · Medium')
  assert.equal(UI.priority('high', 'ar').label, 'P2 · مرتفع')
  assert.equal(UI.chip(fcuAlarm), '<span class="ekPri" data-sev="high" data-ack="0">P2 · High</span>')
  assert.match(UI.chip({ ...fcuAlarm, ack: { at: NOW, by: 'x' } }), /data-ack="1"/)
  assert.match(UI.chip({ ...fcuAlarm, shelved: { until: NOW + H } }), /data-ack="1"/)
})

test('one marker per piece of equipment: its highest active priority; back to normal does not count', () => {
  assert.deepEqual({ ...UI.marker([{ sev: 'medium' }, { sev: 'high' }]) }, { sev: 'high', ack: false }, 'one High and one Medium: one triangle')
  assert.deepEqual({ ...UI.marker([{ sev: 'high', ack: { at: NOW } }, { sev: 'medium' }]) }, { sev: 'high', ack: true }, 'the High acknowledged: outline')
  assert.deepEqual({ ...UI.marker([{ sev: 'high', shelved: { until: NOW + H } }]) }, { sev: 'high', ack: true }, 'shelved keeps its marker, in outline')
  assert.equal(UI.marker([{ sev: 'critical', normal: NOW }]), null, 'back to normal: no marker')
  assert.equal(UI.marker([]), null)
  // the chip and the marker of the same alarm agree
  const m = UI.markerHtml('FCU L2-01', [fcuAlarm])
  assert.match(m, /data-sev="high" data-ack="0"/)
  assert.match(UI.chip(fcuAlarm), /data-sev="high" data-ack="0"/)
})

test('display name: the plain name then the tag in the code font; the tag alone when the data has no name; never doubled', () => {
  assert.equal(UI.displayName(O2), 'Oxygen line, Level 1 <span class="ekTag">O2-LINE-1</span>')
  assert.equal(UI.displayName(O2, 'ar'), 'خط الأكسجين، المستوى 1 <span class="ekTag">O2-LINE-1</span>')
  assert.equal(UI.displayName(FCU), 'FCU L2-01', 'no plain name: the tag is the name, in the app font')
  assert.equal(UI.displayName(FR), 'Medication fridge FR-03', 'a name that carries its tag is not doubled')
  assert.equal(UI.displayName({ id: 'X<1>', nameEn: 'A & B' }), 'A &amp; B <span class="ekTag">X&lt;1&gt;</span>', 'escaped')
})

test('source word: the record\'s own, then Fire panel or Access control, then the site\'s word, then the system, then BMS', () => {
  assert.equal(UI.sourceWord({ source: 'BACnet' }, { sourceWord: 'FIN' }), 'BACnet')
  assert.equal(UI.sourceWord({ fam: 'fire' }, { sourceWord: 'FIN' }), 'Fire panel')
  assert.equal(UI.sourceWord({ fam: 'sec' }), 'Access control')
  assert.equal(UI.sourceWord({ fam: 'fire' }, null, 'ar'), 'لوحة الحريق')
  assert.equal(UI.sourceWord({ fam: 'sys' }, { sourceWord: 'FIN' }), 'FIN')
  assert.equal(UI.sourceWord({ sys: 'HVAC' }), 'HVAC')
  assert.equal(UI.sourceWord({}), 'BMS')
})

test('state line: active, acknowledged, shelved, back to normal, with the work order; English and Arabic', () => {
  assert.equal(UI.stateLine(fcuAlarm, { now: NOW }), 'Active 2 h · not acknowledged in EKO · WO-5127 Assigned')
  assert.equal(UI.stateLine({ raisedAt: NOW - 36 * 60000 }, { now: NOW }), 'Active 36 min · not acknowledged in EKO')
  assert.equal(UI.stateLine({ raisedAt: NOW - 50 * H }, { now: NOW }), 'Active 2 d · not acknowledged in EKO')
  const ackAt = new Date(2026, 10, 5, 9, 9).getTime()
  assert.equal(UI.stateLine({ ack: { at: ackAt, by: 'shift' } }, { now: NOW, person: () => 'the shift engineer' }), 'Acknowledged in EKO 09:09 by the shift engineer')
  assert.equal(UI.stateLine({ ack: { time: '09:09', who: 'FM' } }, { now: NOW }), 'Acknowledged in EKO 09:09 by FM', "today's acknowledgement shape still reads")
  assert.equal(UI.stateLine({ raisedAt: NOW - H, shelved: { until: new Date(2026, 10, 5, 14, 30).getTime() } }, { now: NOW }),
    'Active 1 h · not acknowledged in EKO · shelved until 14:30')
  assert.equal(UI.stateLine({ normal: new Date(2026, 10, 5, 9, 45).getTime() }, { now: NOW }), 'Back to normal 09:45 · not acknowledged in EKO')
  assert.equal(UI.stateLine(fcuAlarm, { now: NOW, lang: 'ar' }), 'نشط 2 س · دون إقرار في EKO · WO-5127 Assigned')
})

test('a point with no shape in the model says so; a model element says nothing', () => {
  assert.equal(UI.pointNote({ modelEl: false }), 'Sensor point, shown at its room')
  assert.equal(UI.pointNote({ modelEl: false }, { demo: true }), 'Demo value, shown at its room')
  assert.equal(UI.pointNote({ modelEl: false }, { lang: 'ar' }), 'نقطة استشعار، تظهر عند غرفتها')
  assert.equal(UI.pointNote({ modelEl: true }), '')
})
