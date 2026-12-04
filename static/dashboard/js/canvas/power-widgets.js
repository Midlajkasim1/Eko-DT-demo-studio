/* ============================================================================
   K38a: THE PILOT PAGE of the widget canvas: the medical site's Energy,
   Consumption page (pageId power). The page's cards become widgets, one widget
   per card the page shows today, with the same content and data: each widget
   draws its card from the page's own renderer (EKO_C.powerParts, the parts of
   powerPage in js/components/widgets.js). The extra widgets in the library come
   from data the medical site already shows elsewhere: the Energy landing's
   cards (EKO_C.energyParts), baseline versus actual (js/components/bva.js) and
   the meter status (js/components/meters.js). Nothing here invents a figure.
   On Marsa the same page keeps its fixed layout: `sites` below names the
   medical site alone (the route is in js/pages/archetypes.js, powerPage).
   A widget: { id, kind, title, desc, cat, roles, size, min, max, variants,
   source, since, when, render(E, size), mount(E, el) }; the contract is in
   docs/specs/canvas/canvas-spec.md, section 5.
   ============================================================================ */
(function(){
  'use strict';
  const K = window.EKO_CANVAS; if(!K) return;
  const C = () => window.EKO_C;
  const esc = s => C().esc(s), fmt = (v, d) => C().fmt(v, d);
  /* the page's parts once per drawing pass (every widget of the pass reads the same parts) */
  let memo = null;
  const parts = E => { if(!memo){ memo = { P: C().powerParts(E), G: C().energyParts ? C().energyParts(E) : null };   /* Studio: no energyParts yet, its two widgets stay out */ Promise.resolve().then(() => { memo = null; }); } return memo; };
  const money = E => !window.EKO_PERSONA || window.EKO_PERSONA.money(E);
  const up = (E, s) => E.lang === 'ar' ? s : String(s).toUpperCase();   /* the page's tile labels are set in capitals in English */
  /* a tile in the page's own tile markup (hero in powerParts), for the two library tiles */
  const tile = (E, id, lbl, val, unit, cap) => `<div class="pwtile"${C().kpiAttrs(id)}><div class="pwth"><span class="ovklbl">${esc(lbl)}</span>${C().ctl(E, lbl, cap)}</div>
        <div class="ovkval"><span class="ovknum">${esc(val)}</span><span class="ovkunit">${esc(unit)}</span></div>
        <span class="ovkcap">${esc(cap)}</span></div>`;
  /* the board share at its large size: the legend also states each board's load (the figures of the Distribution boards card) */
  const shareLarge = (E, P) => P.share.replace(/<div class="dnleg">[^]*<\/div><\/article>$/, () => `<div class="dnleg">${P.boards.map(b =>
    `<span class="dnlegit"><i style="background:${b.hue}"></i>${esc(b.name)} <span class="tMonoS cT3">${esc(E.t('cv.kw', { v: fmt(b.kw) }))} · ${b.pct}%</span></span>`).join('')}</div></article>`);
  /* K38c (CV-04): the minimums hold the content (a tile of 4 rows shows its label, figure, caption and small chart; a card of 5 rows its
     chart), the maximums stop a resize running away while the page scrolls under it */
  const T = { w: 2, h: 4 }, TMAX = { w: 12, h: 6 }, CMIN = { w: 3, h: 5 }, WMIN = { w: 4, h: 5 }, CMAX = { w: 12, h: 10 };
  /* K38c review #1: the two charts over the day keep half the canvas at least (6 of 12 columns, 3 of 6): narrower, the legend took two
     lines, the plot shrank to a strip and the axis words met */
  const CHART = { w: 6, h: 5 };
  /* K38c (CV-11): a card from another page is named on the canvas in the page's own case (its title in capitals in English, as the
     Consumption cards are), with the words the library uses */
  const caps = (E, html) => E.lang === 'ar' ? html : html.replace(/(<span class="alcardt">)([^<]*)(<\/span>)/, (m, a, t, b) => a + t.toUpperCase().replace(/\bKPIS\b/g, 'KPIs') + b);
  /* K38c (CV-23): no paragraphs on a card: the explanation moves into the card's info button (EKO_TIP.info) */
  function infoOut(E, html, sel, key){
    const tp = document.createElement('template'); tp.innerHTML = html; const root = tp.content.firstElementChild; if(!root) return html;
    const ps = [...root.querySelectorAll(sel)], text = ps.map(p => p.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
    const head = root.querySelector('.pwwh, .alcardh'), btn = window.EKO_TIP && window.EKO_TIP.info ? window.EKO_TIP.info(text, key, E.t('k6.info')) : '';
    if(!btn) return tp.innerHTML;   /* Studio: no info button here, so the explanation stays on the card */
    ps.forEach(p => p.remove());
    if(head && btn){ const t2 = document.createElement('template'); t2.innerHTML = btn; const title = head.querySelector('.alcardt'); if(title) title.after(t2.content); else head.prepend(t2.content); }
    return tp.innerHTML;
  }
  /* each energy saving action: its explanation into an info button beside its name */
  function optInfo(E, html){
    const tp = document.createElement('template'); tp.innerHTML = html;
    tp.content.querySelectorAll('.optcard2').forEach((c, k) => { const p = c.querySelector('.opttip'); if(!p) return; const tx = p.textContent.trim(); p.remove();
      const n = c.querySelector('.optname'); if(n && window.EKO_TIP && window.EKO_TIP.info){ const t2 = document.createElement('template'); t2.innerHTML = window.EKO_TIP.info(tx, 'cvopt' + k, E.t('k6.info')); n.after(t2.content); } });
    return tp.innerHTML;
  }
  const TV = { s: 2, l: 5 }, CV = { s: 3, l: 9 };
  const main = 'cv.src.main';
  const widgets = [
    /* the five tiles the page shows today (js/components/widgets.js, powerParts: tiles) */
    { id: 'cur', setupId: 'pwCurrentCons', setupGroup: 'tiles', kind: 'tile', cat: 'kpi', title: 'cv.w.cur.t', desc: 'cv.w.cur.d', source: main, size: { w: 3, h: 4 }, min: T, max: TMAX, variants: TV, render: E => parts(E).P.tiles[0] },
    { id: 'mtd', setupId: 'pwMtd', setupGroup: 'tiles', kind: 'tile', cat: 'kpi', title: 'cv.w.mtd.t', desc: 'cv.w.mtd.d', source: main, size: { w: 3, h: 4 }, min: T, max: TMAX, variants: TV, render: E => parts(E).P.tiles[1] },
    { id: 'prev', setupId: 'pwPrevMonth', setupGroup: 'tiles', kind: 'tile', cat: 'kpi', title: 'cv.w.prev.t', desc: 'cv.w.prev.d', source: main, size: { w: 2, h: 4 }, min: T, max: TMAX, variants: TV, render: E => parts(E).P.tiles[2] },
    { id: 'carbon', setupId: 'pwCarbon', setupGroup: 'tiles', kind: 'tile', cat: 'kpi', title: 'cv.w.carbon.t', desc: 'cv.w.carbon.d', source: E => E.t('cv.src.carbon', { id: (E.data.basis || {}).co2FactorId || '' }), size: { w: 2, h: 4 }, min: T, max: TMAX, variants: TV, render: E => parts(E).P.tiles[3] },
    { id: 'peak', setupId: 'pwPeak', setupGroup: 'tiles', kind: 'tile', cat: 'kpi', title: 'cv.w.peak.t', desc: 'cv.w.peak.d', source: main, size: { w: 2, h: 4 }, min: T, max: TMAX, variants: TV, render: E => parts(E).P.tiles[4] },
    /* the four cards the page shows today (powerParts: share, entrend, db, peak) */
    { id: 'share', setupId: 'widget.power.share', setupGroup: 'charts', kind: 'card', cat: 'chart', title: 'cv.w.share.t', desc: 'cv.w.share.d', source: 'cv.src.boards', size: { w: 4, h: 5 }, min: CMIN, max: CMAX, variants: CV, render: (E, size) => size === 'l' ? shareLarge(E, parts(E).P) : parts(E).P.share },
    { id: 'trend', setupId: 'widget.power.trend', setupGroup: 'charts', kind: 'card', cat: 'chart', title: 'cv.w.trend.t', desc: 'cv.w.trend.d', source: main, size: { w: 8, h: 5 }, min: CHART, max: CMAX, variants: CV, render: E => parts(E).P.entrend },
    { id: 'boards', setupId: 'widget.power.boards', setupGroup: 'charts', kind: 'card', cat: 'list', title: 'cv.w.boards.t', desc: 'cv.w.boards.d', source: 'cv.src.boards', size: { w: 4, h: 5 }, min: CMIN, max: CMAX, variants: CV, render: E => parts(E).P.db },
    { id: 'peaktrend', setupId: 'widget.power.peak', setupGroup: 'charts', kind: 'card', cat: 'chart', title: 'cv.w.peaktrend.t', desc: 'cv.w.peaktrend.d', source: main, size: { w: 8, h: 5 }, min: CHART, max: CMAX, variants: CV, when: E => !!parts(E).P.peak, render: E => parts(E).P.peak },
    /* the library's extra widgets, from data the site already has */
    { id: 'bva', setupId: 'widget.power.baseline', setupGroup: 'mv', kind: 'card', cat: 'chart', title: 'cv.w.bva.t', desc: 'cv.w.bva.d', source: 'cv.src.bva', size: { w: 8, h: 12 }, min: WMIN, max: { w: 12, h: 14 }, variants: CV,
      when: E => !!(window.EKO_BVA && (E.data.power || {}).bva), render: E => infoOut(E, caps(E, window.EKO_BVA.card(E, 'widget.power.baseline')), 'p.bvacap:not(.bvagapcap):not(.bvaexcess)', 'cvbva'), mount: E => window.EKO_BVA.mount(E) },   /* its chart is drawn in pixels by js/components/bva.js */
    { id: 'meters', setupId: 'widget.power.meters', setupGroup: 'mv', kind: 'card', cat: 'list', title: 'cv.w.meters.t', desc: 'cv.w.meters.d', source: 'cv.src.meters', size: { w: 6, h: 9 }, min: WMIN, max: CMAX, variants: CV,
      when: E => !!(window.EKO_MT && (E.data.meters || []).length), render: E => infoOut(E, caps(E, window.EKO_MT.panel(E, 'widget.power.meters')), 'span.ovkcap', 'cvmeters') },
    { id: 'ewr', setupId: 'waste.risk', kind: 'card', cat: 'save', title: 'cv.w.ewr.t', desc: 'cv.w.ewr.d', source: 'cv.src.opt', size: { w: 4, h: 5 }, min: CMIN, max: CMAX, variants: CV,
      when: E => !!C().energyParts && !!((E.data.energyLanding || {}).kpis || []).length, render: E => caps(E, parts(E).G.wr) },
    { id: 'opt', setupId: 'widget.energy.optimization', kind: 'card', cat: 'save', title: 'cv.w.opt.t', desc: 'cv.w.opt.d', source: 'cv.src.opt', size: { w: 8, h: 5 }, min: WMIN, max: CMAX, variants: CV,
      when: E => !!C().energyParts && !!((E.data.energyLanding || {}).kpis || []).length,
      render: E => caps(E, optInfo(E, `<article class="pwwidget cvopt"${C().kpiAttrs('widget.energy.optimization')}><div class="pwwh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('optT'))}</span><span class="alcardm">${esc(E.t('optNote'))}</span></div><div class="optgrid">${parts(E).G.cards}</div></article>`)) },
    { id: 'waste', setupId: 'waste.totalEnergy', kind: 'tile', cat: 'save', title: 'cv.w.waste.t', desc: 'cv.w.waste.d', source: 'cv.src.opt', size: { w: 2, h: 4 }, min: T, max: TMAX, variants: TV,
      when: E => (E.data.energyLanding || {}).wasteTotalKwh != null,
      render: E => { const d = E.data.energyLanding; return tile(E, 'waste.totalEnergy', up(E, E.t('cv.w.waste.t')), fmt(d.wasteTotalKwh, 0), 'kWh', E.t('cv.w.waste.cap', { n: (d.kpis || []).length })); } },
    /* money: the executive, the managers and the facility manager alone (CLAUDE.md, Money); the same figure as the Energy landing's waste total in AED */
    { id: 'wastecost', setupId: 'waste.totalCost', kind: 'tile', cat: 'save', title: 'cv.w.wastecost.t', desc: 'cv.w.wastecost.d', roles: ['executive', 'manager'], money: true, size: { w: 2, h: 4 }, min: T, max: TMAX, variants: TV,
      source: E => E.t('cv.src.cost', { id: (E.data.basis || {}).tariffId || '' }),
      when: E => money(E) && !!C().tariffBasis(E) && (E.data.energyLanding || {}).wasteTotalKwh != null,
      render: E => { const d = E.data.energyLanding, tb = C().tariffBasis(E); return tile(E, 'waste.totalCost', up(E, E.t('cv.w.wastecost.t')), fmt(d.wasteTotalKwh * tb.rate, 0), 'AED', C().kwhBasis(E, d.wasteTotalKwh, tb)); } }
  ];
  const L = rows => rows.map(r => ({ id: r[0], x: r[1], y: r[2], w: r[3], h: r[4] }));
  K.register({
    pageId: 'power', version: 1, cats: ['kpi', 'chart', 'list', 'save'], widgets,
    /* the prebuilt layouts, on 12 columns. '*' is the page as it was before the canvas (five tiles, then the four cards);
       a persona named here opens on its own */
    defaults: {
      /* K38c (CV-07, D-38): every role's default fits one screen at 1280 x 665 without scrolling: a row of five tiles (4 rows) and a
         row of two cards (5 rows). The other cards stay in the library. (CV-21) the executive's default has no Energy Waste & Risk
         card (it is in the library) and keeps the cost tile */
      '*': L([['cur', 0, 0, 3, 4], ['mtd', 3, 0, 3, 4], ['prev', 6, 0, 2, 4], ['carbon', 8, 0, 2, 4], ['peak', 10, 0, 2, 4],
        ['trend', 0, 4, 8, 5], ['share', 8, 4, 4, 5]]),
      engineer: L([['cur', 0, 0, 3, 4], ['peak', 3, 0, 3, 4], ['mtd', 6, 0, 2, 4], ['prev', 8, 0, 2, 4], ['carbon', 10, 0, 2, 4],
        ['peaktrend', 0, 4, 8, 5], ['boards', 8, 4, 4, 5]]),
      executive: L([['mtd', 0, 0, 3, 4], ['prev', 3, 0, 3, 4], ['carbon', 6, 0, 2, 4], ['waste', 8, 0, 2, 4], ['wastecost', 10, 0, 2, 4],
        ['trend', 0, 4, 8, 5], ['share', 8, 4, 4, 5]]),
      fm: L([['cur', 0, 0, 3, 4], ['mtd', 3, 0, 3, 4], ['peak', 6, 0, 2, 4], ['carbon', 8, 0, 2, 4], ['wastecost', 10, 0, 2, 4],
        ['trend', 0, 4, 8, 5], ['boards', 8, 4, 4, 5]])
    },
    /* the page's own head (powerPage: the title and its caption; the Model view button) */
    head: E => `<span class="alcardt pgtitle">${esc(E.t('pwTitle'))}</span>
          <span class="alcardm"> ${esc(E.t('pwSub'))}</span>`,
    actions: E => `<button class="btnG btnSm" data-act="goPage" data-page="power-model" data-sub="power">${esc(E.t('modelView'))}</button>`,
    /* the page's headline, by the frame's own rule (js/shell/frame.js, genericHl: the first three tiles in one sentence) */
    headline: E => { try{ const tp = document.createElement('template'); tp.innerHTML = C().customizeKpis('<div><div class="pwhero">' + parts(E).P.tiles.slice(0, 3).join('') + '</div></div>');
      tp.content.querySelectorAll('.pwtile[hidden]').forEach(tile => tile.remove());
      const h = window.EKO_FRAME.genericHl(E, tp.content.firstElementChild); return h ? window.EKO_OPS.headline(E, h.text, h.tone || 'ok') : ''; }catch(e){ return ''; } }
  });
})();
