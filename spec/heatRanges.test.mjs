import { test } from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'

// Ticket A13 (client request on WP-MED-11): the live Medical heat map and Energy history ranges, Last 6 hours and a Custom range
// added to Live, Today, Weekly and Monthly. static/js/data-map.js (EKO_HEAT) on a fixed site clock and hourly energy of 10 kWh.
function heat(utcNow) {
  const RealDate = Date
  class FixedDate extends RealDate { constructor(...a) { super(...(a.length ? a : [utcNow])) } static now() { return utcNow } }
  const hours = []
  for (let d = 0; d < 35; d++) for (let h = 0; h < 24; h++) { const t = new RealDate(utcNow - (d * 24 + h) * 3600000 + 4 * 3600000); hours.push({ day: t.toISOString().slice(0, 10), hour: t.getUTCHours(), kwh: 10 }) }
  const win = { DASHBOARD_OVERLAY: true, EKO: { medicalLiveUi: true }, EKO_DATA: { marsa: { medicalEnergyHours: hours } },
    INJECTED_PROJECT_CONFIG: { site: { name: 'H', timezone: 'Asia/Dubai' }, dashboard: { mode: 'live', template: 'medical' } },
    addEventListener() {}, setInterval() {}, setTimeout() {}, document: { addEventListener() {}, querySelector() { return null } } }
  win.window = win; win.Date = FixedDate
  vm.runInNewContext(fs.readFileSync(new URL('../static/js/data-map.js', import.meta.url), 'utf8'), win)
  return win.EKO_HEAT
}
const plain = x => JSON.parse(JSON.stringify(x))
const AT_0830 = Date.UTC(2026, 11, 2, 4, 30), AT_0230 = Date.UTC(2026, 11, 1, 22, 30)   // Dubai is UTC+4

test('Last 6 hours: six hourly steps ending with the running hour, its energy and coverage', () => {
  const H = heat(AT_0830); H.apply('h6')
  assert.equal(H.count(), 6)
  assert.deepEqual(plain(H.energy()), { kwh: 60, hours: 6, expected: 6 })
  assert.equal(H.step(0), '03:00'); assert.equal(H.step(5), '08:00')
  assert.deepEqual(plain(H.energy()), { kwh: 10, hours: 1, expected: 1 }, 'one step is one hour')
})

test('Last 6 hours just after midnight reaches back into yesterday', () => {
  const H = heat(AT_0230); H.apply('h6')
  assert.equal(H.step(0), '21:00'); assert.equal(H.step(5), '02:00'); H.step(null)
  assert.deepEqual(plain(H.energy()), { kwh: 60, hours: 6, expected: 6 })
})

test('Custom range: one step per day, ends at now when it runs into the future, a reversed range is ignored', () => {
  const H = heat(AT_0830)
  H.apply('custom', { from: '2026-11-20', to: '2026-11-22' })
  assert.equal(H.count(), 3); assert.deepEqual(plain(H.energy()), { kwh: 720, hours: 72, expected: 72 })
  H.apply('custom', { from: '2026-11-30', to: '2026-12-05' })
  assert.deepEqual(plain(H.energy()), { kwh: 570, hours: 57, expected: 57 }, '30 Nov, 1 Dec and today to 08:00')
  H.apply('custom', { from: '2026-11-25', to: '2026-11-20' }); H.apply('custom')
  assert.equal(H.count(), 3, 'still the last good range')
  assert.equal(H.today(), '2026-12-02'); assert.equal(H.earliest(), '2026-11-02', 'the date fields stay inside the 31 days of history')
})

test('the ranges that were there are unchanged: Live, Today, Weekly, Monthly', () => {
  const H = heat(AT_0830)
  const got = Object.fromEntries(['live', 'today', 'week', 'month'].map(r => { H.apply(r); return [r, [H.count(), plain(H.energy()).hours]] }))
  assert.deepEqual(got, { live: [0, 1], today: [8, 9], week: [7, 153], month: [30, 705] })
})
