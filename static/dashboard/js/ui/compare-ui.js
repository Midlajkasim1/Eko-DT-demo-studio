/* EKO Ref 1.0, ticket A17 (reference K37e, the card's Analytics chart in js/k37e.js): one unit's reading against its set point.
   - the reading a solid line, the set point dashed, both on the same time steps; a missing reading (null) breaks the line and is
     never drawn as 0, while 0 is a reading; the high and low of the scale, three times under it, and a legend in words;
   - where the alarm was raised, a mark and "alarm 14:05" when that time is inside the chart;
   - for a screen reader, one sentence: "Room temperature over the last 6 hours, now 24.1 °C · set point 22 °C".
   Input: Developer B's EquipmentComparison (src/lib/dashboard/contracts.ts):
     { label: { en, ar }, unit, samples: [{ at (ISO), actual: number | null, setpoint: number | null }] }
   plus { lang, alarm: { sev, raisedAt (ms) } }. Not here (B's side has no action yet): the reference's 6 h / 24 h range and
   Full charts. Loaded as window.EKO_CMPUI and by the unit tests. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_CMPUI = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  /* words: the reference's k37e.ana.* strings; "none" is new (no reference string), its Arabic to be reviewed */
  var WORDS = {
    en: { sp: 'set point {v}', tSp: '{p} against its set point', t: '{p}', alarm: 'alarm {t}', aria: '{p} over the last {h} hours, now {v}', sep: ' · ',
          none: 'Not enough readings to draw a chart' },
    ar: { sp: 'نقطة الضبط {v}', tSp: '{p} مقابل نقطة ضبطها', t: '{p}', alarm: 'الإنذار {t}', aria: '{p} خلال آخر {h} ساعات، الآن {v}', sep: ' · ',
          none: 'لا توجد قراءات كافية لرسم المخطط' }
  };
  var SEV = { critical: 'var(--sevCrit)', high: 'var(--sevHigh)', medium: 'var(--sevMed)' };

  function w(lang, k, vars) {
    var s = (WORDS[lang] || WORDS.en)[k];
    return vars ? s.replace(/\{(\w+)\}/g, function (m, x) { return vars[x] == null ? '' : vars[x]; }) : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  var num = function (v) { return typeof v === 'number' && isFinite(v); };
  var shown = function (v) { return String(+v.toFixed(2)); };   // a float from the feed (24.0999999) shown as 24.1
  var ltr = function (s) { return '⁦' + s + '⁩'; };   // "22 °C" stays in that order inside Arabic text

  /* the samples as [ms, actual, setpoint] in time order; a sample with no readable time is dropped */
  function points(samples) {
    return (samples || []).map(function (s) { return [Date.parse(s && s.at), s && num(s.actual) ? s.actual : null, s && num(s.setpoint) ? s.setpoint : null]; })
      .filter(function (p) { return !isNaN(p[0]); }).sort(function (a, b) { return a[0] - b[0]; });
  }
  /* an SVG path through the values of column i; a null starts a new piece, so a gap stays a gap */
  function path(pts, i, X, Y) {
    var d = '', pen = false;
    pts.forEach(function (p) {
      if (p[i] == null) { pen = false; return; }
      d += (pen ? ' L' : (d ? ' M' : 'M')) + X(p[0]).toFixed(2) + ' ' + Y(p[i]).toFixed(2); pen = true;
    });
    return d;
  }

  function html(o) {
    var lang = o.lang || 'en', c = o.comparison || {}, unit = c.unit ? ' ' + c.unit : '';
    var clock = new Intl.DateTimeFormat('en-GB', { timeZone: o.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    var hhmm = function (ms) { return clock.format(ms); };
    var name = (c.label && (lang === 'ar' ? c.label.ar || c.label.en : c.label.en)) || '';
    var pts = points(c.samples), act = pts.filter(function (p) { return p[1] != null; }), sps = pts.filter(function (p) { return p[2] != null; });
    var title = '<h3 class="apsec ekCmpT">' + esc(w(lang, sps.length ? 'tSp' : 't', { p: name })) + '</h3>';
    if (act.length < 2) return '<section class="ekCmp">' + title + '<p class="ekCmpNone">' + esc(w(lang, 'none')) + '</p></section>';

    var vals = act.map(function (p) { return p[1]; }).concat(sps.map(function (p) { return p[2]; }));
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.14 || 1; lo -= pad; hi += pad;
    var dp = hi - lo < 10 ? 1 : 0, f = function (v) { return v.toFixed(dp); };
    var t0 = pts[0][0], t1 = pts[pts.length - 1][0], span = t1 - t0 || 1;
    var X = function (ms) { return (ms - t0) / span * 100; }, Y = function (v) { return (hi - v) / (hi - lo) * 100; };
    var lastSp = sps.length ? sps[sps.length - 1][2] : null, now = act[act.length - 1][1];
    var spTx = lastSp != null ? w(lang, 'sp', { v: ltr(shown(lastSp) + unit) }) : '';
    var al = o.alarm, raised = al && num(al.raisedAt) ? al.raisedAt : NaN, inWin = raised >= t0 && raised <= t1, ax = inWin ? X(raised) : 0;
    var aria = w(lang, 'aria', { p: name, h: Math.max(1, Math.round(span / 3600000)), v: ltr(shown(now) + unit) }) + (spTx ? w(lang, 'sep') + spTx : '');

    var svg = '<svg class="ekCmpSvg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
      '<line x1="0" y1="0" x2="100" y2="0" class="ekCmpGrid"/><line x1="0" y1="100" x2="100" y2="100" class="ekCmpGrid"/>' +
      (sps.length ? '<path d="' + path(pts, 2, X, Y) + '" class="ekCmpSp"/>' : '') +
      (inWin ? '<line x1="' + ax.toFixed(2) + '" y1="0" x2="' + ax.toFixed(2) + '" y2="100" class="ekCmpAl" style="stroke:' + (SEV[al.sev] || 'var(--t2)') + '"/>' : '') +
      '<path d="' + path(pts, 1, X, Y) + '" class="ekCmpLine"/></svg>';
    var alLbl = inWin ? '<span class="ekCmpAlL" style="' + (ax > 55 ? 'right:' + (100 - ax + 1).toFixed(1) : 'left:' + (ax + 1).toFixed(1)) + '%">' + esc(w(lang, 'alarm', { t: hhmm(raised) })) + '</span>' : '';
    return '<section class="ekCmp">' + title +
      '<div class="ekCmpPlot" dir="ltr" role="img" aria-label="' + esc(aria) + '"><div class="ekCmpAnn">' + alLbl + '</div><div class="ekCmpIn">' + svg + '</div>' +
        '<span class="ekCmpY tMono" style="top:16px">' + esc(f(hi)) + '</span><span class="ekCmpY tMono" style="bottom:0">' + esc(f(lo)) + '</span></div>' +
      '<div class="ekCmpX tMono" dir="ltr" aria-hidden="true"><span>' + hhmm(t0) + '</span><span>' + hhmm(t0 + span / 2) + '</span><span>' + hhmm(t1) + '</span></div>' +
      '<div class="ekCmpLeg"><span><i class="ekCmpLgL"></i>' + esc(name) + ' <span class="tMono">' + esc(ltr(shown(now) + unit)) + '</span></span>' +
        (spTx ? '<span><i class="ekCmpLgS"></i>' + esc(spTx) + '</span>' : '') + '</div></section>';
  }

  return { html: html, points: points, path: path, WORDS: WORDS };
});
