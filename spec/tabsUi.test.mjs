import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Ticket A08 (Ref 1.0 WP-CORE-06C, CORE-06D): the card's Alarm, Activity and Documents tabs, checked against the work package checks.
const win = {}
const load = file => { const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/' + file, import.meta.url), 'utf8'), { module: mod, window: win }); return mod.exports }
win.EKO_ALUI = load('alarm-ui.js')
const T = load('tabs-ui.js')
const NOW = new Date(2026, 10, 5, 10, 0).getTime(), H = 3600000
const titles = h => [...h.matchAll(/class="apsec">([^<]+)/g)].map(m => m[1].trim())

test('Alarm tab: one box per alarm; numbered steps with no tickboxes; the guidance source marked', () => {
  const two = [{ id: '1', sev: 'high', plainEn: 'Cooling is not reaching the set point', raisedAt: NOW - 2 * H, wo: { id: 'WO-5127' } }, { id: '2', sev: 'medium', plainEn: 'Filter loading', raisedAt: NOW - H }]
  const h = T.alarmTab({ alarms: two, now: NOW, guide: { source: 'template', steps: ['Verify the valve', 'Inspect the coil'] } })
  assert.equal((h.match(/class="ekAlBox"/g) || []).length, 2)
  assert.match(h, /<span class="ekPriTx" data-sev="high">P2 · High<\/span>.*Active 2 h · not acknowledged in EKO · WO-5127/)
  assert.match(h, /<ol class="ekSteps"><li>Verify the valve<\/li><li>Inspect the coil<\/li><\/ol>/)
  assert.doesNotMatch(h, /checkbox/)
  assert.match(h, /to be approved by the site FM lead/)
  assert.match(T.alarmTab({ alarms: two, guide: { source: 'generic', steps: ['Check the unit'] } }), /Generic guidance/)
  assert.deepEqual(titles(h), ['What to do'])
})

test('Alarm tab, life safety: no written steps, two rows "To be provided by the site"', () => {
  const h = T.alarmTab({ alarms: [{ id: 'o2', sev: 'critical', noShelve: true, plainEn: 'Pressure low' }], guide: { steps: ['must not show'], causes: [{ text: 'x' }] } })
  assert.doesNotMatch(h, /must not show|ekSteps|Possible causes/)
  assert.deepEqual([...h.matchAll(/<span class="ekRowL">([^<]+)<\/span><span class="ekRowV"><span class="ekPri">([^<]+)</g)].map(m => m.slice(1)),
    [['Site procedure', 'To be provided by the site'], ['Escalation contact', 'To be provided by the site']])
})

test('Alarm tab: causes folded with a count, ruled out greyed with its value; readings in the number font; technical detail', () => {
  const h = T.alarmTab({ alarms: [{ id: '1', sev: 'high' }], guide: { steps: ['a'], causes: [{ text: 'Valve stuck', verdict: 'possible' }, { text: 'Chilled water warm', verdict: 'ruledOut', value: '6.8 °C' }] },
    readings: [{ label: 'Room temperature', value: 25.2, unit: '°C' }, { label: 'Supply air', value: null }], tech: { code: 'FCU-3768537', points: ['L2_FCU01_RAT'] } })
  assert.match(h, /<details class="ekFold ekSec[^"]*"[^>]*><summary class="apsec">Possible causes and checks <span class="ekCount">2<\/span>/)
  assert.match(h, /<li class="ekCause" data-verdict="ruledOut"><span>Chilled water warm<\/span><span class="ekPri">Ruled out<\/span><span class="ekCauseValue">6.8 °C<\/span>/)
  assert.match(h, /Room temperature<\/span><span class="ekRowV"><bdi class="tMono" dir="ltr">25.2 °C/)
  assert.match(h, /Supply air<\/span><span class="ekRowV"><span class="ekMiss">Not recorded/, 'a missing reading is not invented')
  assert.match(h, /Show technical detail<\/span><span class="ekTechHide">Hide technical detail<\/span><\/summary><div class="tMono">FCU-3768537<br>L2_FCU01_RAT/)
})

const ACT = { open: [{ id: 'WO-5127', type: 'cm', state: 'Assigned', raised: '2026-11-05' }], nextPm: { task: 'Filter change', due: '2026-11-20', src: 'interval' },
  history: [1, 2, 3, 4, 5, 6].map(i => ({ date: '2026-10-0' + i, id: 'WO-50' + i, title: i === 1 ? 'Corrective: valve replaced' : 'Coil cleaned', type: 'cm' })),
  spares: [{ part: 'Valve actuator', qty: 2 }], events: [{ at: '08:00', alarm: { sev: 'critical' } }, { at: '08:05', text: 'Acknowledged in EKO' }, { at: '08:10', text: 'Work order raised', woId: 'WO-5127' }] }

test('Activity tab: five sections in order; history last 5 on two lines; All in CAFM disabled when not linked; no CMMS', () => {
  const h = T.activityTab({ ...ACT, phone: false })
  assert.deepEqual(titles(h), ['Open work orders', 'Next PM', 'Service history', 'Spares on site', 'Event log'])
  assert.match(h, /<span class="tMono">WO-5127<\/span> · Corrective<\/span><span class="ekRowV">Assigned<\/span><span class="ekRowS">Raised 5 Nov 2026/)
  assert.match(h, /Due 20 Nov 2026 · Estimated from the maintenance interval/)
  assert.equal((h.match(/WO-50\d/g) || []).length, 5, 'last 5 closed')
  assert.match(h, /Corrective: valve replaced<\/span>/, 'the type is not repeated when the title says it')
  assert.match(h, /Coil cleaned · Corrective/)
  assert.match(h, /<button type="button" class="btnG ekAll" disabled title="CAFM is not linked on this site">All in CAFM/)
  assert.match(T.activityTab({ ...ACT, cafmLinked: true, phone: false }), /data-ektab="cafm.all">All in CAFM/)
  assert.doesNotMatch(h, /CMMS/)
})

test('Event log: "This alarm" with P1 · Critical; a work order listed above is not repeated; the phone folds sections 4 and 5', () => {
  const h = T.activityTab({ ...ACT, phone: false })
  const ev = h.slice(h.indexOf('Event log'))
  assert.match(ev, /This alarm · P1 · Critical/)
  assert.doesNotMatch(ev, /Work order raised/)
  assert.match(ev, /Acknowledged in EKO/)
  const ph = T.activityTab({ ...ACT, phone: true })
  assert.equal((ph.match(/<details class="ekFold ekSec"><summary class="apsec">(Spares on site|Event log)/g) || []).length, 2)
  assert.match(T.activityTab({ phone: false }), /No open work orders.*No PM scheduled in CAFM.*No closed work orders.*No spares linked/s)
})

test('Documents tab: Asset details first; Serves one room per line, "(assumed)" once; placeholders and missing rows; never "Provider" alone', () => {
  const h = T.docsTab({ phone: false, asset: { tag: 'FCU L2-01', make: 'Daikin', serves: ['Patient room 2.11', 'Patient room 2.12'], servesAssumed: true, svc: 'Coolserv' },
    docs: { om: { name: 'FCU O&M', date: '2024-02-01', url: '/om.pdf' }, data: { name: 'Datasheet', demo: true } }, warranty: { provider: 'Daikin', end: '2026-12-31' } })
  assert.deepEqual(titles(h), ['Asset details', 'Manuals and diagrams', 'Drawings and certificates', 'Warranty'])
  assert.match(h, /Serves<\/span><span class="ekRowV">Patient room 2.11<br>Patient room 2.12 \(assumed\)</)
  assert.equal((h.match(/\(assumed\)/g) || []).length, 1)
  assert.match(h, /Model<\/span><span class="ekRowV"><span class="ekMiss">Not recorded/)
  assert.match(h, /data-demo="1" disabled title="Demo placeholder, no file attached">Open/)
  assert.match(h, /FCU O&amp;M · 1 Feb 2024<\/span><button type="button" class="btnG ekOpen" data-ektab="doc.open" data-v="\/om.pdf">Open/)
  assert.match(h, /data-missing="1"><span class="ekRowL">Wiring or control diagram<\/span><span class="ekRowV ekMiss">Not in the asset record/)
  assert.match(h, /No warranty claims/)
  assert.doesNotMatch(h.replace(/Warranty provider/g, ''), /Provider/)
  const ph = T.docsTab({ phone: true, asset: { tag: 'X' } })
  assert.match(ph, /Show missing \(3\)<\/summary>/)
})

test('an alarm that carries no advice shows the generic guidance, marked as such; a life-safety alarm keeps its two rows', () => {
  const none = T.alarmTab({ alarms: [{ id: '1', sev: 'high', plainEn: 'Zone temperature sensor fault' }], guide: null })
  assert.match(none, /What to do <span class="ekCount">4<\/span>/); assert.match(none, /Zone temperature sensor fault/)
  assert.match(none, /<li>Check the reading shown for this alarm\.<\/li><li>Look at the equipment in the model\.<\/li><li>Acknowledge the alarm in EKO\.<\/li><li>Raise a work order if it persists\.<\/li>/)
  assert.match(none, /<p class="ekNote">Generic guidance<\/p>/)
  assert.match(T.alarmTab({ alarms: [{ id: '1', sev: 'high' }], guide: { steps: ['Replace the filter'] } }), /<li>Replace the filter<\/li>/, 'real advice is not replaced')
  assert.doesNotMatch(T.alarmTab({ alarms: [{ id: '1', sev: 'high' }], guide: { steps: ['Replace the filter'] } }), /Generic guidance/)
  assert.match(T.alarmTab({ alarms: [{ id: '1', sev: 'high' }], lang: 'ar' }), /تحقق من القراءة/)
  assert.match(T.alarmTab({ alarms: [{ id: '2', sev: 'critical', noShelve: true }] }), /What to do/)
})
