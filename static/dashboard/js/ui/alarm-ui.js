/* EKO Ref 1.0, ticket A05 (WP-CORE-01A, CORE-01B, CORE-03): the alarm helpers every alarm surface uses, so one alarm reads the same
   on the card, the popup, the markers, the Brief, the top bar and any Alarm Center.
   - the priority chip "P2 · High" (neutral, icon by shape, outline once acknowledged) and the one marker per piece of equipment;
   - the display name (plain name, then the tag), the source word and the one state line;
   - the "Show in model" markers switch: one shared state for the dropdown chip and the panel eye button.
   Shapes: docs/ui-v2-data-contracts.md. Styles: css/base.css (behind data-ui="v2"). Words: the reference's K42 and string files.
   Pure functions plus the switch's small state. Loaded in the browser as window.EKO_ALUI (Developer B adds the script tag and
   wires the surfaces), and by the unit tests as a module. */
(function (root, factory) {
  if (root && root.EKO_ALUI && root.EKO_ALUI.dispose) root.EKO_ALUI.dispose();
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_ALUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  var WORDS = {
    en: { critical: 'Critical', high: 'High', medium: 'Medium', active: 'Active {t}', unack: 'not acknowledged in EKO', unackAlone: 'Not acknowledged in EKO',
          ack: 'Acknowledged in EKO {t} by {who}', shelved: 'shelved until {t}', normal: 'Back to normal {t}',
          fire: 'Fire panel', access: 'Access control', ptSensor: 'Sensor point, shown at its room', ptDemo: 'Demo value, shown at its room',
          show: 'Show in model', hidden: 'Markers hidden on the model', min: '{n} min', h: '{n} h', d: '{n} d' },
    ar: { critical: 'حرج', high: 'مرتفع', medium: 'متوسط', active: 'نشط {t}', unack: 'دون إقرار في EKO', unackAlone: 'دون إقرار في EKO',
          ack: 'تم الإقرار في EKO {t} بواسطة {who}', shelved: 'مؤجل حتى {t}', normal: 'عاد إلى الطبيعي {t}',
          fire: 'لوحة الحريق', access: 'التحكم في الدخول', ptSensor: 'نقطة استشعار، تظهر عند غرفتها', ptDemo: 'قيمة تجريبية، تظهر عند غرفتها',
          show: 'إظهار في النموذج', hidden: 'العلامات مخفية على النموذج', min: '{n} د', h: '{n} س', d: '{n} يوم' }
  };
  var RANK = { critical: 3, high: 2, medium: 1, low: 1 };
  var PN = { critical: 1, high: 2, medium: 3, low: 3 };

  function w(lang, key, vars) {
    var s = (WORDS[lang] || WORDS.en)[key];
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? '' : vars[k]; }) : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function sevOf(sev) { return sev === 'critical' || sev === 'high' ? sev : 'medium'; }   // low and P4 read Medium
  function hhmm(at) {
    if (typeof at === 'string') return at;   // today's acknowledgement keeps "09:09"
    if (typeof at !== 'number') return '';   // a time the source did not send is left out, never shown as 1970
    var d = new Date(at); if (isNaN(d)) return '';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function age(ms, lang) {
    var m = Math.max(0, Math.floor(ms / 60000));
    if (m < 60) return w(lang, 'min', { n: m });
    var h = Math.floor(m / 60);
    return h < 48 ? w(lang, 'h', { n: h }) : w(lang, 'd', { n: Math.floor(h / 24) });
  }

  /* ---- CORE-01A: the priority ---- */
  function priority(sev, lang) { var s = sevOf(sev); return { sev: s, n: PN[s], label: 'P' + PN[s] + ' · ' + w(lang || 'en', s) }; }
  /* the outline state: acknowledged in EKO, or shelved (a shelved alarm keeps its marker, in outline) */
  function outline(alarm) { return !!(alarm && (alarm.ack || alarm.shelved)); }
  function chip(alarm, lang) {
    var p = priority(alarm.sev, lang);
    return '<span class="ekPri" data-sev="' + p.sev + '" data-ack="' + (outline(alarm) ? 1 : 0) + '">' + esc(p.label) + '</span>';
  }
  /* one marker per piece of equipment: its highest active priority; outline only when every alarm at that priority is acknowledged
     or shelved. Back to normal alarms do not count. Null when nothing is active. */
  function marker(alarms) {
    var live = (alarms || []).filter(function (a) { return a && !a.normal; });
    if (!live.length) return null;
    var top = live.reduce(function (r, a) { return Math.max(r, RANK[a.sev] || 1); }, 0);
    var atTop = live.filter(function (a) { return (RANK[a.sev] || 1) === top; });
    return { sev: sevOf(atTop[0].sev), ack: atTop.every(outline) };
  }
  function markerHtml(assetId, alarms, opts) {
    var m = marker(alarms); if (!m) return '';
    return '<button type="button" class="ekMarker" data-asset="' + esc(assetId) + '" data-sev="' + m.sev + '" data-ack="' + (m.ack ? 1 : 0) + '"' +
      (opts && opts.selected ? ' data-sel="1"' : '') + ' aria-label="' + esc(priority(m.sev, opts && opts.lang).label + ' · ' + assetId) + '"></button>';
  }

  /* ---- CORE-01B: one name, one source word, one state line ---- */
  /* the plain name the site data has, then the tag in the code font; with no plain name the tag is the name, in the app font.
     Never a model code and never an invented name. */
  function displayName(asset, lang) {
    if (!asset) return '';
    var name = (lang === 'ar' ? asset.nameAr || asset.nameEn : asset.nameEn) || '', tag = asset.tag || asset.id || '';
    if (!name) return esc(tag);
    if (!tag || name.indexOf(tag) >= 0) return esc(name);   // "Medication fridge FR-03" already carries its tag
    return esc(name) + ' <span class="ekTag">' + esc(tag) + '</span>';
  }
  function sourceWord(alarm, site, lang) {
    if (alarm.source) return alarm.source;
    if (alarm.fam === 'fire') return w(lang, 'fire');
    if (alarm.fam === 'sec') return w(lang, 'access');
    if (site && site.sourceWord) return site.sourceWord;
    return alarm.sys || 'BMS';
  }
  /* "Active 2 h · not acknowledged in EKO · WO-5127 Assigned" or "Acknowledged in EKO 09:09 by the shift engineer", then
     "· shelved until 14:30" when shelved. opts: { now (ms), lang, person(who) for the role words } */
  function stateLine(alarm, opts) {
    var o = opts || {}, lang = o.lang || 'en', now = o.now == null ? Date.now() : o.now, parts = [];
    if (alarm.ack) {
      var who = alarm.ack.by || alarm.ack.who || '';
      var ackT = w(lang, 'ack', { t: hhmm(alarm.ack.at != null ? alarm.ack.at : alarm.ack.time), who: who && o.person ? o.person(who) : who });
      parts.push(ackT.replace(/\s+(by|بواسطة)\s*$/, '').replace(/\s{2,}/g, ' ').trim());   // no person or time sent: drop the empty parts
    } else {
      if (alarm.normal) parts.push(w(lang, 'normal', { t: hhmm(alarm.normal) }).trim());
      else if (!o.statusOnly) {
        var at = typeof alarm.raisedAt === 'string' ? (alarm.raisedAtMs != null ? alarm.raisedAtMs : Date.parse(alarm.raisedAt)) : alarm.raisedAt;   // a date text is a time too
        parts.push(w(lang, 'active', { t: age(now - (at || now), lang) }));
      }
      parts.push(w(lang, parts.length ? 'unack' : 'unackAlone'));
    }
    if (alarm.shelved && alarm.shelved.until != null) parts.push(w(lang, 'shelved', { t: hhmm(alarm.shelved.until) }));
    if (alarm.wo && alarm.wo.id) parts.push(alarm.wo.status ? alarm.wo.id + ' ' + alarm.wo.status : alarm.wo.id);
    return parts.join(' · ');
  }
  /* Read the fault rule's Possible Fault and Recommendation sections from the original alarm text. */
  function finAdvice(detail, message, recommendation) {
    var list = function (s) {
      return s.split(/\s*[,;،\n]+\s*/).map(function (x) { x = x.trim().replace(/[.\s]+$/, ''); return x && x.charAt(0).toUpperCase() + x.slice(1); }).filter(Boolean);
    };
    var causes = [], steps = [];
    [detail, message].forEach(function (text) {
      var raw = String(text || '');
      var rec = /\bRecommendations?\s*:\s*([\s\S]*)$/i.exec(raw);
      var faults = /\bPossible\s+Faults?\s*:\s*([\s\S]*)$/i.exec(rec ? raw.slice(0, rec.index) : raw);
      if (!causes.length && faults) causes = list(faults[1]);
      if (!steps.length && rec) steps = list(rec[1]);
    });
    var supplied = String(recommendation || '').trim();
    if (!steps.length && supplied) steps = [supplied];
    var title = String(message || '').replace(/\s*[-–—.,;]*\s*\b(?:Possible\s+Faults?|Recommendations?)\s*:[\s\S]*$/i, '').trim();
    return { title: title, causes: causes, steps: steps };
  }
  /* a point with no shape in the model is drawn at its room: say so in plain words */
  function pointNote(asset, opts) {
    if (!asset || asset.modelEl !== false) return '';
    return w((opts && opts.lang) || 'en', opts && opts.demo ? 'ptDemo' : 'ptSensor');
  }

  /* ---- CORE-03: the "Show in model" markers switch, one state for two controls ---- */
  var KEY = 'eko-markers', listeners = [];
  function markersOn() {
    if (root.EKO && root.EKO.coreUi) return root.EKO.state.markersOn;
    try { return root.localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; }
  }
  function setMarkers(on) {
    on = !!on;
    if (!(root.EKO && root.EKO.coreUi)) {
      try { root.localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* the state still applies to this page */ }
    }
    var host = root.DASHBOARD_ROOT || (root.document && root.document.documentElement);
    if (host) host.setAttribute('data-markers', on ? 'on' : 'off');
    // the one action for Developer B's shared state (the viewer markers, any other surface)
    if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('eko-ui', { detail: { action: 'markers.toggle', on: on } }));
    listeners.forEach(function (fn) { fn(on); });
    if (root.document) root.document.querySelectorAll('[data-ekmk]').forEach(function (b) { paint(b, on); });
  }
  function onMarkers(fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }
  var EYE = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="2.2" fill="currentColor"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M1 8s2.6-5 7-5 7 5 7 5-2.6 5-7 5-7-5-7-5z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 2l12 12" stroke="currentColor" stroke-width="1.4"/></svg>';
  function langOf(b) { var h = b.closest && b.closest('[lang]'); return h && h.getAttribute('lang') === 'ar' ? 'ar' : 'en'; }
  function paint(b, on) {
    var lang = langOf(b), tip = w(lang, on ? 'show' : 'hidden');
    b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('title', tip);
    if (b.getAttribute('data-ekmk') === 'btn') b.setAttribute('aria-label', tip);
    var ic = b.querySelector('.ekMkIc'); if (ic) ic.innerHTML = on ? EYE : EYE_OFF;
  }
  /* the dropdown chip ("Show in model" with the eye) and the panel header's eye button: same state, either one switches both */
  function markersChip(lang) {
    var on = markersOn(), tip = w(lang, on ? 'show' : 'hidden');
    return '<button type="button" class="ekMkChip" data-ekmk="chip" aria-pressed="' + on + '" title="' + esc(tip) + '"><span class="ekMkIc">' + (on ? EYE : EYE_OFF) + '</span><span>' + esc(w(lang, 'show')) + '</span></button>';
  }
  function markersButton(lang) {
    var on = markersOn(), tip = w(lang, on ? 'show' : 'hidden');
    return '<button type="button" class="ekMkBtn" data-ekmk="btn" aria-pressed="' + on + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"><span class="ekMkIc">' + (on ? EYE : EYE_OFF) + '</span></button>';
  }
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-ekmk]');
    if (b) { e.preventDefault(); setMarkers(b.getAttribute('aria-pressed') !== 'true'); }
  }
  function dispose() { if (root.document) root.document.removeEventListener('click', onClick); }
  if (root && root.document) root.document.addEventListener('click', onClick, { signal: root.EKO_DASHBOARD_LIFETIME });

  return { priority: priority, chip: chip, marker: marker, markerHtml: markerHtml, displayName: displayName, sourceWord: sourceWord,
    stateLine: stateLine, pointNote: pointNote, markersOn: markersOn, setMarkers: setMarkers, onMarkers: onMarkers,
    markersChip: markersChip, markersButton: markersButton, finAdvice: finAdvice, dispose: dispose, WORDS: WORDS };
});
