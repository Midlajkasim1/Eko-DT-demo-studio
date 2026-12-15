/* ============================================================================
   EKO analytics pages — Systems, Benchmark, Anomalies, Forecasting, Water,
   Gas, Spaces, Assets landing and the Heat Map panel. Structure carried from
   the live reference (see /docs/screen-branches.md); strings from /js/i18n,
   numbers from /js/data, composition from /js/layouts. Pure render functions.
   ============================================================================ */
window.EKO_A = (function(){
  'use strict';
  const C = () => window.EKO_C;
  const esc = (...a) => C().esc(...a);
  const fmt = (...a) => C().fmt(...a);
  const icon = (...a) => C().icon(...a);

  /* Widget chrome the full-mode pages share (D132b): the ONE control cluster — sparkle · expand · drag — fixed top-right (widgets.js ctl). */
  const chrome = (E, label, cap) => C().ctl(E, label, cap);
  const tileCtl = (E, label, cap) => C().ctl(E, label, cap);
  const widget = (E, title, cap, inner, foot, extraHead, id) =>
    `<article class="pwwidget"${C().kpiAttrs(id)}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(title)}</span>
        ${cap?`<span class="alcardm">${esc(cap)}</span>`:''}${extraHead||''}${chrome(E, title, cap)}</div>
      ${inner}
      ${foot?`<span class="ovkcap">${esc(foot)}</span>`:''}</article>`;
  const configuredWidget = (E, id, title, cap, inner, foot, extraHead) =>
    widget(E, title, cap, inner, foot, extraHead, 'widget.' + id);
  const heroTile = (E, lbl, v, u, cap, chip, chipTone, id) =>
    `<div class="pwtile"${C().kpiAttrs(id)}><div class="pwth"><span class="ovklbl">${esc(lbl)}</span>
        ${chip?`<span class="pwchip" data-tone="${chipTone||'warn'}">${esc(chip)}</span>`:''}${tileCtl(E, lbl, cap)}</div>
      <div class="ovkval"><span class="ovknum">${esc(v)}</span><span class="ovkunit">${esc(u)}</span></div>
      <span class="ovkcap">${esc(cap)}</span></div>`;
  const kpiTile = (E, id, lbl, v, unit, cap, chip, tone) =>
    heroTile(E, lbl, v, unit, cap, chip, tone, id);
  const page = (E, heroes, widgets, pg) =>
    `<div class="pwarea" ${pg?`data-pg="${pg}"`:''}><div class="pwhero" style="grid-template-columns:repeat(${heroes.length},1fr)">${heroes.join('')}</div>${widgets}</div>`;

  /* ------------------------------- SYSTEMS --------------------------------- */
  /* Systems summary cards (D33 — geometry measured from the Latest mock):
     a 4-column grid; stat/gauge/donut span 2, headline chip-stats and the
     trend span 4, IAQ tiles span 1 each. Cards carry a tone wash
     (ok = green, attention = red) with a dot before the label. */
  const systemKpiId = (group, card) => card.labelEn &&
    'systems.' + group.id + '.' + card.labelEn.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const systemKpi = (group, card) => C().kpiAttrs(systemKpiId(group, card));
  const systemCaptionTone = { ok: 'pos', pos: 'pos', warn: 'warn', crit: 'crit' };

  function sysCard(E, c, g){
    const ar = E.lang === 'ar', attrs = systemKpi(g, c);
    const word = (ar ? c.wordAr : c.wordEn) || '';
    const wash = c.wash || ((c.tone === 'warn' || c.tone === 'crit') ? 'warn' : 'ok');
    /* Dot rule (Final mock): equipment/chip stats carry the GROUP hue;
       everything else is tone-coded (green ok / red attention). */
    const dot = (c.chipEn && g && g.hue)
      ? `<span class="scdot" style="background:${g.hue}"></span>`
      : `<span class="scdot" data-tone="${wash}"></span>`;
    const head = `<div class="ovkhead">${dot}<span class="ovklbl">${esc(ar?c.labelAr:c.labelEn)}</span>
      ${c.chipEn?`<span class="pwchip msA" data-tone="${c.tone}">${esc(ar?c.chipAr:c.chipEn)}</span>`:''}</div>`;
    if(c.kind === 'stat'){
      const sv = c.v == null || c.v === '' ? '--' : (isFinite(+c.v) ? fmt(+c.v, 1) : String(c.v));
      const chip = c.chipEn ? (ar?c.chipAr:c.chipEn) : null;
      const capStr = (ar?c.capAr:c.capEn) || '';
      const dotEl = (c.chipEn && g && g.hue)
        ? `<span class="scdot" style="background:${g.hue}"></span>`
        : `<span class="scdot" data-tone="${c.statusDot || wash}"></span>`;
      const headFix = `<div class="ovkhead">${dotEl}<span class="ovklbl">${esc(ar?c.labelAr:c.labelEn)}</span>
        ${chip?`<span class="pwchip msA" data-tone="${c.tone}">${esc(chip)}</span>`:''}</div>`;
      return `<div class="syscard"${attrs} data-span="${c.span || 4}" data-wash="${wash}">${headFix}
        <div class="scrow"><span class="scval lg">${esc(sv)}${c.u&&sv!=='--'?`<span class="ovkunit">${esc(c.u)}</span>`:''}</span>
        <span class="ovkcap msA" data-tone="${systemCaptionTone[c.tone] || 't3'}">${esc(capStr)}</span></div></div>`;
    }
    if(c.kind === 'gauge'){
      const g = ekoGauge(c.val, c.min, c.max, c.ramp);
      return `<div class="syscard"${attrs} data-span="2" ${c.tall?'data-tall="1"':''} data-wash="${wash}">${head}
        <div class="sysgauge"><svg viewBox="0 0 124 78" width="112" height="70">
          ${g.segs.map(s=>`<path d="${s.d}" stroke="${s.c}" stroke-width="9" fill="none"/>`).join('')}
          <line x1="62" y1="66" x2="${g.nx}" y2="${g.ny}" stroke="#E2703A" stroke-width="3" stroke-linecap="round"/>
          <circle cx="62" cy="66" r="4.5" fill="var(--s3)" stroke="var(--bd2)" stroke-width="1.5"/></svg>
        ${g.ticks.map(t=>`<span style="${t.css}">${esc(t.t)}</span>`).join('')}</div>
        <div class="scrow"><span class="ovkcap" data-tone="${c.tone==='warn'?'warn':'pos'}">${esc(word)}</span>
        <span class="scval sm msA">${esc(c.val == null ? '--' : fmt(c.val, 1))}${c.u?esc(c.u):''}</span></div></div>`;
    }
    if(c.kind === 'donut'){
      const d = ekoDonut(c.pct);
      return `<div class="syscard"${attrs} data-span="2" data-wash="${wash}">${head}
        <div class="scdonut"><svg viewBox="0 0 76 76" width="64" height="64">
          <circle cx="${d.cx}" cy="${d.cy}" r="${d.r}" fill="none" stroke="var(--s3)" stroke-width="8"/>
          <circle cx="${d.cx}" cy="${d.cy}" r="${d.r}" fill="none" stroke="var(--acc)" stroke-width="8"
            stroke-dasharray="${d.dash}" stroke-linecap="round" transform="rotate(-90 ${d.cx} ${d.cy})"/></svg>
          <span class="scdpct tMonoS fw6">${fmt(c.pct, 1)}%</span></div>
        <span class="ovkcap" data-tone="pos">${esc(word)}</span></div>`;
    }
    if(c.kind === 'tiles')
      return c.tiles.map(t2 =>
        `<div class="syscard sctile" data-span="1" data-wash="ok">
          <div class="ovkhead"><span class="scdot" data-tone="ok"></span><span class="ovklbl">${esc(t2[0])}</span></div>
          <span class="scval">${t2[1]}</span>
          <span class="ovkcap" data-tone="pos">${esc(word)}</span></div>`).join('');
    if(c.kind === 'trend'){
      const tr = ekoTrend(c.series, 240, 56);
      const seg = k => `<button class="seg" data-on="${k==='rangeHourly'}" data-act="none">${esc(E.t(k))}</button>`;
      return `<div class="syscard"${attrs} data-span="4" data-wash="ok">
        <div class="ovkhead"><span class="scdot" data-tone="ok"></span><span class="ovklbl">${esc(ar?c.labelAr:c.labelEn)}</span></div>
        <div class="row segbox asS">${['rangeHourly','rangeToday','rangeWeekly','rangeMonthly'].map(seg).join('')}</div>
        <div class="systrend"><span class="tMonoS cT3">${c.yMax}</span>
          <svg viewBox="0 0 240 56" preserveAspectRatio="none">
            <path d="${tr.area}" fill="var(--accT)"/>
            <path d="${tr.line}" fill="none" stroke="var(--acc)" stroke-width="1.5"/>
            <line x1="0" x2="240" y1="${tr.avgY}" y2="${tr.avgY}" stroke="var(--t3)" stroke-dasharray="4 4" stroke-width="1"/></svg>
          <span class="tMonoS cT3">${c.yMin}</span></div>
        <span class="ovkcap">${esc(E.t('avgLbl',{v:fmt(c.avg,1)}))}</span></div>`;
    }
    return '';
  }
  function systemsSummary(E){
    const ar = E.lang === 'ar';
    const groups = E.data.systems.groups.filter(g => !g.hidden && (!E.state.sub || g.id === E.state.sub));
    const inner = groups.map(g => {
      const n = E.data.alarms.filter(a => E.alarmInGroup(a, g)).length;
      const open = (E.state.sysExp||{})[g.id] !== false;
      /* Locked groups (Final mock): header only — routes to the teaser. */
      if(g.locked && !E.state.sub)
        return `<div class="sysgroup">
          <button class="sysgrouph" data-lock="true" data-act="teaser" data-teaser="systems.${g.id}" data-mod="systems">
            <span class="sysdot2" style="background:${g.hue}"></span><span class="sysgt">${esc(ar?g.labelAr:g.labelEn)}</span>
            <span class="sysgn" data-n="${n}" title="${esc(n + ' open alarms')}">${n}</span><span class="msA cT3">${icon('lock',12)}</span></button></div>`;
      return `<div class="sysgroup">
        <button class="sysgrouph" data-act="goSub" data-mod="systems" data-sub="${g.id}" data-page="systems">
          <span class="sysdot2" style="background:${g.hue}"></span><span class="sysgt">${esc(ar?g.labelAr:g.labelEn)}</span>
          <span class="sysgn" data-n="${n}" title="${esc(n + ' open alarms')}">${n}</span>
          ${E.state.sub?'':`<span class="sgchev msA cT3" role="button" tabindex="0" data-act="sysExpTgl" data-v="${g.id}"
            aria-label="${esc(E.t(open?'collapseNav':'expandNav'))}" data-open="${open}">${icon('chevD',12)}</span>`}</button>
        ${open || E.state.sub ? `<div class="sysgrid">${g.cards.filter(c => E.state.sub ? true : !c.subOnly).map(c=>sysCard(E,c,g)).join('')}</div>` : ''}</div>`;
    }).join('');
    return C().summaryShell(E, E.t('systemsOverview'), `<div class="sysgroups">${inner}</div>`);
  }
  /* Systems module panel: the full derived alarm list (or one group's) plus
     the group tab strip on the landing. */
  /* D105: compact lists show the plain line; "Show technical detail" reveals the technical string, per user */
  const discloseBar = E => E.wording() === 'plain' ? `<div class="alldisc"><button class="statlink" data-act="disclose" data-k="tech" aria-pressed="${E.disclose('tech')}">${esc(E.t(E.disclose('tech') ? 'hideTech' : 'discloseTech'))}</button></div>` : '';
  const alarmRows = (E, alarms) => discloseBar(E) + alarms.map(a => { const l = E.alarmLines(a, true); return (
    `<div class="alr" data-act="openAsset" data-asset="${esc(a.asset)}" data-tab="alarms" role="button" tabindex="0">
      <span class="alrsev" data-tip="${esc(C().sevTipFor(E, a))}">${C().sevGlyph(a.sev, !!a.ack, 13)}</span>
      <div class="alrbody"><span class="alrid" ${a.ack?'data-ack="1"':''}>${esc(a.asset)}</span>
        <span class="alrwhat">${esc(l.main)}</span>${l.sub ? `<span class="alrtech">${esc(l.sub)}</span>` : ''}
        ${a.ack?`<span class="alrack">${esc(E.t('ackShort',{time:a.ack.time,who:a.ack.who}))}</span>`:''}</div>
      <span class="alract hst">
        ${a.ack?'':`<button class="alghost" data-act="ackAlarm" data-alarm="${a.id}">${esc(E.t('acknowledge'))}</button>`}
        <button class="alprim" data-act="openAsset" data-asset="${esc(a.asset)}" data-tab="alarms">${esc(E.t('details'))}</button></span>
      <span class="alrage">${esc(E.fmtAge(a.ageH))}</span>
      <span class="alractw" data-tip="${esc(C().actTip(E, a.sev))}">${esc(C().sevAction(E,a.sev))}</span></div>`); }).join('');

  /* Sub-aware again (D27 reverted for Systems subs at the client's direction):
     a sub-view shows the group's summary, the 3D model, and that group's
     alarms in the panel — same anatomy as the landing, pre-filtered. */
  function systemsPanel(E){
    const ar = E.lang === 'ar';
    const groups = E.data.systems.groups.filter(g => !g.hidden);
    const cur = groups.find(g => g.id === E.state.sub) || null;
    const alarms = (cur ? E.visAlarms().filter(a => E.alarmInGroup(a, cur)) : E.visAlarms());
    const grpLbl = g => ar ? g.labelAr : g.labelEn;
    const tabs = `<div class="sysrows">${groups.map(g => g.locked
      ? `<button class="landrow2" data-lock="true" data-act="teaser" data-teaser="systems.${g.id}" data-mod="systems">
        <span class="lr2pad"><span class="grow taS optname">${esc(grpLbl(g))}</span>${icon('lock',13)}</span></button>`
      : `<button class="landrow2" data-act="goSub" data-mod="systems" data-sub="${g.id}" data-page="systems">
        <span class="lr2pad"><span class="grow taS optname">${esc(grpLbl(g))}</span>
        <span class="dirx cT3">${icon('chevR',14)}</span></span></button>`).join('')}</div>`;
    const title = cur ? grpLbl(cur) : E.t('modSystems');
    const meta = cur ? E.t('nActiveSys',{n:alarms.length,sys:grpLbl(cur)}) : E.t('nActive',{n:alarms.length});
    const back = cur ? `<button class="iconbtn icon26 dirx tipU" data-act="goPage" data-page="systems"
      data-tip="${esc(E.t('backToMod',{m:E.t('modSystems')}))}" aria-label="${esc(E.t('backToMod',{m:E.t('modSystems')}))}">${icon('chevL',13,2)}</button>` : '';
    return C().modShell(E, title, back, '',
      `<div class="alcard"${C().kpiAttrs('widget.systems.alarms')}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('activeAlarms'))}</span>
        <span class="alcardm">${esc(meta)}</span></div>
        <div class="allist">${alarmRows(E, alarms)}</div></div>${cur?'':tabs}`);
  }

  /* D27: a systems sub-view is a full-width KPI dashboard, exactly like
     Water/Gas/Power — no summary panel, no viewer. Everything derives from
     the group's existing cards + the canonical alarm list. */
  function sysPage(E, w){
    const ar = E.lang === 'ar';
    const g = E.data.systems.groups.find(x => x.id === (w && w.binding && w.binding.group));
    if(!g) return '';
    const alarms = E.data.alarms.filter(a => E.alarmInGroup(a, g));
    const lbl = c => ar ? c.labelAr : c.labelEn;
    const word = c => (ar ? c.wordAr : c.wordEn) || '';
    // Only non-subOnly stat/gauge cards become hero tiles at the top
    const heroes = g.cards.filter(c => (c.kind === 'stat' || c.kind === 'gauge') && !c.subOnly).map(c => {
      const v = c.kind === 'stat'
        ? (c.v == null || c.v === '' ? '--' : (isFinite(+c.v) ? fmt(+c.v, 1) : String(c.v)))
        : (c.val == null ? '--' : fmt(c.val, 1));
      const cap = (ar ? c.capAr : c.capEn) || '';
      const chip = c.chipEn ? (ar ? c.chipAr : c.chipEn) : null;
      const chipTone = c.tone === 'warn' ? 'warn' : 'ok';
      return kpiTile(E, systemKpiId(g, c), lbl(c), v, c.u, cap, chip, chipTone);
    });
    const widgets = [];
    g.cards.forEach(c => {
      // subOnly stat cards → rendered as full-width widget boxes (same look as Overall Health)
      if(c.kind === 'stat' && c.subOnly){
        const sv = c.v == null || c.v === '' ? '--' : (isFinite(+c.v) ? fmt(+c.v, 1) : String(c.v));
        const cap = (ar ? c.capAr : c.capEn) || '';
        const chip = c.chipEn ? (ar ? c.chipAr : c.chipEn) : null;
        const wash = (c.tone === 'warn' || c.tone === 'crit') ? 'warn' : 'ok';
        const dotEl = `<span class="scdot" data-tone="${c.statusDot || wash}"></span>`;
        const headW = `<div class="ovkhead">${dotEl}<span class="ovklbl">${esc(lbl(c))}</span>
          ${chip?`<span class="pwchip msA" data-tone="${c.tone}">${esc(chip)}</span>`:''}</div>`;
        widgets.push(`<div class="pwwidget"${systemKpi(g, c)}>
          ${headW}
          <div class="scrow"><span class="scval lg">${esc(sv)}${c.u&&sv!=='--'?`<span class="ovkunit">${esc(c.u)}</span>`:''}</span>
          <span class="ovkcap msA" data-tone="${systemCaptionTone[c.tone] || 't3'}">${esc(cap)}</span></div>
        </div>`);
      }
      if(c.kind === 'donut'){
        const d = ekoDonut(c.pct);
        if(window.INJECTED_PROJECT_CONFIG?.dashboard?.hiddenKpis?.includes(systemKpiId(g, c))) return;
        widgets.push(widget(E, lbl(c), '', `<div class="row gap10">
          <svg viewBox="0 0 76 76" width="76" height="76">
            <circle cx="${d.cx}" cy="${d.cy}" r="${d.r}" fill="none" stroke="var(--s3)" stroke-width="8"/>
            <circle cx="${d.cx}" cy="${d.cy}" r="${d.r}" fill="none" stroke="var(--acc)" stroke-width="8"
              stroke-dasharray="${d.dash}" stroke-linecap="round" transform="rotate(-90 ${d.cx} ${d.cy})"/></svg>
          <div class="col"><span class="tMono fw6">${fmt(c.pct,1)}%</span>
            <span class="ovkcap" data-tone="pos">${esc(word(c))}</span></div></div>`));
      }
      if(c.kind === 'tiles')
        widgets.push(widget(E, lbl(c), '', `<div class="iaqgrid">${c.tiles.map(t=>
          `<div class="iaqtile"><span class="ovklbl">${esc(t[0])}</span>
            <span class="tMono fw6">${t[1]}</span>
            <span class="ovkcap" data-tone="pos">${esc(word(c))}</span></div>`).join('')}</div>`));
      if(c.kind === 'trend'){
        const tr = ekoTrend(c.series, 240, 56);
        widgets.push(widget(E, lbl(c), '', `<div class="systrend"><span class="tMonoS cT3">${c.yMax}</span>
          <svg viewBox="0 0 240 56" preserveAspectRatio="none">
            <path d="${tr.area}" fill="var(--accT)"/>
            <path d="${tr.line}" fill="none" stroke="var(--acc)" stroke-width="1.5"/>
            <line x1="0" x2="240" y1="${tr.avgY}" y2="${tr.avgY}" stroke="var(--t3)" stroke-dasharray="4 4" stroke-width="1"/></svg>
          <span class="tMonoS cT3">${c.yMin}</span></div>`,
          E.t('avgLbl',{v:fmt(c.avg,1)})));
      }
    });
    widgets.push(configuredWidget(E, 'systems.alarms', E.t('activeAlarms'),
      E.t('nActiveSys',{n:alarms.length,sys:ar?g.labelAr:g.labelEn}),
      alarms.length ? `<div class="allist">${alarmRows(E, alarms)}</div>`
                    : `<p class="alempty">${esc(E.t('allClearShort'))}</p>`));
    return page(E, heroes, `<div class="pwgrid">${widgets.join('')}</div>`, 'sys');

  }

  /* Locked top-level modules (D27): every top level opens a summary page —
     locked ones present the honest available-on-demand state in the same
     shell (no invented KPIs; content pending activation, see questions.md). */
  function lockedSummary(E){
    /* D125: the module landing shows the same add-on card as the dialog */
    const A = window.EKO_ADDONS, key = E.state.teaserKey && A.CATALOGUE[E.state.teaserKey] ? E.state.teaserKey : (E.state.module || 'maintenance');
    return C().summaryShell(E, E.t((A.CATALOGUE[key] || A.CATALOGUE.maintenance).nameKey),
      `<div class="ovklist"><button class="nfpageback" data-act="pageBack" aria-label="${esc(E.t('back'))}">${icon('chevL',12)} ${esc(E.t('back'))}</button><div class="ovk">${A.card(E, key)}</div></div>`);
  }

  /* ------------------------------ BENCHMARK -------------------------------- */
  function benchPage(E){
    if(window.EKO_EP && window.EKO_OPS && window.EKO_EP.applies(E)) return window.EKO_EP.benchPage(E);   /* E15: a site with a daily energy model (js/energy-pages.js) */
    if(window.INJECTED_PROJECT_CONFIG?.dashboard?.mode === 'live')
      return page(E, [], widget(E, E.t('subBench'), '', '<p class="tCap">' + esc(E.t('setupBenchmarkUnavailable')) + '</p>'), 'bench');
    const d = E.data.bench || {}, ar = E.lang === 'ar', benchRows = Array.isArray(d.rows) ? d.rows : [];   /* a site benchmarked against its design has no rows here */
    const heroes = [
      kpiTile(E, 'benchIntensity', E.t('benchIntensity'), fmt(d.siteWhm2, 1), 'Wh/m²', E.t('benchIntensityCap',{t:E.data.basis.asOf})),
      kpiTile(E, 'benchHighest', E.t('benchHighest'), d.highestEn, '', ar?d.highestNoteAr:d.highestNote),
      kpiTile(E, 'benchInBand', E.t('benchInBand'), d.inBand, '', ar?d.inBandListAr:d.inBandListEn)];
    const maxV = Math.max(...benchRows.map(r=>r.bandHi), ...benchRows.map(r=>r.whm2)) * 1.15;
    const rows = benchRows.map(r => {
      return `<div class="benchrow">
        <span class="benchsys">${esc(ar?(r.sysAr||r.sysEn):r.sysEn)}</span>
        <span class="benchbar">
          <span class="benchband" style="inset-inline-start:${(r.bandLo/maxV*100).toFixed(1)}%;width:${((r.bandHi-r.bandLo)/maxV*100).toFixed(1)}%"></span>
          <span class="benchval" data-out="${r.out}" style="width:${(r.whm2/maxV*100).toFixed(1)}%"></span></span>
        <span class="tMonoS">${fmt(r.whm2, 1)} Wh/m²</span>
        <span class="benchnote" data-out="${r.out}">${esc(ar?r.noteAr:r.noteEn)}</span></div>`;
    }).join('');
    return page(E, heroes, configuredWidget(E, 'benchBySys', E.t('benchBySys'), E.t('benchBySysCap'),
      `<div class="col gap6">${rows}</div>`, E.t('benchFoot')), 'bench');
  }

  function anomNow(){
    try{
      const tz = (window.INJECTED_PROJECT_CONFIG && window.INJECTED_PROJECT_CONFIG.site && window.INJECTED_PROJECT_CONFIG.site.timezone) || 'Asia/Dubai';   /* the open project's site */
      const parts = new Intl.DateTimeFormat('en-GB',{ timeZone:tz, year:'numeric', month:'numeric', day:'numeric', hour:'numeric', hourCycle:'h23' }).formatToParts(new Date());
      const g = t => parseInt((parts.find(p => p.type===t)||{}).value, 10);
      let h = g('hour'); if(h===24) h = 0;
      return { y:g('year'), m:g('month')-1, d:g('day'), h };
    }catch(e){
      const n = new Date();
      return { y:n.getFullYear(), m:n.getMonth(), d:n.getDate(), h:n.getHours() };
    }
  }
  function anomEvidenceSeries(power, range, daySel, pmuIds, pmus){
    const ids = (pmus || []).map(u => u.id);
    const hues = ['#4EA3E8','#F0A93B','#45C79A','#E48FC4','#A78BFA','#E06C75','#5FC4C9','#C9A65F','#8FA3E4','#E4A38F'];
    const want = pmuIds && pmuIds.length ? pmuIds : ids;
    const now = anomNow();
    const daySet = daySel && daySel.length ? daySel : null;
    const wd = p => { const d = new Date(p.y, p.m, p.d).getDay(); return d === 0 ? 7 : d; };
    const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const keys = [];
    if(range === '7d'){
      for(let i=6;i>=0;i--){
        const dt = new Date(now.y, now.m, now.d - i);
        keys.push({ id: dt.getFullYear()+'-'+(dt.getMonth()+1)+'-'+dt.getDate(), lab: String(dt.getDate()), head: String(dt.getDate()), y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate(), title: dt.getDate()+' '+MON[dt.getMonth()] });
      }
    } else if(range === '30d'){
      for(let i=29;i>=0;i--){
        const dt = new Date(now.y, now.m, now.d - i);
        const lab = (i===29 || i===0 || dt.getDate()%5===0) ? String(dt.getDate()) : '';
        keys.push({ id: dt.getFullYear()+'-'+(dt.getMonth()+1)+'-'+dt.getDate(), lab, head: String(dt.getDate()), y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate(), title: dt.getDate()+' '+MON[dt.getMonth()] });
      }
    } else if(range === '6M' || range === '1Y'){
      const start = new Date(now.y, now.m - (range === '6M' ? 6 : 12), now.d);
      const end = new Date(now.y, now.m, now.d);
      for(let t = new Date(start); t.getTime() <= end.getTime(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)){
        const lab = t.getDate() === 1 || t.getTime() === end.getTime() ? MON[t.getMonth()] : '';
        keys.push({ id: t.getFullYear()+'-'+(t.getMonth()+1)+'-'+t.getDate(), lab, head: t.getDate() === 1 ? t.getDate()+' '+MON[t.getMonth()] : String(t.getDate()), y: t.getFullYear(), m: t.getMonth(), d: t.getDate(), title: t.getDate()+' '+MON[t.getMonth()]+' '+t.getFullYear() });
      }
    } else {
      const end = new Date(now.y, now.m, now.d, now.h);
      for(let i=23;i>=0;i--){
        const dt = new Date(end.getTime() - i*36e5);
        const hh = String(dt.getHours()).padStart(2,'0');
        const lab = (i===23 || i===0 || dt.getHours()%6===0) ? hh : '';
        keys.push({ id: dt.getFullYear()+'-'+(dt.getMonth()+1)+'-'+dt.getDate()+'-'+dt.getHours(), lab, head: hh, y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate(), h: dt.getHours(), title: hh+':00' });
      }
    }
    const idx = {};
    keys.forEach((k,i2) => { idx[k.id] = i2; });
    const per = want.map((id, pi) => {
      const meter = (pmus || []).find(x => x.id === id);
      const flats = (power && power.pmuFlats) || {};
      const flat = flats[id] || (meter && meter.boardMeter && flats[meter.boardMeter]) || [];
      const sum = keys.map(() => 0);
      const n = keys.map(() => 0);
      (flat||[]).forEach(p => {
        if(daySet && daySet.indexOf(wd(p))<0) return;
        let kid;
        if(range === '7d' || range === '30d' || range === '6M' || range === '1Y') kid = p.y+'-'+(p.m+1)+'-'+p.d;
        else kid = p.y+'-'+(p.m+1)+'-'+p.d+'-'+p.h;
        const i2 = idx[kid];
        if(i2 == null) return;
        sum[i2] += p.val;
        n[i2] += 1;
      });
      const gi = ids.indexOf(id);
      const hourly = !(range === '7d' || range === '30d' || range === '6M' || range === '1Y');
      return {
        id,
        n: id,
        c: hues[(gi >= 0 ? gi : pi) % hues.length],
        vals: keys.map((_, i2) => n[i2] ? (hourly ? sum[i2]/n[i2] : sum[i2]) : null)
      };
    });
    const vals = keys.map((_, i2) => {
      let s = 0, c = 0;
      per.forEach(row => { if(row.vals[i2] != null){ s += row.vals[i2]; c += 1; } });
      return c ? s : null;
    });
    return { vals, labels: keys.map(k => k.lab), titles: keys.map(k => k.title), keys, per };
  }
  let lastEvidence = null;
  const ANOM_RANGES = ['24h','7d','30d','6M'];
  function evidenceWindow(series, E){
    const n = series.vals.length;
    const range = E.state.anomRange || '24h';
    let from = E.state.anomFrom, to = E.state.anomTo;
    if(E.state.anomWinRange !== range || from == null || to == null){ from = 0; to = Math.max(0, n - 1); }
    from = Math.max(0, Math.min(from, Math.max(0, n - 1)));
    to = Math.max(from, Math.min(to, Math.max(0, n - 1)));
    return { from, to, n };
  }
  function windowLabels(keys, fallback){
    if(!keys || !keys.length) return fallback;
    if(keys.length > 16) return keys.map(k => k.lab || '');
    return keys.map(k => k.head || k.lab || '');
  }
  function evidenceSlice(series, from, to){
    const keys = (series.keys || []).slice(from, to + 1);
    const vals = series.vals.slice(from, to + 1);
    const reported = vals.filter(v => v != null);
    return {
      vals,
      labels: windowLabels(keys, series.labels.slice(from, to + 1)),
      titles: series.titles.slice(from, to + 1),
      keys,
      per: series.per.map(row => Object.assign({}, row, { vals: row.vals.slice(from, to + 1) })),
      scale: C().chartScale(Math.floor(Math.min(0, ...reported) * 1.15), Math.ceil(Math.max(0, ...reported) * 1.15)),
      any: reported.length > 0
    };
  }

  function evidenceMarks({ vals, scale }) {
    const marks = [];
    let segment = [];
    const flush = () => {
      if(segment.length === 1) {
        const [x, y] = segment[0].split(',');
        marks.push(`<circle cx="${x}" cy="${y}" r="1.6" fill="#F0A93B"/>`);
      } else if(segment.length > 1) {
        marks.push(`<polyline points="${segment.join(' ')}" fill="none" stroke="#F0A93B" stroke-width="2" vector-effect="non-scaling-stroke"/>`);
      }
      segment = [];
    };
    vals.forEach((v, i) => {
      if(v == null) { flush(); return; }
      const x = vals.length < 2 ? 50 : i / (vals.length - 1) * 100;
      const y = Math.max(2, Math.min(98, scale.y(v)));
      segment.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    });
    flush();
    return `<line x1="0" x2="100" y1="${scale.zero}" y2="${scale.zero}" stroke="var(--bd2)" vector-effect="non-scaling-stroke"/>${marks.join('')}`;
  }

  const evidenceTicks = view => view.any ? view.scale.ticks(3) : ['--', '--', 0];

  /* ------------------------------ ANOMALIES -------------------------------- */
  /* for a site with no time-of-day block of its own */
  const TOD_PARTS = [
    { en: 'Early Morning', ar: '\u0627\u0644\u0635\u0628\u0627\u062d \u0627\u0644\u0628\u0627\u0643\u0631', range: '00:00-06:00', from: 0, to: 6 },
    { en: 'Morning', ar: '\u0627\u0644\u0635\u0628\u0627\u062d', range: '06:00-11:00', from: 6, to: 11 },
    { en: 'Afternoon', ar: '\u0628\u0639\u062f \u0627\u0644\u0638\u0647\u0631', range: '11:00-15:00', from: 11, to: 15 },
    { en: 'Evening', ar: '\u0627\u0644\u0645\u0633\u0627\u0621', range: '15:00-19:00', from: 15, to: 19 },
    { en: 'Night', ar: '\u0627\u0644\u0644\u064a\u0644', range: '19:00-24:00', from: 19, to: 24 } ];
  function selectedBaseline(E, ids){
    const map = (E.data.power && E.data.power.baselines) || {};
    let sum = 0, n = 0;
    ids.forEach(id => {
      const v = map[id];
      if(v != null && isFinite(+v)){ sum += +v; n += 1; }
    });
    return n ? sum : null;
  }
  function bandTone(pct){
    if(pct == null || !isFinite(Number(pct))) return '';
    const n = Number(pct);
    if(n < -20) return 'low';
    if(n > 20) return 'high';
    return 'ok';
  }
  function anomTodBands(power, range, daySel, pmuIds, pmus, visibleKeys, prevKeys, baseline){
    const ids = (pmus || []).map(u => u.id);
    const want = pmuIds && pmuIds.length ? pmuIds : ids;
    const all = (power && power.pmuFlats) || {};
    const series = [];
    want.forEach(id => {
      const meter = (pmus || []).find(x => x.id === id);
      const flat = all[id] || (meter && meter.boardMeter && all[meter.boardMeter]) || [];
      if(flat && flat.length) series.push(flat);
    });
    const now = anomNow();
    const end = new Date(now.y, now.m, now.d, now.h);
    let cur0, cur1;
    if(range === '7d'){
      cur1 = new Date(now.y, now.m, now.d, 23);
      cur0 = new Date(now.y, now.m, now.d - 6, 0);
    } else if(range === '30d'){
      cur1 = new Date(now.y, now.m, now.d, 23);
      cur0 = new Date(now.y, now.m, now.d - 29, 0);
    } else if(range === '6M' || range === '1Y'){
      const n = range === '6M' ? 6 : 12;
      cur1 = new Date(now.y, now.m + 1, 0, 23);
      cur0 = new Date(now.y, now.m - (n - 1), 1, 0);
    } else {
      cur1 = end;
      cur0 = new Date(end.getTime() - 23 * 36e5);
    }
    const span = cur1.getTime() - cur0.getTime();
    const prev1 = new Date(cur0.getTime() - 36e5);
    const prev0 = new Date(prev1.getTime() - span);
    const daySet = daySel && daySel.length ? daySel : null;
    const wd = p => { const d = new Date(p.y, p.m, p.d).getDay(); return d === 0 ? 7 : d; };
    const inWin = (p, a, b) => {
      const t = new Date(p.y, p.m, p.d, p.h || 0).getTime();
      return t >= a.getTime() && t <= b.getTime();
    };
    const meterMean = (flat, take) => {
      let s = 0, n = 0;
      (flat || []).forEach(p => {
        if(!take(p)) return;
        if(p.val == null || !isFinite(Number(p.val))) return;
        s += Number(p.val);
        n += 1;
      });
      return n ? s / n : null;
    };
    const sumMeters = take => {
      let s = 0, n = 0;
      series.forEach(flat => {
        const v = meterMean(flat, take);
        if(v != null){ s += v; n += 1; }
      });
      return n ? s : null;
    };
    const avg = (from, to, a, b) => sumMeters(p => {
      if(p.h == null || p.h < from || p.h >= to) return false;
      if(daySet && daySet.indexOf(wd(p)) < 0) return false;
      return inWin(p, a, b);
    });
    const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const slotList = (a, b) => {
      const out = [];
      if(range === '6M' || range === '1Y'){
        let y = a.getFullYear(), m = a.getMonth();
        const endY = b.getFullYear(), endM = b.getMonth();
        while(y < endY || (y === endY && m <= endM)){
          out.push({ y, m, lab: MON[m] });
          m += 1;
          if(m > 11){ m = 0; y += 1; }
        }
      } else if(range === '7d' || range === '30d'){
        for(let t = new Date(a.getFullYear(), a.getMonth(), a.getDate()); t.getTime() <= b.getTime(); t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)){
          out.push({ y: t.getFullYear(), m: t.getMonth(), d: t.getDate(), lab: String(t.getDate()) });
        }
      } else {
        for(let t = new Date(a.getTime()); t.getTime() <= b.getTime(); t = new Date(t.getTime() + 36e5)){
          out.push({ y: t.getFullYear(), m: t.getMonth(), d: t.getDate(), h: t.getHours(), lab: String(t.getHours()).padStart(2,'0') });
        }
      }
      return out;
    };
    const slotAvg = (slot, from, to) => sumMeters(p => {
      if(daySet && daySet.indexOf(wd(p)) < 0) return false;
      if(p.h == null || p.h < from || p.h >= to) return false;
      if(slot.h != null) return p.y === slot.y && p.m === slot.m && p.d === slot.d && p.h === slot.h;
      if(slot.d != null) return p.y === slot.y && p.m === slot.m && p.d === slot.d;
      return p.y === slot.y && p.m === slot.m;
    });
    const toSlot = k => ({ y: k.y, m: k.m, d: k.d, h: k.h, lab: k.head || k.lab || (k.d != null ? String(k.d) : '') });
    const curSlots = visibleKeys && visibleKeys.length ? visibleKeys.map(toSlot) : slotList(cur0, cur1);
    const prevSlots = visibleKeys ? (prevKeys || []).map(toSlot) : slotList(prev0, prev1);
    const mean = list => { const xs = list.filter(v => v != null); return xs.length ? xs.reduce((a, v) => a + v, 0) / xs.length : null; };
    const rows = TOD_PARTS.map(b => {
      const slots = curSlots.map((slot, i2) => {
        const inBand = slot.h == null || (slot.h >= b.from && slot.h < b.to);
        const slotNow = inBand ? slotAvg(slot, b.from, b.to) : null;
        const prev = prevSlots[i2];
        const slotPrev = inBand && prev ? slotAvg(prev, b.from, b.to) : null;
        const slotExp = baseline != null && isFinite(+baseline) && +baseline !== 0 ? +baseline : null;
        const slotPct = (slotNow != null && slotExp != null) ? (slotNow - slotExp) / Math.abs(slotExp) * 100 : null;
        return { lab: slot.lab, avg: slotNow, pct: slotPct, prevAvg: slotPrev };
      });
      const nowAvg = visibleKeys ? mean(slots.map(s => s.avg)) : avg(b.from, b.to, cur0, cur1);
      const prevAvg = visibleKeys ? mean(slots.map(s => s.prevAvg)) : avg(b.from, b.to, prev0, prev1);
      const bandBase = baseline != null && isFinite(+baseline) && +baseline !== 0 ? +baseline : prevAvg;
      const pct = (nowAvg != null && bandBase) ? (nowAvg - bandBase) / Math.abs(bandBase) * 100 : null;
      return { en: b.en, ar: b.ar, range: b.range, pct, slots };
    });
    return { rows, any: rows.some(r => r.pct != null || (r.slots || []).some(s => s.avg != null)) };
  }
  function allAnomalyMeters(E){
    const live = E.data.power.pmus || [];
    const configured = window.INJECTED_PROJECT_CONFIG?.meters?.filter(m => m?.name);
    if(!configured?.length) return live;
    const byId = new Map(live.map(m => [m.id, m]));
    return configured.map(m => {
      const reading = byId.get(m.name);
      return { ...reading, id: m.name, db: reading?.db || m.equip || m.name, main: m.main === true };
    });
  }
  function anomMeters(E, meters = allAnomalyMeters(E)){
    if(window.INJECTED_PROJECT_CONFIG?.anomalyAllMeters === true) return meters;
    const main = meters.filter(m => m.main);
    if(main.length) return main;
    /* data-map.js supplies the board links. The sample dashboard has six example boards. */
    const boardIds = E.data.power.anomIds || ['PMU09','PMU04','PMU05','PMU06','PMU07','PMU08'];
    const available = new Map(meters.map(m => [m.id, m]));
    const boards = boardIds.map(id => available.get(id)).filter(Boolean);
    return boards.length ? boards : meters;
  }
  function anomParts(E){ return anomPage(E, true); }
  function anomPage(E, partsOnly){
    const d = E.data.anom || {}, ar = E.lang === 'ar';
    const allPmus = allAnomalyMeters(E);
    const pmus = anomMeters(E, allPmus);
    const pmuIds = pmus.map(u => u.id);
    const nd = (v, d2) => (v == null || !isFinite(Number(v))) ? '--' : fmt(v, d2 == null ? 1 : d2);
    const kwhValues = meters => meters.filter(u => u.kwh != null).map(u => Number(u.kwh)).filter(Number.isFinite);
    const maxKwh = Math.max(0, ...kwhValues(pmus).map(Math.abs));
    const tableKwh = kwhValues(allPmus);
    const totKwh = tableKwh.length ? tableKwh.reduce((sum, value) => sum + value, 0) : null;
    const heroes = pmus.slice(0, 6).map(u => {
      const bar = maxKwh && u.kwh != null ? Math.round(Math.abs(Number(u.kwh)) / maxKwh * 100) : 0;
      return `<div class="pwtile"${C().kpiAttrs('anom.meterEnergy')}><div class="pwth"><span class="ovklbl" data-dashboard-kpi-label-suffix="${esc(u.id)}">${esc(u.id)}</span>${C().ctl(E, u.id, u.db, { topic:'peak' })}</div>
        <div class="ovkval"><span class="ovknum">${nd(u.kwh)}</span><span class="ovkunit">kWh</span></div>
        <span class="ovkcap">${esc(u.db || '')} \u00b7 ${nd(u.v,1)} V \u00b7 ${nd(u.pf,2)} PF</span>
        <div class="pmubar39"><svg><rect x="0%" y="8" width="100%" height="8" fill="var(--chTrack)"/>
          <rect x="0%" y="10" width="${bar}%" height="4" rx="2" fill="var(--chFill)"/></svg></div></div>`;
    });
    const chrome2 = tileCtl(E, E.t('anomEvidence'), '');
    const days = ['dayMonday','dayTuesday','dayWednesday','dayThursday','dayFriday','daySaturday','daySunday'];
    let range = E.state.anomRange;
    if(ANOM_RANGES.indexOf(range) < 0){
      range = '24h';
      E.state.anomRange = range;
      E.state.anomFrom = null;
      E.state.anomTo = null;
      E.state.anomWinRange = null;
    }
    const daySel = E.state.anomDays || [];
    const pmuSel = (E.state.anomPmus || []).filter(id => pmuIds.includes(id));
    const evFull = anomEvidenceSeries(E.data.power, range, daySel, pmuSel, pmus);
    lastEvidence = evFull;
    const evWin = evidenceWindow(evFull, E);
    const evSeries = evidenceSlice(evFull, evWin.from, evWin.to);
    const evCap = pmuSel.length ? pmuSel.join(' · ') : E.t('showingAnomMeters', { n: pmus.length });
    const evidence = `<article class="pwwidget"${C().kpiAttrs('widget.anomEvidence')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('anomEvidence'))}</span>${chrome2}
        <span class="segbox row msA">${ANOM_RANGES.map(r2=>`<button class="seg" data-on="${range===r2}" data-act="anomRange" data-v="${r2}">${r2}</button>`).join('')}</span></div>
      <div class="fchips">${days.map((k,di)=>`<button class="fchip" data-act="anomDay" data-d="${di+1}" data-on="${daySel.indexOf(di+1)>=0}">${esc(E.t(k))}</button>`).join('')}</div>
      <div class="fchips">${pmus.map(u=>`<button class="fchip fchipB" data-act="anomPmu" data-id="${esc(u.id)}" data-on="${pmuSel.includes(u.id)}">${esc(u.id)}</button>`).join('')}</div>
      <div class="fcap">${esc(evCap)}</div>
      <div class="ch39 anch39"><div class="chy39">${evidenceTicks(evSeries).map(v=>`<span>${v}</span>`).join('')}</div>
        <div class="chplot39">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            ${evidenceMarks(evSeries)}
          </svg>
          ${evSeries.vals.length ? `<div class="chhits39">${evSeries.vals.map((_,i2) => {
            const rows = evSeries.per.map(row => ({
              c: row.c, n: row.n,
              v: row.vals[i2] == null ? '--' : fmt(row.vals[i2], 1)
            }));
            const tot = evSeries.vals[i2];
            const totTxt = tot == null ? '--' : fmt(tot, 1);
            if (rows.length > 1) rows.unshift({ c: '#F0A93B', n: 'Total', v: totTxt });
            return `<span class="chhit39" data-chtip="${encodeURIComponent(JSON.stringify({ t: evSeries.titles[i2], u: 'kWh', rows }))}"></span>`;
          }).join('')}</div>` : ''}
        </div></div>
      <div class="chx39" style="display:grid;grid-template-columns:repeat(${Math.max(evSeries.labels.length,1)},minmax(0,1fr));padding-inline-start:28px">${evSeries.labels.map(t2=>`<span>${esc(t2)}</span>`).join('')}</div>
      ${evWin.n > 2 ? `<div class="anomslide" data-n="${evWin.n}">
        <span class="anomfill" style="left:${(evWin.from / Math.max(evWin.n - 1, 1) * 100).toFixed(2)}%;right:${(100 - evWin.to / Math.max(evWin.n - 1, 1) * 100).toFixed(2)}%"></span>
        <input class="anomfrom" type="range" min="0" max="${evWin.n - 1}" value="${evWin.from}" aria-label="From">
        <input class="anomto" type="range" min="0" max="${evWin.n - 1}" value="${evWin.to}" aria-label="To">
      </div>` : ''}
    </article>`;
    const todLen = evWin.to - evWin.from + 1;
    const todKeys = (evFull.keys || []).slice(evWin.from, evWin.to + 1);
    const todPrev = (evFull.keys || []).slice(Math.max(0, evWin.from - todLen), evWin.from);
    const todBase = selectedBaseline(E, pmuSel.length ? pmuSel : pmuIds);
    const todLive = anomTodBands(E.data.power, range, daySel, pmuSel, pmus, todKeys, todPrev, todBase);
    const todRows = todLive.any ? todLive.rows : (d.todParts || TOD_PARTS);
    const tod = `<article class="pwwidget"${C().kpiAttrs('widget.anomTod')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('anomTod'))}</span>
        <span class="todate39 tMonoS">${esc(range)}</span>
        <span class="alcardm msA">${esc(todBase != null ? E.t('anomTodCapBase') : (todLive.any ? E.t('anomTodCapLive') : E.t('anomTodCap')))}</span>${chrome2}</div>
      ${todRows[0] && todRows[0].slots && todRows[0].slots.length ? `<div class="todsheet">
        <div class="todsheet-names">
          <div class="todlab39 todlab39-gap"></div>
          ${todRows.map(pp => `<div class="todrow39">
            <div class="todlab39"><span>${esc(ar?pp.ar:pp.en)}</span><i class="tMonoS">${esc(pp.range)}</i></div>
          </div>`).join('')}
        </div>
        <div class="todsheet-scroll">
          <div class="todhead">${todRows[0].slots.map(s => `<span class="tMonoS">${esc(s.lab)}</span>`).join('')}</div>
          ${todRows.map(pp => `<div class="todvals">${(pp.slots || []).map(s => {
            const tone = bandTone(s.pct);
            return `<span class="tMonoS"${tone ? ` data-band="${tone}"` : ''}>${s.avg == null ? '--' : fmt(s.avg, 1)}</span>`;
          }).join('')}</div>`).join('')}
        </div>
      </div>` : todRows.map(pp => `<div class="todrow39">
        <div class="todlab39"><span>${esc(ar?pp.ar:pp.en)}</span><i class="tMonoS">${esc(pp.range)}</i></div>
      </div>`).join('')}
      ${todBase != null
        ? `<div class="todleg">${[['low','anomTodLegLow'],['ok','anomTodLegOk'],['high','anomTodLegHigh']].map(([b,k]) => `<span><i data-band="${b}"></i>${esc(E.t(k))}</span>`).join('')}</div>`
        : `<span class="ovkcap">${esc(todLive.any ? E.t('anomTodLive') : E.t('anomTodEmpty'))}</span>`}</article>`;
    const rail = `<article class="pwwidget"${C().kpiAttrs('widget.anomPmuT')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('anomPmuT'))}</span>
        <span class="alcardm msA">${esc(E.t('anomPmuCap',{n:allPmus.length}))}</span>${chrome2}</div>
      <div class="pmurows">
        <table class="pmutable39" aria-label="${esc(E.t('anomPmuT'))}">
          <thead><tr>
            <th scope="col">${esc(E.t('pmuCol0'))}</th>
            <th scope="col">${esc(E.t('pmuCol1'))}<small>A</small></th>
            <th scope="col">${esc(E.t('pmuCol2'))}<small>V</small></th>
            <th scope="col">${esc(E.t('pmuCol3'))}<small>Hz</small></th>
            <th scope="col">${esc(E.t('pmuCol4'))}<small>kW</small></th>
            <th scope="col">${esc(E.t('pmuCol5'))}<small>kWh</small></th>
          </tr></thead>
          <tbody>${allPmus.map(u => `<tr>
            <th scope="row">${esc(u.id).replace(/_/g, '_<wbr>')}</th>
            <td>${nd(u.a,1)}</td><td>${nd(u.v,1)}</td><td>${nd(u.hz,2)}</td>
            <td>${nd(u.kw)}</td><td>${nd(u.kwh)}</td>
          </tr>`).join('')}</tbody>
        </table>
      </div>
      <span class="ovkcap">${esc(E.t('anomPmuFoot',{mw:nd(totKwh,1)}))}</span></article>`;
    if(partsOnly) return { tiles: heroes, evidence, tod, rail };   /* the widget canvas places each (js/canvas/anom-widgets.js) */
    return `<div class="pwarea" data-pg="anom">
      ${heroes.length ? `<div class="pwhero anom-tiles">${heroes.join('')}</div>` : ''}
      <div class="col gap10 anom-details">${rail}<div class="col gap10">${evidence}${tod}</div></div></div>`;
  }

  /* E2: fit statistics of the backtest (ASHRAE Guideline 14 style measures; the guide values are shown, never "compliant") */
  function fcstFit(bt){
    if(!bt || !bt.actual || bt.actual.length < 30) return null;
    const a = bt.actual, f = bt.forecast, n = a.length, mean = a.reduce((s, x) => s + x, 0) / n;
    let se = 0, sb = 0, st = 0; const rel = [];
    for(let i = 0; i < n; i++){ const e = a[i] - f[i]; se += e * e; sb += e; st += (a[i] - mean) ** 2; rel.push(e / f[i]); }
    const cv = Math.sqrt(se / n) / mean * 100, nmbe = sb / (n * mean) * 100, r2 = 1 - se / st;
    rel.sort((x, y) => x - y); const q = p => rel[Math.min(n - 1, Math.max(0, Math.round(p * (n - 1))))];
    const G = { cv: 25, nmbe: 0.5, r2: 0.7 };
    return { n, cv, nmbe, r2, q10: q(0.1), q90: q(0.9), G, ok: { cv: cv < G.cv, nmbe: Math.abs(nmbe) < G.nmbe, r2: r2 > G.r2 }, pass: cv < G.cv && Math.abs(nmbe) < G.nmbe && r2 > G.r2, a, f };
  }
  /* D182: the three fit tiles alone (the model sites draw their own full-width backtest chart) */
  function fcstFitTiles(E, fit){
    const t = E.t.bind(E);
    const tile = (k, v, unit, guide, ok) => `<div class="fcfit"${C().kpiAttrs('fc.k.' + k)} data-ok="${ok ? 1 : 0}"><span class="tLbl" data-dashboard-kpi-label>${esc(t('fc.k.' + k))}</span><b class="tMonoS">${esc(v)}${unit}</b>
      <span class="tCap">${esc(t('fc.guide', { g: guide }))} · ${esc(t(ok ? 'fc.meets' : 'fc.misses'))}</span></div>`;
    return `<div class="fcfits">${tile('cv', fmt(fit.cv, 1), '%', '< 25%', fit.ok.cv)}${tile('nmbe', fmt(fit.nmbe, 2), '%', '±0.5%', fit.ok.nmbe)}${tile('r2', fmt(fit.r2, 2), '', '> 0.7', fit.ok.r2)}</div>`;
  }
  /* ----------------------------- FORECASTING ------------------------------- */
  function fcstPage(E){
    if(window.EKO_EP && window.EKO_OPS && window.EKO_EP.applies(E)) return window.EKO_EP.fcstPage(E);   /* E15 */
    if(window.INJECTED_PROJECT_CONFIG?.dashboard?.mode === 'live')
      return page(E, [], widget(E, E.t('subFcst'), '', '<p class="tCap">' + esc(E.t('setupForecastUnavailable')) + '</p>'), 'fcst');
    const d = E.data.fcst, ar = E.lang === 'ar';
    const heroes = [
      kpiTile(E, 'fcstPeakDay', E.t('fcstPeakDay'), ar?d.peakDayAr:d.peakDayEn, '', E.t('fcstPeakCap',{v:fmt(d.peakMwh * 1000, 0),p:d.peakPct})),
      kpiTile(E, 'fcstMonthEnd', E.t('fcstMonthEnd'), fmt(d.monthEndMwh * 1000, 0), 'kWh', E.t('fcstMonthCap')),
      kpiTile(E, 'fcstBasis', E.t('fcstBasis'), ar?d.basisAr:d.basisEn, '', E.t('fcstBasisCap'))];
    const maxV = Math.max(...d.days.map(x=>x[3])) * 1.1;
    const cols = d.days.map((x,di) =>
      `<div class="fccol"><div class="fcbarw">
        <span class="fcband" style="height:${((x[3]-x[2])/maxV*100).toFixed(1)}%;bottom:${(x[2]/maxV*100).toFixed(1)}%"></span>
        <span class="fcmed" style="bottom:${(x[1]/maxV*100).toFixed(1)}%"></span></div>
      <span class="tMonoS cT3">${esc(ar?d.daysAr[di]:x[0])}</span></div>`).join('');
    return page(E, heroes, configuredWidget(E, 'fcstNext7', E.t('fcstNext7'), '',
      `<div class="fcchart">${cols}</div>`, E.t('fcstFoot')), 'fcst');
  }

  /* -------------------------------- WATER ---------------------------------- */
  /* D40 — measured from the Final mock. Alarm cards share one severity-chip
     anatomy; the daily chart is gradient bars with a hatched reset day. */
  function utilAlarmCard(E, titleKey, list = [], footKey){
    const ar = E.lang === 'ar';
    const SEVW = { critical:'sevCritical', warning:'sevWarning', watch:'sevWatch' };
    const rows = list.map(i => `<div class="uarow">
      <div class="uarow1"><span class="uachip" data-sev="${i.sev}">${esc(E.t(SEVW[i.sev]))}</span>
        <span class="uatitle">${esc(ar?i.tAr:i.tEn)}</span><span class="uaage">${esc(E.ph(i.age))}</span></div>
      <div class="uarow2"><span class="uadot" data-sev="${i.sev}"></span><span>${esc(ar?i.locAr:i.locEn)}</span></div>
      <p class="uanote">${esc(ar?i.noteAr:i.noteEn)}</p></div>`).join('');
    return `<article class="pwwidget"${C().kpiAttrs('widget.' + titleKey)}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t(titleKey))}</span>
        <span class="alcardm msA">${esc(E.t('pgAlarmsCap',{n:list.length}))}</span>${chrome(E, E.t(titleKey), E.t('pgAlarmsCap',{n:list.length}))}</div>
      <div class="col grow jcSB ualist">${rows}</div>
      <span class="ovkcap">${esc(E.t(footKey))}</span></article>`;
  }
  function waterParts(E){
    const d = E.data.water || {};
    const nd = (v, d2) => (v == null || !isFinite(Number(v))) ? '--' : fmt(v, d2 == null ? 1 : d2);
    const todayVal = d.todayM3, avgVal = d.avgDrawM3Day;
    // History is bucketed in the FIN point's local time. UTC formatting preserves the bucket's clock hour.
    const lastReading = d.latestReadingHour == null ? null : new Intl.DateTimeFormat(E.lang === 'ar' ? 'ar-AE' : 'en-GB', {
      timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(d.latestReadingHour);
    const todayCap = d.historyHourly
      ? (todayVal == null ? E.t('wtNoHourlyToday') : E.t('wtHourlyTodayCap',{time:lastReading || E.data.basis.asOf}))
      : E.t('capMainMeters',{time:E.data.basis.asOf});
    const tankFill = d.tankFillPct;
    const autonomy = d.autonomyDays ?? (d.tankVolumeM3 != null && avgVal != null && avgVal !== 0 ? d.tankVolumeM3 / avgVal : null);
    const hero = (id, lbl, val, u, cap, chart, statusTone) =>
      `<div class="pwtile${statusTone ? ' wtstatus' : ''}"${C().kpiAttrs(id)}${statusTone ? ` data-tone="${statusTone}"` : ''}><div class="pwth"><span class="ovklbl">${esc(lbl)}</span>${tileCtl(E, lbl, '')}</div>
        <div class="ovkval"><span class="ovknum">${esc(val)}</span><span class="ovkunit">${esc(u)}</span></div>
        ${cap ? `<span class="ovkcap">${esc(cap)}</span>` : ''}${chart||''}</div>`;
    const sp = Array.isArray(d.sparkToday) ? d.sparkToday : [];
    const spark = sp.length > 1 ? (() => {
      const scale = C().chartScale(Math.min(0, ...sp) * 1.15, Math.max(0, ...sp) * 1.15, 30);
      const spts = sp.map((v,i)=>`${(i/(sp.length-1)*100).toFixed(1)},${(1 + scale.y(v)).toFixed(1)}`).join(' ');
      return `<div class="pwmini2"><svg viewBox="0 0 100 32" preserveAspectRatio="none" class="wtsp40">
      <polyline points="${spts}" fill="none" stroke="#38BDF8" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg></div>`;
    })() : '';
    const heroes = {
      wtToday: hero('wtToday', E.t('wtToday'), nd(todayVal), todayVal!=null?'m\u00b3':'', todayCap, spark),
      wtAvg: hero('wtAvg', E.t('wtAvg'), nd(avgVal), avgVal!=null?E.t('unitM3Day'):'', E.t('wtAvgCap')),
      wtTank: hero('wtTank', E.t('wtTank'), nd(tankFill), tankFill!=null?'%':'', E.t('wtTankCap',{cur:nd(d.tankVolumeM3),cap:nd(d.tankCapacityM3)})),
      wtAutonomy: hero('wtAutonomy', E.t('wtAutonomy'), nd(autonomy), autonomy!=null?E.t('wtDaysUnit'):'', E.t(d.autonomyDays == null ? 'wtAutonomyCap' : 'wtAutonomyReading')),
    };
    const leakActive = d.leak?.active;
    const leakEvents = d.leak?.events30Days;
    const leakStatus = leakActive == null ? '--' : E.t(leakActive ? 'wtLeakDetected' : 'wtLeakClear');
    const details = {
      wtCap: hero('wtCap', E.t('wtCap'), nd(d.tankCapacityM3), d.tankCapacityM3 != null ? 'm³' : ''),
      wtVol: hero('wtVol', E.t('wtVol'), nd(d.tankVolumeM3), d.tankVolumeM3 != null ? 'm³' : ''),
      wtRefillFrequency: hero('wtRefillFrequency', E.t('wtRefillFrequency'), nd(d.refillFrequency), d.refillFrequencyUnit || ''),
      wtLeakStatus: hero('wtLeakStatus', E.t('wtLeakStatus'), leakStatus, '', '', '', leakActive ? 'warn' : 'neutral'),
      wtLeakEvents: hero('wtLeakEvents', E.t('wtLeakEvents'), nd(leakEvents, 0), '', leakEvents == null ? E.t('wtNoRecentLeakHistory') : ''),
    };
    /* Missing hours and cumulative-meter resets leave gaps in the chart. */
    const tr = E.state.wtTrendRange || 'today';
    const liveS = { hourly: d.hourly, today: d.todayH, weekly: d.weekly, monthly: d.monthly }[tr];
    const dv = Array.isArray(liveS) ? liveS : [];
    const n = dv.length;
    const values = dv.filter(v => v != null);
    if (tr === 'today' && avgVal != null) values.push(avgVal);
    const scale = C().chartScale(Math.floor(Math.min(0, ...values) * 1.15), Math.ceil(Math.max(0, ...values) * 1.15));
    const step = n ? 100/n : 100, bw = Math.min(6, step * 0.6);
    let dbars = '', whits = '';
    const xLive = (d.trendX && d.trendX[tr]) || [];
    dv.forEach((v,i)=>{
      const x = (i*step + (step-bw)/2).toFixed(1);
      const y = scale.y(v);
      if (v != null) dbars += `<rect x="${x}" y="${Math.min(y, scale.zero).toFixed(1)}" width="${bw}" height="${Math.abs(y - scale.zero).toFixed(1)}" rx="1" fill="url(#wtBarG)"/>`;
      const lab = xLive[i] || String(i+1);
      const tipV = nd(v);
      whits += `<span class="chhit39" data-chtip="${encodeURIComponent(JSON.stringify({ t: lab, u: 'm³', rows: [{ c:'#38BDF8', n: E.t('wtDaily'), v: tipV }] }))}"></span>`;
    });
    const avgY = (tr==='today' && avgVal != null) ? scale.y(avgVal).toFixed(1) : null;
    const todayTo = (tr==='today' && n) ? String(Math.max(0, n-1)).padStart(2,'0')+':00' : (E.data.basis.asOf || '');
    const wtCap = tr==='hourly' ? E.t('wtDailyCapHourly')
      : tr==='weekly' ? E.t('wtDailyCapWeekly',{range:d.weekRange||''})
      : tr==='monthly' ? E.t('wtDailyCapMonthly',{from:(xLive[0]||''),to:(xLive[xLive.length-1]||'')})
      : E.t('wtDailyCapToday',{t:todayTo});
    const seg = (k,v)=>`<button class="seg" data-on="${tr===v}" data-act="wtTrendRange" data-v="${v}">${esc(E.t(k))}</button>`;
    const segs = `<span class="row segbox msA">${seg('rangeHourly','hourly')}${seg('rangeToday','today')}${seg('rangeWeekly','weekly')}${seg('rangeMonthly','monthly')}</span>`;
    const daily = `<article class="pwwidget"${C().kpiAttrs('widget.wtDaily')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('wtDaily'))}</span>
        <span class="alcardm">${esc(wtCap)}</span>${segs}${chrome(E, E.t('wtDaily'), wtCap)}</div>
      <div class="ch39 mh150"><div class="chy39">${scale.ticks(3).map(v=>`<span>${v}</span>`).join('')}</div>
        <div class="chcol39">
        <div class="chplot39">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs><linearGradient id="wtBarG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38BDF8" stop-opacity="0.9"/><stop offset="100%" stop-color="#0EA5E9" stop-opacity="0.45"/></linearGradient></defs>
            <line x1="0" x2="100" y1="${scale.zero}" y2="${scale.zero}" stroke="var(--bd2)" stroke-width="1" vector-effect="non-scaling-stroke"/>
            ${avgY!=null?`<line x1="0" x2="100" y1="${avgY}" y2="${avgY}" stroke="var(--chTx)" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`:''}
            ${dbars}</svg>
          ${n ? `<div class="chhits39">${whits}</div>` : ''}
          ${tr==='today' && avgVal!=null?`<span class="wtavgchip">${esc(E.t('wtDailyAvg',{v:fmt(avgVal,1)}))}</span>`:''}
        </div>
        <div class="chx39" style="grid-template-columns:repeat(${Math.max(n,1)},minmax(0,1fr))">${(n?xLive:['']).map(t2=>`<span>${esc(t2||'')}</span>`).join('')}</div>
        </div></div>
      <span class="ovkcap">${esc(d.historyHourly ? E.t('wtDailyFootHourly') : E.t('wtDailyFoot',{m:d.meter && d.meter.id ? d.meter.id : '--'}))}</span></article>`;
    return { heroes, details, daily, alarms: utilAlarmCard(E, 'waterAlarmsT', [], 'waterAlarmsFoot') };
  }

  function waterPage(E){
    const { heroes, details, daily, alarms } = waterParts(E);
    return `<div class="pwarea" data-pg="water">
      <div class="pwheadrow"><div><span class="alcardt pgtitle">${esc(E.t('wtHdrT'))}</span>
        <span class="alcardm"> ${esc(E.t('pwSub'))}</span></div></div>
      <div class="pwhero cols4">${Object.values(heroes).join('')}</div>
      <div class="pwhero">${Object.values(details).join('')}</div>
      <div class="wtgrid">
        <div class="col gap10">${daily}</div>
        ${alarms}
      </div></div>`;
  }

  /* --------------------------------- GAS ----------------------------------- */
  function gasParts(E){
    const d = E.data.gas || {}, ar = E.lang === 'ar';
    const hero = (id, lbl,v,u,cap)=>`<div class="pwtile"${C().kpiAttrs(id)}><div class="pwth"><span class="ovklbl">${esc(lbl)}</span>${tileCtl(E, lbl, cap)}</div>
      <div class="ovkval"><span class="ovknum">${esc(v)}</span><span class="ovkunit">${esc(u)}</span></div>
      <span class="ovkcap">${esc(cap)}</span></div>`;
    const meter = ar ? (d.meterAr || d.meterEn) : d.meterEn;
    const heroes = {
      kGasToday: hero('kGasToday', E.t('kGasToday'), d.todayM3 == null ? '--' : fmt(d.todayM3, 1), 'm\u00b3', E.t('capToNow',{time:E.data.basis.asOf}).replace(' \u00b7 live','').replace(' \u00b7 \u0645\u0628\u0627\u0634\u0631','')),
      gasAvg7: hero('gasAvg7', E.t('gasAvg7'), d.avg7M3 == null ? '--' : fmt(d.avg7M3, 1), 'm\u00b3', E.t('gasAvg7Cap')),
      gasMtd: hero('gasMtd', E.t('gasMtd'), d.mtdM3 == null ? '--' : fmt(d.mtdM3, 1), 'm\u00b3', meter ? meter.split(' \u00b7')[0] : ''),
    };

    // --- Live-data chart (toggle-aware) ---
    const tr = E.state.gsTrendRange || 'today';
    const liveS = { hourly: d.hourly, today: d.todayH, weekly: d.weekly, monthly: d.monthly }[tr];
    const useLive = Array.isArray(liveS) && liveS.some(v => v != null && Number.isFinite(Number(v)));
    const xLive = (d.trendX && d.trendX[tr]) || [];

    const allowSample = window.INJECTED_PROJECT_CONFIG?.dashboard?.mode !== 'live';
    const sampleDays = allowSample && tr === 'today' ? (d.daily14 || []) : [];
    const dv = useLive ? liveS : sampleDays;
    const xrow_labels = useLive ? xLive : sampleDays.map((_, i) => d.daily14StartDay + i);

    const n    = dv.length;
    const values = dv.filter(v => v != null);
    const scale = C().chartScale(Math.floor(Math.min(0, ...values) * 1.15), n ? Math.ceil(Math.max(0, ...values) * 1.15) : 250);
    const step = n ? 100 / n : 100;
    const bw   = Math.min(6, step * 0.6);

    const seg = (k,v)=>`<button class="seg" data-on="${tr===v}" data-act="gsTrendRange" data-v="${v}">${esc(E.t(k))}</button>`;
    const segs = `<span class="row segbox msA">${seg('rangeHourly','hourly')}${seg('rangeToday','today')}${seg('rangeWeekly','weekly')}${seg('rangeMonthly','monthly')}</span>`;

    const grid = [0,25,50,75,100].map(y=>`<line x1="0" x2="100" y1="${y}" y2="${y}" stroke="var(--bd1)" stroke-width="1"${y===100?'':' stroke-dasharray="2 3"'} vector-effect="non-scaling-stroke"/>`).join('');

    let gbars = '', ghits = '';
    dv.forEach(function(v, i){
      const x  = (i * step + (step - bw) / 2).toFixed(1);
      const y = scale.y(v);
      if (v != null) gbars += `<rect x="${x}" y="${Math.min(y, scale.zero).toFixed(1)}" width="${bw}" height="${Math.abs(y - scale.zero).toFixed(1)}" rx="1" fill="url(#gsBarG)"/>`;
      const lab   = xrow_labels[i] != null ? String(xrow_labels[i]) : String(i + 1);
      const tipV  = v == null ? '--' : fmt(v, 1);
      ghits += `<span class="chhit39" data-chtip="${encodeURIComponent(JSON.stringify({ t: lab, u: 'm³', rows: [{ c:'#A16207', n: E.t('gasDailyT'), v: tipV }] }))}"></span>`;
    });

    const gsCap = tr === 'hourly' ? E.t('gasDailySub')
      : tr === 'weekly'  ? (d.weekRange ? d.weekRange : E.t('gasDailySub'))
      : tr === 'monthly' ? (xLive.length ? xLive[0] + ' – ' + xLive[xLive.length - 1] : E.t('gasDailySub'))
      : E.t('gasDailySub');

    const src = ar ? d.sourceAr : d.sourceEn;
    const daily = `<article class="pwwidget"${C().kpiAttrs('widget.gasDailyT')}>
      <div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('gasDailyT'))}</span>
        <span class="alcardm">${esc(gsCap)}</span>${segs}${chrome(E, E.t('gasDailyT'), gsCap)}</div>
      <div class="ch39 mh250"><div class="chy39">${scale.ticks(5).map(v=>`<span>${v}</span>`).join('')}</div>
        <div class="chcol39">
        <div class="chplot39">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs><linearGradient id="gsBarG" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#A16207" stop-opacity="0.9"/><stop offset="100%" stop-color="#78350F" stop-opacity="0.5"/></linearGradient></defs>
            <line x1="0" x2="100" y1="${scale.zero}" y2="${scale.zero}" stroke="var(--bd2)" stroke-width="1" vector-effect="non-scaling-stroke"/>
            ${grid}${gbars}</svg>
          ${n ? `<div class="chhits39">${ghits}</div>` : ''}
        </div>
        <div class="chx39" style="grid-template-columns:repeat(${Math.max(n,1)},minmax(0,1fr))">${(n ? xrow_labels : ['']).map(function(t){ return `<span>${esc(String(t != null ? t : ''))}</span>`; }).join('')}</div>
        </div></div>
      <span class="ovkcap">${esc(E.t('gasFoot',{m:d.meterEn ? d.meterEn.split(' ')[0] : '--', s:src || '--'}))}</span></article>`;

    const dl = (k,v) => `<div class="aprow"><dt>${esc(k)}</dt><dd>${v}</dd></div>`;
    const showTariff = !window.EKO_PERSONA || window.EKO_PERSONA.money(E);
    const basis = configuredWidget(E, 'gasBasis', E.t('gasBasis'), '',
      dl(E.t('gasMeterLbl'), esc(meter || '--'))
      + dl(E.t('gasSourceLbl'), esc(src || '--'))
      + (showTariff ? dl(E.t('gasTariffLbl'), d.tariffAedM3 == null ? '--' : esc(E.t('gasTariffV',{v:fmt(d.tariffAedM3,1)}))) : ''),
      E.t('gasFoot',{m: d.meterEn ? d.meterEn.split(' ')[0] : '--', s:src || '--'}));
    return { heroes, daily, basis, alarms: utilAlarmCard(E, 'gasAlarmsT', d.alarms, 'gasAlarmsFoot') };
  }

  function gasPage(E){
    const { heroes, daily, basis, alarms } = gasParts(E);
    return `<div class="pwarea" data-pg="gas">
      <div class="pwheadrow"><div><span class="alcardt pgtitle">${esc(E.t('gasHdrT'))}</span>
        <span class="alcardm"> ${esc(E.t('pwSub'))}</span></div></div>
      <div class="pwhero cols3">${Object.values(heroes).join('')}</div>
      <div class="wtgrid">
        <div class="col gap10">${daily}${basis}</div>
        ${alarms}
      </div></div>`;
  }

  /* ---------------------- SPACES / ASSETS summaries ------------------------ */
  function spacesSummary(E){
    const d = E.data.spaces, ar = E.lang === 'ar';
    const showIaq = window.INJECTED_PROJECT_CONFIG?.profile !== 'adnoc';
    const row = (id, lbl,v,u,cap) => `<div class="ovk"${C().kpiAttrs(id)}><div class="ovkhead"><span class="ovklbl">${esc(lbl)}</span></div>
      <div class="ovkval"><span class="ovknum">${esc(v)}</span><span class="ovkunit">${v === '--' ? '' : esc(u)}</span></div>
      <div class="ovkcap">${esc(cap)}</div></div>`;
    return C().summaryShell(E, E.t('spacesOverview'), '<div class="ovklist">'
      + row('spComfort', E.t('spComfort'), fmt(d.comfortPct,1), '%', E.t('spComfortCap'))
      + row('spOccupied', E.t('spOccupied'), fmt(d.occupiedPct, 1), '%', ar?d.occPeakAr:d.occPeakEn)
      + (showIaq ? row('spIeq', E.t('spIeq'), fmt(d.ieq, 1), '', ar?d.ieqCapAr:d.ieqCapEn) : '')
      + '</div>');
  }
  function assetsSummary(E){
    const counts = E.alarmCounts(), inAlarm = counts.assets;
    const critAssets = inAlarm.filter(a => (a.alarms || []).some(id => { const al = E.alarm(id); return al && al.sev === 'critical' && !al.ack; }));
    const wos = (E.data.landing || {}).wosSynced;
    const wosTxt = typeof wos === 'number' ? String(wos) : '--';
    const row = (id, lbl,v,cap,tone) => `<div class="ovk"${C().kpiAttrs(id)}><div class="ovkhead"><span class="ovklbl">${esc(lbl)}</span></div>
      <div class="ovkval"><span class="ovknum" ${tone?'style="color:var(--sevCrit)"':''}>${esc(v)}</span></div>
      <div class="ovkcap">${esc(cap)}</div></div>`;
    return C().summaryShell(E, E.t('assetsOverview'), '<div class="ovklist">'
      + row('asRegistered', E.t('asRegistered'), fmt(E.data.registerTotal, 0), E.t('asRegisteredCap'))
      + row('asWos', E.t('asWos'), wosTxt, E.t('asWosCap'))
      + row('asInAlarm', E.t('asInAlarm'), String(inAlarm.length), E.t('asInAlarmCap',{n:critAssets.length,first:critAssets[0]?critAssets[0].id:'—'}), true)
      + '</div>');
  }
  /* Module-highlight rows panel (Utilities / Spaces / Assets landings). */
  function modRowsPanel(E, w){
    const ar = E.lang === 'ar';
    const rows = (w.binding.rows||[]).filter(r => E.pageEnabled(w.binding.module, r.sub)).map(r =>
      `<button class="landrow2" data-act="goSub" data-mod="${esc(w.binding.module)}" data-sub="${esc(r.sub)}" data-page="${esc(r.pageId)}">
        <span class="lr2pad"><span class="col grow minw0 taS"><span class="optname">${esc(E.t(r.label))}</span>
          <span class="alcardm">${esc(ar?(E.data.landing[r.key]||{}).headAr||'':(E.data.landing[r.key]||{}).headEn||'')}</span></span>
        <span class="dirx cT3">${icon('chevR',14)}</span></span></button>`).join('');
    return C().modShell(E, E.t(w.binding.title), '', '', rows);
  }

  const TEMP_SP = 21, RH_SP = 60, CO2_SP = 800;
  const HEAT_BTN = { temp: 'hmTemp', comfort: 'hmComfort', hum: 'hmOcc', occ: 'hmPeople', energy: 'hmEnergy' };

  function heatSpec(id){
    return window.EKO_HEAT_SPEC ? EKO_HEAT_SPEC.measure(id) : null;
  }
  function heatMode(s){
    if(window.EKO_HEAT_SPEC) return EKO_HEAT_SPEC.mode(s && s.hmMode);
    if(s.hmMode === 'comfort') return 'comfort';
    if(s.hmMode === 'hum') return 'hum';
    if(s.hmMode === 'occ') return 'occ';
    if(s.hmMode === 'energy') return 'energy';
    return 'temp';
  }
  /* The usual two colours and ends. A saved scale or extra colour leaves this. */
  function stockVisual(spec){
    const b = window.EKO_HEAT_SPEC && EKO_HEAT_SPEC.builtin && EKO_HEAT_SPEC.builtin[spec.id];
    if(!b || spec.method !== b.method) return false;
    if(spec.method !== 'rank' && (spec.low !== b.low || spec.high !== b.high)) return false;
    if(!spec.colors || spec.colors.length !== b.colors.length) return false;
    return spec.colors.every((c, i) => String(c).toLowerCase() === String(b.colors[i]).toLowerCase());
  }
  function scaleT(spec, v){
    const span = (spec.high - spec.low) || 1;
    return Math.max(0, Math.min(1, (v - spec.low) / span));
  }
  function mixStops(stops, t){
    const x = Math.max(0, Math.min(1, t));
    if(!stops || stops.length < 2) return (stops && stops[0]) || 'var(--s3)';
    const scaled = x * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(scaled));
    const f = scaled - i;
    return 'color-mix(in srgb, ' + stops[i + 1] + ' ' + (f * 100).toFixed(0) + '%, ' + stops[i] + ')';
  }
  function stepColor(stops, t){
    const x = Math.max(0, Math.min(1, t));
    const i = Math.round(x * (stops.length - 1));
    return stops[Math.max(0, Math.min(stops.length - 1, i))];
  }
  function occWeight(id){
    let h = 2166136261;
    const s = String(id || '');
    for(let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return 0.35 + ((h >>> 0) % 1000) / 1000 * 1.3;
  }
  function occPeople(){
    const n = window.INJECTED_PROJECT_CONFIG && window.INJECTED_PROJECT_CONFIG.heatmap && window.INJECTED_PROJECT_CONFIG.heatmap.people;
    return Math.max(0, Math.min(400, n == null || !isFinite(Number(n)) ? 80 : Math.round(Number(n))));
  }
  /* Largest remainder, so the parts add up to total. */
  function splitCount(total, weights){
    const sum = weights.reduce((n, w) => n + w, 0) || 1;
    const exact = weights.map(w => total * w / sum);
    const counts = exact.map(v => Math.floor(v));
    let left = total - counts.reduce((n, c) => n + c, 0);
    exact.map((v, i) => [v - counts[i], i]).sort((a, b) => b[0] - a[0]).forEach(pair => { if(left > 0){ counts[pair[1]]++; left--; } });
    return counts;
  }
  let occPlanKey = '', occPlanMap = null;
  /* Each level gets its own count: a saved number, or its share of People by how many rooms it has. */
  function occPlan(){
    const h = (window.INJECTED_PROJECT_CONFIG || {}).heatmap || {};
    const rooms = (window.EKO && window.EKO.data && window.EKO.data.heat && window.EKO.data.heat.rooms) || [];
    if(!rooms.length) return null;
    const by = h.peopleByLevel && typeof h.peopleByLevel === 'object' ? h.peopleByLevel : {};
    let sig = String(occPeople()) + (window.EKO_HOST_ENGINE && window.EKO_HOST_ENGINE.floorOf ? '|floors' : '|nofloor');
    Object.keys(by).sort().forEach(k => { sig += '|' + k + '=' + by[k]; });
    rooms.forEach(r => { sig += ';' + r.guid + (r.level || ''); });
    if(sig === occPlanKey && occPlanMap) return occPlanMap;
    const groups = new Map();
    rooms.forEach(r => {
      if(!r || !r.guid) return;
      const floor = toolbarFloor(r.level || '');
      const key = floor ? floor.id : '';
      if(!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r.guid);
    });
    const floors = [...groups.entries()];
    const saved = id => { const n = by[id]; return n == null || !isFinite(Number(n)) ? null : Math.max(0, Math.min(400, Math.round(Number(n)))); };
    const open = floors.filter(f => saved(f[0]) == null);
    const openCounts = splitCount(occPeople(), open.map(f => f[1].length));
    const budget = new Map();
    let oi = 0;
    floors.forEach(f => { const n = saved(f[0]); budget.set(f[0], n == null ? openCounts[oi++] || 0 : n); });
    let sum = 0; budget.forEach(n => { sum += n; });
    if(sum > 400){ const scaled = splitCount(400, floors.map(f => budget.get(f[0]))); floors.forEach((f, i) => budget.set(f[0], scaled[i] || 0)); }
    const map = new Map();
    floors.forEach(f => {
      const n = budget.get(f[0]) || 0;
      if(!n) return;
      const counts = splitCount(n, f[1].map(occWeight));
      f[1].forEach((id, i) => { if(counts[i]) map.set(id, (map.get(id) || 0) + counts[i]); });
    });
    occPlanKey = sig; occPlanMap = map;
    return map;
  }
  function occOf(z, zones){
    const plan = occPlan();
    if(plan){
      const ids = (z.bimIds && z.bimIds.length) ? z.bimIds : [z.bimId || z.gid || z.guid].filter(Boolean);
      const count = ids.reduce((n, id) => n + (plan.get(id) || 0), 0);
      const cap = Math.max(4, ids.length * 4);
      return { count: count, ratio: Math.min(1, count / cap) };
    }
    const list = zones || [z];
    const idOf = x => (x.bimIds && x.bimIds[0]) || x.bimId || x.gid || x.nameEn;
    const weights = list.map(x => occWeight(idOf(x)));
    const sum = weights.reduce((n, w) => n + w, 0) || 1;
    const i = Math.max(0, list.indexOf(z));
    const count = Math.round(occPeople() * weights[i] / sum);
    const cap = Math.max(4, Math.round(6 + weights[i] * 14));
    return { count: Math.max(0, count), ratio: Math.min(1, count / cap) };
  }
  function heatZonesForMode(d, mode, floor = 'All'){
    const roomFloors = floor === 'All' ? null : new Map((d?.rooms || []).map(r => [r.guid, r.floor]));
    return (d?.zones || []).flatMap(z => {
      const ids = z.measurePins?.[mode];
      if(!roomFloors) return [ids ? { ...z, bimIds: ids, bimId: ids[0] || '', gid: undefined } : z];
      const pins = ids ?? (z.bimIds?.length ? z.bimIds : [z.bimId || z.gid].filter(Boolean));
      if(!pins.length && z.floor !== floor) return [];
      const onFloor = pins.filter(id => (roomFloors.get(id) || z.floor) === floor);
      if(pins.length && !onFloor.length) return [];
      return [{ ...z, bimIds: onFloor, bimId: onFloor[0] || '', gid: undefined }];
    });
  }
  function heatZones(d, s, mode){
    const kind = mode === 'comfort' ? 'iaq' : 'is';
    const point = { temp: 'tempId', hum: 'rhId', comfort: 'co2Id', energy: 'kwhId' }[mode];
    return heatZonesForMode(d, mode, s.hmFloor).filter(z => {
      if(mode === 'occ') return !!(z.bimId || z.gid || (z.bimIds && z.bimIds.length));   /* the sample engine's zones name their room gid */
      if(z.measurePins?.[mode]?.length) return true;
      if(z.sourceOnly || z.occupancyOnly) return false;
      return z.sample || z.unit || z.kind === kind || !!z[point] || heatValue(z, mode) != null;
    });
  }
  function heatValue(z, mode, zones){
    if(mode === 'occ') return occOf(z, zones || [z]).count;
    if(mode === 'comfort') return z.co2;
    if(mode === 'hum') return z.rh;
    if(mode === 'energy') return z.kwh;
    return z.tempC;
  }
  function heatText(z, mode, zones){
    const v = heatValue(z, mode, zones);
    if(v == null || !isFinite(v)) return '—';
    if(mode === 'occ') return String(Math.round(v));
    if(mode === 'comfort') return fmt(v, 1) + ' ppm';
    if(mode === 'hum') return fmt(v, 1) + '%';
    if(mode === 'energy') return fmt(v, 0) + (window.EKO && EKO.lang === 'ar' ? ' ك.و.س' : ' kWh');
    return fmt(v, 1) + '\u00b0C';
  }
  function heatSpan(zones){
    const vals = (zones || []).map(z => z.kwh).filter(v => v != null && isFinite(v));
    if(!vals.length) return null;
    return { mn: Math.min.apply(null, vals), mx: Math.max.apply(null, vals) };
  }
  function heatBar(z, mode, zones){
    if(mode === 'occ') return occOf(z, zones || [z]).ratio * 100;
    const v = heatValue(z, mode, zones);
    if(v == null || !isFinite(v)) return 0;
    const spec = heatSpec(mode);
    if(spec && !stockVisual(spec)){
      const vals = (zones || []).map(x => heatValue(x, mode, zones));
      const t = spec.method === 'rank'
        ? (spec.colors.length >= 3 ? EKO_HEAT_SPEC.orderRank(v, vals) : EKO_HEAT_SPEC.spanRank(v, vals))
        : scaleT(spec, v);
      return Math.max(0, Math.min(100, t * 100));
    }
    if(mode === 'energy'){
      const span = heatSpan(zones);
      const maxMagnitude = span ? Math.max(Math.abs(span.mn), Math.abs(span.mx)) : 0;
      return maxMagnitude ? Math.min(100, Math.abs(v) / maxMagnitude * 100) : 0;
    }
    if(mode === 'comfort') return Math.max(0, Math.min(100, (v - 400) / 12));
    if(mode === 'hum') return Math.max(0, Math.min(100, v));
    return Math.max(0, Math.min(100, (v - 18) / 10 * 100));
  }
  /* Same pairs as HEAT_STOPS in DashboardOverlay: two colours per category. */
  function heatStops(mode){
    if(mode === 'comfort') return ['#6BCB77', '#C45C26'];
    if(mode === 'hum') return ['#E6C35C', '#0E7C74'];
    if(mode === 'occ') return ['#60a5fa', '#fbbf24', '#ef4444'];
    if(mode === 'energy') return ['#6BCB77', '#D61F1F'];
    return ['#5B8DEF', '#D61F1F'];
  }
  function heatCell(mode, v, ratio, zones){
    const spec = heatSpec(mode);
    if(mode === 'occ'){
      const t = Math.max(0, Math.min(1, ratio == null ? 0 : ratio));
      const stops = spec && spec.colors && spec.colors.length >= 3 ? spec.colors : heatStops('occ');
      if(spec && spec.method === 'rank'){
        const vals = (zones || []).map(z => heatValue(z, mode, zones));
        return stepColor(stops, EKO_HEAT_SPEC.orderRank(v, vals));
      }
      if(stops.length < 3) return mixStops(stops, t);
      if(t < 0.5) return 'color-mix(in srgb, ' + stops[1] + ' ' + (t * 200).toFixed(0) + '%, ' + stops[0] + ')';
      return 'color-mix(in srgb, ' + stops[2] + ' ' + ((t - 0.5) * 200).toFixed(0) + '%, ' + stops[1] + ')';
    }
    if(v == null || !isFinite(v)) return 'var(--s3)';
    if(spec && spec.method === 'rank'){
      const vals = (zones || []).map(z => heatValue(z, mode, zones));
      const t = spec.colors.length >= 3 ? EKO_HEAT_SPEC.orderRank(v, vals) : EKO_HEAT_SPEC.spanRank(v, vals);
      return spec.colors.length >= 3 ? stepColor(spec.colors, t) : mixStops(spec.colors, t);
    }
    if(spec && !stockVisual(spec)) return mixStops(spec.colors, scaleT(spec, v));
    if(mode === 'energy'){
      const span = heatSpan(zones);
      const x = !span || span.mx === span.mn ? 1 : (v - span.mn) / (span.mx - span.mn);
      const stops = heatStops('energy');
      return 'color-mix(in srgb, ' + stops[1] + ' ' + (Math.max(0, Math.min(1, x)) * 100).toFixed(0) + '%, ' + stops[0] + ')';
    }
    const t = mode === 'comfort' ? (v - 600) / 600 : mode === 'hum' ? (v - 40) / 40 : (v - 21) / 4;
    const x = Math.max(0, Math.min(1, t));
    const stops = heatStops(mode);
    return 'color-mix(in srgb, ' + stops[1] + ' ' + (x * 100).toFixed(0) + '%, ' + stops[0] + ')';
  }
  function heatOver(z, mode){
    if(mode === 'occ') return occOf(z, [z]).ratio > 0.75;
    const spec = heatSpec(mode);
    const v = heatValue(z, mode);
    if(spec && spec.method === 'rank' && !stockVisual(spec)){
      const vals = ((window.EKO && EKO.data && EKO.data.heat && EKO.data.heat.zones) || []).map(x => heatValue(x, mode, []));
      return v != null && isFinite(v) && (spec.colors.length >= 3 ? EKO_HEAT_SPEC.orderRank(v, vals) : EKO_HEAT_SPEC.spanRank(v, vals)) > 0.5;
    }
    if(mode === 'energy'){
      const span = heatSpan((window.EKO && EKO.data && EKO.data.heat && EKO.data.heat.zones) || []);
      return !!(span && v != null && isFinite(v) && v > (span.mn + span.mx) / 2);
    }
    if(v == null || !isFinite(v)) return false;
    if(spec && !stockVisual(spec) && spec.method !== 'rank') return v > (spec.low + spec.high) / 2;
    if(mode === 'comfort') return v > CO2_SP;
    if(mode === 'hum') return v > RH_SP;
    return v > TEMP_SP;
  }
  function heatGrad(spec){
    if(!spec || !spec.colors || stockVisual(spec) && spec.colors.length < 3) return '';
    const c = spec.colors;
    if(spec.method === 'rank' && c.length > 2){
      const parts = [];
      c.forEach((color, i) => {
        const a = (i / c.length * 100).toFixed(1);
        const b = ((i + 1) / c.length * 100).toFixed(1);
        parts.push(color + ' ' + a + '%', color + ' ' + b + '%');
      });
      return ' style="background:linear-gradient(90deg,' + parts.join(',') + ')"';
    }
    return ' style="background:linear-gradient(90deg,' + c.join(',') + ')"';
  }
  /* Absent heatmap.panel stays the sensor ranking. rooms, or both with the panel switch on Rooms. */
  function heatPanelMode(){
    const h = (window.INJECTED_PROJECT_CONFIG || {}).heatmap || {};
    return h.panel === 'rooms' || h.panel === 'both' ? h.panel : 'sensors';
  }
  function showingRooms(s){
    const panel = heatPanelMode();
    if(panel === 'rooms') return true;
    return panel === 'both' && s.hmList === 'rooms';
  }
  /* Same names as the toolbar. "Level 1" and "LEVEL 1" are one floor. */
  function toolbarFloor(raw){
    const host = window.EKO_HOST_ENGINE;
    const floor = host && host.floorOf ? host.floorOf(raw) : null;
    return floor && floor.id ? floor : null;
  }
  function roomGroups(rooms, s){
    const dock = (s && s.dock) || {};
    const pickedId = dock.level && dock.level !== 'ALL' ? dock.level : '';
    const alone = !!dock.floorAlone;
    const picked = pickedId ? (toolbarFloor(pickedId) || { id: pickedId, name: pickedId, rank: null }) : null;
    const by = new Map();
    (rooms || []).forEach(r => {
      const floor = toolbarFloor(r.level || '');
      if(picked){
        if(!floor) return;
        const other = floor.id !== picked.id;
        if(other && (alone || picked.rank == null || floor.rank > picked.rank)) return;
      }
      const key = floor ? floor.id : '';
      if(!by.has(key)) by.set(key, { key, name: floor ? floor.name : '', rank: floor ? floor.rank : 10000, rooms: [] });
      by.get(key).rooms.push(r);
    });
    return [...by.values()].sort((a, b) => {
      if(!a.key) return 1;
      if(!b.key) return -1;
      if(picked && a.key === picked.id) return -1;
      if(picked && b.key === picked.id) return 1;
      return b.rank - a.rank || a.name.localeCompare(b.name, undefined, { numeric: true });
    });
  }
  function heatPanel(E){
    const d = E.data.heat, s = E.state, ar = E.lang === 'ar';
    const mode = heatMode(s);
    const zones = heatZones(d, s, mode);
    const rank = zones.slice().sort((a, b) => {
      const av = heatValue(a, mode, zones), bv = heatValue(b, mode, zones);
      const aOk = av != null && isFinite(av), bOk = bv != null && isFinite(bv);
      if(aOk !== bOk) return aOk ? -1 : 1;
      if(aOk && av !== bv) return bv - av;
      return a.nameEn.localeCompare(b.nameEn, undefined, { numeric: true });
    });
    const temps = d.zones.map(z => z.tempC).filter(v => v != null && isFinite(v));
    const co2s = d.zones.map(z => z.co2).filter(v => v != null && isFinite(v));
    const siteMean = temps.length ? temps.reduce((n, v) => n + v, 0) / temps.length : null;
    const co2Mean = co2s.length ? co2s.reduce((n, v) => n + v, 0) / co2s.length : null;
    const zn = z => ar ? (z.nameAr || z.nameEn) : z.nameEn;
    const roomsOn = showingRooms(s);
    const roomList = roomsOn ? (d.rooms || []) : [];
    const rankRows = rank.length ? rank.map((z, i) =>
      `<button class="hmrank selrow" data-on="${s.hmSel===z.nameEn}" data-act="hmSel" data-v="${esc(z.nameEn)}">
        <span class="tMonoS cT3">${i+1}</span><span class="grow taS">${esc(zn(z))}</span>
        <span class="hmrbar"><span style="width:${heatBar(z, mode, zones).toFixed(0)}%;background:${heatCell(mode, heatValue(z, mode, zones), mode==='occ'?occOf(z, zones).ratio:null, zones)}"></span></span>
        <span class="tMonoS">${esc(heatText(z, mode, zones))}</span></button>`).join('')
      : `<p class="alempty">${esc(E.t('hmNone'))}</p>`;
    const openLevels = s.hmOpen || {};
    const groups = roomGroups(roomList, s);
    const pickedId = s.dock && s.dock.level && s.dock.level !== 'ALL' ? s.dock.level : '';
    const roomRows = roomList.length ? (groups.length ? groups.map(g => {
      const on = !!openLevels[g.key];
      const here = !!(pickedId && g.key === pickedId);
      const head = `<button class="hmlevel" data-act="hmLevel" data-v="${esc(g.key)}" data-on="${here}" aria-expanded="${on}"${here ? ' aria-current="true"' : ''}>
        <span aria-hidden="true">${on ? '▾' : '▸'}</span>
        <span class="grow taS">${esc(g.name || E.t('hmNoLevel'))}</span>
        ${here ? `<span class="hmhere">${esc(E.t('hmFloorOn'))}</span>` : ''}
        <span class="tMonoS cT3">${g.rooms.length}</span></button>`;
      if(!on) return head;
      /* min-height keeps this spacer from shrinking, which pulled the next level up through the rows. */
      const h = g.rooms.length * 32;
      return head + `<div class="hmwin" data-level="${esc(g.key)}" style="height:${h}px;min-height:${h}px"></div>`;
    }).join('') : `<p class="alempty">${esc(E.t('hmNoRoomsFloor'))}</p>`) : `<p class="alempty">${esc(E.t('hmNoRooms'))}</p>`;
    const tglRow = (lbl, key, on) =>
      `<div class="hmtgl"><span class="grow">${esc(lbl)}</span>
        <button class="seg" data-on="${on}" data-act="hmLayer" data-v="${key}">${esc(on?E.t('onW'):E.t('offW'))}</button></div>`;
    const roomSel = (d.rooms || []).find(r => r.guid === s.hmSel);
    const sel = zones.find(z => z.nameEn === s.hmSel);
    const roomShaped = roomSel ? { ...roomSel, nameEn: roomSel.name, bimId: roomSel.guid, gid: roomSel.guid } : null;
    const selBody = roomShaped
      ? `<div class="aprow"><dt>${esc(roomShaped.name)}</dt><dd>${esc(heatText(roomShaped, mode, zones))}</dd></div>
         <div class="aprow"><dt>${esc(E.t('hmRoomLevel'))}</dt><dd>${esc((toolbarFloor(roomSel.level) || {}).name || roomSel.level || E.t('hmNoLevel'))}</dd></div>`
      : sel
      ? `<div class="aprow"><dt>${esc(zn(sel))}</dt><dd>${esc(heatText(sel, mode, zones))}</dd></div>`
      : `<p class="alempty">${esc(E.t(roomsOn ? 'hmRoomPick' : 'hmSelectedEmpty'))}</p>`;
    const specNow = heatSpec(mode);
    const energySpan = (specNow && specNow.window) || (s.hmRange === 'week' || s.hmRange === 'month' ? s.hmRange : 'today');
    const cap = mode === 'occ' ? E.t('hmRankPeopleCap') : mode === 'comfort' ? E.t('hmRankComfortCap') : mode === 'hum' ? E.t('hmRankOccCap') : mode === 'energy' ? (energySpan === 'hour' ? E.t('hmRankEnergyHour') : energySpan === 'week' ? E.t('hmRankEnergyWeek') : energySpan === 'month' ? E.t('hmRankEnergyMonth') : E.t('hmRankEnergyCap')) : E.t('hmRankTempCap');
    const listSwitch = heatPanelMode() === 'both'
      ? `<span class="row gap2">${['sensors','rooms'].map(v => `<button class="hmseg" data-on="${(v==='rooms')===roomsOn}" data-act="hmList" data-v="${v}">${esc(E.t(v==='rooms'?'hmListRooms':'hmListSensors'))}</button>`).join('')}</span>`
      : '';
    const unit = mode === 'occ' ? '' : mode === 'comfort' ? E.t('hmUnitDt') : mode === 'hum' ? E.t('hmUnitPpl') : mode === 'energy' ? E.t('hmUnitKwh') : E.t('hmUnitTemp');
    const mseg = (lbl, on, v) => `<button class="hmseg" data-on="${on}" data-act="hmMode" data-v="${v}">${esc(lbl)}</button>`;
    const fseg = (lbl, on, v) => `<button class="hmfloor" data-on="${on}" data-act="hmFloor" data-v="${esc(v)}">${esc(lbl)}</button>`;
    const realFloors = (d.floors || []).filter(f => f && f !== 'All');
    const floorBar = realFloors.length > 1
      ? `<span class="row gap4 msA">${['All'].concat(realFloors).map(f => fseg(f==='All'?E.t('fltAll'):f, s.hmFloor===f, f)).join('')}</span>`
      : '';
    const kwhs = [...new Map((d.zones || []).filter(z => z.kwh != null && isFinite(z.kwh))
      .map(z => [z.kwhId || z, z.kwh])).values()];
    const siteKwh = kwhs.length ? kwhs.reduce((n, v) => n + v, 0) : ((E.data.metrics || {}).energyTodayKwh);
    const energyArgs = { t: (E.data.basis && E.data.basis.asOf) || '—', kwh: siteKwh == null ? '—' : fmt(siteKwh, 0) };
    const energyKey = energySpan === 'hour' ? 'hmEnergyHourFoot' : energySpan === 'week' ? 'hmEnergyWeekFoot' : energySpan === 'month' ? 'hmEnergyMonthFoot' : 'hmEnergyFoot';
    const foot = mode === 'occ'
      ? E.t('hmLegendOcc')
      : mode === 'comfort'
      ? E.t('hmCo2Foot', { m: co2Mean == null ? '—' : Math.round(co2Mean) })
      : mode === 'hum' ? E.t('hmOccFoot')
      : mode === 'energy'
      ? E.t(energyKey, energyArgs)
      : E.t('hmTempFoot', { m: siteMean == null ? '—' : fmt(siteMean, 1) });
    const enabled = window.EKO_HEAT_SPEC ? EKO_HEAT_SPEC.measures().filter(m => m.on !== false) : null;
    const modeBar = enabled && enabled.length
      ? enabled.map(m => mseg(E.t(HEAT_BTN[m.id] || m.id), mode === m.id, m.id)).join('')
      : `${mseg(E.t('hmTemp'), mode==='temp', 'temp')}${mseg(E.t('hmComfort'), mode==='comfort', 'comfort')}${mseg(E.t('hmOcc'), mode==='hum', 'hum')}${mseg(E.t('hmPeople'), mode==='occ', 'occ')}`;
    return C().modShell(E, E.t('subHeat'), '', '',
      `<div class="hmwrap"><div class="row gap8">
        <span class="row gap2">${modeBar}</span>
        ${floorBar}</div>
      <div class="alcard"${C().kpiAttrs('widget.heat.ranking')}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t(roomsOn ? 'hmRooms' : 'hmRanking'))}</span>
        ${listSwitch}<span class="alcardm">${esc(cap)}</span></div>
        <div class="col${roomsOn ? ' hmrooms' : ''}">${roomsOn ? roomRows : rankRows}</div>
        ${roomsOn ? '' : `<div class="alfoot">${esc(E.t('hmRankFoot'))}</div>`}</div>
      <div class="hmtgl"><span class="grow">${esc(mode==='temp'?E.t('hmOutlineAbove'):E.t('hmOutlineBeyond'))} <span class="cT3">${esc(unit)}</span></span>
        <button class="seg" data-on="${s.hmOutline}" data-act="hmOutline">${esc(s.hmOutline?E.t('onW'):E.t('offW'))}</button></div>
      <div class="alcard"${C().kpiAttrs('widget.heat.layers')}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('hmLayers'))}</span></div>
        ${tglRow(E.t('hmSensors'),'sensors',s.hmLayers.sensors)}
        ${tglRow(E.t('hmLabels'),'labels',s.hmLayers.labels)}
        ${tglRow(E.t('hmValues'),'values',s.hmLayers.values)}</div>
      <div class="alcard"${C().kpiAttrs('widget.heat.details')}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('hmSelected'))}</span></div>${selBody}</div>
      <div class="alfoot">${esc(foot)}</div></div>`);
  }

  /* Open levels are a spacer. This writes the rows that intersect the scrollport, and nothing else. */
  function fillHeatRooms(E){
    if(!E || !showingRooms(E.state)) return;
    const boxes = document.querySelectorAll('.hmwin');
    if(!boxes.length) return;
    const d = E.data.heat || {}, s = E.state, mode = heatMode(s);
    const zones = heatZones(d, s, mode);
    const groups = new Map(roomGroups(d.rooms || [], s).map(g => [g.key, g.rooms]));
    const rowH = 32;
    boxes.forEach(win => {
      const scroller = win.closest('.hmrooms');
      const rooms = groups.get(win.dataset.level || '') || [];
      const n = rooms.length;
      if(!scroller || !n){ win.innerHTML = ''; return; }
      const viewH = scroller.clientHeight || 520;
      const winTop = win.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      const rel = scroller.scrollTop - winTop;
      const from = Math.max(0, Math.floor(rel / rowH) - 6);
      const to = Math.min(n, Math.ceil((rel + viewH) / rowH) + 6);
      const slice = rooms.slice(from, to);
      const sig = mode + ':' + (s.hmSel || '') + ':' + from + ':' + to + ':' + slice.map(r => heatText(r, mode, zones)).join(',');
      if(win.dataset.sig === sig) return;
      win.dataset.sig = sig;
      win.innerHTML = slice.map((r, i) => {
        const shaped = { ...r, nameEn: r.name, bimId: r.guid, gid: r.guid };
        const band = zones.length ? zones : [shaped];
        return `<button class="hmrank hmroom" style="top:${(from + i) * rowH}px" data-on="${s.hmSel===r.guid}" data-act="hmSel" data-v="${esc(r.guid)}">
          <span class="grow taS">${esc(r.name)}</span>
          <span class="hmrbar"><span style="width:${heatBar(shaped, mode, band).toFixed(0)}%;background:${heatCell(mode, heatValue(shaped, mode, band), mode==='occ'?occOf(shaped, band).ratio:null, band)}"></span></span>
          <span class="tMonoS">${esc(heatText(shaped, mode, band))}</span></button>`;
      }).join('');
    });
  }

  function heatOverlay(E, pinFn){
    const d = E.data.heat, s = E.state;
    const playbackId = 'widget.heat.playback', setup = window.INJECTED_PROJECT_CONFIG?.dashboard;
    const playback = !setup?.hiddenKpis?.includes(playbackId);
    const playbackName = playback && setup?.kpiNames?.[playbackId];
    const mode = heatMode(s);
    const zones = heatZones(d, s, mode);
    const tiles = zones.flatMap(z => {
      const label = heatText(z, mode, zones);
      const out = s.hmOutline && heatOver(z, mode);
      const ids = (z.bimIds && z.bimIds.length) ? z.bimIds : (z.bimId ? [z.bimId] : [null]);
      const pinIds = z.sample && ids.length > 1 ? ids.slice(0, 1) : ids;
      const showDot = !!s.hmLayers.sensors;
      const showLabel = !!s.hmLayers.labels;
      const showValue = !!s.hmLayers.values;
      /* The left speck is the sensor. It stays on the card when the name or
         the value is hidden. With neither, the card is that dot alone. */
      if (!showDot && !showLabel && !showValue) return '';
      return pinIds.map((bimId, i) => {
        const key = 'hm:' + z.nameEn + ':' + i;
        const pin = bimId
          ? (pinFn ? pinFn(bimId, key) : `data-bimid="${esc(bimId)}" data-key="${esc(key)}"`)
          : `style="left:${z.rect[0]}%;top:${z.rect[1]}%;width:${Math.max(z.rect[2], 14)}%;height:auto;min-height:72px"`;
        const tone = heatCell(mode, heatValue(z, mode, zones), mode==='occ' ? occOf(z, zones).ratio : null, zones);
        const onlyDot = showDot && !showLabel && !showValue && !!bimId;
        return `<button class="hmzone${bimId ? ' hmzone3d' : ''}${onlyDot ? ' hmdotonly' : ''}" data-on="${s.hmSel===z.nameEn || s.hmSel===bimId}" data-out="${out}" data-act="hmSel" data-v="${esc(z.nameEn)}" ${pin}>
        ${showDot?`<span class="hmdot" style="background:${tone}"></span>`:''}
        ${showLabel?`<span class="hmzn">${esc(E.lang==='ar'?(z.nameAr||z.nameEn):z.nameEn)}</span>`:''}
        ${showValue?`<span class="hmzv">${esc(label)}</span>`:''}</button>`;
      });
    }).join('');
    const legendSpec = heatSpec(mode);
    const legend = mode === 'occ' ? E.t('hmLegendOcc')
      : legendSpec && legendSpec.method === 'rank' ? (mode === 'comfort' ? E.t('hmUnitDt') : mode === 'hum' ? E.t('hmUnitPpl') : mode === 'energy' ? E.t('hmUnitKwh') : E.t('hmUnitTemp'))
      : legendSpec && !stockVisual(legendSpec) ? (legendSpec.low + ' – ' + legendSpec.high + ' ' + (mode === 'comfort' ? E.t('hmUnitDt') : mode === 'hum' ? E.t('hmUnitPpl') : mode === 'energy' ? E.t('hmUnitKwh') : E.t('hmUnitTemp')))
      : mode === 'comfort' ? E.t('hmLegend') : mode === 'hum' ? E.t('hmLegendHum') : mode === 'energy' ? E.t('hmUnitKwh') : E.t('hmLegendTemp');
    const stillOn = ((window.INJECTED_PROJECT_CONFIG || {}).heatmap || {}).stillRooms !== false;
    const locked = legendSpec && (legendSpec.window === 'hour' || legendSpec.window === 'today' || legendSpec.window === 'week' || legendSpec.window === 'month');
    const range = s.hmRange === 'week' || s.hmRange === 'month' ? s.hmRange : 'today';
    const rangeLabel = locked
      ? (legendSpec.window === 'hour' ? E.t('hmWinHour') : legendSpec.window === 'week' ? E.t('rangeWeekly') : legendSpec.window === 'month' ? E.t('rangeMonthly') : E.t('rangeToday'))
      : range === 'week' ? E.t('rangeWeekly') : range === 'month' ? E.t('rangeMonthly') : E.t('tlLive');
    /* A cached projection already placed these cards. Stamp data-proj now so
       a dashboard refresh does not hide them for a frame (that blink reads
       as flicker). The blur is left off: sampling the 3D canvas shimmers. */
    const projected = tiles.indexOf('left:') !== -1;
    /* client, 3 Dec (the reference's K37g bar on the Heat map): the measure is picked in a menu at the start of the bar (Temperature,
       Occupancy and the others the project turns on), the same state as the panel's tabs; then the legend, the range, play and the step */
    const unitOfMode = m => m === 'occ' ? '' : m === 'comfort' ? E.t('hmUnitDt') : m === 'hum' ? E.t('hmUnitPpl') : m === 'energy' ? E.t('hmUnitKwh') : E.t('hmUnitTemp');
    const measures = (window.EKO_HEAT_SPEC ? EKO_HEAT_SPEC.measures().filter(m => m.on !== false) : []).map(m => m.id);
    const measureIds = measures.length ? measures : ['temp', 'comfort', 'hum', 'occ'];
    const nameOfMode = m => E.t(HEAT_BTN[m] || m);
    const paramMenu = `<span class="tlrng hmpar"><button type="button" class="tlrsel" data-act="hmParamMenu" aria-haspopup="menu" aria-expanded="${!!s.hmParamMenu}" aria-label="${esc(E.t('tlMetricA', { m: nameOfMode(mode) }))}"><span>${esc(nameOfMode(mode))}</span>${unitOfMode(mode) ? `<span class="tlmu tMonoS">${esc(unitOfMode(mode))}</span>` : ''}${C().icon('chevD', 12, 2)}</button>${s.hmParamMenu ? `<span class="tlmenu" role="menu" aria-label="${esc(E.t('tlMetricA', { m: nameOfMode(mode) }))}">${measureIds.map(id => `<button type="button" role="menuitemradio" class="tlmi" data-act="hmMode" data-v="${esc(id)}" aria-checked="${id === mode}"><span class="tlck" aria-hidden="true">${id === mode ? C().icon('check', 14) : ''}</span><span class="grow">${esc(nameOfMode(id))}</span>${unitOfMode(id) ? `<span class="tlmu tMonoS">${esc(unitOfMode(id))}</span>` : ''}</button>`).join('')}</span>` : ''}</span>`;
    /* ---- the bar (client, 3 Dec; the reference's K37g on the Heat map): collapse, the measure, the range, play, the curve of the picked
       measure over the window (its steps, its ticks where a room left its band), the time and LIVE; a caption row under it ---- */
    const SE = playback && !locked ? window.EKO_HEAT?.series?.(zones) : null;
    const pts = SE ? SE.pts : [], nPts = pts.length;
    const okPts = pts.map((p, i) => ({ i, v: p.v })).filter(p => p.v != null);
    const lo = okPts.length ? Math.min(...okPts.map(p => p.v)) : 0, hi = okPts.length ? Math.max(...okPts.map(p => p.v)) : 1, span = (hi - lo) || 1;
    const xOf = i => nPts > 1 ? i / (nPts - 1) * 100 : 100, W = 480, TH = 22;
    let path = '', pen = false;
    pts.forEach((p, i) => { if(p.v == null){ pen = false; return; } path += (pen ? 'L' : 'M') + (xOf(i) / 100 * W).toFixed(1) + ',' + (TH - 2 - (p.v - lo) / span * (TH - 5)).toFixed(1); pen = true; });
    const liveNow = s.hmRange === 'live';
    const at = liveNow ? nPts - 1 : (s.hmStep == null ? -1 : s.hmStep);
    const labelIdx = []; if(nPts){ const want = Math.min(4, nPts); for(let k = 0; k < want; k++){ const i = want === 1 ? 0 : Math.round(k * (nPts - 1) / (want - 1)); if(labelIdx.indexOf(i) < 0 && i > 0 && i < nPts - 1) labelIdx.push(i); } }
    const axisHtml = `<span class="tlaxis hmaxis" aria-hidden="true">${labelIdx.map(i => `<i style="left:${xOf(i).toFixed(1)}%">${esc(pts[i].label)}</i>`).join('')}</span>`;
    const ticksHtml = (SE ? SE.ticks : []).map(i => { const names = pts[i].out.join(', ');
      return `<i class="hmtick" style="left:${xOf(i).toFixed(1)}%" data-tip="${esc(E.t('hmTickTip', { t: pts[i].label, r: names }))}"></i>`; }).join('');
    const seekHtml = !liveNow && nPts > 1 ? `<input type="range" min="0" max="${nPts - 1}" step="1" value="${at < 0 ? nPts - 1 : at}" data-chg="hmSeek" aria-label="${esc(E.t('history'))}">` : '';
    const dotHtml = at >= 0 && nPts ? `<i class="hmdot" style="left:${xOf(at).toFixed(1)}%"></i>` : '';
    const fillHtml = at >= 0 && nPts ? `<i class="hmfill" style="width:${xOf(at).toFixed(1)}%"></i>` : '';
    const nowTx = liveNow ? E.hhmmAgo(0) : (s.hmStepLabel || (at >= 0 && pts[at] ? pts[at].label : E.t('hmWhole')));
    const liveTx = E.state.offline ? E.t('liveOffline') : E.state.degraded ? E.t('liveDegraded') : E.t('segLive');
    const playBtn = `<button type="button" class="iconbtn icon26 hmplaybtn" data-act="hmPlay" data-on="${!!s.hmPlay}" aria-label="${esc(E.t(s.hmPlay ? 'pauseW' : 'playW'))}">${C().icon(s.hmPlay ? 'pause' : 'play', 13, 2)}</button>`;
    const curve = `<span class="hmcurve">${path ? `<svg viewBox="0 0 ${W} ${TH}" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" fill="none" stroke="var(--acc)" stroke-width="1.2" opacity=".85"/></svg>` : ''}
        ${ticksHtml}<span class="hmline"></span>${fillHtml}${dotHtml}${axisHtml}${seekHtml}</span>`;
    const SCw = legendSpec && legendSpec.method === 'scale' && mode !== 'occ' ? legendSpec : null;
    const legendHtml = mode === 'occ'
      ? `<span class="hmocc">${[['hmOccLow', '#3b82f6'], ['hmOccNormal', '#22c55e'], ['hmOccHigh', '#eab308'], ['hmOccCritical', '#ef4444']].map(([k, c]) => `<span><i style="background:${c}"></i>${esc(E.t(k))}</span>`).join('')}</span>`
      : `<span class="tMonoS cT3">${esc(legend)}</span><span class="hmgrad" data-mode="${mode}"${heatGrad(legendSpec)}></span>`;
    const allFloors = !s.hmFloor || s.hmFloor === 'All';
    const curveTx = !okPts.length ? E.t('hmNoCurve') : mode === 'occ' ? E.t('hmCurveOcc') : allFloors ? E.t('hmCurveAll') : E.t('hmCurve', { f: s.hmFloor });
    const nTick = SE ? SE.ticks.length : 0;
    const tickTx = SCw && okPts.length ? (nTick ? E.t('hmTicks', { n: nTick }) : E.t('hmTicks0')) : '';
    const bandTx = SCw ? E.t('hmBand', { a: SCw.low, b: SCw.high }) : '';
    const caption = `<div class="hmcap">${playbackName ? `<span>${esc(playbackName)}</span>` : ''}${legendHtml}${bandTx ? `<span>${esc(bandTx)}</span>` : ''}${playback && !locked ? `<span>${esc(curveTx)}</span>` : ''}${tickTx ? `<span>${esc(tickTx)}</span>` : ''}
        ${mode === 'occ' ? `<button class="chip" data-on="${stillOn}" data-act="hmStill">${esc(E.t(stillOn ? 'hmStillRooms' : 'hmAllWalk'))}</button>` : ''}</div>`;
    const minBtn = `<button type="button" class="iconbtn icon26 hmminbtn" data-act="hmBarMin" aria-expanded="${!s.hmMin}" aria-label="${esc(E.t(s.hmMin ? 'hmBarShow' : 'hmBarHide'))}" data-tip="${esc(E.t(s.hmMin ? 'hmBarShow' : 'hmBarHide'))}">${C().icon(s.hmMin ? 'chevU' : 'chevD', 13, 2)}</button>`;
    if(playback && s.hmMin) return `<div class="hmlayer"${projected ? ' data-proj="1"' : ''}>${tiles}</div>
      <div class="heatbar mzglass hmk" data-min="1" role="group" aria-label="${esc(playbackName || E.t('hmPlayback'))}">${minBtn}<span class="tMonoS hmnow">${esc(nowTx)}</span>${caption}</div>`;
    return `<div class="hmlayer"${projected ? ' data-proj="1"' : ''}>${tiles}</div>
      <div class="heatbar mzglass hmk" data-min="0"${playback ? ` role="group" aria-label="${esc(playbackName || E.t('hmPlayback'))}"` : ''}>
        <div class="hmrow">${playback ? minBtn : ''}${paramMenu}${playback ? C().medicalTimeControls(E, locked ? rangeLabel : '') : ''}${playback && !locked ? `${playBtn}${curve}
          <span class="tMonoS hmnow${liveNow ? ' hmnowlive' : ''}">${esc(nowTx)}</span>
          <button type="button" class="seg hmlivebtn" data-act="hmRange" data-v="live" data-on="${liveNow}" data-stale="${E.state.offline ? 1 : 0}"><span class="livedot"></span>${esc(liveTx)}</button>` : ''}</div>
        ${caption}
      </div>`;
  }

  function redrawEvidence(E){
    if(!lastEvidence) return;
    const win = evidenceWindow(lastEvidence, E);
    const box = document.querySelector('.pwarea[data-pg="anom"] .anch39');
    if(!box) return;
    E.state.anomFrom = win.from;
    E.state.anomTo = win.to;
    E.state.anomWinRange = E.state.anomRange || '24h';
    const view = evidenceSlice(lastEvidence, win.from, win.to);
    const svg = box.querySelector('svg');
    if(svg) svg.innerHTML = evidenceMarks(view);
    const axis = box.parentElement.querySelector('.chx39');
    if(axis){
      const labs = view.labels;
      const spans = axis.children;
      if(spans.length !== labs.length){
        axis.style.gridTemplateColumns = `repeat(${Math.max(labs.length, 1)},minmax(0,1fr))`;
        axis.innerHTML = labs.map(t2 => `<span>${esc(t2)}</span>`).join('');
      } else {
        labs.forEach((t2, i) => { if(spans[i].textContent !== t2) spans[i].textContent = t2; });
      }
    }
    const yLabs = box.querySelectorAll('.chy39 span');
    evidenceTicks(view).forEach((v, i) => { if(yLabs[i]) yLabs[i].textContent = String(v); });
    const fill = document.querySelector('.pwarea[data-pg="anom"] .anomfill');
    if(fill && win.n > 1){
      fill.style.left = (win.from / (win.n - 1) * 100).toFixed(2) + '%';
      fill.style.right = (100 - win.to / (win.n - 1) * 100).toFixed(2) + '%';
    }
  }

  return { kpiTile, systemsSummary, systemsPanel, benchPage, anomPage, anomParts, anomMeters, fcstPage, redrawEvidence,
           waterPage, waterParts, gasPage, gasParts, spacesSummary, assetsSummary, modRowsPanel,
           heatMode, heatZonesForMode, heatPanel, heatOverlay, fillHeatRooms, widget, configuredWidget, heroTile, chrome, sysPage, lockedSummary, fcstFit, fcstFitTiles };
})();
