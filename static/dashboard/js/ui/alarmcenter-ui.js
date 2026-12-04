/* EKO Ref 1.0, Core backlog WP-CORE-07A, 07B, 07C: the Alarm Center, a standalone add-on page (the same on every project it is added to).
   - the priority filter chips Critical, High, Medium, each with its icon and count; pressing one hides those rows, pressing again returns them;
   - the list: Critical first, newest first within a priority; Grouped (one header per unit: "n alarms on this unit and u not acknowledged
     in EKO", worst first) or All alarms; a shelved alarm last and in outline; a row press opens the equipment card ('card.open', as the
     Overview rows do) and closing the card keeps the scroll and the filters, because they are state of this module, not of the card;
   - a held order: the list does not reorder while it is read. A new alarm goes to the end under "New since 14:05", a cleared one leaves
     under "Cleared since 14:05", and Refresh order re-sorts (greyed while there is nothing to refresh);
   - "Cleared in the last 24 h": a fold of the alarms that went back to normal, and a plain line when none did.
   Active means not back to normal and not shelved: the one count rule, the same number as the top bar and the menu.
   Needs js/ui/alarm-ui.js. Loaded as window.EKO_ACUI and by the unit tests. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_ACUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  var WORDS = {
    en: { title: 'Alarm Center', crit: 'Critical', high: 'High', medium: 'Medium', filter: 'Priority filter', hide: 'Hide {p} alarms', show: 'Show {p} alarms',
          grouped: 'Grouped', all: 'All alarms', view: 'List view',
          grp: '{n} alarms on this unit', grp1: '1 alarm on this unit', unack: '{u} not acknowledged in EKO', unackAll: 'all acknowledged in EKO',
          holds: 'The order holds and nothing has cleared', refresh: 'Refresh order', newSince: 'New since {t}: {n}', goneSince: 'Cleared since {t}: {n}',
          cleared: 'Cleared in the last 24 h', clearedN: '{n} cleared', clearedNone: 'Nothing has cleared in the last 24 hours.', back: 'back to normal {t}',
          none: 'No active alarms', shelved: 'Shelved until {t}', openCard: 'Open {n}', count: '{n} active', hidden: 'All of these are hidden by the filter' },
    ar: { title: 'مركز الإنذارات', crit: 'حرج', high: 'مرتفع', medium: 'متوسط', filter: 'تصفية حسب الأولوية', hide: 'إخفاء إنذارات {p}', show: 'إظهار إنذارات {p}',
          grouped: 'مجمّعة', all: 'كل الإنذارات', view: 'طريقة العرض',
          grp: '{n} إنذارات على هذه الوحدة', grp1: 'إنذار واحد على هذه الوحدة', unack: '{u} لم يُقرّ بها في EKO', unackAll: 'كلها مُقرّ بها في EKO',
          holds: 'الترتيب ثابت ولم يُغلق أي إنذار', refresh: 'تحديث الترتيب', newSince: 'جديد منذ {t}: {n}', goneSince: 'أُغلق منذ {t}: {n}',
          cleared: 'أُغلقت خلال آخر 24 ساعة', clearedN: '{n} أُغلقت', clearedNone: 'لم يُغلق أي إنذار خلال آخر 24 ساعة.', back: 'عاد إلى الوضع الطبيعي {t}',
          none: 'لا توجد إنذارات نشطة', shelved: 'مؤجل حتى {t}', openCard: 'فتح {n}', count: '{n} نشط', hidden: 'كلها مخفية بسبب التصفية' }
  };
  var RANK = { critical: 3, high: 2, medium: 1, low: 1 };
  var SEVS = ['critical', 'high', 'medium'];
  var KEY = { critical: 'crit', high: 'high', medium: 'medium' };

  function w(lang, key, vars) {
    var s = (WORDS[lang] || WORDS.en)[key];
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? '' : vars[k]; }) : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function ui() { return root.EKO_ALUI; }
  function hhmm(ms) { var d = new Date(ms); return isNaN(d) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function sevOf(sev) { return sev === 'critical' || sev === 'high' ? sev : 'medium'; }
  var ltr = function (s) { return '⁦' + s + '⁩'; };

  /* the one count rule: active is not back to normal and not shelved */
  function isActive(a) { return !!a && !a.normal && !a.shelved; }
  function count(alarms) { return (alarms || []).filter(isActive).length; }
  function counts(alarms) {
    var n = { critical: 0, high: 0, medium: 0 };
    (alarms || []).forEach(function (a) { if (isActive(a)) n[sevOf(a.sev)]++; });
    return n;
  }
  /* Critical first, newest first within a priority; shelved last */
  function order(a, b) {
    return (a.shelved ? 1 : 0) - (b.shelved ? 1 : 0) || (RANK[b.sev] || 1) - (RANK[a.sev] || 1) || (b.raisedAt || 0) - (a.raisedAt || 0);
  }
  function sorted(alarms) { return (alarms || []).filter(function (a) { return a && !a.normal; }).slice().sort(order); }

  /* the state of this module that the card must not reset: filters, view, the held order, the fold */
  var S = { hide: {}, view: 'grouped', held: null, open: false };
  function reset() { S = { hide: {}, view: 'grouped', held: null, open: false }; }
  function state() { return S; }

  /* the rows to show: the held order, with new alarms at the end and cleared ones gone (pure given S) */
  function held(list, now) {
    var ids = list.map(function (a) { return a.id; }), byId = {};
    list.forEach(function (a) { byId[a.id] = a; });
    if (!S.held) S.held = { ids: ids.slice(), at: now };
    var kept = S.held.ids.filter(function (id) { return byId[id]; });
    var added = ids.filter(function (id) { return S.held.ids.indexOf(id) < 0; });
    var gone = S.held.ids.length - kept.length;
    return { rows: kept.concat(added).map(function (id) { return byId[id]; }), added: added.length, gone: gone, at: S.held.at };
  }

  function row(a, assets, lang, site) {
    var U = ui(), asset = assets[a.asset] || { id: a.asset }, m = U.marker([a]);
    var what = (lang === 'ar' ? a.plainAr || a.plainEn : a.plainEn) || a.cond || '';
    var when = a.shelved ? w(lang, 'shelved', { t: a.shelved.until != null ? hhmm(a.shelved.until) : '' }) : (a.raisedAt != null ? hhmm(a.raisedAt) : '');
    var ic = a.shelved ? '<span class="ekPriIc" data-sev="' + sevOf(a.sev) + '" data-ack="1" aria-hidden="true"></span>'
      : '<span class="ekPriIc" data-sev="' + m.sev + '" data-ack="' + (m.ack ? 1 : 0) + '" aria-hidden="true"></span>';
    return '<button type="button" class="ekACRow" data-ekac="open" data-asset="' + esc(a.asset) + '" data-alarm="' + esc(a.id) + '"' + (a.shelved ? ' data-shelved="1"' : '') + '>' + ic +
      '<span class="ekACName">' + U.displayName(asset, lang) + '</span><span class="ekACTime tMono">' + esc(ltr(when)) + '</span>' +
      '<span class="ekACWhat">' + esc(what) + '</span><span class="ekACSrc">' + esc(U.sourceWord(a, site, lang)) + '</span></button>';
  }

  /* o: { alarms (every alarm of the project, normal ones included), assets (id -> asset), lang, now (ms), site } */
  function html(o) {
    var lang = o.lang || 'en', U = ui(), now = o.now == null ? Date.now() : o.now, assets = o.assets || {}, all = o.alarms || [];
    var live = sorted(all), n = counts(all), h = held(live, now);
    var chips = SEVS.map(function (s) {
      var off = !!S.hide[s], p = w(lang, KEY[s]);
      return '<button type="button" class="ekACChip" data-ekac="sev" data-v="' + s + '" aria-pressed="' + (!off) + '" title="' + esc(w(lang, off ? 'show' : 'hide', { p: p })) + '">' +
        '<span class="ekPriIc" data-sev="' + s + '" data-ack="0" aria-hidden="true"></span><span class="ekACChipT">' + esc(p) + '</span><span class="ekACChipN tMono">' + n[s] + '</span></button>';
    }).join('');
    var seg = ['grouped', 'all'].map(function (v) {
      return '<button type="button" class="seg" data-ekac="view" data-v="' + v + '" aria-pressed="' + (S.view === v) + '">' + esc(w(lang, v)) + '</button>';
    }).join('');
    var changed = h.added > 0 || h.gone > 0, at = hhmm(h.at);
    var hold = changed
      ? [h.added ? w(lang, 'newSince', { t: ltr(at), n: h.added }) : '', h.gone ? w(lang, 'goneSince', { t: ltr(at), n: h.gone }) : ''].filter(Boolean).join(' · ')
      : w(lang, 'holds');
    var shown = h.rows.filter(function (a) { return a.shelved || !S.hide[sevOf(a.sev)]; });
    var body;
    if (!h.rows.length) body = '<p class="ekACNone">' + esc(w(lang, 'none')) + '</p>';
    else if (!shown.length) body = '<p class="ekACNone">' + esc(w(lang, 'hidden')) + '</p>';
    else if (S.view === 'all') body = shown.map(function (a) { return row(a, assets, lang, o.site); }).join('');
    else {
      var groups = [], idx = {};
      shown.forEach(function (a) {
        if (idx[a.asset] == null) { idx[a.asset] = groups.length; groups.push({ asset: a.asset, rows: [] }); }
        groups[idx[a.asset]].rows.push(a);
      });
      body = groups.map(function (g) {
        var unack = g.rows.filter(function (a) { return isActive(a) && !a.ack; }).length, asset = assets[g.asset] || { id: g.asset };
        var line = (g.rows.length === 1 ? w(lang, 'grp1') : w(lang, 'grp', { n: g.rows.length })) + ' · ' + (unack ? w(lang, 'unack', { u: unack }) : w(lang, 'unackAll'));
        return '<section class="ekACGrp"><h3 class="ekACGrpH"><span class="ekACGrpN">' + U.displayName(asset, lang) + '</span><span class="ekACGrpL">' + esc(line) + '</span></h3>' +
          g.rows.map(function (a) { return row(a, assets, lang, o.site); }).join('') + '</section>';
      }).join('');
    }
    var day = 864e5, cl = all.filter(function (a) { return a && a.normal && (a.normalAt == null || now - a.normalAt <= day); })
      .sort(function (a, b) { return (b.normalAt || 0) - (a.normalAt || 0); });
    var clearedBody = cl.length ? cl.map(function (a) {
      var asset = assets[a.asset] || { id: a.asset };
      return '<div class="ekACCl"><span class="ekACName">' + U.displayName(asset, lang) + '</span><span class="ekACWhat">' + esc((lang === 'ar' ? a.plainAr || a.plainEn : a.plainEn) || '') +
        (a.normalAt != null ? ' · ' + esc(w(lang, 'back', { t: ltr(hhmm(a.normalAt)) })) : '') + '</span></div>';
    }).join('') : '<p class="ekACNone">' + esc(w(lang, 'clearedNone')) + '</p>';
    return '<section class="ekAC" aria-label="' + esc(w(lang, 'title')) + '">' +
      '<div class="ekACChips" role="group" aria-label="' + esc(w(lang, 'filter')) + '">' + chips + '</div>' +
      '<div class="ekACBar"><span class="segbox row" role="group" aria-label="' + esc(w(lang, 'view')) + '">' + seg + '</span></div>' +
      '<div class="ekACHold"><span class="ekACHoldT">' + esc(hold) + '</span><button type="button" class="btnG btnSm" data-ekac="refresh"' + (changed ? '' : ' disabled') + '>' + esc(w(lang, 'refresh')) + '</button></div>' +
      '<div class="ekACList">' + body + '</div>' +
      '<details class="ekACCleared"' + (S.open ? ' open' : '') + ' data-ekac="fold"><summary>' + esc(w(lang, 'cleared')) + ' <span class="tMono">' + esc(w(lang, 'clearedN', { n: cl.length })) + '</span></summary>' + clearedBody + '</details></section>';
  }

  /* a press on the module: its own state changes and the page redraws; a row opens the card (the Overview's 'eko-ui' action) */
  function press(b, now) {
    var act = b.getAttribute('data-ekac'), v = b.getAttribute('data-v');
    if (act === 'sev') { S.hide[v] = !S.hide[v]; return 'redraw'; }
    if (act === 'view') { S.view = v === 'all' ? 'all' : 'grouped'; return 'redraw'; }
    if (act === 'refresh') { S.held = null; return 'redraw'; }
    return act;
  }

  if (root && root.document) {
    root.document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ekac]'); if (!b || b.disabled || b.getAttribute('data-ekac') === 'fold') return;
      var r = press(b);
      if (r === 'redraw') { if (root.EKO && root.EKO.set) root.EKO.set({ acTick: Date.now() }); return; }
      if (r === 'open' && root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('eko-ui', { detail: {
        action: 'card.open', assetId: b.getAttribute('data-asset'), alarmId: b.getAttribute('data-alarm') } }));
    }, { signal: root.EKO_DASHBOARD_LIFETIME });
    root.document.addEventListener('toggle', function (e) { var d = e.target; if (d && d.classList && d.classList.contains('ekACCleared')) S.open = d.open; }, { capture: true, signal: root.EKO_DASHBOARD_LIFETIME });
  }

  return { html: html, count: count, counts: counts, sorted: sorted, order: order, held: held, press: press, reset: reset, state: state, WORDS: WORDS };
});
