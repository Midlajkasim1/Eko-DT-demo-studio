/* ============================================================================
   THE ANOMALIES PAGE of the widget canvas (pageId anom). Same engine and same
   Customise, Role default, add, swap, drag and resize as Energy consumption
   (js/canvas/power-widgets.js); the cards are the page's own, drawn by
   EKO_A.anomParts (js/components/analytics.js). Nothing here invents a figure.
   ============================================================================ */
(function(){
  'use strict';
  const K = window.EKO_CANVAS, I = window.EKO_I18N; if(!K || !I || !I.en || !I.ar) return;
  const esc = s => window.EKO_C.esc(s);
  const en = { 'cv.anom.title': 'Anomalies', 'cv.anom.sub': 'Meter readings, the evidence behind each anomaly and the time of day it happens.',
    'cv.anom.hint': 'Drag Meter Measurements or a chart by its bar to the edge of another chart or table. Drag a corner to resize. Press Done to save.',
    'cv.anom.projectHint': 'Drag a table or chart by its bar to the edge of another widget to place them side by side. Drag a corner to resize.',
    'cv.src.anom': 'Electricity meters and the anomaly model',
    'cv.w.at.t': 'Meter {n} energy', 'cv.w.at.d': 'The energy, voltage and power factor of one meter.',
    'cv.w.aev.t': 'Anomaly evidence', 'cv.w.aev.d': 'The energy over the chosen range, by meter and day.',
    'cv.w.atod.t': 'Time-of-day deviation', 'cv.w.atod.d': 'Each hour of the day against what is expected.',
    'cv.w.arail.t': 'Meter measurements', 'cv.w.arail.d': 'Current, voltage, frequency, power and energy of the listed meters.' };
  const ar = { 'cv.anom.title': 'الشذوذ', 'cv.anom.sub': 'قراءات العدادات والأدلة على كل شذوذ ووقت حدوثه من اليوم.',
    'cv.anom.hint': 'اسحب جدول قياسات العدادات أو مخططًا من شريطه إلى الحافة الجانبية لمخطط أو جدول آخر. اسحب الزاوية لتغيير الحجم. اضغط «تم» للحفظ.',
    'cv.anom.projectHint': 'اسحب جدولاً أو مخططاً من شريطه إلى حافة عنصر آخر لوضعهما جنباً إلى جنب. اسحب الزاوية لتغيير الحجم.',
    'cv.src.anom': 'عدادات الكهرباء ونموذج الشذوذ',
    'cv.w.at.t': 'طاقة العداد {n}', 'cv.w.at.d': 'الطاقة والجهد وعامل القدرة لعداد واحد.',
    'cv.w.aev.t': 'أدلة الشذوذ', 'cv.w.aev.d': 'الطاقة خلال المدى المختار، حسب العداد واليوم.',
    'cv.w.atod.t': 'انحراف وقت اليوم', 'cv.w.atod.d': 'كل ساعة من اليوم مقابل المتوقع.',
    'cv.w.arail.t': 'قياسات العدادات', 'cv.w.arail.d': 'التيار والجهد والتردد والقدرة والطاقة للعدادات المعروضة.' };
  /* a tile's title carries its number, so each of the six has its own name in the library */
  for(let n = 1; n <= 6; n++){ en['cv.w.at' + n + '.t'] = en['cv.w.at.t'].replace('{n}', n); ar['cv.w.at' + n + '.t'] = ar['cv.w.at.t'].replace('{n}', n); en['cv.w.at' + n + '.d'] = en['cv.w.at.d']; ar['cv.w.at' + n + '.d'] = ar['cv.w.at.d']; }
  Object.assign(I.en, en); Object.assign(I.ar, ar);
  let memo = null;
  const parts = E => { if(!memo){ memo = window.EKO_A.anomParts(E); Promise.resolve().then(() => { memo = null; }); } return memo; };
  const T = { w: 2, h: 4 }, TMAX = { w: 12, h: 6 }, CMIN = { w: 4, h: 5 }, CMAX = { w: 12, h: 14 };
  const src = 'cv.src.anom';
  const widgets = [1, 2, 3, 4, 5, 6].map(n => ({ id: 'at' + n, setupId: 'anom.meterEnergy', setupInstance: n, kind: 'tile', cat: 'kpi', title: 'cv.w.at' + n + '.t', desc: 'cv.w.at' + n + '.d', source: src,
    size: { w: 2, h: 4 }, min: T, max: TMAX, variants: { s: 2, l: 4 }, when: E => !!parts(E).tiles[n - 1], render: E => parts(E).tiles[n - 1] || '' }));
  widgets.push(
    { id: 'aev', setupId: 'widget.anomEvidence', setupGroup: 'charts', kind: 'card', cat: 'chart', title: 'cv.w.aev.t', desc: 'cv.w.aev.d', source: src, size: { w: 8, h: 8 }, min: { w: 5, h: 6 }, max: CMAX, fillWidth: false, variants: { s: 4, l: 9 }, render: E => parts(E).evidence },
    { id: 'atod', setupId: 'widget.anomTod', setupGroup: 'charts', kind: 'card', cat: 'chart', title: 'cv.w.atod.t', desc: 'cv.w.atod.d', source: src, size: { w: 8, h: 7 }, min: { w: 5, h: 5 }, max: CMAX, fillWidth: false, variants: { s: 4, l: 9 }, render: E => parts(E).tod },
    { id: 'arail', setupId: 'widget.anomPmuT', kind: 'card', cat: 'list', title: 'cv.w.arail.t', desc: 'cv.w.arail.d', source: src, size: { w: 12, h: 6 }, min: CMIN, max: { w: 12, h: 20 }, fillWidth: false, variants: { s: 4, l: 9 }, render: E => parts(E).rail });
  const L = rows => rows.map(r => ({ id: r[0], x: r[1], y: r[2], w: r[3], h: r[4] }));
  K.register({
    pageId: 'anom', version: 1, cats: ['kpi', 'chart', 'list'], widgets, hint: 'cv.anom.hint', projectHint: 'cv.anom.projectHint',
    availabilityKey: E => Math.min(6, window.EKO_A.anomMeters(E).length),
    /* A full-width table follows the meter tiles. Without tiles it settles into the first row. */
    defaults: { '*': L([['at1', 0, 0, 2, 4], ['at2', 2, 0, 2, 4], ['at3', 4, 0, 2, 4], ['at4', 6, 0, 2, 4], ['at5', 8, 0, 2, 4], ['at6', 10, 0, 2, 4],
      ['arail', 0, 4, 12, 6], ['aev', 0, 10, 12, 8], ['atod', 0, 18, 12, 7]]) },
    head: E => `<span class="alcardt pgtitle">${esc(E.t('cv.anom.title'))}</span><span class="alcardm"> ${esc(E.t('cv.anom.sub'))}</span>`
  });
})();
