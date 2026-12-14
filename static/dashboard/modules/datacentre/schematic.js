/* Data Centre plug-in: the Schematic page. One drawing of the site, in power, chilled water and air, with the active
   alarms beside it. Loaded after module.js, which gives the menu entry, the page and the shared helpers. Every sample
   name and figure comes from demo-data.js. The drawing keeps left to right in both languages; only its words change. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || P.WIDGETS.dcSchem) return;
  const { esc, t, word, num, info, active, worst, worstFirst, raisedMs, hhmm, iso, tgDay, sameDay, hallName, later, NBSP, DAY_MS } = U;

  const WORDS = [
    ['title', 'Schematic', 'المخطط'],
    ['sub', 'How power, chilled water and air reach each hall', 'كيف تصل الطاقة والمياه المبردة والهواء إلى كل قاعة'],
    ['replay', 'Replay on Power events', 'إعادة العرض في أحداث الطاقة'],
    ['rpBack', 'Back to Schematic', 'العودة إلى المخطط'],
    ['ass', 'Show assumed links', 'إظهار الروابط المفترضة'],
    ['alarms', 'Active alarms', 'الإنذارات النشطة'],
    ['noAlarms', 'No active alarms', 'لا إنذارات نشطة'],
    ['show', 'Show', 'عرض'],
    ['power', 'Power', 'الكهرباء'],
    ['cool', 'Cooling', 'التبريد'],
    ['all', 'All', 'الكل'],
    ['legend', 'Legend', 'مفتاح الرموز'],
    ['cs', 'Chilled water supply', 'إمداد المياه المبردة'],
    ['cr', 'Chilled water return', 'عودة المياه المبردة'],
    ['assumed', 'Assumed', 'مفترض'],
    ['offNow', 'Off now', 'متوقف الآن'],
    ['air', 'Air', 'الهواء'],
    ['back', 'Back to {p}', 'العودة إلى {p}'],
    ['reset', 'Reset view', 'إعادة ضبط العرض'],
    ['fit', 'Fit', 'ملاءمة'],
    ['zin', 'Zoom in', 'تكبير'],
    ['zout', 'Zoom out', 'تصغير'],
    ['p.critical', 'Critical', 'حرج'],
    ['p.high', 'High', 'مرتفع'],
    ['p.medium', 'Medium', 'متوسط'],
    ['p.planned', 'Planned', 'مخطط'],
    ['window', 'Planned window {f} to {to}', 'نافذة مخططة من {f} إلى {to}'],
    ['roof', 'Roof fans ({note}) {a} of {b} running', 'مراوح السطح ({note}) {a} من {b} تعمل'],
    ['loop', 'Chilled water loop', 'حلقة المياه المبردة'],
    ['row', 'Row {r}', 'الصف {r}'],
    ['rowHall', 'Row {r}, {h}', 'الصف {r}، {h}'],
    ['max', 'max {v}', 'الأعلى {v}'],
    ['degC', '{v} °C', '{v} °م'],
    ['kw', '{v} kW', '{v} ك.و'],
    ['kwOf', '{a} of {b} kW', '{a} من {b} ك.و'],
    ['min', '{v} min', '{v} د'],
    ['pct', '{v} %', '{v} ٪'],
    ['racksHot', '{n} racks above {l} °C', '{n} خزانة فوق {l} °م'],
    ['rackHot', '1 rack above {l} °C', 'خزانة واحدة فوق {l} °م'],
    ['racksShort', '{n} racks', '{n} خزانة'],
    ['rackShort', '1 rack', 'خزانة واحدة'],
    ['saHigh', 'Supply air above limit', 'هواء الإمداد فوق الحد'],
    ['saShort', 'Above limit', 'فوق الحد'],
    ['strip', 'Strip at {p} %', 'الشريط عند {p} ٪'],
    ['stripShort', 'Strip {p} %', 'الشريط {p} ٪'],
    ['stale', 'No data since {t}', 'لا بيانات منذ {t}'],
    ['tripped', 'Tripped', 'مفصول'],
    ['stopped', 'Stopped', 'متوقفة'],
    ['standby', 'Standby', 'احتياطي'],
    ['rows', 'Rows {l} · {kw} kW', 'الصفوف {l} · {kw} ك.و'],
    ['genBus', 'Generator bus', 'ناقل المولدات'],
    ['gens', 'Generators {a} of {b}', 'المولدات {a} من {b}'],
    ['lvBoard', 'LV board', 'لوحة ج.م'],
    ['sectionA', 'Section A', 'القسم A'],
    ['sectionB', 'Section B', 'القسم B'],
    ['mvBreaker', 'MV breaker', 'قاطع الجهد المتوسط'],
    ['kv', '{v} kV', '{v} ك.ف'],
    ['volts', '{v} V', '{v} ف'],
    ['mechBoard', 'Mechanical board', 'اللوحة الميكانيكية'],
    ['zMsb', 'Main switchboard (simplified, assumed)', 'لوحة التوزيع الرئيسية (مبسطة، مفترضة)'],
    ['zYard', 'Yard', 'الساحة'],
    ['zMech', 'Mechanical', 'المعدات الميكانيكية'],
    ['manifold', 'Manifold', 'المشعب'],
    ['duty', 'duty', 'عاملة'],
    ['cduStandby', 'standby', 'احتياطية'],
    ['podRacks', '{n} racks · {a} to {b}', '{n} خزائن · {a} إلى {b}'],
    ['drag', 'Wheel zooms toward the pointer; drag pans.', 'العجلة تكبر نحو المؤشر، والسحب يحرك المخطط.']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.sc.' + k] = en; I.ar['dc.sc.' + k] = ar; });

  const w = (E, key, vars) => t(E, 'dc.sc.' + key, vars);
  const arabic = s => /[؀-ۿ]/.test(s);
  /* words with Arabic in them read right to left inside the left to right drawing */
  const tx = s => esc(arabic(s) ? '⁧' + s + '⁩' : s);
  const n1 = v => Math.round(v * 10) / 10;

  /* ------------------------------------------------------------------- the view */
  /* width: the drawing is laid out as wide as the canvas, between these. zoom and pan, kept over redraws */
  const MIN_W = 880, MAX_W = 1346;
  const S = { W: MAX_W, H: 1052, ch: 0, cw: 0, V: { k: 1, x: 0, y: 0 }, drag: null, moved: false, focus: null, listTop: 0, panelTop: 0, panelOf: null, room: 0, roomFor: null };
  const viewOf = E => ['power', 'cool'].includes(E.state.dcScView) ? E.state.dcScView : 'all';
  const assumedOn = E => E.state.dcScAss !== false;
  const legendOn = E => E.state.dcScLeg != null ? E.state.dcScLeg : (window.innerWidth || 0) >= 1680;
  /* set while a draw runs: the trace on screen, and the halls whose air is drawn */
  let TR = null, AIR = new Set();
  const key = (from, to) => from + '>' + to;
  const lit = keys => !!TR && !!keys && keys.some(k => TR.edges.has(k));
  /* a mark under a trace: on the path, or dimmed. Zone titles and the loop's header (its lines say it) are neither */
  function traced(E, id){
    if(!TR || id === 'CHW-LOOP' || (id.startsWith('z:') && id !== 'z:roof')) return null;
    let on = TR.nodes.has(id);
    if(id.startsWith('row:')){
      const hall0 = 'hall:' + id.slice(4).split('-')[0];
      on = TR.dir === 'down' ? TR.nodes.has(hall0) : TR.id === id || TR.id === hall0;
    }
    return on ? { 'data-on': true } : E.state.dcScSel === id ? null : { 'data-dim': true };
  }
  /* the generator box stands for every set */
  const markOf = (E, id) => E.data.dataCentre.power.gens.units.some(u => u.id === id) ? E.data.dataCentre.power.gens.id : id;

  /* ------------------------------------------------------------------ the facts */
  function facts(E){
    const dc = E.data.dataCentre, sc = dc.schematic, P0 = dc.power;
    const node = id => P0.nodes.find(n => n.id === id) || {};
    const live = active(E), now = E.nowMs();
    const rows = [];
    dc.thermal.halls.forEach(h => h.rows.forEach(r => rows.push({ key: 'row:' + h.hall + '-' + r.id, hall: h.hall, row: r.id, racks: r.racks })));
    const rowOfRack = id => rows.find(r => r.racks.some(k => k.id === id));
    const of = ids => live.filter(a => ids.includes(a.asset)).sort(worstFirst);
    const window0 = (dc.work || []).map(work => ({ work, from: now - work.startedAgo * 60000, to: now + work.endsIn * 60000 }))[0] || null;
    const planned = id => window0 && window0.work.asset === id ? window0 : null;
    const chillers = dc.depends.cooling.chillers.map(id => {
      const a = of([id])[0] || null, tripped = !!a && a.kind === 'tripped';
      return Object.assign({ id, a, tripped, standby: !tripped && dc.depends.cooling.standby.includes(id) }, sc.chillers[id]);
    });
    const fans = live.filter(a => a.asset.startsWith(sc.fans.prefix)).sort(worstFirst);
    const F = { dc, sc, node, rows, rowOfRack, of, live, window0, planned, chillers, fans, running: sc.fans.total - fans.filter(a => a.kind === 'stopped').length };
    F.rowsOf = hall => rows.filter(r => r.hall === hall);
    F.rowAlarms = r => of(r.racks.map(k => k.id));
    F.hallTone = hall => { const a = worst(of(F.rowsOf(hall).reduce((ids, r) => ids.concat(r.racks.map(k => k.id)), [sc.supply[hall]]))); return a ? a.sev : null; };
    return F;
  }

  /* what a mark says about its worst alarm: the tag on the drawing, and the shorter form in the list */
  function says(E, F, a, row){
    const mark = F.sc.marks[a.asset] || {};
    if(row){
      const hot = F.rowAlarms(row).filter(x => x.inletLimitC);
      if(hot.length){
        const vars = { n: hot.length, l: hot[0].inletLimitC }, one = hot.length === 1;
        return { tag: w(E, one ? 'rackHot' : 'racksHot', vars), short: w(E, one ? 'rackShort' : 'racksShort', vars) };
      }
    }
    if(a.kind === 'stale'){
      const silent = w(E, 'stale', { t: hhmm(a.silentSinceMs || Date.parse(a.silentSince) || raisedMs(a)) });
      return { tag: silent, short: silent };
    }
    if(mark.stripPct) return { tag: w(E, 'strip', { p: mark.stripPct }), short: w(E, 'stripShort', { p: mark.stripPct }) };
    if(Object.values(F.sc.supply).includes(a.asset)) return { tag: w(E, 'saHigh'), short: w(E, 'saShort') };
    const own = mark.en ? word(E, mark) : a.kind === 'tripped' ? w(E, 'tripped') : a.kind === 'stopped' ? w(E, 'stopped') : word(E, a, 'short') || word(E, a, 'plain');
    return { tag: own, short: own };
  }

  /* ------------------------------------------------------------- drawing parts */
  const attr = o => Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => ` ${k}="${v === true ? 1 : v}"`).join('');
  const text = (x, y, s, cls, anchor) => `<text x="${n1(x)}" y="${n1(y)}"${cls ? ` class="${cls}"` : ''}${anchor ? ` text-anchor="${anchor}"` : ''}>${tx(s)}</text>`;
  const rect = (x, y, wd, h, cls, rx, more) => `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(wd)}" height="${n1(h)}" rx="${rx == null ? 6 : rx}" class="${cls}"${more ? attr(more) : ''}/>`;
  /* a line: sys power, cs (supply), cr (return). a: assumed. off: not carrying now. A casing under it keeps crossings apart */
  const line = (d, sys, o = {}) => `<path class="dcScCase" d="${d}"${attr({ 'data-sys': sys, 'data-a': o.a })}/><path class="dcScLn" d="${d}"${attr({ 'data-sys': sys, 'data-a': o.a, 'data-off': o.off, 'data-on': o.on || lit(o.e) })}/>`;
  const dot = (x, y, e) => `<circle class="dcScDot" cx="${n1(x)}" cy="${n1(y)}" r="3"${attr({ 'data-on': lit(e) })}/>`;
  /* flow arrows along a straight pipe, from its first end to its second */
  function flow(x1, y1, x2, y2, on){
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    let out = '';
    for(let at = 40; at < len - 12; at += 78){
      const x = x1 + ux * at, y = y1 + uy * at;
      out += `<path class="dcScFlow"${attr({ 'data-on': on })} d="M${n1(x - ux * 3 + uy * 3)} ${n1(y - uy * 3 - ux * 3)}L${n1(x + ux * 2)} ${n1(y + uy * 2)}L${n1(x - ux * 3 - uy * 3)} ${n1(y - uy * 3 + ux * 3)}"/>`;
    }
    return out;
  }
  const pipe = (x1, y1, x2, y2, sys, e) => line(`M${n1(x1)} ${n1(y1)}L${n1(x2)} ${n1(y2)}`, sys, { e }) + flow(x1, y1, x2, y2, lit(e));
  const square = (x, y, size, cls) => rect(x, y, size, size, 'dcScBk' + (cls ? ' ' + cls : ''), 1);

  /* priority marks, as on every page: a round, a triangle, a square, and a spanner for planned work */
  function mark(pri, x, y){
    const at = `transform="translate(${n1(x)} ${n1(y)})"`;
    if(pri === 'planned') return `<path class="dcScWr" ${at} d="M10.5 2.2a3.4 3.4 0 0 0-3.9 4.4L2.4 10.8a1.3 1.3 0 0 0 1.8 1.8l4.2-4.2a3.4 3.4 0 0 0 4.4-3.9l-2 2-1.8-.5-.5-1.8z"/>`;
    const shape = pri === 'critical' ? '<circle cx="7" cy="7" r="6.5"/>' : pri === 'high' ? '<path d="M7 .6L13.7 12.6H.3z"/>' : '<rect x="1" y="1" width="12" height="12" rx="2"/>';
    return `<g class="dcScPri" data-p="${pri}" ${at}>${shape}<path class="dcScBang" d="M7 ${pri === 'high' ? '4.6V8.4M7 10.2V10.9' : '3.6V8M7 9.9V10.6'}"/></g>`;
  }
  /* an alarm's words on the drawing. solid: a tripped unit. Its width is set again once the text can be measured */
  function tag(x, y, pri, words, solid){
    const wide = words.length * 6.3 + (solid ? 18 : 30);
    return `<g class="dcScTag" data-p="${pri}"${solid ? ' data-solid="1"' : ''}>${rect(x, y, wide, 20, 'dcScTagB', 5)}${solid ? '' : mark(pri, x + 6, y + 3)}${text(x + (solid ? 9 : 24), y + 14, words, 'dcScTagT')}</g>`;
  }
  /* a thing in the drawing that can be pressed */
  const hit = (E, id, label, inner, more = {}) => `<g class="dcScHit" data-act="dcScSel" data-v="${esc(id)}" tabindex="0" role="button" aria-label="${esc(label)}"${attr(Object.assign({ 'data-sel': !!E.state.dcScSel && markOf(E, E.state.dcScSel) === id }, traced(E, id), more))}>${inner}</g>`;
  /* a box with its status bar down the start side */
  const bar = (x, y, h, pri) => pri ? rect(x + 2, y + 6, 3, h - 12, 'dcScBar', 1.5, { 'data-p': pri }) : '';
  function box(E, id, x, y, wd, h, inner, o = {}){
    return hit(E, id, o.label || id, rect(x, y, wd, h, 'dcScBox', 7, { 'data-asm': o.asm, 'data-planned': o.pri === 'planned' }) + bar(x, y, h, o.pri === 'planned' ? null : o.pri) + inner, { 'data-st': o.pri });
  }
  const zone = (x, y, wd, h, assumed) => rect(x, y, wd, h, 'dcScZone', 8, { 'data-asm': assumed });
  /* a zone's title: pressing it lists the zone's equipment */
  const zoneTitle = (E, z, x, y, words, dashed) => hit(E, 'z:' + z, words, rect(x + 8, y + 8, words.length * 6.4 + 12, 21, 'dcScZoneT', 4, { 'data-asm': dashed }) + text(x + 14, y + 23, words, 'dcScH'));

  /* ------------------------------------------------------------------ geometry */
  function columns(F, W){
    const m = 12, gap = 12, riser = 51, h = (W - 2 * m - 2 * gap - riser) / 4;
    const rooms = F.sc.rooms.slice(0, 2), x = {};
    rooms.forEach((room, p) => room.halls.forEach((hall, i) => { x[hall] = m + p * (2 * h + gap + riser) + i * (h + gap); }));
    const pairW = 2 * h + gap, pair = [m, m + pairW + riser];
    return { m, gap, h, x, rooms, pairW, pair, mid: m + pairW + riser / 2, pad: h < 260 ? 8 : 16 };
  }
  const feedNodes = (F, type, feed) => F.dc.power.nodes.filter(n => n.type === type && (!feed || n.feed === feed));
  const pduOf = (F, hall, feed) => feedNodes(F, 'pdu', feed).find(n => n.hall === hall);
  const upsOf = (F, pdu) => (F.dc.power.links.find(l => l[1] === pdu) || [])[0];
  const off = (F, pdu) => !!F.planned(pdu);

  /* the loop's own links: from each chiller into it, and from it to each hall */
  const loopLinks = F => { const c = F.dc.depends.cooling; return c.chillers.map(id => key(id, c.loop.id)).concat(c.halls.map(h => key(c.loop.id, 'hall:' + h))); };

  /* ---------------------------------------------------------------- roof, loop */
  function roof(E, F, G, y){
    const words = w(E, 'roof', { note: word(E, F.sc.fans), a: F.running, b: F.sc.fans.total }), a = F.fans[0];
    const label = a ? a.asset + ' · ' + says(E, F, a).tag : '';
    const tagAt = Math.min(G.m + 16 + words.length * 6 + 12, S.W - 200);
    return hit(E, 'z:roof', words, rect(G.m, y, S.W - 2 * G.m, 36, 'dcScRoof', 8) + text(G.m + 16, y + 23, words, 'dcScH'))
      + (a ? hit(E, a.asset, label, tag(tagAt, y + 8, a.sev, label), { 'data-st': a.sev }) : '');
  }
  /* the headers above the halls, with the riser between the two pairs and a branch down into each hall */
  function header(E, F, G, y, downTo){
    const from = G.pair[0] + 16, to = G.pair[1] + G.pairW - 16, sy = y, ry = y + 16;
    const all = loopLinks(F), loop = F.dc.depends.cooling.loop.id;
    let out = text(from, y - 11, w(E, 'loop') + '  ' + F.sc.header, 'dcScDim');
    out += pipe(G.mid - 8, sy, from, sy, 'cs', all) + pipe(G.mid - 8, sy, to, sy, 'cs', all) + pipe(from, ry, G.mid - 8, ry, 'cr', all) + pipe(to, ry, G.mid + 8, ry, 'cr', all);
    Object.keys(G.x).forEach(hall => {
      const bx = G.x[hall] + G.h - 38.5, e = [key(loop, 'hall:' + hall)];
      out += line(`M${n1(bx)} ${sy}V${downTo}`, 'cs', { a: true, e }) + line(`M${n1(bx + 16)} ${downTo}V${ry}`, 'cr', { a: true, e }) + dot(bx, sy, e) + dot(bx + 16, ry, e);
    });
    return hit(E, 'CHW-LOOP', w(E, 'loop'), out);
  }

  /* --------------------------------------------------------------------- halls */
  const hallTitle = (E, id, name, x, y) => hit(E, 'z:h:' + id, name, rect(x - 4, y - 15, name.length * 6.4 + 12, 21, 'dcScClear', 4) + text(x, y, name, 'dcScH'));
  /* one hall with its supply air point and its rows. feeds: draw the two power lines up behind the rows */
  function hall(E, F, G, id, y, feeds){
    const x = G.x[id], h = G.h, name = hallName(E, id), th = F.dc.thermal.halls.find(q => q.hall === id), sa = F.sc.supply[id];
    const saAlarm = F.of([sa])[0], rowX = x + 16, rowW = h - 32;
    let out = hit(E, 'hall:' + id, name, zone(x, y, h, 240) + bar(x, y, 240, F.hallTone(id))) + hallTitle(E, id, name, x + 16, y + 23);
    if(feeds){
      ['A', 'B'].forEach(feed => {
        const p = pduOf(F, id, feed), pw = pduWidth(G), cx = (feed === 'A' ? x + G.pad : x + h - G.pad - pw) + pw / 2;
        if(p) out += line(`M${n1(cx)} ${y + 240}V${y + 76}`, 'power', { a: true, off: off(F, p.id), e: [key(p.id, 'hall:' + id)] });
      });
    }
    const temp = th ? w(E, 'degC', { v: num(th.supplyC, 1) }) : '';
    out += hit(E, sa, sa + ' ' + temp, rect(x + 14, y + 34, h - 28, saAlarm ? 46 : 26, 'dcScSa', 6)
      + (saAlarm ? '' : `<circle class="dcScOk" cx="${n1(x + 21)}" cy="${y + 47}" r="4"/>`)
      + `<text x="${n1(x + (saAlarm ? 18 : 30))}" y="${y + 51}"><tspan class="dcScId">${esc(sa)}</tspan><tspan class="dcScDim" dx="6">${tx(temp)}</tspan></text>`
      + (saAlarm ? tag(x + 18, y + 57, saAlarm.sev, says(E, F, saAlarm).tag) : ''), { 'data-st': saAlarm && saAlarm.sev });
    let ry = y + (saAlarm ? 90 : 70);
    if(AIR.has(id)){
      let top = ry;
      out += air(x, h, y + 47, F.rowsOf(id).map(row => { const mid = top + 14; top += (F.rowAlarms(row).length ? 54 : 28) + 12; return mid; }));
    }
    F.rowsOf(id).forEach(row => {
      const a = F.rowAlarms(row)[0], tall = a ? 54 : 28;
      const read = row.racks.filter(k => !k.stale), max = read.length ? w(E, 'max', { v: w(E, 'degC', { v: num(Math.max(...read.map(k => k.inletC)), 1) }) }) : '';
      const name0 = w(E, 'row', { r: row.row });
      out += box(E, row.key, rowX, ry, rowW, tall, text(rowX + 11, ry + 18, name0, 'dcScV') + text(rowX + rowW - 11, ry + 18, max, 'dcScDim', 'end')
        + (a ? tag(rowX + 9, ry + 28, a.sev, says(E, F, a, row).tag) : ''), { pri: a && a.sev, label: name0 + ', ' + name });
      ry += tall + 12;
    });
    return out;
  }
  /* the hall's air (assumed): from the supply air point down one side into each row, and back up the other */
  function air(x, wide, top, mids){
    if(!mids.length) return '';
    const l = x + 8, r = x + wide - 8, last = mids[mids.length - 1], on = !!TR;
    const head = (hx, hy, d) => `<path class="dcScAir"${attr({ 'data-on': on })} d="${d === 'up' ? `M${n1(hx - 4)} ${hy + 6}L${n1(hx)} ${hy}L${n1(hx + 4)} ${hy + 6}z` : `M${n1(hx - 6)} ${hy - 4}L${n1(hx)} ${hy}L${n1(hx - 6)} ${hy + 4}z`}"/>`;
    return line(`M${n1(l)} ${top}V${last}`, 'air', { a: true, on }) + line(`M${n1(r)} ${last}V${top}`, 'air', { a: true, on }) + head(r, top, 'up')
      + mids.map(m => line(`M${n1(l)} ${m}H${n1(x + 16)}M${n1(x + wide - 16)} ${m}H${n1(r)}`, 'air', { a: true, on }) + head(x + 15, m, 'in')).join('');
  }
  /* the Power view's hall: its rows and their load in one line */
  function hallBrief(E, F, G, id, y){
    const x = G.x[id], name = hallName(E, id), rec = F.dc.halls.find(h => h.id === id), rows = F.rowsOf(id);
    const row = rows.find(r => F.rowAlarms(r).some(a => !a.inletLimitC && a.kind !== 'stale')), a = row && F.rowAlarms(row)[0];
    const sub = w(E, 'rows', { l: rows.map(r => r.row).join(', '), kw: num(rec.itKw) });
    return hit(E, 'hall:' + id, name, zone(x, y, G.h, 122) + bar(x, y, 122, F.hallTone(id)) + text(x + 18, y + 55, sub, 'dcScDim')
      + (a ? tag(x + 18, y + 69, a.sev, w(E, 'row', { r: row.row }) + ' · ' + says(E, F, a, row).tag) : '')) + hallTitle(E, id, name, x + 18, y + 26);
  }

  /* ---------------------------------------------------------- electrical rooms */
  const pduWidth = G => Math.min(106, (G.h - 2 * G.pad - 6) / 2);
  function pduBox(E, F, id, x, y, wd){
    const n = F.node(id), win = F.planned(id), a = F.of([id])[0];
    const value = win ? '' : [n.kw != null ? w(E, 'kw', { v: num(n.kw) }) : '', n.pct != null ? w(E, 'pct', { v: n.pct }) : ''].filter(Boolean).join(' · ');
    return box(E, id, x, y, wd, 44, text(x + 9, y + 18, id, 'dcScId') + (win ? mark('planned', x + 8, y + 24) + text(x + 25, y + 35, win.work.wo, 'dcScDim') : text(x + 9, y + 35, value, 'dcScDim'))
      + (a ? bar(x, y, 44, a.sev) : ''), { pri: a ? a.sev : win ? 'planned' : null });
  }
  /* a UPS with its rectifier, battery and inverter, and the bypass over them */
  function upsBox(E, F, id, x, y, wd){
    const n = F.node(id), a = F.of([id])[0], tall = a ? 78 : 58, rx = x + wd - 82;
    const value = [w(E, 'kw', { v: num(n.kw) }), w(E, 'min', { v: n.batteryMin })].join(' · ');
    const stages = ['R', 'B', 'I'].map((s, i) => rect(rx + i * 26, y + 8, 20, 20, 'dcScStage', 3) + text(rx + i * 26 + 10, y + 22, s, 'dcScStageT', 'middle')).join('');
    return box(E, id, x, y, wd, tall, text(x + 11, y + 22, id, 'dcScId') + `<path class="dcScByp" d="M${n1(rx + 10)} ${y + 8}V${y + 4}H${n1(rx + 62)}V${y + 8}M${n1(rx + 10)} ${y + 28}V${y + 31}H${n1(rx + 62)}V${y + 28}"/>` + stages
      + (a ? tag(x + 9, y + 34, a.sev, says(E, F, a).tag) + text(x + 11, y + 70, value, 'dcScDim') : text(x + 11, y + 46, value, 'dcScDim')), { pri: a && a.sev });
  }
  /* one room: four PDUs over two UPS, A above its bus and B above its own. stagger: the Power view sets B higher */
  function room(E, F, G, p, at){
    const r = G.rooms[p], x = G.pair[p], wd = G.pairW, upsW = (wd - 2 * G.pad - G.gap) / 2;
    const pw = at.stagger ? Math.min(128, G.h * 0.55) : pduWidth(G), pad = at.stagger ? Math.min(18, G.pad + 2) : G.pad;
    let lines = '', boxes = '';
    ['A', 'B'].forEach((feed, i) => {
      const busY = at.bus + i * (at.stagger ? 12 : 10), pdus = r.halls.map(hall => ({ hall, p: pduOf(F, hall, feed) })).filter(q => q.p);
      if(!pdus.length) return;
      const ups = upsOf(F, pdus[0].p.id), ux = x + pad + i * (upsW + G.gap), drop = ux + upsW - 21, fed = pdus.map(q => key(ups, q.p.id));
      const centres = pdus.map(q => {
        const px = feed === 'A' ? G.x[q.hall] + pad : G.x[q.hall] + G.h - pad - pw, py = at.stagger && feed === 'B' ? at.pduB : at.pdu, cx = px + pw / 2;
        boxes += pduBox(E, F, q.p.id, px, py, pw);
        const e = [key(ups, q.p.id)];
        if(at.up != null) lines += line(`M${n1(cx)} ${py}V${at.up}`, 'power', { a: true, off: off(F, q.p.id), e: [key(q.p.id, 'hall:' + q.hall)] });
        lines += line(`M${n1(cx)} ${py + 44}V${busY}`, 'power', { e }) + dot(cx, busY, e);
        return cx;
      });
      lines += line(`M${n1(Math.min(...centres, drop))} ${busY}H${n1(Math.max(...centres, drop))}`, 'power', { e: fed }) + line(`M${n1(drop)} ${at.ups}V${busY}`, 'power', { e: fed }) + dot(drop, busY, fed);
      if(ups) boxes += upsBox(E, F, ups, ux, at.ups, upsW);
    });
    return zone(x, at.top, wd, at.bottom - at.top, true) + lines + zoneTitle(E, 'er' + (p + 1), x, at.top + 8, word(E, r), true) + boxes;
  }
  /* the links into a mark from the power chain */
  const fedBy = (F, id) => F.dc.power.links.filter(l => l[1] === id).map(l => key(l[0], l[1]));
  /* where each UPS takes its supply from the transfer switch of its feed, along two levels */
  function incomers(E, F, G, fromY, level){
    const pw = G.pairW, upsW = (pw - 2 * G.pad - G.gap) / 2;
    return ['A', 'B'].map((feed, i) => {
      const xs = G.rooms.map((r, p) => G.pair[p] + G.pad + i * (upsW + G.gap) + upsW * 0.755);
      const upsAt = p => { const ids = G.rooms[p].halls.map(h => pduOf(F, h, feed)).filter(Boolean); return ids.length ? upsOf(F, ids[0].id) : null; };
      const tallOf = p => upsAt(p) && F.of([upsAt(p)]).length ? 78 : 58;
      return xs.map((x, p) => { const e = fedBy(F, upsAt(p)); return line(`M${n1(x)} ${fromY + tallOf(p)}V${level[feed]}`, 'power', { e }) + dot(x, level[feed], e); }).join('')
        + line(`M${n1(Math.min(...xs))} ${level[feed]}H${n1(Math.max(...xs))}`, 'power', { e: G.rooms.reduce((all, r, p) => all.concat(fedBy(F, upsAt(p))), []) });
    }).join('');
  }

  /* ------------------------------------------------- switchboard and the yard */
  /* the links out of a mark in the power chain */
  const fedFrom = (F, id) => F.dc.power.links.filter(l => l[0] === id).map(l => key(l[0], l[1]));
  /* the single line, drawn between the given heights: y.ats, y.gen, y.lv, y.tx, y.mv */
  function switchboard(E, F, G, x, wd, top, bottom, y){
    const P0 = F.dc.power, one = P0.single, sx = wd / 413, mx = v => x + (v - 12) * sx;
    const ats = P0.nodes.filter(n => n.type === 'ats').map(n => n.id), board = P0.nodes.find(n => n.kind === 'board');
    const ids = [ats[0], board && board.id, ats[1]].filter(Boolean), bw = Math.min(73, (wd - 80) / 3), gap = Math.min(12, bw / 6);
    const at = ids.map((id, i) => x + wd - 16 - bw - (ids.length - 1 - i) * (bw + gap));
    const bcX = mx(294), txA = Math.max(mx(98), x + 76), txB = mx(399), right = mx(445);
    /* the incomer's and the generator bus's links: section A carries ATS-A and the board's switch, section B ATS-B */
    const util = (P0.nodes.find(n => n.type === 'util') || {}).id, bus = P0.gens.id;
    const fromUtil = id => key(util, id), onB = [fromUtil(ats[1])], onA = [fromUtil(ats[0])].concat(board ? [fromUtil(board.id)] : []), onAll = onA.concat(onB);
    let out = zone(x, top, wd, bottom - top, true);
    out += line(`M${n1(mx(28))} ${y.gen}H${n1(right)}`, 'power', { off: true, e: ids.map(id => key(bus, id)) });
    out += line(`M${n1(mx(28))} ${y.lv}H${n1(bcX - 2)}`, 'power', { e: onA }) + line(`M${n1(bcX + 12)} ${y.lv}H${n1(mx(409))}`, 'power', { e: onB }) + square(bcX, y.lv - 6, 12);
    out += text(mx(28), y.lv - 7, w(E, 'volts', { v: one.lvV }), 'dcScDim') + text(mx(28), y.lv + 18, w(E, 'lvBoard'), 'dcScDim');
    out += text(Math.max(mx(170), txA + 38), y.lv + 18, w(E, 'sectionA'), 'dcScDim') + text(mx(321), y.lv + 18, w(E, 'sectionB'), 'dcScDim', 'middle');
    [txA, txB].forEach((cx, i) => {
      const e = i ? onB : onA, on = attr({ 'data-on': lit(e) });
      out += line(`M${n1(cx)} ${y.lv}V${y.tx}M${n1(cx)} ${y.tx + 23}V${y.mv}`, 'power', { e }) + dot(cx, y.lv, e) + square(cx - 5, y.lv + 6, 10);
      out += `<circle class="dcScTx" cx="${n1(cx)}" cy="${y.tx + 7}" r="7"${on}/><circle class="dcScTx" cx="${n1(cx)}" cy="${y.tx + 16}" r="7"${on}/>`;
      out += text(i ? cx - 13 : cx + 13, y.tx + 15, one.tx[i], 'dcScDim', i ? 'end' : null);
    });
    out += line(`M${n1(txA)} ${y.mv}H${n1(txB)}`, 'power', { e: onAll }) + dot(txA, y.mv, onAll) + text(mx(300), y.mv - 7, one.coupler, 'dcScDim', 'middle');
    out += text(mx(28), y.mv + 4, w(E, 'kv', { v: one.mvKv }), 'dcScDim');
    ids.forEach((id, i) => {
      const main = at[i] + bw * 0.3, standby = at[i] + bw * 0.7, n = F.node(id), asm = n.kind === 'board';
      const e = [fromUtil(id)], g = [key(bus, id)];
      out += line(`M${n1(main)} ${y.ats + 44}V${y.lv}`, 'power', { a: asm, e }) + dot(main, y.lv, e);
      out += line(`M${n1(standby)} ${y.ats + 44}V${y.gen}`, 'power', { off: true, e: g }) + dot(standby, y.gen, g);
    });
    /* the bus's name over the switches' lines */
    const genBus = w(E, 'genBus');
    out += rect(mx(28) - 3, y.gen - 18, genBus.length * 6 + 8, 15, 'dcScZoneT', 3, { 'data-asm': true }) + text(mx(28), y.gen - 7, genBus, 'dcScDim');
    const marks = ids.map((id, i) => {
      const n = F.node(id), a = F.of([id])[0];
      return box(E, id, at[i], y.ats, bw, 44, text(at[i] + 8, y.ats + 18, id, 'dcScId') + (n.kwIn != null ? text(at[i] + 8, y.ats + 35, w(E, 'kw', { v: num(n.kwIn) }), 'dcScDim') : ''),
        { pri: a && a.sev, asm: n.kind === 'board' });
    }).join('');
    const boardId = board ? board.id : '';
    return { svg: out + marks, at, bw, ids, txA, txB, right, mx, onAll,
      outA: fedFrom(F, ids[0]), outB: fedFrom(F, ids[ids.length - 1]), outM: [key(boardId, 'MECH')], gens: P0.gens.units.map(u => key(u.id, bus)),
      title: zoneTitle(E, 'msb', x, top, w(E, 'zMsb'), true) };
  }
  function utility(E, F, x, y, wd){
    const n = F.dc.power.nodes.find(q => q.type === 'util'), a = F.of([n.id])[0];
    return box(E, n.id, x, y, wd, 46, text(x + 11, y + 19, n.id, 'dcScId') + text(x + 11, y + 37, w(E, 'kwOf', { a: num(n.kw), b: num(n.capKw) }), 'dcScDim'), { pri: a && a.sev });
  }
  function generators(E, F, x, y, wd){
    const g = F.dc.power.gens, a = F.of(g.units.map(u => u.id))[0], step = (wd - 14) / g.units.length, r = Math.min(5.5, step / 2 - 1);
    const sets = g.units.map((u, i) => `<circle class="dcScGen" cx="${n1(x + 7 + step * (i + 0.5))}" cy="${y + 12}" r="${n1(r)}"/>`).join('');
    return box(E, g.id, x, y, wd, 60, sets + `<path class="dcScLn" data-sys="power" data-off="1" d="M${n1(x + 7)} ${y + 22}H${n1(x + wd - 7)}"/>`
      + text(x + 11, y + 39, w(E, 'gens', { a: g.ready, b: g.total }), 'dcScDim') + text(x + 11, y + 54, w(E, 'standby'), 'dcScDim'), { pri: a && a.sev, label: w(E, 'gens', { a: g.ready, b: g.total }) });
  }
  function mechBoard(E, F, x, y, wd){
    const n = F.dc.power.nodes.find(q => q.kind === 'board'), name = w(E, 'mechBoard');
    return hit(E, 'MECH', name, rect(x, y, wd, 30, 'dcScBox', 7) + text(x + 11, y + 20, name, 'dcScV') + (n && n.kw != null ? text(x + wd - 11, y + 20, w(E, 'kw', { v: num(n.kw) }), 'dcScDim', 'end') : ''));
  }

  /* ------------------------------------------------------------------ chillers */
  function chillerBox(E, F, c, x, y, wd, h){
    const solid = c.tripped, value = c.standby ? w(E, 'standby') : c.loadPct != null ? w(E, 'pct', { v: c.loadPct }) + ' · ' + w(E, 'degC', { v: num(c.leavingC, 1) }) : '';
    return box(E, c.id, x, y, wd, h, text(x + 11, y + 20, c.id, 'dcScId') + (c.a ? tag(x + 6, y + 29, c.a.sev, solid ? w(E, 'tripped') : says(E, F, c.a).tag, solid) : text(x + 11, y + 42, value, 'dcScDim')), { pri: c.a && c.a.sev });
  }

  /* ------------------------------------------------- the illustrative row */
  function pod(E, F, G, y){
    const p = F.sc.aipod, x = G.m, note = word(E, p, 'note');
    let out = zone(x, y, S.W - 2 * G.m, 160) + text(x + 16, y + 25, word(E, p), 'dcScH');
    const noteX = x + 28 + word(E, p).length * 7.2;
    out += rect(noteX, y + 8, note.length * 5.9 + 16, 22, 'dcScNote', 5) + text(noteX + 8, y + 23, note, 'dcScDim');
    out += pipe(x + 107, y + 58, x + 177, y + 58, 'cs') + pipe(x + 193, y + 74, x + 107, y + 74, 'cr');
    out += line(`M${x + 107} ${y + 114}H${x + 177}`, 'cs', { off: true }) + line(`M${x + 193} ${y + 130}H${x + 107}`, 'cr', { off: true });
    out += line(`M${x + 177} ${y + 58}V${y + 114}`, 'cs') + line(`M${x + 193} ${y + 74}V${y + 130}`, 'cr');
    out += pipe(x + 177, y + 86, x + 327, y + 86, 'cs') + pipe(x + 327, y + 102, x + 193, y + 102, 'cr') + text(x + 205, y + 52, w(E, 'manifold'), 'dcScDim');
    p.cdus.forEach((c, i) => {
      const cy = y + 44 + i * 56;
      out += rect(x + 16, cy, 91, 44, 'dcScBox', 7) + text(x + 26, cy + 18, c.id, 'dcScId') + text(x + 26, cy + 35, w(E, c.duty ? 'duty' : 'cduStandby'), 'dcScDim');
    });
    const racks = w(E, 'podRacks', { n: p.racks, a: p.first, b: p.last });
    return hit(E, 'aipod', word(E, p), out + rect(x + 327, y + 44, 230, 100, 'dcScBox', 7) + text(x + 442, y + 98, racks, 'dcScV', 'middle'));
  }

  /* ----------------------------------------------------------------- the views */
  function drawAll(E, F){
    const G = columns(F, S.W);
    let out = roof(E, F, G, 12) + header(E, F, G, 76, 111);
    Object.keys(G.x).forEach(id => { out += hall(E, F, G, id, 111, true); });
    /* the riser down to the plant */
    const loopAll = loopLinks(F), loop = F.dc.depends.cooling.loop.id;
    out += pipe(G.mid - 8, 757, G.mid - 8, 76, 'cs', loopAll) + pipe(G.mid + 8, 92, G.mid + 8, 772, 'cr', loopAll);
    G.rooms.forEach((r, p) => { out += room(E, F, G, p, { top: 363, bottom: 573, pdu: 399, bus: 455, ups: 479, up: 351 }); });
    out += incomers(E, F, G, 479, { A: 596, B: 586 });

    const pw = G.pairW, yardW = Math.max(133, pw * 0.33), msbW = pw - G.gap - yardW, yardX = G.pair[0] + msbW + G.gap;
    const msb = switchboard(E, F, G, G.pair[0], msbW, 618, 850, { ats: 654, gen: 716, lv: 742, tx: 764, mv: 804 });
    const inset = Math.min(24, (yardW - 117) / 2 + 4), boxW = Math.min(170, yardW - 2 * Math.min(8, inset));
    const right = G.pair[1], mechX = right + pw - 16 - Math.min(197, pw - 32), boardW = right + pw - 16 - mechX;
    out += zone(yardX, 618, yardW, 232) + msb.svg;
    /* up to the two feeds' buses, and from the board's switch to the mechanical board */
    const aTop = msb.at[0] + msb.bw / 2, jog = msb.mx(290), bTop = msb.at[msb.at.length - 1] + msb.bw / 2;
    out += line(`M${n1(aTop)} 654V649H${n1(jog)}V596`, 'power', { e: msb.outA }) + dot(jog, 596, msb.outA) + line(`M${n1(bTop)} 654V586`, 'power', { e: msb.outB }) + dot(bTop, 586, msb.outB);
    if(msb.ids.length > 2) out += line(`M${n1(msb.at[1] + msb.bw / 2)} 654V606H${n1(mechX + 24)}V634`, 'power', { a: true, e: msb.outM });
    out += line(`M${n1(msb.right)} 716V684H${n1(yardX + 8)}`, 'power', { off: true, e: msb.gens }) + square(msb.mx(425), 710, 11, 'dcScBkOff');
    out += line(`M${n1(msb.txB)} 804H${n1(yardX + 8)}`, 'power', { e: msb.onAll }) + square(msb.mx(409), 798, 12) + text(msb.mx(409) + 2, 824, w(E, 'mvBreaker'), 'dcScDim', 'end');
    out += msb.title + zoneTitle(E, 'yard', yardX, 618, w(E, 'zYard'));
    out += generators(E, F, yardX + (yardW - boxW) / 2, 654, boxW) + utility(E, F, yardX + (yardW - boxW) / 2, 781, Math.min(boxW, 140));

    /* mechanical: the board, two rows of chillers and their pipes */
    /* narrow columns give the chillers more of the room's width */
    const edge = G.h < 260 ? 10 : 16, apart = G.h < 260 ? 7 : G.gap, cw = (pw - 2 * edge - 2 * apart) / 3, left = right + Math.min(8, edge - 4);
    const cx = i => right + edge + (i % 3) * (cw + apart), cy = i => 686 + Math.floor(i / 3) * 110;
    out += zone(right, 618, pw, 250);
    const feeds = F.chillers.slice(0, 6).map(c => key('MECH', c.id));
    let wires = line(`M${n1(mechX + 24)} 664V676`, 'power', { e: feeds }) + line(`M${n1(left)} 676H${n1(cx(2) + cw / 2)}`, 'power', { e: feeds })
      + line(`M${n1(left)} 676V786H${n1(cx(2) + cw / 2)}`, 'power', { e: feeds.slice(3) });
    wires += pipe(G.mid - 8, 757, cx(2) + cw / 2 - 12, 757, 'cs', loopAll) + pipe(cx(2) + cw / 2 + 12, 772, G.mid + 8, 772, 'cr', loopAll);
    F.chillers.slice(0, 6).forEach((c, i) => {
      const mid = cx(i) + cw / 2, busY = i < 3 ? 676 : 786, down = i < 3;
      const e = [feeds[i]], out0 = [key(c.id, loop)];
      wires += line(`M${n1(mid)} ${busY}V${cy(i)}`, 'power', { e }) + dot(mid, busY, e);
      const from = down ? cy(i) + 56 : cy(i);
      wires += line(`M${n1(mid - 12)} ${from}V757`, 'cs', { a: true, off: c.tripped, e: out0 }) + line(`M${n1(mid + 12)} 772V${from}`, 'cr', { a: true, off: c.tripped, e: out0 });
    });
    out += wires + F.chillers.slice(0, 6).map((c, i) => chillerBox(E, F, c, cx(i), cy(i), cw, 56)).join('');
    out += zoneTitle(E, 'mech', right, 618, w(E, 'zMech')) + mechBoard(E, F, mechX, 634, boardW);
    out += pod(E, F, G, 880);
    S.H = 1052;
    return out;
  }

  function drawPower(E, F){
    const G = columns(F, S.W), pw = G.pairW;
    let out = '';
    Object.keys(G.x).forEach(id => { out += hallBrief(E, F, G, id, 12); });
    G.rooms.forEach((r, p) => { out += room(E, F, G, p, { top: 149, bottom: 468, pduB: 192, pdu: 259, bus: 326, ups: 355, up: 134, stagger: true }); });
    out += incomers(E, F, G, 355, { A: 495, B: 483 });

    const msb = switchboard(E, F, G, G.pair[0], pw, 521, 797, { ats: 564, gen: 638, lv: 670, tx: 702, mv: 744 });
    const right = G.pair[1], boardW = Math.min(237, pw - 32), boardX = right + pw - 18 - boardW;
    const util = F.dc.power.nodes.find(n => n.type === 'util'), boxW = Math.min(204, (pw - 52) / 2), genX = G.pair[0] + pw - 18 - boxW;
    out += zone(G.pair[0], 812, pw, 134) + msb.svg;
    const aTop = msb.at[0] + msb.bw / 2, bTop = msb.at[msb.at.length - 1] + msb.bw / 2;
    out += line(`M${n1(aTop)} 564V495`, 'power', { e: msb.outA }) + dot(aTop, 495, msb.outA) + line(`M${n1(bTop)} 564V483`, 'power', { e: msb.outB }) + dot(bTop, 483, msb.outB);
    if(msb.ids.length > 2) out += line(`M${n1(msb.at[1] + msb.bw / 2)} 564V507H${n1(boardX + 30)}V540`, 'power', { a: true, e: msb.outM });
    out += line(`M${n1(msb.right)} 638V882H${n1(genX + boxW - 8)}`, 'power', { off: true, e: msb.gens }) + square(msb.right - 5, 740, 11, 'dcScBkOff');
    if(util) out += line(`M${n1(msb.txA)} 744V855`, 'power', { e: msb.onAll }) + square(msb.txA - 6, 755, 12) + text(msb.txA + 12, 765, w(E, 'mvBreaker'), 'dcScDim');
    out += msb.title + zoneTitle(E, 'yard', G.pair[0], 812, w(E, 'zYard'));
    out += utility(E, F, G.pair[0] + 18, 855, Math.min(158, boxW)) + generators(E, F, genX, 855, boxW);
    out += zone(right, 521, pw, 75) + zoneTitle(E, 'mech', right, 521, w(E, 'zMech')) + mechBoard(E, F, boardX, 540, boardW);
    S.H = 958;
    return out;
  }

  function drawCool(E, F){
    const G = columns(F, S.W);
    let out = roof(E, F, G, 12) + header(E, F, G, 76, 111);
    Object.keys(G.x).forEach(id => { out += hall(E, F, G, id, 111, false); });
    const top = 366, inner = S.W - 2 * G.m, list = F.chillers.slice(0, 6), gap = 14, cw = (inner - 38 - 5 * gap) / 6;
    const cx = i => G.m + 19 + i * (cw + gap), sy = top + 74, ry = top + 93, py = top + 112, cy = top + 127;
    const boardW = Math.min(237, inner / 3), boardX = G.m + inner - 19 - boardW;
    const board = F.dc.power.nodes.find(n => n.kind === 'board');
    out += zone(G.m, top, inner, 213);
    const loopAll = loopLinks(F), loop = F.dc.depends.cooling.loop.id, feeds = list.map(c => key('MECH', c.id));
    const onM = [key(board ? board.id : '', 'MECH')];
    out += pipe(G.mid - 8, sy, G.mid - 8, 76, 'cs', loopAll) + pipe(G.mid + 8, 92, G.mid + 8, ry, 'cr', loopAll);
    const first = cx(0) + cw / 2, last = cx(list.length - 1) + cw / 2;
    out += pipe(first - 14, sy, G.mid - 8, sy, 'cs', loopAll) + pipe(last - 14, sy, G.mid - 8, sy, 'cs', loopAll) + pipe(G.mid + 8, ry, first + 14, ry, 'cr', loopAll) + pipe(G.mid + 8, ry, last + 14, ry, 'cr', loopAll);
    out += line(`M${n1(first)} ${py}H${n1(last)}`, 'power', { e: feeds }) + line(`M${n1(boardX + 30)} ${top + 49}V${py}`, 'power', { e: feeds }) + dot(boardX + 30, py, feeds);
    list.forEach((c, i) => {
      const mid = cx(i) + cw / 2, out0 = [key(c.id, loop)], e = [feeds[i]];
      out += line(`M${n1(mid - 14)} ${cy}V${sy}`, 'cs', { a: true, off: c.tripped, e: out0 }) + line(`M${n1(mid + 14)} ${ry}V${cy}`, 'cr', { a: true, off: c.tripped, e: out0 });
      out += line(`M${n1(mid)} ${py}V${cy}`, 'power', { e }) + dot(mid, py, e);
    });
    out += list.map((c, i) => chillerBox(E, F, c, cx(i), cy, cw, 68)).join('');
    out += zoneTitle(E, 'mech', G.m, top, w(E, 'zMech')) + mechBoard(E, F, boardX, top + 19, boardW);
    if(board){
      out += line(`M${n1(boardX - 57)} ${top + 34}H${n1(boardX)}`, 'power', { a: true, e: onM });
      out += box(E, board.id, boardX - 137, top + 19, 80, 36, text(boardX - 123, top + 42, board.id, 'dcScId'), { asm: true });
    }
    out += pod(E, F, G, 594);
    S.H = 766;
    return out;
  }
  const DRAW = { all: drawAll, power: drawPower, cool: drawCool };

  /* -------------------------------------------------------------------- the list */
  function listRows(E, F){
    const groups = new Map();
    F.live.filter(a => a.sev).forEach(a => {
      const row = F.rowOfRack(a.asset), key = row ? row.key : a.asset;
      if(!groups.has(key)) groups.set(key, { key, row, alarms: [] });
      groups.get(key).alarms.push(a);
    });
    const time = ms => sameDay(ms, E.nowMs()) ? iso(E, hhmm(ms)) : tgDay(E, ms);
    const full = ms => sameDay(ms, E.nowMs()) ? hhmm(ms) : tgDay(E, ms) + ' ' + hhmm(ms);
    const out = [...groups.values()].map(g => {
      const a = g.alarms.sort(worstFirst)[0], s = says(E, F, a, g.row), at = raisedMs(a);
      const label = g.row ? w(E, 'rowHall', { r: g.row.row, h: g.row.hall }) : g.key;
      const name = g.row ? w(E, 'rowHall', { r: g.row.row, h: hallName(E, g.row.hall) }) : g.key;
      return { v: g.key, pri: a.sev, at, mono: !g.row, label, short: s.short, time: time(at),
        tip: [w(E, 'p.' + a.sev) + ': ' + name, s.tag, full(at)].join(', ') };
    }).sort((a, b) => worstFirst({ sev: a.pri, raisedAtMs: a.at }, { sev: b.pri, raisedAtMs: b.at }));
    const win = F.window0;
    if(win && win.from <= E.nowMs() && win.to > E.nowMs()) out.push({ v: win.work.asset, pri: 'planned', mono: true, label: win.work.asset, short: win.work.wo, time: time(win.from),
      tip: w(E, 'p.planned') + ': ' + win.work.asset + ', ' + win.work.wo + ', ' + w(E, 'window', { f: hhmm(win.from), to: hhmm(win.to) }) });
    return out;
  }
  function list(E, F){
    const rows = listRows(E, F), count = F.live.filter(a => a.sev).length;
    const items = rows.map(r => `<li><button type="button" class="dcScAl" data-act="dcScSel" data-v="${esc(r.v)}" aria-pressed="${E.state.dcScSel === r.v}" aria-label="${esc(r.tip)}" title="${esc(r.tip)}">
      <svg viewBox="0 0 14 14" width="15" height="15" aria-hidden="true">${mark(r.pri, 0, 0)}</svg><b${r.mono ? ' class="dcMono" dir="ltr"' : ''}>${esc(r.label)}</b><span>${esc(r.short)}</span><time>${esc(r.time)}</time></button></li>`).join('');
    return `<aside class="dcScSide"><button type="button" class="dcScSw" role="switch" data-act="dcScAss" aria-checked="${assumedOn(E)}"><i aria-hidden="true"></i>${esc(w(E, 'ass'))}</button>
      <h4>${esc(w(E, 'alarms'))} · ${count}</h4>${items ? `<ul>${items}</ul>` : `<p class="dcNone">${esc(w(E, 'noAlarms'))}</p>`}</aside>`;
  }

  const clock = (E, ms) => sameDay(ms, E.nowMs()) ? hhmm(ms) : tgDay(E, ms) + ' ' + hhmm(ms);
  /* what schematic-panel.js shares with the drawing */
  const SC = window.EKO_DC_SC = { w, facts, says, mark, clock };

  /* ------------------------------------------------------------- bar and page */
  function legend(E, view){
    const sw = (sys, o = {}) => `<svg viewBox="0 0 34 10" width="34" height="10" aria-hidden="true"><path class="dcScLn" d="M1 5H33"${attr(Object.assign({ 'data-sys': sys }, o))}/>${sys !== 'power' ? '<path class="dcScFlow" d="M15 2L20 5L15 8"/>' : ''}</svg>`;
    const items = [[sw('power'), E.t('dc.sc.power')]];
    if(view !== 'power') items.push([sw('cs'), w(E, 'cs')], [sw('cr'), w(E, 'cr')]);
    if(AIR.size) items.push([`<svg viewBox="0 0 34 10" width="34" height="10" aria-hidden="true"><path class="dcScLn" data-sys="air" d="M1 5H33"/></svg>`, w(E, 'air')]);
    if(assumedOn(E)) items.push([sw('power', { 'data-a': 1 }), w(E, 'assumed')]);
    items.push([sw('power', { 'data-off': 1 }), w(E, 'offNow')]);
    return `<ul class="dcScLeg">${items.map(([s, name]) => `<li>${s}<span>${esc(name)}</span></li>`).join('')}</ul>`;
  }
  function controls(E, view){
    const open = legendOn(E);
    const views = ['power', 'cool', 'all'].map(v => `<button type="button" aria-pressed="${v === view}" data-act="dcScView" data-v="${v}">${esc(w(E, v))}</button>`).join('');
    const zoom = (dir, key, d) => `<button type="button" class="btnG btnSm dcScZ" data-act="dcScZoom" data-v="${dir}" aria-label="${esc(w(E, key))}" title="${esc(w(E, key))}"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="${d}"/></svg></button>`;
    return `<div class="dcScBar0"><div class="dcScViews" role="group" aria-label="${esc(w(E, 'show'))}">${views}</div>
      <button type="button" class="btnG btnSm" data-act="dcScLeg" aria-expanded="${open}">${esc(w(E, 'legend'))} <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="${open ? 'M3 11l5-6 5 6' : 'M3 5l5 6 5-6'}" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>${open ? legend(E, view) : ''}<span class="dcGrow"></span>
      <div class="dcScZoomG"><button type="button" class="btnG btnSm" data-act="dcScReset">${esc(w(E, 'reset'))}</button><button type="button" class="btnG btnSm" data-act="dcScFit">${esc(w(E, 'fit'))}</button>${zoom(1, 'zin', 'M8 3V13M3 8H13')}${zoom(-1, 'zout', 'M3 8H13')}</div></div>`;
  }
  const vp = () => `translate(${S.V.x.toFixed(1)} ${S.V.y.toFixed(1)}) scale(${S.V.k.toFixed(4)})`;
  /* a drawing taller than its canvas fits the width and is panned down to; one that fits is centred */
  const fitting = () => S.ch && S.cw && S.H * S.cw / S.W <= S.ch ? 'xMidYMid meet' : 'xMidYMin slice';

  P.WIDGETS.dcSchem = E => {
    const dc = E.data.dataCentre;
    if(!dc || !dc.schematic || !dc.power || !dc.thermal) return `<div class="pwarea dcSc" data-pg="dc-schem"><div class="pwheadrow"><span class="alcardt pgtitle">${esc(w(E, 'title'))}</span></div><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const F = facts(E), view = viewOf(E), T = SC.traceOn ? SC.traceOn(E, F) : null;
    TR = T; AIR = airHalls(E, F, view, T);
    const drawing = DRAW[view](E, F), bar0 = controls(E, view);
    TR = null; AIR = new Set();
    const dated = tgDay(E, E.nowMs() - dc.depends.daysOld * DAY_MS);
    const about = dc.schematic.about.map(line0 => word(E, line0).replace('{date}', dated)).concat(w(E, 'drag'));
    const from = E.state.dcScFrom;
    const back = from ? `<button type="button" class="btnG btnSm dcScBack" data-act="dcScBack"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>${esc(w(E, 'back', { p: from.mod === 'datacentre' || !E.navName ? E.t('dc.nav.' + from.sub) : E.navName(from.mod, from.sub) }))}</button>` : '';
    return `<div class="pwarea dcSc" data-pg="dc-schem">
      <div class="dcScHead">${back}<h2 class="alcardt pgtitle">${esc(w(E, 'title'))}</h2>${info(E, about, 'dc-sc')}${T ? SC.banner(E, F, T) : `<span class="dcScSub">${esc(w(E, 'sub'))}</span>`}<span class="dcGrow"></span><button type="button" class="btnG btnSm" data-act="dcScRp">${esc(w(E, 'replay'))}</button></div>
      <div class="dcScBody"${T ? ' data-tr="1"' : ''}>${list(E, F)}<div class="dcScMain">${bar0}
        <div class="dcScCv"><svg class="dcScSvg" dir="ltr" viewBox="0 0 ${n1(S.W)} ${S.H}" preserveAspectRatio="${fitting()}" role="group" aria-label="${esc(w(E, 'title') + ': ' + w(E, 'sub'))}" data-view="${view}"${assumedOn(E) ? '' : ' data-noass="1"'}${T ? ` data-tr="${T.dir}"` : ''}><g class="dcScVp" transform="${vp()}">${drawing}</g></svg></div></div>${SC.panel ? SC.panel(E, F) : ''}</div></div>`;
  };

  /* the halls whose air is drawn: those a trace cools; in the Cooling view, the chosen one */
  function airHalls(E, F, view, T){
    if(T && T.cooled.size) return T.cooled;
    const sel = view === 'cool' ? E.state.dcScSel : null;
    const hit0 = sel && Object.keys(F.sc.supply).find(h => sel === 'hall:' + h || sel === 'z:h:' + h || sel === F.sc.supply[h] || sel.startsWith('row:' + h + '-'));
    return new Set(hit0 ? [hit0] : []);
  }
  /* whether a view draws the whole of a trace */
  const showsAll = (E, view, T) => !T || [...T.nodes].every(n => shows(E, view, n));
  const traceFor = (E, sel, dir) => sel && dir && SC.trace ? SC.trace(facts(E), sel, dir) : null;
  /* whether a view draws a mark: power, cooling, or both */
  function shows(E, view, id){
    if(view === 'all') return true;
    const dc = E.data.dataCentre, P0 = dc.power, c = dc.depends.cooling, n = P0.nodes.find(q => q.id === id);
    const power = n ? n.kind !== 'board' && n.kind !== 'hall' : P0.gens.units.some(u => u.id === id) || /^z:(er|yard|msb)/.test(id);
    const cool = !n && (c.chillers.includes(id) || id === c.loop.id || Object.values(dc.schematic.supply).includes(id) || id.startsWith(dc.schematic.fans.prefix)
      || id.startsWith('row:') || id === 'aipod' || id === 'z:roof');
    return view === 'power' ? !cool : !power;
  }

  /* ------------------------------------------------------------- zoom and pan */
  const svgNow = () => window.document && window.document.querySelector ? window.document.querySelector('.dcScSvg') : null;
  function applyView(){ const svg = svgNow(), g = svg && svg.querySelector('.dcScVp'); if(g) g.setAttribute('transform', vp()); }
  const resetZoom = () => { S.V = { k: 1, x: 0, y: 0 }; S.room = 0; S.roomFor = null; };
  /* zoom keeping the point under the given screen position where it is */
  function zoomAt(svg, cx, cy, factor){
    const m = svg.getScreenCTM && svg.getScreenCTM();
    if(!m) return;
    const p = svg.createSVGPoint(); p.x = cx; p.y = cy;
    const at = p.matrixTransform(m.inverse()), k = Math.max(0.6, Math.min(4, S.V.k * factor));
    S.V.x = at.x - (at.x - S.V.x) * k / S.V.k;
    S.V.y = at.y - (at.y - S.V.y) * k / S.V.k;
    S.V.k = k;
    applyView();
  }
  /* bring a chosen mark into the canvas when it is outside it */
  function reveal(svg, id){
    const el = svg.querySelector(`.dcScHit[data-v="${id.replace(/"/g, '')}"]`), m = svg.getScreenCTM();
    if(!el || !m) return;
    const r = el.getBoundingClientRect(), c = svg.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + Math.min(r.height, c.height) / 2;
    if(x >= c.left + 8 && x <= c.right - 8 && r.top >= c.top && r.top + Math.min(r.height, c.height - 16) <= c.bottom) return;
    if(S.V.k > 1.001) S.V.x += (c.left + c.width / 2 - x) / m.a;
    S.V.y += (c.top + c.height / 2 - y) / m.d;
    applyView();
  }
  /* a redraw keeps the alarm list where it was scrolled to, and the panel too while it shows the same thing */
  function keepScroll(sel){
    const doc0 = window.document, list0 = doc0.querySelector('.dcScSide'), panel = doc0.querySelector('.dcScPanel');
    if(S.panelOf !== sel){ S.panelOf = sel; S.panelTop = 0; }
    if(list0) list0.scrollTop = S.listTop;
    if(panel) panel.scrollTop = S.panelTop;
  }
  /* after each draw: lay the drawing out as wide as its canvas, fit the tags to their words, show what was chosen */
  function after(E){
    const svg = svgNow();
    if(!svg || !svg.getBoundingClientRect) return;
    const box0 = svg.getBoundingClientRect();
    if(!box0.width) return;
    const cw = Math.round(box0.width), ch = Math.round(box0.height), W = Math.max(MIN_W, Math.min(MAX_W, cw));
    const was = fitting();
    S.cw = cw; S.ch = ch;
    if(Math.abs(W - S.W) > 1){ S.W = W; resetZoom(); E.set({}); return; }
    if(was !== fitting()) svg.setAttribute('preserveAspectRatio', fitting());
    svg.querySelectorAll('.dcScTag').forEach(g => {
      const words = g.querySelector('.dcScTagT'), back = g.querySelector('.dcScTagB');
      if(words && back && words.getComputedTextLength) back.setAttribute('width', n1(words.getComputedTextLength() + (g.dataset.solid ? 18 : 30)));
    });
    const chosen = E.state.dcScSel ? markOf(E, E.state.dcScSel) : null, fresh = S.roomFor !== chosen;
    /* a new choice first takes back the step made for the last one */
    if(fresh){ takeBack(); S.roomFor = chosen; }
    applyView();
    if(S.focus){ const id = S.focus; S.focus = null; reveal(svg, markOf(E, id)); }
    dock();
    if(fresh) makeRoom(svg, chosen);
    keepScroll(E.state.dcScSel || null);
  }
  /* where the panel lies over the drawing it starts below the canvas bar */
  function dock(){
    const doc0 = window.document, panel = doc0.querySelector('.dcScPanel'), main = doc0.querySelector('.dcScMain'), canvas = doc0.querySelector('.dcScCv');
    if(!panel || !main || !canvas) return;
    panel.style.setProperty('--dcScTop', Math.round(canvas.getBoundingClientRect().top - main.getBoundingClientRect().top) + 'px');
  }
  /* undo the step, but never past where the drawing started: it may have been dragged back by hand since */
  function takeBack(){
    const x = S.V.x - S.room;
    if(S.room < 0) S.V.x = Math.max(S.V.x, Math.min(0, x));
    else if(S.room > 0) S.V.x = Math.min(S.V.x, Math.max(0, x));
    S.room = 0;
  }
  /* the panel keeps to its side, so the drawing steps aside where it would cover the chosen mark, and no further
     than the other edge of the canvas. Done once for a choice, so a later drag stays where it was put */
  function makeRoom(svg, id){
    const panel = window.document.querySelector('.dcScPanel'), m = svg.getScreenCTM && svg.getScreenCTM();
    const el = id && svg.querySelector(`.dcScHit[data-v="${String(id).replace(/"/g, '')}"]`);
    if(!el || !panel || !m) return;
    const r = el.getBoundingClientRect(), c = svg.getBoundingClientRect(), p = panel.getBoundingClientRect();
    /* in a column of its own it covers nothing */
    if(!p.width || p.left >= c.right - 1 || p.right <= c.left + 1) return;
    const onRight = p.left + p.width / 2 > c.left + c.width / 2;
    const px = onRight ? Math.max(Math.min(0, p.left - 8 - r.right), Math.min(0, c.left + 8 - r.left))
      : Math.min(Math.max(0, p.right + 8 - r.left), Math.max(0, c.right - 8 - r.right));
    if(!px) return;
    S.room = px / m.a; S.V.x += S.room;
    applyView();
  }
  const before = window.EKO_PLUGIN_AFTER;
  /* the way back to the page that opened the drawing lasts while the drawing is on screen */
  window.EKO_PLUGIN_AFTER = E => { if(before) before(E); if(E.state.pageId !== 'dc-schem') E.state.dcScFrom = null; after(E); };

  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    /* All shows everything, so a trace ends there. A side that cannot draw the choice, or its whole trace, lets it go */
    dcScView: el => {
      const E = window.EKO, v = el.dataset.v, sel = E.state.dcScSel;
      resetZoom();
      const lost = v !== 'all' && !!sel && (!shows(E, v, sel) || !showsAll(E, v, traceFor(E, sel, E.state.dcScTr)));
      E.set(Object.assign({ dcScView: v }, v === 'all' ? { dcScTr: null } : null, lost ? { dcScSel: null, dcScTr: null } : null));
    },
    /* a trace on, or off on a second press. A path that leaves the side on screen opens All */
    dcScTr: el => {
      const E = window.EKO, v = el.dataset.v || null, dir = v && v !== E.state.dcScTr ? v : null;
      const leaves = !showsAll(E, viewOf(E), traceFor(E, E.state.dcScSel, dir));
      if(leaves) resetZoom();
      E.set(Object.assign({ dcScTr: dir }, leaves ? { dcScView: 'all' } : null));
    },
    dcScAss: () => { const E = window.EKO; E.set({ dcScAss: !assumedOn(E) }); },
    dcScLeg: () => { const E = window.EKO; E.set({ dcScLeg: !legendOn(E) }); },
    dcScZoom: el => { const svg = svgNow(); if(!svg) return; const r = svg.getBoundingClientRect(); zoomAt(svg, r.left + r.width / 2, r.top + r.height / 2, Number(el.dataset.v) > 0 ? 1.25 : 0.8); },
    /* Fit is the whole drawing, as asked: it does not step aside again for the same choice */
    dcScFit: () => { const E = window.EKO, kept = S.roomFor; resetZoom(); S.roomFor = kept; applyView(); if(E.state.dcScTr) E.set({ dcScTr: null }); },
    dcScReset: () => { resetZoom(); window.EKO.set({ dcScView: 'all', dcScSel: null, dcScTr: null }); },
    /* a line in the list, or a mark in the drawing: choose it. A drag that ends on a mark is not a press. A trace
       stays on and follows the choice, where the map holds it */
    dcScSel: el => {
      const E = window.EKO, v = el.dataset.v || null, drawn = !!(el.closest && el.closest('.dcScSvg'));
      if(drawn && S.moved) return;
      S.focus = drawn ? null : v;
      const T = traceFor(E, v, E.state.dcScTr);
      /* something the view on screen does not draw opens the full drawing */
      const hidden = !!v && ((!drawn && !shows(E, viewOf(E), v)) || !showsAll(E, viewOf(E), T));
      if(hidden) resetZoom();
      E.set(Object.assign({ dcScSel: v, dcScTr: T ? T.dir : null }, hidden ? { dcScView: 'all' } : null));
    },
    /* another page's "Open in schematic": the item chosen, on its own side of the drawing, with the way back */
    dcScOpen: el => {
      const E = window.EKO, id = el.dataset.v;
      const view = shows(E, 'power', id) ? (shows(E, 'cool', id) ? 'all' : 'power') : 'cool';
      const from = E.state.pageId === 'dc-schem' ? E.state.dcScFrom : { page: E.state.pageId, mod: E.state.module, sub: E.state.sub };
      resetZoom(); S.focus = id;
      Object.assign(E.state, { dcScSel: id, dcScTr: null, dcScView: view, dcScFrom: from, dcGnMenu: null });
      E.go('dc-schem', 'datacentre', 'schem');
    },
    /* the replay of the last power event is on Power events: it starts there, and Back to Schematic comes home */
    dcScRp: () => {
      const E = window.EKO, RP = window.EKO_PLUGIN_ACTS && window.EKO_PLUGIN_ACTS.dcRpStart;
      if(!RP) return;
      Object.assign(E.state, { dcPcFrom: 'schem', dcPcTab: 'events', dcHc: null, dcNd: null, dcWi: null, dcTrace: null });
      E.go('dc-power', 'datacentre', 'power');
      RP({ dataset: { v: 'chain' } });
    },
    dcScBack: () => {
      const E = window.EKO, from = E.state.dcScFrom;
      if(!from) return;
      E.state.dcScFrom = null;
      E.go(from.page, from.mod, from.sub);
    }
  });

  const doc = window.document, life = window.EKO_DASHBOARD_LIFETIME || undefined;
  if(doc && doc.addEventListener){
    const inside = ev => ev.target && ev.target.closest ? ev.target.closest('.dcScSvg') : null;
    const clear = () => { const E = window.EKO; if(E && E.state && E.state.dcScSel) E.set({ dcScSel: null, dcScTr: null }); };
    doc.addEventListener('scroll', ev => {
      const el = ev.target;
      if(!el || !el.classList) return;
      if(el.classList.contains('dcScSide')) S.listTop = el.scrollTop;
      if(el.classList.contains('dcScPanel')) S.panelTop = el.scrollTop;
    }, { capture: true, passive: true, signal: life });
    doc.addEventListener('wheel', ev => { const svg = inside(ev); if(!svg) return; ev.preventDefault(); zoomAt(svg, ev.clientX, ev.clientY, ev.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false, signal: life });
    doc.addEventListener('pointerdown', ev => { const svg = inside(ev); S.moved = false; if(!svg || ev.button !== 0) return; S.drag = { x: ev.clientX, y: ev.clientY, vx: S.V.x, vy: S.V.y, svg }; }, { signal: life });
    doc.addEventListener('pointermove', ev => {
      const d = S.drag;
      if(!d) return;
      const dx = ev.clientX - d.x, dy = ev.clientY - d.y, m = d.svg.getScreenCTM();
      if((!S.moved && Math.hypot(dx, dy) < 5) || !m) return;
      S.moved = true; d.svg.classList.add('dcScDrag');
      S.V.x = d.vx + dx / m.a; S.V.y = d.vy + dy / m.d;
      applyView();
    }, { signal: life });
    doc.addEventListener('pointerup', () => { if(S.drag){ S.drag.svg.classList.remove('dcScDrag'); S.drag = null; } }, { signal: life });
    /* a press on empty canvas, or Escape, lets the choice go */
    doc.addEventListener('click', ev => { if(inside(ev) && !S.moved && !ev.target.closest('[data-act]')) clear(); }, { signal: life });
    doc.addEventListener('keydown', ev => {
      const el = ev.target && ev.target.closest ? ev.target.closest('.dcScSvg [data-act="dcScSel"]') : null;
      if(el && (ev.key === 'Enter' || ev.key === ' ')){ ev.preventDefault(); window.EKO_PLUGIN_ACTS.dcScSel(el); return; }
      if(ev.key === 'Escape' && !ev.defaultPrevented && svgNow() && !doc.querySelector('.dcSc [aria-expanded="true"].ipop, .dcWh')) clear();
    }, { signal: life });
    if(window.addEventListener) window.addEventListener('resize', () => { clearTimeout(S.rz); S.rz = setTimeout(() => { const E = window.EKO; if(E && svgNow()) after(E); }, 150); }, { signal: life });
  }
})();
