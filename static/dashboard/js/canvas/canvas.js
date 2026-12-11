/* ============================================================================
   K38a: THE WIDGET CANVAS (EKO_K38a_Widget_Canvas_Pilot_One_Page.md; the rules
   are in docs/specs/canvas/canvas-spec.md). A page becomes a canvas of widgets:
   a prebuilt default layout per role, Customise to add, remove, move and resize,
   widgets snap to a grid and a row never keeps an empty gap, the layout is kept
   per user, per site and per page.

   Nothing in this file is page specific. A page switches the canvas on with
     EKO_CANVAS.register({ pageId, sites, version, cats, widgets, defaults, head, headline, actions })
   and its renderer returns EKO_CANVAS.page(E, pageId) while EKO_CANVAS.on(E, pageId).
   The pilot page is registered by js/canvas/power-widgets.js.

   How it sits in the shell (js/shell/morph.js): the page string holds the head
   row and one empty host, <div id="cvhost-<page>" data-morph="keep">. The shell
   morphs the head; the host is left alone once it is live (data-live="1"), so a
   drag is never fought by a re-render. After every render the shell calls
   EKO_CANVAS.after(E), which mounts the grid or morphs each widget body on its own.

   The grid library (assets/vendor/gridstack, MIT) does the drag, the resize, the
   touch support and the placing. This file does the rest: the fill-the-row rule
   (LAYOUT below, pure functions on lists of { id, x, y, w, h }), the save and
   load, the migration, the breakpoints (12, 6 and 1 column), the phone list, the
   keyboard, the announcements and the library drawer.

   Viewers save personal layouts in localStorage, eko-canvas:<project>:<persona>:<page>.
   Studio saves the role default through the project host.
   ============================================================================ */
