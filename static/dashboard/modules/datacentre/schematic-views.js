/* Data Centre plug-in: the Equipment schematic and Single line diagram pages, options beside Schematic (off until they are
   ticked in Dashboard Setup). Both show Anthony's <eko-dc-schematic>: its source is in src/modules/datacentre/schematic-views, built by
   `npm run build:schematic` into schematic-views/. Loaded after module.js, which gives the menu entry and the page.
   The dashboard rebuilds its page on every update, so the drawing is one element that is kept and put back each time:
   its zoom, its selection and an open rack stay as they were. The two pages share it, so a selected unit stays selected
   from one to the other.
   Its figures: in Demo the design values of the site; in Live only FIN's readings, each unit found by its FIN record ID (or
   by the points chosen for it in Data Mapping), never by its name. The drawing only shows; it writes nothing to FIN. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || P.WIDGETS.dcEqSchem) return;
  const { esc, info, subOn } = U;
  const BASE = '/static/dashboard/modules/datacentre/schematic-views/';
  /* page -> its place in the menu, the drawing it shows and its line under the title */
  const PAGES = {
    'dc-eqschem': { sub: 'eqschem', only: 'equipment', text: 'sub', other: 'dc-sld' },
    'dc-sld': { sub: 'sld', only: 'single-line', text: 'subL', other: 'dc-eqschem' }
  };

  [ ['sub', 'Every unit, and how power, cooling and air connect them', 'كل وحدة، وكيف تربطها الطاقة والتبريد والهواء'],
    ['subL', 'How power gets from the utility to the racks and the plant, in symbols', 'كيف تصل الطاقة من الشبكة العامة إلى الخزائن والتجهيزات، بالرموز'],
    ['about', 'Press a unit for its details, or a line for its connection.', 'اضغط على وحدة لعرض تفاصيلها، أو على خط لعرض وصلته.'],
    ['drag', 'Wheel zooms toward the pointer; drag pans.', 'العجلة تكبر نحو المؤشر، والسحب يحرك المخطط.'],
    ['design', 'The figures are the design values of the site, not readings.', 'الأرقام هي قيم تصميم الموقع، وليست قراءات.'],
    ['fin', 'The figures are FIN readings. – means that FIN has no reading for it.', 'الأرقام قراءات من FIN. العلامة – تعني أن FIN لا يملك قراءة لها.'],
    ['units', '{a} of {n} units have FIN readings.', '{a} من {n} وحدة لها قراءات في FIN.']
  ].forEach(([k, en, ar]) => { I.en['dc.sv.' + k] = en; I.ar['dc.sv.' + k] = ar; });

  const mode = ((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {}).mode;
  /* FIN's equipment carries finId; the demo's records do not */
  const finUnits = E => (E.data.assets || []).filter(a => a && a.finId && Array.isArray(a.points));
  /* Demo: design values. Live: FIN only. Live + Demo: FIN once it has equipment, unless the demo is chosen on the switch */
  const onFin = E => mode === 'live' || !E.data.dataCentre || (mode === 'hybrid' && !E.state.dcLvDemo && finUnits(E).length > 0);
  const choice = E => mode !== 'hybrid' || !finUnits(E).length ? '' : `<span class="dcGrow"></span><div class="dcLvSw" role="group" aria-label="${esc(E.t('dc.lv.switch'))}">${[['', 'sLive'], ['1', 'sDemo']].map(([v, k]) =>
    `<button type="button" class="dcTgF" data-act="dcLvDemo" data-v="${v}" aria-pressed="${(E.state.dcLvDemo || '') === v}">${esc(E.t('dc.lv.' + k))}</button>`).join('')}</div>`;
  let covered = null;                                 /* how many units of the drawing FIN has readings for */
  /* the module's info button adds "Demo data." while the demo is loaded, as it is in Live + Demo: not beside FIN readings */
  const tip = (E, lines) => onFin(E) && window.EKO_TIP && window.EKO_TIP.info ? window.EKO_TIP.info(lines.join('\n'), 'dc-sv', E.t('dc.mod')) : info(E, lines, 'dc-sv');
  const page = id => E => `<div class="pwarea dcSv" data-pg="${id}">
    <div class="dcScHead"><h2 class="alcardt pgtitle">${esc(E.navName('datacentre', PAGES[id].sub))}</h2>${
      tip(E, ['about', 'drag', onFin(E) ? 'fin' : 'design'].map(k => E.t('dc.sv.' + k)).concat(onFin(E) && covered ? U.t(E, 'dc.sv.units', covered) : []))}<span class="dcScSub">${esc(E.t('dc.sv.' + PAGES[id].text))}</span>${choice(E)}</div>
    <div class="dcSvHost"></div></div>`;
  P.WIDGETS.dcEqSchem = page('dc-eqschem');
  P.WIDGETS.dcSld = page('dc-sld');

  /* its code is loaded the first time the page is opened */
  function load(){
    if(window.customElements.get('eko-dc-schematic') || document.getElementById('dcSvCode')) return;
    const s = document.createElement('script');
    s.id = 'dcSvCode'; s.src = BASE + 'eko-dc-schematic.js';
    s.onerror = () => s.remove();                     /* the next visit tries again */
    document.head.append(s);
  }

  let view = null, shown = null;                      /* what it shows: 'design', the FIN equipment list it got last, or nothing yet */

  /* ---- FIN readings ---- */
  const refOf = id => String(id || '').replace(/^@/, '').split(' ')[0];
  const KW = { w: .001, kw: 1, mw: 1000 }, SAME = { vdc: 'v' }, odd = new Set();
  /* the reading of a point as the drawing takes it, or null: not reporting, not ok in FIN, or in a unit that cannot be compared */
  function reading(want, p){
    if(!p || p.reporting === false || (p.status && p.status !== 'ok')) return null;
    if(want.kind === 'Bool') return typeof p.bool === 'boolean' ? p.bool : null;
    const text = String(p.currentValue == null ? '' : p.currentValue).trim();
    if(want.kind === 'Str') return !text || /^(—|-+|n\/a)$/i.test(text) ? null : text;
    const n = parseFloat(text.replace(/,/g, ''));
    if(!Number.isFinite(n)) return null;
    const u = s => { const k = String(s || '').trim().toLowerCase(); return SAME[k] || k; }, a = u(want.unit), b = u(p.unit);
    if(a === b || !a || !b) return n;
    if(KW[a] && KW[b]) return n * KW[b] / KW[a];
    if(a === '°c' && b === '°f') return (n - 32) * 5 / 9;
    if(!odd.has(want.point + b)){ odd.add(want.point + b); console.warn(`[schematic] ${want.equipment} ${want.point}: FIN sends ${p.unit}, the drawing needs ${want.unit}; not shown`); }
    return null;
  }
  const lost = () => view.setConnection(false);
  const late = E => { const ms = Date.parse(E.data.equipmentAt); return Number.isFinite(ms) && Date.now() - ms > 5 * 60 * 1000; };   /* as the Live Twin */
  function feed(E){
    if(!view.api) return;                             /* its code is still loading: schematic-ready comes back here */
    if(!onFin(E)){ if(shown !== 'design'){ shown = 'design'; covered = null; view.design(); } return; }
    const list = E.data.assets, off = !(window.DashboardData && window.DashboardData.connected) || late(E);
    if(list === shown){ if(off) lost(); return; }
    const units = finUnits(E);
    if(!units.length){ if(shown === 'design'){ shown = null; view.setValues({}); } if(off && shown) lost(); return; }
    const byUnit = new Map(units.map(a => [refOf(a.finId), a])), byPoint = new Map(), names = new Map(), mapped = new Map();
    units.forEach(a => a.points.forEach(p => { if(p && p.id) byPoint.set(refOf(p.id), p); }));
    ((window.INJECTED_PROJECT_CONFIG || {}).dcEquipment || []).forEach(m => { if(m && m.name) mapped.set(m.name, m.points || {}); });
    const out = {}, has = new Set();
    view.points().forEach(want => {
      const id = want.equipment, asset = want.recordId && byUnit.get(refOf(want.recordId)), pick = (mapped.get(id) || {})[want.point];
      if(asset && !names.has(asset)) names.set(asset, new Map(asset.points.map(p => [String(p.navName || '').trim().toLowerCase(), p])));
      const v = reading(want, pick ? byPoint.get(refOf(pick)) : asset && names.get(asset).get(want.point.toLowerCase()));
      (out[id] = out[id] || {})[want.point] = v;      /* null too: a reading that is gone goes from the drawing */
      if(v !== null) has.add(id);
    });
    shown = list; covered = { a: has.size, n: Object.keys(out).length };
    view.setValues(out, E.data.equipmentAt);
    if(off) requestAnimationFrame(() => requestAnimationFrame(() => { if(view) lost(); }));
  }
  function place(E){
    const at = PAGES[E.state.pageId], host = at && document.querySelector('.dcSvHost');
    if(!host) return;
    load();
    if(!view){
      view = document.createElement('eko-dc-schematic');
      view.setAttribute('base', BASE);
      view.setAttribute('only', at.only);
      view.setAttribute('fonts', 'host');             /* the dashboard has the same fonts */
      /* sample figures belong to the demo: Live starts without values and shows what FIN sends */
      view.setAttribute('values', onFin(E) ? 'host' : 'design');
      shown = onFin(E) ? null : 'design';
      view.addEventListener('schematic-ready', () => { if(view && window.EKO) feed(window.EKO); });
      /* its own button to the other drawing opens the other page */
      view.addEventListener('schematic-other', () => { const D = window.EKO, to = PAGES[D.state.pageId] && PAGES[D.state.pageId].other; if(to) D.go(to, 'datacentre', PAGES[to].sub); });
    }
    view.toggleAttribute('other', subOn(PAGES[at.other].sub));
    const look = (window.DASHBOARD_ROOT || document.documentElement).getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    if(view.getAttribute('theme') !== look) view.setAttribute('theme', look);
    if(view.getAttribute('lang') !== E.lang) view.setAttribute('lang', E.lang);
    if(view.parentNode !== host) host.append(view);
    if(view.getAttribute('only') !== at.only) view.setAttribute('only', at.only);
    feed(E);
  }
  const before = window.EKO_PLUGIN_AFTER;
  window.EKO_PLUGIN_AFTER = E => { if(before) before(E); place(E); };
  /* readings grow old without a redraw */
  const clock = setInterval(() => { if(view && view.isConnected && window.EKO) feed(window.EKO); }, 30000);
  /* it leaves with this dashboard */
  if(window.EKO_DASHBOARD_LIFETIME) window.EKO_DASHBOARD_LIFETIME.addEventListener('abort', () => { clearInterval(clock); if(view && view.destroy) view.destroy(); view = null; }, { once: true });
})();
