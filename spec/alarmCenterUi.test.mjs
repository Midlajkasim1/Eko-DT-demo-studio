import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Core WP-CORE-07A, 07B, 07C: the Alarm Center add-on (js/ui/alarmcenter-ui.js), laid out as the reference (js/k42c.js, js/dcx/k25.js).
const win = {}
const load = file => { const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/' + file, import.meta.url), 'utf8'), { module: mod, window: win }); return mod.exports }
win.EKO_ALUI = load('alarm-ui.js')
const AC = load('alarmcenter-ui.js')

const NOW = new Date(2026, 10, 5, 14, 0).getTime(), MIN = 60000
const assets = {
  'AHU-1': { id: 'AHU-1', nameEn: 'Air handler', tag: 'AHU-1', level: 'Level 1' },
  'FCU-2': { id: 'FCU-2', nameEn: 'Fan coil', tag: 'FCU-2', level: 'Level 2' },
  'P-3': { id: 'P-3', tag: 'P-3', level: 'Level 2' },
}
const al = (id, asset, sev, ago, extra) => ({ id, asset, sev, raisedAt: NOW - ago * MIN, plainEn: 'Fault ' + id, ...extra })
const base = () => [al('a1', 'AHU-1', 'high', 30), al('a2', 'AHU-1', 'critical', 90, { ack: { at: NOW - 60 * MIN } }), al('a3', 'FCU-2', 'medium', 5), al('a4', 'P-3', 'critical', 10)]
const html = (alarms, extra) => AC.html({ alarms, assets, lang: 'en', now: NOW, ...extra })
const summary = (alarms, extra) => AC.summary({ alarms, assets, lang: 'en', now: NOW, ...extra })
const names = h => [...h.matchAll(/class="ekACRow[^"]*"[^>]*data-alarm="(\w+)"/g)].map(m => m[1])
const press = (act, v, k) => AC.press({ getAttribute: key => ({ 'data-ekac': act, 'data-v': v, 'data-k': k, 'data-alarm': v })[key] })
beforeEach(() => AC.reset())

test('active means not back to normal and not shelved: the one count', () => {
  const all = [...base(), al('n1', 'P-3', 'high', 200, { normal: NOW - 20 * MIN }), al('s1', 'P-3', 'high', 100, { shelved: { until: NOW + 60 * MIN } })]
  assert.equal(AC.count(all), 4)
  assert.deepEqual(JSON.parse(JSON.stringify(AC.counts(all))), { critical: 2, high: 1, medium: 1 })
})

test('the right panel: the held line first, then "n active", "u not acknowledged in EKO", and a count per priority that is never hidden', () => {
  const h = html(base())
  assert.ok(h.indexOf('ekACHold') < h.indexOf('ekACSum'))
  assert.match(h, /<b class="tMono">4<\/b> active/); assert.match(h, /<b class="tMono">3<\/b> not acknowledged in EKO/)
  assert.match(h, /<b class="tMono">2<\/b> critical/); assert.match(h, /<b class="tMono">1<\/b> high/); assert.match(h, /<b class="tMono">1<\/b> medium/)
  assert.match(html([]), /<b class="tMono">0<\/b> critical/, 'a priority with none still shows')
})

test('the left summary: Priority (All, Critical, High, Medium with icon and count), Floor, Acknowledged in EKO, and the four health facts', () => {
  const h = summary(base())
  assert.match(h, /Priority[\s\S]*?>All<\/button>/)
  assert.match(h, /data-k="sev" data-v="critical"[^>]*>[\s\S]*?ekPriIc[\s\S]*?Critical <span class="tMono">2<\/span>/)
  assert.match(h, /Floor[\s\S]*?Level 1[\s\S]*?Level 2/)
  assert.match(h, /Acknowledged in EKO[\s\S]*?Not acknowledged in EKO[\s\S]*?Acknowledged in EKO<\/button>/)
  assert.match(h, /<dt>Last 10 min<\/dt><dd>2 alarms, flood line 10<\/dd>/); assert.match(h, /<dt>Flood<\/dt><dd>No<\/dd>/)
  assert.match(h, /<dt>Standing<\/dt><dd>none<\/dd>/); assert.match(h, /<dt>Shelved<\/dt><dd>none<\/dd>/)
})

test('Floor is not offered when the alarms are on one floor', () => {
  assert.doesNotMatch(summary([al('a4', 'P-3', 'critical', 10)]), /Floor/)
})

test('health: a flood is 10 alarms in 10 minutes; standing is active over 24 h; shelved lists name and time', () => {
  const burst = Array.from({ length: 10 }, (_, i) => al('f' + i, 'P-3', 'medium', i))
  const h = summary([...burst, al('old', 'AHU-1', 'high', 25 * 60), al('sh', 'FCU-2', 'high', 40, { shelved: { until: NOW + 30 * MIN } })])
  assert.match(h, /<dt>Flood<\/dt><dd>[^<]*10 alarms in 10 minutes<\/dd>/)
  assert.match(h, /<dt>Standing<\/dt><dd>Air handler, 25 h<\/dd>/)
  assert.match(h, /<dt>Shelved<\/dt><dd>Fan coil until [^<]*\d\d:\d\d[^<]*<\/dd>/)
})

test('each filter narrows the list: priority, floor, acknowledged in EKO', () => {
  press('view', 'all')
  assert.deepEqual(names(html(base())), ['a4', 'a2', 'a1', 'a3'])
  press('flt', 'critical', 'sev'); assert.deepEqual(names(html(base())), ['a4', 'a2']); press('flt', '', 'sev')
  press('flt', 'Level 2', 'floor'); assert.deepEqual(names(html(base())), ['a4', 'a3']); press('flt', '', 'floor')
  press('flt', 'un', 'ack'); assert.deepEqual(names(html(base())), ['a4', 'a1', 'a3']); press('flt', 'ack', 'ack'); assert.deepEqual(names(html(base())), ['a2'])
  press('flt', 'critical', 'sev'); press('flt', 'un', 'ack'); assert.deepEqual(names(html(base())), ['a4'])
  press('flt', 'medium', 'sev'); press('flt', 'ack', 'ack'); assert.match(html(base()), /No alarm matches these filters/)
})

test('rows: Critical first then newest; a shelved alarm is not in the list; the right panel counts do not move with a filter', () => {
  press('view', 'all')
  const all = [...base(), al('s1', 'P-3', 'critical', 100, { shelved: { until: NOW + 60 * MIN } })]
  assert.deepEqual(names(html(all)), ['a4', 'a2', 'a1', 'a3'])
  press('flt', 'high', 'sev'); assert.match(html(all), /<b class="tMono">2<\/b> critical/, 'counts are the whole list')
})

test('a row: icon, time, name and tag, "P1 · Critical", the source chip, the description, the state words, the work order chip and the row menu', () => {
  press('view', 'all')
  const h = html([al('a1', 'AHU-1', 'critical', 23, { plainEn: 'Supply fan stopped', techEn: 'Fan commanded on, no run status · x', source: 'BMS', wo: { id: 'WO-6126', status: 'pend' } })])
  assert.match(h, /<span class="ekPriIc" data-sev="critical" data-ack="0" role="img"/)
  assert.match(h, /<span class="ekACT tMono">\u2066\d\d:\d\d\u2069<\/span>/)
  assert.match(h, /<span class="ekACName">Air handler <span class="ekTag">AHU-1<\/span><\/span><span class="ekACPr">P1 · Critical<\/span><span class="ekACSrc">BMS<\/span>/)
  assert.match(h, /<span class="ekACTi">Supply fan stopped<\/span><span class="ekACDe"> · Fan commanded on, no run status<\/span>/)
  assert.match(h, /<span class="ekACVs">Active 23 min · not acknowledged in EKO<\/span>/)
  assert.match(h, /data-ekac="wo"[^>]*><span class="tMono">WO-6126<\/span><span> · Pending<\/span>/)
  assert.match(h, /data-ekac="menu" data-alarm="a1" aria-haspopup="menu" aria-expanded="false"/)
  assert.match(h, /<div class="ekACRow" role="listitem" tabindex="0" data-p="critical" data-ekac="open" data-asset="AHU-1" data-alarm="a1">/, 'a press opens the card')
})

test('the row menu lists Show in model, Details, Acknowledge in EKO (only while not acknowledged) and Open WO', () => {
  press('view', 'all')
  const one = [al('a1', 'AHU-1', 'high', 30, { wo: { id: 'WO-1', status: 'asgn' } })]
  press('menu', 'a1'); const open = html(one)
  assert.match(open, /aria-expanded="true"/); assert.match(open, /data-ekac="model"[^>]*>Show in model<\/button>/); assert.match(open, /data-ekac="open"[^>]*>Details<\/button>/)
  assert.match(open, /data-ekac="ack"[^>]*>Acknowledge in EKO<\/button>/); assert.match(open, /data-ekac="wo"[^>]*>Open WO-1<\/button>/)
  assert.doesNotMatch(html([{ ...one[0], ack: { at: NOW } }]), /Acknowledge in EKO<\/button>/, 'acknowledged: no Acknowledge item')
  press('menu', 'a1'); assert.doesNotMatch(html(one), /role="menu"/, 'pressed again it closes')
})

test('Grouped: one group per unit with more than one alarm, its worst first, the others as child rows; a single alarm stands alone', () => {
  const h = html(base())
  assert.match(h, /<div class="ekACGs">2 alarms on this unit · 1 not acknowledged in EKO<\/div>/)
  assert.match(h, /data-kid="last"/); assert.equal((h.match(/ekACGw/g) || []).length, 1, 'only AHU-1 has two alarms')
  assert.ok(h.indexOf('data-alarm="a4"') < h.indexOf('data-alarm="a3"'))
  press('view', 'all'); assert.doesNotMatch(html(base()), /ekACGw/); assert.equal(names(html(base())).length, 4)
})

test('the held order: new alarms go to the end under "New since", the line says so, Refresh order sorts again', () => {
  press('view', 'all')
  const h0 = html(base())
  assert.match(h0, /The order holds while this page is open\. Nothing has cleared since [^.]*\d\d:\d\d[^.]*\./); assert.match(h0, /data-ekac="refresh"[^>]*disabled/)
  const more = [...base(), al('a5', 'FCU-2', 'critical', 1)]
  const h1 = html(more)
  assert.deepEqual(names(h1), ['a4', 'a2', 'a1', 'a3', 'a5'], 'the new Critical is last')
  assert.match(h1, /New since [^:]*\d\d:\d\d[^,]*, at the end: Fan coil\./); assert.doesNotMatch(h1, /data-ekac="refresh"[^>]*disabled/)
  press('refresh'); assert.deepEqual(names(html(more)), ['a5', 'a4', 'a2', 'a1', 'a3'])
})

test('a cleared alarm leaves its row and the line names it; it is in the 24 h fold with its raised and cleared times', () => {
  html(base())
  const next = base().map(a => a.id === 'a3' ? { ...a, normal: NOW - 2 * MIN, normalAt: NOW - 2 * MIN } : a)
  const h = html(next)
  assert.doesNotMatch(h, /data-alarm="a3"/); assert.match(h, /Since [^:]*\d\d:\d\d[^:]*: Fan coil cleared\./)
  assert.match(h, /Cleared in the last 24 h <b class="tMono">1<\/b>/); assert.match(h, /Raised [^,]*\d\d:\d\d[^,]*, cleared [^<]*\d\d:\d\d/); assert.match(h, /<span class="ekACVs">Cleared<\/span>/)
})

test('nothing cleared in 24 h says so; an older cleared alarm is not listed', () => {
  assert.match(html(base()), /No alarm cleared in the last 24 h\./)
  AC.reset()
  assert.doesNotMatch(html([...base(), al('old', 'P-3', 'high', 3000, { normal: NOW - 30 * 3600000, normalAt: NOW - 30 * 3600000 })]), /Fault old/)
})

test('Arabic: the words, the left-to-right time kept whole, the Arabic comma', () => {
  const h = AC.html({ alarms: base(), assets, lang: 'ar', now: NOW })
  assert.match(h, /الإنذارات النشطة/); assert.match(h, /الترتيب ثابت ما دامت هذه الصفحة مفتوحة/); assert.match(h, /class="ekACT tMono">\u2066\d\d:\d\d\u2069</)
  assert.match(AC.summary({ alarms: base(), assets, lang: 'ar', now: NOW }), /الأولوية/)
})

test('no active alarms: a plain line, and the counts still show 0', () => {
  const h = html([])
  assert.match(h, /No active alarms/); assert.match(h, /<b class="tMono">0<\/b> active/)
})