window.EKO_CANVAS = (function(){
  'use strict';
  const SCHEMA = 1, STORE_V = 2, MAXV = 10, PREFIX = 'eko-canvas', GAP = 10, ROW = { normal: 38, compact: 36 };   /* K38c: 36 px rows on the laptop, so every role's default (a tile row of 4 rows and a card row of 5) fits 1280 x 665 without scrolling (CV-07); SCHEMA is a layout's, STORE_V the store's (named layouts, D-39) */   /* the gap of the page's own card rows (css/components.css, .pwhero and .pg39: 10px); a row is 38 px, 34 px at the laptop density */
  const PAGES = {};
  const C = () => window.EKO_C;
  const lifetime = window.EKO_DASHBOARD_LIFETIME;
  /* Studio port (A15): this dashboard has no siteOf(E) or compactOf(). The canvas runs where the new design is on
     (data-ui="v2" on the dashboard root, which B's setup gives the Medical site); the density is A01's compact rule (tokens.css). */
  const siteOf = () => 'medical';   /* client, 3 Dec: the editable pages are Core, every project has them */
  const compactOf = () => { try{ return window.matchMedia('(min-width:1024px) and (max-width:1366px), (min-width:1024px) and (max-height:768px)').matches; }catch(e){ return false; } };
  const esc = s => C().esc(s);
  const icon = (n, s) => C().icon(n, s || 16);
  const ls = {
    get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } },
    set(k, v){ try{ localStorage.setItem(k, v); return true; }catch(e){ return false; } },
    del(k){ try{ localStorage.removeItem(k); }catch(e){} }
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* the breakpoints, by the window's width: 12 columns from 1180 px, 6 from 768 px, 1 under it */
  const colsFor = w => w >= 1180 ? 12 : w >= 768 ? 6 : 1;
  const GRIP = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><g fill="currentColor"><circle cx="4.5" cy="2.5" r="1.3"/><circle cx="9.5" cy="2.5" r="1.3"/><circle cx="4.5" cy="7" r="1.3"/><circle cx="9.5" cy="7" r="1.3"/><circle cx="4.5" cy="11.5" r="1.3"/><circle cx="9.5" cy="11.5" r="1.3"/></g></svg>';

  /* ==========================================================================
     LAYOUT: pure functions. A layout is a list of { id, x, y, w, h } on n columns
     (x from the start edge, so Arabic mirrors by drawing alone). defs maps a
     widget id to its definition (size, min, max). Nothing here reads the page.
     ========================================================================== */
  const byYX = (a, b) => a.y - b.y || a.x - b.x;
  const copy = l => (l || []).map(i => ({ id: i.id, x: i.x | 0, y: i.y | 0, w: i.w | 0, h: i.h | 0 }));
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const bottomOf = l => l.reduce((m, o) => Math.max(m, o.y + o.h), 0);
  /* a widget's limits on n columns. The definition states them for 12 columns; on 6 columns the widths are halved and
     nothing is narrower than 2 columns (a third of a tablet's width) */
  function lim(defs, id, n){
    const d = (defs || {})[id] || {}, mn = d.min || {}, mx = d.max || {};
    const minW = n === 12 ? (mn.w || 2) : Math.max(2, Math.ceil((mn.w || 2) / 2));
    const maxW = n === 12 ? (mx.w || 12) : Math.max(minW, Math.ceil((mx.w || 12) / 2));
    return { minW: Math.min(minW, n), maxW: Math.min(maxW, n), minH: mn.h || 2, maxH: mx.h || 24 };
  }
  function pref(defs, id, n){
    const d = (defs || {})[id] || {}, s = d.size || {}, l = lim(defs, id, n);
    return { w: clamp(n === 12 ? (s.w || 3) : Math.ceil((s.w || 3) / 2), l.minW, l.maxW), h: clamp(s.h || 4, l.minH, l.maxH) };
  }
  /* step 1, no floating: in reading order each widget is pushed below whatever it overlaps, then slides up until it rests
     on the grid's top or on another widget */
  function settle(rem, placed){
    rem.sort(byYX);
    const done = placed.slice();
    rem.forEach(i => {
      for(;;){ const hs = done.filter(s => hit(i, s)); if(!hs.length) break; i.y = Math.max.apply(null, hs.map(s => s.y + s.h)); }
      while(i.y > 0 && !done.some(s => hit({ x: i.x, y: i.y - 1, w: i.w, h: i.h }, s))) i.y--;
      done.push(i);
    });
    rem.sort(byYX);
  }
  /* the runs of free columns on the line `top`: the columns no placed widget crosses */
  function runs(placed, top, n){
    const blocked = new Array(n).fill(false);
    placed.forEach(p => { if(p.y <= top && top < p.y + p.h) for(let c = p.x; c < p.x + p.w; c++) blocked[c] = true; });
    const out = []; let c = 0;
    while(c < n){ if(blocked[c]){ c++; continue; } let e = c; while(e < n && !blocked[e]) e++; out.push([c, e]); c = e; }
    return out;
  }
  /* Fill spare columns with widgets that grow to fit, then pack the row from its start. */
  function fillRow(mem, a, b, n, defs, pin){
    let free = (b - a) - mem.reduce((s, i) => s + i.w, 0);
    while(free > 0){
      const can = mem.filter(i => defs?.[i.id]?.fillWidth !== false && i.w < lim(defs, i.id, n).maxW); if(!can.length) break;
      const pool = can.some(i => i.id !== pin) ? can.filter(i => i.id !== pin) : can;
      pool.reduce((m, i) => i.w < m.w ? i : m).w++; free--;
    }
    let x = a; mem.forEach(i => { i.x = x; x += i.w; });
  }
  /* normalise(layout, n, defs, pin) settles the widgets and packs each row:
       1 every widget is clamped to its minimum and maximum, then settled (no floating);
       2 the rows are taken from the top. A row is the widgets that start on the same line, inside one run of free columns.
         While the row is short of its run, one spare column at a time goes to the narrowest widget in the row that is
         under its maximum (the first one from the start edge when two are equal; the widget the user has just resized,
         `pin`, is passed over while another can take the column). The row is then laid out edge to edge from the start;
       3 after each row the rest is settled again, since a wider widget can push what was under it;
       4 a hole left under a widget (beside a taller neighbour) is closed by making the widget above it taller, up to
         its maximum height.
     Widgets with fillWidth disabled keep their width when there is space left in the row. */
  function normalise(items, n, defs, pin){
    let rem = copy(items);
    const placed = [];
    rem.forEach(i => { const l = lim(defs, i.id, n); i.w = clamp(i.w, l.minW, l.maxW); i.h = clamp(i.h, l.minH, l.maxH); i.x = clamp(i.x, 0, n - i.w); i.y = Math.max(0, i.y); });
    let guard = 0;
    while(rem.length && guard++ < 400){
      settle(rem, placed);
      const top = rem[0].y, row = rem.filter(i => i.y === top);
      runs(placed, top, n).forEach(r => {
        const mem = row.filter(i => i.x >= r[0] && i.x < r[1]); if(!mem.length) return;
        fillRow(mem, r[0], r[1], n, defs, pin);
        /* K38c: the row keeps one height (the pinned widget's when the user has just resized it, else the tallest), each widget
           within its own limits, so the rows under it start on one line and no stair of holes forms (found by the random run) */
        const pm = mem.find(i => i.id === pin), H = pm ? pm.h : Math.max.apply(null, mem.map(i => i.h));
        mem.forEach(i => { const l = lim(defs, i.id, n); i.h = clamp(H, l.minH, l.maxH); });
      });
      row.forEach(i => placed.push(i));
      rem = rem.filter(i => row.indexOf(i) < 0);
    }
    settle(placed, []);
    let grown = true, g2 = 0;
    while(grown && g2++ < 60){
      grown = false;
      placed.sort(byYX).forEach(i => {
        const l = lim(defs, i.id, n);
        while(i.h < l.maxH && i.y + i.h < bottomOf(placed) && !placed.some(o => o !== i && hit({ x: i.x, y: i.y + i.h, w: i.w, h: 1 }, o))){ i.h++; grown = true; }
      });
    }
    return placed.sort(byYX);
  }
  /* the row a widget sits in: the widgets that start on its line inside its run of free columns */
  function rowOf(items, p, n){
    const r = runs(items.filter(i => i.y < p.y), p.y, n).find(q => p.x >= q[0] && p.x < q[1]) || [0, n];
    return { a: r[0], b: r[1], mem: items.filter(i => i.y === p.y && i.x >= r[0] && i.x < r[1]).sort(byYX) };
  }
  /* a resize by the user, to w by h. Width: the columns come from the row's other widgets (the nearest one after it first,
     then the others after it, then the ones before it), each down to its minimum; what the row cannot give is not taken.
     Height: the widgets of the row that had the same height follow, so the row keeps one height. Then normalise, the
     resized widget pinned */
  function resize(items, id, w, h, n, defs){
    const l0 = copy(items), p = l0.find(i => i.id === id); if(!p) return l0;
    const lp = lim(defs, id, n); w = clamp(w, lp.minW, lp.maxW); h = clamp(h, lp.minH, lp.maxH);
    const R = rowOf(l0, p, n), mates = R.mem.filter(i => i !== p), oldH = p.h;
    if(h !== oldH) mates.forEach(i => { if(i.h === oldH){ const l = lim(defs, i.id, n); i.h = clamp(h, l.minH, l.maxH); } });
    p.h = h;
    if(w > p.w){
      let need = w - p.w - ((R.b - R.a) - R.mem.reduce((s, i) => s + i.w, 0));
      const k = R.mem.indexOf(p), order = R.mem.slice(k + 1).concat(R.mem.slice(0, k).reverse());
      order.forEach(i => { const l = lim(defs, i.id, n); while(need > 0 && i.w > l.minW){ i.w--; need--; } });
      p.w = w - Math.max(0, need);
    } else p.w = w;
    fillRow(R.mem, R.a, R.b, n, defs, id);   /* a narrower widget: its row takes the columns before anything from below can */
    return normalise(l0, n, defs, id);
  }
  /* the widget in the cell next to a widget, in a direction (start, end, up, down) */
  function neighbour(items, id, dir){
    const p = items.find(i => i.id === id); if(!p) return null;
    const c = dir === 'start' ? [p.x - 1, p.y] : dir === 'end' ? [p.x + p.w, p.y] : dir === 'up' ? [p.x, p.y - 1] : [p.x, p.y + p.h];
    return items.find(o => o !== p && c[0] >= o.x && c[0] < o.x + o.w && c[1] >= o.y && c[1] < o.y + o.h) || null;
  }
  /* Fit a widget into another row, taking columns from the widest widgets first. */
  function joinRow(items, p, target, side, n, defs, split = false){
    const destination = rowOf(items, target, n), source = rowOf(items, p, n);
    if(destination.mem.includes(p)) return null;
    const limits = lim(defs, p.id, n);
    const space = destination.b - destination.a;
    const available = space - destination.mem.reduce((sum, item) => sum + lim(defs, item.id, n).minW, 0);
    const height = clamp(target.h, limits.minH, limits.maxH);
    if(available < limits.minW || (!split && (height !== target.h || !destination.mem.every(i => i.h === target.h)))) return null;
    const desired = split ? Math.max(limits.minW, Math.min(p.w, Math.ceil(space / 2))) : pref(defs, p.id, n).w;
    const width = Math.min(desired, available);
    let excess = destination.mem.reduce((sum, item) => sum + item.w, width) - space;
    while(excess > 0){
      const resizable = destination.mem.filter(item => item.w > lim(defs, item.id, n).minW);
      resizable.reduce((widest, item) => item.w >= widest.w ? item : widest).w--;
      excess--;
    }
    fillRow(source.mem.filter(item => item !== p), source.a, source.b, n, defs);
    const row = destination.mem.slice();
    row.splice(row.indexOf(target) + (side === 'end' ? 1 : 0), 0, p);
    p.y = target.y; p.h = height; p.w = width;
    let x = destination.a;
    row.forEach(item => { item.x = x; x += item.w; });
    return normalise(items, n, defs);
  }
  /* a move by the keyboard. start and end: the widget changes places with its neighbour in the row, both keep their sizes.
     up and down: the widget joins the row above or below, after the widget that was directly above or below it, at that
     row's height; the row makes room (its widest widgets first, each down to its minimum). When the row cannot make room,
     the widget becomes a row of its own between the two rows, and on the next press the two rows change places.
     Returns null when there is nowhere to go */
  function move(items, id, dir, n, defs){
    const l0 = copy(items), p = l0.find(i => i.id === id); if(!p) return null;
    const o = neighbour(l0, id, dir);
    if(dir === 'start' || dir === 'end'){
      if(!o) return null;
      if(dir === 'start'){ p.x = o.x; o.x = p.x + p.w; } else { o.x = p.x; p.x = o.x + o.w; }
      return normalise(l0, n, defs);
    }
    const R = rowOf(l0, p, n), alone = R.mem.length === 1;
    const leave = () => { const m = R.mem.filter(i => i !== p); if(m.length) fillRow(m, R.a, R.b, n, defs); };   /* the row it leaves fills at once, before anything from below can move up */
    const ownRow = top => { leave(); l0.forEach(i => { if(i !== p && i.y >= top) i.y += p.h; }); p.y = top; p.x = 0; p.w = n; };
    if(!o){
      if(alone) return null;
      ownRow(dir === 'up' ? p.y : Math.max.apply(null, R.mem.map(i => i.y + i.h)));
      return normalise(l0, n, defs);
    }
    const split = defs?.[id]?.fillWidth === false && defs?.[o.id]?.fillWidth === false;
    const joined = joinRow(l0, p, o, 'end', n, defs, split);
    if(joined) return joined;
    if(alone) ownRow(dir === 'up' ? o.y : o.y + o.h);
    else ownRow(dir === 'up' ? p.y : Math.max.apply(null, R.mem.map(i => i.y + i.h)));
    return normalise(l0, n, defs);
  }
  /* a widget added. Best fit: the lowest row whose widgets have the new widget's height and can give it its full default
     width (its widest widgets first, each down to its minimum) takes it at its end; otherwise it starts a new row at the bottom.
     atEnd: always a new row at the bottom (the migration rule: new widgets go to the end) */
  function add(items, id, n, defs, atEnd){
    const l0 = copy(items); if(l0.some(i => i.id === id)) return l0;
    const P = pref(defs, id, n);
    if(!atEnd){
      const tops = l0.map(i => i.y).filter((v, k, a) => a.indexOf(v) === k).sort((a, b) => b - a);
      for(let t = 0; t < tops.length; t++){
        const top = tops[t], rs = runs(l0.filter(i => i.y < top), top, n).reverse();
        for(let k = 0; k < rs.length; k++){
          const a = rs[k][0], b = rs[k][1], mem = l0.filter(i => i.y === top && i.x >= a && i.x < b).sort(byYX);
          if(!mem.length || !mem.every(i => i.h === P.h)) continue;
          const mins = mem.reduce((s, i) => s + lim(defs, i.id, n).minW, 0); if(mins + P.w > b - a) continue;
          const w = P.w;
          let need = mem.reduce((s, i) => s + i.w, 0) + w - (b - a);
          while(need > 0){ const can = mem.filter(i => i.w > lim(defs, i.id, n).minW); if(!can.length) break; can.reduce((m, i) => i.w >= m.w ? i : m).w--; need--; }
          const it = { id, x: 0, y: top, w, h: P.h }; let x = a;
          mem.concat([it]).forEach(i => { i.x = x; x += i.w; });
          l0.push(it); return normalise(l0, n, defs);
        }
      }
    }
    l0.push({ id, x: 0, y: bottomOf(l0), w: P.w, h: P.h });
    return normalise(l0, n, defs);
  }
  /* a widget removed: the widgets of its row widen to fill the row ("if I turn this off, those expand"), before anything from
     below can move up into its place; a widget that was alone in its row leaves no row, and the rows under it move up */
  function remove(items, id, n, defs){
    const l0 = copy(items), p = l0.find(i => i.id === id); if(!p) return normalise(l0, n, defs);
    const R = rowOf(l0, p, n), rest = l0.filter(i => i !== p), mem = R.mem.filter(i => i !== p);
    if(mem.length) fillRow(mem, R.a, R.b, n, defs);
    return normalise(rest, n, defs);
  }
  /* a layout for another column count. To fewer columns: row by row, each width divided and rounded up; a row that no longer
     fits one line is shared evenly between as many lines as it needs. To more columns: places and widths multiplied. Then normalise */
  function derive(items, from, to, defs){
    const src = copy(items).sort(byYX);
    if(from === to) return normalise(src, to, defs);
    if(to > from){ const k = to / from; src.forEach(i => { i.x *= k; i.w *= k; }); return normalise(src, to, defs); }
    /* each row of the source becomes one or more lines: as many as its widths need, with its widgets shared evenly between them */
    const k = from / to, out = [], tops = src.map(i => i.y).filter((v, j, a) => a.indexOf(v) === j); let y = 0;
    tops.forEach(top => {
      const row = src.filter(i => i.y === top).map(i => { const l = lim(defs, i.id, to); return { id: i.id, w: clamp(Math.ceil(i.w / k), l.minW, l.maxW), h: i.h }; });
      const lines = Math.max(1, Math.ceil(row.reduce((s, i) => s + i.w, 0) / to)), per = Math.ceil(row.length / lines);
      let line = [], x = 0;
      /* K38c (CV-05): each line is filled to the full width before the rule runs, so a widget from a line below never slides up into a
         short line's free columns (the executive's and the engineer's cards were stretched to fill the holes that left) */
      const flush = () => { if(!line.length) return; fillRow(line, 0, to, to, defs); line.forEach(i => out.push(i)); y += Math.max.apply(null, line.map(i => i.h)); line = []; x = 0; };
      row.forEach(i => { if(line.length >= per || x + i.w > to) flush(); line.push({ id: i.id, x, y, w: i.w, h: i.h }); x += i.w; });
      flush();
    });
    return normalise(out, to, defs);
  }
  const order = items => copy(items).sort(byYX).map(i => i.id);
  const valid = i => i && typeof i.id === 'string' && [i.x, i.y, i.w, i.h].every(v => typeof v === 'number' && isFinite(v) && v >= 0) && i.w >= 1 && i.h >= 1;
  /* THE MIGRATION. A saved layout meets the present widget set: a widget that no longer exists, or that this role or site
     may not see, drops (its row fills); a widget of the role's default layout that came in after the saved layout's set
     version (its `since` is higher) goes to the end. A layout of another schema version is not read (the default shows) */
  function migrate(doc, defs, version, def12){
    if(!doc || typeof doc !== 'object' || doc.v !== SCHEMA || !doc.cols || typeof doc.cols !== 'object') return null;
    const base = Array.isArray(doc.cols['12']) ? '12' : Array.isArray(doc.cols['6']) ? '6' : null; if(!base) return null;
    const old = +doc.set || 0, seen = {};
    let ids = doc.cols[base].filter(valid).map(i => i.id).filter(id => defs[id] && !seen[id] && (seen[id] = 1));
    const fresh = (def12 || []).map(i => i.id).filter(id => defs[id] && (defs[id].since || 1) > old && ids.indexOf(id) < 0);
    const out = { v: SCHEMA, set: version, at: doc.at || null, cols: {}, order: null };
    ['12', '6'].forEach(n => {
      if(!Array.isArray(doc.cols[n])) return;
      const dup = {};
      let l = copy(doc.cols[n].filter(valid)).filter(i => ids.indexOf(i.id) >= 0 && !dup[i.id] && (dup[i.id] = 1));
      // Keep the recorded positions and sizes when the saved grid still fits.
      const needsRepair = l.length !== doc.cols[n].length || l.some((i, k) => {
        const bounds = lim(defs, i.id, +n);
        return i.x < 0 || i.y < 0 || i.x + i.w > +n || i.w < bounds.minW || i.w > bounds.maxW ||
          i.h < bounds.minH || i.h > bounds.maxH || l.slice(0, k).some(other => hit(i, other));
      });
      if(needsRepair) l = normalise(l, +n, defs);
      ids.forEach(id => { if(!l.some(i => i.id === id)) l = add(l, id, +n, defs, true); });
      fresh.forEach(id => { l = add(l, id, +n, defs, true); });
      out.cols[n] = l.sort(byYX);
    });
    ids = ids.concat(fresh);
    if(Array.isArray(doc.order)){ const o = doc.order.filter((id, k, a) => ids.indexOf(id) >= 0 && a.indexOf(id) === k); ids.forEach(id => { if(o.indexOf(id) < 0) o.push(id); }); out.order = o; }
    return out;
  }
  /* the layout of a document on n columns: its own when one is kept for that count, else derived from the other */
  function layoutFor(doc, n, defs){
    const c = doc.cols || {};
    if(n === 12) return c['12'] ? copy(c['12']) : derive(c['6'] || [], 6, 12, defs);
    if(n === 6) return c['6'] ? copy(c['6']) : derive(c['12'] || [], 12, 6, defs);
    const ids = order(c['12'] || c['6'] || []);
    const o = (doc.order || []).filter(id => ids.indexOf(id) >= 0); ids.forEach(id => { if(o.indexOf(id) < 0) o.push(id); });
    return o.map((id, k) => ({ id, x: 0, y: k, w: 1, h: 1 }));
  }
  const LAYOUT = { normalise, resize, move, add, remove, derive, migrate, order, layoutFor, lim, pref, neighbour, colsFor, SCHEMA };

  /* ==========================================================================
     THE STORE: per user, site and page, the user's named layouts (K38c, D-39).
       { v: 2, views: [ { id, name, created, updated, isDefault, doc: { v: 1, set, cols, order } } ] }
     The role default comes from the project or the page's built-in layout.
     A K38a document (one unnamed layout, v: 1) is read as one named layout, "My layout", opened by default.
     STORE is the one place that touches the browser's storage. In production the developer replaces its three functions with
     the per user layout store on the EKO server (GET, PUT, DELETE for the signed in user, site and page; the K38a report,
     section 7): read(key) returns the JSON or null, write(key, json) stores it, clear(key) removes it.
     ========================================================================== */
  const STORE = {
    read(key){ try{ return JSON.parse(ls.get(key) || 'null'); }catch(e){ return null; } },
    write(key, obj){ return ls.set(key, JSON.stringify(obj)); },
    clear(key){ ls.del(key); }
  };
  const persona = E => (window.EKO_PERSONA && window.EKO_PERSONA.of(E)) || E.role();
  const keyOf = (E, pg) => [PREFIX, window.INJECTED_PROJECT_CONFIG?.projectId || E.data.key, persona(E), pg].join(':');
  const publisher = () => window.INJECTED_PROJECT_CONFIG?.saveDashboardLayout;
  const projectLayout = (pg, role) => window.INJECTED_PROJECT_CONFIG?.dashboardLayouts?.[pg]?.[role];
  const cfgOf = (E, pg) => { const c = PAGES[pg]; return c && (!c.sites || c.sites.indexOf(siteOf(E)) >= 0) ? c : null; };
  const money = E => !window.EKO_PERSONA || window.EKO_PERSONA.money(E);
  const setup = () => window.INJECTED_PROJECT_CONFIG?.dashboard;
  const hiddenBySetup = d => !!d?.setupId && !!setup()?.hiddenKpis?.includes(d.setupId);
  const enabledBySetup = d => !!d.setupId && !!setup()?.enabledKpis?.includes(d.setupId);
  const setupName = d => setup()?.kpiNames?.[d.setupId];
  const setupKey = (E, cfg) => JSON.stringify([cfg.availabilityKey?.(E), cfg.widgets.map(d => [
    hiddenBySetup(d), enabledBySetup(d), setupName(d), setup()?.kpiOrder?.indexOf(d.setupId),
  ])]);
  /* the widgets this user may have on this page of this site (the library lists exactly these). A widget marked money is for the
     roles that may see AED (CLAUDE.md, Money) whatever its roles list says */
  function defsFor(E, cfg){
    const out = {}, role = E.role();
    cfg.widgets.forEach(d => {
      if(d.sites && d.sites.indexOf(siteOf(E)) < 0) return;
      if(d.pages && d.pages.indexOf(cfg.pageId) < 0) return;
      if(d.roles && d.roles.indexOf(role) < 0) return;
      if(d.money && !money(E)) return;
      if(d.when && !d.when(E)) return;
      out[d.id] = d;
    });
    return out;
  }
  function defaultDoc(E, cfg, defs){
    const D = cfg.defaults || {}, l = copy((D[persona(E)] || D['*'] || []).filter(i => defs[i.id])).sort(byYX);
    for(const d of Object.values(defs)){
      if(enabledBySetup(d) && !l.some(item => item.id === d.id))
        l.push({ id: d.id, x: 0, y: bottomOf(l), ...pref(defs, d.id, 12) });
    }
    const positions = new Map(setup()?.kpiOrder?.map((id, index) => [id, index]));
    if(positions.size){
      // Exchange the defaults within each Setup group. Personal layouts keep their own arrangement.
      const groups = new Map();
      for(const slot of l){
        const group = defs[slot.id].setupGroup;
        if(!group) continue;
        if(!groups.has(group)) groups.set(group, []);
        groups.get(group).push(slot);
      }
      const rank = id => positions.get(defs[id].setupId) ?? Infinity;
      for(const slots of groups.values()){
        const ids = slots.map(slot => slot.id).sort((a, b) => rank(a) - rank(b));
        slots.forEach((slot, index) => { slot.id = ids[index]; });
      }
    }
    return { v: SCHEMA, set: cfg.version || 1, at: null, cols: { '12': normalise(l, 12, defs) }, order: null };
  }
  const shape = d => JSON.stringify({ c: d.cols, o: d.order || null });
  const stamp = () => { const D = window.EKO_CLOCK && window.EKO_CLOCK.RealDate ? window.EKO_CLOCK.RealDate : Date; return new D().toISOString(); };
  const newId = () => 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const idsOf = doc => { const c = (doc && doc.cols) || {}, l = Array.isArray(c['12']) ? c['12'] : Array.isArray(c['6']) ? c['6'] : []; return l.filter(valid).map(i => i.id); };
  /* the user's named layouts, each brought to the present widget set (the pilot's rule: new prebuilt widgets at the end, removed
     ones drop); what changed is kept for a short notice when that layout is shown */
  function loadViews(E, cfg, defs, def12){
    const key = keyOf(E, cfg.pageId), version = cfg.version || 1;
    let raw = STORE.read(key), dirtyStore = false;
    if(raw && raw.v === 1 && raw.cols){ raw = { v: STORE_V, views: [{ id: newId(), name: T('cv.l.mine'), created: raw.at || stamp(), updated: raw.at || stamp(), isDefault: true, doc: { v: SCHEMA, set: raw.set || 1, cols: raw.cols, order: raw.order || null } }] }; dirtyStore = true; }
    if(!raw || raw.v !== STORE_V || !Array.isArray(raw.views)) return { store: { v: STORE_V, views: [] }, notices: {} };
    const notices = {}, views = [], names = {};
    raw.views.forEach(v => {
      if(!v || typeof v.id !== 'string' || typeof v.name !== 'string' || !v.doc || views.length >= MAXV) return;
      const nm = cleanName(v.name).slice(0, 40); if(!nm || names[nm.toLowerCase()]) return; names[nm.toLowerCase()] = 1;
      const before = idsOf(v.doc), doc = migrate(v.doc, defs, version, def12); if(!doc) return;
      const after = idsOf(doc), added = after.filter(id => before.indexOf(id) < 0), removed = before.filter((id, k, a) => after.indexOf(id) < 0 && a.indexOf(id) === k);
      if(added.length || removed.length || (+v.doc.set || 0) !== version){ dirtyStore = true; if(added.length || removed.length) notices[v.id] = { added, removed }; }
      views.push({ id: v.id, name: nm, created: v.created || stamp(), updated: v.updated || v.created || stamp(), isDefault: !!v.isDefault, doc });
    });
    let seenDef = false; views.forEach(v => { if(v.isDefault){ if(seenDef){ v.isDefault = false; dirtyStore = true; } seenDef = true; } });
    const store = { v: STORE_V, views };
    if(dirtyStore) saveStore(key, store);
    return { store, notices };
  }
  function saveStore(key, store){ if(!store.views.length){ STORE.clear(key); return true; } return STORE.write(key, store); }
  const activeKey = key => 'eko-canvas-active:' + key;
  const ss = { get(k){ try{ return sessionStorage.getItem(k); }catch(e){ return null; } }, set(k, v){ try{ sessionStorage.setItem(k, v); }catch(e){} } };

  /* ==========================================================================
     THE PAGE: the mounted canvas, edit mode, the library, the phone list, the layout menu
     ========================================================================== */
  let S = null;                 /* the mounted canvas, or null */
  let askCont = null;           /* the "leave with unsaved changes" question: what to do on leave */
  let dlgDo = null;             /* the open dialog's answer */
  let popSwallow = false;       /* our own history step back to the page after a guarded Back */
  const T = (k, v) => window.EKO.t(k, v);
  /* Studio: dialogs go inside the dashboard root, where its colours and fonts apply (outside it they would be unstyled) */
  const layer = () => { const r = window.DASHBOARD_ROOT; return (r && (r.querySelector('body') || r)) || document.body; };
  const rtl = () => (window.DASHBOARD_ROOT || document.documentElement).getAttribute('dir') === 'rtl';   /* Studio: the dashboard root carries dir */
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const touch = () => !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  // A15 is available for design previews while the authenticated Medical rollout is pending.
  const on = (E, pg) => !!cfgOf(E, pg || E.state.pageId) && !!window.GridStack && !E.state.wall;
  const editing = pg => !!(S && S.edit && (!pg || S.pageId === pg));
  const dirty = () => !!(S && S.edit && S.draft && shape(S.draft) !== S.start);
  const titleOf = id => {
    const d = S && S.defs[id]; if(!d) return id;
    const name = setupName(d);
    return name ? (d.setupInstance ? name + ' · ' + d.setupInstance : name) : T(d.title);
  };
  const toast = (text, tone, action) => { if(window.EKO_FB) window.EKO_FB.toast(Object.assign({ text, tone: tone || 'info' }, action ? { action, ms: 8000 } : {})); };
  const viewOf = id => S && id ? S.store.views.find(v => v.id === id) || null : null;
  const roleName = E => { try{ return window.EKO_PERSONA.name(E, persona(E)); }catch(e){ return persona(E); } };
  const activeName = E => { const v = viewOf(S.active); return v ? v.name : T('cv.l.role', { role: roleName(E) }); };
  const isDefault = id => id ? !!(viewOf(id) || {}).isDefault : !S.store.views.some(v => v.isDefault);
  const saveLabel = () => T(S.studio ? (S.saving ? 'cv.project.saving' : 'cv.project.save') : 'cv.done');

  function register(cfg){ PAGES[cfg.pageId] = cfg; }

  /* the page as a string: the page's own headline and head row, the layout menu, the canvas buttons, the library host, the canvas host */
  function page(E, pg){
    const cfg = cfgOf(E, pg), t = E.t.bind(E), ed = editing(pg), phone = colsFor(window.innerWidth) === 1;
    const lname = S && S.pageId === pg ? activeName(E) : t('cv.l.role', { role: roleName(E) });
    const studio = !!publisher();
    const hasSaved = S?.pageId === pg && S.store.views.length > 0;
    const menuBtn = ed ? '' : studio && !hasSaved ? `<span class="cvediting">${esc(lname)}</span>` :
      `<button type="button" class="btnG btnSm cvbtn cvlbtn" data-cvact="lmenu" aria-haspopup="menu" aria-expanded="${S && S.menu ? 'true' : 'false'}" aria-controls="cvmenu" aria-label="${esc(t('cv.l.btnAria', { name: lname }))}">${icon('layout', 14)}<span class="cvlname">${esc(lname)}</span>${icon('chevD', 12)}</button>`;
    const disabledAttr = ed && S.saving ? ' disabled' : '';
    const btns = !ed
      ? `<button type="button" class="btnG btnSm cvbtn" data-cvact="edit" data-tip="${esc(t(studio ? 'cv.project.tip' : 'cv.customiseTip'))}">${icon('settings', 14)}<span>${esc(t('cv.customise'))}</span></button>`
      : phone ? '' :
        `<button type="button" class="btnG btnSm cvbtn" data-cvact="add" aria-expanded="${S.drawer ? 'true' : 'false'}" aria-controls="cvdrawer"${disabledAttr}>${icon('plus', 14)}<span>${esc(t('cv.add'))}</span></button>`
        + `<button type="button" class="btnG btnSm cvbtn" data-cvact="reset"${disabledAttr}>${icon('reset', 14)}<span>${esc(t('cv.reset'))}</span></button>`
        + `<button type="button" class="btnG btnSm cvbtn" data-cvact="cancel"${disabledAttr}>${esc(t('cv.cancel'))}</button>`
        + `<button type="button" class="btnP btnSm cvbtn" data-cvact="done"${disabledAttr}>${icon('check', 14)}<span>${esc(saveLabel())}</span></button>`;
    return `<div class="pwarea cvpage" data-pg="${esc(pg)}" data-frame="off" data-cvedit="${ed ? '1' : '0'}" data-cvdrawer="${ed && S.drawer ? '1' : '0'}">
      ${cfg.headline ? cfg.headline(E) : ''}
      <div class="pwheadrow cvhead">
        <div class="cvheadt">${cfg.head ? cfg.head(E) : ''}${ed ? `<span class="cvediting">${esc(t('cv.l.editing', { name: lname }))}</span>` : ''}</div>
        <span class="msA row gap6 cvbtns">${menuBtn}${!ed && cfg.actions ? cfg.actions(E) : ''}${btns}</span>
        <div id="cvmenu" class="cvmenu" data-morph="keep" hidden></div>
      </div>
      <aside id="cvdrawer" class="cvdrawer" data-morph="keep" role="dialog" aria-labelledby="cvdt" hidden></aside>
      ${ed && !phone ? `<p class="cvhint" id="cvhint">${esc(t(studio ? cfg.projectHint || 'cv.project.hint' : touch() ? 'cv.hintTouch' : cfg.hint || 'cv.hint'))}</p>` : ''}
      <div id="cvhost-${esc(pg)}" class="cvhost" data-morph="keep" data-cvpage="${esc(pg)}"></div>
    </div>`;
  }

  const into = (el, html) => {
    const h = window.EKO_HIT && window.EKO_HIT.nb ? window.EKO_HIT.nb(html) : html;
    if(window.EKO_MORPH && el.firstChild) window.EKO_MORPH.into(el, h); else el.innerHTML = h;
  };
  /* the content size of a widget: small, medium or large, from its width in twelfths (a phone shows medium) */
  function sizeOf(d, w, n){
    if(n === 1) return 'm';
    const w12 = n === 12 ? w : w * 2, v = d.variants || {};
    return w12 <= (v.s || 0) ? 's' : w12 >= (v.l || 99) ? 'l' : 'm';
  }
  const present = () => S.edit ? S.draft : S.doc;
  /* K37n0 (D-40, CV-02): from 1180 to 1366 px the canvas goes to 6 columns while the library is open, so the tiles keep their
     figures beside it. It shows the laptop's own layout on 6 columns (S.lib6), not the tablet's kept one, and a change made in
     that state is carried to the 12 column layout (the derive rule doubles places and widths: the spec's proposal) */
  const libSix = () => !!(S && S.drawer && window.innerWidth >= 1180 && window.innerWidth <= 1366);
  const colsNow = () => libSix() ? 6 : colsFor(window.innerWidth);
  const current = () => S.lib6 ? derive(layoutFor(present(), 12, S.defs), 12, 6, S.defs) : layoutFor(present(), S.cols, S.defs);
  /* where a change at the present column count is kept: the 12 column layout while the library holds the canvas at 6 */
  const keep = L => { if(S.lib6) S.draft.cols['12'] = derive(L, 6, 12, S.defs); else S.draft.cols[String(S.cols)] = copy(L); };
  function docOf(id){
    const doc = viewOf(id)?.doc;
    if(!doc) return S.def;
    return S.hidden.size ? migrate(doc, S.defs, S.def.set, []) : doc;
  }

  // Keep entries the project has hidden so turning them back on restores them to named layouts.
  function saveDoc(visible){
    const doc = JSON.parse(JSON.stringify(visible));
    if(!S.hidden.size) return doc;
    const previous = viewOf(S.active)?.doc || S.fullDefault;
    for(const cols of Object.keys(doc.cols)){
      const layout = doc.cols[cols];
      const stored = layoutFor(previous, +cols, S.allDefs);
      for(const item of stored){
        if(!S.hidden.has(item.id)) continue;
        if(layout.some(visibleItem => hit(visibleItem, item))) item.y = bottomOf(layout);
        layout.push(item);
      }
    }
    if(doc.order) doc.order.push(...layoutFor(previous, 1, S.allDefs).map(i => i.id).filter(id => S.hidden.has(id)));
    return doc;
  }

  function mount(E, host, cfg){
    const allDefs = defsFor(E, cfg), hidden = new Set(Object.keys(allDefs).filter(id => hiddenBySetup(allDefs[id])));
    const defs = Object.fromEntries(Object.entries(allDefs).filter(([id]) => !hidden.has(id)));
    const role = persona(E), studio = !!publisher();
    const builtIn = defaultDoc(E, cfg, allDefs);
    const fullDefault = migrate(projectLayout(cfg.pageId, role), allDefs, builtIn.set, builtIn.cols['12']) || builtIn;
    const def = hidden.size ? migrate(fullDefault, defs, fullDefault.set, []) : fullDefault;
    const L = loadViews(E, cfg, allDefs, builtIn.cols['12']);
    const key = keyOf(E, cfg.pageId);
    S = { pageId: cfg.pageId, cfg, host, defs, key, lang: E.lang, dir: rtl(), compact: compactOf(), cols: colsFor(window.innerWidth),
      allDefs, builtIn, fullDefault, hidden, setupKey: setupKey(E, cfg), role, studio, saving: false,
      store: L.store, notices: L.notices, def, active: null, doc: def, edit: false, draft: null, start: '', drawer: false, menu: false, q: '', cat: 'all', grid: null, before: null, undo: null, lastRm: 0 };
    /* Studio opens the role default. Viewers can open a personal layout by default. */
    if(!studio){
      const pick = ss.get(activeKey(key)), dv = S.store.views.find(v => v.isDefault);
      S.active = pick === 'role' ? null : (viewOf(pick) ? pick : (dv ? dv.id : null));
      S.doc = docOf(S.active);
    }
    host.dataset.live = '1';
    build(E);
    notice(S.active);
    if(S.active !== null || S.store.views.length) setTimeout(() => { if(S) window.EKO.set({}); }, 0);   /* the head names the layout */
  }
  /* a layout's short notice of what the new widget set changed in it, once */
  function notice(id){
    const n = id && S.notices[id]; if(!n) return; delete S.notices[id];
    const v = viewOf(id), list = a => a.map(x => S.defs[x] ? T(S.defs[x].title) : x).join(', ');
    toast([T('cv.l.notice', { name: v ? v.name : '' }), n.added.length ? T('cv.l.noticeAdd', { list: list(n.added) }) : '', n.removed.length ? T('cv.l.noticeRm', { list: n.removed.join(', ') }) : ''].filter(Boolean).join(' '));
  }
  function destroyGrid(){ if(S && S.grid){ try{ S.grid.destroy(false); }catch(e){} S.grid = null; } }
  function teardown(){
    closeDrawer(true); closeSheet(); closeAsk(); closeMenu(true); closeDlg();
    destroyGrid(); if(S && S.host) delete S.host.dataset.live;
    document.documentElement.removeAttribute('data-cvedit');
    S = null;
  }

  function itemHtml(E, it){
    const t = E.t.bind(E), name = titleOf(it.id);
    /* K38c (CV-06): one bar along the top of every widget in edit mode, the same on every widget: the handle, the widget's name,
       Remove. It lies over the card's own head (the bar names it), so nothing moves when Customise opens */
    return `<div class="grid-stack-item cvw" data-cvw="${esc(it.id)}" data-kind="${esc(S.defs[it.id].kind || 'card')}">
      <div class="grid-stack-item-content cvwc">
        <div class="cvbody" id="cvb-${esc(S.pageId)}-${esc(it.id)}"></div>
        <div class="cvveil cvhandle" aria-hidden="true"></div>
        <div class="cvbar cvhandle">
          <span class="cvgrip" aria-hidden="true">${GRIP}</span><span class="cvbart">${esc(name)}</span>
          <button type="button" class="cvtool cvrm" data-cvact="remove" data-id="${esc(it.id)}" data-tip="${esc(t('cv.remove', { w: name }))}" data-tipat="start" aria-label="${esc(t('cv.remove', { w: name }))}">${icon('x', 14)}</button>
        </div>
      </div>
    </div>`;
  }
  /* the grid drawn from the present document at the present column count */
  function build(E, focusId){
    destroyGrid();
    const n = S.cols = colsNow(); S.lib6 = libSix();
    const L = current(), t = E.t.bind(E);
    S.lang = E.lang; S.dir = rtl(); S.compact = compactOf();
    const cell = (S.compact ? ROW.compact : ROW.normal) + GAP;
    S.host.dataset.cols = String(n);
    S.host.innerHTML = `<div class="cvlive" role="status" aria-live="polite" aria-atomic="true"></div>
      <p class="cvkeys" id="cvkeys" hidden>${esc(t('cv.keys'))}</p>
      <div class="cvgrid${n > 1 ? ' grid-stack' : ''}">${L.map(i => itemHtml(E, i)).join('')}</div>
      ${L.length ? '' : `<p class="cvempty">${esc(t('cv.empty'))}</p>`}`;
    if(n > 1){
      const el = S.host.querySelector('.cvgrid');
      const g = S.grid = window.GridStack.init({ column: n, cellHeight: cell, margin: GAP / 2, mode: 'top', auto: false, staticGrid: !S.edit, animate: !reduced(),
        handle: '.cvhandle', rtl: S.dir, alwaysShowResizeHandle: true, resizable: { handles: S.dir ? 'sw' : 'se' }, draggable: { scroll: true } }, el);
      const by = {}; L.forEach(i => { by[i.id] = i; });
      g.batchUpdate();
      [...el.children].forEach(c => { const i = by[c.getAttribute('data-cvw')], l = lim(S.defs, i.id, n);
        g.makeWidget(c, { id: i.id, x: i.x, y: i.y, w: i.w, h: i.h, minW: l.minW, maxW: l.maxW, minH: l.minH, maxH: l.maxH }); });
      g.batchUpdate(false);
      g.on('dragstart resizestart', () => { S.before = current(); S.host.dataset.busy = '1'; });
      g.on('resize', (ev, c) => { const nd = c && c.gridstackNode; if(nd) body(window.EKO, c, nd.w); });
      g.on('dragstop', (ev, c) => {
        if(S?.grid !== g) return;
        const id = c.getAttribute('data-cvw'), split = splitDrop(ev, id);
        later(() => {
          if(S.grid !== g) return;
          delete S.host.dataset.busy;
          commit(split || normalise(read(), S.cols, S.defs, id), id, 'cv.say.moved');
        });
      });
      g.on('resizestop', (ev, c) => {
        if(S?.grid !== g) return;
        const id = c.getAttribute('data-cvw'), { w, h } = c.gridstackNode;
        later(() => {
          if(S.grid !== g) return;
          delete S.host.dataset.busy;
          commit(resize(S.before || current(), id, w, h, S.cols, S.defs), id, 'cv.say.sized');
        });
      });
    }
    bodies(E); syncEdit();
    if(focusId){ const f = S.host.querySelector('.cvw[data-cvw="' + focusId + '"]'); if(f){ try{ f.focus({ preventScroll: true }); }catch(e){} if(f.scrollIntoView) f.scrollIntoView({ block: 'nearest' }); } }
    if(window.EKO_HIT) window.EKO_HIT.schedule();
  }
  const later = f => setTimeout(() => { if(S) f(); }, 0);
  /* the grid's own places, as the library holds them after a drag */
  const read = () => S.grid.getGridItems().map(c => { const nd = c.gridstackNode; return { id: c.getAttribute('data-cvw'), x: nd.x, y: nd.y, w: nd.w, h: nd.h }; });
  /* Dropping on the outer quarter of another resizable card places the two side by side.
     Use the positions before the drag since GridStack moves the cards as the pointer crosses them. */
  function splitDrop(ev, id){
    if(S.defs[id]?.fillWidth !== false) return null;
    const items = copy(S.before), moving = items.find(item => item.id === id);
    if(!moving) return null;
    const rect = S.grid.el.getBoundingClientRect();
    const x = (S.dir ? rect.right - ev.clientX : ev.clientX - rect.left) / (rect.width / S.cols);
    const y = (ev.clientY - rect.top) / S.grid.getCellHeight();
    const target = items.find(item => item.id !== id && S.defs[item.id]?.fillWidth === false &&
      x >= item.x && x < item.x + item.w && y >= item.y && y < item.y + item.h);
    if(!target) return null;
    const position = (x - target.x) / target.w;
    if(position > .25 && position < .75) return null;
    return joinRow(items, moving, target, position <= .25 ? 'start' : 'end', S.cols, S.defs, true);
  }
  const MONEY_TX = /\bAED\b|درهم/;
  /* one widget's body drawn at its size; a widget that cannot draw says so in its own box and the rest of the page stays */
  function body(E, c, w){
    const id = c.getAttribute('data-cvw'), d = S.defs[id], b = c.querySelector('.cvbody'); if(!d || !b) return;
    const size = sizeOf(d, w, S.cols);
    c.dataset.size = size;
    let html; try{ html = d.render(E, size); }catch(e){ html = `<div class="pwwidget cverr"><span class="alcardt">${esc(T(d.title))}</span><span class="alcardm">${esc(T('cv.err'))}</span></div>`; if(window.console) console.warn('canvas widget ' + id, e); }
    into(b, C().customizeKpis(html || ''));
    if(d.mount) try{ d.mount(E, b); }catch(e){ if(window.console) console.warn('canvas widget ' + id, e); }   /* a chart drawn in pixels by script is drawn again in its new box */
    /* K38c (CV-15): a tile's caption keeps its full text in the tooltip when it is cut (the page frame gave it one; the canvas page has no frame) */
    b.querySelectorAll('.pwtile .ovkcap').forEach(cap => { const tx = cap.textContent.replace(/\s+/g, ' ').trim(); if(tx && cap.getAttribute('title') !== tx) cap.setAttribute('title', tx); });
    /* K38c (CV-01): the money rule, checked on what was drawn: a role that may not see AED never gets it from any widget */
    if(!money(E) && MONEY_TX.test(b.textContent) && window.console) console.error('canvas: widget ' + id + ' shows money to a role that may not see it');
  }
  function bodies(E){
    const L = current(), by = {}; L.forEach(i => { by[i.id] = i; });
    S.host.querySelectorAll('.cvw').forEach(c => { const i = by[c.getAttribute('data-cvw')]; if(i) body(E, c, i.w); });
  }
  /* edit mode on the page: the grid takes drags, each widget takes the focus and says where it is, its content is inert */
  function syncEdit(){
    const ed = !!(S.edit && S.cols > 1), L = current(), by = {}; L.forEach(i => { by[i.id] = i; });
    S.host.dataset.edit = ed ? '1' : '0';
    S.host.dataset.touch = touch() ? '1' : '0';
    document.documentElement.toggleAttribute('data-cvedit', !!S.edit);   /* K38c (CV-13): the Ask EKO launcher steps aside while the page is customised */
    if(S.grid) S.grid.setStatic(!ed || S.saving);
    S.host.querySelectorAll('.cvw').forEach(c => {
      const i = by[c.getAttribute('data-cvw')], b = c.querySelector('.cvbody');
      if(ed && i){ c.tabIndex = 0; c.setAttribute('role', 'group'); c.setAttribute('aria-describedby', 'cvkeys'); c.setAttribute('aria-label', T('cv.where', { w: titleOf(i.id), c: i.x + 1, r: i.y + 1, cw: i.w, rh: i.h })); }
      else { c.removeAttribute('tabindex'); c.removeAttribute('role'); c.removeAttribute('aria-describedby'); c.removeAttribute('aria-label'); }
      if(b) b.inert = ed;
    });
  }
  const say = text => { const l = S && S.host.querySelector('.cvlive'); if(!l) return; l.textContent = ''; setTimeout(() => { l.textContent = text; }, 30); };
  /* a new layout at the present column count, from a drag, a resize or a key: kept in the draft, placed, announced */
  function commit(L, id, sayKey){
    if(!S || !S.edit) return;
    keep(L);
    place(L);
    bodies(window.EKO); syncEdit();
    if(id && sayKey){ const i = L.find(x => x.id === id); if(i) say(T(sayKey, { w: titleOf(id), c: i.x + 1, r: i.y + 1, cw: i.w, rh: i.h })); }
    if(window.EKO_HIT) window.EKO_HIT.schedule();
  }
  function place(L){
    const g = S.grid; if(!g) return;
    const els = {}; g.getGridItems().forEach(c => { els[c.getAttribute('data-cvw')] = c; });
    const ok = () => L.every(i => { const nd = els[i.id] && els[i.id].gridstackNode; return nd && nd.x === i.x && nd.y === i.y && nd.w === i.w && nd.h === i.h; });
    if(ok()) return;
    g.batchUpdate(); copy(L).sort(byYX).forEach(i => { if(els[i.id]) g.update(els[i.id], { x: i.x, y: i.y, w: i.w, h: i.h }); }); g.batchUpdate(false);
    if(!ok()){ const f = document.activeElement && document.activeElement.closest ? document.activeElement.closest('.cvw') : null; build(window.EKO, f ? f.getAttribute('data-cvw') : null); }
  }
  /* a widget added or removed: at this column count by the rule; the other kept layouts and the phone order follow */
  function setChange(id, isAdd){
    const d = S.draft, here = String(S.cols > 1 && !S.lib6 ? S.cols : 12);
    const base = {};
    ['12', '6'].forEach(n => { if(d.cols[n] || n === here) base[n] = d.cols[n] || layoutFor(d, +n, S.defs); });   /* each layout as it stands, before either changes */
    Object.keys(base).forEach(n => { d.cols[n] = isAdd ? add(base[n], id, +n, S.defs) : remove(base[n], id, +n, S.defs); });
    if(d.order){ d.order = d.order.filter(x => x !== id); if(isAdd) d.order.push(id); }
  }

  /* ------------------------------ edit mode -------------------------------- */
  const redraw = () => window.EKO.set({});
  const focusLater = sel => setTimeout(() => { const b = [...document.querySelectorAll(sel)].find(x => x.getClientRects().length); if(b) try{ b.focus(); }catch(e){} }, 0);
  function startEdit(){
    if(!S || S.edit) return;
    closeMenu(true);
    S.edit = true; S.draft = JSON.parse(JSON.stringify(S.doc)); S.start = shape(S.draft); S.undo = null;
    if(S.cols === 1){ syncEdit(); redraw(); openSheet(); return; }
    syncEdit(); redraw();
    say(T('cv.say.on'));
  }
  async function publishDefault(then){
    const state = S, doc = saveDoc(state.draft);
    doc.set = state.cfg.version || 1;
    doc.at = stamp();
    state.saving = true;
    closeDrawer(true);
    syncEdit();
    if(state.cols === 1) drawSheet();
    redraw();
    try{
      await publisher()(state.pageId, state.role, doc);
    }catch(err){
      if(S !== state) return;
      state.saving = false;
      syncEdit();
      if(state.cols === 1) drawSheet();
      redraw();
      toast(T('cv.project.saveFail'), 'warn');
      return;
    }
    if(S !== state) return;
    state.saving = false;
    state.active = null;
    state.fullDefault = doc;
    state.def = state.doc = state.hidden.size ? migrate(doc, state.defs, doc.set, []) : doc;
    finishEdit();
    toast(T('cv.project.saved', { role: roleName(window.EKO) }));
    if(then) then();
  }

  /* Viewers can save a named personal layout. Studio publishes the role default. */
  function endEdit(save, then){
    if(!S || !S.edit || S.saving) return;
    const changed = dirty();
    if(save && S.studio && (changed || S.active)){ void publishDefault(then); return; }
    if(save && changed){
      const v = viewOf(S.active);
      if(!v){ askName('done', then); return; }
      v.doc = saveDoc(S.draft); v.doc.set = S.cfg.version || 1; v.updated = stamp();
      if(!saveStore(S.key, S.store)) toast(T('cv.saveFail'), 'warn'); else toast(T('cv.l.savedIn', { name: v.name }));
      S.doc = docOf(S.active);
    } else if(!save && changed) toast(T('cv.discarded'));
    finishEdit();
    if(then) then();
  }
  function finishEdit(){
    S.edit = false; S.draft = null; S.start = ''; S.undo = null;
    closeDrawer(true); closeSheet(); closeAsk();
    document.documentElement.removeAttribute('data-cvedit');
    build(window.EKO);
  }
  function resetDraft(){
    if(!S || !S.edit) return;
    const base = S.studio ? S.builtIn : S.def;
    const doc = S.studio && S.hidden.size ? migrate(base, S.defs, base.set, []) : base;
    S.draft = JSON.parse(JSON.stringify(doc));
    if(S.cols === 1){ drawSheet(); return; }
    build(window.EKO); drawDrawer();
    const label = S.studio ? 'cv.project.resetNote' : 'cv.resetNote';
    say(T(label)); toast(T(label));
  }
  function addW(id){
    if(!S || !S.edit || !S.defs[id] || current().some(i => i.id === id)) return;
    setChange(id, true);
    /* K38c (CV-24): where the library is a sheet over the page (under 1024 px), it closes after Add and the page goes to the new widget */
    const sheetLib = window.innerWidth < 1024 && S.drawer;
    if(sheetLib){ closeDrawer(true); redraw(); }
    build(window.EKO, id); if(!sheetLib) drawDrawer();
    const w = S.host.querySelector('.cvw[data-cvw="' + id + '"]');
    if(w){ if(sheetLib && w.scrollIntoView) w.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); w.classList.add('cvflash'); setTimeout(() => w.classList.remove('cvflash'), 1600); }
    say(T('cv.say.added', { w: titleOf(id) }));
  }
  function removeW(id){
    if(!S || !S.edit) return;
    /* K38c (CV-10): a second press within 450 ms (the next widget's Remove slides under the pointer) is not a second removal */
    const now = Date.now(); if(now - S.lastRm < 450) return; S.lastRm = now;
    const L = current(), k = L.findIndex(i => i.id === id); if(k < 0) return;
    const next = (L[k + 1] || L[k - 1] || {}).id || null, name = titleOf(id);
    S.undo = { draft: JSON.parse(JSON.stringify(S.draft)), id };
    setChange(id, false);
    build(window.EKO, next); drawDrawer();
    quietTipUnderPointer();
    say(T('cv.say.removed', { w: name }));
    toast(T('cv.removedToast', { w: name }), 'info', { label: T('cv.undo'), act: 'cvUndo' });
  }
  /* K38c review #9: after a removal the next widget's Remove can land under the pointer; its tooltip stays quiet until the pointer
     leaves it, so the widget's name stays readable */
  let lastPtr = null;
  document.addEventListener('pointermove', ev => { lastPtr = [ev.clientX, ev.clientY]; }, { passive: true, capture: true });
  function quietTipUnderPointer(){
    try{ if(window.EKO_TIP) window.EKO_TIP.hide(); }catch(e){}
    if(!lastPtr) return;
    const e = document.elementFromPoint(lastPtr[0], lastPtr[1]), b = e && e.closest ? e.closest('.cvrm') : null;
    if(!b || !b.dataset.tip) return;
    const tip = b.dataset.tip; b.removeAttribute('data-tip');
    b.addEventListener('pointerleave', () => { b.setAttribute('data-tip', tip); }, { once: true });
  }
  function undoRemove(){
    if(!S || !S.edit || !S.undo) return;
    const u = S.undo; S.undo = null; S.draft = u.draft;
    if(S.cols === 1) drawSheet(); else { build(window.EKO, u.id); drawDrawer(); }
    say(T('cv.say.undone', { w: titleOf(u.id) }));
  }
  function keyMove(id, dir){
    const L = move(current(), id, dir, S.cols, S.defs);
    if(!L || JSON.stringify(L) === JSON.stringify(current())){ say(T('cv.say.noMove', { w: titleOf(id) })); return; }
    commit(L, id, 'cv.say.moved');
  }
  function keySize(id, dir){
    const cur = current(), p = cur.find(i => i.id === id); if(!p) return;
    const L = resize(cur, id, p.w + (dir === 'end' ? 1 : dir === 'start' ? -1 : 0), p.h + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0), S.cols, S.defs);
    if(JSON.stringify(L) === JSON.stringify(cur)){ say(T('cv.say.noSize', { w: titleOf(id) })); return; }
    commit(L, id, 'cv.say.sized');
  }

  /* --------------------------- the library drawer --------------------------- */
  const sizeWord = d => T('cv.sizeOf', { w: (d.size || {}).w || 3, h: (d.size || {}).h || 4 });
  const sourceOf = d => typeof d.source === 'function' ? d.source(window.EKO) : d.source ? T(d.source) : '';
  function drawerHtml(){
    const E = window.EKO, t = E.t.bind(E), have = current().map(i => i.id), q = S.q.trim().toLowerCase();
    const cats = (S.cfg.cats || []).filter(c => Object.keys(S.defs).some(id => S.defs[id].cat === c));
    const list = Object.keys(S.defs).map(id => S.defs[id]).filter(d => (S.cat === 'all' || d.cat === S.cat)
      && (!q || (titleOf(d.id) + ' ' + t(d.desc) + ' ' + sourceOf(d)).toLowerCase().indexOf(q) >= 0));
    /* K38c (CV-17): the widgets that can be added first, the ones already on the page after them */
    list.sort((a, b) => (have.indexOf(a.id) >= 0) - (have.indexOf(b.id) >= 0));
    const tab = (v, lbl) => `<button type="button" class="cvcat" role="tab" aria-selected="${S.cat === v}" data-cvact="cat" data-v="${esc(v)}">${esc(lbl)}</button>`;
    return `<header class="cvdh"><h2 id="cvdt">${esc(t('cv.lib'))}</h2>
        <button type="button" class="cvtool" data-cvact="drawerClose" aria-label="${esc(t('cv.libClose'))}" data-tip="${esc(t('cv.libClose'))}" data-tipat="start">${icon('x', 16)}</button></header>
      <label class="cvsearch">${icon('search', 15)}<input type="search" id="cvq" autocomplete="off" placeholder="${esc(t('cv.search'))}" aria-label="${esc(t('cv.search'))}" value="${esc(S.q)}"></label>
      <div class="cvcats" role="tablist" aria-label="${esc(t('cv.cats'))}">${tab('all', t('cv.cat.all'))}${cats.map(c => tab(c, t('cv.cat.' + c))).join('')}</div>
      <ul class="cvlist" aria-live="polite">${list.map(d => { const added = have.indexOf(d.id) >= 0, name = titleOf(d.id);
        return `<li class="cvent" data-added="${added ? '1' : '0'}" data-key="${esc(d.id)}">
          <div class="cventx"><b class="cventt">${esc(name)}</b>
            <p class="cventd">${esc(t(d.desc))}</p>
            <p class="cventm"><span>${esc(t('cv.source'))} ${esc(sourceOf(d))}</span><span>${esc(t('cv.size'))} ${esc(sizeWord(d))}</span></p></div>
          ${added ? `<span class="cvadded">${icon('check', 13)}${esc(t('cv.added'))}</span>`
            : `<button type="button" class="btnG btnSm cvaddb" data-cvact="addw" data-id="${esc(d.id)}" aria-label="${esc(t('cv.addW', { w: name }))}">${icon('plus', 13)}<span>${esc(t('cv.addShort'))}</span></button>`}
        </li>`; }).join('') || `<li class="cvnone">${esc(t('cv.none'))}</li>`}</ul>
      <p class="cvdfoot">${esc(t('cv.libFoot'))}</p>`;
  }
  /* CV-02 (D-40, K37n0): from 1024 px the page gives the library its width (css/canvas.css) and the canvas reflows beside it, with
     6 columns from 1180 to 1366 px while it is open (libSix); its top is under the page head and the hint line, so Done and Cancel
     stay in reach; under 1024 px it is a sheet over a scrim.
     (CV-26): it lives right after the page head, so it comes next in the Tab order */
  function placeDrawer(){
    const el = document.getElementById('cvdrawer'); if(!el || el.hidden) return;
    const head = document.querySelector('.cvpage .cvhead'), tb = document.getElementById('topbar');
    const hint = document.getElementById('cvhint'), tbB = tb ? Math.round(tb.getBoundingClientRect().bottom) : 52;
    const hB = Math.max(head ? Math.round(head.getBoundingClientRect().bottom) : tbB, hint ? Math.round(hint.getBoundingClientRect().bottom) : 0);   /* under the head and the hint line */
    el.style.top = (window.innerWidth >= 1024 ? Math.max(tbB, hB) + 6 : tbB) + 'px';
  }
  function drawDrawer(){
    if(!S || !S.drawer) return;
    const el = document.getElementById('cvdrawer'); if(!el) return;
    el.dataset.live = '1'; el.hidden = false;
    if(window.EKO_MORPH && el.firstChild) window.EKO_MORPH.into(el, drawerHtml()); else el.innerHTML = drawerHtml();
    placeDrawer();
    if(window.EKO_HIT) window.EKO_HIT.schedule();
  }
  function openDrawer(){ if(!S || !S.edit || S.cols === 1) return; S.drawer = true; S.q = ''; S.cat = 'all'; redraw(); drawDrawer(); const q = document.getElementById('cvq'); if(q) q.focus(); }
  function closeDrawer(quiet){
    const el = document.getElementById('cvdrawer'); if(el){ el.hidden = true; el.innerHTML = ''; }
    if(S && S.drawer){ S.drawer = false; if(!quiet){ redraw(); focusLater('.cvbtn[data-cvact="add"]'); } }
  }

  /* The layout menu shows the role default and saved layouts. Studio can use a saved
     layout as a starting point. Viewers can manage their personal layouts here. */
  function menuHtml(){
    const E = window.EKO, t = E.t.bind(E), V = S.store.views, n = V.length, full = n >= MAXV, onNamed = !!viewOf(S.active);
    const item = (id, name, sub) => `<button type="button" role="menuitemradio" class="cvmi cvmlay" aria-checked="${(S.active || null) === (id || null)}" data-cvact="lpick" data-id="${esc(id || '')}">
        <span class="cvmck" aria-hidden="true">${(S.active || null) === (id || null) ? icon('check', 14) : ''}</span><span class="cvmnm">${esc(name)}</span>${sub ? `<span class="cvmsub">${esc(sub)}</span>` : ''}</button>`;
    const roleDetails = S.studio ? t('cv.l.opensDef') : [t('cv.l.fixed'), isDefault(null) ? t('cv.l.opensDef') : ''].filter(Boolean).join(' · ');
    const commands = S.studio ? '' : `
      <div class="cvmsep" role="separator"></div>
      <button type="button" role="menuitem" class="cvmi" data-cvact="lsave"${full ? ' aria-disabled="true"' : ''}>${icon('plus', 14)}<span>${esc(t('cv.l.saveAs'))}</span></button>
      ${full ? `<p class="cvmnote" role="note">${esc(t('cv.l.cap', { max: MAXV }))}</p>` : ''}
      <button type="button" role="menuitem" class="cvmi" data-cvact="lrename"${onNamed ? '' : ' aria-disabled="true"'}>${icon('doc', 14)}<span>${esc(t('cv.l.rename'))}</span></button>
      <button type="button" role="menuitem" class="cvmi" data-cvact="ldelete"${onNamed ? '' : ' aria-disabled="true"'}>${icon('trash', 14)}<span>${esc(t('cv.l.delete'))}</span></button>
      <button type="button" role="menuitemcheckbox" class="cvmi" data-cvact="ldefault" aria-checked="${onNamed && isDefault(S.active)}"${onNamed ? '' : ' aria-disabled="true"'}><span class="cvmck" aria-hidden="true">${isDefault(S.active) && onNamed ? icon('check', 14) : ''}</span><span>${esc(t('cv.l.openDef'))}</span></button>
      <button type="button" role="menuitem" class="cvmi" data-cvact="lreset">${icon('reset', 14)}<span>${esc(t('cv.l.reset'))}</span></button>`;
    return `<div class="cvmbox" role="menu" aria-label="${esc(t('cv.l.menu'))}">
      <p class="cvmhd">${esc(t('cv.l.menu'))}${S.studio ? '' : `<span>${esc(t('cv.l.count', { n, max: MAXV }))}</span>`}</p>
      <div class="cvmlist">${item(null, t('cv.l.role', { role: roleName(E) }), roleDetails)}
      ${V.map(v => item(v.id, v.name, !S.studio && v.isDefault ? t('cv.l.opensDef') : '')).join('')}</div>${commands}
    </div>`;
  }
  function placeMenu(){
    const el = document.getElementById('cvmenu'), b = document.querySelector('.cvlbtn'); if(!el || el.hidden) return;
    const sheet = window.innerWidth < 1024; el.dataset.sheet = sheet ? '1' : '0';
    if(sheet){ el.style.left = el.style.right = el.style.top = el.style.maxHeight = ''; return; }
    if(!b) return; const r = b.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 16);
    let x = rtl() ? r.left : r.right - w; x = Math.max(8, Math.min(window.innerWidth - w - 8, x));
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(r.bottom + 6) + 'px'; el.style.right = 'auto'; el.style.width = w + 'px';
    el.style.maxHeight = Math.max(200, Math.round(window.innerHeight - r.bottom - 14)) + 'px';   /* to the window's foot, never past it */
  }
  function drawMenu(){
    const el = document.getElementById('cvmenu'); if(!el || !S || !S.menu) return;
    el.dataset.live = '1'; el.hidden = false; el.innerHTML = menuHtml(); placeMenu();
  }
  function openMenu(){ if(!S || S.edit) return; S.menu = true; drawMenu(); redraw(); const f = document.querySelector('#cvmenu .cvmi[aria-checked="true"]') || document.querySelector('#cvmenu .cvmi'); if(f) f.focus(); }
  function closeMenu(quiet){
    const el = document.getElementById('cvmenu'); if(el){ el.hidden = true; el.innerHTML = ''; }
    if(S && S.menu){ S.menu = false; if(!quiet){ redraw(); focusLater('.cvlbtn'); } }
  }
  /* A viewer's layout choice is kept for this tab's session. */
  function show(id){
    if(!S) return;
    S.active = id || null;
    if(!S.studio) ss.set(activeKey(S.key), S.active || 'role');
    S.doc = docOf(S.active);
    if(S.edit){ S.draft = JSON.parse(JSON.stringify(S.doc)); S.start = shape(S.draft); }
    build(window.EKO); notice(S.active);
  }
  function setDefault(id){
    S.store.views.forEach(v => { v.isDefault = !!id && v.id === id; });
    saveStore(S.key, S.store);
  }
  const nextName = () => { const base = T('cv.l.mine'), have = S.store.views.map(v => v.name.toLowerCase()); if(have.indexOf(base.toLowerCase()) < 0) return base; for(let k = 2; k < 99; k++){ const n = base + ' ' + k; if(have.indexOf(n.toLowerCase()) < 0) return n; } return base; };
  /* K38c review #10: a name loses control characters (a right to left override showed a name reversed) and may not pose as a role default */
  const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f‎‏‪-‮⁦-⁩]/g, '').trim();
  const nameErr = (nm, except) => { const n = cleanName(nm); if(!n) return T('cv.l.errEmpty');
    const rolePre = T('cv.l.role', { role: '' }).trim().toLowerCase(); if(rolePre && n.toLowerCase().indexOf(rolePre) === 0) return T('cv.l.errRole'); if(n.length > 40) return T('cv.l.errLong'); if(S.store.views.some(v => v.id !== except && v.name.toLowerCase() === n.toLowerCase()) || n.toLowerCase() === T('cv.l.role', { role: roleName(window.EKO) }).toLowerCase()) return T('cv.l.errDup'); return ''; };
  /* Save as (from the menu: the layout shown; from Done on the role default: the changes). At the cap the dialog says so */
  function askName(mode, then){
    const full = S.store.views.length >= MAXV, t = T;
    if(mode === 'rename'){ const v = viewOf(S.active); if(!v) return;
      dialog({ title: t('cv.l.renameT'), input: v.name, buttons: [['cancel', t('cv.cancel')], ['ok', t('cv.l.renameOk'), 1]], answer(k, val){ if(k !== 'ok') return true; const e = nameErr(val, v.id); if(e) return e;
        v.name = cleanName(val); v.updated = stamp(); saveStore(S.key, S.store); redraw(); toast(t('cv.l.renamed', { name: v.name })); return true; } }); return; }
    if(full){
      /* K38c review #6: at the cap the changes can still be kept, in place of a saved layout the user picks */
      if(mode === 'done'){
        dialog({ title: t('cv.l.doneT'), desc: t('cv.l.capDone', { max: MAXV }), select: S.store.views.map(v => [v.id, v.name]), selectLabel: t('cv.l.replaceLbl'),
          buttons: [['back', t('cv.l.back')], ['discard', t('cv.ask.discard')], ['replace', t('cv.l.replaceOk'), 1]],
          answer(k, val){ if(k === 'discard'){ finishEdit(); toast(t('cv.discarded')); if(then) then(); else redraw(); return true; }
            if(k !== 'replace' && k !== 'ok') return true;
            const v = viewOf(val); if(!v) return t('cv.l.errPick');
            const keep = { doc: v.doc, updated: v.updated };
            v.doc = saveDoc(S.draft); v.doc.set = S.cfg.version || 1; v.updated = stamp();
            if(!saveStore(S.key, S.store)){ v.doc = keep.doc; v.updated = keep.updated; return t('cv.saveFail'); }
            S.active = v.id; ss.set(activeKey(S.key), v.id); S.doc = docOf(S.active); finishEdit();
            toast(t('cv.l.replaced', { name: v.name })); if(then) then(); else redraw(); return true; } });
        return;
      }
      dialog({ title: t('cv.l.saveT'), desc: t('cv.l.cap', { max: MAXV }), buttons: [['cancel', t('cv.l.close'), 1]], answer(){ return true; } }); return; }
    dialog({ title: t(mode === 'done' ? 'cv.l.doneT' : 'cv.l.saveT'), desc: t(mode === 'done' ? 'cv.l.doneD' : 'cv.l.saveD', { role: roleName(window.EKO) }), input: nextName(),
      buttons: mode === 'done' ? [['back', t('cv.l.back')], ['ok', t('cv.l.saveOk'), 1]] : [['cancel', t('cv.cancel')], ['ok', t('cv.l.saveOk'), 1]],
      answer(k, val){ if(k !== 'ok') return true; const e = nameErr(val); if(e) return e;
        const doc = saveDoc(mode === 'done' ? S.draft : present()); doc.set = S.cfg.version || 1;
        const first = !S.store.views.some(v => v.isDefault), v = { id: newId(), name: cleanName(val), created: stamp(), updated: stamp(), isDefault: first, doc };
        S.store.views.push(v);
        if(!saveStore(S.key, S.store)){ S.store.views.pop(); return t('cv.saveFail'); }
        S.active = v.id; ss.set(activeKey(S.key), v.id); S.doc = docOf(S.active);
        if(mode === 'done') finishEdit(); else build(window.EKO);
        toast(t(first ? 'cv.l.savedDef' : 'cv.l.saved', { name: v.name }));
        if(then) then(); else redraw(); return true; } });
  }
  function askDelete(){
    const v = viewOf(S.active); if(!v) return; const t = T;
    dialog({ title: t('cv.l.deleteT', { name: v.name }), desc: t(v.isDefault ? 'cv.l.deleteDdef' : 'cv.l.deleteD'), buttons: [['cancel', t('cv.cancel')], ['ok', t('cv.l.deleteOk'), 1]],
      answer(k){ if(k !== 'ok') return true; S.store.views = S.store.views.filter(x => x.id !== v.id); saveStore(S.key, S.store); show(null); redraw(); toast(t('cv.l.deleted', { name: v.name })); return true; } });
  }

  /* ------------------------------ dialogs ------------------------------ */
  function dialog(o){
    dlgDo = o;
    let el = document.getElementById('cvdlg');
    if(!el){ el = document.createElement('div'); el.id = 'cvdlg'; el.className = 'cvask'; layer().appendChild(el); }
    el.innerHTML = `<form class="cvaskbox" role="dialog" aria-modal="true" aria-labelledby="cvdlgt"${o.desc ? ' aria-describedby="cvdlgd"' : ''} novalidate>
      <h2 id="cvdlgt">${esc(o.title)}</h2>${o.desc ? `<p id="cvdlgd">${esc(o.desc)}</p>` : ''}
      ${o.input != null ? `<label class="cvfld"><span>${esc(T('cv.l.name'))}</span><input type="text" id="cvdlgin" maxlength="40" autocomplete="off" value="${esc(o.input)}"></label><p class="cverr2" id="cvdlgerr" role="alert"></p>` : ''}
      ${o.select ? `<label class="cvfld"><span>${esc(o.selectLabel || '')}</span><select id="cvdlgsel">${o.select.map(s => `<option value="${esc(s[0])}">${esc(s[1])}</option>`).join('')}</select></label><p class="cverr2" id="cvdlgerr" role="alert"></p>` : ''}
      <div class="cvaskf">${o.buttons.map(b => `<button type="${b[2] ? 'submit' : 'button'}" class="${b[2] ? 'btnP' : 'btnG'}" data-cvdlg="${esc(b[0])}">${esc(b[1])}</button>`).join('')}</div></form>`;
    const inp = el.querySelector('#cvdlgin'), sel = el.querySelector('#cvdlgsel');
    if(inp){ inp.focus(); inp.select(); } else if(sel) sel.focus(); else { const b = el.querySelector('[data-cvdlg]'); if(b) b.focus(); }
  }
  function closeDlg(){ const el = document.getElementById('cvdlg'); if(el) el.remove(); dlgDo = null; }
  function dlgAnswer(k){
    const o = dlgDo; if(!o) return; const inp = document.getElementById('cvdlgin'), sel = document.getElementById('cvdlgsel');
    const r = o.answer(k, inp ? inp.value : sel ? sel.value : '');
    if(r === true){ closeDlg(); if(S && !S.edit) focusLater('.cvlbtn'); return; }
    const e = document.getElementById('cvdlgerr'); if(e) e.textContent = r || ''; if(inp){ inp.setAttribute('aria-invalid', 'true'); inp.focus(); }
  }

  /* ------------------- the phone: a list, no drag (one column) ------------------- */
  function sheetHtml(){
    const E = window.EKO, t = E.t.bind(E), shown = layoutFor(S.draft, 1, S.defs).map(i => i.id), rest = Object.keys(S.defs).filter(id => shown.indexOf(id) < 0);
    const row = (id, k, onNow) => { const d = S.defs[id], name = titleOf(id);
      return `<li class="cvrow" data-on="${onNow ? '1' : '0'}" data-key="${esc(id)}">
        <span class="cvrowt"><b>${esc(name)}</b><small>${esc(t(d.desc))}</small></span>
        ${onNow ? `<button type="button" class="cvmv" data-cvact="up" data-id="${esc(id)}" aria-label="${esc(t('cv.up', { w: name }))}"${k === 0 ? ' disabled' : ''}>${icon('chevU', 18)}</button>
        <button type="button" class="cvmv" data-cvact="down" data-id="${esc(id)}" aria-label="${esc(t('cv.down', { w: name }))}"${k === shown.length - 1 ? ' disabled' : ''}>${icon('chevD', 18)}</button>` : ''}
        <button type="button" class="cvsw" role="switch" aria-checked="${onNow ? 'true' : 'false'}" data-cvact="toggle" data-id="${esc(id)}" aria-label="${esc(t('cv.show', { w: name }))}"><i></i></button>
      </li>`; };
    /* K38c (D-39): the layouts in the phone list. Picking one puts it in the list for editing; Done saves into it */
    const V = S.store.views, onNamed = !!viewOf(S.active), lrow = (id, name) => `<li><button type="button" class="cvlrow" role="radio" aria-checked="${(S.active || null) === (id || null)}" data-cvact="lpick" data-id="${esc(id || '')}"><i aria-hidden="true"></i><span>${esc(name)}</span>${isDefault(id) ? `<small>${esc(t('cv.l.opensDef'))}</small>` : ''}</button></li>`;
    const saveButtons = `<button type="button" class="btnG" data-cvact="cancel"${S.saving ? ' disabled' : ''}>${esc(t('cv.cancel'))}</button><button type="button" class="btnP" data-cvact="done"${S.saving ? ' disabled' : ''}>${esc(saveLabel())}</button>`;
    return `<div class="cvsheetbox">
      <div class="cvsheetf cvsheettop"><h2 id="cvst">${esc(t('cv.customise'))}</h2><span class="msA"></span>
        ${saveButtons}</div>
      ${S.studio ? '' : `<section class="cvlsec" aria-labelledby="cvlsech"><h3 class="cvresth" id="cvlsech">${esc(t('cv.l.menu'))} <small>${esc(t('cv.l.count', { n: V.length, max: MAXV }))}</small></h3>
        <ul class="cvlrows" role="radiogroup" aria-labelledby="cvlsech">${lrow(null, t('cv.l.role', { role: roleName(E) }))}${V.map(v => lrow(v.id, v.name)).join('')}</ul>
        <div class="cvlacts"><button type="button" class="btnG" data-cvact="lsave"${V.length >= MAXV ? ' aria-disabled="true"' : ''}>${esc(t('cv.l.saveAs'))}</button>
          <button type="button" class="btnG" data-cvact="lrename"${onNamed ? '' : ' aria-disabled="true"'}>${esc(t('cv.l.rename'))}</button>
          <button type="button" class="btnG" data-cvact="ldelete"${onNamed ? '' : ' aria-disabled="true"'}>${esc(t('cv.l.delete'))}</button>
          <button type="button" class="btnG" role="switch" aria-checked="${onNamed && isDefault(S.active)}" data-cvact="ldefault"${onNamed ? '' : ' aria-disabled="true"'}>${esc(t('cv.l.openDef'))}</button>
          <button type="button" class="btnG" data-cvact="lreset">${esc(t('cv.l.reset'))}</button></div>
        ${V.length >= MAXV ? `<p class="cvsheetnote">${esc(t('cv.l.cap', { max: MAXV }))}</p>` : ''}</section>`}
      <p class="cvsheetnote">${esc(t(S.studio ? 'cv.project.phoneNote' : 'cv.phoneNote'))}</p>
      <ul class="cvrows">${shown.map((id, k) => row(id, k, true)).join('')}</ul>
      ${rest.length ? `<h3 class="cvresth">${esc(t('cv.notOn'))}</h3><ul class="cvrows">${rest.map(id => row(id, 0, false)).join('')}</ul>` : ''}
      <div class="cvsheetf"><button type="button" class="btnG" data-cvact="reset">${esc(t('cv.reset'))}</button><span class="msA"></span>
        ${saveButtons}</div>
      <div class="cvlive" role="status" aria-live="polite" aria-atomic="true"></div></div>`;
  }
  function drawSheet(){
    let el = document.getElementById('cvsheet'); if(!el) return;
    if(window.EKO_MORPH && el.firstChild) window.EKO_MORPH.into(el, sheetHtml()); else el.innerHTML = sheetHtml();
    if(window.EKO_HIT) window.EKO_HIT.schedule();
  }
  function openSheet(){
    let el = document.getElementById('cvsheet');
    if(!el){ el = document.createElement('div'); el.id = 'cvsheet'; el.className = 'cvsheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'cvst'); layer().appendChild(el); }
    drawSheet(); const b = el.querySelector('.cvlrow[aria-checked="true"], button:not([disabled])'); if(b) b.focus();
  }
  function closeSheet(){ const el = document.getElementById('cvsheet'); if(el) el.remove(); }
  const sheetSay = text => { const l = document.querySelector('#cvsheet .cvlive'); if(l){ l.textContent = ''; setTimeout(() => { l.textContent = text; }, 30); } };
  function listMove(id, d){
    const o = layoutFor(S.draft, 1, S.defs).map(i => i.id), k = o.indexOf(id), j = k + d; if(k < 0 || j < 0 || j >= o.length) return;
    o.splice(k, 1); o.splice(j, 0, id); S.draft.order = o; drawSheet();
    const b = document.querySelector('#cvsheet .cvmv[data-cvact="' + (d < 0 ? 'up' : 'down') + '"][data-id="' + id + '"]'), alt = document.querySelector('#cvsheet .cvmv[data-id="' + id + '"]:not([disabled])');
    if(b && !b.disabled) b.focus(); else if(alt) alt.focus();
    sheetSay(T('cv.say.listPos', { w: titleOf(id), n: j + 1, of: o.length }));
  }
  function listToggle(id){
    const shown = layoutFor(S.draft, 1, S.defs).map(i => i.id), isOn = shown.indexOf(id) >= 0;
    if(!S.draft.order) S.draft.order = shown.slice();
    if(isOn) S.undo = { draft: JSON.parse(JSON.stringify(S.draft)), id };
    setChange(id, !isOn); drawSheet();
    const b = document.querySelector('#cvsheet .cvsw[data-id="' + id + '"]'); if(b) b.focus();
    sheetSay(T(isOn ? 'cv.say.removed' : 'cv.say.added', { w: titleOf(id) }));
  }

  /* --------------- leaving with changes that are not saved (a page change, the browser's Back, Escape) --------------- */
  function ask(cont, kind){
    askCont = cont; const t = T, esc2 = kind === 'esc';
    let el = document.getElementById('cvask');
    if(!el){ el = document.createElement('div'); el.id = 'cvask'; el.className = 'cvask'; layer().appendChild(el); }
    el.innerHTML = `<div class="cvaskbox" role="alertdialog" aria-modal="true" aria-labelledby="cvaskt" aria-describedby="cvaskd">
      <h2 id="cvaskt">${esc(t(esc2 ? 'cv.ask.tEsc' : 'cv.ask.t'))}</h2><p id="cvaskd">${esc(t('cv.ask.d'))}</p>
      <div class="cvaskf"><button type="button" class="btnG" data-cvact="askStay">${esc(t('cv.ask.stay'))}</button>
        <button type="button" class="btnG" data-cvact="askLeave">${esc(t(esc2 ? 'cv.ask.discard' : 'cv.ask.leave'))}</button>
        <button type="button" class="btnP" data-cvact="askSave">${esc(t(esc2 ? 'cv.ask.saveStay' : 'cv.ask.save'))}</button></div></div>`;
    const b = el.querySelector('[data-cvact="askStay"]'); if(b) b.focus();
  }
  function closeAsk(){ const el = document.getElementById('cvask'); if(el) el.remove(); askCont = null; }
  /* the shell asks before it changes the page (E.go in js/app.js): true means "wait, the user is being asked" */
  function guard(cont){
    if(!S || !S.edit) return false;
    if(S.saving) return true;
    if(!dirty()){ S.edit = false; S.draft = null; closeDrawer(true); closeSheet(); document.documentElement.removeAttribute('data-cvedit'); return false; }
    ask(cont); return true;
  }
  function askAnswer(kind){
    const cont = askCont; closeAsk();
    if(kind === 'stay'){ const f = S && S.host.querySelector('.cvw'); if(f) f.focus(); return; }
    if(kind === 'save'){ endEdit(true, cont || (() => redraw())); return; }
    endEdit(false); if(cont) cont(); else { redraw(); focusLater('.cvbtn[data-cvact="edit"]'); }
  }
  /* the browser's Back while editing with changes: the step is undone, the question is asked, Leave takes the step again */
  window.addEventListener('popstate', ev => {
    if(popSwallow){ popSwallow = false; ev.stopImmediatePropagation(); return; }
    if(!S || !S.edit) return;
    if(!dirty()){ S.edit = false; S.draft = null; closeDrawer(true); closeSheet(); document.documentElement.removeAttribute('data-cvedit'); return; }
    ev.stopImmediatePropagation();
    const E = window.EKO, st = ev.state, here = E.navh ? E.navh.depth() : null;
    const d = st && st.k6 && typeof st.depth === 'number' && here != null && here !== st.depth ? here - st.depth : 1;
    popSwallow = true; try{ history.go(d); }catch(e){ popSwallow = false; }
    if(!S.saving) ask(() => { try{ history.go(-d); }catch(e){} });
  }, { signal: lifetime });
  window.addEventListener('beforeunload', ev => { if(dirty()){ ev.preventDefault(); ev.returnValue = ''; } }, { signal: lifetime });

  /* ------------------------------- the events ------------------------------- */
  const disabled = el => el.getAttribute('aria-disabled') === 'true' || el.disabled;
  const ACTS = {
    edit: startEdit,
    done(){ endEdit(true, () => redraw()); },
    cancel(){ endEdit(false); redraw(); focusLater('.cvbtn[data-cvact="edit"]'); },
    reset: resetDraft,
    add(){ if(S && S.drawer) closeDrawer(); else openDrawer(); },
    drawerClose(){ closeDrawer(); },
    addw(el){ addW(el.dataset.id); },
    remove(el){ removeW(el.dataset.id); },
    cat(el){ S.cat = el.dataset.v; drawDrawer(); },
    up(el){ listMove(el.dataset.id, -1); },
    down(el){ listMove(el.dataset.id, 1); },
    toggle(el){ listToggle(el.dataset.id); },
    askStay(){ askAnswer('stay'); }, askLeave(){ askAnswer('leave'); }, askSave(){ askAnswer('save'); },
    lmenu(){ if(S && S.menu) closeMenu(); else openMenu(); },
    lpick(el){ const id = el.dataset.id || null; if(S.edit && S.cols === 1){ show(id); drawSheet(); sheetSay(T('cv.l.picked', { name: activeName(window.EKO) })); return; } closeMenu(true); show(id); redraw(); focusLater('.cvlbtn'); say(T('cv.l.picked', { name: activeName(window.EKO) })); },
    lsave(el){ if(disabled(el)){ toast(T('cv.l.cap', { max: MAXV }), 'warn'); return; } closeMenu(true); askName(S.edit ? 'done' : 'save'); },
    lrename(el){ if(disabled(el)) return; closeMenu(true); askName('rename'); },
    ldelete(el){ if(disabled(el)) return; closeMenu(true); askDelete(); },
    ldefault(el){ if(disabled(el)) return; const now = isDefault(S.active); setDefault(now ? null : S.active); if(S.edit && S.cols === 1) drawSheet(); else drawMenu(); toast(T(now ? 'cv.l.defOff' : 'cv.l.defOn', { name: activeName(window.EKO) })); },
    lreset(){ setDefault(null); closeMenu(true); show(null); if(S.edit && S.cols === 1) drawSheet(); else redraw(); toast(T('cv.l.resetDone', { role: roleName(window.EKO) })); }
  };
  document.addEventListener('click', ev => {
    const d = ev.target && ev.target.closest ? ev.target.closest('[data-cvdlg]') : null;
    if(d){ ev.preventDefault(); dlgAnswer(d.dataset.cvdlg); return; }
    const u = ev.target && ev.target.closest ? ev.target.closest('[data-act="cvUndo"]') : null;
    if(u){ undoRemove(); return; }
    const el = ev.target && ev.target.closest ? ev.target.closest('[data-cvact]') : null;
    if(!el || el.disabled){ if(S && S.menu && !(ev.target.closest && ev.target.closest('#cvmenu'))) closeMenu(true), redraw(); return; }
    const f = ACTS[el.dataset.cvact]; if(!f) return;
    if(S?.saving || (!S && !/^ask/.test(el.dataset.cvact))) return;
    ev.preventDefault(); f(el);
  }, { signal: lifetime });
  document.addEventListener('submit', ev => { if(ev.target && ev.target.closest && ev.target.closest('#cvdlg')){ ev.preventDefault(); dlgAnswer('ok'); } }, { signal: lifetime });
  /* under 1024 px the library and the layout menu are sheets over a scrim: a press on the scrim closes them */
  document.addEventListener('click', ev => { if(!S || !ev.target) return; if(S.drawer && ev.target.id === 'cvdrawer' && window.innerWidth < 1024) closeDrawer(); if(S.menu && ev.target.id === 'cvmenu') closeMenu(); }, { signal: lifetime });
  document.addEventListener('input', ev => { if(S && ev.target && ev.target.id === 'cvq'){ S.q = ev.target.value; drawDrawer(); const l = document.querySelector('#cvdrawer .cvlist'); if(l) l.scrollTop = 0; } }, { signal: lifetime });   /* K38c (CV-18) */
  document.addEventListener('scroll', () => { if(S && S.drawer) placeDrawer(); if(S && S.menu) placeMenu(); }, { capture: true, signal: lifetime });
  document.addEventListener('keydown', ev => {
    if(!S || S.saving) return;
    const ae = ev.target;
    /* the dialogs and the menu first */
    if(document.getElementById('cvdlg')){ if(ev.key === 'Escape'){ ev.preventDefault(); ev.stopPropagation(); dlgAnswer(dlgDo && dlgDo.buttons[0][0]); } return; }
    if(S.menu){
      const items = [...document.querySelectorAll('#cvmenu .cvmi')], k = items.indexOf(document.activeElement);
      if(ev.key === 'Escape' || ev.key === 'Tab'){ if(ev.key === 'Escape') ev.preventDefault(); ev.stopPropagation(); closeMenu(); return; }
      if(ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Home' || ev.key === 'End'){ ev.preventDefault(); ev.stopPropagation();
        const j = ev.key === 'Home' ? 0 : ev.key === 'End' ? items.length - 1 : (k + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; if(items[j]) items[j].focus(); return; }
      return;
    }
    if(!S.edit) return;
    if(ev.key === 'Escape'){
      if(document.getElementById('cvask')){ ev.preventDefault(); ev.stopPropagation(); askAnswer('stay'); return; }
      if(S.drawer){ ev.preventDefault(); ev.stopPropagation(); closeDrawer(); return; }
      /* K38c (CV-09): Escape with changes asks, as a page change and the browser's Back do */
      if(ae && ae.closest && (ae.closest('.cvhost') || ae.closest('.cvhead') || ae.closest('#cvsheet') || ae.closest('#ekonav') || ae.closest('#topbar') || ae === document.body)){ ev.preventDefault(); ev.stopPropagation(); if(dirty()) ask(null, 'esc'); else ACTS.cancel(); }
      return;
    }
    /* K38c review #11: Ctrl+Z (Cmd+Z) undoes the last removal while customising, as the toast's Undo does */
    if((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && (ev.key === 'z' || ev.key === 'Z') && S.undo && !(ae && /^(INPUT|TEXTAREA)$/.test(ae.tagName))){ ev.preventDefault(); ev.stopPropagation(); undoRemove(); return; }
    const c = ae && ae.closest ? ae.closest('.cvw') : null;
    if(!c || ae !== c) return;
    const id = c.getAttribute('data-cvw'), r = rtl();
    const dir = { ArrowLeft: r ? 'end' : 'start', ArrowRight: r ? 'start' : 'end', ArrowUp: 'up', ArrowDown: 'down' }[ev.key];
    if(dir){ ev.preventDefault(); ev.stopPropagation(); if(ev.shiftKey) keySize(id, dir); else keyMove(id, dir);
      const f = S.host.querySelector('.cvw[data-cvw="' + id + '"]'); if(f && document.activeElement !== f) f.focus(); if(f && f.scrollIntoView) f.scrollIntoView({ block: 'nearest' }); }
    else if(ev.key === 'Delete' || ev.key === 'Backspace'){ ev.preventDefault(); ev.stopPropagation(); removeW(id); }
  }, { capture: true, signal: lifetime });
  let rz = 0;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if(S && window.EKO && (colsNow() !== S.cols || libSix() !== !!S.lib6 || compactOf() !== S.compact)) redraw(); if(S){ placeDrawer(); placeMenu(); } }, 140); }, { signal: lifetime });

  /* after every render of the shell: mount the canvas on its page, or keep it in step (the persona, the language, the
     column count, the density), and draw each widget body again from the present data */
  function after(E){
    const pg = E.state.pageId, cfg = cfgOf(E, pg);
    let host = document.getElementById('cvhost-' + pg);
    /* Studio: its render rebuilds the page's HTML (no morph), so the live host is put back in place of the fresh empty one,
       as app.js does for the 3D viewer's #enginehost; the grid, a drag and edit mode stay */
    if(S && host && S.host !== host && S.pageId === pg && S.host.dataset.live === '1' && cfg){ host.replaceWith(S.host); host = S.host; }
    if(S && (!host || !cfg || S.host !== host || !document.body.contains(S.host))) teardown();
    if(!host || !cfg) return;
    if(!S){ mount(E, host, cfg); return; }
    if(keyOf(E, pg) !== S.key || setupKey(E, cfg) !== S.setupKey){ const was = S.edit; teardown(); mount(E, host, cfg); if(was){ toast(T('cv.dropped'), 'warn'); setTimeout(redraw, 0); } return; }
    if(S.drawer) drawDrawer(); else { const d = document.getElementById('cvdrawer'); if(d && !d.hidden){ d.hidden = true; d.innerHTML = ''; } }
    if(S.menu) drawMenu();
    if(colsNow() !== S.cols || libSix() !== !!S.lib6){
      const toPhone = colsNow() === 1, f = document.activeElement && document.activeElement.closest ? document.activeElement.closest('.cvw') : null;
      /* K38c (CV-16): the library stays open across a column change (it closes for the phone's list) */
      const keepLib = S.drawer && !toPhone; closeDrawer(true); closeMenu(true);
      if(keepLib) S.drawer = true;   /* K37n0: the library is open again before the build, so the build takes its 6 columns (D-40) */
      build(E, f ? f.getAttribute('data-cvw') : null);
      if(keepLib){ S.drawer = true; drawDrawer(); }
      if(S.edit){ if(toPhone) openSheet(); else closeSheet(); }
      setTimeout(redraw, 0);
      return;
    }
    if(E.lang !== S.lang || rtl() !== S.dir || compactOf() !== S.compact){ build(E); drawDrawer(); if(S.menu) drawMenu(); if(document.getElementById('cvsheet')) drawSheet(); return; }
    if(S.host.dataset.busy === '1') return;   /* a drag is in hand: the bodies wait for its end */
    bodies(E);
  }

  /* quiet: every open part closed and edit mode left with nothing saved, no toast (the click audit's reset between two clicks) */
  function quiet(){
    if(!S) return; closeDlg(); closeAsk(); closeMenu(true);
    if(S.edit){ S.edit = false; S.draft = null; S.start = ''; S.undo = null; closeDrawer(true); closeSheet(); document.documentElement.removeAttribute('data-cvedit'); build(window.EKO); }
  }
  lifetime?.addEventListener('abort', () => { clearTimeout(rz); teardown(); }, { once: true });
  return { register, on, page, after, guard, editing, dirty, quiet, ACTS, LAYOUT, STORE, keyOf, PREFIX, MAXV,
    state: () => S, layout: () => S ? current() : null, doc: () => S ? JSON.parse(JSON.stringify(present())) : null,
    views: () => S ? JSON.parse(JSON.stringify(S.store)) : null, active: () => S ? S.active : null };
})();
