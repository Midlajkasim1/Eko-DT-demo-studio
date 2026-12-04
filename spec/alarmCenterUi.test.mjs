import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Core backlog WP-CORE-07A, 07B, 07C: the Alarm Center add-on (js/ui/alarmcenter-ui.js).
const win = {}
const load = file => { const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/' + file, import.meta.url), 'utf8'), { module: mod, window: win }); return mod.exports }
win.EKO_ALUI = load('alarm-ui.js')
const AC = load('alarmcenter-ui.js')

const NOW = new Date(2026, 10, 5, 14, 0).getTime(), MIN = 60000
const assets = { 'AHU-1': { id: 'AHU-1', nameEn: 'Air handler', tag: 'AHU-1' }, 'FCU-2': { id: 'FCU-2', nameEn: 'Fan coil', tag: 'FCU-2' }, 'P-3': { id: 'P-3', tag: 'P-3' } }
const al = (id, asset, sev, ago, extra) => ({ id, asset, sev, raisedAt: NOW - ago * MIN, plainEn: 'Fault ' + id, ...extra })
const base = () => [al('a1', 'AHU-1', 'high', 30), al('a2', 'AHU-1', 'critical', 90, { ack: { at: NOW - 60 * MIN } }), al('a3', 'FCU-2', 'medium', 5), al('a4', 'P-3', 'critical', 10)]
const html = (alarms, extra) => AC.html({ alarms, assets, lang: 'en', now: NOW, ...extra })
const names = h => [...h.matchAll(/class="ekACRow"[^>]*data-alarm="(\w+)"/g)].map(m => m[1])
beforeEach(() => AC.reset())

test('active means not back to normal and not shelved: the one count', () => {
  const all = [...base(), al('n1', 'P-3', 'high', 200, { normal: NOW - 20 * MIN }), al('s1', 'P-3', 'high', 100, { shelved: { until: NOW + 60 * MIN } })]
  assert.equal(AC.count(all), 4)
  assert.deepEqual(JSON.parse(JSON.stringify(AC.counts(all))), { critical: 2, high: 1, medium: 1 })
})

test('Critical first, newest first within a priority; a shelved alarm last', () => {
  const all = [...base(), al('s1', 'P-3', 'critical', 100, { shelved: { until: NOW + 60 * MIN } })]
  assert.deepEqual(names(html(all, {})).length, 5)
  AC.reset(); const flat = (() => { AC.press({ getAttribute: k => ({ 'data-ekac': 'view', 'data-v': 'all' })[k] }); return names(html(all)) })()
  assert.deepEqual(flat, ['a4', 'a2', 'a1', 'a3', 's1'])
})

test('Grouped: a header per unit with its count and the ones not acknowledged in EKO; worst unit first', () => {
  const h = html(base())
  assert.match(h, /AHU-1[\s\S]*?2 alarms on this unit · 1 not acknowledged in EKO/)
  assert.match(h, /1 alarm on this unit · 1 not acknowledged in EKO/)
  assert.ok(h.indexOf('data-alarm="a4"') < h.indexOf('data-alarm="a3"'), 'the unit with the critical one comes before the medium one')
})

test('the priority chips carry their count and hide and return the rows', () => {
  const h = html(base())
  assert.match(h, /data-v="critical" aria-pressed="true"[^>]*>[\s\S]*?Critical<\/span><span class="ekACChipN tMono">2</)
  AC.press({ getAttribute: k => ({ 'data-ekac': 'sev', 'data-v': 'high' })[k] })
  const off = html(base())
  assert.doesNotMatch(off, /data-alarm="a1"/); assert.match(off, /data-v="high" aria-pressed="false"/)
  AC.press({ getAttribute: k => ({ 'data-ekac': 'sev', 'data-v': 'high' })[k] })
  assert.match(html(base()), /data-alarm="a1"/)
})

test('a row opens the card: it carries the asset and the alarm for the shared action', () => {
  assert.match(html(base()), /<button type="button" class="ekACRow" data-ekac="open" data-asset="P-3" data-alarm="a4"/)
})

test('the order holds while it is read: a new alarm goes to the end under New since; Refresh order re-sorts', () => {
  const first = base(); const h0 = html(first)
  assert.match(h0, /The order holds and nothing has cleared/); assert.match(h0, /data-ekac="refresh" disabled/)
  const more = [...first, al('a5', 'FCU-2', 'critical', 1)]
  AC.press({ getAttribute: k => ({ 'data-ekac': 'view', 'data-v': 'all' })[k] })
  const h1 = html(more)
  assert.deepEqual(names(h1), ['a4', 'a2', 'a1', 'a3', 'a5'], 'the new Critical is last, not first')
  assert.match(h1, /New since \u20e6?[^:]*:\s*1|New since .*: 1/); assert.doesNotMatch(h1, /data-ekac="refresh" disabled/)
  AC.press({ getAttribute: k => ({ 'data-ekac': 'refresh' })[k] })
  assert.deepEqual(names(html(more)), ['a5', 'a4', 'a2', 'a1', 'a3'], 'sorted again')
})

test('a cleared alarm leaves the list under Cleared since and is in the 24 h fold', () => {
  html(base())
  const next = base().map(a => a.id === 'a3' ? { ...a, normal: NOW - 2 * MIN, normalAt: NOW - 2 * MIN } : a)
  const h = html(next)
  assert.doesNotMatch(h, /data-alarm="a3"/); assert.match(h, /Cleared since .*: 1/)
  assert.match(h, /Cleared in the last 24 h <span class="tMono">1 cleared<\/span>/); assert.match(h, /Fault a3 · back to normal/)
})

test('nothing cleared in 24 h says so; an old cleared alarm is not listed', () => {
  assert.match(html(base()), /Nothing has cleared in the last 24 hours\./)
  AC.reset()
  assert.doesNotMatch(html([...base(), al('old', 'P-3', 'high', 3000, { normal: NOW - 30 * 3600000, normalAt: NOW - 30 * 3600000 })]), /Fault old/)
})

test('Arabic: words and the left-to-right time kept whole', () => {
  const h = AC.html({ alarms: base(), assets, lang: 'ar', now: NOW })
  assert.match(h, /مركز الإنذارات/); assert.match(h, /الترتيب ثابت/); assert.match(h, /class="ekACTime tMono">\u2066\d\d:\d\d\u2069</)
})

test('no active alarms: a plain line, and the chips still show 0', () => {
  const h = html([])
  assert.match(h, /No active alarms/); assert.match(h, /ekACChipN tMono">0</)
})
