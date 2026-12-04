/* EKO Ref 1.0, ticket A07 (WP-CORE-02A, CORE-02B): the marker popup, the same on every site.
   - content: the priority and source chips with the close button (this top row is the drag handle), the name then the tag, the point's
     own words and the place, the state line, Details and the open work order chip (or Create work order);
   - the controller: one popup at a time beside its marker, inside the free model area (A03, EKO_SPLIT.freeArea), a curved leader line
     from the marker to the popup's nearest edge, drag by the top row, closes on its button, Esc, the same marker again, another marker;
     a bottom sheet on the phone (no line, no drag);
   - isPlainClick(): the one rule for "a plain click on empty model closes it" (one pointer, primary button, no Shift, under 5 px).
   The 3D viewer is Developer B's: it calls open() with the marker's screen point, moveAnchor() after a camera move (null when the
   marker leaves the view), cameraMoving(true|false) while the camera turns, and close() on a plain click or a page change.
   Buttons send 'eko-ui' actions. Needs js/ui/alarm-ui.js. Loaded as window.EKO_POPUI and by the unit tests. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_POPUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  var WORDS = {
    en: { details: 'Details', cwo: 'Create work order', close: 'Close' },
    ar: { details: 'التفاصيل', cwo: 'إنشاء أمر عمل', close: 'إغلاق' }
  };
  var GAP = 28, EDGE = 14, REDRAW_MS = 220;
  function w(lang, k) { return (WORDS[lang] || WORDS.en)[k]; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function ui() { return root.EKO_ALUI; }

  /* ---- content (pure) ---- */
  function html(o) {
    var lang = o.lang || 'en', a = o.asset || {}, al = o.alarm || {}, U = ui();
    var place = o.place || (lang === 'ar' ? (a.levelAr || a.level) : a.level), what = lang === 'ar' ? (al.plainAr || al.plainEn) : al.plainEn;
    var note = U.pointNote(a, { lang: lang, demo: o.demo });
    var type = lang === 'ar' ? (a.typeAr || a.typeEn) : a.typeEn, techAll = (lang === 'ar' ? al.techAr || al.techEn : al.techEn) || '', tech = techAll && techAll !== what ? techAll : '';
    var wo = al.wo && al.wo.id && !/^(done|completed|closed)$/i.test(al.wo.status || '');
    return '<div class="ekPopTop">' + U.chip(al, lang) + ' <span class="ekPri ekSrc">' + esc(U.sourceWord(al, o.site, lang)) + '</span>' +
        '<button type="button" class="iconbtn icon26 ekPopX" data-ekpop-close title="' + esc(w(lang, 'close')) + '" aria-label="' + esc(w(lang, 'close')) + '">' +
        '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9-9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div>' +
      '<div class="ekPopT" id="ekPopTitle">' + U.displayName(a, lang) + '</div>' +
      (type ? '<div class="ekPopSub">' + esc(type) + '</div>' : '') +
      (note ? '<div class="ekPopSub">' + esc(note) + '</div>' : '') +
      (place ? '<div class="ekPopSub">' + esc(place) + '</div>' : '') +
      '<div class="ekPopState">' + esc(U.stateLine(al, { lang: lang, now: o.now, person: o.person, statusOnly: true })) + '</div>' +
      (what ? '<div class="ekPopWhat">' + esc(what) + '</div>' : '') +
      (tech ? '<div class="ekPopRead tMono">' + esc(tech) + '</div>' : '') +
      '<div class="ekPopActs"><button type="button" class="btnP btnSm" data-ekact="card.open" data-asset="' + esc(a.id) + '" data-alarm="' + esc(al.id) + '">' + esc(w(lang, 'details')) + '</button>' +
        (wo ? '<button type="button" class="ekPri ekWoChip" data-ekact="wo.view" data-asset="' + esc(a.id) + '" data-v="' + esc(al.wo.id) + '">' + esc(al.wo.id + (al.wo.status ? ' · ' + al.wo.status : '')) + '</button>'
            : o.canRaise === false ? '' : '<button type="button" class="btnG" data-ekact="wo.raise" data-asset="' + esc(a.id) + '" data-alarm="' + esc(al.id) + '">' + esc(w(lang, 'cwo')) + '</button>') + '</div>';
  }

  /* ---- placement and the leader line (pure geometry) ---- */
  /* beside the marker, on the end side if it fits, else the other side; the dragged offset kept; inside the free area, the start edge
     and the top row first when the area is too small */
  function place(anchor, size, area, off, rtl) {
    var x, y;
    if (off) { x = anchor.x + off.x; y = anchor.y + off.y; }
    else {
      var endX = rtl ? anchor.x - GAP - size.w : anchor.x + GAP, otherX = rtl ? anchor.x + GAP : anchor.x - GAP - size.w;
      x = (endX >= area.left + EDGE && endX + size.w <= area.right - EDGE) ? endX : otherX;
      y = anchor.y - size.h / 2;
    }
    x = Math.min(x, area.right - EDGE - size.w); x = Math.max(x, area.left + EDGE);
    y = Math.min(y, area.bottom - EDGE - size.h); y = Math.max(y, area.top + EDGE);
    return { x: Math.round(x), y: Math.round(y) };
  }
  /* the line from the marker to the popup's nearest edge (bottom or top when the marker is below or above, else the near side);
     null when the marker is under the popup */
  function lead(anchor, box) {
    var l = box.x, t = box.y, r = box.x + box.w, b = box.y + box.h, ax = anchor.x, ay = anchor.y, ex, ey, c;
    if (ax >= l && ax <= r && ay >= t && ay <= b) return null;
    var cx = function (v) { return Math.min(Math.max(v, l + 16), r - 16); }, cy = function (v) { return Math.min(Math.max(v, t + 16), b - 16); };
    if (ay > b) { ex = cx(ax); ey = b; c = [ax, ey]; }
    else if (ay < t) { ex = cx(ax); ey = t; c = [ax, ey]; }
    else { ex = ax < l ? l : r; ey = cy(ay); c = [ex, ay]; }
    return { from: [ax, ay], to: [ex, ey], d: 'M' + ax + ' ' + ay + ' Q' + c[0] + ' ' + c[1] + ' ' + ex + ' ' + ey };
  }
  /* "a plain click on empty model space": one pointer, the primary button, no Shift, moved less than 5 px. Orbit, pan, pinch and wheel are not. */
  function isPlainClick(down, up) {
    if (!down || !up) return false;
    if (down.button !== 0 || down.shiftKey || down.isPrimary === false || (down.pointers || 1) > 1) return false;
    return Math.hypot(up.x - down.x, up.y - down.y) < 5;
  }

  /* ---- the controller (one popup) ---- */
  var cur = null, redraw = 0;
  function send(d) { if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('eko-ui', { detail: d })); }
  function phone() { try { return root.matchMedia('(max-width:767px)').matches; } catch (e) { return false; } }
  function host() { return root.DASHBOARD_ROOT && root.DASHBOARD_ROOT.querySelector ? (root.DASHBOARD_ROOT.querySelector('body') || root.DASHBOARD_ROOT) : root.document.body; }
  function areaOf(o) {
    if (o && o.area) return o.area;
    var f = root.EKO_SPLIT && root.EKO_SPLIT.freeArea && root.EKO_SPLIT.freeArea();
    return f && f.right > f.left ? f : { left: 0, top: 0, right: root.innerWidth, bottom: root.innerHeight };
  }
  function layout() {
    if (!cur) return;
    var el = cur.el;
    if (cur.sheet) { cur.line.style.display = 'none'; return; }
    var r = el.getBoundingClientRect(), size = { w: r.width, h: r.height }, rtl = root.document.documentElement.dir === 'rtl' || (root.DASHBOARD_ROOT && root.DASHBOARD_ROOT.dir === 'rtl');
    var p = place(cur.anchor, size, areaOf(cur.opts), cur.off, rtl);
    el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
    drawLine({ x: p.x, y: p.y, w: size.w, h: size.h });
  }
  function drawLine(box) {
    var L = cur.line, g = lead(cur.anchor, box);
    if (!g || cur.moving) { L.style.display = 'none'; return; }
    L.style.display = '';
    L.querySelector('path').setAttribute('d', g.d);
    var c = L.querySelectorAll('circle');
    c[0].setAttribute('cx', g.from[0]); c[0].setAttribute('cy', g.from[1]); c[1].setAttribute('cx', g.to[0]); c[1].setAttribute('cy', g.to[1]);
  }
  function open(o) {
    if (cur && cur.assetId === o.assetId) { close(); return null; }   // the same marker again closes it
    close();
    var doc = root.document, el = doc.createElement('div'), sheet = phone();
    el.className = 'ekPop' + (sheet ? ' ekPopSheet' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('data-asset', o.assetId || '');
    el.setAttribute('aria-labelledby', 'ekPopTitle');
    el.innerHTML = o.html;
    var line = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('class', 'ekLead'); line.setAttribute('aria-hidden', 'true');
    line.innerHTML = '<path fill="none"/><circle r="3"/><circle r="3"/>';
    var h = host(); h.appendChild(line); h.appendChild(el);
    cur = { el: el, line: line, assetId: o.assetId, anchor: o.anchor, off: null, opts: o, sheet: sheet, moving: false };
    layout();
    var x = el.querySelector('[data-ekpop-close]'); if (x) x.focus({ preventScroll: true });
    return el;
  }
  function close(silent) {
    if (!cur) return;
    var c = cur; cur = null; clearTimeout(redraw);
    c.el.remove(); c.line.remove();
    if (!silent) send({ action: 'popup.close', assetId: c.assetId });
  }
  function update(html) {
    if (!cur || cur.opts.html === html) return;
    var buttons = Array.from(cur.el.querySelectorAll('button'));
    var focused = buttons.indexOf(root.document.activeElement);
    cur.opts.html = html;
    cur.el.innerHTML = html;
    layout();
    if (focused !== -1) cur.el.querySelectorAll('button')[focused]?.focus({ preventScroll: true });
  }
  /* B calls this after the camera moved: the marker's new screen point, or null when it left the view (that closes the popup) */
  function moveAnchor(pt) { if (!cur) return; if (!pt) { close(); return; } cur.anchor = pt; layout(); }
  /* while the camera turns the line hides; it is drawn again about 220 ms after the camera stops */
  function cameraMoving(on) {
    if (!cur) return;
    clearTimeout(redraw);
    if (on) { cur.moving = true; cur.line.style.display = 'none'; return; }
    redraw = setTimeout(function () { if (cur) { cur.moving = false; layout(); } }, REDRAW_MS);
  }
  function current() { return cur ? { assetId: cur.assetId, off: cur.off, sheet: cur.sheet, anchor: cur.anchor } : null; }

  if (root && root.document) {
    var doc = root.document, drag = null;
    var lifetime = { signal: root.EKO_DASHBOARD_LIFETIME };
    if (lifetime.signal) lifetime.signal.addEventListener('abort', function () { close(true); }, { once: true });
    doc.addEventListener('click', function (e) {
      if (!cur || !cur.el.contains(e.target)) return;
      if (e.target.closest('[data-ekpop-close]')) { close(); return; }
      var b = e.target.closest('[data-ekact]'); if (!b) return;
      var d = { action: b.getAttribute('data-ekact'), assetId: b.getAttribute('data-asset') };
      if (d.action === 'card.open') d.fromPopup = true;
      if (b.getAttribute('data-alarm')) d.alarmId = b.getAttribute('data-alarm');
      if (b.getAttribute('data-v')) d.value = b.getAttribute('data-v');
      send(d);
    }, lifetime);
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && cur) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, lifetime);
    // drag by the top row (pointer only; not on the phone sheet, not from the close button)
    doc.addEventListener('pointerdown', function (e) {
      if (!cur || cur.sheet || e.button !== 0) return;
      var top = e.target.closest && e.target.closest('.ekPopTop');
      if (!top || !cur.el.contains(top) || e.target.closest('button')) return;
      var r = cur.el.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      e.preventDefault();
    }, lifetime);
    doc.addEventListener('pointermove', function (e) {
      if (!drag || !cur) return;
      cur.off = { x: e.clientX - drag.dx - cur.anchor.x, y: e.clientY - drag.dy - cur.anchor.y };
      layout();   // the line follows live
    }, lifetime);
    doc.addEventListener('pointerup', function () { drag = null; }, lifetime);
    doc.addEventListener('pointercancel', function () { drag = null; }, lifetime);
  }

  return { html: html, place: place, lead: lead, isPlainClick: isPlainClick, open: open, close: close, update: update, moveAnchor: moveAnchor,
    cameraMoving: cameraMoving, current: current, WORDS: WORDS };
});
