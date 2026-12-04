/* EKO Ref 1.0, ticket A07 (WP-CORE-05, MED-12 slots): the Overview right panel, the same pattern on every site.
   - header tools: the eye "Show in model" button (A05's markers switch) and Ask EKO, before A03's Wide and the panel's Collapse;
   - "Not normal now": one row per piece of equipment, worst priority first then the oldest, back to normal never listed, shelved
     rows last and uncoloured ("Shelved until 14:30"); two alarms on one unit show the worse one and the count; a row opens the card;
   - the site section from the site configuration: Medical's "Alarms by system" (HVAC, medical gases, electrical, fire and life
     safety, security, then "All clear: ..." for the systems without alarms).
   Rows press with 'eko-ui' { action: 'card.open', assetId }. Needs js/ui/alarm-ui.js. Loaded as window.EKO_OVUI and by the tests. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_OVUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  var WORDS = {
    en: { nnI: 'Each piece of equipment that is not in its normal state now, worst priority first: its priority icon (filled: not acknowledged in EKO; outline: acknowledged), its name, what is wrong and when it started. Press a row to open its alarm card; the readings are on the card.',
          sysI: 'Active alarm counts by system, with the highest priorities shown first.', about: 'About this figure',
          title: 'Alarms', nn: 'Not normal now', bySys: 'Alarms by system', sysTip: 'Show {sys} assets', nAl: '{n} alarms', nAl1: '1 alarm', more: '{a} and {n} more',
          none: 'No equipment out of its normal state', shelvedU: 'Shelved until {t}', allClear: 'All clear: {list}', ask: 'Ask EKO', tyAny: 'Alarm' },
    ar: { nnI: 'كل معدة ليست في حالتها الطبيعية الآن، الأعلى أولوية أولًا: رمز أولويتها (ممتلئ: دون إقرار في EKO؛ مفرغ: تم الإقرار)، واسمها، وما الخلل، ومتى بدأ. اضغط السطر لفتح بطاقة إنذارها؛ القراءات في البطاقة.',
          sysI: 'أعداد الإنذارات النشطة حسب النظام، مع عرض الأعلى أولوية أولًا.', about: 'عن هذا الرقم',
          title: 'الإنذارات', nn: 'غير طبيعي الآن', bySys: 'الإنذارات حسب النظام', sysTip: 'عرض أصول {sys}', nAl: '{n} إنذارات', nAl1: 'إنذار واحد', more: '{a} و{n} أخرى',
          none: 'لا توجد معدات خارج حالتها الطبيعية', shelvedU: 'مؤجل حتى {t}', allClear: 'لا تنبيهات: {list}', ask: 'اسأل EKO', tyAny: 'إنذار' }
  };
  /* Medical's systems (reference k42b): which alarm families each holds */
  var MEDICAL_SYSTEMS = [
    { id: 'hvac', fams: ['ahu', 'chw', 'heat'], en: 'HVAC', ar: 'التكييف' }, { id: 'medgas', fams: ['medgas'], en: 'Medical gases', ar: 'الغازات الطبية' },
    { id: 'elec', fams: ['elec'], en: 'Electrical', ar: 'الكهرباء' }, { id: 'fire', fams: ['fire'], en: 'Fire and life safety', ar: 'الحريق وسلامة الأرواح' },
    { id: 'sec', fams: ['sec'], en: 'Security', ar: 'الأمن' }];
  var RANK = { critical: 3, high: 2, medium: 1, low: 1 };

  /* the info (i) button beside a heading (the reference's K42b): the explanation behind it, nothing where the popover is not loaded */
  function info(lang, key, ik) {
    return root.EKO_TIP?.info(w(lang, key), ik, w(lang, 'about')) || '';
  }
  function w(lang, key, vars) {
    var s = (WORDS[lang] || WORDS.en)[key];
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? '' : vars[k]; }) : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function hhmm(ms) { var d = new Date(ms); return isNaN(d) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  // today: the time alone; an earlier day: "2 Dec 13:24"
  function when(ms, lang, now) {
    var d = new Date(ms); if (isNaN(d)) return '';
    if (d.toDateString() === new Date(now || Date.now()).toDateString()) return hhmm(ms);
    var day = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' }).format(d);
    return lang === 'ar' ? '\u2067' + day + ' \u2066' + hhmm(ms) + '\u2069\u2069' : day + ' ' + hhmm(ms);
  }
  function ui() { return root.EKO_ALUI; }
  var worse = function (a, b) { return (RANK[b.sev] || 1) - (RANK[a.sev] || 1) || (a.raisedAt || 0) - (b.raisedAt || 0); };

  /* the rows (pure): one per piece of equipment; live rows worst first, then the shelved ones; back to normal never */
  function rows(alarms) {
    var by = Object.create(null);
    (alarms || []).forEach(function (a) { if (a && !a.normal && a.asset) (by[a.asset] = by[a.asset] || []).push(a); });
    var live = [], shelved = [];
    Object.keys(by).forEach(function (id) {
      var all = by[id], act = all.filter(function (a) { return !a.shelved; }).sort(worse);
      if (act.length) live.push({ assetId: id, alarm: act[0], count: act.length, shelved: false });
      else {
        var s = all.slice().sort(function (a, b) { return (a.shelved.until || 0) - (b.shelved.until || 0); })[0];
        shelved.push({ assetId: id, alarm: s, count: all.length, shelved: true });
      }
    });
    live.sort(function (x, y) { return worse(x.alarm, y.alarm); });
    return live.concat(shelved);
  }

  /* o: { alarms, assets (id -> asset), lang } */
  function notNormal(o) {
    var lang = o.lang || 'en', U = ui(), list = rows(o.alarms), assets = o.assets || {};
    var body = list.length ? list.map(function (r) {
      var a = assets[r.assetId] || { id: r.assetId }, al = r.alarm, m = U.marker([al]);
      var what = r.shelved ? w(lang, 'shelvedU', { t: hhmm(al.shelved.until) }) : ((lang === 'ar' ? al.condAr || al.plainAr : null) || al.cond || al.plainEn || w(lang, 'tyAny'));
      var ic = r.shelved ? '<span class="ekPriIc" aria-hidden="true"></span>' : '<span class="ekPriIc" data-sev="' + m.sev + '" data-ack="' + (m.ack ? 1 : 0) + '" aria-hidden="true"></span>';
      return '<button type="button" class="ekNNRow" data-ekov="card.open" data-alarm="' + esc(al.id) + '" data-asset="' + esc(r.assetId) + '"' + (r.shelved ? ' data-shelved="1"' : '') + '>' + ic +
        '<span class="ekNNName">' + U.displayName(a, lang) + '</span><span class="ekNNTime">' + esc(r.shelved ? '' : when(al.raisedAt, lang, o.now)) + '</span>' +
        '<span class="ekNNWhat">' + esc(what) + (r.count > 1 && !r.shelved ? ' · ' + esc(w(lang, 'nAl', { n: r.count })) : '') + '</span></button>';
    }).join('') : '<p class="ekNNNone">' + esc(w(lang, 'none')) + '</p>';
    var live = list.filter(function (r) { return !r.shelved; }).length;
    return '<section class="ekNN"' + (o.widgetAttrs || '') + '><h3 class="ovtitle"><span data-dashboard-kpi-label>' + esc(w(lang, 'nn')) + '</span><b class="ekNNCount">' + live + '</b>' + info(lang, 'nnI', 'k42b-nn') + '</h3>' + body + '</section>';
  }

  /* the site section for Medical: each system's active alarms, worst first; the systems without alarms in one "All clear" line */
  function bySystem(o) {
    var lang = o.lang || 'en', U = ui(), systems = o.systems || MEDICAL_SYSTEMS, assets = o.assets || {};
    var act = (o.alarms || []).filter(function (a) { return a && !a.normal && !a.shelved; });
    var clear = [], tiles = [];
    systems.forEach(function (s) {
      var al = act.filter(function (a) { return s.fams.indexOf(a.fam) >= 0; }).sort(worse);
      var label = lang === 'ar' ? s.ar : s.en;
      if (!al.length) { clear.push(label); return; }
      var units = []; al.forEach(function (a) { if (units.indexOf(a.asset) < 0) units.push(a.asset); });
      var names = units.slice(0, 2).map(function (id) { return (assets[id] && (lang === 'ar' ? assets[id].nameAr || assets[id].nameEn : assets[id].nameEn)) || id; });
      var who = units.length > 2 ? w(lang, 'more', { a: names.join(', '), n: units.length - 2 }) : names.join(', ');
      // the register filters on the asset's own system, which live feeds name differently from the alarm family
      var fam = (assets[units[0]] && assets[units[0]].sys) || al[0].fam;
      tiles.push({ sev: U.marker(al).sev, rank: RANK[al[0].sev] || 1, html: '<button type="button" class="ekSys" data-act="fltSysGo" data-v="' + esc(fam) + '" data-tip="' + esc(w(lang, 'sysTip', { sys: label })) + '" data-sev="' + U.marker(al).sev + '"><span class="ekSysT">' + esc(label) + '</span>' +
        '<span class="ekSysN">' + esc(al.length === 1 ? w(lang, 'nAl1') : w(lang, 'nAl', { n: al.length })) + '</span><span class="ekSysW">' + esc(who) + '</span></button>' });
    });
    tiles.sort(function (x, y) { return y.rank - x.rank; });
    return '<section class="ekBySys"' + (o.widgetAttrs || '') + '><h3 class="ovtitle"><span data-dashboard-kpi-label>' + esc(w(lang, 'bySys')) + '</span>' + info(lang, 'sysI', 'k42b-sys') + '</h3><div class="ekSysGrid">' + tiles.map(function (t) { return t.html; }).join('') + '</div>' +
      (clear.length ? '<p class="ekSysClear">' + esc(w(lang, 'allClear', { list: clear.join(', ') })) + '</p>' : '') + '</section>';
  }

  /* the header's tools before A03's Wide and the panel's Collapse: the eye (one state with the dropdown chip) and Ask EKO */
  function headerTools(lang) {
    return ui().markersButton(lang || 'en') + '<button type="button" class="iconbtn icon26" data-ekov="ask.open" title="' + esc(w(lang || 'en', 'ask')) + '" aria-label="' + esc(w(lang || 'en', 'ask')) + '">' +
      '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M6.5 1.5c.5 2.8 1.6 3.9 4.4 4.4-2.8.5-3.9 1.6-4.4 4.4-.5-2.8-1.6-3.9-4.4-4.4 2.8-.5 3.9-1.6 4.4-4.4zM12.2 9.2c.3 1.6.9 2.2 2.3 2.5-1.4.3-2 .9-2.3 2.5-.3-1.6-.9-2.2-2.3-2.5 1.4-.3 2-.9 2.3-2.5z" fill="currentColor"/></svg></button>';
  }

  if (root && root.document) {
    root.document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ekov]'); if (!b) return;
      if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('eko-ui', { detail: {
        action: b.getAttribute('data-ekov'), assetId: b.getAttribute('data-asset'), alarmId: b.getAttribute('data-alarm')
      } }));
    }, { signal: root.EKO_DASHBOARD_LIFETIME });
  }

  return { rows: rows, when: when, notNormal: notNormal, bySystem: bySystem, headerTools: headerTools, MEDICAL_SYSTEMS: MEDICAL_SYSTEMS, WORDS: WORDS };
});
