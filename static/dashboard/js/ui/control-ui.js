/* EKO Ref 1.0 (WP-MED-07, MED-08, the reference's K41a controller card): the equipment card's Control tab.
   Draws the points Developer B's point_control policy matched by keyword (a point carries `control`: { role: 'setpoint' |
   'status' | 'choice', min, max, step, unit, options, manual }), so "Fan STS" on one project and "Fan On" on another arrive
   here already resolved. Writes go through B's DashboardData.writePoint (POST /api/fin/point-write, where the backend checks
   the policy again); nothing here decides what may be controlled.
   - a change is held ("New 20.5 °C, not applied · now 21.0 °C") until Apply, or dropped by Cancel, Esc, another unit;
   - Apply: Sending, then "Applied 10:00 · The BMS confirmed" with Undo, or the reason it was not applied;
   - a manual point offers Release (back to the BMS program); turning a unit off asks first.
   Not here: the reference's end time menu (1, 4, 8, 24 h): writePoint has no duration yet. Loaded as window.EKO_CTLUI. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_CTLUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  /* words: the reference's js/controls/strings.js (kit.* and ctl.*) */
  var WORDS = {
    en: { title: 'Controls', allAuto: 'All automatic', allAutoSub: 'The BMS program is in control', nManual: '{n} manual', manual: 'manual',
          pendingNew: 'New {value}, not applied · now {now}', sendingNew: 'Sending {value} · in force {now} until the BMS confirms',
          one: '1 change', many: '{n} changes', apply: 'Apply', cancel: 'Cancel', sending: 'Sending', applied: 'Applied {time} · The BMS confirmed',
          notApplied: 'Not applied · BMS did not confirm', notReason: 'Not applied · {reason}', noAnswer: 'Not applied · No answer from the server',
          undo: 'Undo', release: 'Release', released: 'Released {time} · back to {source}', notReleased: 'Not released · BMS did not confirm',
          source: 'the BMS program', range: 'Allowed {min} to {max} {unit}', stop: 'Turn {equip} off? {effect}', ok: 'Confirm',
          down: 'Lower {name} by {step}', up: 'Raise {name} by {step}', live: 'Live · BMS', none: 'Not set up for control',
          sp: 'Set point', spLow: 'set point', auto: 'Auto', room: 'Room', above: '{name} {value} · {diff} above set point', below: '{name} {value} · {diff} below set point', at: '{name} {value} · at set point' },
    ar: { title: 'التحكم', allAuto: 'الكل تلقائي', allAutoSub: 'برنامج نظام إدارة المبنى هو المتحكم', nManual: 'يدوي: {n}', manual: 'يدوي',
          pendingNew: 'جديد {value}، لم يُطبّق · الآن {now}', sendingNew: 'جارٍ إرسال {value} · المعمول به {now} حتى يؤكّد نظام إدارة المبنى',
          one: 'تغيير واحد', many: '{n} تغييرات', apply: 'تطبيق', cancel: 'إلغاء', sending: 'جارٍ الإرسال', applied: 'طُبّق {time} · أكّد نظام إدارة المبنى',
          notApplied: 'لم يُطبّق · لم يؤكّد نظام إدارة المبنى', notReason: 'لم يُطبّق · {reason}', noAnswer: 'لم يُطبّق · لا رد من الخادم',
          undo: 'تراجع', release: 'إعادة إلى التلقائي', released: 'أُعيد إلى التلقائي {time} · {source}', notReleased: 'لم تتم الإعادة · لم يؤكّد نظام إدارة المبنى',
          source: 'برنامج نظام إدارة المبنى', range: 'المسموح من {min} إلى {max} {unit}', stop: 'إيقاف {equip}؟ {effect}', ok: 'تأكيد',
          down: 'خفض {name} بمقدار {step}', up: 'رفع {name} بمقدار {step}', live: 'مباشر · نظام إدارة المبنى', none: 'لم يُجهّز للتحكم',
          sp: 'نقطة الضبط', spLow: 'نقطة الضبط', auto: 'تلقائي', room: 'الغرفة', above: '{name} {value} · أعلى من نقطة الضبط بمقدار {diff}', below: '{name} {value} · أقل من نقطة الضبط بمقدار {diff}', at: '{name} {value} · عند نقطة الضبط' }
  };
  function w(lang, k, v) {
    var s = (WORDS[lang] || WORDS.en)[k];
    return v ? s.replace(/\{(\w+)\}/g, function (m, x) { return v[x] == null ? '' : v[x]; }) : s;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var ltr = function (s) { return '⁦' + s + '⁩'; };   // a value or a tag stays left to right inside Arabic
  var num = function (v) { var m = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? parseFloat(m[0]) : null; };
  var dec = function (step) { return (String(step).split('.')[1] || '').length; };
  function hhmm(ms) { var d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  /* the value a point has now, in the form its control takes (a number, true or false, a choice's value) */
  function current(p) {
    var c = p.control;
    if (c.role === 'status') return typeof p.bool === 'boolean' ? p.bool : null;
    if (c.role === 'choice') { var t = String(p.text || p.currentValue || '').trim().toLowerCase(), hit = (c.options || []).filter(function (o) { return String(o.value).toLowerCase() === t || String(o.label).toLowerCase() === t; })[0]; return hit ? hit.value : null; }
    return num(p.currentValue);
  }
  function label(p, v) {
    var c = p.control;
    if (v == null) return '—';
    if (c.role === 'status' || c.role === 'choice') { var o = (c.options || []).filter(function (x) { return x.value === v; })[0]; return o ? o.label : String(v); }
    return (Number(v).toFixed(dec(c.step)) + ' ' + (c.unit || '')).trim();
  }

  /* ---- state: one unit at a time; pending changes and results drop when the unit changes ---- */
  var S = { asset: null, points: {}, pending: {}, result: {}, busy: false, ask: null, lang: 'en', tag: '' };
  function reset(asset) { S.asset = asset; S.pending = {}; S.result = {}; S.busy = false; S.ask = null; }

  /* "FanRunStatus" -> "Fan Run Status": a point's own name, spaced */
  function nice(n) { return String(n || '').replace(/[_/]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim(); }
  var pointName = function (n) { return String(n || '').toLowerCase().replace(/[^a-z]/g, ''); };
  var temperatureUnit = function (u) { return /^(?:°\s*)?([CF])$/i.exec(String(u || '').trim())?.[1].toUpperCase(); };

  /* A room temperature reading can be compared with a room setpoint in the same unit. */
  function roomOf(points) {
    var hit = (points || []).find(function (p) { return !p.control && /^(zone|room|space)temp(erature)?$/.test(pointName(p.navName)) && num(p.currentValue) != null; });
    if (!hit) return null;
    var unit = temperatureUnit(hit.unit || String(hit.currentValue).match(/(?:°\s*)?[CF]\s*$/i)?.[0]);
    return unit ? { value: num(hit.currentValue), unit: unit } : null;
  }
  /* the round set point dial (the reference's design F, simplified): well, ticks lit up to the value, the knob, a mark on its rim, the room's marker */
  function dialSvg(c, v, room) {
    var lo = c.min, hi = c.max, rg = hi - lo || 1, n = Math.round(rg / c.step), every = Math.max(1, Math.ceil(n / 60)), cnt = Math.floor(n / every), major = Math.max(1, Math.round(cnt / 7));
    var ang = function (x) { return -135 + 270 * (Math.min(hi, Math.max(lo, x)) - lo) / rg; };
    var xy = function (a, r) { var q = a * Math.PI / 180; return [100 + r * Math.sin(q), 100 - r * Math.cos(q)]; };
    var ln = function (a, r1, r2, cls) { var p = xy(a, r1), q = xy(a, r2); return '<line class="' + cls + '" x1="' + p[0].toFixed(1) + '" y1="' + p[1].toFixed(1) + '" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) + '"/>'; };
    var out = ['<circle class="ekCtlWell" cx="100" cy="100" r="92"/>'];
    for (var i = 0; i <= cnt; i++) {
      var tv = lo + i * every * c.step, mj = i % major === 0;
      out.push(ln(ang(tv), mj ? 74 : 77, 84, 'ekCtlTk' + (v != null && tv <= v + 1e-9 ? ' on' : '') + (mj ? ' mj' : '')));
    }
    if (room != null && isFinite(room)) { var ra = ang(room), rp = xy(ra, 90); out.push('<path class="ekCtlRm" transform="translate(' + rp[0].toFixed(1) + ' ' + rp[1].toFixed(1) + ') rotate(' + ra.toFixed(1) + ')" d="M0 3.7 L-3.6 -2.8 L3.6 -2.8 Z"/>'); }
    out.push('<circle class="ekCtlKnob" cx="100" cy="100" r="54"/>');
    if (v != null) out.push(ln(ang(v), 55, 60.5, 'ekCtlInd'));
    var d = dec(c.step), lab = function (x) { return Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(d); };
    out.push('<text class="ekCtlEnd" x="23.6" y="181" text-anchor="middle">' + lab(lo) + '</text><text class="ekCtlEnd" x="176.4" y="181" text-anchor="middle">' + lab(hi) + '</text>');
    return '<svg viewBox="0 0 200 200" class="ekCtlG" aria-hidden="true" focusable="false">' + out.join('') + '</svg>';
  }

  /* o: { assetId, tag (shown name), points: the unit's points with `control`, readings: all the unit's points (for the room temperature),
          name(p) (the point's shown name), lang } */
  function html(o) {
    if (o.assetId !== S.asset) reset(o.assetId);
    var lang = S.lang = o.lang || 'en', name = o.name || function (p) { return p.navName || p.id; }, pts = (o.points || []).filter(function (p) { return p && p.control && p.id; });
    S.tag = o.tag || o.assetId || ''; S.points = {}; pts.forEach(function (p) { S.points[p.id] = p; });
    if (!pts.length) return '<div class="ekCtl"><p class="ekCtlNone">' + esc(w(lang, 'none')) + '</p></div>';
    var roomReading = roomOf(o.readings || o.points), dis = S.busy ? ' disabled' : '';
    var sections = pts.map(function (p) {
      var c = p.control, nm = name(p), now = current(p), has = Object.prototype.hasOwnProperty.call(S.pending, p.id), v = has ? S.pending[p.id] : now, r = S.result[p.id], id = esc(p.id);
      var head = function (title) {
        return '<div class="ekCtlHead"><span class="ekCtlName">' + esc(title) + '</span>' +
          (c.manual ? '<span class="ekPri ekCtlMan">' + esc(w(lang, 'manual')) + '</span><button type="button" class="btnG btnSm" data-ekctl="release" data-pt="' + id + '"' + dis + '>' + esc(w(lang, 'release')) + '</button>' : '') + '</div>';
      };
      var note = has ? '<span class="ekCtlSub" data-tone="warn">' + esc(w(lang, 'pendingNew', { value: ltr(label(p, v)), now: ltr(label(p, now)) })) + '</span>'
        : r ? '<span class="ekCtlSub" data-tone="' + r.tone + '">' + esc(r.text) + '</span>' + (r.undo != null ? '<button type="button" class="btnG btnSm" data-ekctl="undo" data-pt="' + id + '">' + esc(w(lang, 'undo')) + '</button>' : '')
        : '<span class="ekCtlSub">' + esc(c.manual ? w(lang, 'manual') : w(lang, 'auto')) + '</span>';
      var state = '<div class="ekCtlState">' + note + '</div>', body;
      if (c.role === 'setpoint') {
        var room = roomReading && roomReading.unit === temperatureUnit(c.unit) && /^(zone|room|space)(temp|setpoint)/.test(pointName(p.navName))
          ? roomReading.value : null;
        var stepTx = ltr(label(p, c.step).replace(/^(-?[\d.]+)\s*/, '$1 ').trim()), shown = v == null ? '—' : Number(v).toFixed(dec(c.step)), rl = '';
        if (room != null && v != null) {
          var diff = Math.abs(room - v), dtx = ltr(diff.toFixed(dec(c.step))), rv = ltr(room.toFixed(dec(c.step)) + (c.unit ? ' ' + c.unit : ''));
          rl = '<div class="ekCtlRoom">' + (diff < c.step / 2 ? '' : room > v ? '▲ ' : '▼ ') + esc(w(lang, diff < c.step / 2 ? 'at' : room > v ? 'above' : 'below', { name: w(lang, 'room'), value: rv, diff: dtx })) + '</div>';
        }
        body = '<div class="ekCtlDial" dir="ltr"><button type="button" class="ekCtlSt" data-ekctl="step" data-pt="' + id + '" data-v="-1" aria-label="' + esc(w(lang, 'down', { name: nm, step: stepTx })) + '"' + dis + '>−</button>' +
          '<div class="ekCtlRing">' + dialSvg(c, v, room) + '<div class="ekCtlCen"><b class="tMono' + (has ? ' pv' : '') + '">' + esc(shown) + '</b><span class="ekCtlU">' + esc(c.unit || '') + '</span><span class="ekCtlCap">' + esc(w(lang, 'spLow')) + '</span></div></div>' +
          '<button type="button" class="ekCtlSt" data-ekctl="step" data-pt="' + id + '" data-v="1" aria-label="' + esc(w(lang, 'up', { name: nm, step: stepTx })) + '"' + dis + '>+</button></div>' + rl +
          '<span class="ekCtlSub">' + esc(w(lang, 'range', { min: ltr(Number(c.min).toFixed(dec(c.step))), max: ltr((Number(c.max).toFixed(dec(c.step)) + ' ' + (c.unit || '')).trim()), unit: '' }).trim()) + '</span>';
        return '<div class="ekCtlRow ekCtlSp" data-pt="' + id + '">' + body + head(nice(nm) || w(lang, 'sp')) + state + '</div>';
      }
      if (c.role === 'status') {
        var on = v === true;
        body = '<button type="button" class="ekCtlSw" role="switch" aria-checked="' + on + '" aria-label="' + esc(nm) + '" data-on="' + on + '" data-ekctl="choose" data-pt="' + id + '" data-v="' + (on ? 'false' : 'true') + '"' + dis + '><span></span></button>';
        return '<div class="ekCtlRow ekCtlSwRow" data-pt="' + id + '"><div class="ekCtlSwTop">' + head(nice(nm)) + '<span class="ekCtlOn">' + esc(label(p, v)) + '</span>' + body + '</div>' + state + '</div>';
      }
      body = '<div class="segbox row ekCtlSeg" role="radiogroup" aria-label="' + esc(nm) + '">' + (c.options || []).map(function (op) {
        return '<button type="button" class="seg" role="radio" data-ekctl="choose" data-pt="' + id + '" data-v="' + esc(JSON.stringify(op.value)) + '" data-on="' + (v === op.value) + '" data-live="' + (now === op.value) + '" aria-checked="' + (v === op.value) + '"' + dis + '>' + esc(op.label) + '</button>';
      }).join('') + '</div>';
      return '<div class="ekCtlRow" data-pt="' + id + '">' + head(nice(nm)) + body + state + '</div>';
    }).join('');
    var manual = pts.filter(function (p) { return p.control.manual; }).length, n = Object.keys(S.pending).length;
    var bar = n ? '<div class="ekCtlBar"><span>' + esc(n === 1 ? w(lang, 'one') : w(lang, 'many', { n: n })) + '</span><span class="grow"></span>' +
      '<button type="button" class="btnG" data-ekctl="cancel"' + dis + '>' + esc(w(lang, 'cancel')) + '</button>' +
      '<button type="button" class="btnP" data-ekctl="apply"' + dis + '>' + esc(w(lang, S.busy ? 'sending' : 'apply')) + '</button></div>' : '';
    var ask = S.ask ? '<div class="ekCtlAsk" role="alertdialog"><p>' + esc(w(lang, 'stop', { equip: ltr(S.tag), effect: '' }).trim()) + '</p><div class="row gap8">' +
      '<button type="button" class="btnG" data-ekctl="askNo">' + esc(w(lang, 'cancel')) + '</button><button type="button" class="btnP" data-ekctl="askYes">' + esc(w(lang, 'ok')) + '</button></div></div>' : '';
    return '<div class="ekCtl"><div class="ekCtlTop"><h3 class="ekCtlTitle">' + esc(w(lang, 'title')) + ' <bdi class="ekTag" dir="ltr">' + esc(S.tag) + '</bdi></h3>' +
      '<span class="ekCtlLive"><i aria-hidden="true"></i><span>' + esc(w(lang, 'live')) + '</span></span></div>' +
      '<span class="ekCtlSub">' + esc(manual ? w(lang, 'nManual', { n: manual }) : w(lang, 'allAuto') + ' · ' + w(lang, 'allAutoSub')) + '</span>' +
      sections + ask + bar + '</div>';
  }

  /* ---- writes: B's DashboardData.writePoint; the reading FIN returns replaces the point's value until the next poll ---- */
  function redraw() { if (root.EKO && root.EKO.set) root.EKO.set({}); }
  function write(id, action, value) {
    var api = root.DashboardData;
    return api && api.writePoint ? api.writePoint(id, action, value) : Promise.resolve({ ok: false, error: 'no connection' });
  }
  function took(p, data) { if (data) ['currentValue', 'text', 'bool', 'control'].forEach(function (k) { if (data[k] !== undefined) p[k] = data[k]; }); }
  function send(list) {   // list: [{ id, value, prev }]
    S.busy = true; S.ask = null; redraw();
    var lang = S.lang, chain = Promise.resolve();
    list.forEach(function (x) {
      chain = chain.then(function () {
        var p = S.points[x.id]; if (!p) return;
        return write(x.id, 'set', x.value).then(function (res) {
          delete S.pending[x.id];
          if (!res || !res.ok) { S.result[x.id] = { tone: 'bad', text: res && res.status === 0 ? w(lang, 'noAnswer') : w(lang, 'notReason', { reason: res ? res.error : '' }) }; return; }
          took(p, res.data);
          S.result[x.id] = res.data && res.data.confirmed
            ? { tone: 'ok', text: w(lang, 'applied', { time: ltr(hhmm(Date.now())) }), undo: x.prev }
            : { tone: 'warn', text: w(lang, 'sendingNew', { value: ltr(label(p, x.value)), now: ltr(label(p, x.prev)) }), undo: x.prev };
        });
      });
    });
    return chain.then(function () { S.busy = false; redraw(); });
  }
  function apply() {
    var list = Object.keys(S.pending).map(function (id) { var p = S.points[id]; return { id: id, value: S.pending[id], prev: p ? current(p) : null }; });
    var stop = list.some(function (x) { var p = S.points[x.id]; return p && p.control.role === 'status' && x.value === false; });
    if (stop) { S.ask = list; redraw(); return Promise.resolve(); }   // turning a unit off asks first (askYes sends)
    return send(list);
  }

  var ACT = {
    step: function (b) {
      var p = S.points[b.getAttribute('data-pt')]; if (!p) return;
      var c = p.control, base = Object.prototype.hasOwnProperty.call(S.pending, p.id) ? S.pending[p.id] : current(p);
      var next = Math.round(((base == null ? c.min : base) + Number(b.getAttribute('data-v')) * c.step) / c.step) * c.step;
      next = Math.min(c.max, Math.max(c.min, +next.toFixed(dec(c.step))));
      if (next === current(p)) delete S.pending[p.id]; else S.pending[p.id] = next;
      delete S.result[p.id]; redraw();
    },
    choose: function (b) {
      var p = S.points[b.getAttribute('data-pt')]; if (!p) return;
      var v = JSON.parse(b.getAttribute('data-v'));
      if (v === current(p)) delete S.pending[p.id]; else S.pending[p.id] = v;
      delete S.result[p.id]; redraw();
    },
    cancel: function () { S.pending = {}; S.ask = null; redraw(); },
    apply: function () { return apply(); },
    askNo: function () { S.ask = null; redraw(); },
    askYes: function () { var list = S.ask; S.ask = null; return list ? send(list) : null; },
    undo: function (b) { var id = b.getAttribute('data-pt'), r = S.result[id], p = S.points[id]; if (!r || r.undo == null || !p) return; return send([{ id: id, value: r.undo, prev: current(p) }]); },
    release: function (b) {
      var id = b.getAttribute('data-pt'), p = S.points[id], lang = S.lang; if (!p) return;
      S.busy = true; redraw();
      return write(id, 'auto', null).then(function (res) {
        S.busy = false;
        if (res && res.ok) { took(p, res.data); S.result[id] = res.data && res.data.confirmed ? { tone: 'ok', text: w(lang, 'released', { time: ltr(hhmm(Date.now())), source: w(lang, 'source') }) } : { tone: 'warn', text: w(lang, 'notReleased') }; }
        else S.result[id] = { tone: 'bad', text: w(lang, 'notReason', { reason: res ? res.error : '' }) };
        redraw();
      });
    }
  };
  if (root && root.document) {
    root.document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ekctl]'); if (!b || b.disabled) return;
      var f = ACT[b.getAttribute('data-ekctl')]; if (f) f(b);
    }, { signal: root.EKO_DASHBOARD_LIFETIME });
    // Esc drops pending changes first (then the card's own Esc closes the panel)
    root.document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || (!Object.keys(S.pending).length && !S.ask)) return;
      e.stopPropagation(); S.pending = {}; S.ask = null; redraw();
    }, { capture: true, signal: root.EKO_DASHBOARD_LIFETIME });
  }

  return { html: html, ACT: ACT, state: function () { return S; }, current: current, label: label, WORDS: WORDS };
});
