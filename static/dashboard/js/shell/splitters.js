/* ============================================================================
   SPLITTERS (D51, rebuilt D58) — shell-level resize handles between panels.
   Built once; every panel inherits via the document in js/layouts/panels.js.
   - Affordance: a 1px divider carrying an ALWAYS-VISIBLE grip pill at
     mid-height (the modern pattern: VS Code / Figma / Linear); hover or focus
     brightens the pill and draws a 2px accent line; drag holds it.
   - Geometry: the handle sits on the panel's REAL rendered edge, every
     animation frame (rAF loop), so it glides with the panel's width
     transition instead of lagging behind it. Only the summary overlay
     (#ovp, which shrink-wraps its content) uses its declared width.
   - Drag: pointer capture attempted, window-level listeners regardless;
     the drag ends on pointerup, pointercancel, window blur, tab hide, or a
     move with no button held — a stuck accent line is impossible.
   - Below min-40px the drag snaps into the EXISTING collapse state; beyond
     max it resists; double-click resets to default; keyboard per the ARIA
     window-splitter pattern; widths persist per site + route.
   - No splitters below 768px (sheets take over — js/shell/sheets.js).
   ============================================================================ */
window.EKO_SPLIT = (function(){
  'use strict';
  let E = null, handles = {}, drag = null, loop = 0, wideBtns = {};

  const DOC = () => (window.EKO_LAYOUTS.panels || { splits: [] });
  const ROOT = () => window.DASHBOARD_ROOT || document.documentElement;
  const isRtl = () => ROOT().dir === 'rtl';
  const route = () => E.state.pageId || 'root';
  const site = () => (E.data && (E.data.siteId || (E.data.site && E.data.site.id))) || 'marsa';

  /* ---- EKO Ref 1.0 WP-BASE-02C (ticket A03): the right panel frame's width rules, ONLY with the new UI switch (data-ui="v2" on the
     dashboard container); with it off every function below behaves exactly as before.
     - one default per page type: 380, or 340 at the laptop density (the same window rule as css/tokens.css);
     - a width the operator drags is remembered per page TYPE (one key, not per site), capped at the default plus 40 percent;
     - Wide (65 % of the stage beside the rail) is never saved: it lasts in this tab for this page, and goes when the card that was made
       Wide closes, so the panel returns to the width it had;
     - a right panel's range: up to 65 % of the stage, the model keeping 35 % and at least 420 px;
     - on release the edge snaps to Standard, Half or Wide within 40 px. */
  const v2 = () => ROOT().getAttribute('data-ui') === 'v2';
  const COMPACT = '(min-width:1024px) and (max-width:1366px), (min-width:1024px) and (max-height:768px)';
  const compact = () => { try{ return matchMedia(COMPACT).matches; }catch(e){ return false; } };
  /* a page type with its own default (the Alarm Center: 440 at 1422 wide, WP-CORE-07A); ptype is read when called */
  const defOf = s => (v2() && s.defType && s.defType[ptype()]) || ((v2() && s.defCompact && compact()) ? s.defCompact : s.def);
  const capOf = s => Math.round(defOf(s) * 1.4);
  const ptype = () => { const r = route(); return (E.overviewId && r === E.overviewId()) ? 'overview' : r; };
  const WD = { en: { wide: 'Wide', wideOn: 'Make the panel wide', wideOff: 'Back to the standard width' },
               ar: { wide: 'عريض', wideOn: 'توسيع اللوحة', wideOff: 'العودة إلى العرض القياسي' } };
  const wd = k => (WD[(E && E.lang === 'ar') || isRtl() ? 'ar' : 'en'])[k];
  const ses = {};   /* this tab only: { key, w, wide } per split */
  const sesOf = s => { const o = ses[s.id]; if(o && o.key !== lsKey(s)){ delete ses[s.id]; return null; } return o || null; };

  const lsKey = s => v2() ? 'eko-sp:*:' + ptype() + ':' + s.id : 'eko-sp:' + site() + ':' + route() + ':' + s.id;
  const stored = s => { let v = NaN; try{ v = parseInt(localStorage.getItem(lsKey(s)) || '', 10); }catch(e){}
    return isNaN(v) ? null : (v2() ? Math.min(v, capOf(s)) : v); };
  const store = (s, w) => { try{ localStorage.setItem(lsKey(s), String(Math.round(v2() ? Math.min(w, capOf(s)) : w))); }catch(e){} };
  /* a width the operator set (drag, keyboard): kept in this tab as set, remembered capped for the page type */
  const opSet = (s, w) => { if(v2()){ ses[s.id] = { key: lsKey(s), w: Math.round(w) }; if(s.id === 'panel' && cw) cw.wide = false; } store(s, w); };

  function collapsed(s){ return !!(s.collapse && E.state[s.collapse]); }
  function setCollapsed(s, on, prevW){
    if(!s.collapse) return;
    if(on && prevW && !(v2() && sesOf(s) && sesOf(s).wide)) store(s, prevW);
    if(on) unapply(s);
    E.state[s.collapse] = on;
    try{ localStorage.setItem(s.lsKey, on ? 'min' : 'full'); }catch(e){}
    E.set({});
  }
  const navW = () => { const n = document.getElementById('ekonav'); return n && n.offsetWidth ? n.offsetWidth : 0; };
  /* A03: a right panel goes to 65 % of the stage beside the rail; the model keeps 35 % and at least 420 px */
  function maxEnd(s){ const W = window.innerWidth - navW(), free = Math.max(Math.round(W * 0.35), 420);
    return Math.max(s.min, Math.min(Math.round(W * 0.65), W - free)); }
  const wideOf = s => Math.max(s.min, Math.min(maxFor(s, target(s)), Math.round((window.innerWidth - navW()) * 0.65)));
  function centerOf(s, el){
    if(!el || !el.parentElement) return null;
    const sibs = [...el.parentElement.children].filter(c => c !== el);
    const named = s.centerAt && sibs.find(c => c.matches(s.centerAt));
    if(named) return named;
    let center = null;
    sibs.forEach(c => { if(!center || c.clientWidth > center.clientWidth) center = c; });
    return center;
  }
  /* how much of the centre must stay visible: up to the end of its centerFloorAt column */
  function centerFloor(s, center){
    const col = s.centerFloorAt && center && center.querySelector(s.centerFloorAt);
    if(!col || !col.offsetWidth) return null;
    const c = center.getBoundingClientRect(), r = col.getBoundingClientRect(), sc = col.closest('.dgscroll'), x = sc ? sc.scrollLeft : 0;
    return Math.ceil((isRtl() ? c.right - r.right - x : r.left - c.left + x) + r.width);
  }
  function rangeOf(s, el){
    const center = centerOf(s, el), floor = s.minFloor != null ? centerFloor(s, center) : null;
    if(floor == null) return null;
    const both = el.getBoundingClientRect().width + center.clientWidth;
    const lo = both - (s.centerMin || DOC().centerMin || 360) >= s.min ? s.min : s.minFloor;
    return [lo, Math.max(lo, both - floor)];
  }
  const minFor = (s, el) => { const r = rangeOf(s, el); return r ? r[0] : s.min; };
  /* a panel beside a minFloor split may grow only until that split and its centre reach their floors */
  function roomBeside(el){
    for(const t of DOC().splits){
      if(t.minFloor == null || t.enabled === false || !el || !el.parentElement) continue;
      const m = [...el.parentElement.children].find(c => c !== el && c.matches(t.target));
      const center = m && centerOf(t, m), floor = center ? centerFloor(t, center) : null;
      if(floor != null) return el.getBoundingClientRect().width + center.clientWidth - floor + (collapsed(t) ? 0 : m.getBoundingClientRect().width - t.minFloor);
    }
    return Infinity;
  }
  function maxFor(s, el){
    if(v2() && s.side === 'end') return Math.max(s.min, Math.min(maxEnd(s), roomBeside(el)));
    const range = rangeOf(s, el);
    if(range) return range[1];
    /* the centre always absorbs the remainder; growth is capped by how much
       the WIDEST sibling (the centre) can give before hitting centerMin */
    const centerMin = s.centerMin || DOC().centerMin || 360;
    let room = window.innerWidth - centerMin - 80;
    if(el && el.parentElement){
      const center = centerOf(s, el);
      if(center && center.clientWidth > 0)
        room = el.getBoundingClientRect().width + center.clientWidth - centerMin;
    }
    if(s.side === 'end') room = Math.min(room, roomBeside(el));
    return Math.max(s.min, Math.min(s.max, room));
  }
  function widthOf(s){
    const el = target(s);
    if(!v2()){ const v = stored(s), w = v != null ? v : s.def; return rangeOf(s, el) ? Math.max(minFor(s, el), Math.min(w, maxFor(s, el))) : w; }
    const o = sesOf(s), v = o ? (o.wide ? wideOf(s) : o.w) : stored(s);
    return Math.max(minFor(s, el), Math.min(v != null ? v : defOf(s), maxFor(s, el)));
  }
  /* A03: Standard and Wide. Wide is never saved; pressed again it goes back to the remembered width (the default when none) */
  function toggleWide(s){
    if(collapsed(s)){ setCollapsed(s, false); return; }
    const o = sesOf(s), w = widthOf(s);
    if(o && o.wide){ delete ses[s.id]; }
    else if(Math.abs(w - wideOf(s)) <= 12){ opSet(s, defOf(s)); }
    else { if(s.id === 'panel' && cw) cw.wide = true; ses[s.id] = { key: lsKey(s), w: wideOf(s), wide: true }; }
    apply(s, widthOf(s)); syncAria(s); syncWide(); E.set({});
  }
  /* A03: Wide belongs to the card that was widened. The card (#assetpanel) shares the Overview panel's split; when a card made Wide closes
     (its close button, Esc, another page) the Wide width goes, so the panel returns to the width it had before the card. A width dragged while
     the card is open is the operator's and stays */
  let cw = null;
  const cardOpen = () => { const a = document.getElementById('assetpanel'); return !!(a && a.isConnected && a.getBoundingClientRect().width > 0); };
  function cardWatch(s){
    if(s.id !== 'panel') return;
    const open = cardOpen();
    if(open && !cw){ cw = { wide: false }; return; }
    if(open || !cw) return;
    const c = cw; cw = null;
    if(c.wide){ const o = ses[s.id]; if(o && o.wide) delete ses[s.id]; }
  }
  /* A03: the Wide button, just before the panel's collapse or close control (wideAt in panels.js) */
  function syncWide(){
    DOC().splits.forEach(s => {
      if(s.side !== 'end' || s.enabled === false || !s.wideAt) return;
      const b0 = wideBtns[s.id], el = target(s), anchor = el && el.querySelector(s.wideAt);
      if(!v2() || !anchor || collapsed(s) || window.innerWidth < 768 || el.getBoundingClientRect().width < 1){ if(b0 && b0.isConnected) b0.remove(); return; }
      let b = b0;
      if(!b){ b = document.createElement('button'); b.type = 'button'; b.className = 'spwide tipU'; b.dataset.split = s.id;
        b.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M2.5 8h11" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span></span>';
        b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); toggleWide(s); });
        wideBtns[s.id] = b; }
      if(b.nextElementSibling !== anchor) anchor.parentElement.insertBefore(b, anchor);
      const on = !!(sesOf(s) && sesOf(s).wide), lbl = wd(on ? 'wideOff' : 'wideOn');
      b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', lbl); b.dataset.tip = lbl;
      const sp = b.querySelector('span'); if(sp.textContent !== wd('wide')) sp.textContent = wd('wide');
    });
  }
  /* A03: the free model area: the model viewport (#vpmain) less the summary column and every right panel shown, in window px. The marker
     popup and the Show in model card are placed inside it. null when no model viewport is shown */
  function freeArea(){
    const v = document.getElementById('vpmain'); if(!v || !v.isConnected) return null;
    const r = v.getBoundingClientRect(); if(r.width < 1 || r.height < 1) return null;
    let a0 = r.left, a1 = r.right; const rtl = isRtl();
    const shownEl = el => { if(!el || !el.isConnected) return null; const q = el.getBoundingClientRect(); const cs = getComputedStyle(el); return (q.width < 1 || cs.display === 'none' || cs.visibility === 'hidden') ? null : q; };
    const ov = shownEl(document.getElementById('ovp')); if(ov && !(E && E.state && E.state.ovpMin)){ if(rtl) a1 = Math.min(a1, ov.left); else a0 = Math.max(a0, ov.right); }
    ['modpanel', 'assetpanel'].forEach(id => { const q = shownEl(document.getElementById(id)); if(!q || q.right <= r.left || q.left >= r.right) return;
      if(rtl) a0 = Math.max(a0, Math.min(q.right, r.right)); else a1 = Math.min(a1, Math.max(q.left, r.left)); });
    return a1 - a0 > 0 ? { left: a0, right: a1, top: r.top, bottom: r.bottom, width: a1 - a0, height: r.height } : null;
  }
  function apply(s, w){ (window.DASHBOARD_ROOT||document.documentElement).style.setProperty(s.varName, Math.round(w) + 'px'); }
  function unapply(s){ (window.DASHBOARD_ROOT||document.documentElement).style.removeProperty(s.varName); }
  function target(s){
    const els = document.querySelectorAll(s.target);
    for(const el of els){ if(el.getBoundingClientRect().width > 0 || collapsed(s)) return el; }
    return els[0] || null;
  }

  function ensureHandle(s){
    if(handles[s.id]) return handles[s.id];
    const h = document.createElement('div');
    h.className = 'sphandle';
    h.tabIndex = 0;
    h.setAttribute('role', 'separator');
    h.setAttribute('aria-orientation', 'vertical');
    h.dataset.split = s.id;
    h.innerHTML = '<span class="spgrip" aria-hidden="true"></span>';
    (window.DASHBOARD_ROOT || document.body).appendChild(h);
    h.addEventListener('pointerdown', ev => startDrag(s, h, ev));
    h.addEventListener('dblclick', () => { if(v2() && s.side === 'end' && !collapsed(s)){ toggleWide(s); return; }
      opSet(s, defOf(s)); apply(s, defOf(s));
      if(collapsed(s)) setCollapsed(s, false); else E.set({}); });
    h.addEventListener('keydown', ev => keys(s, ev));
    handles[s.id] = h;
    return h;
  }

  function keys(s, ev){
    const step = ev.shiftKey ? 64 : 16;
    let w = collapsed(s) ? 0 : widthOf(s);
    const el = target(s);
    const mx = maxFor(s, el);
    if(ev.key === 'ArrowLeft' || ev.key === 'ArrowRight'){
      ev.preventDefault();
      const dir = ((ev.key === 'ArrowRight') !== isRtl()) === (s.side === 'start') ? 1 : -1;
      if(collapsed(s)){ if(dir > 0) setCollapsed(s, false); return; }
      w = Math.max(minFor(s, el), Math.min(mx, w + dir * step));
      opSet(s, w); apply(s, w); syncAria(s); E.set({});
    } else if(ev.key === 'Home'){ ev.preventDefault();
      if(s.collapse) setCollapsed(s, true, widthOf(s));
    } else if(ev.key === 'End'){ ev.preventDefault();
      if(collapsed(s)) setCollapsed(s, false);
      opSet(s, mx); apply(s, mx); syncAria(s); E.set({});
    } else if(ev.key === 'Enter'){ ev.preventDefault();
      if(s.collapse) setCollapsed(s, !collapsed(s), collapsed(s) ? null : widthOf(s));
    }
  }

  /* ------------------------------- drag ----------------------------------- */
  function startDrag(s, h, ev){
    if(window.innerWidth < 768 || (ev.button != null && ev.button !== 0)) return;
    ev.preventDefault();
    try{ h.setPointerCapture(ev.pointerId); }catch(e){}
    const startW = collapsed(s) ? 0 : widthOf(s);
    drag = { s, h, startX: ev.clientX, startW, raf: 0, lastW: startW, lastRaw: startW };
    kick();
    document.body.classList.add('spdrag');
    h.classList.add('spactive');
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    window.addEventListener('blur', endDrag);
    document.addEventListener('visibilitychange', endDrag);
  }
  function step(){
    if(!drag) return;
    const { s, lastRaw } = drag;
    const el = target(s);
    const mx = maxFor(s, el);
    /* D59: the drag NEVER closes the panel — it clamps at min (and max);
       collapse is only the chevron (or Home/Enter on the keyboard). Dragging
       a collapsed rail outward still re-opens it. */
    const mn = minFor(s, el);
    if(collapsed(s) && lastRaw > mn / 2) setCollapsed(s, false);
    if(collapsed(s)) return;
    const w = Math.max(mn, Math.min(mx, lastRaw));
    drag.lastW = w;
    apply(s, w);
    syncAria(s);
  }
  function onMove(ev){
    if(!drag) return;
    if(ev.buttons === 0){ endDrag(ev); return; }         /* button released elsewhere */
    const sign = (drag.s.side === 'start') !== isRtl() ? 1 : -1;
    drag.lastRaw = drag.startW + sign * (ev.clientX - drag.startX);
    /* pointermove is already delivered at frame rate (coalesced); applying
       synchronously keeps the panel 1:1 with the pointer, no throttle lag */
    step();
  }
  function endDrag(ev){
    if(!drag) return;
    if(ev && ev.type === 'visibilitychange' && !document.hidden) return;
    step();
    const { s, h, lastW } = drag;
    try{ if(ev && ev.pointerId != null) h.releasePointerCapture(ev.pointerId); }catch(e){}
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    window.removeEventListener('blur', endDrag);
    document.removeEventListener('visibilitychange', endDrag);
    h.classList.remove('spactive');
    document.body.classList.remove('spdrag');
    let to = lastW;
    if(v2() && s.side === 'end' && !collapsed(s)){   /* A03: within 40 px of Standard, Half or Wide the edge snaps there */
      const W = window.innerWidth - navW(), mx = maxFor(s, target(s)), pts = [defOf(s), Math.round(W * 0.5), Math.min(mx, Math.round(W * 0.65))];
      let best = 41; pts.forEach(v => { const d = Math.abs(v - lastW); if(d <= 40 && d < best){ best = d; to = v; } });
      apply(s, to);
    }
    if(!collapsed(s)) opSet(s, to);
    drag = null;
    E.set({});                      /* settle: charts re-render to final size */
  }

  /* ---------------------------- geometry ---------------------------------- */
  function syncAria(s){
    const h = handles[s.id];
    if(!h) return;
    const el = target(s);
    h.setAttribute('aria-valuemin', Math.round(minFor(s, el)));
    h.setAttribute('aria-valuemax', Math.round(maxFor(s, el)));
    h.setAttribute('aria-valuenow', collapsed(s) ? 0 : Math.round(widthOf(s)));
    h.setAttribute('aria-label', E.t(s.labelKey));
  }
  /* writes a handle's geometry only when it differs; true when it changed */
  function place(h, display, transform, height){
    const g = display === 'none' ? 'none' : transform + '|' + height;
    if(h._g === g) return false;
    h._g = g;
    h.style.display = display;
    if(display !== 'none'){ h.style.transform = transform; h.style.height = height; }
    return true;
  }
  function position(s){
    const h = handles[s.id];
    const el = target(s);
    if(!el || window.innerWidth < 768 || (s.hideWhen && E.state[s.hideWhen])) return h ? place(h, 'none') : false;
    const r = el.getBoundingClientRect();
    if(r.height < 40 || r.width < 1) return place(h, 'none');
    /* a width the CSS pins (the Studio's laptop band caps the asset panel at its minimum) has nothing to drag: no dead handle */
    const cap = parseFloat(getComputedStyle(el).maxWidth);
    if(!collapsed(s) && cap <= s.min) return place(h, 'none');
    /* the REAL rendered edge (so the handle glides with the width
       transition); the summary overlay shrink-wraps, so it alone uses its
       declared width from its start edge */
    const startSide = (s.side === 'start') !== isRtl();
    let boundaryX;
    if(s.overlay && !collapsed(s)) boundaryX = startSide ? r.left + widthOf(s) : r.right - widthOf(s);
    else boundaryX = startSide ? r.right : r.left;
    return place(h, 'block', 'translate(' + (boundaryX - 7).toFixed(1) + 'px,' + r.top.toFixed(1) + 'px)', r.height.toFixed(1) + 'px');
  }
  /* handles follow their panels every frame only while something moves: a drag, a width transition, a resize */
  let until = 0;
  function kick(ms){
    until = Math.max(until, performance.now() + (ms || 700));
    if(!loop) loop = requestAnimationFrame(frame);
  }
  function frame(){
    let moved = false;
    if(E && window.innerWidth >= 768) DOC().splits.forEach(s => { if(s.enabled !== false && position(s)) moved = true; });
    if(moved) until = Math.max(until, performance.now() + 200);
    loop = drag || performance.now() < until ? requestAnimationFrame(frame) : 0;
  }

  /* state → vars/attributes; the rAF loop only moves handles */
  function sync(reason){
    if(!E) return;
    if(window.innerWidth < 768){
      Object.values(handles).forEach(h => place(h, 'none'));
      DOC().splits.forEach(unapply);
      return;
    }
    let moved = false;
    DOC().splits.forEach(s => {
      if(v2() && !drag) cardWatch(s);   /* A03 */
      if(s.enabled === false){
        /* no handle → no drag width: the panel uses its CSS default, and any
           width a handle once saved is forgotten (a saved 90px nav with no
           way to drag it back looked like a broken rail — D59b) */
        if(handles[s.id]) place(handles[s.id], 'none');
        unapply(s);
        try{ localStorage.removeItem(lsKey(s)); }catch(e){}
        return;
      }
      const el = target(s);
      const h = ensureHandle(s);
      h.setAttribute('aria-label', E.t(s.labelKey));
      if(!el){ place(h, 'none'); return; }
      /* D59 fix: never re-apply the STORED width while this split is being
         dragged — that re-application every tick was the visible snap-back */
      if(drag && drag.s === s){ /* live width owns the var */ }
      else if(collapsed(s)) unapply(s); else apply(s, widthOf(s));
      if(s.compactBelow){
        const w = collapsed(s) ? 0 : widthOf(s);
        el.toggleAttribute('data-compact', w > 0 && w < s.compactBelow);
      }
      syncAria(s);
      if(position(s)) moved = true;
    });
    if(moved || reason !== 'tick') kick();
    if(!drag) syncWide();   /* A03: present only with the switch on, removed otherwise */
    const reg = document.querySelector('.regwrap');
    if(reg) reg.toggleAttribute('data-compact', reg.getBoundingClientRect().width < 560);
  }

  function resetAll(){
    const pre = (window.EKO_STORAGE_NS ? window.EKO_STORAGE_NS + ':' : '') + 'eko-sp:';   /* this project's panel widths (overlay-boot.js) */
    Object.keys(localStorage).filter(k => k.indexOf(pre) === 0)
      .forEach(k => localStorage.removeItem(k));
    DOC().splits.forEach(s => {
      (window.DASHBOARD_ROOT||document.documentElement).style.removeProperty(s.varName);
      if(s.collapse && E.state[s.collapse]){
        E.state[s.collapse] = false;
        try{ localStorage.setItem(s.lsKey, 'full'); }catch(e){}
      }
    });
    E.set({});
  }

  function init(app){
    E = app;
    sync();
    setInterval(() => sync('tick'), 300);            /* state/vars/compact (cheap) */
    window.addEventListener('resize', () => sync());
  }
  function stop(){
    if(loop){ cancelAnimationFrame(loop); loop = 0; }
    Object.keys(handles).forEach(function (id) { handles[id].remove(); delete handles[id]; });
    E = null;
  }

  return { init, stop, sync, resetAll, freeArea, toggleWide: id => { const s = DOC().splits.find(q => q.id === id); if(s) toggleWide(s); } };
})();
