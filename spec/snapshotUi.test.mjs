import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// The bridge from Developer B's DashboardSnapshot (src/lib/dashboard/contracts.ts) to the A modules' inputs, and back for actions.
const win = {}
const load = file => { const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/' + file, import.meta.url), 'utf8'), { module: mod, window: win }); return mod.exports }
win.EKO_ALUI = load('alarm-ui.js')
const S = load('snapshot-ui.js'), U = win.EKO_ALUI, T = load('tabs-ui.js')
const plain = x => JSON.parse(JSON.stringify(x))

const SNAP = {
  alarms: [
    { id: 'a1', asset: 'FCU-1', sev: 'high', state: 'active', ack: false, title: { en: 'Cooling low', ar: 'تبريد منخفض' }, raisedAt: '2026-11-05T08:00:00Z', canAcknowledge: true, canShelve: true },
    { id: 'a2', asset: 'O2', sev: 'critical', state: 'active', ack: true, title: { en: 'Pressure low', ar: '' }, raisedAt: '2026-11-05T09:00:00Z', canAcknowledge: true, canShelve: false },
    { id: 'a3', asset: 'AHU', sev: 'medium', state: 'returned', ack: false, title: { en: 'Filter', ar: '' }, raisedAt: '2026-11-05T07:00:00Z', canAcknowledge: true, canShelve: true }],
  equipment: [{ id: 'FCU-1', displayName: { en: 'Fan coil 1', ar: 'ملف المروحة 1' }, type: { en: 'Fan coil unit', ar: '' }, level: { en: 'Level 2', ar: 'المستوى 2' }, modelGuid: null, graphics: null, comparison: null }],
  workOrders: { state: 'ok', orders: [
    { id: 'WO-1', equipmentId: 'FCU-1', alarmId: 'a1', title: { en: 'Fix valve', ar: '' }, type: 'corrective', state: 'assigned', raisedAt: '2026-11-05T08:10:00Z' },
    { id: 'WO-0', equipmentId: 'FCU-1', title: { en: 'Coil cleaned', ar: '' }, type: 'preventive', state: 'closed', raisedAt: '2026-10-01T08:00:00Z', closedAt: '2026-10-02T08:00:00Z' }] }
}

test('alarms: ISO times to ms, titles to plain words, the open work order linked, canShelve false is no shelving, returned is normal', () => {
  const [a1, a2, a3] = plain(S.alarms(SNAP))
  assert.equal(a1.raisedAt, Date.parse('2026-11-05T08:00:00Z'))
  assert.equal(a1.plainAr, 'تبريد منخفض'); assert.deepEqual(a1.wo, { id: 'WO-1', status: 'Assigned' }); assert.equal(a1.ack, null)
  assert.equal(a2.noShelve, true); assert.ok(a2.ack)
  assert.ok(a3.normal); assert.equal(plain(S.alarms({ ...SNAP, workOrders: { state: 'off', orders: [] } }))[0].wo, undefined)
})

test('state line: an acknowledgement without time or person (not in the draft contract) is shown plainly, never as 1970 or "by "', () => {
  const [, a2, a3] = S.alarms(SNAP)
  assert.equal(U.stateLine(a2, { now: Date.now() }), 'Acknowledged in EKO')
  assert.equal(U.stateLine(a2, { lang: 'ar' }), 'تم الإقرار في EKO')
  assert.match(U.stateLine(a3, {}), /^Back to normal · not acknowledged in EKO$/)
  assert.equal(U.stateLine({ ack: { at: new Date(2026, 0, 1, 9, 5).getTime(), by: 'FM' } }, {}), 'Acknowledged in EKO 09:05 by FM', 'unchanged when sent')
})

test('assets and activity: names by language, no model element marked; open then closed work orders, CAFM linked only when ok', () => {
  const a = plain(S.assets(SNAP))['FCU-1']
  assert.equal(a.nameAr, 'ملف المروحة 1'); assert.equal(a.modelEl, false); assert.equal(U.displayName(a, 'en').includes('Fan coil 1'), true)
  const act = plain(S.activity(SNAP, 'FCU-1', 'en'))
  assert.deepEqual(act.open, [{ id: 'WO-1', type: 'cm', state: 'Assigned', raised: '2026-11-05' }])
  assert.deepEqual(act.history, [{ id: 'WO-0', date: '2026-10-02', title: 'Coil cleaned', type: 'pm' }])
  assert.match(T.activityTab({ ...act, phone: false }), /WO-1.*Assigned.*Coil cleaned/s)
  assert.equal(S.activity({ ...SNAP, workOrders: { state: 'pending', orders: [] } }, 'FCU-1').cafmLinked, false)
})

test('actions: card, model, acknowledge and shelve map to the contract; the rest has no contract action yet', () => {
  assert.deepEqual(plain(S.action({ action: 'card.open', assetId: 'FCU-1' })), { type: 'open-equipment', equipmentId: 'FCU-1' })
  assert.deepEqual(plain(S.action({ action: 'model.show', assetId: 'FCU-1' })), { type: 'focus-asset', equipmentId: 'FCU-1' })
  assert.deepEqual(plain(S.action({ action: 'alarm.ack', alarmId: 'a1' })), { type: 'acknowledge-alarm', alarmId: 'a1' })
  assert.deepEqual(plain(S.action({ action: 'alarm.shelve', alarmId: 'a1', until: 5 })), { type: 'shelve-alarm', alarmId: 'a1', until: 5 })
  for (const a of ['wo.raise', 'wo.view', 'doc.open', 'cafm.all', 'markers.toggle', 'ask.open']) assert.equal(S.action({ action: a }), null, a)
})
