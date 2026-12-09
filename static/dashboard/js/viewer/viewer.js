/* ============================================================================
   EKO viewer CHROME — dock, flyouts, markers, pills, timeline, popups.
   Model rendering happens behind /js/viewer/viewer-api.js; this file never
   touches engine internals. The dock reads the adapter's capability flags
   and disables unsupported tools with a tooltip.
   Geometry carried from the approved reference (see /docs/parity-diff.md).
   ============================================================================ */
window.EKO_V = (function(){
  'use strict';
  const C = () => window.EKO_C;
  const caps = E => (E.engine && E.engine.capabilities) || {};

  /* Markers: 16px severity shapes, 1px dark outline, no glyph inside;
     clusters 20px with the count. Projected through the engine. */
  /* Last settled projection per world point (D64): a re-render emits the
     cached position inline and pre-stamps the layer, so markers never blink
     out for the two frames until the post-layout projection confirms them.
     A point with no cache (first paint, new marker) stays hidden until then. */
  const lastProj = {};
  let lastSig = '';                 /* page + host size the cache was made for */
  let fontsHooked = false;
  /* Markers cache by their data-key (alarm id, or as:<asset> for equipment
     dots — neither has a meaningful x/y on the live model); chips by x,y. */
  const projKey = (x, y, key) => key ? 'k:' + key : (+x) + ',' + (+y);
  const hostSig = E => { const h = document.getElementById('enginehost'); if(!h) return '';
    const r = h.getBoundingClientRect();
    const hid = E.state.alarmF && E.state.alarmF.sev ? [...E.state.alarmF.sev].sort().join(',') : '';
    return E.state.pageId + ':' + (E.state.module || '') + ':' + (E.state.sub || '') + ':' + hid + ':' + (E.state.showAcked ? 1 : 0) + ':' + (E.state.markersOn ? 1 : 0) + ':' + Math.round(r.width) + 'x' + Math.round(r.height); };
  /* valid only for a re-render of the SAME page with the SAME host box — a
     route change or a resize always waits for a fresh projection */
  let cacheOK = false;
  const cachedStyle = (x, y, id) => { const c = cacheOK && lastProj[projKey(x, y, id)];
    return c ? ` style="left:${c.left};top:${c.top}${c.on ? '' : ';display:none'}"` : ''; };
  const allCached = pts => cacheOK && pts.length > 0 && pts.every(p => lastProj[projKey(p.x, p.y, p.key)]);
  /* IFC GUID of an asset via the host 3D engine; null when the equipment is
     not in the model or no host engine is attached */
  const guidOf = assetId => { const HE = window.EKO_HOST_ENGINE;
    return HE && HE.bimIdFor && assetId ? HE.bimIdFor(assetId) : null; };
  const SEV_RANK = { critical: 0, high: 1, medium: 2, low: 3 };
  /* Live rows arrive as critical / warning / info. A warning is a high marker. */
  const sevOf = a => {
    const s = String(a && a.sev || '').toLowerCase();
    if (s === 'critical') return 'critical';
    if (s === 'high' || s === 'warning') return 'high';
    return 'medium';
  };
  /* A marker's inline position: its cached one, or — when the rest of the
     layer is cached — hidden on its own until position() places it, so a new
     marker never makes the whole layer blink. */
  const mkStyle = (x, y, key) => cachedStyle(x, y, key) || (cacheOK ? ' style="display:none"' : '');
  /* The popup's last placement, keyed by what it shows: a re-render (every
     live-data refresh) emits it in place, so an open popup never blinks out
     for the two frames until position() confirms it. */
  let lastPop = null;
  const popPlaced = E => lastPop && lastPop.key === E.state.mkPop && lastSig !== '' && hostSig(E) === lastSig
    ? ` style="left:${lastPop.left};top:${lastPop.top}" data-placed="1"` : '';
  /* Is this marker the selected equipment (E.state.paint)? Compared by model
     element, so rows sharing one element all read as selected. */
  const isSel = (E, assetId, g) => { const p = E.state.paint; return !!p && (p === assetId || (!!g && guidOf(p) === g)); };
  /* Every marker's tooltip names its equipment the same way: type · code
     ("FCU · FCU-ANC09-FF-01"), or the code alone when the type is unknown. */
  const eqName = (E, id) => { const s = (E.data.assets || []).find(x => x.id === id);
    const type = s && (E.lang === 'ar' ? (s.typeAr || s.typeEn) : s.typeEn);
    return type ? type + ' · ' + id : String(id || ''); };

  function markers(E){
    cacheOK = lastSig !== '' && hostSig(E) === lastSig;
    if(!E.state.markersOn) return '<div class="mklayer"></div>';
    /* alert-centre display filter (D30); only LOCATED alarms get a marker —
       an alarm without a world position has nothing to point at (D64) */
    let list = E.visAlarms().filter(a => (isFinite(+a.x) && isFinite(+a.y)) || a.bimId || guidOf(a.asset));
    if (E.state.module === 'systems' && E.state.sub) {
      const grp = ((E.data.systems && E.data.systems.groups) || []).find(g => g.id === E.state.sub);
      if (grp && grp.sysKey) list = list.filter(a => E.alarmInGroup(a, grp));
    }
    if (E.state.module === 'utilities') {
      const sub = E.state.sub;
      list = list.filter(a => {
        const d = E.utilDomain(a);
        if (!d) return false;
        return sub === 'water' || sub === 'gas' ? d === sub : true;
      });
    }
    /* One marker per equipment. The colour is the worst severity. The number
       is every open alarm on that equipment, not only the winning severity. */
    const where = a => guidOf(a.asset) || a.bimId || a.asset || (Math.round(a.x) + ',' + Math.round(a.y));
    const groups = new Map();
    list.forEach(a => { const k = where(a); if(!groups.has(k)) groups.set(k, []); groups.get(k).push(a); });
    let out = '';
    const pts = [];
    groups.forEach((g, loc) => {
      const buckets = { critical: [], high: [], medium: [] };
      g.forEach(a => buckets[sevOf(a)].push(a));
      const sev = ['critical', 'high', 'medium'].find(s => buckets[s].length);
      const head = buckets[sev][0];
      if (g.length === 1) {
        out += marker(E, head, loc);
        pts.push({ key: head.id });
        return;
      }
      pts.push({ key: head.id });
      const acked = E.coreUi && buckets[sev].every(a => a.ack);
      out += `<button class="mk mkclu" data-key="${C().esc(head.id)}" data-sev="${sev}" data-ack="${acked ? 1 : 0}" data-x="${head.x}" data-y="${head.y}" data-z="${head.z || ''}" data-bimid="${guidOf(head.asset) || head.bimId || ''}" data-asset="${C().esc(head.asset || '')}"${mkStyle(head.x, head.y, head.id)} data-act="mkClu" data-alarm="${head.id}" data-n="${g.length}" data-sel="${isSel(E, head.asset, loc) ? 1 : 0}"
        aria-label="${C().esc(E.t('alarmsN', { n: g.length }))}" data-tip="${C().esc(eqName(E, head.asset) + ' · ' + E.t('cluTip',{n:g.length}))}">${C().sevGlyph(sev, acked, 20, true)}</button>`;
    });
    /* Extra engine-alarmed assets only if a visible (filtered) alarm still
       belongs to them — otherwise Alert Centre filters would leave a stray dot. */
    const visAssets = new Set(list.map(a => a.asset));
    const seen = new Set();
    const alarmed = (g, s) => {
      const HE = window.EKO_HOST_ENGINE;
      return HE && HE.isAlarmed ? HE.isAlarmed(g) : !!(s && s.st === 'alarm');
    };
    (E.data.assets || []).forEach(s => {
      const g = guidOf(s.id);
      if(!g || groups.has(g) || seen.has(g) || !visAssets.has(s.id) || !alarmed(g, s)) return;
      seen.add(g);
      out += assetMarker(E, s, g);
      pts.push({ key: 'as:' + s.id });
    });
    const focused = E.state.assetSel && E.state.assetSel === E.state.paint;
    return `<div class="mklayer"${focused ? ' data-asset-focus="1"' : ''}${cacheOK && pts.length ? ' data-proj="1"' : ''}>${out}</div>`;
  }
  const marker = (E, a, where) =>
    `<button class="mk" data-key="${C().esc(a.id)}" data-sev="${sevOf(a)}" data-ack="${a.ack ? 1 : 0}" data-x="${a.x}" data-y="${a.y}" data-z="${a.z || ''}" data-bimid="${guidOf(a.asset) || a.bimId || ''}" data-asset="${C().esc(a.asset || '')}" data-act="mkOpen" data-alarm="${a.id}"${mkStyle(a.x, a.y, a.id)}
       data-sel="${isSel(E, a.asset, where) ? 1 : 0}" data-pulse="${E.state.mkPulse===a.id?1:0}" aria-label="${C().esc(a.asset)}" data-tip="${C().esc(eqName(E, a.asset))}">
       ${C().sevGlyph(sevOf(a), !!a.ack, 16, true)}</button>`;
  const assetMarker = (E, s, g) => {
    const esc = C().esc, tip = eqName(E, s.id), key = 'as:' + s.id, sel = isSel(E, s.id, g);
    /* the same alarm rule the engine paints the model with, so dot and model agree */
    const HE = window.EKO_HOST_ENGINE, alarm = HE && HE.isAlarmed ? HE.isAlarmed(g) : s.st === 'alarm';
    let sev = 'critical', best = 9;
    (s.alarms || []).forEach(id => { const a = E.alarm(id); if (!a) return; const bucket = sevOf(a); const r = SEV_RANK[bucket] ?? 9; if (r < best) { best = r; sev = bucket; } });
    return `<button class="mk mkasset" data-key="${esc(key)}" data-bimid="${esc(g)}" data-asset="${esc(s.id)}" data-act="mkAsset"${mkStyle(null, null, key)}
       data-st="${alarm ? 'alarm' : 'ok'}" data-sev="${alarm ? esc(sev) : ''}" data-sel="${sel ? 1 : 0}" aria-pressed="${sel}"
       aria-label="${esc(tip)}" data-tip="${esc(tip)}">${alarm ? C().sevGlyph(sev, false, 16, true) : '<i aria-hidden="true"></i>'}</button>`;
  };
  const chipLayer = (chips) =>
    `<div class="pmulayer"${allCached(chips) ? ' data-proj="1"' : ''}>${chips.map(pc =>
      `<span class="pmuchip" data-x="${pc.x}" data-y="${pc.y}"${cachedStyle(pc.x, pc.y)}>${C().esc(pc.id)}</span>`).join('')}</div>`;

  /* Projection runs only against SETTLED geometry (D52): never in the same
     task as the render. Layers render without data-proj and CSS keeps their
     markers display:none until a post-layout projection stamps it, so an
     unprojected marker can never widen the page; a projected one is shown
     only when it lands INSIDE the host box (outside = hidden, never clamped
     onto the wrong building feature). */
  let projRaf = 0;
  function schedulePosition(E){
    cancelAnimationFrame(projRaf);
    projRaf = requestAnimationFrame(() => { projRaf = requestAnimationFrame(() => { watchLift(); position(E); }); });
  }
  function position(E){
    if (window.EKO !== E) return;
    const host = document.getElementById('enginehost');
    if(!host) { if (E.coreUi) window.EKO_POPUI?.close(true); return; }
    const hr = host.getBoundingClientRect();
    if(hr.width < 2 || hr.height < 2) return;   /* not laid out: stays hidden */
    const sig = hostSig(E);
    if(sig !== lastSig){ for(const k in lastProj) delete lastProj[k]; lastSig = sig; }
    const project = (el, lr) => {
      const p = E.engine.worldToScreen({
        x: +el.dataset.x,
        y: +el.dataset.y,
        z: el.dataset.z ? +el.dataset.z : undefined,
        bimId: el.dataset.bimid,
        asset: el.dataset.asset,
        alarm: el.dataset.alarm,
        alt: el.dataset.alt,
        pin: el.dataset.pin
      });
      const on = p.visible && p.x >= 0 && p.x <= hr.width && p.y >= 0 && p.y <= hr.height;
      const left = (p.x + hr.left - lr.left).toFixed(1) + 'px', top = (p.y + hr.top - lr.top).toFixed(1) + 'px';
      el.style.left = left; el.style.top = top;
      el.style.display = on ? '' : 'none';
      lastProj[projKey(el.dataset.x, el.dataset.y, el.dataset.key)] = { left, top, on };
    };
    const layer = document.querySelector('.mklayer');
    const lr = layer && layer.getBoundingClientRect();
    const dx = lr ? hr.left - lr.left : 0, dy = lr ? hr.top - lr.top : 0;
    if(layer){ layer.querySelectorAll('.mk').forEach(el => project(el, lr)); layer.dataset.proj = '1'; }
    document.querySelectorAll('.hmlayer').forEach(lay => {
      const hlr = lay.getBoundingClientRect();
      lay.querySelectorAll('.hmzone3d').forEach(el => project(el, hlr));
      lay.dataset.proj = '1';
    });
    /* Chips offset against their OWN layer: .pmulayer spans the whole
       viewer column in the stacked layout, so borrowing the marker layer's
       rectangle (a 0×0 anchor there) would misplace them. */
    /* D122: a chip that lands on a marker or cluster badge is nudged above
       it (data-nudge), so a meter label never hides an alarm count */
    const mks = layer ? [...layer.querySelectorAll('.mk')].filter(m => m.style.display !== 'none').map(m => m.getBoundingClientRect()) : [];
    document.querySelectorAll('.pmulayer').forEach(lay => {
      const plr = lay.getBoundingClientRect();
      const chipsHere = [...lay.querySelectorAll('.pmuchip')];
      chipsHere.forEach(el => { project(el, plr); delete el.dataset.nudge; });
      lay.dataset.proj = '1';   /* chips are display:none until the layer is projected — so measure AFTER this */
      if(mks.length) chipsHere.forEach(el => { if(el.style.display === 'none') return;
        const r = el.getBoundingClientRect();
        if(mks.some(m => r.left < m.right + 2 && r.right > m.left - 2 && r.top < m.bottom + 2 && r.bottom > m.top - 2)) el.dataset.nudge = 'up'; });
    });
    if (E.coreUi && window.EKO_POPUI) positionMedicalPopup(E, hr);
    /* The marker popup anchors beside its marker's projected position on
       desktop; in the stacked layout the CSS bottom sheet owns placement,
       so no inline coordinates there. */
    const pop = document.querySelector('.mkpop[data-x]');
    if(pop && window.innerWidth >= 768){
      const p = E.engine.worldToScreen({
        x: +pop.dataset.x,
        y: +pop.dataset.y,
        z: pop.dataset.z ? +pop.dataset.z : undefined,
        bimId: pop.dataset.bimid,
        asset: pop.dataset.asset,
        alarm: pop.dataset.alarm
      });
      const inView = p.visible && p.x >= 0 && p.x <= hr.width && p.y >= 0 && p.y <= hr.height;
      if(!inView){ delete pop.dataset.placed; lastPop = null; return; }   /* the marker left the view: the popup waits, hidden, and returns with it */
      const par = (pop.offsetParent || host).getBoundingClientRect();
      const mx = p.x + hr.left - par.left, my = p.y + hr.top - par.top;   /* the marker in the popup's own frame */
      const W = par.width, H = par.height, pw = pop.offsetWidth, ph = pop.offsetHeight, GAP = 108, PAD = 12, MK = 28;
      let left, top;
      if(mx + GAP + pw <= W - PAD) left = mx + GAP;
      else if(mx - GAP - pw >= PAD) left = mx - GAP - pw;
      else left = Math.max(PAD, Math.min(mx - pw / 2, W - pw - PAD));
      top = Math.max(PAD, Math.min(my - ph - 20, H - ph - PAD));
      const covers = () => left < mx + MK + 36 && left + pw > mx - MK - 36 && top < my + MK + 36 && top + ph > my - MK - 36;
      if(covers()){
        if(mx + GAP + pw <= W - PAD) left = mx + GAP;
        else if(mx - GAP - pw >= PAD) left = mx - GAP - pw;
        top = my - GAP - ph;
        if(top < PAD) top = my + GAP;
        if(top + ph > H - PAD) top = Math.max(PAD, H - ph - PAD);
      }
      pop.style.left = left.toFixed(1) + 'px'; pop.style.top = top.toFixed(1) + 'px';
      pop.dataset.placed = '1';
      lastPop = { key: E.state.mkPop, left: pop.style.left, top: pop.style.top };
    }
  }

  function positionMedicalPopup(E, hostRect) {
    const ui = window.EKO_POPUI;
    const record = E.state.markersOn && E.state.mkPop && E.alarm(E.state.mkPop);
    if (!record) { ui.close(true); return; }
    const current = ui.current();
    const p = E.engine.worldToScreen({ x: +record.x, y: +record.y, z: record.z,
      bimId: record.bimId || guidOf(record.asset), asset: record.asset, alarm: record.id });
    if (!p.visible || p.x < 0 || p.x > hostRect.width || p.y < 0 || p.y > hostRect.height) {
      if (current) ui.close(true);
      return;
    }
    const anchor = { x: hostRect.left + p.x, y: hostRect.top + p.y };
    const asset = E.data.assets.find(r => r.id === record.asset) || { id: record.asset, bimId: record.bimId };
    const { zone, zoneAr } = asset;
    const detail = C().medicalAsset(asset);
    const place = [...new Set(E.lang === 'ar' ? [zoneAr || zone, detail.levelAr || detail.level] : [zone, detail.level])].filter(Boolean).join(' · ');
    const html = ui.html({ asset: detail, alarm: { ...C().medicalAlarm(E, record), wo: C().alarmCenterWo(E, record) }, place, lang: E.lang,
      now: E.nowMs(), person: who => E.person(who), canRaise: false });
    if (current?.assetId !== asset.id) {
      ui.close(true);
      ui.open({ assetId: asset.id, anchor, html });
    } else {
      ui.update(html);
      const old = current.anchor;
      if (old && Math.hypot(old.x - anchor.x, old.y - anchor.y) > 1) {
        ui.cameraMoving(true);
        ui.cameraMoving(false);
      }
      ui.moveAnchor(anchor);
    }
  }

  /* D128: the two-step marker interaction. A marker click opens THIS popup,
     anchored to the marker (position() places it); "Details" opens the docked
     asset panel. Severity chip · plain asset name with its code · the alarm's
     two lines · impact where known · Details (primary) · Create work order. */
  function mkPop(E){
    const key = E.state.mkPop;
    if(typeof key === 'string' && key.indexOf('asset:') === 0) return assetPop(E, key.slice(6));
    if(typeof key === 'string' && key.indexOf('el:') === 0) return elementPop(E, key.slice(3));
    const a = key && E.alarm(key);
    if(!a) return '';
    if (E.coreUi && window.EKO_POPUI) return '';
    const t = E.t.bind(E), esc = C().esc, ar = E.lang === 'ar';
    const asset = (E.data.assets || []).find(x => x.id === a.asset) || {};
    const name = ar ? (asset.typeAr || asset.typeEn || a.asset) : (asset.typeEn || a.asset);
    const zone = ar ? (asset.zoneAr || asset.zone || '') : (asset.zone || '');
    const l = E.alarmParts(a, false);
    const woDone = E.state.woRaised[a.asset];
    const n = E.state.mkPopN || 0;
    return `<div class="mkpop mzglass col gap8" data-x="${a.x}" data-y="${a.y}" data-z="${a.z || ''}" data-bimid="${a.bimId || ''}" data-asset="${a.asset || ''}" data-alarm="${a.id}" data-born="${E.state.born==='pop'?1:0}"${popPlaced(E)} role="dialog" aria-label="${esc(name + ' ' + a.asset)}">
      <div class="draghandle"></div>
      <div class="row gap8 aiC"><span class="statchip" data-sev="${esc(a.sev)}">${esc(t('rpSev.' + a.sev))}</span>${a.ack ? `<span class="tCap">${esc(t('ackedShort'))}</span>` : ''}<span class="grow"></span>
        <button class="iconbtn icon26" data-act="mkClose" aria-label="${esc(t('close'))}">${C().icon('x',12)}</button></div>
      <div class="col"><b class="mkname">${esc(name)}</b><span class="tMonoS mkcode">${esc(a.asset)}${zone ? ` · ${esc(zone)}` : ''}</span></div>
      <div class="mkbox col gap2" data-sev="${esc(a.sev)}"><span class="mkwhat">${esc(l.main)}</span>${l.sub ? `<span class="mkwhat mktech">${esc(l.sub)}</span>` : ''}</div>
      ${l.rec ? `<div class="mkbox col gap2"><span class="tCap">${esc(t('apRecommended'))}</span><span class="mkwhat mktech">${esc(l.rec)}</span></div>` : ''}
      ${a.impactAedMo ? `<span class="mkimpact tMonoS cWarn">${esc(t('mkImpact', { v: C().fmt(a.impactAedMo) }))}</span>` : ''}
      ${n > 1 ? `<span class="tCap">${esc(t('mkCluNote', { n }))}</span>` : ''}
      <div class="row gap6 mkacts">
        <button class="btnP btnSm" data-act="mkDetails" data-alarm="${esc(a.id)}">${esc(t('details'))}</button>
        ${woDone || (E.state.woPhase||{})[a.asset]
          ? C().woBtn(E, a.asset)
          : `<button class="btnG btnSm" data-act="cwo" data-asset="${esc(a.asset)}">${esc(t('cwo'))}</button>`}
      </div></div>`;
  }

  /* A click on the model with Select armed, for an element that is not in
     the register. Same card as a marker: what it is, then its name. */
  function elementPop(E, bimId){
    const el = E.state.pickEl && E.state.pickEl.bimId === bimId ? E.state.pickEl : { bimId, name:'', type:'', category:'' };
    const t = E.t.bind(E), esc = C().esc;
    const cls = String(el.category || '').replace(/^IFC/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
    const name = el.name || cls || bimId;
    const sub = [cls && cls !== name ? cls : '', el.type || ''].filter(Boolean).join(' · ');
    return `<div class="mkpop mzglass col gap8" data-x="" data-y="" data-z="" data-bimid="${esc(bimId)}" data-born="${E.state.born==='pop'?1:0}"${popPlaced(E)} role="dialog" aria-label="${esc(name)}">
      <div class="draghandle"></div>
      <div class="row gap8 aiC"><span class="statchip" data-sev="medium">${esc(cls || t('stNormal'))}</span><span class="grow"></span>
        <button class="iconbtn icon26" data-act="mkClose" aria-label="${esc(t('close'))}">${C().icon('x',12)}</button></div>
      <div class="col"><b class="mkname">${esc(name)}</b>${sub ? `<span class="tMonoS mkcode">${esc(sub)}</span>` : ''}</div>
      <span class="mkwhat">${esc(bimId)}</span>
    </div>`;
  }

  /* The same popup for an equipment dot (no alarm marker on it): status,
     name and code, a few live readings, then Details / Create work order.
     Opened as mkPop = "asset:<id>", so every path that closes the alarm
     popup (click-away, Escape, swipe, route change) closes this one too. */
  function assetPop(E, id){
    const g0 = guidOf(id);
    const s = (E.data.assets || []).find(x => x.id === id) || (g0 ? { id, st: 'ok', typeEn: id, params: [] } : null);
    if(!s) return '';
    const t = E.t.bind(E), esc = C().esc, ar = E.lang === 'ar';
    const g = g0, HE = window.EKO_HOST_ENGINE;
    const alarm = HE && HE.isAlarmed && g ? HE.isAlarmed(g) : s.st === 'alarm';
    const name = ar ? (s.typeAr || s.typeEn || id) : (s.typeEn || id);
    const where = [ar ? (s.levelAr || s.level) : s.level, ar ? (s.zoneAr || s.zone) : s.zone].filter(Boolean).join(' · ');
    const params = (s.params || []).slice(0, 3);
    /* register rows that share this model element (the mapping points several at one element) */
    const also = g ? (E.data.assets || []).filter(x => x.id !== id && guidOf(x.id) === g).map(x => x.id) : [];
    const woDone = E.state.woRaised[id];
    return `<div class="mkpop mzglass col gap8" data-x="" data-y="" data-z="" data-bimid="${esc(g || '')}" data-asset="${esc(id)}" data-born="${E.state.born==='pop'?1:0}"${popPlaced(E)} role="dialog" aria-label="${esc(name + ' ' + id)}">
      <div class="draghandle"></div>
      <div class="row gap8 aiC"><span class="statchip" data-sev="${alarm ? 'high' : 'ok'}">${esc(t(alarm ? 'mkEqAlarm' : 'stNormal'))}</span><span class="grow"></span>
        <button class="iconbtn icon26" data-act="mkClose" aria-label="${esc(t('close'))}">${C().icon('x',12)}</button></div>
      <div class="col"><b class="mkname">${esc(name)}</b><span class="tMonoS mkcode">${esc(id)}${where ? ` · ${esc(where)}` : ''}</span></div>
      ${alarm ? '' : `<span class="mkwhat">${esc(t('wall.noAlarms'))}</span>`}
      ${params.length ? `<div class="mkparams">${params.map(p => `<span class="tCap mkplbl" data-tip="${esc(E.ph(p[0]))}" data-tipif="trunc">${esc(E.ph(p[0]))}</span><span class="tMonoS mkpval">${esc(p[2])}</span>`).join('')}</div>` : ''}
      ${also.length ? `<span class="tCap">${esc(also.join(', '))}</span>` : ''}
      <div class="row gap6 mkacts">
        <button class="btnP btnSm" data-act="openAsset" data-asset="${esc(id)}" data-tab="alarms">${esc(t('details'))}</button>
        ${woDone || (E.state.woPhase||{})[id]
          ? C().woBtn(E, id)
          : `<button class="btnG btnSm" data-act="cwo" data-asset="${esc(id)}">${esc(t('cwo'))}</button>`}
      </div></div>`;
  }

  /* Viewport controls (D69) live in js/viewer/toolbar.js — bottom-centre
     bar, More flyout / phone sheet, radial accelerator. `dock` stays the
     name the pages and the gallery call. */
  function dock(E){ return window.EKO_VT.toolbar(E); }

  const minimap = E => `<div class="minimap mzglass mzflyin" data-born="${E.state.born==='bloom'?1:0}" aria-label="${C().esc(E.t('dockMinimap'))}">
    <canvas class="mmap-view" width="256" height="256"></canvas>
    <svg class="mmap-ov" viewBox="0 0 256 256" aria-hidden="true">
      <defs><clipPath id="mmap-clip"><rect width="256" height="256" rx="8"/></clipPath></defs>
      <g clip-path="url(#mmap-clip)">
        <polygon class="mmap-frust" fill="rgba(46,91,146,.18)" stroke="var(--acc)" stroke-width="2"/>
      </g>
      <g class="mmap-head">
        <polygon points="0,-11 7,8 -7,8" fill="var(--acc)" stroke="#fff" stroke-width="1.2"/>
      </g>
    </svg></div>`;

  /* Corner caption (the marker toggle left the canvas in D70: it is the eye
     control in the alarm surfaces). */
  const caption = E => `<div id="vpcaption">${C().esc(E.lang==='ar'?E.data.nameAr:E.data.nameEn)} · ${C().esc(E.t('cap3dModel'))}</div>`;   /* E17: "Demo Medical Centre · 3D model"; "LIVE MODEL" contradicted the Demo data badge */

  /* A moment on the app's one clock (the browser's): "HH:MM" today, the
     weekday within the week ("Tue 14:00"), the date beyond ("13 Sep 14:00"). */
  function clockLabel(E, ms){
    const d = new Date(ms), now = new Date();
    const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const day0 = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((day0(now) - day0(d)) / 864e5);
    if(days === 0) return hm;
    const loc = E.lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB';
    return d.toLocaleDateString(loc, days > 0 && days < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }) + ' ' + hm;
  }

  /* Timeline strip (D145 / D168 anatomy): LIVE / HISTORY, previous and next
     event, the metric modes, the window, then the curve with the alarm
     markers over a clock axis, and a caption under it all.
     The curve is the site's load as HOURLY AVERAGES in kW: data-map.js builds
     timeline24 from the meters, each hour with its real start; the standalone
     demo draws the fixture's load24hMw. AED/h and kg CO2/h are the same curve
     through the site's tariff and emission-factor records (kW × AED/kWh =
     AED/h); a mode whose record is missing (rate not above zero, or no record
     id) is not offered, and a remembered choice of it falls back to kW. The
     window rolls and ends now; 3 d and Custom need the history feed (D31). */
  /* the strip's window (client, 3 Dec): Last 6 hours, Last 24 hours, Today, Weekly (7 days), Monthly (30 days) or a Custom range of dates.
     hours: its length; back: how far its end is before now (a Custom range that ends before today) */
  const TL_RANGES = ['6h', 'day', 'today', 'week', 'month', 'custom'];
  function tlWin(E){
    const H = 36e5, now = Date.now(), s = E.state;
    let key = TL_RANGES.indexOf(s.tlRange) >= 0 ? s.tlRange : 'day', end = now, start;
    const day = v => { const p = String(v || '').split('-').map(Number); return p.length === 3 && p.every(isFinite) ? new Date(p[0], p[1] - 1, p[2]).getTime() : null; };
    if(key === 'custom'){
      const f = day(s.tlFrom), to = day(s.tlTo);
      if(f != null && to != null && f <= to){ start = f; end = Math.min(now, to + 24 * H); }
      else start = now - 24 * H;   /* the dates are not picked yet: the last 24 hours meanwhile */
    }
    else if(key === 'today'){ const d = new Date(now); d.setHours(0, 0, 0, 0); start = d.getTime(); }
    else start = now - ({ '6h': 6, day: 24, week: 168, month: 720 })[key] * H;
    if(end - start < H) start = end - H;
    return { key, start, end, hours: (end - start) / H, back: (now - end) / H };
  }
  function timeline(E){
    const t = E.t.bind(E), esc = C().esc, fmt = C().fmt;
    const W = tlWin(E), range = W.hours;
    const cur = E.state.histAge;
    const H = 36e5, end = W.end, start = W.start;
    const live = E.data.timeline24;
    const liveHas = !!(live && Array.isArray(live.kw) && live.kw.some(v => v != null));
    const fromLoad = (E.data.load24hMw || []).map((mw, i, a) => ({ t: Math.floor(Date.now() / H) * H - (a.length - 1 - i) * H, v: mw * 1000 }));
    /* A live site with no history yet draws no stand-in. A sample site whose clock series is empty uses the engine's hourly load. */
    const hourly0 = liveHas
      ? live.kw.map((v, i) => ({ t: live.start + i * live.stepMs, v }))
      : (window.DASHBOARD_OVERLAY && !E.sim) ? [] : fromLoad;
    /* the hourly energy the site meters (Hourly_Energy_Consumption, 31 days, data-map.js): each hour's kWh is that hour's average kW.
       It fills the hours the 24 h power series has not got (Weekly, Monthly, a Custom range) and gives the window's consumption */
    const site = (window.EKO_DATA && window.EKO_DATA.marsa) || E.data;
    const kwhAt = new Map();
    (site.medicalEnergyHours || []).forEach(p => { const d = String(p.day).split('-').map(Number); kwhAt.set(new Date(d[0], d[1] - 1, d[2], p.hour).getTime(), p.kwh); });
    const have = new Set(hourly0.map(p => Math.floor(p.t / H) * H));
    const energyHourly = hourly0.concat([...kwhAt].filter(([k]) => !have.has(k)).map(([k, v]) => ({ t: k, v }))).sort((a, b) => a.t - b.t);
    /* the Carbon emission point's hours (Carbon_Emissions_his, kg each hour; data-map.js), when the site has it */
    const kgAt = new Map();
    (site.medicalCarbonHours || []).forEach(p => { const d = String(p.day).split('-').map(Number); if(p.kg != null && isFinite(p.kg)) kgAt.set(new Date(d[0], d[1] - 1, d[2], p.hour).getTime(), p.kg); });
    const b = E.data.basis || {};
    /* client, 3 Dec: the strip's metrics are Power (kW) and Carbon emission, picked in a menu. Carbon is the Carbon point's own
       history; a site without it but with an emission factor derives it from the energy, as before */
    const carbonOwn = kgAt.size > 0, carbonByFactor = !carbonOwn && b.co2KgPerKwh > 0 && !!b.co2FactorId;   /* the point's own hours first */
    const MODES = {
      kwh: { lbl: t('tlSeg.kwh'), name: t('tlMetricPower'), rate: 1 },
      /* always in the menu, as the reference's: with no reading from the Carbon point and no emission factor it shows "No meter reading" */
      co2: carbonByFactor ? { lbl: t('tlSeg.co2'), name: t('tlMetricCarbon'), rate: b.co2KgPerKwh, prov: b.co2FactorStatus === 'provisional',
          basis: t('basisEmission', { r: fmt(b.co2KgPerKwh, 2), id: b.co2FactorId }) }
        : { lbl: t('tlSeg.co2'), name: t('tlMetricCarbon'), rate: 1, own: true }
    };
    const mk = MODES[E.state.tlMetric] ? E.state.tlMetric : 'kwh', M = MODES[mk];
    const hourly = M.own ? [...kgAt].map(([k, v]) => ({ t: k, v })).sort((a, c) => a.t - c.t) : energyHourly;
    /* each hour drawn at its middle (never past now); hours wholly before the window are left out */
    const pts = hourly.filter(p => p.t + H > start && p.t < end)
      .map(p => ({ x: (Math.max(start, Math.min(p.t + H / 2, end)) - start) / (end - start), v: p.v }));
    const vals = pts.filter(p => p.v != null).map(p => p.v);
    /* client, 3 Dec: the Energy peak, not Peak Demand: the highest hour of the window's own series (its energy, or its carbon) */
    let peak = null;
    hourly.forEach(p => { if(p.v != null && p.t + H > start && p.t < end && (!peak || p.v > peak.v)) peak = p; });
    const peakIn = !!peak && (peak.instant ? (peak.t >= start && peak.t <= end) : (peak.t + H > start && peak.t <= end));
    const lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals, peakIn ? peak.v : -Infinity) : 0;
    const Y = v => hi > lo ? 24 - (v - lo) / (hi - lo) * 22 : 13;
    let line = '', pen = false;                        /* an unreported hour breaks the line */
    pts.forEach(p => { if(p.v == null){ pen = false; return; }
      line += (pen ? 'L' : 'M') + (p.x * 480).toFixed(1) + ',' + Y(p.v).toFixed(1); pen = true; });

    const unit = t('tlUnit.' + mk), sc = v => fmt(v * M.rate), sc0 = v => fmt(v * M.rate, 0);

    /* the axis: the clock hours inside the window at their true positions,
       every 6 h on Day and every 2 h on 6 h */
    const every = range > 12 ? 6 : 2, ticks = [];
    if(range > 30){   /* Weekly, Monthly, a Custom range: the days, as many as fit */
      const step = Math.max(1, Math.ceil(range / 24 / 7));
      for(const tk = new Date(start); ; ){
        tk.setHours(24, 0, 0, 0); if(tk.getTime() > end) break;
        if(Math.round((tk.getTime() - start) / 864e5) % step) continue;
        const x = (tk.getTime() - start) / (end - start) * 100;
        ticks.push(`<i style="left:${x.toFixed(2)}%"${x < 4 ? ' data-edge="s"' : x > 96 ? ' data-edge="e"' : ''}>${String(tk.getDate()).padStart(2, '0')}/${String(tk.getMonth() + 1).padStart(2, '0')}</i>`);
      }
    } else
    for(const tk = new Date(start - start % 6e4); ; ){
      tk.setMinutes(60, 0, 0);                         /* the next whole hour */
      if(tk.getTime() > end) break;
      if(tk.getHours() % every) continue;
      const x = (tk.getTime() - start) / (end - start) * 100;
      ticks.push(`<i style="left:${x.toFixed(2)}%"${x < 4 ? ' data-edge="s"' : x > 96 ? ' data-edge="e"' : ''}>${String(tk.getHours()).padStart(2, '0')}:00</i>`);
    }
    /* labels never meet: on a narrow track (the last drawn width) a label closer than 44 px to the one kept before it is left out */
    const trackW = (document.querySelector('#vpmain > .scrubbar .scrubtrack') || {}).clientWidth || 480, minGap = 44 / trackW * 100;
    let lastX = -Infinity;
    const kept = ticks.filter(tk => { const x = parseFloat(tk.slice(tk.indexOf('left:') + 5)); if(x - lastX < minGap) return false; lastX = x; return true; });
    const axis = `<span class="tlaxis" aria-hidden="true">${kept.join('')}</span>`;

    /* a marker is when an alarm was RAISED, not a point on the curve */
    const evSrc = E.state.module === 'utilities'
      ? E.events().filter(a => {
          const d = E.utilDomain(a);
          if (!d) return false;
          return E.state.sub === 'water' || E.state.sub === 'gas' ? d === E.state.sub : true;
        })
      : E.events();
    const evs = evSrc.filter(a => a.ageH >= W.back && a.ageH <= W.back + range).map(a => {
      const when = a.raisedAt ? clockLabel(E, a.raisedAt) : E.ph(a.raised);
      return `<button class="scrubev tipU" style="left:${(1-(a.ageH-W.back)/range)*100}%"
        data-act="tlEvent" data-age="${a.ageH}"
        data-tip="${esc(t('tlEventTip',{time:when,what:eqName(E, a.asset)}))}"
        aria-label="${esc(a.asset)}">${C().sevGlyph(a.sev, !!a.ack, 9, true)}</button>`;
    }).join('');

    /* the caption, in every mode: what the curve is (and, in AED / CO2, the
       record it went through), then the curve's range, or "No meter reading"
       when the window has none; today's peak joins it on a second line */
    const capL = t('tlHourly') + (M.basis ? ' · ' + M.basis + (M.prov ? ' · ' + t('basisProv') : '') : '');
    const capR = vals.length ? t('tlScale', { lo: sc0(Math.min(...vals)), hi: sc0(Math.max(...vals)), u: unit }) : t('tlNoReading');
    const hh = ms => String(new Date(ms).getHours()).padStart(2, '0') + ':00';
    const totU = mk === 'co2' ? 'kg CO₂' : t('tlUnitKwh');
    const capP = peak && peakIn ? t(mk === 'co2' ? 'tlCarbonPeak' : 'tlEnergyPeak', { v: sc(peak.v), u: totU, from: hh(peak.t), to: hh(peak.t + H) }) : '';
    const peakAt = peak ? (peak.instant ? peak.t : Math.max(start, Math.min(peak.t + H / 2, end))) : 0;
    const peakDot = peakIn ? `<span class="tlpeak tipU" style="left:${((peakAt - start) / (end - start) * 100).toFixed(2)}%;top:${(4 + Y(peak.v) / 26 * 24).toFixed(1)}px" data-tip="${esc(capP)}" aria-label="${esc(capP)}"></span>` : '';
    /* client, 3 Dec: the window's Energy consumption on the Peak line, in its format (the metered hours, else the hourly average kW) */
    let eSum = 0, eN = 0;
    hourly.forEach(p => { if(p.t >= start - H / 2 && p.t + H / 2 <= end + H){ const v = !M.own && kwhAt.has(p.t) ? kwhAt.get(p.t) : p.v; if(v != null && isFinite(v)){ eSum += v; eN++; } } });
    const total = eN ? fmt(eSum * M.rate, 1) : '--';
    const historyName = E.state.module === 'energy' && window.INJECTED_PROJECT_CONFIG?.dashboard?.kpiNames?.['energy.history'];
    const capE = historyName ? `${historyName} · ${total} ${totU}` : t(mk === 'co2' ? 'tlCarbon' : 'tlEnergy', { v: total, u: totU });
    const cap = `<span class="tlcap"><span class="tlcapL">${esc(capL)}</span><span class="tlcapR">${esc(capR)}</span><span class="tlcapP"><span class="tlcapE">${esc(capE)}</span>${capP ? ' · ' + esc(capP) : ''}</span></span>`;
    let curVal = '';                                   /* in history: that hour's value when it has one */
    if(cur != null){ const ct = Date.now() - cur * H, hp = hourly.find(p => ct >= p.t && ct < p.t + H);
      if(hp && hp.v != null) curVal = ' · ' + sc(hp.v) + ' ' + unit;
      /* an empty hour inside a window that does have readings; the caption already
         says so when the whole window is empty */
      else if(vals.length) curVal = ' · ' + t('tlNoReading'); }

    const seg = (lbl, on, act, v, extra) =>
      `<button class="seg" data-on="${on}" data-act="${act}" ${v?`data-v="${v}"`:''}>${extra||''}${esc(lbl)}</button>`;
    const stale = !!E.state.stale && cur == null;   /* D121: the timeline shows its last-known window, marked stale */
    return `<div class="scrubbar"${E.state.module === 'energy' ? C().kpiAttrs('energy.history') : ''} role="group" aria-label="${esc(historyName || t('history'))}" data-stale="${stale ? 1 : 0}" data-cap="2">
      <div class="row gap8 flexnone">
        <div class="segbox row" role="group">
          ${seg(t(E.state.offline ? 'liveOffline' : E.state.degraded ? 'liveDegraded' : 'segLive'), cur==null, 'tlLive', '', '<span class="livedot"></span>')}
          ${seg(t('segHistory'), cur!=null, 'tlHist')}
        </div>
        <button class="iconbtn icon26 tipU dirx" data-act="tlPrev" data-tip="${esc(t('prevEvent'))}" aria-label="${esc(t('prevEvent'))}">${C().icon('chevL',13,2)}</button>
        <button class="iconbtn icon26 tipU dirx" data-act="tlNext" data-tip="${esc(t('nextEvent'))}" aria-label="${esc(t('nextEvent'))}" ${cur==null?'disabled':''}>${C().icon('chevR',13,2)}</button>
        ${metricMenu(E, MODES, mk)}
        ${rangeMenu(E, W.key)}
      </div>
      <div class="scrubtrack" data-act="tlScrub" role="slider" aria-label="${esc(t('history'))}"
        aria-valuemin="0" aria-valuemax="${Math.round(range)}" aria-valuenow="${cur==null?0:Math.round(cur)}" tabindex="0">
        <svg viewBox="0 0 480 26" preserveAspectRatio="none">
          <path d="${line}" fill="none" stroke="var(--acc)" stroke-width="1.2" opacity=".8"/></svg>
        ${peakDot}${evs}${axis}
        ${cur!=null && cur >= W.back && cur <= W.back + range ?`<span class="scrubcur" style="left:${(1-(cur-W.back)/range)*100}%"></span>`:''}
      </div>
      <span class="tMonoS flexnone${stale ? ' tlstale' : ''}" style="color:${cur==null && !stale?'var(--posTx)':'var(--warnTx)'}" ${stale ? `data-tip="${esc(E.state.offline ? t('pwaOffline',{t:E.state.offlineSince||''}) : t('pwaDegraded',{t:E.state.degradedSince||'', src:E.state.degradedSrc||''}))}"` : ''}>${esc(cur==null ? (stale ? t('tlLastKnown',{t:E.state.offlineSince||E.state.degradedSince||E.hhmmAgo(0)}) : t('tlLiveAt',{t:E.hhmmAgo(0)})) : E.hhmmAgo(cur) + curVal)}</span>
      ${cap}
    </div>`;
  }

  /* the strip's metric (client, 3 Dec): Power or Carbon emission in the same themed menu as the range, each with its unit */
  function metricMenu(E, MODES, mk){
    const t = E.t.bind(E), esc = C().esc, open = !!E.state.tlMetricMenu;
    const keys = Object.keys(MODES).filter(k => MODES[k]);
    const items = keys.map(k => `<button type="button" role="menuitemradio" class="tlmi" data-act="tlMetric" data-v="${k}" aria-checked="${k === mk}"><span class="tlck" aria-hidden="true">${k === mk ? C().icon('check', 14) : ''}</span><span class="grow">${esc(MODES[k].name)}</span><span class="tlmu tMonoS">${esc(t('tlUnit.' + k))}</span></button>`).join('');
    return `<span class="tlrng tlmet"><button type="button" class="tlrsel" data-act="tlMetricMenu" aria-haspopup="menu" aria-expanded="${open}" aria-label="${esc(t('tlMetricA', { m: MODES[mk].name }))}"><span>${esc(MODES[mk].name)}</span><span class="tlmu tMonoS">${esc(t('tlUnitS.' + mk))}</span>${C().icon('chevD', 12, 2)}</button>${open ? `<span class="tlmenu" role="menu" aria-label="${esc(t('tlMetricA', { m: MODES[mk].name }))}">${items}</span>` : ''}</span>`;
  }

  /* the strip's range: the themed menu (the reference's K42b range menu), with the client's ranges; a Custom range shows its two dates */
  function rangeMenu(E, key){
    const t = E.t.bind(E), esc = C().esc, open = !!E.state.tlMenu;
    const long = { '6h': 'rangeH6', day: 'tlR24', today: 'rangeToday', week: 'rangeWeekly', month: 'rangeMonthly', custom: 'rangeCustom' };
    const short = { '6h': 'tlR6h', day: 'tlR24s', today: 'rangeToday', week: 'tlRWeek', month: 'tlRMonth', custom: 'tlRCustom' };
    const items = TL_RANGES.map(v => `<button type="button" role="menuitemradio" class="tlmi" data-act="tlRange" data-v="${v}" aria-checked="${v === key}"><span class="tlck" aria-hidden="true">${v === key ? C().icon('check', 14) : ''}</span><span>${esc(t(long[v]))}</span></button>`).join('');
    const { tlFrom = '', tlTo = '' } = E.state;
    const first = window.EKO_HEAT && window.EKO_HEAT.earliest ? window.EKO_HEAT.earliest() : '', last = window.EKO_HEAT && window.EKO_HEAT.today ? window.EKO_HEAT.today() : '';
    const date = (f, v) => `<label class="rpfld"><span class="tCap">${esc(t(f === 'from' ? 'nfFrom' : 'nfTo'))}</span><input type="date" class="dgfin" data-chg="tlDate" data-f="${f}" value="${esc(v)}"${first ? ` min="${first}"` : ''}${last ? ` max="${last}"` : ''}></label>`;
    /* a Custom range's two dates sit inside the menu (it stays open on Custom until they are picked), so the strip never grows sideways;
       the button then names the dates */
    const dates = key === 'custom' ? `<span class="tldates" data-keep="tldates">${date('from', tlFrom)}${date('to', tlTo)}${tlFrom && tlTo && tlFrom > tlTo ? `<span class="alcardm">${esc(t('ewBadRange'))}</span>` : ''}</span>` : '';
    const dm = v => { const p = String(v).split('-'); return p.length === 3 ? p[2] + '/' + p[1] : v; };
    const lbl = key === 'custom' && tlFrom && tlTo ? dm(tlFrom) + ' – ' + dm(tlTo) : t(short[key]);
    return `<span class="tlrng"><button type="button" class="tlrsel" data-act="tlMenu" aria-haspopup="menu" aria-expanded="${open}" aria-label="${esc(t('tlRangeA', { r: t(long[key]) }))}"><span>${esc(lbl)}</span>${C().icon('chevD', 12, 2)}</button>${open ? `<span class="tlmenu" role="menu" aria-label="${esc(t('history'))}">${items}${dates}</span>` : ''}</span>`;
  }

  /* The loaded Studio model. 3D is the orbit camera. Plan looks down on that
     same model. Furniture hides furnishing on it. Neither one is a simulation. */
  function planSwitch(E, config){
    if(((E.data.viewer || {}).engine) !== 'host') return '';
    const t = E.t.bind(E), m = E.state.e3dMode === 'plan' ? 'plan' : '3d', furn = E.state.e3dFurn !== false, marks = !E.state.secMarksOff;
    const b = (v, k, on) => `<button class="seg" data-act="e3dMode" data-v="${v}" data-on="${on}" aria-pressed="${on}">${C().esc(t(k))}</button>`;
    return `<div class="e3dsw" role="group" aria-label="${C().esc(t('e3d.aria'))}">${b('3d', 'e3d.3d', m === '3d')}${b('plan', 'e3d.plan', m === 'plan')}`
      + `<button class="seg" data-act="e3dFurn" data-on="${furn}" aria-pressed="${furn}">${C().esc(t('e3d.furn'))}</button>`
      + (config && config.markToggle ? `<button class="seg" data-act="secMarksShow" data-on="${marks}" aria-pressed="${marks}">${C().esc(t('e3d.marks'))}</button>` : '')
      + `</div>`;
  }
  /* Heat Map has its own history bar. The Energy strip follows Dashboard Setup visibility. */
  function timelineWanted(E, config){
    return !!config.timeline && E.state?.module === 'energy' &&
      !window.INJECTED_PROJECT_CONFIG?.dashboard?.hiddenKpis?.includes('energy.history');
  }

  /* Viewer surface. summaryHtml (the #ovp overlay) renders INSIDE vpmain,
     exactly as the reference layers it. */
  function viewer(E, config, summaryHtml){
    const t = E.t.bind(E);
    const feed = E.state.cctvFeed;
    const tl = timelineWanted(E, config);
    const showMarkers = config.markers && (!config.heat || window.EKO_A.heatMode(E.state) !== 'occ');
    return `<main id="vpmain" data-vst="${E.state.dock.style}" data-tl="${tl?1:0}" data-cctv="${feed ? 1 : 0}">
      <div id="enginehost"></div>
      ${planSwitch(E, config)}
      <div class="v3tint" aria-hidden="true"></div>
      <div class="v3glow" aria-hidden="true"></div>
      ${feed ? `<div class="cctvframe" aria-hidden="true"></div><div class="cctvhud"><span class="cctvrec"></span><b>${C().esc(feed)}</b><span>${C().esc(t('cctvLive'))}</span></div>` : ''}
      ${E.back ? E.back.chip() : ''}
      ${showMarkers ? markers(E) : ''}
      ${config.pmuChips ? (cacheOK = lastSig !== '' && hostSig(E) === lastSig, chipLayer(E.data.power.pmuChips||[])) : ''}
      ${config.utilChips ? (cacheOK = lastSig !== '' && hostSig(E) === lastSig, chipLayer(E.data.utilLanding.chips||[])) : ''}
      ${config.heat ? (cacheOK = lastSig !== '' && hostSig(E) === lastSig, window.EKO_A.heatOverlay(E, (bimId, key) => {
        const c = cacheOK && lastProj[projKey(null, null, key)];
        const st = c ? ` style="left:${c.left};top:${c.top}${c.on ? '' : ';display:none'}"` : (cacheOK ? ' style="display:none"' : '');
        return `data-bimid="${C().esc(bimId)}" data-key="${C().esc(key)}"${st}`;
      })) : ''}
      ${mkPop(E)}
      ${E.state.treeOpen && config.dock !== 'none' && !E.stacked() ? C().treeShell(E) : (summaryHtml || '')}
      ${config.dock === 'none' ? '' : `<div id="vbottom">${window.EKO_VT.readout(E)}${dock(E)}</div>`}
      ${config.dock === 'none' ? '' : (E.state.dock.minimap ? minimap(E) : '') + window.EKO_VT.extras(E)}
      ${config.pills === false ? '' : `<div id="vcap">${config.dock === 'none' ? '' : window.EKO_VT.chip(E)}${caption(E)}</div>`}
      ${tl ? timeline(E) : ''}
      ${tl && E.state.histAge!=null?`<div class="histbanner">${C().icon('clock',12,2)} <span>${C().esc(t('viewingHist'))}: <b class="tMonoS">${C().esc(E.hhmmAgo(E.state.histAge))}</b></span> <span aria-hidden="true">·</span> <button class="histback" data-act="tlLive">${C().esc(t('backToLive'))}</button></div>`:''}
    </main>`;
  }

  function mountEngine(E){
    const host = document.getElementById('enginehost');
    if(!host) return;
    /* Init once per host; render() re-adopts the live host so the scene
       never re-mounts (no image flash on every click). */
    if(host.dataset.live !== '1'){ E.engine.init(host, E.data.viewer.scene); host.dataset.live = '1'; }
    if(window.EKO_VT) window.EKO_VT.wireCanvas(E, host);          /* D69 gestures */
    E.engine.setStyle(E.state.dock.style, E.state.dock.tone);
    E.engine.setMarkers(E.data.alarms.map(a => ({ id:a.id, assetId:a.asset, world:{x:a.x, y:a.y} })));
    /* Alarm colouring rule lives in the SHELL: colour only assets in alarm. */
    E.data.alarms.forEach(a => E.engine.setAssetColor(a.asset, `var(--sev${a.sev[0].toUpperCase()+a.sev.slice(1)})`));
    /* No synchronous projection: the first pass is the post-layout frame,
       and markers stay display:none until it stamps data-proj (D52). Every
       later settle re-projects — the scene image finishing loading (camera
       event), late font metrics, and content above the host reflowing in
       the stacked layout (size observers on the host, the body and the
       persistent #mount, which is what actually changes when the page
       column grows). Observers die with the host node on the next render. */
    schedulePosition(E);
    if(document.fonts && !fontsHooked){
      fontsHooked = true;
      document.fonts.ready.then(() => schedulePosition(E));
      document.fonts.addEventListener('loadingdone', () => schedulePosition(E));
    }
    if(window.ResizeObserver && !host._ekoRO){
      const ro = new ResizeObserver(() => {
        if(!document.contains(host)){ ro.disconnect(); host._ekoRO = null; return; }
        schedulePosition(E);
      });
      ro.observe(host); ro.observe(document.body);
      const mnt = document.getElementById('mount'); if(mnt) ro.observe(mnt);
      host._ekoRO = ro;
    }
    if(E.engine.onCameraChange && !E.engine._ekoProjHook){
      E.engine._ekoProjHook = true;
      E.engine.onCameraChange(() => { schedulePosition(E); if(window.EKO_VT) window.EKO_VT.syncReset(E); });   /* D71 */
    }
    /* D71: a measurement's value lives in the readout, never in the button */
    if(E.engine.onMeasureResult && !E.engine._ekoMeasHook){
      E.engine._ekoMeasHook = true;
      E.engine.onMeasureResult(r => E.set({ measureResult: r }));
    }
    const HE = window.EKO_HOST_ENGINE;
    if (HE && typeof HE.attachMiniMap === 'function') {
      const root = document.querySelector('#vpmain .minimap');
      if (E.state.dock.minimap && root) HE.attachMiniMap(root);
      else if (typeof HE.setMiniMap === 'function') HE.setMiniMap(false);
    }
  }

  /* the model's toolbar (#vbottom) always clears the LIVE / HISTORY strip, whatever the strip's height (its rows wrap on a narrow model)
     and wherever the host puts it (the Studio lifts both above its own toolbar): 12 px above the strip's top, measured */
  let liftObs = null;
  function liftBar(){
    const vp = document.getElementById('vpmain'), bar = document.getElementById('vbottom'), strip = vp && (vp.querySelector(':scope > .scrubbar') || vp.querySelector('.heatbar'));
    if(!bar) return;
    if(!strip || (strip.classList.contains('scrubbar') && vp.dataset.tl !== '1')){ bar.style.removeProperty('bottom'); return; }
    const gap = vp.getBoundingClientRect().bottom - strip.getBoundingClientRect().top + 12;
    if(gap > 12) bar.style.setProperty('bottom', Math.round(gap) + 'px', 'important');
  }
  /* The strip is drawn again on every render (selecting something redraws the Heat map bar), so the ResizeObserver is pointed at the
     strip that is on screen now, and a DOM change re-measures once a frame: the toolbar never falls back on top of the bar. */
  let liftMut = null, liftStrip = null, liftRaf = 0;
  const stripOf = vp => vp && (vp.querySelector(':scope > .scrubbar') || vp.querySelector('.heatbar'));
  function relift(){
    const vp = document.getElementById('vpmain'), strip = stripOf(vp);
    if(liftObs && (vp !== liftObs._vp || strip !== liftStrip)){
      liftObs.disconnect(); liftObs._vp = vp; liftStrip = strip;
      if(vp) liftObs.observe(vp); if(strip) liftObs.observe(strip);
    }
    liftBar();
  }
  function watchLift(){
    if(typeof ResizeObserver === 'undefined'){ liftBar(); return; }
    if(!liftObs) liftObs = new ResizeObserver(() => liftBar());
    liftStrip = null; liftObs._vp = null;
    relift();
    if(liftMut) liftMut.disconnect();
    const vp = document.getElementById('vpmain');
    if(vp && typeof MutationObserver !== 'undefined'){
      liftMut = new MutationObserver(() => { if(!liftRaf) liftRaf = requestAnimationFrame(() => { liftRaf = 0; relift(); }); });
      liftMut.observe(vp, { childList: true, subtree: true });
    }
  }

  return { viewer, dock, timeline, tlWin, markers, position, schedulePosition, mountEngine };
})();
