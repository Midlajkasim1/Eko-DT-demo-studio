/* Data Centre plug-in: the Equipment schematic and Single line diagram pages, options beside Schematic (off until they are
   ticked in Dashboard Setup). Both show Anthony's <eko-dc-schematic>: its source is in src/modules/datacentre/schematic-views, built by
   `npm run build:schematic` into schematic-views/. Loaded after module.js, which gives the menu entry and the page.
   The dashboard rebuilds its page on every update, so the drawing is one element that is kept and put back each time:
   its zoom, its selection and an open rack stay as they were. The two pages share it, so a selected unit stays selected
   from one to the other. */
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
    ['wait', 'The drawing is not connected to FIN yet, so it shows no figures.', 'المخطط غير متصل بنظام FIN بعد، لذلك لا يعرض أرقاما.']
  ].forEach(([k, en, ar]) => { I.en['dc.sv.' + k] = en; I.ar['dc.sv.' + k] = ar; });

  const page = id => E => `<div class="pwarea dcSv" data-pg="${id}">
    <div class="dcScHead"><h2 class="alcardt pgtitle">${esc(E.navName('datacentre', PAGES[id].sub))}</h2>${
      info(E, ['about', 'drag', E.data.dataCentre ? 'design' : 'wait'].map(k => E.t('dc.sv.' + k)), 'dc-sv')}<span class="dcScSub">${esc(E.t('dc.sv.' + PAGES[id].text))}</span></div>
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

  let view = null;
  function place(E){
    const at = PAGES[E.state.pageId], host = at && document.querySelector('.dcSvHost');
    if(!host) return;
    load();
    if(!view){
      view = document.createElement('eko-dc-schematic');
      view.setAttribute('base', BASE);
      view.setAttribute('only', at.only);
      view.setAttribute('fonts', 'host');             /* the dashboard has the same fonts */
      /* sample figures belong to the demo: Live shows the drawing without values until FIN is connected to it */
      view.setAttribute('values', E.data.dataCentre ? 'design' : 'host');
      /* its own button to the other drawing opens the other page */
      view.addEventListener('schematic-other', () => { const D = window.EKO, to = PAGES[D.state.pageId] && PAGES[D.state.pageId].other; if(to) D.go(to, 'datacentre', PAGES[to].sub); });
    }
    view.toggleAttribute('other', subOn(PAGES[at.other].sub));
    const look = (window.DASHBOARD_ROOT || document.documentElement).getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    if(view.getAttribute('theme') !== look) view.setAttribute('theme', look);
    if(view.getAttribute('lang') !== E.lang) view.setAttribute('lang', E.lang);
    if(view.parentNode !== host) host.append(view);
    if(view.getAttribute('only') !== at.only) view.setAttribute('only', at.only);
  }
  const before = window.EKO_PLUGIN_AFTER;
  window.EKO_PLUGIN_AFTER = E => { if(before) before(E); place(E); };
  /* it leaves with this dashboard */
  if(window.EKO_DASHBOARD_LIFETIME) window.EKO_DASHBOARD_LIFETIME.addEventListener('abort', () => { if(view && view.destroy) view.destroy(); view = null; }, { once: true });
})();
