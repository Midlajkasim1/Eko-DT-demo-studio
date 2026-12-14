/* EKO Ref 1.0, ticket A06 (WP-CORE-06A, CORE-06B): the equipment card frame, the same on every site.
   - header: the priority icon, the display name (wraps, never cut), then Show in model, Open in CAFM, Ask EKO, More, Close
     (A03 puts Wide before Close); the sub line (source word, place, type); the warranty line, which opens Documents;
   - tabs: Alarm, Analytics, Activity, Documents, and Control only where control is on for the site, point and role;
   - footer: one main button that follows the alarm (Acknowledge in EKO, pressed twice; Raise work order; View work order) with
     "Acknowledging is recorded in EKO only" beside Acknowledge, and Shelve (1, 4 or 8 h) for the allowed roles, never on life safety.
   The frame keeps today's class names (aphead, aptabs, aptab, apbody, apfoot, closeAsset) so today's styles and A03's Wide apply.
   Every button sends one action as an 'eko-ui' event ({ action, assetId, alarmId, ... }) for Developer B to wire; the tab
   contents are other tickets. Needs js/ui/alarm-ui.js (EKO_ALUI). Loaded as window.EKO_CARDUI and by the unit tests. */
(function (root, factory) {
  if (root && root.EKO_CARDUI && root.EKO_CARDUI.dispose) root.EKO_CARDUI.dispose();
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_CARDUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  var WORDS = {
    en: { show: 'Show in model', noModel: 'No model element linked', cafm: 'Open in CAFM', cafmNoRec: 'Not linked to a CAFM record', ask: 'Ask EKO', more: 'More', close: 'Close',
          sumIn: 'In warranty to {d}', sumOut: 'Warranty ended {d}', sumNone: 'Warranty not recorded',
          alarm: 'Alarm', analytics: 'Analytics', activity: 'Activity', docs: 'Documents', control: 'Control',
          ack: 'Acknowledge in EKO', ackArm: 'Acknowledge {a} in EKO? Press again', ackOnly: 'Acknowledging is recorded in EKO only',
          raise: 'Raise work order', view: 'View work order {w}', shelve: 'Shelve', shelveFor: 'Shelve for', unshelve: 'End shelving',
          shelveLife: 'Life safety alarms (medical gas, fire, smoke) are never shelved', h: '{n} h' },
    ar: { show: 'إظهار في النموذج', noModel: 'لا يوجد عنصر مرتبط في النموذج', cafm: 'فتح في CAFM', cafmNoRec: 'غير مرتبط بسجل في نظام إدارة المرافق', ask: 'اسأل EKO', more: 'المزيد', close: 'إغلاق',
          sumIn: 'ضمن الضمان حتى {d}', sumOut: 'انتهى الضمان في {d}', sumNone: 'الضمان غير مسجل',
          alarm: 'التنبيه', analytics: 'التحليلات', activity: 'النشاط', docs: 'المستندات', control: 'التحكم',
          ack: 'إقرار في EKO', ackArm: 'تسجيل الإقرار ب{a} في EKO؟ اضغط مرة أخرى', ackOnly: 'الإقرار يُسجل في EKO فقط',
          raise: 'إنشاء أمر عمل', view: 'عرض أمر العمل {w}', shelve: 'تأجيل', shelveFor: 'تأجيل لمدة', unshelve: 'إنهاء التأجيل',
          shelveLife: 'إنذارات سلامة الأرواح (الغازات الطبية والحريق والدخان) لا تُؤجل أبدًا', h: '{n} س' }
  };
  var TABS = ['alarm', 'analytics', 'activity', 'docs', 'control'];
  var SHELVE_H = [1, 4, 8];
  var IC = {   // 14 px line icons, the colour from the button
    model: '<path d="M8 1.5 14 5v6l-6 3.5L2 11V5z M2 5l6 3.5L14 5 M8 8.5V14.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>',
    cafm: '<path d="M9 2h5v5 M14 2 7.5 8.5 M12 9.5V14H2V4h4.5" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>',
    ask: '<path d="M6.5 1.5c.5 2.8 1.6 3.9 4.4 4.4-2.8.5-3.9 1.6-4.4 4.4-.5-2.8-1.6-3.9-4.4-4.4 2.8-.5 3.9-1.6 4.4-4.4zM12.2 9.2c.3 1.6.9 2.2 2.3 2.5-1.4.3-2 .9-2.3 2.5-.3-1.6-.9-2.2-2.3-2.5 1.4-.3 2-.9 2.3-2.5z" fill="currentColor"/>',
    more: '<circle cx="3" cy="8" r="1.4" fill="currentColor"/><circle cx="8" cy="8" r="1.4" fill="currentColor"/><circle cx="13" cy="8" r="1.4" fill="currentColor"/>',
    close: '<path d="M3.5 3.5l9 9m0-9-9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'
  };

  function w(lang, key, vars) {
    var s = (WORDS[lang] || WORDS.en)[key];
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? '' : vars[k]; }) : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function ui() { return root.EKO_ALUI; }
  function icon(name) { return '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">' + IC[name] + '</svg>'; }
  function btn(act, ic, label, attrs) {
    return '<button type="button" class="iconbtn icon26" data-ekact="' + act + '" title="' + esc(label) + '" aria-label="' + esc(label) + '"' + (attrs || '') + '>' + icon(ic) + '</button>';
  }
  /* "31 Dec 2026", Western digits in both languages (the product's numeral rule) */
  function day(iso, lang) {
    var d = new Date(iso); if (isNaN(d)) return '';
    try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(d); }
    catch (e) { return d.toISOString().slice(0, 10); }
  }

  /* the warranty line: plain text, no colour; then the tag */
  function warranty(asset, lang, now) {
    var end = asset.wtyEnd ? new Date(asset.wtyEnd).getTime() : NaN;
    var s = isNaN(end) ? w(lang, 'sumNone') : w(lang, end >= now ? 'sumIn' : 'sumOut', { d: day(asset.wtyEnd, lang) });
    return s;
  }

  /* the main footer button by the alarm's state: null when there is nothing to do (no alarm, or closed) */
  function mainAction(alarm) {
    if (!alarm) return null;
    var woDone = alarm.wo && /^(done|completed|closed)$/i.test(alarm.wo.status || '');
    if (alarm.normal && alarm.ack && (!alarm.wo || woDone)) return null;   // "Closed" is computed, never a button
    if (!alarm.ack) return alarm.canAck === false ? null : 'ack';
    return alarm.wo && alarm.wo.id ? 'view' : 'raise';
  }

  /* o: { asset, alarms (this unit's), alarm (the one shown), tab, lang, now, can: { control, shelve, ask }, site, sector: [{ id, label }], demo } */
  function frame(o) {
    var lang = o.lang || 'en', now = o.now == null ? Date.now() : o.now, a = o.asset || {}, U = ui();
    var alarms = o.alarms || [], cur = o.alarm || alarms[0] || null, can = o.can || {}, tab = TABS.indexOf(o.tab) >= 0 ? o.tab : 'alarm';
    var m = U.marker(alarms), id = esc(a.id);
    var ic = m ? '<span class="ekPriIc" data-sev="' + m.sev + '" data-ack="' + (m.ack ? 1 : 0) + '" aria-hidden="true"></span>' : '';
    var cafm = a.cafm
      ? btn('cafm.open', 'cafm', w(lang, 'cafm'))
      : btn('cafm.open', 'cafm', w(lang, 'cafm') + ' · ' + w(lang, 'cafmNoRec'), ' disabled');   // disabled, never hidden
    var sector = o.sector || [];
    var more = sector.length ? '<span class="ekMore">' + btn('card.more', 'more', w(lang, 'more'), ' aria-haspopup="menu" aria-expanded="false"') +
      '<span class="ekMenu" role="menu" hidden>' + sector.map(function (x) { return '<button type="button" role="menuitem" data-ekact="card.action" data-v="' + esc(x.id) + '">' + esc(x.label) + '</button>'; }).join('') + '</span></span>' : '';
    var place = lang === 'ar' ? (a.levelAr || a.level) : a.level, type = lang === 'ar' ? (a.typeAr || a.typeEn) : a.typeEn;
    var sub = [place, type].filter(Boolean).map(esc).join(' · ');
    var note = o.modelNote || (o.showPointNote === false ? (a.modelEl === false ? w(lang, 'noModel') : '') : U.pointNote(a, { lang: lang, demo: o.demo }));
    var src = cur ? '<span class="ekPri ekSrc">' + esc(U.sourceWord(cur, o.site, lang)) + '</span> ' : '';
    var head = '<div class="aphead ekCardHead" data-asset="' + id + '">' +
      '<div class="ekCardL1"><div class="ekCardIdentity">' + ic + '<h2 class="ekCardName">' + U.displayName(a, lang) + '</h2></div>' +
        '<span class="ekCardBtns">' + btn('model.show', 'model', w(lang, 'show'), a.modelEl === false ? ' disabled' : '') + cafm + (can.ask === false ? '' : btn('ask.open', 'ask', w(lang, 'ask'))) + more + (o.headerActions || '') +
        '<button type="button" class="iconbtn icon26" data-act="closeAsset" title="' + esc(w(lang, 'close')) + '" aria-label="' + esc(w(lang, 'close')) + '">' + icon('close') + '</button></span></div>' +
      '<p class="ekCardSub">' + src + sub + (note ? ' · ' + esc(note) : '') + '</p>' +
      '<button type="button" class="ekWty" data-ekact="card.tab" data-v="docs">' + esc(warranty(a, lang, now)) + (a.tag ? ' · <span class="ekTag">' + esc(a.tag) + '</span>' : '') + '</button></div>';
    var tabs = '<div class="aptabs ekCardTabs" role="tablist">' + TABS.filter(function (t) { return t !== 'control' || can.control; }).map(function (t) {
      var n = t === 'alarm' ? alarms.filter(function (x) { return x && !x.normal && !x.shelved; }).length : 0;   // the reference's "Alarm 1": the unit's active alarms, its colour the worst priority
      return '<button type="button" class="aptab" role="tab" data-on="' + (t === tab) + '" aria-selected="' + (t === tab) + '" data-ekact="card.tab" data-v="' + t + '">' + esc(w(lang, t)) + (n ? '<span class="cbadge ekTabN" data-sev="' + (m ? m.sev : 'none') + '">' + n + '</span>' : '') + '</button>';
    }).join('') + '</div>';
    return head + tabs + '<div class="apbody" data-tab="' + tab + '">' + (o.body || '') + '</div>' + footer(cur, { lang: lang, tab: tab, can: can, asset: a });
  }

  function footer(alarm, o) {
    var lang = o.lang, act = mainAction(alarm), can = o.can || {}, al = alarm ? esc(alarm.id) : '';
    var main = '';
    if (act === 'ack') {
      var armed = confirmation && confirmation.alarm === alarm.id && o.asset && confirmation.asset === o.asset.id;
      main = '<button type="button" class="btnP ekCardMain" data-key="ack-' + al + '" data-ekact="alarm.ack" data-alarm="' + al + '"' +
        (armed ? ' data-armed="1"' : '') + '>' + esc(armed ? w(lang, 'ackArm', { a: confirmation.name }) : w(lang, 'ack')) + '</button>';
    }
    if (act === 'raise' && can.raise !== false) main = '<button type="button" class="btnP ekCardMain" data-ekact="wo.raise" data-alarm="' + al + '">' + esc(w(lang, 'raise')) + '</button>';
    if (act === 'view') main = '<button type="button" class="btnP ekCardMain" data-ekact="wo.view" data-alarm="' + al + '" data-v="' + esc(alarm.wo.id) + '">' + esc(w(lang, 'view', { w: alarm.wo.id })) + '</button>';
    var shelve = '';
    if (alarm && can.shelve) {
      if (alarm.shelved) shelve = '<button type="button" class="btnG" data-ekact="alarm.unshelve" data-alarm="' + al + '">' + esc(w(lang, 'unshelve')) + '</button>';
      else if (alarm.noShelve) shelve = '<button type="button" class="btnG" disabled title="' + esc(w(lang, 'shelveLife')) + '">' + esc(w(lang, 'shelve')) + '</button>';
      else shelve = '<span class="ekMore"><button type="button" class="btnG" data-ekact="shelve.menu" aria-haspopup="menu" aria-expanded="false">' + esc(w(lang, 'shelve')) + '</button>' +
        '<span class="ekMenu" role="menu" hidden aria-label="' + esc(w(lang, 'shelveFor')) + '">' + SHELVE_H.map(function (h) {
          return '<button type="button" role="menuitem" data-ekact="alarm.shelve" data-alarm="' + al + '" data-v="' + h + '">' + esc(w(lang, 'h', { n: h })) + '</button>'; }).join('') + '</span></span>';
    }
    if (!main && !shelve) return '';
    // the EKO-only line beside Acknowledge in EKO, never on the Control tab
    var only = act === 'ack' && o.tab !== 'control' ? '<span class="ekAckOnly">' + esc(w(lang, 'ackOnly')) + '</span>' : '';
    return '<div class="apfoot ekCardFoot">' + only + '<span class="ekCardActs">' + shelve + main + '</span></div>';
  }

  /* the one click handler: arming for Acknowledge, the More and Shelve menus, then one 'eko-ui' action */
  var ARM_MS = 4000, confirmation = null;
  function send(detail) { if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('eko-ui', { detail: detail })); }
  function closeMenus(except) {
    root.document.querySelectorAll('.ekCardHead .ekMenu:not([hidden]), .ekCardFoot .ekMenu:not([hidden])').forEach(function (m) {
      if (m !== except) { m.hidden = true; var t = m.previousElementSibling; if (t) t.setAttribute('aria-expanded', 'false'); }
    });
  }
  function clearConfirmation() {
    if (!confirmation) return;
    var pending = confirmation;
    confirmation = null;
    clearTimeout(pending.timer);
    root.document.querySelectorAll('.ekCardMain[data-armed="1"]').forEach(function (button) {
      button.removeAttribute('data-armed');
      button.textContent = w(pending.lang, 'ack');
    });
  }
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-ekact]');
    if (confirmation && (!b || b.getAttribute('data-armed') !== '1')) clearConfirmation();
    if (!b || !b.closest('.ekCardHead, .ekCardTabs, .ekCardFoot') || b.disabled) { closeMenus(); return; }
    var area = b.closest('.ekCardTabs, .ekCardFoot');
    var card = b.closest('.ekCardHead') || (area && area.parentElement.querySelector('.ekCardHead'));
    var lh = b.closest('[lang]'), lang = lh && lh.getAttribute('lang') === 'ar' ? 'ar' : 'en';
    var assetId = card ? card.getAttribute('data-asset') : null, act = b.getAttribute('data-ekact');
    if (act === 'card.more' || act === 'shelve.menu') {
      var menu = b.nextElementSibling; closeMenus(menu); menu.hidden = !menu.hidden; b.setAttribute('aria-expanded', String(!menu.hidden)); return;
    }
    closeMenus();
    var d = { action: act, assetId: assetId }, al = b.getAttribute('data-alarm'), v = b.getAttribute('data-v');
    if (act === 'alarm.ack') {
      if (!confirmation || confirmation.asset !== assetId || confirmation.alarm !== al || confirmation.until < Date.now()) {
        clearConfirmation();
        var title = card && card.querySelector('.ekCardName');
        var name = title ? title.textContent.trim() : assetId || '';
        confirmation = { alarm: al, asset: assetId, name: name, lang: lang, until: Date.now() + ARM_MS, timer: setTimeout(clearConfirmation, ARM_MS) };
        b.setAttribute('data-armed', '1');
        b.textContent = w(lang, 'ackArm', { a: name });
        return;
      }
      clearConfirmation();
    }
    if (al) d.alarmId = al;
    if (act === 'alarm.shelve') d.until = Date.now() + Number(v) * 3600000;
    else if (v != null) d.value = v;
    send(d);
  }
  function dispose() {
    clearConfirmation();
    if (root.document) root.document.removeEventListener('click', onClick);
  }
  if (root && root.document) {
    var lifetime = root.EKO_DASHBOARD_LIFETIME;
    root.document.addEventListener('click', onClick, { signal: lifetime });
    if (lifetime) lifetime.addEventListener('abort', dispose, { once: true });
  }

  return { frame: frame, footer: footer, mainAction: mainAction, warranty: warranty, clearConfirmation: clearConfirmation, dispose: dispose, TABS: TABS, WORDS: WORDS };
});
