/* Data Centre plug-in: the plan on the Capacity page. The halls, their rows and racks, the electrical rooms, the chillers
   and the generator sets, drawn from the records, with the active alarms on them. It needs no model. Loaded after
   capacity.js, which gives the figures it reads. Positions here are a drawing layout, not survey positions; the rack
   cells follow each row in its order, in groups of five. */
(function(){
  'use strict';
  const U = window.EKO_DC_UI, CP = window.EKO_DC_CP;
  if(!U || !CP || CP.plan) return;
  const { esc, t, num, active, hallName, iso } = U;

  /* the layout, in drawing units: a rack cell, its pitch down a row, the gap after each five, the gap between rows */
  const CW = 8, CH = 2.6, PH = 3.4, GG = 2.6, RG = 3, PX = 6, PT = 12, PB = 12, PER = 5;
  const HW = 3 * CW + 2 * RG + 2 * PX, TOP = 20, ELEC = 36, W = 272, GAP = 1.5;
  const f1 = v => +v.toFixed(1);

  /* the hall as a figure: its short name and side, its number */
  const parts = (E, h) => ({ n: String(h.shortEn).split(' ')[0], side: String(E.lang === 'ar' ? h.shortAr : h.shortEn).split(' ').pop() });

  /* where each thing is: halls in pairs by their number, electrical rooms under the pairs, chillers either side, the sets in pairs at the end */
  function layout(E, rows){
    const dc = E.data.dataCentre, pairs = [], at = new Map();
    rows.forEach(r => { const n = parts(E, r.h).n; let p = pairs.find(q => q.n === n); if(!p){ p = { n, halls: [] }; pairs.push(p); } p.halls.push(r); });
    let x = 20;
    pairs.forEach(p => { p.x = x; p.halls.forEach((r, i) => { at.set(r.id, { x: x + i * (HW + GAP), y: TOP }); }); x += p.halls.length * HW + (p.halls.length - 1) * GAP + 18; });
    const ids = (dc.depends && dc.depends.cooling && dc.depends.cooling.chillers) || [], half = Math.ceil(ids.length / 2);
    const blocks = [];
    ids.forEach((id, i) => { const left = i < half, k = left ? i : i - half;
      blocks.push({ id, x: left ? 0 : x - 18 + 6, y: TOP + 14 + k * 50, w: 14, h: 24, kind: 'cool' }); });
    const gens = ((dc.power && dc.power.gens && dc.power.gens.units) || []);
    gens.forEach((u, i) => blocks.push({ id: u.id, x: x - 18 + 6 + 14 + 16, y: TOP + 4 + Math.floor(i / 2) * 24 + (i % 2) * 11, w: 24, h: 9, kind: 'gen' }));
    const rooms = ((dc.schematic && dc.schematic.rooms) || []).map((r, i) => ({ n: i + 1, halls: r.halls, id: 'ROOM' + (i + 1) }));
    rooms.forEach(r => { const first = at.get(r.halls[0]), last = at.get(r.halls[r.halls.length - 1]); r.x = first.x; r.w = last.x + HW - first.x; r.y = TOP + PT + 30 * PH + 5 * GG + PB + 1; r.h = ELEC; });
    return { pairs, at, blocks, rooms, right: x - 18 + 6 + 14 + 16 + 24 };
  }

  const bandOf = (E, rk) => {
    const b = E.data.dataCentre.band;
    return rk.stale ? 'stale' : rk.inletC > b.allowableC ? 'over' : rk.inletC > b.recommendedC[1] ? 'high' : 'ok';
  };

  /* the plan as the demo draws it: every room, chiller, generator set and rack at its place on the site model (metres), the
     racks as one cell each along their row, the row's cells never overlapping. Needs dataCentre.plan; without it the plain layout below draws */
  function geoPlan(E, rows, o){
    const dc = E.data.dataCentre, G = dc.plan;
    if(!G || !rows.every(r => G.rooms.some(q => q.id === r.id))) return null;
    if(o.fit && !o.fitted){
      const first = geoPlan(E, rows, Object.assign({}, o, { w: 1000, fitted: true })), vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(first || '');
      if(!vb) return first;
      /* the large plan is drawn at the width that fills the room it has, so the drawing is near its own scale and its labels keep their size */
      const cp = window.document && window.document.querySelector('.dcCp'), cw = cp ? cp.clientWidth : 0, chh = cp ? cp.clientHeight : 0;
      const avW = Math.max(400, (cw || (window.innerWidth || 1500) - 580) - 346), avH = Math.max(300, (chh || (window.innerHeight || 800) - 52 - 137) - 100);
      const w = Math.round(Math.min(avW, avH * (+vb[1] / +vb[2])));
      return Math.abs(w - 1000) > 20 ? geoPlan(E, rows, Object.assign({}, o, { w, fitted: true })) : first;
    }
    const W = o.w || 380, out = [], cell = new Map(), box = new Map(), rooms = G.rooms, byRoom = id => rooms.find(q => q.id === id);
    const site = { x0: -30, x1: 30, z0: -27, z1: 26.5 };
    G.units.forEach(a => { const hx = a.w / 2, hz = a.d / 2; site.x0 = Math.min(site.x0, a.x - hx - 1); site.x1 = Math.max(site.x1, a.x + hx + 1); site.z0 = Math.min(site.z0, a.z - hz - 1); site.z1 = Math.max(site.z1, a.z + hz + 1); });
    if(o.crop){ const B = rooms.map(r => r.box); site.x0 = Math.min(...B.map(b => b[0])) - 2; site.x1 = Math.max(...B.map(b => b[2])) + 2; site.z0 = Math.min(...B.map(b => b[1])) - 2; site.z1 = Math.max(...B.map(b => b[3])) + 2; }
    const k = W / (site.x1 - site.x0), top = 34 / k, z0 = site.z0 - top;
    const H = Math.max(120, Math.round((site.z1 - z0) * k)), X0 = q => f1((q - site.x0) * k), Z0 = q => f1((q - z0) * k), S = q => f1(q * k);
    out.push(`<rect class="dcCpSite" x="${X0(site.x0)}" y="${Z0(site.z0)}" width="${S(site.x1 - site.x0)}" height="${S(site.z1 - site.z0)}" rx="3"/>`);
    rooms.filter(r => r.kind !== 'hall').forEach(r => { const b = r.box; out.push(`<g class="dcCpBlk"><rect x="${X0(b[0])}" y="${Z0(b[1])}" width="${S(b[2] - b[0])}" height="${S(b[3] - b[1])}"/><text x="${X0((b[0] + b[2]) / 2)}" y="${f1(Z0((b[1] + b[3]) / 2) + 4)}" text-anchor="middle">${esc(t(E, 'dc.cp.elec', { n: String(r.hall).slice(1) }))}</text></g>`); box.set('ROOM' + String(r.hall).slice(1), [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); });
    G.units.forEach(a => { const kind = /^CH/.test(a.id) ? 'cool' : 'gen'; out.push(`<rect class="dcCpBlk0" data-kind="${kind}" x="${X0(a.x - a.w / 2)}" y="${Z0(a.z - a.d / 2)}" width="${S(a.w)}" height="${S(a.d)}"><title>${esc(a.id)}</title></rect>`); box.set(a.id, [a.x, a.z]); });
    const pdus = ((dc.power && dc.power.nodes) || []).filter(n => n.type === 'pdu');
    rows.forEach(r => {
      const rm = byRoom(r.id), b = rm.box, sel = o.selHall === r.id, th = (dc.thermal.halls.find(q => q.hall === r.id) || {}).rows || [];
      const lines = th.map(row => ({ row, g: G.rows[r.id + ':' + row.id] })).filter(q => q.g).sort((p, q) => p.g.x - q.g.x), n = lines.length || 1, pitch = S(b[2] - b[0]) / n, w = f1(Math.max(3, Math.min(pitch - 3, pitch * 0.7)));
      out.push(`<g class="dcCpHall" data-hall="${esc(r.id)}"><rect class="dcCpHr" data-sel="${sel ? 1 : 0}" x="${X0(b[0])}" y="${Z0(b[1])}" width="${S(b[2] - b[0])}" height="${S(b[3] - b[1])}"/>`);
      lines.forEach(({ row, g }, i) => {
        const gaps = g.z.slice().sort((p, q) => p - q).map((z, j, a) => j ? z - a[j - 1] : 0).filter(d => d > 0.01), dz = gaps.length ? Math.min(...gaps) : 1;
        /* the large plan spreads the racks of a hall into cells across its width; the small one keeps each rack where it stands, at its own size */
        const spread = !!o.all, cw = spread ? w : f1(Math.max(1.5, S(g.w) - 0.6)), h = spread ? f1(Math.max(1.5, S(dz) - 1)) : f1(Math.max(1.5, S(g.d || 0.76) - 0.6));
        const x = spread ? f1(X0(b[0]) + pitch * (i + 0.5) - w / 2) : f1(X0(g.x - g.w / 2));
        row.racks.forEach((rk, j) => {
          if(g.z[j] == null) return;
          const free = r.freeSet.has(rk.id), y = f1(spread ? Z0(g.z[j]) - h / 2 : Z0(g.z[j] - (g.d || 0.76) / 2));
          cell.set(rk.id, { x, y, w: cw, h, hall: r.id, row: row.id });
          out.push(`<rect class="dcCpRk" data-b="${bandOf(E, rk)}"${o.free && free ? ' data-free="1"' : ''}${o.selRack === rk.id ? ' data-lit="1"' : ''}${o.mark && o.mark.has(rk.id) ? ' data-wi="1"' : ''} x="${x}" y="${y}" width="${cw}" height="${h}"/>`);
        });
        const lx = f1(spread ? x + w / 2 : X0(g.x) + (/^[AD]$/.test(row.id) ? -4 : /^[BE]$/.test(row.id) ? 4 : 0)), zs = g.z.filter(v => v != null);
        out.push(`<text class="dcCpRl" x="${lx}" y="${f1(Z0(Math.min(...zs)) - 5)}" text-anchor="middle">${esc(row.id)}</text><text class="dcCpRl" x="${lx}" y="${f1(Z0(Math.max(...zs)) + 14)}" text-anchor="middle">${esc(row.id)}</text>`);
      });
      pdus.filter(p => p.hall === r.id).forEach(p => { const pw = Math.max(5, S(1.6)), ph = Math.max(4, S(0.5)); out.push(`<rect class="dcCpPdu" x="${f1(p.feed === 'A' ? X0(b[0]) + 1 : X0(b[2]) - pw - 1)}" y="${f1(Z0(b[3]) - ph - 2)}" width="${f1(pw)}" height="${f1(ph)}"><title>${esc(p.id)}</title></rect>`); });
      out.push('</g>');
      box.set('HALL:' + r.id, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]);
    });
    const done = new Set();
    rows.forEach(r => {
      const b = byRoom(r.id).box, pn = parts(E, r.h);
      if(!done.has(pn.n)){ done.add(pn.n); const pair = rows.filter(q => parts(E, q.h).n === pn.n).map(q => byRoom(q.id).box); out.push(`<text class="dcCpHn" x="${X0((pair[0][0] + pair[pair.length - 1][2]) / 2)}" y="${f1(Z0(b[1]) - 18)}" text-anchor="middle">${esc(t(E, 'dc.cp.hallN', { n: pn.n }))}</text>`); }
    });
    rows.forEach(r => {
      const b = byRoom(r.id).box, pn = parts(E, r.h);
      out.push(`<text class="dcCpHs" x="${X0((b[0] + b[2]) / 2)}" y="${f1(Z0(b[1]) - 5)}" text-anchor="middle">${esc(pn.side)}</text>`);
      out.push(`<rect class="dcCpHit" data-act="${o.hallAct || 'dcCpPlanHall'}" data-v="${esc(r.id)}" tabindex="0" role="button" aria-label="${esc(hallName(E, r.id))}" x="${X0(b[0])}" y="${Z0(b[1])}" width="${S(b[2] - b[0])}" height="${S(b[3] - b[1])}"><title>${esc(hallName(E, r.id))}</title></rect>`);
    });
    if(o.rackAct) cell.forEach((c, id) => out.push(`<rect class="dcCpHit" data-act="${o.rackAct}" data-v="${esc(id)}" x="${f1(c.x - 0.5)}" y="${f1(c.y - 0.4)}" width="${f1(c.w + 1)}" height="${f1(c.h + 0.8)}" aria-label="${esc(id)}"/>`));
    const spot = asset => {
      if(cell.has(asset)){ const c = cell.get(asset); return [c.x + c.w / 2, c.y + c.h / 2, 2]; }
      const hall = /^SA-(.+)$/.exec(asset), room = /^UPS-(\d)/.exec(asset);
      const at = (hall && box.get('HALL:' + hall[1])) || box.get(asset) || (room && box.get('ROOM' + room[1]));
      return at ? [X0(at[0]), Z0(at[1]), 3.2] : null;
    };
    const used = new Map();
    active(E).forEach(al => { const s = spot(al.asset); if(!s) return; const kk = Math.round(s[0] / 2) + ':' + Math.round(s[1] / 2), n = used.get(kk) || 0; used.set(kk, n + 1);
      out.push(`<circle class="dcCpMk" data-sev="${esc(al.sev)}" cx="${f1(s[0] + (cell.has(al.asset) ? 0 : n * 3))}" cy="${f1(s[1])}" r="${s[2]}"><title>${esc(al.asset)}</title></circle>`); });
    return `<svg class="dcCpPlanSvg dcCpGeo" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(E.t('dc.cp.plan'))}" dir="ltr">${out.join('')}</svg>`;
  }

  /* the drawing, as the page's one SVG. o: all (every rack can be pressed), free (free positions outlined),
     selHall, selRack, hallAct, rackAct */
  function plan(E, rows, o){
    o = o || {};
    const geo = geoPlan(E, rows, o);
    if(geo) return geo;
    const L = layout(E, rows), cell = new Map(), out = [];
    const right = L.right, H = TOP + PT + 30 * PH + 5 * GG + PB + 1 + ELEC + 4;
    const boxX1 = L.blocks.reduce((m, b) => Math.max(m, b.x + b.w), 0) + 3;   /* the demo's dashed site line takes in the chillers and the generator sets */
    out.push(`<rect class="dcCpSite" x="-3" y="${TOP - 8}" width="${boxX1 + 3}" height="${H - TOP + 6}" rx="2"/>`);
    L.rooms.forEach(r => out.push(`<g class="dcCpBlk"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/><text x="${f1(r.x + r.w / 2)}" y="${f1(r.y + r.h / 2 + 1.5)}" text-anchor="middle">${esc(t(E, 'dc.cp.elec', { n: r.n }))}</text></g>`));
    L.blocks.forEach(b => out.push(`<rect class="dcCpBlk0" data-kind="${b.kind}" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"><title>${esc(b.id)}</title></rect>`));
    L.pairs.forEach(p => {
      const c0 = L.at.get(p.halls[0].id).x, c1 = L.at.get(p.halls[p.halls.length - 1].id).x + HW;
      out.push(`<text class="dcCpHn" x="${f1((c0 + c1) / 2)}" y="${TOP - 10}" text-anchor="middle">${esc(t(E, 'dc.cp.hallN', { n: p.n }))}</text>`);
    });
    rows.forEach(r => {
      const a = L.at.get(r.id), sel = o.selHall === r.id, th = (E.data.dataCentre.thermal.halls.find(q => q.hall === r.id) || {}).rows || [];
      out.push(`<g class="dcCpHall" data-hall="${esc(r.id)}"><rect class="dcCpHr" data-sel="${sel ? 1 : 0}" x="${a.x}" y="${a.y}" width="${HW}" height="${H - TOP - ELEC - 4 - 0}" />`);
      out.push(`<text class="dcCpHs" x="${f1(a.x + HW / 2)}" y="${TOP - 2}" text-anchor="middle">${esc(parts(E, r.h).side)}</text>`);
      th.forEach((row, ri) => {
        const cx = a.x + PX + ri * (CW + RG), y0 = a.y + PT;
        row.racks.forEach((rk, k) => {
          const y = f1(y0 + k * PH + Math.floor(k / PER) * GG), free = r.freeSet.has(rk.id);
          cell.set(rk.id, { x: cx, y, w: CW, h: CH, hall: r.id, row: row.id });
          out.push(`<rect class="dcCpRk" data-b="${bandOf(E, rk)}"${o.free && free ? ' data-free="1"' : ''}${o.selRack === rk.id ? ' data-lit="1"' : ''}${o.mark && o.mark.has(rk.id) ? ' data-wi="1"' : ''} x="${cx}" y="${y}" width="${CW}" height="${CH}"/>`);
        });
        const lx = f1(cx + CW / 2);
        out.push(`<text class="dcCpRl" x="${lx}" y="${y0 - 2.5}" text-anchor="middle">${esc(row.id)}</text><text class="dcCpRl" x="${lx}" y="${f1(y0 + 30 * PH + 5 * GG + 6.5)}" text-anchor="middle">${esc(row.id)}</text>`);
      });
      out.push('</g>');
      out.push(`<rect class="dcCpHit" data-act="${o.hallAct || 'dcCpPlanHall'}" data-v="${esc(r.id)}" tabindex="0" role="button" aria-label="${esc(hallName(E, r.id))}" x="${a.x}" y="${a.y}" width="${HW}" height="${H - TOP - ELEC - 4}"><title>${esc(hallName(E, r.id))}</title></rect>`);
    });
    if(o.rackAct) cell.forEach((c, id) => out.push(`<rect class="dcCpHit" data-act="${o.rackAct}" data-v="${esc(id)}" x="${c.x - 0.5}" y="${c.y - 0.4}" width="${c.w + 1}" height="${c.h + 0.8}" aria-label="${esc(id)}"/>`));
    /* the alarms that have a place on the drawing */
    const spot = (asset) => {
      if(cell.has(asset)){ const c = cell.get(asset); return [c.x + c.w / 2, c.y + c.h / 2, 1.4]; }
      const hall = /^SA-(.+)$/.exec(asset), room = /^UPS-(\d)/.exec(asset);
      if(hall && L.at.has(hall[1])){ const a = L.at.get(hall[1]); return [a.x + HW / 2, a.y + PT + 15 * PH, 2.2]; }
      const b = L.blocks.find(q => q.id === asset); if(b) return [b.x + b.w / 2, b.y + b.h / 2, 2.4];
      const r = room && L.rooms.find(q => String(q.n) === room[1]); if(r) return [r.x + r.w / 2 - 20, r.y + r.h / 2, 2.4];
      return null;
    };
    const used = new Map();
    active(E).forEach(al => { const s = spot(al.asset); if(!s) return; const k = Math.round(s[0]) + ':' + Math.round(s[1]), n = used.get(k) || 0; used.set(k, n + 1);
      out.push(`<circle class="dcCpMk" data-sev="${esc(al.sev)}" cx="${f1(s[0] + n * 2.4)}" cy="${f1(s[1])}" r="${s[2]}"><title>${esc(al.asset)}</title></circle>`); });
    return `<svg class="dcCpPlanSvg" viewBox="0 0 ${right + 4} ${H}" role="group" aria-label="${esc(E.t('dc.cp.plan'))}" dir="ltr">${out.join('')}</svg>`;
  }

  function legend(E, o){
    const b = E.data.dataCentre.band;
    return `<div class="dcCpLeg" aria-label="${esc(E.t('dc.cp.bands'))}"><span><i data-b="ok"></i>${esc(t(E, 'dc.cp.kOk', { lo: b.recommendedC[0], hi: b.recommendedC[1] }))}</span><span><i data-b="high"></i>${esc(t(E, 'dc.cp.kHigh', { hi: b.recommendedC[1] }))}</span><span><i data-b="over"></i>${esc(t(E, 'dc.cp.kOver', { a: b.allowableC }))}</span><span><i data-b="stale"></i>${esc(E.t('dc.cp.stale'))}</span>${o && o.free ? `<span><i data-free="1"></i>${esc(E.t('dc.cp.kFree'))}</span>` : ''}<span class="dcCpLegMk"><i aria-hidden="true"></i>${esc(E.t('dc.cp.dot'))}</span></div>`;
  }

  /* the card beside the large plan: the rack pressed, or the hall pressed */
  function card(E, rows){
    const rk = E.state.dcCpRack, hid = E.state.dcCpSelHall, deg = E.lang === 'ar' ? '°م' : '°C', C = E.data.dataCentre.capacity;
    if(rk){
      const r = rows.find(q => q.racks.some(x => x.id === rk)), x = r && r.racks.find(q => q.id === rk);
      if(x){
        const free = r.freeSet.has(rk), fan = r.coolKw / r.it, ck = x.kw * fan;
        return `<h4><bdi dir="ltr">${esc(rk)}</bdi></h4><p class="dcCpCap">${esc(t(E, 'dc.cp.rkWhere', { h: hallName(E, r.id), r: x.row }))}</p>
          <p class="dcCpPos" data-free="${free ? 1 : 0}">${esc(E.t(free ? 'dc.cp.rkFree' : 'dc.cp.rkUsed'))}</p>
          ${free ? `<p class="dcCpCap">${esc(t(E, 'dc.cp.rkFreeC', { k: num(r.it / r.used, 1) }))}</p>`
            : `<dl class="dcCpDl"><dt>${esc(E.t('dc.cp.rkPwL'))}</dt><dd>${esc(iso(E, t(E, 'dc.cp.rkPw', { k: num(x.kw, 1), r: num(C.stripRatedKw, 1) })))}</dd>
              <dt>${esc(E.t('dc.cp.rkCoolL'))}</dt><dd>${esc(iso(E, t(E, 'dc.cp.rkCool', { k: num(ck, 1), c: num(Math.round(r.coolKw)), p: num(ck / r.coolKw * 100, 1) })))}</dd></dl>
              <p class="dcCpCap">${esc(t(E, 'dc.cp.rkCoolB', { f: num(fan, 2) }))}</p>`}
          <p>${esc(E.t('dc.cp.rkInlet'))} <b>${esc(iso(E, num(x.inletC, 1) + ' ' + deg))}</b>${x.stale ? ' · ' + esc(E.t('dc.cp.stale')) : ''}</p>
          ${U.subOn('thermal') ? `<p><button type="button" class="btnG btnSm" data-act="dcCpOpenRack" data-hall="${esc(r.id)}" data-row="${esc(x.row)}" data-v="${esc(rk)}">${esc(E.t('dc.cp.open'))}</button></p>` : ''}`;
      }
    }
    const r = hid && rows.find(q => q.id === hid);
    if(r) return `<h4>${esc(hallName(E, r.id))}</h4><dl class="dcCpDl"><dt>${esc(E.t('dc.cp.power'))}</dt><dd>${esc(iso(E, num(Math.round(r.it)) + ' / ' + num(r.cap) + ' ' + E.t('dc.cp.kw')))}</dd>
      <dt>${esc(E.t('dc.cp.cool'))}</dt><dd>${esc(iso(E, num(Math.round(r.coolKw)) + ' / ' + num(r.coolCap) + ' ' + E.t('dc.cp.kw')))}</dd>
      <dt>${esc(E.t('dc.cp.space'))}</dt><dd>${esc(t(E, 'dc.cp.hPos', { u: r.used, o: r.of }))}</dd></dl><p class="dcCpCap">${esc(E.t('dc.cp.hBars'))}</p>`;
    return `<p class="dcCpCap">${esc(E.t('dc.cp.none'))}</p>`;
  }

  function max(E, rows){
    return `<div class="dcCpMax" role="dialog" aria-modal="true" aria-label="${esc(E.t('dc.cp.maxT'))}"><header><b>${esc(E.t('dc.cp.maxT'))}</b><span class="dcCpCap">${esc(E.t('dc.cp.maxHint'))}</span>
      <button type="button" class="btnG btnSm" data-act="dcCpMaxX" aria-label="${esc(E.t('dc.cp.close'))}">${esc(E.t('dc.cp.close'))}</button></header>
      <div class="dcCpMaxB"><div class="dcCpMaxP">${plan(E, rows, { all: true, free: true, selHall: E.state.dcCpSelHall, selRack: E.state.dcCpRack, rackAct: 'dcCpRack', crop: true, fit: true })}${legend(E, { free: true })}</div>
        <aside class="dcCpMaxC" aria-live="polite">${card(E, rows)}</aside></div></div>`;
  }

  Object.assign(CP, { plan, legend, max });
})();
