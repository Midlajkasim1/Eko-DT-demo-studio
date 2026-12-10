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

  /* the drawing, as the page's one SVG. o: all (every rack can be pressed), free (free positions outlined),
     selHall, selRack, hallAct, rackAct */
  function plan(E, rows, o){
    o = o || {};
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
      <div class="dcCpMaxB"><div class="dcCpMaxP">${plan(E, rows, { all: true, free: true, selHall: E.state.dcCpSelHall, selRack: E.state.dcCpRack, rackAct: 'dcCpRack' })}${legend(E, { free: true })}</div>
        <aside class="dcCpMaxC" aria-live="polite">${card(E, rows)}</aside></div></div>`;
  }

  Object.assign(CP, { plan, legend, max });
})();
