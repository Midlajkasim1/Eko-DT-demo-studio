/* EKO Ref 1.0, Core WP-CORE-07A, 07B, 07C: the Alarm Center, a standalone add-on page, laid out as the reference (js/k42c.js, js/dcx/k25.js):
   - the left summary: the filters Priority (All, Critical, High, Medium, each with its icon and count), Floor, Acknowledged in EKO, then the
     alarm health: Last 10 min (against the flood line of 10), Flood, Standing (active over 24 h), Shelved. Each filter narrows the list;
   - the right panel "Active alarms": the held-order line with Refresh order, the count chips (active, not acknowledged in EKO, then a count
     per priority that is never hidden), Grouped | All alarms, then the rows;
   - a row (pattern 2): priority icon, time, display name and tag, "P1 · Critical", the source chip, the row menu; the description, wrapping,
     never cut; the state words and the work order chip. Sorted Critical first, newest first. Grouped: one group per unit with more than one
     alarm, "{n} alarms on this unit · {u} not acknowledged in EKO", its worst alarm first, the others as child rows;
   - the held order: the list keeps its order while the page is open; a new alarm goes to the end, a cleared one leaves, the line says which,
     and Refresh order sorts again (greyed while nothing changed);
   - "Cleared in the last 24 h": a fold under the list.
   A row press opens the equipment card ('card.open', as the Overview rows do); filters, view and scroll are state of this module, so closing
   the card leaves them as they were. Active means not back to normal and not shelved: the one count rule (same as the top bar and the menu).
   Needs js/ui/alarm-ui.js. Loaded as window.EKO_ACUI and by the unit tests. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_ACUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  var WORDS = {
    en: { title: 'Alarm Center', panel: 'Active alarms', fSev: 'Priority', fFloor: 'Floor', fAck: 'Acknowledged in EKO', all: 'All', unack: 'Not acknowledged in EKO', acked: 'Acknowledged in EKO',
          crit: 'Critical', high: 'High', medium: 'Medium', critL: 'critical', highL: 'high', mediumL: 'medium',
          h10: 'Last 10 min', h10v: '{n} alarms, flood line {f}', hFl: 'Flood', hFlNo: 'No', hFlYes: '{t}: {n} alarms in 10 minutes', hSt: 'Standing', hSh: 'Shelved', none: 'none',
          active: 'active', notAck: 'not acknowledged in EKO', grouped: 'Grouped', allAlarms: 'All alarms', view: 'List view',
          grp: '{n} alarms on this unit', grp1: 'One alarm on its unit', grpUn: '{u} not acknowledged in EKO', grpAll: 'all acknowledged in EKO',
          holds: 'The order holds while this page is open.', noChange: 'Nothing has cleared since {t}.', since: 'Since {t}: {list} cleared.', sinceNew: 'New since {t}, at the end: {list}.',
          refresh: 'Refresh order', refreshTip: 'Sort the list again: by priority, newest first',
          cleared: 'Cleared in the last 24 h', clearedNone: 'No alarm cleared in the last 24 h.', clrRow: 'Raised {r}, cleared {c}', clrState: 'Cleared',
          noAlarms: 'No active alarms', noMatch: 'No alarm matches these filters', menu: 'Actions for {a}', mShow: 'Show in model', mDetails: 'Details', mAck: 'Acknowledge in EKO', mWo: 'Open {w}',
          info: 'Every active alarm on the site, by priority. Grouped puts the alarms of one unit together; All alarms lists them newest first. A row opens the equipment card.', infoL: 'About this list',
          woTip: 'Work order {w} for {a}', stand: '{a}, {d}', shelvedUntil: '{a} until {t}', dayU: 'd', hourU: 'h' },
    ar: { title: 'مركز الإنذارات', panel: 'الإنذارات النشطة', fSev: 'الأولوية', fFloor: 'الطابق', fAck: 'الإقرار في EKO', all: 'الكل', unack: 'لم يُقرّ بها في EKO', acked: 'مُقرّ بها في EKO',
          crit: 'حرج', high: 'مرتفع', medium: 'متوسط', critL: 'حرج', highL: 'مرتفع', mediumL: 'متوسط',
          h10: 'آخر 10 دقائق', h10v: '{n} إنذارات، حد الفيضان {f}', hFl: 'الفيضان', hFlNo: 'لا', hFlYes: '{t}: {n} إنذارات خلال 10 دقائق', hSt: 'مستمرة', hSh: 'مؤجلة', none: 'لا شيء',
          active: 'نشط', notAck: 'لم يُقرّ بها في EKO', grouped: 'مجمّعة', allAlarms: 'كل الإنذارات', view: 'طريقة العرض',
          grp: '{n} إنذارات على هذه الوحدة', grp1: 'إنذار واحد على وحدته', grpUn: '{u} لم يُقرّ بها في EKO', grpAll: 'كلها مُقرّ بها في EKO',
          holds: 'الترتيب ثابت ما دامت هذه الصفحة مفتوحة.', noChange: 'لم يُغلق أي إنذار منذ {t}.', since: 'منذ {t}: أُغلق {list}.', sinceNew: 'جديد منذ {t}، في النهاية: {list}.',
          refresh: 'تحديث الترتيب', refreshTip: 'رتّب القائمة من جديد: حسب الأولوية، الأحدث أولًا',
          cleared: 'أُغلقت خلال آخر 24 ساعة', clearedNone: 'لم يُغلق أي إنذار خلال آخر 24 ساعة.', clrRow: 'أُطلق {r}، أُغلق {c}', clrState: 'أُغلق',
          noAlarms: 'لا توجد إنذارات نشطة', noMatch: 'لا يوجد إنذار يطابق هذه التصفية', menu: 'إجراءات {a}', mShow: 'إظهار في النموذج', mDetails: 'التفاصيل', mAck: 'إقرار في EKO', mWo: 'فتح {w}',
          info: 'كل إنذار نشط في الموقع حسب الأولوية. "مجمّعة" تجمع إنذارات الوحدة الواحدة، و"كل الإنذارات" تعرضها الأحدث أولًا. الضغط على صف يفتح بطاقة المعدة.', infoL: 'عن هذه القائمة',
          woTip: 'أمر العمل {w} لـ {a}', stand: '{a}، {d}', shelvedUntil: '{a} حتى {t}', dayU: 'ي', hourU: 'س' }
  };
  var WOST = { en: { pend: 'Pending', asgn: 'Assigned', prog: 'In progress', req: 'Requested', acc: 'Accepted', open: 'Open', hold: 'On hold' },
               ar: { pend: 'معلّق', asgn: 'مُسند', prog: 'قيد التنفيذ', req: 'مطلوب', acc: 'مقبول', open: 'مفتوح', hold: 'معلّق مؤقتًا' } };
  var RANK = { critical: 3, high: 2, medium: 1, low: 1 };
  var SEVS = ['critical', 'high', 'medium'];
  var KEY = { critical: 'crit', high: 'high', medium: 'medium' };
  var FLOOD = 10, STANDING_H = 24, TEN = 600000, DAY = 864e5;

  function w(lang, key, vars) {
    var s = (WORDS[lang] || WORDS.en)[key]; if (s == null) s = WORDS.en[key] || key;
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? '' : vars[k]; }) : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function ui() { return root.EKO_ALUI; }
  function hhmm(ms) { var d = new Date(ms); return isNaN(d) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function sevOf(sev) { return sev === 'critical' || sev === 'high' ? sev : 'medium'; }
  var ltr = function (s) { return '⁦' + s + '⁩'; };
  var sep = function (lang) { return lang === 'ar' ? '، ' : ', '; };

  /* the one count rule: active is not back to normal and not shelved */
  function isActive(a) { return !!a && !a.normal && !a.shelved; }
  function count(alarms) { return (alarms || []).filter(isActive).length; }
  function counts(alarms) {
    var n = { critical: 0, high: 0, medium: 0 };
    (alarms || []).forEach(function (a) { if (isActive(a)) n[sevOf(a.sev)]++; });
    return n;
  }
  /* Critical first, newest first within a priority */
  function order(a, b) { return (RANK[b.sev] || 1) - (RANK[a.sev] || 1) || (b.raisedAt || 0) - (a.raisedAt || 0); }
  function sorted(alarms) { return (alarms || []).filter(isActive).slice().sort(order); }
  function floorOf(asset) { var f = asset && (asset.floor || asset.level); return f ? String(f).split(' · ')[0].trim() : ''; }
  function nameOf(asset, lang) { return !asset ? '' : ((lang === 'ar' ? asset.nameAr || asset.nameEn : asset.nameEn) || asset.tag || asset.id || ''); }

  /* the state of this module that the card must not reset: filters, view, the held order, the fold, the open row menu */
  var S;
  function reset() { S = { sev: '', floor: '', ack: '', view: 'grouped', held: null, names: {}, open: false, menu: null }; }
  reset();
  function state() { return S; }

  function passes(a, assets) {
    if (S.sev && sevOf(a.sev) !== S.sev) return false;
    if (S.floor && floorOf(assets[a.asset]) !== S.floor) return false;
    if (S.ack === 'un' && a.ack) return false;
    if (S.ack === 'ack' && !a.ack) return false;
    return true;
  }

  /* the alarm health, the same rule on every site: new alarms in the last 10 min against the flood line, the busiest 10 minutes, standing */
  function health(all, now) {
    var act = (all || []).filter(isActive), times = act.map(function (a) { return a.raisedAt || now; }).sort(function (p, q) { return p - q; });
    var per10 = times.filter(function (t) { return now - t <= TEN && t <= now; }).length, peak = null;
    times.forEach(function (t, i) { var j = i; while (j + 1 < times.length && times[j + 1] - t <= TEN) j++; var n = j - i + 1; if (!peak || n > peak.n) peak = { n: n, t: times[j] }; });
    return { per10: per10, flood: !!(peak && peak.n >= FLOOD), peak: peak,
      standing: act.filter(function (a) { return now - (a.raisedAt || now) >= STANDING_H * 36e5; }),
      shelved: (all || []).filter(function (a) { return a && a.shelved && !a.normal; }) };
  }

  /* the held order: the order the page opened with; new alarms go to the end; a cleared one leaves. Names are kept for the line. */
  function held(list, assets, lang, now) {
    var ids = list.map(function (a) { return a.id; }), byId = {};
    list.forEach(function (a) { byId[a.id] = a; S.names[a.id] = nameOf(assets[a.asset], lang) || a.asset; });
    if (!S.held) S.held = { ids: ids.slice(), at: now };
    var kept = S.held.ids.filter(function (id) { return byId[id]; });
    var fresh = ids.filter(function (id) { return S.held.ids.indexOf(id) < 0; });
    var gone = S.held.ids.filter(function (id) { return !byId[id]; });
    return { rows: kept.concat(fresh).map(function (id) { return byId[id]; }), fresh: fresh, gone: gone, at: S.held.at };
  }

  /* ---- the left summary ---- */
  function chip(k, v, label, on, extra) {
    return '<button type="button" class="seg ekACF" data-ekac="flt" data-k="' + k + '" data-v="' + esc(v) + '" aria-pressed="' + on + '" data-on="' + on + '">' + (extra || '') + esc(label) + '</button>';
  }
  function group(label, chips) { return '<div class="ekACFg"><span class="ekACFl">' + esc(label) + '</span><div class="ekACFc">' + chips + '</div></div>'; }
  /* o: { alarms (every alarm of the project), assets (id -> asset), lang, now } */
  function summary(o) {
    var lang = o.lang || 'en', now = o.now == null ? Date.now() : o.now, assets = o.assets || {}, all = o.alarms || [], n = counts(all), H = health(all, now);
    var icon = function (s) { return '<span class="ekPriIc" data-sev="' + s + '" data-ack="0" aria-hidden="true"></span>'; };
    var floors = []; all.filter(isActive).forEach(function (a) { var f = floorOf(assets[a.asset]); if (f && floors.indexOf(f) < 0) floors.push(f); });
    floors.sort(function (p, q) { return String(p).localeCompare(String(q), 'en', { numeric: true }); });
    var fSev = group(w(lang, 'fSev'), chip('sev', '', w(lang, 'all'), !S.sev) + SEVS.map(function (s) {
      return chip('sev', s, w(lang, KEY[s]), S.sev === s, icon(s)).replace('</button>', ' <span class="tMono">' + n[s] + '</span></button>'); }).join(''));
    var fFloor = floors.length > 1 ? group(w(lang, 'fFloor'), chip('floor', '', w(lang, 'all'), !S.floor) + floors.map(function (f) { return chip('floor', f, f, S.floor === f); }).join('')) : '';
    var fAck = group(w(lang, 'fAck'), chip('ack', '', w(lang, 'all'), !S.ack) + chip('ack', 'un', w(lang, 'unack'), S.ack === 'un') + chip('ack', 'ack', w(lang, 'acked'), S.ack === 'ack'));
    var age = function (a) { var h = Math.max(0, (now - (a.raisedAt || now)) / 36e5); return h >= 48 ? Math.floor(h / 24) + ' ' + w(lang, 'dayU') : Math.floor(h) + ' ' + w(lang, 'hourU'); };
    var facts = [[w(lang, 'h10'), w(lang, 'h10v', { n: H.per10, f: FLOOD })],
      [w(lang, 'hFl'), H.flood ? w(lang, 'hFlYes', { t: ltr(hhmm(H.peak.t)), n: H.peak.n }) : w(lang, 'hFlNo')],
      [w(lang, 'hSt'), H.standing.length ? H.standing.map(function (a) { return w(lang, 'stand', { a: nameOf(assets[a.asset], lang) || a.asset, d: age(a) }); }).join(sep(lang)) : w(lang, 'none')],
      [w(lang, 'hSh'), H.shelved.length ? H.shelved.map(function (a) { return w(lang, 'shelvedUntil', { a: nameOf(assets[a.asset], lang) || a.asset, t: a.shelved && a.shelved.until != null ? ltr(hhmm(a.shelved.until)) : '' }); }).join(sep(lang)) : w(lang, 'none')]];
    return '<div class="ekACLeft"><div class="ekACFlt" role="group" aria-label="' + esc(w(lang, 'fSev')) + '">' + fSev + fFloor + fAck + '</div>' +
      '<dl class="ekACHs">' + facts.map(function (f) { return '<div><dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd></div>'; }).join('') + '</dl></div>';
  }

  /* ---- the right panel ---- */
  function woChip(a, lang) {
    if (!a.wo || !a.wo.id) return '';
    var st = a.wo.status ? (WOST[lang] || WOST.en)[a.wo.status] || a.wo.status : '';
    return '<button type="button" class="ekACWo" data-ekac="wo" data-asset="' + esc(a.asset) + '" data-wo="' + esc(a.wo.id) + '" title="' + esc(w(lang, 'woTip', { w: a.wo.id, a: a.asset })) + '"><span class="tMono">' + esc(a.wo.id) + '</span>' + (st ? '<span>' + esc(' · ' + st) + '</span>' : '') + '</button>';
  }
  function menu(a, lang, assets, canAck) {
    var open = S.menu === a.id, nm = nameOf(assets[a.asset], lang) || a.asset;
    var item = function (act, label, extra) { return '<button type="button" class="ekACMi" role="menuitem" data-ekac="' + act + '" data-asset="' + esc(a.asset) + '" data-alarm="' + esc(a.id) + '"' + (extra || '') + '>' + esc(label) + '</button>'; };
    return '<div class="ekACMw"><button type="button" class="iconbtn icon26 ekACMb" data-ekac="menu" data-alarm="' + esc(a.id) + '" aria-haspopup="menu" aria-expanded="' + open + '" aria-label="' + esc(w(lang, 'menu', { a: nm })) + '">' +
      '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="3" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="8" cy="13" r="1.4"/></svg></button>' +
      (open ? '<div class="ekACMp" role="menu">' + item('model', w(lang, 'mShow')) + item('open', w(lang, 'mDetails')) + (!a.ack && a.canAck !== false && canAck !== false ? item('ack', w(lang, 'mAck')) : '') +
        (a.wo && a.wo.id ? item('wo', w(lang, 'mWo', { w: a.wo.id }), ' data-wo="' + esc(a.wo.id) + '"') : '') + '</div>' : '') + '</div>';
  }
  function row(a, assets, lang, site, now, o) {
    o = o || {};
    var U = ui(), asset = assets[a.asset] || { id: a.asset }, m = U.marker([a]);
    var title = (lang === 'ar' ? a.plainAr || a.plainEn : a.plainEn) || a.cond || '';
    var tech = (lang === 'ar' ? a.techAr || a.techEn : a.techEn) || '', detail = tech ? tech.split(' · ')[0].trim() : '';
    var state = U.stateLine(Object.assign({}, a, { wo: null }), { lang: lang, now: now });
    var p = U.priority(a.sev, lang);
    return '<div class="ekACRow' + (o.group ? ' ekACGrp' : '') + '" role="listitem" tabindex="0" data-p="' + sevOf(a.sev) + '"' + (o.kid ? ' data-kid="' + (o.last ? 'last' : '1') + '"' : '') +
      ' data-ekac="open" data-asset="' + esc(a.asset) + '" data-alarm="' + esc(a.id) + '">' + (o.kid ? '<i class="ekACRail" aria-hidden="true"></i>' : '') +
      '<span class="ekPriIc" data-sev="' + m.sev + '" data-ack="' + (m.ack ? 1 : 0) + '" role="img" aria-label="' + esc(p.label) + '"></span>' +
      '<span class="ekACT tMono">' + esc(ltr(a.raisedAt != null ? hhmm(a.raisedAt) : '')) + '</span>' +
      '<div class="ekACW"><div class="ekACD"><span class="ekACName">' + U.displayName(asset, lang) + '</span><span class="ekACPr">' + esc(p.label) + '</span><span class="ekACSrc">' + esc(U.sourceWord(a, site, lang)) + '</span></div>' +
      '<div class="ekACS"><span class="ekACTi">' + esc(title) + '</span>' + (detail && detail !== title ? '<span class="ekACDe">' + esc(' · ' + detail) + '</span>' : '') + '</div>' + (o.extra || '') + '</div>' +
      '<div class="ekACV"><span class="ekACVs">' + esc(state) + '</span>' + woChip(a, lang) + '</div>' + menu(a, lang, assets, o.canAck) + '</div>';
  }

  /* o: { alarms (every alarm of the project, normal ones included), assets (id -> asset), lang, now (ms), site, canAck } */
  function html(o) {
    var lang = o.lang || 'en', now = o.now == null ? Date.now() : o.now, assets = o.assets || {}, all = o.alarms || [];
    var live = sorted(all), n = counts(all), H = held(live, assets, lang, now), unack = live.filter(function (a) { return !a.ack; }).length;
    var changed = H.fresh.length > 0 || H.gone.length > 0, since = ltr(hhmm(H.at));
    var nm = function (ids) { return ids.map(function (id) { return S.names[id] || id; }).join(sep(lang)); };
    var holdTx = w(lang, 'holds') + ' ' + (changed
      ? [H.gone.length ? w(lang, 'since', { t: since, list: nm(H.gone) }) : '', H.fresh.length ? w(lang, 'sinceNew', { t: since, list: nm(H.fresh) }) : ''].filter(Boolean).join(' ')
      : w(lang, 'noChange', { t: since }));
    var hold = '<div class="ekACHold" role="status"><span class="ekACHoldT">' + esc(holdTx) + '</span><button type="button" class="btnG btnSm" data-ekac="refresh" title="' + esc(w(lang, 'refreshTip')) + '"' + (changed ? '' : ' disabled aria-disabled="true"') + '>' + esc(w(lang, 'refresh')) + '</button></div>';
    var cnt = function (s) { return '<span class="ekACCnt"><span class="ekPriIc" data-sev="' + s + '" data-ack="0" aria-hidden="true"></span><b class="tMono">' + n[s] + '</b> ' + esc(w(lang, KEY[s] + 'L')) + '</span>'; };
    var chips = '<div class="ekACSum"><span class="ekACCnt"><b class="tMono">' + live.length + '</b> ' + esc(w(lang, 'active')) + '</span><span class="ekACCnt"><b class="tMono">' + unack + '</b> ' + esc(w(lang, 'notAck')) + '</span></div>' +
      '<div class="ekACSum">' + SEVS.map(cnt).join('') + '</div>';
    var seg = '<div class="ekACView"><span class="segbox row" role="group" aria-label="' + esc(w(lang, 'view')) + '">' + ['grouped', 'allAlarms'].map(function (v) {
      var key = v === 'grouped' ? 'grouped' : 'all'; return '<button type="button" class="seg" data-ekac="view" data-v="' + key + '" aria-pressed="' + (S.view === key) + '">' + esc(w(lang, v)) + '</button>'; }).join('') + '</span></div>';
    var shown = H.rows.filter(function (a) { return passes(a, assets); }), body;
    if (!H.rows.length) body = '<p class="ekACNone">' + esc(w(lang, 'noAlarms')) + '</p>';
    else if (!shown.length) body = '<p class="ekACNone">' + esc(w(lang, 'noMatch')) + '</p>';
    else if (S.view === 'all') body = shown.map(function (a) { return row(a, assets, lang, o.site, now, { canAck: o.canAck }); }).join('');
    else {
      var groups = [], idx = {};
      shown.forEach(function (a) { if (idx[a.asset] == null) { idx[a.asset] = groups.length; groups.push({ asset: a.asset, rows: [] }); } groups[idx[a.asset]].rows.push(a); });
      body = groups.map(function (g) {
        var first = g.rows[0], kids = g.rows.slice(1), un = g.rows.filter(function (a) { return !a.ack; }).length;
        if (!kids.length) return row(first, assets, lang, o.site, now, { canAck: o.canAck });
        var sent = w(lang, 'grp', { n: g.rows.length }) + ' · ' + (un ? w(lang, 'grpUn', { u: un }) : w(lang, 'grpAll'));
        return '<div class="ekACGw">' + row(first, assets, lang, o.site, now, { group: true, canAck: o.canAck, extra: '<div class="ekACGs">' + esc(sent) + '</div>' }) +
          kids.map(function (a, i) { return row(a, assets, lang, o.site, now, { kid: true, last: i === kids.length - 1, canAck: o.canAck }); }).join('') + '</div>';
      }).join('');
    }
    var cl = all.filter(function (a) { return a && a.normal && (a.normalAt == null || now - a.normalAt <= DAY); }).sort(function (a, b) { return (b.normalAt || 0) - (a.normalAt || 0); });
    var clRows = cl.length ? cl.map(function (a) {
      var asset = assets[a.asset] || { id: a.asset };
      return '<div class="ekACCl" role="listitem"><span class="ekACName">' + ui().displayName(asset, lang) + '</span><span class="ekACWhat">' + esc((lang === 'ar' ? a.plainAr || a.plainEn : a.plainEn) || '') +
        (a.raisedAt != null && a.normalAt != null ? ' · ' + esc(w(lang, 'clrRow', { r: ltr(hhmm(a.raisedAt)), c: ltr(hhmm(a.normalAt)) })) : '') + '</span><span class="ekACVs">' + esc(w(lang, 'clrState')) + '</span></div>';
    }).join('') : '<p class="ekACNone">' + esc(w(lang, 'clearedNone')) + '</p>';
    return '<section class="ekAC" aria-label="' + esc(w(lang, 'panel')) + '">' + hold + '<div class="ekACCard">' + chips + seg + '<div class="ekACList" role="list">' + body + '</div></div>' +
      '<details class="ekACCleared"' + (S.open ? ' open' : '') + '><summary>' + esc(w(lang, 'cleared')) + ' <b class="tMono">' + cl.length + '</b></summary><div role="list">' + clRows + '</div></details></section>';
  }

  /* a press on the module: its own state changes and the page redraws; the rest are actions for the dashboard */
  function press(b) {
    var act = b.getAttribute('data-ekac'), v = b.getAttribute('data-v'), k = b.getAttribute('data-k');
    if (act === 'flt') { S[k] = v; return 'redraw'; }
    if (act === 'view') { S.view = v === 'all' ? 'all' : 'grouped'; return 'redraw'; }
    if (act === 'refresh') { S.held = null; return 'redraw'; }
    if (act === 'menu') { var id = b.getAttribute('data-alarm'); S.menu = S.menu === id ? null : id; return 'redraw'; }
    return act;
  }

  if (root && root.document) {
    root.document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ekac]');
      if (!b) { if (S.menu && !(e.target.closest && e.target.closest('.ekACMw'))) { S.menu = null; if (root.EKO && root.EKO.set) root.EKO.set({ acTick: Date.now() }); } return; }
      if (b.disabled || b.tagName === 'DETAILS') return;
      var r = press(b), E = root.EKO, asset = b.getAttribute('data-asset'), alarm = b.getAttribute('data-alarm');
      if (r === 'redraw') { if (E && E.set) E.set({ acTick: Date.now() }); return; }
      if (b.closest && b.closest('.ekACMp')) S.menu = null;
      if (r === 'open' || r === 'model') {
        if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('eko-ui', { detail: { action: 'card.open', assetId: asset, alarmId: alarm } }));
        if (r === 'model' && E && E.runAct) setTimeout(function () { try { E.runAct('locate', { asset: asset }); } catch (x) { /* the card is open either way */ } }, 120);
      } else if (r === 'ack') { if (E && E.acknowledge) E.acknowledge(alarm); }
      else if (r === 'wo') { if (E && E.runAct) E.runAct('woOpen', { asset: asset }); }
      if (S.menu === null && E && E.set && (r === 'ack' || r === 'wo')) E.set({ acTick: Date.now() });
    }, { signal: root.EKO_DASHBOARD_LIFETIME });
    root.document.addEventListener('keydown', function (e) {
      var row = e.target.closest && e.target.closest('.ekACRow'); if (!row || e.target !== row || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault(); row.click();
    }, { signal: root.EKO_DASHBOARD_LIFETIME });
    root.document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.classList && d.classList.contains('ekACCleared')) S.open = d.open; }, { capture: true, signal: root.EKO_DASHBOARD_LIFETIME });
  }

  return { html: html, summary: summary, count: count, counts: counts, sorted: sorted, order: order, held: held, health: health, press: press, reset: reset, state: state, WORDS: WORDS };
});
