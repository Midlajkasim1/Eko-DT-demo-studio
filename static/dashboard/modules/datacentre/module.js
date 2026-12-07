/* Data Centre plug-in module (registered in src/modules/registry.ts). Loaded only for a project on the Data Centre
   template, after the page archetypes and before app.js. It adds its own words, menu entry, layout and page; the
   shared dashboard files name none of them. "addon" keeps the entry in the menu only while Dashboard Setup lists it. */
(function(){
  'use strict';
  const I = window.EKO_I18N, L = window.EKO_LAYOUTS, P = window.EKO_P;
  if(!I || !I.en || !I.ar || !L || !L.nav || !P) return;

  Object.assign(I.en, {
    'dc.mod': 'Data Centre',
    'dc.home.empty': 'No Data Centre pages are available yet.'
  });
  Object.assign(I.ar, {
    'dc.mod': 'مركز البيانات',
    'dc.home.empty': 'لا تتوفر صفحات لمركز البيانات بعد.'
  });

  const modules = L.nav.modules;
  if(!modules.some(m => m.id === 'datacentre')){
    modules.splice(modules.findIndex(m => m.id === 'overview') + 1, 0,
      { id: 'datacentre', label: 'dc.mod', icon: 'columns', pageId: 'dc-home', addon: true });
  }

  L['dc-home'] = { schemaVersion: 1, pageId: 'dc-home', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcHome', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };

  P.WIDGETS.dcHome = E => {
    const C = window.EKO_C;
    return `<div class="pwarea" data-pg="dc-home">
      <div class="pwheadrow"><span class="alcardt pgtitle">${C.esc(E.navName('datacentre'))}</span></div>
      <p class="alempty">${C.esc(E.t('dc.home.empty'))}</p></div>`;
  };
})();
