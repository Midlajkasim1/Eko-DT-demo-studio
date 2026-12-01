import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Ticket A06 (Ref 1.0 WP-CORE-06A, CORE-06B): the equipment card frame. Sample data in the shapes of docs/ui-v2-data-contracts.md.
const load = file => { const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/' + file, import.meta.url), 'utf8'), { module: mod, window: win }); return mod.exports }
const win = {}
win.EKO_ALUI = load('alarm-ui.js')
const CARD = load('card-ui.js')

const NOW = new Date(2026, 10, 5, 10, 0).getTime()
const FCU = { id: 'FCU L2-01', tag: 'FCU L2-01', level: 'Level 2 · ELEC 13.01.05', typeEn: 'Fan coil unit', wtyEnd: '2026-12-31', cafm: null }
const fcuAlarm = { id: 'fin-1', asset: 'FCU L2-01', sev: 'high', ack: null, raisedAt: NOW - 7200000 }
const card = (o = {}) => CARD.frame({ asset: FCU, alarms: [fcuAlarm], now: NOW, site: { sourceWord: 'FIN' }, ...o })
const acts = html => [...html.matchAll(/data-(?:ekact|act)="([^"]+)"/g)].map(m => m[1])
const tabs = html => [...html.matchAll(/role="tab"[^>]*data-v="(\w+)">([^<]+)</g)].map(m => m[2])

test('tabs: Alarm, Analytics, Activity, Documents; Control only where control is on', () => {
  assert.deepEqual(tabs(card()), ['Alarm', 'Analytics', 'Activity', 'Documents'])
  assert.deepEqual(tabs(card({ can: { control: true } })), ['Alarm', 'Analytics', 'Activity', 'Documents', 'Control'])
  assert.match(card({ tab: 'activity' }), /data-on="true" aria-selected="true" data-ekact="card.tab" data-v="activity"/)
  assert.deepEqual(tabs(card({ lang: 'ar', can: { control: true } })), ['التنبيه', 'التحليلات', 'النشاط', 'المستندات', 'التحكم'])
})

test('header: Show in model, Open in CAFM, Ask EKO, then Close; CAFM disabled with its reason when there is no record', () => {
  const h = card()
  const head = h.slice(0, h.indexOf('ekCardSub'))
  assert.deepEqual(acts(head), ['model.show', 'cafm.open', 'ask.open', 'closeAsset'])
  assert.match(h, /title="Open in CAFM · Not linked to a CAFM record"[^>]* disabled/)
  assert.doesNotMatch(card({ asset: { ...FCU, cafm: 'MC-1' } }), /data-ekact="cafm.open"[^>]* disabled/)
  assert.match(h, /<h2 class="ekCardName">FCU L2-01<\/h2>/)
  assert.match(h, /<span class="ekPri ekSrc">FIN<\/span> Level 2 · ELEC 13.01.05 · Fan coil unit/)
})

test('sector actions only in More, never on line 1', () => {
  const h = card({ sector: [{ id: 'schem', label: 'Open in schematic' }, { id: 'rack', label: 'Open rack' }] })
  assert.match(h, /data-ekact="card.more"/)
  assert.match(h, /role="menu" hidden><button type="button" role="menuitem" data-ekact="card.action" data-v="schem">Open in schematic/)
  assert.doesNotMatch(card(), /card.more/, 'no More without hidden actions')
})

test('warranty line: in warranty, ended, not recorded; it opens Documents', () => {
  assert.equal(CARD.warranty(FCU, 'en', NOW), 'In warranty to 31 Dec 2026')
  assert.equal(CARD.warranty({ wtyEnd: '2025-03-01' }, 'en', NOW), 'Warranty ended 1 Mar 2025')
  assert.equal(CARD.warranty({}, 'en', NOW), 'Warranty not recorded')
  assert.match(CARD.warranty(FCU, 'ar', NOW), /^ضمن الضمان حتى /)
  assert.match(card(), /data-ekact="card.tab" data-v="docs">In warranty to 31 Dec 2026 · <span class="ekTag">FCU L2-01<\/span>/)
})

test('footer: Acknowledge in EKO with its EKO-only line, then Raise work order, then View work order; closed has no button', () => {
  assert.match(card(), /data-ekact="alarm.ack"[^>]*>Acknowledge in EKO</)
  assert.match(card(), /Acknowledging is recorded in EKO only/)
  assert.doesNotMatch(card({ tab: 'control', can: { control: true } }), /recorded in EKO only/, 'never on the Control tab')
  const acked = { ...fcuAlarm, ack: { at: NOW, by: 'x' } }
  assert.match(card({ alarms: [acked] }), /data-ekact="wo.raise"[^>]*>Raise work order</)
  assert.doesNotMatch(card({ alarms: [acked] }), /recorded in EKO only/)
  assert.match(card({ alarms: [{ ...acked, wo: { id: 'WO-5127', status: 'Assigned' } }] }), />View work order WO-5127</)
  assert.equal(CARD.mainAction({ ...acked, normal: NOW, wo: { id: 'WO-1', status: 'Done' } }), null, 'closed is computed, never a button')
  assert.equal(CARD.footer(null, { lang: 'en' }), '', 'no alarm, no footer')
})

test('Shelve: only for allowed roles; 1, 4 or 8 h; disabled with the reason on life safety; End shelving once shelved', () => {
  assert.doesNotMatch(card(), /Shelve/, 'not offered to a role without shelving')
  const h = card({ can: { shelve: true } })
  assert.deepEqual([...h.matchAll(/data-ekact="alarm.shelve"[^>]*data-v="(\d)">([^<]+)</g)].map(m => m[2]), ['1 h', '4 h', '8 h'])
  assert.match(card({ alarms: [{ ...fcuAlarm, noShelve: true }], can: { shelve: true } }),
    /<button type="button" class="btnG" disabled title="Life safety alarms \(medical gas, fire, smoke\) are never shelved">Shelve</)
  assert.match(card({ alarms: [{ ...fcuAlarm, shelved: { until: NOW + 3600000 } }], can: { shelve: true } }), /data-ekact="alarm.unshelve"[^>]*>End shelving</)
  assert.match(card({ lang: 'ar', can: { shelve: true } }), />تأجيل</)
})
