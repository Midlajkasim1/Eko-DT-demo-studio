/* ============================================================================
   EKO app — state, router, i18n, theme, language, Simple/Pro, delegation.
   The shell (top bar + ribbon, nav rail, mount, ask bar, phone tabs) renders
   here; page content comes from /js/pages/archetypes.js driven by
   /js/layouts; every string from /js/i18n; every number from /js/data.
   ============================================================================ */
(function(){
  'use strict';
  const C = window.EKO_C, V = window.EKO_V, P = window.EKO_P;
  const esc = C.esc, icon = C.icon;
  const ls = { get(k){ try{return localStorage.getItem(k)}catch(e){return null} },
               set(k,v){ try{localStorage.setItem(k,v)}catch(e){} } };
  /* display preferences that live for the session only (D70) */
  const ss = { get(k){ try{return sessionStorage.getItem(k)}catch(e){return null} },
               set(k,v){ try{sessionStorage.setItem(k,v)}catch(e){} },
               del(k){ try{sessionStorage.removeItem(k)}catch(e){} } };
  /* The rail's collapsed state: kept for the browser session inside the Studio (the page is shared by every project, and a collapse made once must not greet every later session
     with an icon-only rail); kept for good on the standalone dashboard. An earlier Studio session's saved collapse is dropped. */
  const navStore = window.INJECTED_PROJECT_CONFIG ? ss : ls;
  if(window.INJECTED_PROJECT_CONFIG){ try{ localStorage.removeItem('eko-nav'); }catch(e){} }

  /* A pack path (assets/scene/...) served from the Studio dashboard. */
  function dashAsset(p){
    if(!p) return '';
    return p.charAt(0) === '/' ? p : '/static/dashboard/' + String(p).replace(/^\.\//, '');
  }
  function configuredDashboard(){
    return (window.INJECTED_PROJECT_CONFIG || {}).dashboard;
  }
  const originalNav = window.EKO_LAYOUTS.nav;
  let pageOrder;
  function applyPageOrder(){
    const order = configuredDashboard()?.pageOrder;
    if(order === pageOrder) return;
    pageOrder = order;
    const positions = new Map(order?.map((id, index) => [id, index]));
    const sorted = (items, key) => [...items].sort((a, b) =>
      (positions.get(key(a)) ?? Infinity) - (positions.get(key(b)) ?? Infinity));
    E.nav = {
      ...originalNav,
      modules: sorted(originalNav.modules, m => m.id).map(m => ({
        ...m,
        subs: m.subs && sorted(m.subs, sub => m.id + '.' + sub.id).map(sub => ({ ...sub })),
      })),
    };
  }
  function configuredPageGate(nav, module, pageId, sub){
    const setup = configuredDashboard();
    if(!setup || pageId === 'report-preview') return null;
    for(const item of nav.modules){
      if(item.tool) continue;   /* tool visibility controls the sidebar shortcut */
      const subs = item.subs || [];
      if(item.id !== module && item.pageId !== pageId && !subs.some(page => page.pageId === pageId)) continue;
      if(!setup.modules.includes(item.id) || (item.id === 'exec' && !navVisible(item))) {
        return setup.lockedPages?.includes(item.id) && navVisible(item) ? item.id : '#hidden';
      }
      if(!setup.subpages) continue;
      for(const page of subs){
        const matches = (item.id === module && page.id === sub) || (page.pageId !== item.pageId && page.pageId === pageId);
        const key = item.id + '.' + page.id;
        if(matches && !setup.subpages.includes(key)) {
          return setup.lockedPages?.includes(key) && !page.hidden && navVisible(item) ? key : '#hidden';
        }
      }
    }
    return null;
  }
  /* The mock floor drawing. The Studio viewer stays the host; only the picture the
     mock pages crop (fire, access, cameras, evacuation) is replaced. */
  function useMockPlan(site, images){
    if(!site || !images) return;
    const photo = dashAsset(images.photo);
    if(!photo) return;
    const imgs = { photo: photo, real: dashAsset(images.real || images.photo), minimal: dashAsset(images.minimal || images.photo), xray: dashAsset(images.xray || images.photo) };
    site.planImage = photo;
    const host = site.viewer || {};
    site.viewer = Object.assign({}, host, { scene: Object.assign({}, host.scene, { images: imgs }) });
  }
  /* E15: the project's module set and sample data (Project settings > Modules, Sample data) */
  const MODULE_STATES = (function projectSetup(){
    const cfg = window.INJECTED_PROJECT_CONFIG || {}, D = window.EKO_DATA || {};
    const extended = cfg.modules === 'extended' || (cfg.dashboard?.template === 'neutral' && cfg.profile !== 'adnoc');
    window.EKO_MODULES = extended ? 'extended' : 'standard';
    /* the Security entry reads "Security & life safety" on the extended module set and "Security" on the standard one (Marsa Al Arab) */
    { const sec = ((window.EKO_LAYOUTS.nav || {}).modules || []).find(m => m.id === 'security'); if(sec) sec.label = extended ? 'modSecLs' : 'modSecurity'; }
    const want = cfg.sampleData;
    if(want && D[want] && D.marsa && D[want] !== D.marsa){   // the sample site's data takes the place the dashboard reads, with the Studio viewer
      const site = D[want], row = (D.portfolio || []).find(p => p.key === 'marsa');
      const mockImages = site.viewer && site.viewer.scene && site.viewer.scene.images;
      site.viewer = D.marsa.viewer;
      const dataMode = want === 'medical' ? cfg.dashboard?.mode : null;
      if(dataMode === 'live' || dataMode === 'hybrid') {
        if(dataMode === 'live') site.energyLanding = D.marsa.energyLanding;   /* the live Energy cards filled by Data Mapping */
        else {   /* Live + Demo keeps the demo cards; data-map.js adds a live-only card when FIN sends its reading */
          site.liveEnergyLanding = D.marsa.energyLanding;
          site.gas ||= {};
        }
        const optionalSummary = D.marsa.summary.filter(item => item.key === 'gas' || item.key === 'comfort');
        site.summary = site.summary.concat(optionalSummary.map(item => ({
          ...item, optIn: true, u: item.key === 'comfort' ? '%' : item.u,
          /* the other site's trend is never this one's */
          spark: null, sparkCompare: null, deltaEn: '', deltaAr: '',
        })));
      }
      useMockPlan(site, mockImages);   // fire, access and the other mock plans keep this drawing
      delete site.overviewPage;   // its own Overview is not ported yet
      if(cfg.demo !== true) site.demo = Object.assign({}, site.demo, { modules: [] });   // demo figures off: no Demo data chip
      { const nm = (cfg.site || {}).displayName || (cfg.site || {}).name; if(nm){ site.nameEn = nm; site.nameAr = nm; } }   // the Studio project's name, before the first render (data-map.js applies the same name later)
      if(row){ row.nameEn = site.nameEn; row.nameAr = site.nameAr; }   // the top bar names the site from this row
      D.marsa = site;
    }
    if(cfg.dashboard && D.marsa) {
      const site = D.marsa;
      const name = (cfg.site || {}).displayName || (cfg.site || {}).name;
      const row = (D.portfolio || []).find(p => p.key === 'marsa');
      if(name) {
        site.nameEn = site.nameAr = name;
        if(row) row.nameEn = row.nameAr = name;
      }
      if(cfg.dashboard.mode === 'live' || cfg.dashboard.template === 'neutral') {
        // The seeded energy model needs the Medical simulator to supply its daily data.
        if(site.energyModel?.demo === true) delete site.energyModel;
        site.metrics = {};
        site.alarms = [];
        site.assets = [];
        site.summary = (site.summary || []).map(item => ({
          ...item, spark: null, sparkCompare: null, deltaEn: '', deltaAr: '',
        }));
      }
      if(cfg.dashboard.mode === 'live') {
        site.gas ||= {};
        for(const key of ['dataHealth', 'occupancy', 'otherSystems', 'maintenance']){
          if(site[key]?.demo === true) delete site[key];
        }
        if(site.security?.demo === true) {
          // Keep floor and asset associations used by linked cameras and FIN alarms.
          const { zones, assetZone } = site.security;
          site.security = { zones, assetZone };
        }
        for(const gauge of site.energyLanding?.sumGauges || []) {
          Object.assign(gauge, { val: null, wordEn: '', wordAr: '', tone: 'ok' });
        }
        if(site.spaces) Object.assign(site.spaces, {
          comfortPct: null, occupiedPct: null, occPeakEn: '', occPeakAr: '', ieq: null, ieqCapEn: '', ieqCapAr: '',
        });
      }
      site.demo = Object.assign({}, site.demo, { modules: cfg.dashboard.mode === 'live' ? [] : 'all' });
    }
    const states = extended
      ? { esg: 'active', maintenance: 'active', security: 'active', 'systems.life': 'hidden', 'systems.security': 'hidden' }
      : { esg: 'available', maintenance: 'available', security: 'available' };
    ['systems.other', 'systems.data', 'spaces.occ', 'security.evac', 'security.nurse'].forEach(v => { states[v] = extended ? 'active' : 'hidden'; });
    if(cfg.hospitalHvac === true) states['spaces.occ'] = 'hidden';
    /* ADNOC is the Marsa dashboard with gas and IAQ left off Overview, and gas left off Utilities */
    window.EKO_ADNOC = cfg.profile === 'adnoc';
    if(window.EKO_ADNOC && D.marsa){
      D.marsa.summary = (D.marsa.summary || []).filter(r => r.key !== 'gas' && r.key !== 'iaq');
      D.marsa.hideGas = true;
      states['utilities.gas'] = 'hidden';
    }
    if(window.INJECTED_PROJECT_CONFIG) states['energy.anom'] = 'active';   /* every Studio project: its meters, the sample's, or none yet */
    states['systems.twin'] = cfg.hospitalHvac === true ? 'active' : 'hidden';   /* Systems > Live Twin (layouts/hospital-twin.js): the Eko Hospital project only, as the roof schematic */
    /* Ask EKO asks the backend's Eko-Chat for every Studio and exported project, whatever sample data it shows */
    if(window.INJECTED_PROJECT_CONFIG && D.marsa) D.marsa.features = Object.assign({}, D.marsa.features, { ask: 'eko-chat' });
    if(D.marsa){ D.marsa.entitlements = D.marsa.entitlements || {}; D.marsa.entitlements.modules = Object.assign({}, D.marsa.entitlements.modules, states); }
    /* every site hands over between its shifts (wall.shifts); a site without its own settings gets the prototype's, with no stand-in handovers */
    if(D.marsa && !D.marsa.handover) D.marsa.handover = { server: { api: '/api/handover', pollSec: 30, retention: { days: null } }, prepareBeforeMin: 90, emailRelay: null, onCall: 'the duty engineer' };
    if(D.marsa && !D.marsa.permissionDefaults) D.marsa.permissionDefaults = { canSeeTeamBrief: ['engineer', 'executive'], canReviewHandovers: ['engineer', 'executive'] };
    return states;
  })();

  /* No data on this device (cold start offline): honest empty shell, never a
     number that could be mistaken for current (D65). */
  if(!(window.EKO_DATA && window.EKO_DATA.marsa)){
    if(window.EKO_PWA) window.EKO_PWA.coldOffline();
    return;
  }
  /* CLDR plural category of a count for a language (cached rules) — a plain
     function so E.t works on any receiver that carries a lang (the exporters
     call E.t.call({ lang })) */
  const _pluralRules = {};
  function pluralCat(langIn, n){
    const lang = langIn === 'ar' ? 'ar' : 'en';
    if(!_pluralRules[lang]){ try{ _pluralRules[lang] = new Intl.PluralRules(lang); }catch(e){ _pluralRules[lang] = { select: x => x === 1 ? 'one' : 'other' }; } }
    return _pluralRules[lang].select(n);
  }
  /* GlobalIds of the heatmap rooms, once live data has filled them. */
  function heatSetup() {
    var h = window.INJECTED_PROJECT_CONFIG && window.INJECTED_PROJECT_CONFIG.heatmap;
    h = h && typeof h === 'object' ? h : {};
    var floor = h.floor || 'Ground floor';
    var view = h.view && h.view.position && h.view.target
      && h.view.position.length === 3 && h.view.target.length === 3 ? h.view : null;
    var style = h.style === 'default' || h.style === 'minimal' || h.style === 'xray' || h.style === 'studio' ? h.style : 'studio';
    return {
      camera: h.camera === 'inside' ? 'inside' : 'top',
      floor: floor,
      view: view,
      style: style,
      /* Same rule as the Levels menu. Isolate floor in the toolbar is what shows one floor on its own. */
      alone: false
    };
  }
  function pageLayerFor(pageId, module, sub) {
    if(pageId === 'heatmap') return ['arch', 'elec', 'int', 'mech'];
    if(pageId === 'sec') return { mode: 'systems', views: ['life', 'security'], defaultLayer: 'all' };
    if(pageId !== 'systems' || module !== 'systems') return 'all';
    if(sub === 'hvac' || sub === 'mechanical') return { mode: 'systems', views: ['hvac'], defaultLayer: 'mech' };
    if(sub === 'electrical') return { mode: 'systems', views: ['electrical'], defaultLayer: 'elec' };
    if(sub === 'life' || sub === 'security') return { mode: 'systems', views: [sub], defaultLayer: 'all' };
    return 'all';
  }
  const usesMepStyle = layer => layer?.mode === 'systems' && layer.defaultLayer !== 'all';
  function applyHeatView(app, forceLook) {
    var s = heatSetup();
    var layers = pageLayerFor('heatmap');
    if (app.state.dock) {
      app.state.dock.level = s.floor;
      app.state.dock.floorAlone = s.alone;
      app.state.dock.layer = layers;
      app.state.dock.layerContext = true;
    }
    if (app.engine && app.engine.isolateLevel) app.engine.isolateLevel(s.floor, true);
    if (app.engine && app.engine.isolateLayer) app.engine.isolateLayer(layers, true);
    if (app.engine && app.engine.fadeArch) app.engine.fadeArch(true);
    if (forceLook) {
      if (s.camera !== 'inside' && s.view) {
        window.dispatchEvent(new CustomEvent('eko-heat-camera', { detail: s.view }));
      } else {
        window.dispatchEvent(new CustomEvent('eko-look-face', {
          detail: { face: s.camera === 'inside' ? 'Inside' : 'Top', closer: true, spaceIds: heatSpaceIds(app) }
        }));
      }
    }
  }
  function heatSpaceIds(app) {
    const zones = (app.data && app.data.heat && app.data.heat.zones) || [];
    const ids = [];
    zones.forEach(z => {
      const list = (z.bimIds && z.bimIds.length) ? z.bimIds : (z.bimId ? [z.bimId] : []);
      list.forEach(id => { if (id && ids.indexOf(id) < 0) ids.push(id); });
    });
    return ids;
  }

  let roofHost = null;   /* the kept element of the Hospital roof schematic view (openRoofView) */
  let twinHost = null;   /* the kept element of the Live Twin page (Systems > Live Twin): its camera, floor and selection survive every render */
  const dashboardRoot = window.DASHBOARD_ROOT;
  const lifetime = window.EKO_DASHBOARD_LIFETIME;
  const listen = (target, type, handler, capture = false) => target.addEventListener(type, handler, { capture, signal: lifetime });
  const E = window.EKO = {
    data: window.EKO_DATA.marsa,
    /* Core (WP-CORE-*): the new design on every project. Medical live adds its own data rules (alarm feed, CAFM work orders, heat range, Control). */
    coreUi: dashboardRoot?.dataset.ui === 'v2' && !!(window.EKO_CARDUI && window.EKO_ALUI && window.EKO_SNAP),
    medicalLiveUi: dashboardRoot?.dataset.ui === 'v2' && dashboardRoot?.dataset.medicalLive === '1' && !!(window.EKO_CARDUI && window.EKO_ALUI && window.EKO_SNAP),
    nav: window.EKO_LAYOUTS.nav,
    defaultStyle: window.EKO_LAYOUTS.tools.defaultStyle,   /* what the viewer opens on and Reset returns to (layouts/tools.js) */
    systemsStyle: window.EKO_LAYOUTS.tools.systemsStyle,   /* what HVAC & Mechanical, Electrical and the Heat Map open on and Reset returns to */
    lang: ls.get('eko-lang') || 'en',
    state: {
      pageId: 'marsa-overview', module: 'overview', sub: null,
      roofView: false,   /* the Hospital roof schematic is showing in the content area instead of the page (openRoofView) */
      rolePreview: ss.get('eko-role-preview') || null,     /* D105: demo-only role preview, session-scoped */
      disclose: {},                                        /* D105: per-user progressive-disclosure overrides (loaded per role) */
      themeMode: ls.get('eko-theme-mode') || 'auto',
      navMin: navStore.get('eko-nav') === 'min',
      exp: {},   /* exclusive accordion (D28): at most one module open */
      navCollapsed: null,   /* the active module whose items the person folded away; any navigation shows them again */
      alarmF: { sev: new Set(), sys: new Set() },
      triageOpen: {}, alHistOpen: {},   /* alarm id -> its history is expanded */
      assetSel: null, apTab: 'alarms', apAlarmId: null,
      dock: { tool: null, slice: false, bloom: null, style: window.EKO_LAYOUTS.tools.defaultStyle, tone: 'blue',
              level: 'ALL', layer: 'all', floorAlone: false, alerts: 'all', minimap: false },
      mkPop: null, mkPopN: 0, mkPulse: null, paint: null, mkFrom: null, radial: null, elMenu: null, elHidden: false, vbarMin: ls.get('eko-vbar') === 'min',   /* D73 */
      treeOpen: false, sumScroll: 0, sumScrollBack: null,   /* the model tree replaces the summary panel's body while open */
      ovpMin: ls.get('eko-ovp') === 'min', panMin: ls.get('eko-pan') === 'min', regMin: ls.get('eko-reg') === 'min',   /* D128: the register's model strip */
      /* `born` marks the element a state change just opened, so entry
         animations play once on open — not on every re-render. render()
         clears it after the frame is built. */
      born: null,
      sysExp: {},   /* per-group expand state on the Systems landing */
      histAge: null,
      regQ: '', regStF: null, regSysF: null, regSevF: null, regSort: null, regSortDir: 'asc',
      markersOn: ss.get('eko-mk') !== '0', eqLabelsOn: ss.get('eko-eql') !== '0', showAcked: true, tlMetric: 'kwh', tlRange: 'day',   /* D70: per session */
      hmMode: (window.EKO_HEAT_SPEC && EKO_HEAT_SPEC.first) ? EKO_HEAT_SPEC.first() : 'temp', hmFloor: 'All', hmSel: null, hmRange: dashboardRoot?.dataset.ui === 'v2' ? 'live' : 'today', hmPlay: false, hmStep: null, hmStepLabel: '', hmOutline: false,
      hmList: 'sensors', hmOpen: {}, hmRoomView: null,
      hmLayers: { sensors: false, labels: true, values: true },
      woRaised: {}, dlg: null, palQ: '', palSel: 0,
      mobMore: false,
      report: null, rp: { intent:null, text:'' }, rpBusy:false, rpHubQ:'', rpHubF:'all', rpHubRemoved:false, askHint:null,   /* D88–D92 */
      modelFs:false,   /* D94: the full-screen model mode of the stacked shell */
      bvaRange:'today',   /* D96: baseline-versus-actual window */
      pwTrendRange:'today',
      ewPeriod:'day', ewFrom:'', ewTo:'',   /* Energy Waste & Cost period (widgets.js energyModPanel) */
      pwBoard:null,
      wtTrendRange:'today', gsTrendRange:'today',
      anomRange:'24h',
      anomDays:[],
      anomPmus:[],
      pfView:'table', pfMap:null, pfCard:null, pfCovKey:null, pfFrom:false, estateVer:0, estateFixture:'demo',   /* D103: the portfolio layer */
      pfPeriod:'mtd', pfSite:null,   /* D104: the estate period (independent of the site window) and the site detail */
      wall:false, wallOpt:null, wallIdx:0   /* D106: the control-room display context */
    },

    /* i18n: t('key', {vars}) — every visible string goes through here.
       D122 plural families: a count string is a FAMILY of keys
       key.zero / .one / .two / .few / .many / .other (whatever forms the
       language needs; .other is the one every family has). When the table
       holds key.other, the count in vars.n (or the var named by key.plural,
       e.g. "total") picks the form through Intl.PluralRules for the current
       language; a form the language does not define falls back to .other.
       English needs one/other; Arabic needs all six (singular, dual, 3–10,
       11–99, 100+, zero). */
    t(key, vars){
      const en = window.EKO_I18N.en, tbl = window.EKO_I18N[this.lang] || en;
      let k = key;
      if(tbl[key + '.other'] !== undefined || en[key + '.other'] !== undefined){
        const fam = tbl[key + '.other'] !== undefined ? tbl : en;
        const sel = fam[key + '.plural'] || 'n', raw = vars ? vars[sel] : undefined;
        const num = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').replace(/[,\s\u00a0]/g, ''));
        const cat = isNaN(num) ? 'other' : pluralCat(this.lang, num);   /* module helper: t() is also called as E.t.call({ lang }) by the report and narration exporters */
        k = fam[key + '.' + cat] !== undefined ? key + '.' + cat : key + '.other';
      }
      let s = tbl[k] ?? en[k] ?? key;
      /* {var|family}: a second count inside one string renders through its
         own family ("{alarms|openAlarmsN}"), so each noun agrees with its
         own number in both languages */
      if(vars) s = s.replace(/\{(\w+)\|([\w.]+)\}/g, (m, v, f) => this.t(f, { n: vars[v] }));
      if(vars) for(const v in vars) s = s.split('{'+v+'}').join(vars[v]);
      return s;
    },
    /* D122: a DATA phrase in the current language (paramAr whole-phrase map,
       then month/weekday tokens inside dates); English returns the string. */
    ph(x){ return this.lang === 'ar' && typeof x === 'string' && window.EKO_I18N.phrase ? window.EKO_I18N.phrase(x) : x; },
    /* E15: people are role labels ("the shift engineer"); head = shown on its own, so it starts with a capital */
    person(x, head){ const s = this.ph(x); if(!head || this.lang === 'ar' || typeof s !== 'string' || !s.startsWith('the ')) return s;
      return head === 'bare' ? s.charAt(4).toUpperCase() + s.slice(5) : 'T' + s.slice(1); },
    overviewId(){ return this.data.overviewPage || 'marsa-overview'; },
    /* E15: a permission from the user record, else the role's defaults (data.permissionDefaults) */
    can(p){ const u = this.data.user || {}; if(typeof u[p] === 'boolean') return u[p]; return ((this.data.permissionDefaults || {})[p] || []).includes(this.role()); },
    /* E15: THE limit: the contract, else the design capacity; lk picks the design wording of a key when there is one */
    limit(){ const p = this.data.power || {}; if(p.contractedMw != null) return { mw: p.contractedMw, kind: 'contract' };
      const d = p.designMw != null ? p.designMw : (this.data.dc || {}).designMw; return d != null ? { mw: d, kind: 'design' } : null; },
    lk(key){ const l = this.limit(); return l && l.kind === 'design' && window.EKO_I18N.en[key + '.design'] !== undefined ? key + '.design' : key; },
    /* E15: "now" to the minute, and a stored instant as "HH:MM" today, "Tue 14:00" this week, "13 Sep 14:00" beyond */
    nowMs(){ return Math.floor(Date.now() / 60000) * 60000; },
    clockLabel(ms){
      const d = new Date(ms), n = new Date(this.nowMs()), hm = String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
      const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
      const days = Math.round((day(n) - day(d)) / 864e5);
      const s = days === 0 ? hm : days > 0 && days < 7 ? ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()] + ' ' + hm
        : d.getDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()] + ' ' + hm;
      return this.ph(s);
    },
    /* E15: an acknowledgement stores when and who; its age and time derive */
    makeAck(atMs, who){
      const E2 = this, k = { who };
      Object.defineProperty(k, 'atMs', { value: atMs, enumerable: false, writable: true, configurable: true });
      Object.defineProperty(k, 'ageH', { get(){ return Math.max(0, (E2.nowMs() - atMs) / 36e5); }, enumerable: true, configurable: true });
      Object.defineProperty(k, 'time', { get(){ return E2.clockLabel(atMs); }, enumerable: true, configurable: true });
      return k;
    },
    /* CLDR plural category of a count in the current language (module helper). */
    pluralCat(n){ return pluralCat(this.lang, n); },
    alarm(id){ return this.data.alarms.find(a => a.id === id) },
    canAcknowledgeAlarm(a){ return !!a && !this.state.signedOut && a.canAcknowledge !== false
      && this.role() !== 'partner' && this.data.user?.role !== 'partner'; },
    /* D105: the role model. Role = defaults; permissions stay in user.canControl / features. */
    role(){ const roles = this.data.roles || {}; const r = this.state.rolePreview || (this.data.user || {}).role; return roles[r] ? r : (roles.technician ? 'technician' : Object.keys(roles)[0] || 'technician'); },
    roleCfg(){ return (this.data.roles || {})[this.role()] || {}; },
    /* the signed-in user's initials: data.user.initials, else from the name ("Facility Manager" → "FM"); '' when no user is known */
    initials(){ const u = this.data.user || {}; return u.initials || String(u.name || '').trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase(); },
    wording(){ return this.roleCfg().wording || 'plain'; },
    disclose(k){ const o = this.state.disclose || {}; return (k in o) ? !!o[k] : !!((this.roleCfg().disclose || {})[k]); },
    navName(module, sub, fallback){
      const item = this.nav.modules.find(page => page.id === module);
      const entry = sub ? item?.subs?.find(page => page.id === sub) : item;
      const custom = configuredDashboard()?.pageNames?.[sub ? module + '.' + sub : module];
      return custom || this.t(fallback || entry?.label || module);
    },
    pageEnabled(module, sub){
      const entry = this.nav.modules.find(item => item.id === module);
      const child = (entry?.subs || []).find(page => page.id === sub);
      return !configuredPageGate(this.nav, module, child?.pageId || entry?.pageId, sub);
    },
    landing(){
      const setup = configuredDashboard();
      if(setup) {
        const entry = this.nav.modules.find(m => m.id === setup.startModule);
        if(entry && entry.id !== 'overview' && (entry.tool || (navVisible(entry) && !entry.locked))) {
          const sub = (entry.subs || []).find(s => s.id === setup.startSubpage &&
            !configuredPageGate(this.nav, entry.id, s.pageId, s.id));
          return { pageId: sub?.pageId || entry.pageId, module: entry.id, sub: sub?.id };
        }
        return { pageId: this.overviewId(), module: 'overview' };
      }
      const P = window.EKO_PERSONA;
      if(P && P.landing){ const pl = P.landing(this); if(pl && window.EKO_LAYOUTS && window.EKO_LAYOUTS[pl.pageId]) return pl; }
      const c = this.roleCfg(); const l = c.landing === 'auto' ? ((this.data.sites || []).length > 1 ? 'portfolio' : 'site') : (c.landing || 'site');
      return l === 'portfolio' ? { pageId:'portfolio', module:'overview' } : { pageId: this.overviewId(), module:'overview' }; },
    /* one place for alarm wording: plain roles read the plain line with the technical string beneath;
       compact surfaces show that second line only when "Show technical detail" is on */
    /* Cut after two decimal places. 23.316 stays 23.31. */
    clip2(v){
      return String(v == null ? '' : v).replace(/-?\d+\.\d{3,}/g, function(m){
        var neg = m.charAt(0) === '-';
        var body = neg ? m.slice(1) : m;
        return (neg ? '-' : '') + body.slice(0, body.indexOf('.') + 3);
      });
    },
    alarmLines(a, compact){ const tech = this.clip2(this.lang === 'ar' ? (a.techAr || a.techEn) : a.techEn); const plain = this.clip2(this.loc(a, 'plain'));
      if(this.wording() === 'technical') return { main: tech, sub: '' };
      return { main: plain, sub: (compact && !this.disclose('tech')) ? '' : tech }; },
    alarmParts(a, compact){ const l = this.alarmLines(a, compact);
      const cut = s => { const m = /^([\s\S]*?)[\s,.;]*\bRecommendations?\s*:\s*([\s\S]+)$/i.exec(s || ''); return m && m[1].trim() ? [m[1].trim(), m[2].trim()] : [s || '', '']; };
      const main = cut(l.main), sub = cut(l.sub);
      return { main: main[0], sub: sub[0], rec: sub[1] || main[1] }; },
    loc(a, kind){
      const ar = this.lang === 'ar';
      return kind === 'plain' ? (ar ? a.plainAr : a.plainEn) : (ar ? a.locAr : a.locEn);
    },
    /* Age labels derive from ageH: <1 h in minutes, <24 h in hours, else days. */
    fmtAge(h){
      if(h < 1) return this.t('ageM', { n: Math.round(h*60) });
      if(h < 24) return this.t('ageH', { n: Math.round(h) });
      return this.t('ageD', { n: Math.round(h/24) });
    },
    /* Alert-centre display filter (D30): which alarms the LIST, MARKERS and
       TIMELINE show. alarmF.sev holds HIDDEN severities (empty = all).
       Counts (ribbon, metas, by-system) always derive from the full list. */
    visAlarms(){
      const hid = this.state.alarmF.sev;
      return this.data.alarms.filter(a =>
        !hid.has(a.sev) && (this.state.showAcked || !a.ack));
    },
    /* A systems page keeps the alarms whose tag matches that group. Live FIN
       alarms use Mechanical, Electrical, EMS, Life safety, and Security. */
    alarmInGroup(a, g){
      if(!g || !Array.isArray(g.sysKey)) return false;
      const sys = String(a && a.sys || '').toLowerCase();
      const keys = g.sysKey.map(k => String(k).toLowerCase());
      if(keys.includes(sys)) return true;
      const extra = { hvac: ['hvac', 'mechanical'], electrical: ['electrical', 'elec', 'ems'], life: ['life safety', 'fire'], security: ['security'], medgas: ['medical gas', 'refrigeration'] };
      return (extra[g.id] || []).includes(sys);
    },
    /* The one definition of the site's alarm counts (Alert Centre, Assets Overview, reports). The open FIN feed drops cleared
       records and merges re-issued ones. Display counts also exclude returned and shelved records if present in the model.
       Acknowledged records still count as active. An ASSET IN ALARM is an asset with at least one active alert,
       counted once however many it has: linked by the alert's own source name, or flagged by FIN's equipment record (inAlarm,
       matched there by FIN's id). Display filters never change either count. data defaults to the live site data. */
    alarmCounts(data){
      const d = data || this.data;
      const { active, bySeverity, acknowledged } = C.alarmTotals(d.alarms || []);
      const live = new Set(active.map(a => a.id));
      const byId = new Map();
      (d.assets || []).forEach(a => {
        if(!byId.has(a.id) && (a.inAlarm === true || (a.alarms || []).some(id => live.has(id)))) byId.set(a.id, a);
      });
      return { active: active.length, bySeverity, acknowledged, assets: [...byId.values()] };
    },
    /* Water or gas utility alarm. Same split as the meter counter: a Utilities
       asset is gas only when its name says gas, otherwise water. Chilled-water
       plant stays out of this. */
    utilDomain(a){
      const blob = ((a && a.asset) || '') + ' ' + ((a && a.locEn) || '') + ' ' + ((a && a.plainEn) || '') + ' ' + ((a && a.sys) || '');
      const s = blob.toLowerCase();
      const gas = /gas[_-]?meter|(?:^|[^a-z])gm[-_]|gas-meter/.test(s)
        || (a && a.sys === 'Utilities' && /gas/.test(s) && !/water/.test(s));
      if (gas) return 'gas';
      if (a && (a.sys === 'Utilities' || /water[_-]?meter|(?:^|[^a-z])wm[-_]/.test(s))) return 'water';
      return '';
    },
    /* Timeline events derive from the alarm list: everything younger than 24 h
       that carries the time it was raised (an equipment fault with no alarm
       record has none, so it has no place on a timeline). */
    events(){
      return this.visAlarms().filter(a => a.ageH <= 24 && !a.untimed)
        .slice().sort((a,b) => a.ageH - b.ageH);
    },
    hhmmAgo(age){
      const d = new Date(Date.now() - age*36e5);
      return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
    },
    set(patch){
      const { assetSel, apTab, apAlarmId } = this.state;
      Object.assign(this.state, patch);
      if (assetSel && this.state.assetSel !== assetSel) window.EKO_HOST_ENGINE?.showConnected?.(assetSel, false);
      if (this.coreUi && (this.state.assetSel !== assetSel || this.state.apTab !== apTab || this.state.apAlarmId !== apAlarmId)) {
        window.EKO_CARDUI.clearConfirmation();
      }
      render();
    },
    /* D94: ONE switch for the stacked (tablet/phone) shell; CSS mirrors it at 1023px */
    stacked(){ return window.matchMedia && matchMedia('(max-width:1023px)').matches; },

    go(pageId, module, sub){
      const targetModule = module ?? this.state.module;
      const targetSub = sub ?? null;
      const gate = configuredPageGate(this.nav, targetModule, pageId, targetSub)
        || window.EKO_ADDONS?.lockFor(this, targetModule, targetSub);
      if(gate === '#hidden'){ this.go(this.overviewId(), 'overview', null); return; }
      if(gate){ this.set({ born:'dlg', teaserKey: gate, dlg:'teaser', mobMore:false }); return; }
      /* WP-CORE-07A: arriving on the Alarm Center by any way in shows its list, even if the right panel was collapsed elsewhere */
      if(pageId === 'alarm-center') this.state.panMin = false;
      if(pageId !== this.state.pageId && this.engine && this.engine.setLabels && !(window.EKO_SCN && window.EKO_SCN.on(this))) this.engine.setLabels(null);   /* E15 port (D182): labels on the model belong to the page that set them */
      if(pageId !== 'sec-evac' && window.EKO_EVACP) window.EKO_EVACP.stopReplay(false);   /* E15 port (E6): the evacuation replay belongs to the Evacuation page */
      if(pageId !== this.state.pageId) this.state._prev = { pageId: this.state.pageId, module: this.state.module, sub: this.state.sub };
      this.state.bimBack = null;    /* a way back from the model belongs to one visit to it */
      this.state.locFocus = null;   /* any navigation (the logo, a module, search, Back) ends Locate-in-3D focus */
      this.state.navCollapsed = null;
      if(pageId !== 'sec') this.state.secLocated = null;
      if(pageId !== 'sec' && window.EKO_SECW && !(window.EKO_SCN && window.EKO_SCN.on(this))) window.EKO_SECW.leave(this);
      if(this.state.roofView) closeRoofView();   /* ...and the Hospital roof schematic, which stands in the content area */
      if(window.EKO_SURF) window.EKO_SURF.closeAll();          /* R4 (D67) */
      const moved = pageId !== this.state.pageId || targetModule !== this.state.module || targetSub !== this.state.sub;
      if (this.medicalLiveUi && this.state.hmPlay && !['energy', 'heatmap'].includes(pageId)) {
        clearInterval(this._hmTimer); this._hmTimer = null;
        window.EKO_HEAT?.step(null);
        Object.assign(this.state, { hmPlay: false, hmStep: null, hmStepLabel: '' });
      }
      if (moved) Object.assign(this.state, { paint: null, mkPulse: null, mkFrom: null });
      this.pageView(pageId, targetModule, targetSub, this.state.pageId, moved);

      this.set({ born: this.state.born || 'nav',
                 pageId, module: targetModule, sub: targetSub,
                 mkPop: null, dlg: null, mobMore: false, modelFs: false });
    },
    defaultPageLayer(){ return pageLayerFor(this.state.pageId, this.state.module, this.state.sub); },
    /* The model's setup for a page: the heat map uses this project's floor and camera; other pages show their layer and go home. */
    pageView(pageId, targetModule, targetSub, from, moved){
      const enteringHeat = pageId === 'heatmap' && from !== 'heatmap';
      const leavingHeat = from === 'heatmap' && pageId !== 'heatmap';
      /* HVAC and Electrical open in Studio.
         The heat map opens on the style saved in Dashboard Settings, or Studio when none is saved.
         Any other page returns to the style it had. */
      const targetLayer = pageLayerFor(pageId, targetModule, targetSub);
      if (this.state.dock) {
        if (usesMepStyle(targetLayer) || pageId === 'heatmap') {
          if (this.state._styleBeforeMep == null) this.state._styleBeforeMep = this.state.dock.style;
          this.state.dock.style = pageId === 'heatmap' ? heatSetup().style : this.systemsStyle;
        } else if (this.state._styleBeforeMep != null) {
          this.state.dock.style = this.state._styleBeforeMep;
          this.state._styleBeforeMep = null;
        }
      }

      if (pageId === 'heatmap') {
        var look = enteringHeat || !this.state._heatViewed;
        if (look) this.state._heatViewed = true;
        applyHeatView(this, look);
      } else if (leavingHeat) {
        this.state.hmRoomView = null;
        this.state.hmSel = null;
        if (this.engine && this.engine.highlightGid) this.engine.highlightGid(null);
        if (this.state.dock) { this.state.dock.level = 'ALL'; this.state.dock.floorAlone = false; this.state.dock.layer = targetLayer; this.state.dock.layerContext = false; }
        if (this.engine && this.engine.isolateLevel) this.engine.isolateLevel('ALL', true);
        if (this.engine && this.engine.setLayerVisibility) this.engine.setLayerVisibility(targetLayer);
        if (this.engine && this.engine.fadeArch) this.engine.fadeArch(false);
        if (this.engine && typeof this.engine.resetView === 'function') this.engine.resetView();
        this.state._heatViewed = false;
      } else {
        if (this.state.dock) { this.state.dock.layer = targetLayer; this.state.dock.layerContext = false; }
        if (this.engine && this.engine.setLayerVisibility) this.engine.setLayerVisibility(targetLayer);
        if (moved && this.engine && typeof this.engine.resetView === 'function') this.engine.resetView();
      }
    }
  };

  /* 3D engine: ONE config line in the site data picks the adapter; the shell
     only ever talks to the viewer-api surface. */
  const setupAtStart = configuredDashboard();
  if((!setupAtStart || (setupAtStart.mode !== 'live' && setupAtStart.template === 'medical')) && window.EKO_SIM && window.EKO_SIM.boot) {
    window.EKO_SIM.boot(E);
    /* Live + Demo: the demo alarms show until FIN's feed replaces them, not as "waiting for the feed" */
    if(setupAtStart?.mode === 'hybrid') {
      E.data.alarmFeedAt = E.nowMs();
      window.EKO_SIM.utilities?.(E.data, E.nowMs());   /* water, gas and ESG demo figures the demo site has none of */
    }
  }
  if(E.data.entitlements && E.data.entitlements.modules) Object.assign(E.data.entitlements.modules, MODULE_STATES);   /* the module set wins over the engine */
  /* Extended module set, Demo off: ESG and Security & life safety still show the medical mocks.
     The plan and the life-safety fixture are ready for the first paint. ESG figures are filled
     in afterwards from the medical engine. Overview, alarms and the Studio model stay this project's. */
  (function lifeSafetyMocks(){
    const cfg = window.INJECTED_PROJECT_CONFIG || {};
    if(cfg.modules !== 'extended' || (E.data && E.data.sim === 'medical')) return;
    const med = window.EKO_DATA && window.EKO_DATA.medical;
    if(!med) return;
    useMockPlan(E.data, med.viewer && med.viewer.scene && med.viewer.scene.images);
    try { if(med.security) E.data.security = JSON.parse(JSON.stringify(med.security)); } catch(e) {}
    if(!window.EKO_SIM || !window.EKO_SIM.create || !window.EKO_SIMESG || !window.EKO_SIM_CFG || !window.EKO_SIM_CFG.medical) return;
    const token = (window.__ekoMockToken = (window.__ekoMockToken || 0) + 1);
    const CO2 = ['co2KgPerKwh', 'co2FactorId', 'co2FactorDate', 'co2FactorInForceFrom', 'co2FactorUnit', 'co2FactorVersions', 'co2FactorSourceEn', 'co2FactorSourceAr', 'co2FactorNote'];
    let zones = [], beds = [];
    try { zones = JSON.parse(JSON.stringify(((med.heat || {}).zones) || [])); } catch(e) { zones = []; }
    try { beds = (((med.security || {}).evac || {}).beds || []).map(function(b){ return { id: b.id, floor: b.floor, roomGid: b.roomGid }; }); } catch(e) { beds = []; }
    const applyEsg = function(esg, basis){
      if(window.__ekoMockToken !== token) return;
      if(esg) E.data.esg = esg;
      /* A visit before these figures arrive stores an empty pack list. Drop that so the stand-in baseline can load. */
      try {
        const key = 'eko-esg-packs-v1:' + ((E.data && E.data.key) || 'marsa');
        const cur = localStorage.getItem(key);
        if(cur == null || cur === '[]') localStorage.removeItem(key);
      } catch(e) {}
      if(basis){
        E.data.basis = E.data.basis || {};
        CO2.forEach(function(k){ if(basis[k] != null) E.data.basis[k] = basis[k]; });
      }
      try { E.set({}); } catch(e) {}
    };
    /* The month history is a few seconds of arithmetic. It runs off the page thread so Overview stays usable. */
    const onPage = function(){
      if(window.__ekoMockToken !== token) return;
      try {
        const eng = window.EKO_SIM.create(window.EKO_SIM_CFG.medical, { security: { evac: { beds: beds } } }, Date.now());
        applyEsg(window.EKO_SIMESG.esg(eng, { heat: { zones: zones } }), window.EKO_SIMESG.basis(window.EKO_SIM_CFG.medical));
      } catch(e) {}
    };
    let worker = null, got = false;
    const fallback = function(){ if(got || window.__ekoMockToken !== token) return; got = true; onPage(); };
    try {
      if(window.__ekoMockWorker) window.__ekoMockWorker.terminate();
      const src = [
        'self.window = self;',
        'importScripts("/static/dashboard/js/sim/medical-config.js","/static/dashboard/js/sim/medical-engine.js","/static/dashboard/js/sim/medical-esg.js");',
        'onmessage = function(ev){',
        '  var d = ev.data || {};',
        '  var eng = self.EKO_SIM.create(self.EKO_SIM_CFG.medical, { security: { evac: { beds: d.beds || [] } } }, Date.now());',
        '  postMessage({ esg: self.EKO_SIMESG.esg(eng, { heat: { zones: d.zones || [] } }), basis: self.EKO_SIMESG.basis(self.EKO_SIM_CFG.medical) });',
        '};'
      ].join('\n');
      const blob = new Blob([src], { type: 'text/javascript' });
      worker = new Worker(URL.createObjectURL(blob));
      window.__ekoMockWorker = worker;
      worker.onmessage = function(ev){
        if(got || window.__ekoMockToken !== token) return;
        got = true;
        const d = ev.data || {};
        applyEsg(d.esg, d.basis);
        try { worker.terminate(); } catch(e) {}
      };
      worker.onerror = function(){ try { worker.terminate(); } catch(e) {} fallback(); };
      worker.postMessage({ zones: zones, beds: beds });
    } catch(e) { try { if(worker) worker.terminate(); } catch(e2) {} setTimeout(fallback, 0); }
  })();
  /* E15: a fixture instant moved to the load minute (basis.asOfAt); an alarm with raisedAt gets its age and times from it */
  (function oneClock(){
    const cap = Date.parse((E.data.basis || {}).asOfAt || '');
    const shift = isFinite(cap) ? E.nowMs() - cap : 0;
    const ms = iso => { const t = Date.parse(iso || ''); return isFinite(t) ? t + shift : null; };
    E.fxMs = ms;
    (E.data.alarms || []).forEach(a => {
      const r = ms(a.raisedAt); if(r == null) return;
      Object.defineProperty(a, 'raisedAtMs', { value: r, enumerable: false, writable: true, configurable: true });
      Object.defineProperty(a, 'ageH', { get(){ return (E.nowMs() - r) / 36e5; }, enumerable: true, configurable: true });
      Object.defineProperty(a, 'raised', { get(){ return E.clockLabel(r); }, enumerable: true, configurable: true });
      if(a.ack && a.ack.at){ const k = ms(a.ack.at); if(k != null) a.ack = E.makeAck(k, a.ack.who); }
      if(Array.isArray(a.lifecycle)) a.lifecycle = a.lifecycle.map(([step, v, done]) => {
        const row = [step, v, done];
        const when = step === 'Raised' ? () => E.clockLabel(r)
          : step === 'Issued' && v && v.afterMin != null ? () => E.clockLabel(r + v.afterMin * 60000)
          : step === 'Acknowledged' ? () => (a.ack ? a.ack.time + ' · ' + a.ack.who : E.t('emptyDash')) : null;
        if(when) Object.defineProperty(row, 1, { get: when, enumerable: true, configurable: true });
        if(step === 'Acknowledged') Object.defineProperty(row, 2, { get: () => !!a.ack, enumerable: true, configurable: true });
        return row; });
    });
  })();

  const ALARM_SOUNDS = [
    { id: 'chime', key: 'alarmChime', file: 'alarm-chime.wav' },
    { id: 'two', key: 'alarmTwo', file: 'alarm-two-tone.wav' },
    { id: 'triple', key: 'alarmTriple', file: 'alarm-triple.wav' },
    { id: 'bell', key: 'alarmBell', file: 'alarm-bell.wav' },
    { id: 'pulse', key: 'alarmPulse', file: 'alarm-pulse.wav' },
  ];
  const alarmAudio = new Audio();
  let heardAlarms = null;   /* the open list is remembered first, so alarms already on screen do not sound */
  const alarmSoundId = () => {
    const id = ls.get('eko-alarm-snd') || 'chime';
    return ALARM_SOUNDS.some(s => s.id === id) ? id : 'chime';
  };
  const alarmSoundOn = () => ls.get('eko-alarm-snd-on') !== '0';
  const playAlarmSound = () => {
    const sound = ALARM_SOUNDS.find(s => s.id === alarmSoundId()) || ALARM_SOUNDS[0];
    const url = '/static/dashboard/assets/sounds/' + sound.file;
    if (alarmAudio.getAttribute('src') !== url) alarmAudio.src = url;
    alarmAudio.volume = 1;
    alarmAudio.currentTime = 0;
    const played = alarmAudio.play();
    if (played && typeof played.catch === 'function') played.catch(() => {});
  };
  listen(document, 'pointerdown', function unlockAlarm(ev) {
    if (ev.target.closest && ev.target.closest('.stbody[data-tab="alarms"]')) return;
    const url = '/static/dashboard/assets/sounds/' + (ALARM_SOUNDS.find(s => s.id === alarmSoundId()) || ALARM_SOUNDS[0]).file;
    if (alarmAudio.getAttribute('src') !== url) alarmAudio.src = url;
    alarmAudio.volume = 0;
    const played = alarmAudio.play();
    const restore = () => { alarmAudio.pause(); alarmAudio.currentTime = 0; alarmAudio.volume = 1; };
    if (played && typeof played.then === 'function') played.then(restore, restore);
    else restore();
    document.removeEventListener('pointerdown', unlockAlarm, true);
  }, true);
  E.noteAlarms = list => {
    const ids = new Set((list || []).map(a => a && a.id).filter(Boolean));
    if (heardAlarms) {
      let fresh = false;
      ids.forEach(id => { if (!heardAlarms.has(id)) fresh = true; });
      if (fresh && alarmSoundOn()) playAlarmSound();
    }
    heardAlarms = ids;
  };

  E.engine = window.EKO_VIEWER.create(E.data.viewer.engine || 'static');
  E.engine.onCameraChange(() => window.EKO_V.position(E));
  E.engine.onMarkerClick(id => openAlarmMarker(E.alarm(id), 0));
  E.engine.onError(err => console.warn(E.t('engineErr', { msg: err.message })));
  /* E15 port (D180): picking in a 3D engine that resolves a GlobalId to what the shell knows. A camera opens its camera view,
     a reader or door the access view, a bed the evacuation view. (Assets and spaces are handled where they were before.) */
  const hotspot = h => {
    if(!h || typeof h !== 'object') return;
    if(h.kind === 'camera' && window.EKO_SEC) E.set({ born: 'dlg', dlg: 'sec', secDlg: { kind: 'cam', id: h.id } });
    else if(h.kind === 'door'){ E.go('sec-access', 'security', 'access');
      if((E.data.assets || []).some(a => a.id === h.id)) E.set({ born: 'asset', assetSel: h.id, apTab: E.state.apTab || 'alarms', mkPop: null }); }   /* a reader that is also an asset: its panel docks beside the page */
    else if(h.kind === 'bed'){ const bd = (((E.data.security || {}).evac || {}).beds || []).find(x => x.id === h.id);
      E.state.evacBed = h.id; if(bd && bd.floor) E.state.evacLv = bd.floor; E.state.evxView = 'plan';   /* the plan opens on the bed's own level, showing the bed in the plan and in the list */
      E.go('sec-evac', 'security', 'evac');
      const tile = document.querySelector('.evtile[data-on="true"]'), tab = tile && tile.closest('.pfbody');   /* open the page tab that holds the bed list, with the picked bed in view */
      if(tab){ E.set({ pfTab: Object.assign({}, E.state.pfTab || {}, { [E.state.pageId]: tab.id.replace('pfb-' + E.state.pageId + '-', '') }) });
        const shown = document.querySelector('.evtile[data-on="true"]'); if(shown && shown.scrollIntoView) shown.scrollIntoView({ block: 'nearest' }); } }
  };
  if(E.engine.onAssetClick) E.engine.onAssetClick(hotspot);
  /* the Studio sends a 3D pick as a viewer-command with the element's GlobalId (the viewer adapters never fire assetClick): the camera, door reader or bed it names,
     only where the site has that Security view open (a locked or hidden view, Marsa Al Arab's, never opens) */
  const hotspotOf = gid => { const s = E.data.security, open = sub => !(window.EKO_ADDONS && window.EKO_ADDONS.lockFor(E, 'security', sub));
    if(!gid || !s || !window.EKO_SEC) return null;
    const c = (s.cameras || []).find(x => x.gid === gid); if(c) return open('cams') ? { kind: 'camera', id: c.id } : null;
    const dr = (s.doors || []).find(x => x.gid === gid || x.doorGid === gid); if(dr) return open('access') ? { kind: 'door', id: dr.id } : null;
    const bd = ((s.evac || {}).beds || []).find(x => x.gid === gid); return bd && open('evac') ? { kind: 'bed', id: bd.id } : null; };

  /* ------------------------------- theme ---------------------------------- */
  function applyTheme(){
    const m = E.state.themeMode;
    const dark = m === 'auto'
      ? !(matchMedia && matchMedia('(prefers-color-scheme: light)').matches)
      : m === 'dark';
    (window.DASHBOARD_ROOT||document.documentElement).classList.add('tfade');
    (window.DASHBOARD_ROOT||document.documentElement).setAttribute('data-theme', dark ? 'dark' : 'light');
    setTimeout(() => (window.DASHBOARD_ROOT||document.documentElement).classList.remove('tfade'), 350);
  }
  /* D107: the wall's URL carries the display, the context and how it was opened; the exit strips them */
  const wallScope = () => (E.state.pageId === 'portfolio' || E.state.pageId === 'pfsite') ? 'estate' : 'site';
  const WALL_PARAMS = ['display', 'scope', 'via', 'dwell', 'distance', 'brightness', 'motion', 'shifts', 'page', 'scale', 'panel', 'panelIn', 'id', 'open', 'theme', 'lock'];
  function wallUrl(scope, via, id){ const u = new URL(location.href); WALL_PARAMS.forEach(k => u.searchParams.delete(k)); u.searchParams.set('display', 'wall'); u.searchParams.set('scope', scope); if(via) u.searchParams.set('via', via); if(id && id !== 'default') u.searchParams.set('id', id); return u.toString(); }
  /* D129: the global density preference is retired — row density is the table's own Display menu (per grid) */
  const discloseKey = () => 'eko-disclose-' + (((E.data.user || {}).name) || 'user') + '-' + E.role();
  function loadDisclose(){ try{ return JSON.parse(ls.get(discloseKey()) || '{}') || {}; }catch(e){ return {}; } }
  function saveDisclose(){ ls.set(discloseKey(), JSON.stringify(E.state.disclose || {})); }
  function applyLang(){
    (window.DASHBOARD_ROOT||document.documentElement).lang = E.lang;
    (window.DASHBOARD_ROOT||document.documentElement).dir = E.lang === 'ar' ? 'rtl' : 'ltr';
  }

  /* HH:MM of an ISO timestamp in local time (heartbeat ts / lastSample) */
  const hhmmOf = iso => { const d = new Date(iso); return isNaN(d) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  /* a relative age for a heartbeat timestamp, through the plural families; the absolute goes in the tooltip */
  const agoOf = iso => {
    const d = new Date(iso); if(isNaN(d)) return '';
    const sec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    if(sec < 60) return E.t('pfAgo.now');
    const m = Math.floor(sec / 60);
    return m < 60 ? E.t('pfAgo.min', { n: m }) : m < 48 * 60 ? E.t('pfAgo.h', { n: Math.round(m / 60) }) : E.t('pfAgo.d', { n: Math.round(m / 1440) });
  };

  /* E15: a module the nav shows: not hidden; the partner sees Energy and ESG only; the Executive summary for a money role on a site run by the simulation engine */
  /* an add-on module (nav.js "addon") is in the menu only where the project's Dashboard Setup lists it */
  function addonOn(m){
    const setup = configuredDashboard();
    return !m.addon || !!(setup?.modules.includes(m.id) || setup?.lockedPages?.includes(m.id));
  }
  const navVisible = m => !m.hidden && addonOn(m) && (!m.tool || !!configuredDashboard()) && (E.role() !== 'partner' || m.id === 'energy' || m.id === 'esg') && (m.id !== 'exec' || !!(window.EKO_PERSONA && window.EKO_PERSONA.money(E) && E.sim));

  let routeStyle;
  function updateRouteShortcuts(){
    const setup = configuredDashboard();
    if(!setup) return;
    const rules = [];
    const hide = (selector) => rules.push(selector + '{display:none!important}');
    for(const module of E.nav.modules){
      const key = CSS.escape(module.id);
      if(module.hidden || !navVisible(module)) {
        hide(`[data-act="goSub"][data-mod="${key}"],[data-act="goMod"][data-mod="${key}"]`);
      }
      for(const page of (module.subs || []).filter(page => page.hidden)){
        const sub = CSS.escape(page.id);
        const pageId = CSS.escape(page.pageId);
        hide(`[data-act="goSub"][data-mod="${key}"][data-sub="${sub}"]`);
        if(page.pageId !== module.pageId) hide(`[data-act="goSub"][data-page="${pageId}"]`);
        if(module.id === 'security') hide(`[data-act="secGo"][data-sub="${sub}"]`);
      }
    }
    if(!routeStyle) {
      routeStyle = document.createElement('style');
      $('overlays').parentElement.appendChild(routeStyle);
      lifetime?.addEventListener('abort', () => routeStyle.remove(), { once: true });
    }
    const css = rules.join('\n');
    if(routeStyle.textContent !== css) routeStyle.textContent = css;
  }

  /* ------------------------------- top bar -------------------------------- */
  /* E15: a module running on demo data says so (site data: demo.modules, "all" or module ids, "module.sub" for one view).
     E17: on a phone or a tablet in portrait it sits in the page header, where it always fits (css/e17.css shows one of the two) */
  function demoChip(cls){
    const dm = (E.data.demo || {}).modules, m = E.state.module, sb = E.state.sub;
    const on = E.state.pageId !== 'portfolio' && E.state.pageId !== 'pfsite' && (dm === 'all' || (Array.isArray(dm) && (dm.includes(m) || (sb && dm.includes(m + '.' + sb)))));
    /* Live + Demo: a page with no live source at all is demo data, and says so */
    const noLiveSource = ['esg', 'exec'].includes(m) || ['spaces.occ', 'energy.bench', 'energy.fcst'].includes(m + '.' + sb) ||
      (m === 'maintenance' && !window.INJECTED_PROJECT_CONFIG?.fin?.workorderExpr) || (m === 'security' && sb !== 'cams');
    const key = configuredDashboard()?.mode === 'hybrid' && !noLiveSource ? 'demoChipHybrid' : 'demoChip';
    return on ? `<span class="demochip${cls ? ' ' + cls : ''}" data-tip="${esc(E.t(key + 'Tip'))}">${esc(E.t(key))}</span>` : '';
  }
  function topbar(){
    const site = window.EKO_DATA.portfolio.find(p => p.key === 'marsa');
    const siteName = E.lang === 'ar' ? site.nameAr : site.nameEn;
    const crumbPage = E.state.sub || E.state.module;
    const navDoc = E.nav.modules.find(m => m.id === E.state.module);
    return `
    ${C.brandLogo(E)}
    <nav id="crumb" aria-label="${esc(E.t('ariaCrumb'))}">
      <span class="deskonly crumbdt">${esc(E.t('dt'))}</span><span class="deskonly crumbdt" aria-hidden="true">/</span>
      ${E.state.pageId === 'portfolio'
        ? `<span class="crumbbtn crumbhere" aria-current="page">${esc(E.t('pfTitle'))}</span>`
        : E.state.pageId === 'pfsite'
        ? `<button class="crumbbtn cT2" data-act="pfGo">${esc(E.t('pfTitle'))}</button><span aria-hidden="true" class="flexnone">/</span><span class="crumbbtn crumbhere" aria-current="page">${esc((() => { const s = window.EKO_EST && window.EKO_EST.site(E, E.state.pfSite); return s ? window.EKO_PF.name(E, s) : ''; })())}</span>`
        : `${window.EKO_PF && window.EKO_PF.crumb(E) ? `<button class="crumbbtn cT2 deskonly" data-act="pfGo">${esc(E.t('pfTitle'))}</button><span aria-hidden="true" class="flexnone deskonly">/</span>` : ''}<button class="crumbbtn" data-act="dlg" data-v="switcher" aria-haspopup="menu" aria-label="${esc(siteName)}" data-tip="${esc(siteName)}"><span class="crumbico" aria-hidden="true">${icon('map', 16)}</span><span class="crumbname">${esc(siteName)}</span> ${icon('chevR',11)}</button>`}
      ${navDoc && E.state.pageId !== 'portfolio' && E.state.pageId !== 'pfsite' ? `<span aria-hidden="true" class="flexnone">/</span><button class="crumbbtn cT2" data-act="goMod" data-mod="${navDoc.id}" data-page="${esc(navDoc.pageId||'')}">${esc(E.navName(navDoc.id))}</button>` : ''}
      ${(() => { const sb = navDoc && E.state.sub && (navDoc.subs||[]).find(x=>x.id===E.state.sub);
        return sb && E.state.pageId !== 'portfolio' && E.state.pageId !== 'pfsite' ? `<span aria-hidden="true" class="flexnone">/</span><span class="cT2">${esc(E.navName(navDoc.id, sb.id))}</span>` : ''; })()}
      ${demoChip('')}
    </nav>
    <span class="tbdiv deskonly" aria-hidden="true"></span>
    <div class="tbgrp tbstatus" role="group" aria-label="${esc(E.t('alarms'))}">
      ${E.state.pageId === 'portfolio' || E.state.pageId === 'pfsite' ? '' : C.ribbon(E)}
      ${(() => { const setup = configuredDashboard();
        if(setup && setup.mode === 'demo') return '';
        const mode = E.state.offline || (setup && (!setup.hasLiveSource || !window.DashboardData?.connected)) ? 'offline' : E.state.degraded ? 'degraded' : 'online';   /* D121: one truth surface per context — the estate ribbon on estate routes; the pill states the connection */
        /* D124: ONE connection indicator — the sources' state lives in the LIVE pill's tooltip (a source down is the DEGRADED state) */
        const ints = E.data.integrations || [], live = ints.filter(i => /^live$/i.test(i.st || '')).length;
        const srcs = ints.map(i => [i.name, i.proto, E.ph(i.st), E.ph(i.hb)].filter(Boolean).join(' · ')).join('\n');
        /* D130: hover = one line (state, since when, data as of — all heartbeat fields); click = the connection popover */
        const F = window.EKO_PWA && window.EKO_PWA.feed ? window.EKO_PWA.feed() : null, asOf = F && F.ts ? hhmmOf(F.ts) : '';
        const tip = mode === 'offline' ? (asOf ? E.t('connTipOff', { s: E.state.offlineSince || '', t: asOf }) : E.t('connHdrOff', { t: E.state.offlineSince || '' }))
          : mode === 'degraded' ? (asOf ? E.t('connTipDeg', { s: E.state.degradedSince || '', t: asOf }) : E.t('connHdrDeg', { t: E.state.degradedSince || '' }))
          : (asOf ? E.t('connTipOk', { t: asOf }) : E.t('connOk'));
        return `<button class="connpill tipU" data-mode="${mode}" data-act="dlg" data-v="conn" data-tip="${esc(tip)}" aria-label="${esc(tip)}" aria-haspopup="dialog" aria-expanded="${E.state.dlg === 'conn'}"><span class="conndot"></span><span class="conntext">${esc(E.t(mode === 'offline' ? 'connOffline' : mode === 'degraded' ? 'connDegraded' : 'connOk'))}</span></button>`; })()}
    </div>
    <div class="grow"></div>
    <div class="row gap10 tbgrp tbtools">
      <button class="srchbtn deskonly tipU" data-act="dlg" data-v="pal" data-tip="${esc(E.t('searchW'))}" data-kbd="Ctrl K" aria-label="${esc(E.t('searchW'))}" aria-keyshortcuts="Control+K">
        ${icon('search',14)}<span class="grow taS">${esc(E.t('searchW'))}</span></button>
      <span class="clock deskonly tipU" id="clock" data-tip="${esc(E.t('clockTip'))}"></span>
      <span class="tbdiv deskonly" aria-hidden="true"></span>
      ${(() => { const to = E.lang === 'en' ? 'ar' : 'en';   /* D123: one toggle that names the language you switch TO, in its own script (Gulf convention) */
        return `<button class="langbtn tipU" lang="${to}" data-act="lang" data-v="${to}" data-tip="${esc(E.t('langSwitchTip'))}" aria-label="${esc(E.t('langSwitchTip'))}">${esc(E.t('langSwitch'))}</button>`; })()}
      ${(() => { const dark = (window.DASHBOARD_ROOT||document.documentElement).getAttribute('data-theme') !== 'light';   /* D129: one-click light/dark; Auto lives in Settings › Appearance */
        return `<button class="iconbtn tipU themebtn" data-act="themeToggle" data-tip="${esc(E.t(dark ? 'themeToLight' : 'themeToDark'))}" aria-label="${esc(E.t(dark ? 'themeToLight' : 'themeToDark'))}">${icon(dark ? 'sun' : 'moon', 18)}</button>`; })()}
      <button class="iconbtn tipU tbdisp" data-act="dlg" data-v="display" data-tip="${esc(E.t('tbDisplay'))}" aria-label="${esc(E.t('tbDisplay'))}" aria-haspopup="menu" aria-expanded="${E.state.dlg==='display'}">${icon('monitor',18)}</button>
      ${window.EKO_BRIEF ? window.EKO_BRIEF.control(E) : ''}
      <button class="iconbtn tipU" data-act="dlg" data-v="report" data-tip="${esc(E.t('reportsTip'))}" aria-label="${esc(E.t('reportsTip'))}" aria-haspopup="dialog">${icon('doc',18)}</button>
      ${window.EKO_NF ? window.EKO_NF.bell(E) : ''}
      <button class="avatar tipU" data-act="dlg" data-v="menu" data-tip="${esc(E.t('accountTip'))}" aria-haspopup="menu" aria-label="${esc(E.t('accountTip'))}">${esc(E.initials() || '·')}</button>
    </div>`;
  }

  /* ------------------------------- nav rail ------------------------------- */
  function navRail(){
    /* Reports and Notifications (tool entries) open from the top bar, as in the old and the new UI; never in the menu */
    const mods = E.nav.modules.filter(m => navVisible(m) && !m.tool).map(m => {
      const on = E.state.module === m.id ? (E.state.sub ? 'contains' : 'page') : 'none';
      const hasSubs = (m.subs || []).some(sub => !sub.hidden);
      /* D117: the active module shows its sub-items, as the mockup does, until the person folds them away. The collapsed rail shows them as a flyout, only for the module just opened. */
      const open = E.state.navMin ? !!E.state.exp[m.id] : (E.state.navCollapsed !== m.id && (!!E.state.exp[m.id] || E.state.module === m.id));
      const subs = hasSubs && open ? `<div class="nsubs" data-born="${E.state.born==='nsub:'+m.id?1:0}">${m.subs.filter(s => !s.hidden).map(s =>
        s.locked
        ? `<button class="nsub" data-lock="true" data-act="teaser" data-teaser="${esc(s.teaser||s.label)}" data-mod="${m.id}" data-sub="${s.id}">
             <span class="grow taS">${esc(E.navName(m.id, s.id))}</span>${icon('lock',12)}</button>`
        : `<button class="nsub" data-on="${E.state.sub===s.id}" data-act="goSub" data-mod="${m.id}" data-sub="${s.id}" data-page="${esc(s.pageId)}">
           <span class="grow taS">${esc(E.navName(m.id, s.id))}</span>
           ${s.dot?`<span class="ndot" style="background:var(--sev${s.dot[0].toUpperCase()+s.dot.slice(1)})"></span>`:''}</button>`).join('')}</div>` : '';
      return `<div>
        <button class="nvi" data-on="${on}" data-lock="${!!m.locked}" ${E.state.navMin && !subs?`data-tip="${esc(E.navName(m.id))}" data-tipat="end"`:''}
          data-act="${m.locked?'teaser':'goMod'}" data-mod="${m.id}" ${m.teaser?`data-teaser="${m.teaser}"`:''} data-page="${esc(m.pageId||'')}">
          <span class="nvib"></span><span class="nvic">${icon(m.icon,17)}</span>
          <span class="nlbl">${esc(E.navName(m.id))}</span>
          ${!m.locked && m.count === 'alarms' && window.EKO_ACUI ? `<span class="nbadge tMono" data-tip="${esc(E.t('alarmsN', { n: window.EKO_ACUI.count(window.EKO_C.alarmCenterAlarms(E)) }))}">${window.EKO_ACUI.count(window.EKO_C.alarmCenterAlarms(E))}</span>` : ''}
          <span class="nlock tipU" data-tip="${esc(E.t('lockedTip'))}">${icon('lock',13)}</span>
          ${hasSubs && !m.locked ? `<span class="nchevb" data-act="navExp" data-mod="${m.id}"><span class="nchevc"><span class="nchev dirx" data-open="${open}">${icon('chevR',12)}</span></span></span>` : ''}
        </button>${subs}</div>`;
    }).join('');
    return `${mods}
      <div class="navfoot col gap4">
        <button class="nvi" ${E.state.navMin?`data-tip="${esc(E.t('nSettings'))}" data-tipat="end"`:''} data-act="dlg" data-v="settings" aria-haspopup="dialog"><span class="nvic">${icon('tools',16)}</span><span class="nlbl">${esc(E.t('nSettings'))}</span></button>
        <button class="nvi" data-tip="${esc(E.t('nHelp'))}" data-kbd="?" data-tipat="end" aria-keyshortcuts="?" data-act="dlg" data-v="help" aria-haspopup="dialog"><span class="nvic">${icon('help',16)}</span><span class="nlbl">${esc(E.t('nHelp'))}</span></button>
        <button class="nvi" data-tip="${esc(E.t(E.state.navMin?'expandNav':'collapseNav'))}" data-tipat="end" data-kbd="[" aria-keyshortcuts="[" data-act="navMin" aria-label="${esc(E.t(E.state.navMin?'expandNav':'collapseNav'))}">
          <span class="nvic ncv">${icon('chevL2',15)}</span><span class="nlbl">${esc(E.t('collapseNav'))}</span></button>
      </div>`;
  }

  /* ------------------------- page header (stacked, D94) --------------------
     Native pattern: the bottom tabs name the module; this sticky strip names
     the PAGE and carries the module's sub-navigation as scrollable tabs (the
     rail's subs, which the tabs cannot show), plus Model and Ask. */
  function pagehead(){
    const mod = E.nav.modules.find(m => m.id === E.state.module);   /* hidden subs are filtered below (D125) */
    const doc = window.EKO_LAYOUTS[E.state.pageId] || {};
    const landing = ['siteOverview', 'categoryLanding'].includes(doc.archetype);
    const title = E.state.pageId === 'portfolio' ? E.t('pfTitle') : E.state.pageId === 'pfsite' ? ((s => s ? window.EKO_PF.name(E, s) : E.t('pfTitle'))(window.EKO_EST && window.EKO_EST.site(E, E.state.pfSite))) : E.state.pageId === 'reports' ? E.navName('reports') : E.state.pageId === 'report-preview' ? E.t('rpPanelT')
      : E.state.pageId === 'notifications' ? E.navName('notifications') : mod ? E.navName(mod.id, E.state.sub) : E.t('modOverview');
    const visibleSubs = (mod?.subs || []).filter(s => !s.hidden);
    const subs = visibleSubs.length ? [{ home:true, pageId:mod.pageId }].concat(visibleSubs) : [];
    const strip = subs.length ? `<div class="phsubs" role="tablist">${subs.map(s => {
      const on = s.home ? !E.state.sub : E.state.sub === s.id;
      return `<button class="phsub" role="tab" aria-selected="${on}" data-on="${on ? 1 : 0}" data-lock="${!!s.locked}" data-act="${s.locked ? 'teaser' : 'phGo'}" data-mod="${mod.id}" ${s.home ? '' : `data-sub="${s.id}"`} data-page="${esc(s.pageId || mod.pageId || '')}" ${s.teaser ? `data-teaser="${s.teaser}"` : ''}>${esc(s.home ? E.t('phSummary') : E.navName(mod.id, s.id))}${s.locked ? icon('lock', 11) : ''}</button>`; }).join('')}</div>` : '';
    return `<div id="pagehead" data-subs="${subs.length ? 1 : 0}"><div class="phrow"><h1 class="phtitle">${esc(title)}</h1>${demoChip('phdemo')}<span class="grow"></span>
      ${landing ? `<button class="btnG btnSm" data-act="modelFs" data-tip="${esc(E.t('mModelTip'))}">${icon('box', 14)} ${esc(E.t('mModel'))}</button>` : ''}</div>${strip}</div>`;
  }

  /* ------------------------------ phone tabs ------------------------------- */
  function phonePages(){
    return configuredDashboard()?.pageOrder?.some(id => !id.includes('.'))
      ? E.nav.modules.filter(m => navVisible(m) && !m.tool).slice(0, E.nav.phoneTabs.length).map(m => m.id)
      : E.nav.phoneTabs;
  }
  function mobtabs(){
    const tab = id => {
      const m = E.nav.modules.find(x => x.id === id);
      /* the same rule as the rail: a module this site hides (Medical hides Utilities) is not a phone tab */
      if(!m || !navVisible(m)) return '';
      return `<button data-on="${E.state.module===id?'page':'none'}" data-act="goMod" data-mod="${m.id}" data-page="${esc(m.pageId||'')}">
        ${icon(m.locked ? 'lock' : m.icon,18)}<span>${esc(E.navName(m.id, null, m.mobile))}</span></button>`;
    };
    return phonePages().map(tab).join('')
      + `<button data-on="${E.state.mobMore?'page':'none'}" data-act="mobMore">${icon('grid',18)}<span>${esc(E.t('mobMore'))}</span></button>`;
  }

  /* ------------------------------- overlays -------------------------------- */
  /* E17: asset tags in the overlays (the Brief, the sheets) never break at their hyphen */
  function overlays(){
    const html = C.customizeKpis(overlays0());
    return window.EKO_HIT ? window.EKO_HIT.nb(html) : html;
  }
  function overlays0(){
    const d = E.state.dlg;
    let out = '';
    if(E.state.mobMore){
      out += `<div class="scrim" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div><div class="dlg" data-born="${E.state.born==='dlg'?1:0}" role="dialog" aria-label="${esc(E.t('moreT'))}">
        <div class="draghandle"></div><div class="dlghead"><h2>${esc(E.t('moreT'))}</h2></div>
        <div class="mlangrow" role="group" aria-label="${esc(E.t('menuLang'))}">
          <span class="tLbl">${esc(E.t('menuLang'))}</span>
          <div class="langgrp">
            <button class="seg" data-on="${E.lang==='en'}" data-act="lang" data-v="en">EN</button>
            <button class="seg" data-on="${E.lang==='ar'}" data-act="lang" data-v="ar">عربي</button>
          </div></div>
        <div class="col gap4">${E.nav.modules.filter(m=>!phonePages().includes(m.id) && navVisible(m) && !m.tool).map(m =>
          `<button class="nvi" data-lock="${!!m.locked}" data-act="${m.locked?'teaser':'goMod'}" data-mod="${m.id}" ${m.teaser?`data-teaser="${m.teaser}"`:''} data-page="${esc(m.pageId||'')}">
             <span class="nvic">${icon(m.icon,17)}</span><span class="nlbl">${esc(E.navName(m.id))}</span>
             <span class="nlock">${icon('lock',13)}</span></button>`).join('')}
          ${configuredDashboard() ? '' : `<button class="nvi" data-act="rpHub"><span class="nvic">${icon('doc',17)}</span><span class="nlbl">${esc(E.t('rpHubT'))}</span></button>
          <button class="nvi" data-act="nfPage"><span class="nvic">${icon('bell',17)}</span><span class="nlbl">${esc(E.t('nfTitle'))}</span></button>`}
          <button class="nvi" data-act="dlg" data-v="help" aria-haspopup="dialog"><span class="nvic">${icon('help',17)}</span><span class="nlbl">${esc(E.t('hpTitle'))}</span></button></div></div>`;
    }
    if(E.state.signedOut){ const lost = E.state.signedOutWhy === 'lost', tk = lost ? 'sessionLostT' : 'signedOutT', f = hostSignIn() && E.state.signInForm;
      const act = f ? `<form class="signinform">
          <label class="rpfld"><span class="tCap">${esc(E.t('signInServer'))}</span><input class="dgfin" name="server" type="text" dir="ltr" autocomplete="url" required value="${esc(f.server)}"></label>
          <label class="rpfld"><span class="tCap">${esc(E.t('signInUser'))}</span><input class="dgfin" name="user" type="text" dir="auto" autocomplete="username" required value="${esc(f.user)}"></label>
          <label class="rpfld"><span class="tCap">${esc(E.t('signInPass'))}</span><input class="dgfin" name="pass" type="password" dir="ltr" autocomplete="current-password" required></label>
          ${f.err ? `<p class="tCap signinerr" role="alert">${esc(E.t(SIGN_IN_ERRORS[f.err] || 'signInFailed'))}</p>` : ''}
          <button class="btnP" type="submit"${f.busy ? ' disabled' : ''}>${esc(E.t(f.busy ? 'signingIn' : 'signIn'))}</button></form>`
        : `<div class="row gap8"><button class="btnP" data-act="signIn">${esc(E.t('signIn'))}</button></div>`;
      return `<div class="scrim"></div><div class="dlg dlgsignin" role="dialog" aria-modal="true" aria-label="${esc(E.t(tk))}">
        <div class="dlghead"><h2>${esc(E.t(tk))}</h2></div><p class="tCap">${esc(E.t(lost ? 'sessionLostD' : 'signedOutD'))}</p>${act}</div>`; }   /* D129 */
    if(window.EKO_BRIEF) out += window.EKO_BRIEF.overlay(E);   /* E15: the Brief floats over the page, a transient surface */
    if(window.EKO_AI) out += window.EKO_AI.launcher(E) + window.EKO_AI.panel(E);   /* D132/D133: the launcher, the scrim and the conversation, with or without a dialog */
    if(!d) return out + (window.EKO_POINT_CONTROL ? window.EKO_POINT_CONTROL.overlay(E) : '') + (window.EKO_CTL ? window.EKO_CTL.overlays(E) : '') + (window.EKO_NF ? window.EKO_NF.overlays(E) : '') + (window.EKO_PWA ? window.EKO_PWA.overlays(E) : '');
    if(d === 'display'){
      /* D107: the Display control — workstation or the control-room wall */
      const scope = wallScope();
      out += `<div class="scrim scrimclear" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="dlg dlgdrop dropEnd dispmenu" data-born="${E.state.born==='dlg'?1:0}" role="menu" aria-label="${esc(E.t('tbDisplay'))}">
        <div class="draghandle"></div>
        <div class="acchead">${esc(E.t('tbDisplay'))}</div>
        <button class="accitem disprow" role="menuitemradio" aria-checked="true" data-act="closeDlg">${icon('check',15)}<span class="grow taS">${esc(E.t('dispWork'))}</span></button>
        <button class="accitem disprow" role="menuitemradio" aria-checked="false" data-act="wallOpen" data-tip="${esc(E.t(scope === 'estate' ? 'dispWallDEstate' : 'dispWallD'))}">${icon('monitor',15)}<span class="grow taS">${esc(E.t('dispWall'))}</span></button>
        <div class="accsep" role="separator"></div>
        <button class="accitem" role="menuitem" data-act="dlg" data-v="wallcfg" data-tip="${esc(E.t('dispSettingsD'))}">${icon('settings',15)}<span class="grow taS">${esc(E.t('dispSettings'))}</span></button>
      </div>`;
    } else if(d === 'wallcfg'){
      /* D109: the control room's setup surface — per display, kept on this workstation, never a control on the wall itself */
      const Wl = window.EKO_WALL, id = E.state.wallCfgId || 'default', s = Wl.settingsFor(E, id);
      const SW = s.panelW || (window.screen && screen.width) || window.innerWidth, SH = s.panelH || (window.screen && screen.height) || window.innerHeight;
      const L = Wl.ladderFor(s, SW, SH), t = E.t.bind(E);
      const num = (k, lblKey, min, max, step, unitKey) => `<label class="rpfld"><span class="tCap">${esc(t(lblKey))}</span><span class="row gap6 aiC"><input type="number" class="dgfin wcfin" data-chg="wallCfg" data-k="${k}" value="${esc(String(s[k]))}" min="${min}" max="${max}" step="${step}" aria-label="${esc(t(lblKey))}"><span class="tCap">${esc(t(unitKey))}</span></span></label>`;
      const cur = s.panelW ? `${s.panelW}x${s.panelH}` : 'auto';
      const panelOpts = [['auto', t('wallCfgAuto', { w: (window.screen && screen.width) || window.innerWidth, h: (window.screen && screen.height) || window.innerHeight })], ['1920x1080', '1920 × 1080'], ['2560x1440', '2560 × 1440'], ['3840x2160', '3840 × 2160']];
      const scopeNow = wallScope(), panesFor = scopeNow === 'estate' ? ['map', 'board', 'model'] : ['model', 'trend', 'rate', 'work'];
      out += `<div class="scrim" data-act="closeDlg"></div>
      <div class="dlg wcfg" role="dialog" aria-label="${esc(t('wallCfgTitle'))}"><div class="dgmhead"><h3>${esc(t('wallCfgTitle'))}</h3><button class="iconbtn msA" data-act="closeDlg" aria-label="${esc(t('close'))}">${icon('x', 13)}</button></div>
        <p class="tCap">${esc(t('wallCfgIntro'))}</p>
        <div class="wcfgrid">
          <label class="rpfld"><span class="tCap">${esc(t('wallCfgDisplay'))}</span><input type="text" class="dgfin" data-chg="wallCfgId" value="${esc(id)}" aria-label="${esc(t('wallCfgDisplay'))}"></label>
          <label class="rpfld"><span class="tCap">${esc(t('wallCfgPanel'))}</span><select class="rpf" data-chg="wallCfg" data-k="panel" aria-label="${esc(t('wallCfgPanel'))}">${panelOpts.map(o => `<option value="${o[0]}"${o[0] === cur ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>
          ${num('viewingDistance', 'wallCfgDistance', 1, 30, 0.5, 'wallCfgM')}
          ${num('panelIn', 'wallCfgPanelIn', 20, 300, 1, 'wallCfgIn')}
          ${num('scale', 'wallCfgScale', 0.5, 2, 0.05, 'wallCfgX')}
          ${num('wallBrightness', 'wallCfgBright', 30, 100, 5, 'wallCfgPct')}
          ${num('dwellMain', 'wallCfgDwell', 5, 300, 5, 'wallCfgS')}
          ${num('dwellModel', 'wallCfgDwellModel', 5, 300, 5, 'wallCfgS')}
        </div>
        <div class="rpfld"><span class="tCap">${esc(t('wallCfgPanes'))}</span><div class="wcfpanes">${panesFor.map(p => `<label class="row gap6 aiC"><input type="checkbox" class="dgfck" data-chg="wallCfgPane" value="${p}"${s.panes.includes(p) ? ' checked' : ''}><span>${esc(t('wall.pane.' + p))}</span></label>`).join('')}</div></div>
        <div class="wcfread"><b>${esc(t('wallCfgReadout', { body: L.body, floor: L.floor, d: s.viewingDistance, w: SW, h: SH, lines: L.lines }))}</b><span class="tCap">${esc(t(L.lines < 30 ? 'wallCfgTight' : 'wallCfgRoomy'))}</span>${s.saved ? `<span class="tCap">${esc(t('wallCfgSaved'))}</span>` : ''}</div>
        <div class="row gap8 jcE wcfoot"><button class="btnG btnSm" data-act="wallCfgReset">${esc(t('wallCfgReset'))}</button><button class="btnP btnSm" data-act="wallOpen">${esc(t('wallCfgOpen'))}</button></div>
      </div>`;
    } else if(d === 'menu'){
      /* D85/D107: the account MENU — headed sections, a description under every setting. */
      const seg = (grp, v, lbl, on, tip) => `<button class="seg" data-on="${on}" data-act="${grp}" data-v="${v}" aria-pressed="${on}"${tip ? ` data-tip="${esc(tip)}"` : ''}>${esc(lbl)}</button>`;
      const u = E.data.user || {};
      const roleKey = { superuser:'roleSuperUser', technician:'roleTechnician', engineer:'roleEngineer', executive:'roleExecutive', security:'roleSecurity', manager:'roleManager' }[E.role()] || 'roleTechnician';
      const previewing = !!E.state.rolePreview && E.state.rolePreview !== u.role;
      /* D129: the account menu is IDENTITY and ACCOUNT ACTIONS — name and role, Sign out — plus the demo
         section in demo builds. Theme is the top-bar toggle and Settings › Appearance; language is the
         top-bar toggle; density is the table's Display menu; Edit layout sits with the cards; Reset layout
         is Settings › Appearance; shortcuts and legend are Help; the wall is the Display control; modules
         are Settings › Administration; saved portfolio views are the portfolio's Views menu. */
      const row = (lblKey, descKey, control, kbd, asTip) => `<div class="accrow"${asTip && descKey ? ` data-tip="${esc(E.t(descKey))}"` : ''}><div class="acclblw"><span class="acclbl">${esc(E.t(lblKey))}${kbd ? ` <span class="kbd">${kbd}</span>` : ''}</span></div>${control}</div>`;
      const item = (act, v, ic, lblKey, descKey, extra, kbd, asTip) => `<button class="accitem" role="menuitem" data-act="${act}"${v ? ` data-v="${v}"` : ''}${extra || ''}${asTip && descKey ? ` data-tip="${esc(E.t(descKey))}"` : ''}>${icon(ic,15)}<span class="grow taS">${esc(E.t(lblKey))}</span>${kbd ? `<span class="kbd">${kbd}</span>` : ''}</button>`;
      const demo = !!(window.EKO_BUILD && window.EKO_BUILD.demo);
      out += `<div class="scrim scrimclear" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="dlg dlgdrop dropEnd accmenu" data-born="${E.state.born==='dlg'?1:0}" role="menu" aria-label="${esc(E.t('accountTip'))}">
        <div class="draghandle"></div>
        <div class="accid"><span class="avatar accavatar" aria-hidden="true">${esc(E.initials() || '·')}</span><div class="col accwho"><b>${esc(E.lang==='ar' ? (u.nameAr||u.name||'') : (u.name||''))}</b><span class="accrole">${esc(E.t(roleKey))}${previewing ? ` <span class="accprev">${esc(E.t('rolePreviewTag'))}</span>` : ''}</span></div></div>
        ${demo ? `<div class="accdemobox" data-tip="${esc(E.t('demoRoleNote'))}"><span class="accdemolbl"><span class="accdemotag">${esc(E.t('menuDemo'))}</span>${esc(E.t(window.EKO_PERSONA ? 'per.viewAs' : 'demoRole'))}</span>
          ${window.EKO_PERSONA ? window.EKO_PERSONA.menu(E) : `<div class="segbox row accsegs">${['technician','engineer','executive'].map(r => seg('rolePreview', r, E.t({ technician:'roleTechnician', engineer:'roleEngineer', executive:'roleExecutive' }[r]), E.role() === r)).join('')}</div>`}
          ${(E.data.roles || {}).superuser ? `<div class="segbox row accsegs">${seg('rolePreview', 'superuser', E.t('roleSuperUser'), E.role() === 'superuser')}</div>` : ''}
          ${(E.data.demoUsers || []).length && window.EKO_HO && window.EKO_HO.enabled() ? `<span class="accdemolbl accdemolbl2" data-tip="${esc(E.t('demoUserTip'))}">${esc(E.t('demoUser'))}</span>
          <div class="segbox row accsegs accsegwrap">${E.data.demoUsers.map(p => seg('previewUser', p.name, E.lang === 'ar' ? (p.nameAr || p.name) : E.person(p.name, 'bare'), u.name === p.name, E.t('demoUserTip'))).join('')}</div>
          <span class="accdemolbl accdemolbl2" data-tip="${esc(E.t('demoClockTip'))}">${esc(E.t('demoClock'))}</span>
          <div class="segbox row accsegs">${['now', 'next'].map(k => seg('hoClock', k, E.t('demoClock.' + k), (E.state.hoClock || 'now') === k, E.t('demoClockTip'))).join('')}</div>` : ''}</div>` : ''}
        ${window.EKO_BRIEF && !E.state.wall ? `<button class="accitem accbrief" role="menuitem" data-act="cuOpen" data-tip="${esc(E.t('cu.openD'))}"><span class="aiglyph">${icon('spark',15)}</span><span class="grow taS">${esc(E.t('cu.title'))}</span></button>` : ''}
        ${window.EKO_HO && !E.state.wall && window.EKO_HO.canPrepare() ? `<button class="accitem" role="menuitem" data-act="hoPrepare" data-tip="${esc(E.t('ho.prepD'))}">${icon('doc',15)}<span class="grow taS">${esc(E.t('ho.prepare'))}</span></button>` : ''}
        ${window.EKO_HO && !E.state.wall && window.EKO_HO.enabled() && E.can('canReviewHandovers') ? `<button class="accitem" role="menuitem" data-act="hoReview" data-tip="${esc(E.t('ho.reviewD'))}">${icon('layers',15)}<span class="grow taS">${esc(E.t('ho.review'))}</span></button>` : ''}
        <div class="accfoot"><button class="btnG accsignout" role="menuitem" data-act="signOut" data-tip="${esc(E.t('signOutD'))}">${esc(E.t('signOut'))}</button></div>
      </div>`;
    } else if(d === 'handover'){
      out += window.EKO_HO ? window.EKO_HO.dialog(E) : '';          /* E15: prepare, read, receive, review */
    } else if(d === 'report'){
      out += window.EKO_RV.panel(E);                              /* D88/D92 quick launcher */
    } else if(d === 'rpconfirm'){
      out += window.EKO_RV.confirmDialog(E);                      /* D92: what was understood */
    } else if(d === 'help'){
      /* D78/D79: Help — a fixed head (title, search, Legend | Shortcuts) over a
         scrolling body. The legend renders js/layouts/help.js; the shortcuts
         tab lists every key. */
      const H = window.EKO_LAYOUTS.help, tab = E.state.helpTab === 'keys' ? 'keys' : 'legend';
      const glyph = g => g.kind === 'sev' ? C.sevGlyph(g.sev, !!g.ack, 16, !!g.marker)
        : g.kind === 'icon' ? icon(g.name, 16)
        : g.kind === 'badge' ? `<span class="cbadge" data-sev="${esc(g.sev||'medium')}">${esc(g.text)}</span>`
        : `<span class="hpword">${esc(E.t(g.key))}</span>`;
      const row = (lbl, keys) => `<div class="aprow hpkey"><dt>${esc(E.t(lbl))}</dt><dd class="row gap4">${keys.map(k=>`<span class="kbd">${esc(k)}</span>`).join('')}</dd></div>`;
      const legend = H.sections.map(s => `<div class="hpsec"><span class="tLbl seclbl">${esc(E.t(s.t))}</span>
          ${s.items.map(it => `<div class="hprow" data-q="${esc((E.t(it.t)+' '+E.t(it.b)).toLowerCase())}"><span class="hpg">${it.g.kind === 'word' ? '' : glyph(it.g)}</span>
            <div class="hpbody">${it.g.kind === 'word' ? glyph(it.g) : ''}<b>${esc(E.t(it.t))}</b><span>${esc(E.t(it.b))}</span></div></div>`).join('')}</div>`).join('');
      const keys = `<div class="hpsec"><span class="tLbl seclbl">${esc(E.t('kbNavH'))}</span>
        ${row('kbCollapse',['['])}${row('searchW',['Ctrl','K'])}${row('askTitle',['Ctrl','/'])}${row('hpTitle',['?'])}${row('kbClose',['Esc'])}</div>
        <div class="hpsec"><span class="tLbl seclbl">${esc(E.t('kbViewH'))}</span>
        ${row('kbTheme',['T'])}${row('kbArabic',['Shift','R'])}</div>
        <div class="hpsec"><span class="tLbl seclbl">${esc(E.t('kbViewerH'))}</span>
        ${window.EKO_LAYOUTS.tools.all.filter(t => t.kind !== 'more').map(t => row(t.label,[t.key])).join('')}${row('vbarCollapse',[window.EKO_LAYOUTS.tools.expandKey])}${row('kbEscSelect',['Esc'])}</div>
        <div class="hpsec"><span class="tLbl seclbl">${esc(E.t('kbTlH'))}</span>
        ${row('kbBackLive',['End'])}</div>`;
      out += `<div class="scrim" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="dlg dlghelp" data-born="${E.state.born==='dlg'?1:0}" role="dialog" aria-label="${esc(E.t('hpTitle'))}">
        <div class="hphead">
          <div class="draghandle"></div><div class="dlghead"><h2>${esc(E.t('hpTitle'))}</h2>
          <button class="iconbtn msA" data-act="closeDlg" aria-label="${esc(E.t('close'))}">${icon('x',14)}</button></div>
          <div class="segbox row hptabs" role="tablist">
            <button class="seg" role="tab" data-on="${tab==='legend'}" aria-selected="${tab==='legend'}" data-act="helpTab" data-v="legend">${esc(E.t('hpTabLegend'))}</button>
            <button class="seg" role="tab" data-on="${tab==='keys'}" aria-selected="${tab==='keys'}" data-act="helpTab" data-v="keys">${esc(E.t('kbTitle'))}</button></div>
          ${tab==='legend' ? `<input class="vpq hpq" type="search" placeholder="${esc(E.t('hpFind'))}" aria-label="${esc(E.t('hpFind'))}" autocomplete="off">` : ''}
        </div>
        <div class="hpscroll" role="tabpanel">${tab==='legend' ? legend : keys}</div></div>`;
    } else if(d === 'teaser'){
      out += window.EKO_ADDONS.dialog(E);                          /* D125: one add-on dialog from the catalogue */
    /* E15 port: the ESG, operations and security dialogs */
    } else if(d === 'esg' && window.EKO_ESG){ out += window.EKO_ESG.dialog(E);               /* D175: the ESG detail popovers (depth three) */
    } else if(d === 'ops' && window.EKO_OPS){ out += window.EKO_OPS.dialog(E);               /* D182: every number is a door */
    } else if(d === 'sec' && window.EKO_SEC){ out += window.EKO_SEC.dialog(E);               /* D180: the security event, camera and bed dialogs */
    } else if(d === 'esgfp' && window.EKO_ESG){ out += window.EKO_ESG.factorPop(E);          /* D176 C7: the factor chip's popover */
    } else if(d === 'addons' || d === 'settings'){
      const esgOn = !!(window.EKO_ESG && window.EKO_ESG.active(E));   /* E15 port (D175): Targets and Baselines, where ESG is active */
      const tabs = [
        ['appearance', 'stAppearance'], ['alarms', 'alarms'], ['system', 'stSystem'],
        ['administration', 'accAdmin'], ['security', 'stSecurity'],
      ];
      if(esgOn) tabs.push(['targets', 'stTargets']);
      const tab = d === 'addons' ? 'administration' : (tabs.some(([id]) => id === E.state.settingsTab) ? E.state.settingsTab : 'appearance');
      const segT = (v, lbl, on) => `<button class="seg" data-on="${on}" data-act="theme" data-v="${v}" aria-pressed="${on}">${esc(lbl)}</button>`;
      const tabBtn = ([v, key]) => `<button class="seg" id="st-tab-${v}" role="tab" data-on="${tab === v}" aria-selected="${tab === v}" aria-controls="st-panel" data-act="settingsTab" data-v="${v}">${esc(E.t(key))}</button>`;
      let body = '';
      if(tab === 'appearance'){
        body = `<div class="strow"><div class="col grow"><b>${esc(E.t('menuTheme'))}</b><span class="tCap">${esc(E.t('themeD'))}</span></div>
            <div class="segbox row">${segT('auto', E.t('thAuto'), E.state.themeMode==='auto')}${segT('light', E.t('thLight'), E.state.themeMode==='light')}${segT('dark', E.t('thDark'), E.state.themeMode==='dark')}</div></div>
          <div class="strow"><div class="col grow"><b>${esc(E.t('stLayout'))}</b><span class="tCap">${esc(E.t('resetD'))}</span></div>
            ${E.state.rlAsk ? `<button class="btnG btnSm accwarn" data-act="resetLayout2">${esc(E.t('resetLayoutConfirm'))}</button>` : `<button class="btnG btnSm" data-act="resetLayout">${esc(E.t('resetLayout'))}</button>`}</div>`;
      } else if(tab === 'alarms'){
        const tone = alarmSoundId();
        body = `<div class="strow">
            <div class="col grow"><label for="st-alarm-sound"><b>${esc(E.t('alarmSnd'))}</b></label>
              <span id="st-alarm-sound-help" class="tCap">${esc(E.t('alarmSndTip'))}</span></div>
            <input type="checkbox" id="st-alarm-sound" data-chg="alarmSnd" aria-describedby="st-alarm-sound-help"${alarmSoundOn() ? ' checked' : ''}>
          </div>
          <div class="strow">
            <label for="st-alarm-tone" class="grow"><b>${esc(E.t('alarmSndPick'))}</b></label>
            <select id="st-alarm-tone" class="st-alarm-tone" data-chg="alarmSndPick">
              ${ALARM_SOUNDS.map(sound => `<option value="${sound.id}"${sound.id === tone ? ' selected' : ''}>${esc(E.t(sound.key))}</option>`).join('')}
            </select>
          </div>`;
      } else if(tab === 'system'){
        /* D131: System — the connection's sources (heartbeat fields) and the configured integrations (data.integrations), read-only */
        const F = window.EKO_PWA && window.EKO_PWA.feed ? window.EKO_PWA.feed() : { mode:'online', sources:[], hbMs:15000, timeoutMs:5000 };
        const rank = st => ({ disconnected:0, down:0, error:0, stale:1, ok:2 })[st] ?? 1;
        const srcName = id => { const k = 'src.' + id, t = E.t(k); return t === k ? String(id).toUpperCase() : t; };
        const chipKey = st => ['ok', 'stale', 'disconnected', 'error', 'down'].includes(st) ? 'hb.' + st : null;
        const head = F.mode === 'offline' ? E.t('connHdrOff', { t: E.state.offlineSince || '' }) : F.mode === 'degraded' ? E.t('connHdrDeg', { t: E.state.degradedSince || '' }) : E.t('connOk');
        const srows = F.sources.slice().sort((x, y) => rank(x.status) - rank(y.status)).map(src => `<div class="hbrow" data-st="${esc(src.status)}"><span class="hbname">${esc(srcName(src.id))}</span><span class="hbchip" data-st="${esc(src.status)}">${esc(chipKey(src.status) ? E.t(chipKey(src.status)) : src.status)}</span>${src.lastSample ? `<span class="hbago tMonoS tipU" data-tip="${esc(E.t('hbLastSample', { t: new Date(src.lastSample).toLocaleString(E.lang === 'ar' ? 'ar-AE' : 'en-GB') }))}">${esc(agoOf(src.lastSample))}</span>` : `<span class="hbago tMonoS">${esc(E.t('emptyDash'))}</span>`}</div>`).join('');
        const ints = E.data.integrations || [];
        const irows = ints.map(i => `<tr><td>${esc(i.name)}</td><td class="tMonoS">${esc(i.proto || '')}</td><td>${esc(E.ph(i.st || ''))}</td><td class="tMonoS">${esc(E.ph(i.hb || ''))}</td><td class="tMonoS">${esc(E.ph(i.pts || ''))}</td></tr>`).join('');
        body = `<div class="stsys"><div class="hbhead"><span class="conndot" data-mode="${esc(F.mode)}"></span><b>${esc(head)}</b></div>
            <div class="tLbl hblbl">${esc(E.t('connSources'))}</div>${srows || `<p class="tCap hbnote">${esc(E.t(F.served === false ? 'connLocal' : F.mode === 'offline' ? 'connNoHb' : 'connWaiting'))}</p>`}
            <p class="tCap stsysnote">${esc(E.t('stSysCheck', { i: Math.round(F.hbMs / 1000), o: Math.round(F.timeoutMs / 1000) }))}</p>
            <div class="tLbl hblbl">${esc(E.t('stSysInteg'))}</div>
            ${irows ? `<div class="audwrap"><table class="audt stinteg"><thead><tr><th>${esc(E.t('intCol.name'))}</th><th>${esc(E.t('intCol.proto'))}</th><th>${esc(E.t('intCol.st'))}</th><th>${esc(E.t('intCol.hb'))}</th><th>${esc(E.t('intCol.pts'))}</th></tr></thead><tbody>${irows}</tbody></table></div>` : `<p class="tCap hbnote">${esc(E.t('stSysNoInteg'))}</p>`}
          </div>`;
      } else if(tab === 'administration'){ body = window.EKO_ADDONS ? window.EKO_ADDONS.adminBody(E) : ''; }
      else if(tab === 'targets'){ body = window.EKO_ESG.settingsBody(E); }   /* E15 port (D175) */
      else { body = window.EKO_CTL && window.EKO_CTL.securityBody ? window.EKO_CTL.securityBody(E) : ''; }
      out += `<div class="scrim" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="dlg dlgsettings" data-born="${E.state.born==='dlg'?1:0}" role="dialog" aria-label="${esc(E.t('stTitle'))}">
        <div class="draghandle"></div><div class="dlghead"><h2>${esc(E.t('stTitle'))}</h2>
        <button class="iconbtn msA" data-act="closeDlg" aria-label="${esc(E.t('close'))}">${icon('x',14)}</button></div>
        <div class="segbox row sttabs" role="tablist">${tabs.map(tabBtn).join('')}</div>
        <div class="stbody" id="st-panel" role="tabpanel" aria-labelledby="st-tab-${tab}" data-tab="${tab}">${body}</div>
      </div>`;
    } else if(d === 'conn'){
      /* D130: the connection popover — informational, built only from the heartbeat contract:
         ok, ts, feed.status, feed.sources.<id>.status, feed.sources.<id>.lastSample, plus the
         client's interval and timeout. No control, no retry, no chart, no log. */
      const F = window.EKO_PWA && window.EKO_PWA.feed ? window.EKO_PWA.feed() : { mode:'online', sources:[], ts:null, hbMs:15000, timeoutMs:5000 };
      const mode = F.mode, rank = st => ({ disconnected:0, down:0, error:0, stale:1, ok:2 })[st] ?? 1;
      const srcName = id => { const k = 'src.' + id, t = E.t(k); return t === k ? String(id).toUpperCase() : t; };
      const chipKey = st => ['ok', 'stale', 'disconnected', 'error', 'down'].includes(st) ? 'hb.' + st : null;
      const rows = F.sources.slice().sort((x, y) => rank(x.status) - rank(y.status)).map(src => `<div class="hbrow" data-st="${esc(src.status)}">
          <span class="hbname">${esc(srcName(src.id))}</span>
          <span class="hbchip" data-st="${esc(src.status)}">${esc(chipKey(src.status) ? E.t(chipKey(src.status)) : src.status)}</span>
          ${src.lastSample ? `<span class="hbago tMonoS tipU" data-tip="${esc(E.t('hbLastSample', { t: new Date(src.lastSample).toLocaleString(E.lang === 'ar' ? 'ar-AE' : 'en-GB') }))}">${esc(agoOf(src.lastSample))}</span>` : `<span class="hbago tMonoS">${esc(E.t('emptyDash'))}</span>`}
        </div>`).join('');
      const head = mode === 'offline' ? E.t('connHdrOff', { t: E.state.offlineSince || '' }) : mode === 'degraded' ? E.t('connHdrDeg', { t: E.state.degradedSince || '' }) : E.t('connOk');
      out += `<div class="scrim scrimclear" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="dlg dlgdrop dropMid connpop" data-born="${E.state.born==='dlg'?1:0}" data-mode="${mode}" role="dialog" aria-label="${esc(E.t('connTitle'))}">
        <div class="draghandle"></div>
        <div class="hbhead"><span class="conndot" data-mode="${mode}"></span><b>${esc(head)}</b><button class="iconbtn msA" data-act="closeDlg" aria-label="${esc(E.t('close'))}">${icon('x',13)}</button></div>
        ${mode === 'offline' && F.ts ? `<p class="tCap hbnote">${esc(E.t('connLastHb', { t: hhmmOf(F.ts) }))}</p>` : ''}
        <div class="tLbl hblbl">${esc(E.t('connSources'))}</div>
        ${rows || `<p class="tCap hbnote">${esc(E.t(F.served === false ? 'connLocal' : mode === 'offline' ? 'connNoHb' : 'connWaiting'))}</p>`}
        <div class="hbfoot"><span>${esc(E.t('connChecked', { i: Math.round(F.hbMs / 1000) }))}</span><button class="statlink" data-act="dlg" data-v="settings" data-stab="system">${esc(E.t('connHealth'))}</button></div>
      </div>`;
    } else if(d === 'signout'){
      out += `<div class="scrim" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="dlg dlgsignout" data-born="${E.state.born==='dlg'?1:0}" role="dialog" aria-label="${esc(E.t('signOutQ'))}">
        <div class="draghandle"></div><div class="dlghead"><h2>${esc(E.t('signOutQ'))}</h2>
        <button class="iconbtn msA" data-act="closeDlg" aria-label="${esc(E.t('close'))}">${icon('x',14)}</button></div>
        <p class="tCap">${esc(E.t('signOutNote'))}</p>
        <div class="row gap8"><button class="btnP" data-act="signOut2">${esc(E.t('signOut'))}</button><button class="btnG" data-act="closeDlg">${esc(E.t('cancelW'))}</button></div>
      </div>`;
    } else if(d === 'alerts'){
      /* D81: head · filter bar · scrolling list · footer. Chips carry the
         SITE counts (the canonical-12 law: filters never change counts). */
      const hid = E.state.alarmF.sev, counts = E.alarmCounts();
      const details = E.state.alertDetails !== false;
      const severityOrder = { critical:0, high:1, medium:2 };
      const age = a => Number.isFinite(a.ageH) ? a.ageH : Infinity;
      const vis = E.visAlarms().filter(a => !C.alarmReturned(a)).sort((a, b) =>
        Number(C.alarmShelved(a)) - Number(C.alarmShelved(b)) ||
        (severityOrder[a.sev] ?? 2) - (severityOrder[b.sev] ?? 2) || age(a) - age(b));
      const chip = (sev, key) => `<button class="acchip" data-on="${!hid.has(sev)}" data-act="fltSev" data-v="${sev}" aria-pressed="${!hid.has(sev)}"
        data-tip="${esc(E.t(hid.has(sev) ? 'acChipShow' : 'acChipHide', { s: E.t(key) }))}">${C.sevGlyph(sev,false,14)}<span>${esc(E.t(key))}</span><span class="acn">${counts.bySeverity[sev]}</span></button>`;
      const ackChip = `<button class="acchip" data-on="${E.state.showAcked}" data-act="ackTgl" aria-pressed="${E.state.showAcked}"
        data-tip="${esc(E.t(E.state.showAcked ? 'acAckHide' : 'acAckShow'))}">${C.sevGlyph('medium',true,14)}<span>${esc(E.t('acAckShort'))}</span><span class="acn">${counts.acknowledged}</span></button>`;
      const filtered = hid.size > 0 || !E.state.showAcked;
      const assets = new Map(E.data.assets.map(asset => [asset.id, asset]));
      const rows = vis.map(a => {
        const shelved = C.alarmShelved(a), parts = E.alarmParts(a, false);
        const main = parts.main || E.loc(a, 'plain'), sub = details && parts.sub && parts.sub !== main ? parts.sub : '';
        const asset = assets.get(a.asset);
        const name = (E.lang === 'ar' && asset?.nameAr) || asset?.nameEn || asset?.displayName || '';
        const tag = !name || !name.includes(a.asset) ? `<bdi class="actag">${esc(a.asset)}</bdi>` : '';
        return `<button class="acalr" data-key="${esc(a.id)}" data-act="alertGo" data-asset="${esc(a.asset)}" data-alarm="${esc(a.id)}">
          <span data-tip="${esc(C.sevTipFor(E, a))}">${C.sevGlyph(a.sev, !!a.ack || shelved, 16)}</span><span class="acasset">${name ? `<span>${esc(name)}</span>` : ''}${tag}</span>
          <span class="acwhat">${esc(main)}${sub ? `<span class="alrtech acsub">${esc(sub)}</span>` : ''}</span>
          <span class="acstate">${esc(shelved ? E.t('acShelved') : Number.isFinite(a.ageH) ? E.fmtAge(a.ageH) : '')}</span></button>`;
      }).join('');
      const safetyCount = C.alarmTotals(E.data.alarms).active.filter(a =>
        E.alarmInGroup(a, { id: 'life', sysKey: ['Fire'] })).length;
      const safetyLabel = esc(E.t('fireLS', { n: safetyCount }));
      const safetyRoutes = [['security', 'fire'], ['systems', 'life']];
      const safetyRoute = safetyRoutes.flatMap(([mod, sub]) => {
        const module = E.nav.modules.find(item => item.id === mod && navVisible(item) && !item.locked);
        const page = module?.subs?.find(item => item.id === sub && !item.hidden && !item.locked);
        return page ? [{ mod, sub, page: page.pageId }] : [];
      })[0];
      /* WP-CORE-04: the title is the Alarm Center's, the line reads "{n} active, {m} not acknowledged in EKO" (the one count rule), and the foot links to the page where the add-on is on */
      const acTitle = E.coreUi ? E.t('modAlarmCenter') : E.t('alertCentre');
      const acMeta = E.coreUi ? E.t('acActiveUn', { n: counts.active, m: counts.active - counts.acknowledged }) : E.t('acActiveN',{n:counts.active}) + (counts.acknowledged ? ' · ' + E.t('acAckN',{n:counts.acknowledged}) : '');
      const acPage = E.coreUi && E.nav.modules.find(item => item.id === 'alarm-center' && navVisible(item));
      out += `<div class="scrim scrimclear" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="dlg dlgdrop dropMid dlgalerts" data-born="${E.state.born==='dlg'?1:0}" role="dialog" aria-label="${esc(acTitle)}">
        <div class="draghandle"></div>
        <div class="dlghead achead"><h2>${esc(acTitle)}</h2><span class="acmeta" data-tip="${esc(E.t('alarmsMetaTip'))}">${esc(acMeta)}</span>
          <button class="iconbtn msA" data-act="closeDlg" aria-label="${esc(E.t('close'))}">${icon('x',14)}</button></div>
        <div class="acfilters" role="group" aria-label="${esc(E.t('acSevT'))}">
          ${E.coreUi ? window.EKO_ALUI.markersChip(E.lang) : `<button class="acchip acmaster" data-on="${E.state.markersOn}" data-act="mkToggle" aria-pressed="${E.state.markersOn}"
            data-tip="${esc(E.t(E.state.markersOn ? 'mkHideTip' : 'acMarkersOff'))}">${icon(E.state.markersOn ? 'eye' : 'eyeOff', 13)}<span>${esc(E.t('acOnModel'))}</span></button>`}
          <span class="acsep" aria-hidden="true"></span>
          ${chip('critical','acCrit')}${chip('high','acHigh')}${chip('medium','acMed')}${ackChip}
          ${filtered ? `<button class="statlink acreset" data-act="fltReset">${esc(E.t('acReset'))}</button>` : ''}</div>
        ${E.wording() === 'plain' ? `<div class="alldisc"><button class="statlink" data-act="alertDetails" aria-pressed="${details}">${esc(E.t(details ? 'hideTech' : 'discloseTech'))}</button></div>` : ''}
        <div class="aclist">${rows || `<p class="alempty">${esc(E.t(filtered ? 'acNoMatches' : 'allClearShort'))}</p>`}</div>
        <div class="alfoot">${safetyRoute ? `<button type="button" class="statlink" data-act="goSub" data-mod="${safetyRoute.mod}" data-sub="${safetyRoute.sub}" data-page="${esc(safetyRoute.page)}">${safetyLabel}</button>` : safetyLabel}${acPage ? `<button type="button" class="statlink acpagelink" data-act="goMod" data-mod="alarm-center" data-page="${esc(acPage.pageId)}">${esc(E.t('acOpenCenter'))}</button>` : ''}</div>
      </div>`;
    } else if(d === 'switcher'){
      out += `<div class="scrim scrimclear" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="dlg dlgdrop dropStart" data-born="${E.state.born==='dlg'?1:0}" role="menu" aria-label="${esc(E.t('portOverview'))}"><div class="draghandle"></div><div class="col gap4">
        ${window.EKO_PROJECTS && window.EKO_PROJECTS.list.length ? `<button class="palrow pfswitch" data-act="projectOpen">${icon('map',13)}<span class="grow taS">${esc(E.t('allProjects'))}</span><span class="tCap">${window.EKO_PROJECTS.list.length}</span></button>
        <div class="accsep" role="separator"></div>
        ${window.EKO_PROJECTS.list.map(p => `<button class="palrow" data-on="${p.id===window.EKO_PROJECTS.current}" data-act="${p.id===window.EKO_PROJECTS.current?'closeDlg':'projectOpen'}" data-id="${esc(p.id)}"><span class="grow taS">${esc(p.name)}</span></button>`).join('')}</div></div>` : `<button class="palrow pfswitch" data-on="${E.state.pageId==='portfolio'}" data-act="pfGo">${icon('map',13)}<span class="grow taS">${esc(E.t('pfSwitcherAll'))}</span><span class="tCap">${window.EKO_DATA.portfolio.length}</span></button>
        <div class="accsep" role="separator"></div>
        ${window.EKO_DATA.portfolio.map(p => `<button class="palrow" data-on="${p.key==='marsa'}" data-act="${p.open?'closeDlg':'none'}" ${p.open?'':'disabled'}>
          <span class="grow taS">${esc(E.lang==='ar'?p.nameAr:p.nameEn)}</span>
          <span class="tCap">${esc(E.lang==='ar'?p.cityAr:p.cityEn)}</span></button>`).join('')}</div></div>`}`;
    } else if(d === 'pal'){
      const q = (E.state.palQ||'').toLowerCase();
      const pages = E.nav.modules.filter(navVisible).flatMap(m => [
        { kind:'page', label:E.navName(m.id), go:{page:m.pageId,mod:m.id}, locked:!!m.locked, teaser:m.teaser || m.id, mod:m.id },
        ...(m.subs||[]).filter(s => !s.hidden).map(s => ({ kind:'page', label:E.navName(m.id)+' · '+E.navName(m.id, s.id), go:{page:s.pageId,mod:m.id,sub:s.id}, locked:!!s.locked, teaser:s.teaser || (m.id + '.' + s.id), mod:m.id }))
      ]);
      const assets = E.data.assets.map(a => ({ kind:'asset', label:a.id, sub:a.zone }));
      /* D69: every viewer tool with its shortcut ("viewer" lists them all) */
      const tools = window.EKO_LAYOUTS.tools.all.filter(t => t.kind !== 'more').map(t => ({ kind:'tool', label:E.t('palTool',{t:E.t(t.label)}), sub:t.key, tool:t.id }));
      const hits = (q ? pages.filter(p=>p.label.toLowerCase().includes(q))
          .concat(tools.filter(t=>t.label.toLowerCase().includes(q)||t.sub.toLowerCase()===q))
          .concat(assets.filter(a=>a.label.toLowerCase().includes(q)||a.sub.toLowerCase().includes(q))) : pages).slice(0,8);
      E._palHits = hits;
      out += `<div class="scrim" data-born="${E.state.born==='dlg'?1:0}" data-act="closeDlg"></div>
      <div class="palbox" data-born="${E.state.born==='dlg'?1:0}" role="dialog" aria-label="${esc(E.t('searchW'))}">
        <div class="palrowin"><input id="palin" value="${esc(E.state.palQ||'')}" placeholder="${esc(E.t('palHint'))}" aria-label="${esc(E.t('searchW'))}">
        <button class="iconbtn icon26" data-act="closeDlg" aria-label="${esc(E.t('close'))}">${icon('x',12)}</button></div>
        <div class="col">${hits.length ? hits.map((h,i) => `<button class="palrow" data-on="${i===E.state.palSel}" data-act="palGo" data-i="${i}"${h.kind==='tool'?` data-tip="${esc(h.label)}" data-kbd="${esc(h.sub)}"`:''}>
            ${icon(h.kind==='asset'?'box':h.kind==='tool'?'tools':h.locked?'lock':'layout',14)}<span class="grow taS">${esc(h.label)}</span>
            ${h.kind==='tool'?'':h.locked?`<span class="tCap">${esc(E.t('lockedTip'))}</span>`:h.sub?`<span class="tCap">${esc(h.sub)}</span>`:''}</button>`).join('')
          : `<p class="alempty">${esc(E.t('palEmpty'))}</p>`}</div></div>`;
    }
    return out + (window.EKO_POINT_CONTROL ? window.EKO_POINT_CONTROL.overlay(E) : '') + (window.EKO_CTL ? window.EKO_CTL.overlays(E) : '') + (window.EKO_NF ? window.EKO_NF.overlays(E) : '') + (window.EKO_PWA ? window.EKO_PWA.overlays(E) : '');
  }

  /* -------------------------------- render --------------------------------- */
  const $ = id => document.getElementById(id);
  /* The live/offline strip is built with the overlays, then parked in the
     shell column under the top bar. Left in #overlays it is position:fixed
     against the viewport and covers the model sidebar and the dashboard. */
  function placeStatusBand(){
    const app = $('app');
    const shell = $('shellmain');
    if(!app || !shell) return;
    let slot = $('statusband');
    if(!slot){
      slot = document.createElement('div');
      slot.id = 'statusband';
      app.insertBefore(slot, shell);
    }
    slot.replaceChildren(...document.querySelectorAll('#overlays > .pwastale, #overlays > .pwaupdate'));
  }
  let signedOutHtml = '';
  function paintOverlays(){
    const host = $('overlays');
    const html = overlays();
    /* an unchanged signed-out screen is not rebuilt, so the sign-in form keeps what is typed and the focus */
    if (E.state.signedOut && html === signedOutHtml && host.querySelector('.dlgsignin')) { placeStatusBand(); return; }
    signedOutHtml = E.state.signedOut ? html : '';
    if (E.coreUi && E.state.dlg === 'alerts' && host.querySelector('.dlgalerts') && window.EKO_MORPH) {
      window.EKO_MORPH.into(host, html);
    } else host.innerHTML = html;
    placeStatusBand();
  }
  let keptHost = null;   /* live #enginehost, re-adopted across renders so the
                            scene never re-mounts (no image flash on clicks) */
  let lastMountHtml = '';   /* a poll that does not change the page must not rebuild it */
  const lastShellHtml = { topbar: '', ekonav: '', mobtabs: '' };
  /* the top bar, rail and phone tabs are rebuilt only when their markup changed; true when it was */
  const fillShell = (id, html, force) => {
    if(!force && html === lastShellHtml[id]) return false;
    lastShellHtml[id] = html; $(id).innerHTML = html; return true;
  };
  /* D86: markup is rebuilt on every state change, which would reset every
     scroller to the top (the alarms panel jumped when the account menu
     opened). Positions are captured before the rebuild and restored after,
     matched by selector and order. */
  const SCROLLERS = ['#modcontent', '.ovpad', '.apbody', '.nflist', '.regscroll', '.dgscroll', '.dlg', '.aclist', '.vplist', '#ekonav', '.rpwrap', '.rphub', '.pagepad', '.pwarea', '.pfbody', '.pfvisual', '#mount', '.scrollY', '.pmurows', '.hmrooms', '.cufeed', '.btable', '.br14col', '.br14tl', '.br14body', '.br14main', '.br14fullb', '.ho14left', '.ho14right', '.bfcard'];
  /* The model tree's host sits outside the markup render() rebuilds. render() puts it back in the panel,
     and keepTree() carries its scroll position and focus across the rebuild. */
  let treeScrollTop = 0;
  function keepTree(){
    const host = window.EKO_TREE_HOST;
    if(!host) return () => {};
    const pad = host.isConnected ? host.querySelector('.mtscroll') : null;
    if(pad) treeScrollTop = pad.scrollTop;
    const had = host.contains(document.activeElement) ? document.activeElement : null;
    return () => {
      const slot = document.getElementById('eko-tree-slot');
      if(slot){
        slot.replaceWith(host);
        const el = host.querySelector('.mtscroll');
        if(el){ el.scrollTop = treeScrollTop; requestAnimationFrame(() => { el.scrollTop = treeScrollTop; }); }
        if(had && had.isConnected) had.focus({ preventScroll: true });
      }
      window.dispatchEvent(new Event('eko-tree-sync'));
    };
  }
  /* a clip that is playing keeps playing through a render: the same markup re-adopts the live element */
  function keepVideos(){
    const root = window.DASHBOARD_ROOT || document, old = new Map();
    root.querySelectorAll('video').forEach(v => { const k = v._ekoKey || v.outerHTML; if(!old.has(k)) old.set(k, []); old.get(k).push(v); });
    return () => root.querySelectorAll('video').forEach(v => { if(v._ekoKey) return;
      const k = v.outerHTML, hit = (old.get(k) || []).shift();
      if(hit){ hit._ekoKey = k; v.replaceWith(hit); if(hit.hidden && hit.nextElementSibling) hit.nextElementSibling.hidden = false; } else v._ekoKey = k; });
  }
  /* Rebuilds #mount, but a [data-keep] element holding the focus (the Energy Saving custom dates) stays the same live node:
     replacing it would close an open date picker and drop a half-typed date. Everything around it is swapped for the new markup. */
  function fillMount(m, html){
    const live = m.querySelector('[data-keep]');
    const tpl = document.createElement('div'); tpl.innerHTML = html;
    const openAlarmFolds = new Set([...m.querySelectorAll('#assetpanel details[data-alarm-fold][open]')].map(fold => fold.dataset.alarmFold));
    if(openAlarmFolds.size) tpl.querySelectorAll('#assetpanel details[data-alarm-fold]').forEach(fold => {
      fold.open = openAlarmFolds.has(fold.dataset.alarmFold);
    });
    const next = live && live.contains(document.activeElement) && tpl.querySelector('[data-keep="' + live.dataset.keep + '"]');
    if(!next){ m.replaceChildren(...tpl.childNodes); return; }
    for(let o = live, n = next; n !== tpl; o = o.parentNode, n = n.parentNode){
      const kids = [...n.parentNode.childNodes], at = kids.indexOf(n);
      [...o.parentNode.childNodes].forEach(c => { if(c !== o) c.remove(); });
      o.before(...kids.slice(0, at)); o.after(...kids.slice(at + 1));
      const op = o.parentNode, np = n.parentNode;
      if(np !== tpl){ [...op.attributes].forEach(a => { if(!np.hasAttribute(a.name)) op.removeAttribute(a.name); });
        [...np.attributes].forEach(a => op.setAttribute(a.name, a.value)); }
    }
  }
  function keepScroll(){
    const saved = [];
    SCROLLERS.forEach(sel => {
      document.querySelectorAll(sel).forEach((el, i) => {
        saved.push({ sel, i, top: el.scrollTop, left: el.scrollLeft });
      });
    });
    const apply = () => {
      saved.forEach(s => {
        const el = document.querySelectorAll(s.sel)[s.i];
        if(!el) return;
        if(s.top) el.scrollTop = s.top;
        if(s.left) el.scrollLeft = s.left;
      });
    };
    return apply;
  }
  function render(){
    if (lifetime?.aborted) return;
    if(!$('topbar') || !$('ekonav') || !$('mount') || !$('mobtabs') || !$('overlays')) return;
    if(E.state.pageId === 'heatmap' && window.EKO_A.heatMode(E.state) === 'occ' && E.alarm(E.state.mkPop)) {
      Object.assign(E.state, { mkPop: null, mkPopN: 0 });
    }
    if((E.state.hmPlay || E.state.hmRange !== 'live') &&
        configuredDashboard()?.hiddenKpis?.includes('widget.heat.playback')){
      clearInterval(E._hmTimer); E._hmTimer = null;
      window.EKO_HEAT?.apply('live');
      Object.assign(E.state, { hmRange: 'live', hmPlay: false, hmStep: null, hmStepLabel: '', hmMenu: false });
    }
    /* Locate in 3D on the register's strip lasts while the located asset's panel is open: its Back to Assets is in that
       panel. Closing the panel, or Reset clearing the selection, brings the table back instead of leaving the view stuck. */
    if(E.state.locFocus?.pending && E.state.assetSel !== E.state.locFocus.assetSel) {
      E.state.locFocus = null;
      E.state.modelFs = false;
    }
    if(E.state.locFocus && !E.state.assetSel && !E.state.locFocus.back && !E.stacked()) E.state.locFocus = null;
    applyPageOrder();
    if(window.EKO_ADDONS) window.EKO_ADDONS.apply(E);   /* D125: entitlements stamp locked/hidden before anything reads the nav */
    updateRouteShortcuts();
    if(configuredPageGate(E.nav, E.state.module, E.state.pageId, E.state.sub)) {
      E.go(E.overviewId(), 'overview', null);
      return;
    }
    (window.DASHBOARD_ROOT || document.documentElement).toggleAttribute('data-hide-demo-tags', configuredDashboard()?.mode === 'hybrid');
    if(E.state.wall && window.EKO_WALL){   /* D106: a display context — no rail, no ask bar, no overlays, no pointer */
      (document.querySelector('.dashboard-native-container') || window.DASHBOARD_ROOT || document.documentElement).setAttribute('data-wall', '1');
      const liveW = document.getElementById('enginehost'); if(liveW && liveW.dataset.live === '1') keptHost = liveW;
      lastMountHtml = '';
      $('mount').innerHTML = window.EKO_WALL.render(E);
      const freshW = document.getElementById('enginehost'); if(freshW && keptHost) freshW.replaceWith(keptHost);
      fillShell('topbar', '', true); fillShell('ekonav', '', true); fillShell('mobtabs', '', true); $('overlays').innerHTML = '';
      const band = $('statusband'); if(band) band.replaceChildren();
      if(document.getElementById('enginehost')) window.EKO_V.mountEngine(E);
      window.EKO_WALL.mount();
      if (window.syncWallHole) {
        window.syncWallHole();
        requestAnimationFrame(window.syncWallHole);
      }
      E.state.born = null; return;
    }
    const restoreScroll = keepScroll();
    const adoptTree = keepTree();
    const adoptVideos = keepVideos();
    if(window.EKO_SURF) window.EKO_SURF.reconcile();            /* R2 (D67) */
    (document.querySelector('.dashboard-native-container') || window.DASHBOARD_ROOT || document.documentElement).removeAttribute('data-wall');
    (window.DASHBOARD_ROOT||document.documentElement).setAttribute('data-nav', E.state.navMin ? 'min' : 'full');
    /* D94: the shell states CSS cannot see — stacked vs split, a short desktop window, the model mode */
    const stacked = E.stacked();
    (window.DASHBOARD_ROOT||document.documentElement).setAttribute('data-stacked', stacked ? '1' : '0');
    (window.DASHBOARD_ROOT||document.documentElement).setAttribute('data-short', (!stacked && window.innerHeight <= 820) ? '1' : '0');
    (window.DASHBOARD_ROOT||document.documentElement).setAttribute('data-modelfs', (stacked && E.state.modelFs) ? '1' : '0');
    (window.DASHBOARD_ROOT||document.documentElement).setAttribute('data-locfocus', E.state.locFocus ? '1' : '0');
    (window.DASHBOARD_ROOT||document.documentElement).setAttribute('data-hist', E.state.histAge != null ? '1' : '0');
    const live = document.getElementById('enginehost');
    if(live && live.dataset.live === '1') keptHost = live;
    const NB = h => window.EKO_HIT ? window.EKO_HIT.nb(h) : h;     /* E17: asset tags never break at their hyphen */
    if(fillShell('topbar', NB(topbar())) && window.EKO_HIT) window.EKO_HIT.crumb();   /* E17: the crumb shortens instead of cutting its text */
    $('ekonav').setAttribute('aria-label', E.t('ariaModules')); $('mobtabs').setAttribute('aria-label', E.t('ariaModules'));   /* D122: static labels follow the language */
    $('ekonav').setAttribute('data-born',
      E.state.born === 'boot' ? 'boot'
      : E.state.born === 'navx' ? 'x'
      : (E.state.born === 'nav' || /^nsub:/.test(E.state.born || '')) ? '1' : '0');
    fillShell('ekonav', navRail(), !!E.state.born);
    { const fl = E.state.navMin && document.querySelector('#ekonav .nsubs');   /* the collapsed rail's flyout: beside its icon, kept inside the window */
      if(fl){ const top = fl.parentNode.getBoundingClientRect().top; fl.style.top = Math.max(8, Math.min(top, window.innerHeight - fl.offsetHeight - 8)) + 'px'; } }
    if(twinHost && E.state.pageId !== 'live-twin' && window.EKO_TWIN) window.EKO_TWIN.release(twinHost);   /* the Live Twin's highlight in the model is its own page's */
    if(E.state.roofView && roofHost){
      const m = $('mount');
      lastMountHtml = '';
      if(m.firstElementChild !== roofHost || m.childElementCount !== 1) m.replaceChildren(roofHost);   /* only when it is not already there: moving it restarts what is turning */
      window.EKO_ROOF.update(roofHost, E);
    } else if(E.state.pageId === 'live-twin' && window.EKO_TWIN && window.EKO_TWIN_MAP){   /* the mapping is published only for the Hospital project (hospital-twin-map.js) */
      /* the Live Twin is built once and kept, like the roof: render() only puts it back and updates it. A new language builds it again. */
      lastMountHtml = '';
      if(!twinHost || twinHost.dataset.lang !== E.lang){ twinHost = window.EKO_TWIN.create(E); twinHost.dataset.lang = E.lang; }
      const m = $('mount');
      if(m.lastElementChild !== twinHost) m.replaceChildren(twinHost);
      while(m.firstElementChild !== twinHost) m.firstElementChild.remove();
      if(stacked) twinHost.insertAdjacentHTML('beforebegin', NB(pagehead()));   /* tablet and phone: the page header carries the Systems sub-tabs */
      window.EKO_TWIN.update(twinHost, E);
    } else {
      /* E15 port: the page frame (headline, how-to-read line, tiles, tabs) on every page of a project on the extended module set (the Hospital). A project on the standard module set, Marsa Al Arab included, keeps its own page layouts. */
      const framed = window.EKO_FRAME && window.EKO_MODULES === 'extended';
      const content = C.extraReadings(E, C.customizeKpis(P.renderPage(E)));
      const pageHtml = NB((stacked ? pagehead() : '') + (framed ? window.EKO_FRAME.apply(E, content) : content));
      if(pageHtml !== lastMountHtml){
        lastMountHtml = pageHtml;
        fillMount($('mount'), pageHtml);
      /* E17: on a phone or a tablet the page's active sub-tab is scrolled into view when the page changes */
      if(stacked){ const k = E.state.pageId + '/' + (E.state.sub || ''); if(render._phOn !== k){ render._phOn = k;
        const on = $('mount').querySelector('#pagehead .phsub[data-on="1"]'), strip = on && on.parentElement;
        if(on && strip && strip.scrollWidth > strip.clientWidth){ const sr = strip.getBoundingClientRect(), r = on.getBoundingClientRect();
          if(r.left < sr.left) strip.scrollLeft -= sr.left - r.left + 24; else if(r.right > sr.right) strip.scrollLeft += r.right - sr.right + 24; } } }
      }
    }
    const fresh = document.getElementById('enginehost');
    if(fresh && keptHost) fresh.replaceWith(keptHost);
    fillShell('mobtabs', mobtabs());
    paintOverlays();
    adoptVideos();
    /* E15 port (D180): the demo scenario's presenter bar floats over every page while a scenario plays */
    if(window.EKO_SCN && (window.EKO_SCN.on(E) || document.getElementById('scnbarhost'))){ let sb = document.getElementById('scnbarhost'); if(!sb){ sb = document.createElement('div'); sb.id = 'scnbarhost'; }   /* only a site with a scenario (the hospital) gets the host */
      /* D182: on a page with the model the bar sits at the bottom of the model, never over the tiles; elsewhere at the bottom of the window */
      const vp = document.getElementById('vpmain'); const home = vp || document.body; if(sb.parentNode !== home) home.appendChild(sb); sb.dataset.in = vp ? 'model' : 'page';
      sb.innerHTML = window.EKO_SCN.bar(E);
      /* the summary column ends above the bar, so the bar never covers a tile (the column scrolls) */
      const ov = vp && document.getElementById('ovp');
      if(ov){ ov.style.bottom = ''; if(sb.firstElementChild && ov.dataset.min !== '1') ov.style.bottom = Math.ceil(vp.getBoundingClientRect().bottom - sb.firstElementChild.getBoundingClientRect().top + 8) + 'px'; } }
    if(document.getElementById('enginehost')) window.EKO_V.mountEngine(E);
    else if(E.engine && E.engine.cancelStyle) E.engine.cancelStyle();   /* a page without the model never restyles it */
    clock();
    const pal = $('palin'); if(pal){ pal.focus(); pal.setSelectionRange(pal.value.length, pal.value.length); }
    const drop = document.querySelector('.dlgdrop.dropMid');
    if(drop && E.state.dlg){
      const place = () => {
        const v = E.state.dlg;
        const openers = document.querySelectorAll('[data-act="dlg"][data-v="' + v + '"]');
        let opener = openers[0] || null;
        if(openers.length > 1 && E.state.dlgAnchor != null){
          let best = Infinity;
          openers.forEach(o => {
            const r = o.getBoundingClientRect();
            const d = Math.abs((r.left + r.right) / 2 - E.state.dlgAnchor);
            if(d < best){ best = d; opener = o; }
          });
        }
        const alerts = drop.classList.contains('dlgalerts');
        if(alerts){
          const rib = document.getElementById('alarmribbon');
          if(rib) opener = rib;
        }
        const ovEl = $('overlays') || window.DASHBOARD_ROOT;
        if(!opener || !ovEl) return;
        const br = opener.getBoundingClientRect();
        const ov = ovEl.getBoundingClientRect();
        const w = Math.min(alerts ? 520 : 300, Math.max(0, ov.width - 24));
        drop.style.position = 'absolute';
        drop.style.inset = 'auto';
        drop.style.insetInlineEnd = 'auto';
        drop.style.width = w + 'px';
        drop.style.maxWidth = 'none';
        drop.style.margin = '0';
        drop.style.left = 'auto';
        drop.style.right = 'auto';
        drop.style.bottom = 'auto';
        const rtl = (window.DASHBOARD_ROOT || document.documentElement).dir === 'rtl';
        let x = alerts
          ? (rtl ? ov.right - br.right : br.left - ov.left)
          : (rtl ? ov.right - (br.left + br.width / 2) - w / 2 : br.left + br.width / 2 - ov.left - w / 2);
        x = Math.max(12, Math.min(x, ov.width - w - 12));
        const y = Math.max(8, br.bottom - ov.top + 6);
        drop.style.insetInlineStart = x.toFixed(0) + 'px';
        drop.style.top = y.toFixed(0) + 'px';
      };
      place();
      requestAnimationFrame(place);
    }
    if(window.EKO_BVA) window.EKO_BVA.mount(E);                   /* D96: pixel charts after the frame is built */
    if(window.EKO_DG) window.EKO_DG.mount();                       /* D100c: header fit + popovers under their opener */
    /* D87: attributes and inline sizes owned by the shell engines (panel
       compact variant, phone sheet heights) live on elements the rebuild
       just replaced — re-apply them in this same frame, never on the next
       300 ms tick, or the panel visibly re-lays out after every click. */
    if(window.EKO_SPLIT && window.EKO_SPLIT.sync) window.EKO_SPLIT.sync();
    if(window.EKO_SHEET && window.EKO_SHEET.sync) window.EKO_SHEET.sync();
    adoptTree();
    restoreScroll();                                             /* D86: after layout so flex overflow does not snap to top */
    if(window.EKO_A && window.EKO_A.fillHeatRooms) window.EKO_A.fillHeatRooms(E);
    requestAnimationFrame(() => { restoreScroll(); if(window.EKO_A && window.EKO_A.fillHeatRooms) window.EKO_A.fillHeatRooms(E); requestAnimationFrame(() => { restoreScroll(); if(window.EKO_A && window.EKO_A.fillHeatRooms) window.EKO_A.fillHeatRooms(E); }); });
    if(E.state.sumScrollBack != null){   /* closing the tree: the summary comes back where it was */
      const back = E.state.sumScrollBack, pad = document.querySelector('#ovp:not([data-tree]) .ovpad');
      E.state.sumScrollBack = null;
      if(pad){ pad.scrollTop = back; requestAnimationFrame(() => { pad.scrollTop = back; requestAnimationFrame(() => { pad.scrollTop = back; }); }); }
    }
    E.state.born = null;
    if(window.EKO_SURF) window.EKO_SURF.afterRender();          /* R5 (D67) */
    if(window.EKO_BRIEF) window.EKO_BRIEF.after();               /* E15: the Brief's geometry after each render */
    if(window.EKO_PLUGIN_AFTER) window.EKO_PLUGIN_AFTER(E);     /* a plug-in module's own panel over the page */
    if(window.EKO_CANVAS) window.EKO_CANVAS.after(E);            /* A15: mount or keep the widget canvas in step */
    if(window.EKO_HIT) window.EKO_HIT.schedule();                 /* E17: the hit areas again */
    if(window.EKO_HOST_ENGINE){
      if(E.state.pageId === 'heatmap' && typeof window.EKO_HOST_ENGINE.applySpaceHeat === 'function'){
        const mode = window.EKO_A.heatMode(E.state);
        /* E15: the sample engine's zones name their room gid and their readings rhPct and co2Ppm; the Studio reads bimId, rh and co2 */
        const zones = window.EKO_A.heatZonesForMode(E.data.heat, mode).map(z => z.gid && !z.bimId ? Object.assign({}, z, { bimId: z.gid, rh: z.rh ?? z.rhPct, co2: z.co2 ?? z.co2Ppm }) : z);
        window.EKO_HOST_ENGINE.applySpaceHeat(zones, mode);
      } else if(E.state._heatOn && typeof window.EKO_HOST_ENGINE.clearSpaceHeat === 'function'){
        window.EKO_HOST_ENGINE.clearSpaceHeat();
      }
      E.state._heatOn = E.state.pageId === 'heatmap';
    }
    if(window.EKO_MAP && document.querySelector('.pfcard')) window.EKO_MAP.after();   /* D122: keep the marker card inside the map box */
    if(window.EKO_AI) window.EKO_AI.after();                     /* D132: the conversation panel's geometry and scroll */
    if(window.EKO_EVAC && window.EKO_EVAC.mountDemo) window.EKO_EVAC.mountDemo(E);   /* medical demo: the hospital model, not the Studio canvas */
    if(window.EKO_EVAC && window.EKO_EVAC.syncHole) window.EKO_EVAC.syncHole();   /* evacuation Model view: the canvas hole */
    syncPaint();
  }
  function clock(){
    const el = $('clock'); if(!el) return;
    const d = new Date();
    if (E.medicalLiveUi) {
      el.textContent = d.toLocaleTimeString('en-GB', {
        timeZone: window.INJECTED_PROJECT_CONFIG?.site?.timezone || 'Asia/Dubai',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      });
      return;
    }
    el.textContent = String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');   /* D123: minutes only on the workstation; the wall keeps seconds */
  }
  const clockTimer = setInterval(clock, 5000);
  lifetime?.addEventListener('abort', () => {
    clearInterval(clockTimer);
    clearInterval(E._hmTimer);
  }, { once: true });

  /* ------------------------------- actions --------------------------------- */
  /* D75: every transient message goes through the ONE feedback toast */
  function toast(msg, tone, action){ if(window.EKO_FB) window.EKO_FB.toast({ text: msg, tone: tone || 'info', action }); }
  let locateRequest = 0;
  /* Keep the model highlight in sync with the equipment selected in the viewer. */
  let painted = null;
  function syncPaint(){
    const want = E.state.paint || null;
    if(want === painted || !E.engine) return;
    if(painted) window.EKO_HOST_ENGINE?.showConnected?.(painted, false);
    painted = want;
    if(want){ if(typeof E.engine.highlightAsset === 'function') E.engine.highlightAsset(want); }
    else if(typeof E.engine.clearHighlight === 'function') E.engine.clearHighlight();
  }
  /* select + fly to it; or, when it is already selected, deselect + home */
  function selectEquipment(assetId, patch, still){   /* still: select without moving the camera (the model tree) */
    if(still && E.state.paint === assetId) return false;
    if(E.state.paint && E.state.paint === assetId){ leaveSelection(); return false; }
    E.set(Object.assign({}, patch, { paint: assetId, mkFrom: still ? null : wayBack(assetId) }));
    if(!still && typeof E.engine.flyTo === 'function') E.engine.flyTo(assetId);
    return true;
  }
  function openAlarmMarker(alarm, count){
    if (alarm && E.state.markersOn) openMarkerPopup(alarm.id, count);
  }
  function openMarkerPopup(key, count){
    if (E.state.mkPop === key) ACTS.mkClose();
    else E.set({ born: 'pop', mkPop: key, mkPopN: count });
    window.EKO_V.position(E);
  }
  function wayBack(id){
    const prev = E.state.mkFrom;
    return { for: id, view: prev && prev.for === E.state.paint ? prev.view : E.back.save() };
  }
  function leaveSelection(patch){
    const id = E.state.paint, from = E.state.mkFrom;
    E.set({ ...patch, mkPop: null, mkPopN: 0, paint: null, mkFrom: null });
    if(from?.for !== id || E.back.fly(from.view)) return;
    if(E.state.pageId === 'heatmap') applyHeatView(E, true);
    else goHome();
  }
  /* One Back for the model: each entry names what is located and how to leave it. The chip, its button and Escape all read this list, first match first. */
  const located = () => { const el = E.state.pickEl, id = E.state.paint || (E.state.locFocus || {}).assetSel; return el && el.bimId === id && el.name ? el.name : id; };
  const BACKS = [
    { on(){ const ev = E.state.secEv && window.EKO_SECW ? window.EKO_SECW.events(E).find(x => x.id === E.state.secEv) : null; return ev ? { text: ev.device || ev.title } : null; },
      leave(){ window.EKO_SECW.leave(E); E.set({}); } },
    { on(){ const b = E.state.secLocated; return b && window.EKO_SEC ? { text: b.id } : null; }, leave(){ window.EKO_SEC.ACTS.secLocatedBack(); } },
    { on(){ const v = E.state.hmRoomView, room = v && ((E.data.heat || {}).rooms || []).find(r => r.guid === v.guid); return room ? { text: room.name || room.guid } : null; }, leave(){ endRoomFly(); } },
    { on(){ const lf = E.state.locFocus; return lf && !lf.pending ? { text: located(), key: lf.back ? 'backToAssets' : 'back' } : null; }, leave(){ ACTS.locBack(); } },
    { on(){ const from = E.state.mkFrom; return from && !from.pending && from.for === E.state.paint ? { text: located() } : null; }, leave: leaveSelection },
    { on(){ const b = E.state.bimBack; return b ? { text: b.label || '', key: b.labelKey } : null; }, leave(){ ACTS.bimBack(); } }
  ];
  E.back = {
    cur(){ for(let i = 0; i < BACKS.length; i++){ const v = BACKS[i].on(); if(v) return { v, leave: BACKS[i].leave }; } return null; },
    go(){ const c = this.cur(); if(c) c.leave(); return !!c; },
    save(){ return E.engine && E.engine.saveViewpoint ? E.engine.saveViewpoint() : null; },
    fly(view){ return !!(view && E.engine && E.engine.flyToViewpoint) && E.engine.flyToViewpoint(view) !== false; },
    chip(){
      const c = this.cur(); if(!c) return '';
      const text = c.v.text ? esc(E.t('sec.located', { c: c.v.text })) : '';
      const status = text ? `<span role="status">${text}</span>` : '';
      const tip = text ? ` data-tip="${text}"` : '';
      const button = `<button type="button" class="btnG btnSm" data-act="viewBack"${tip}><span class="dirx">${icon('chevL', 12)}</span> ${esc(E.t(c.v.key || 'back'))}</button>`;
      return `<div class="secloc">${button}${status}</div>`;
    }
  };
  function goHome(){ if(E.engine && typeof E.engine.resetView === 'function') E.engine.resetView(); }
  const apHistAt = () => { const nav = document.querySelector('.aphnav'); return nav ? +nav.getAttribute('aria-valuenow') : 0; };
  function apHistGo(i, focus){
    const nav = document.querySelector('.aphnav'); if(!nav) return;
    const k = Math.max(0, Math.min(+nav.dataset.n - 1, i));
    if(k !== apHistAt()) E.set({ apHist: { id: nav.dataset.id, i: k } });
    if(focus){ const el = document.querySelector('.aphnav'); if(el) el.focus({ preventScroll: true }); }
  }
  function leavePanel(pageId){ if(pageId === E.state.pageId) return; Object.assign(E.state, { paint: null, mkPulse: null, mkFrom: null }); goHome(); }
  /* Nothing selected: no popup, no equipment colour, no asset panel, no locate
     pulse. Reset uses it, and so does the host's orientation-cube home button. */
  const NO_SEL = { mkPop: null, mkPopN: 0, mkPulse: null, paint: null, assetSel: null, pickEl: null, elMenu: null, mkFrom: null };
  E.clearSelection = () => E.set(NO_SEL);
  /* Mutate only. The caller renders once, after the tool change. */
  E.dropSelection = () => Object.assign(E.state, NO_SEL);
  /* The model as the viewer opens it: camera, floors, layers, tools, heat colours and selection. Mutate only. */
  E.resetModel = () => {
    E.releaseHeatView();
    const en = E.engine;
    ['clearHighlight', 'clearMeasure', 'clearSection'].forEach(k => { if(typeof en[k] === 'function') en[k](); });
    E.dropSelection();
  };
  /* Overview keeps the project camera from Save Camera & Render View.
     The heatmap's own camera and floor stay on that page only. */
  E.releaseHeatView = () => {
    const en = E.engine, H = window.EKO_HOST_ENGINE;
    const layer = E.state.wall || E.state.pageId === 'heatmap' ? 'all' : E.defaultPageLayer();
    if(H && typeof H.clearSpaceHeat === 'function') H.clearSpaceHeat();
    E.state._heatOn = false;
    E.state._heatViewed = false;
    if(E.state.dock) Object.assign(E.state.dock, { level: 'ALL', floorAlone: false, layer, layerContext: false });
    if(en && en.fadeArch) en.fadeArch(false);
    if(en && en.isolateLevel) en.isolateLevel('ALL', true);
    if(en && en.setLayerVisibility) en.setLayerVisibility(layer, true);
    if(en && en.resetView) en.resetView();
  };
  /* close=true dismisses the floor menu (a pick). The stepper leaves it open. */
  function showLevel(id, close){
    E.state.dock.level = id;
    if(close) E.state.dock.bloom = null;
    if(E.engine && typeof E.engine.isolateLevel === 'function') E.engine.isolateLevel(id);
    render();
  }

  /* Sign out ends the FIN session only. The backend process stays up, so the
     packaged Sign in button can open /login on the same server. */
  let signingOut = false;
  /* A standalone export sits inside FIN, which asks for its own sign-in on a reload */
  const readsFinDirectly = () => !!(window.INJECTED_PROJECT_CONFIG?.fin?.directMode);
  function packagedViewer(){
    if(window.EKO_RUNTIME === 'studio') return false;
    if(window.EKO_RUNTIME === 'packaged') return true;
    /* Vite injects this. The exported viewer, served by the backend, does not. */
    if(document.querySelector('script[src*="@vite/client"]')) return false;
    return document.title.startsWith('EKO Digital Twin');
  }
  function endFinSession(){
    try { if(window.DashboardData && window.DashboardData.stop) window.DashboardData.stop(); } catch(e){}
    try { window.dispatchEvent(new CustomEvent('dashboard-event', { detail:{ action:'finSignOut' } })); } catch(e){}
    const post = (url) => fetch(url, { method:'POST', cache:'no-store', credentials:'same-origin' }).then(res => res.status === 404 ? null : res);
    const done = post('/api/auth/logout').then(res => res || post('/api/fin/logout')).catch(() => {});
    return Promise.race([done, new Promise(resolve => setTimeout(resolve, 4000))]).finally(() => {
      try { window.dispatchEvent(new Event('eko-auth-changed')); } catch(e){}
    });
  }
  /* The host's sign-in; FIN-hosted copies have no backend to sign in to */
  function hostSignIn(){
    const inj = window.INJECTED_PROJECT_CONFIG || {};
    return typeof inj.signIn === 'function' && !(inj.fin && inj.fin.directMode) ? inj.signIn : null;
  }
  const SIGN_IN_ERRORS = { denied:'signInDenied', no_access:'signInNoAccess', no_site:'signInNoSite', no_answer:'signInNoAnswer' };
  const signInField = name => document.querySelector(`.signinform input[name="${name}"]`);
  function showSignedOut(why){
    try{ if(window.EKO_CTL && window.EKO_CTL.ACTS.ctlLockNow) window.EKO_CTL.ACTS.ctlLockNow(); }catch(e){}   /* the control session ends with the user */
    if(window.EKO_SURF) window.EKO_SURF.closeAll(); E.state.rolePreview = null;
    const form = hostSignIn() ? { user:'', server:'', busy:false, err:null } : null;
    E.set({ dlg:null, assetSel:null, mobMore:false, signedOut:true, signedOutWhy:why, signInForm:form });
    if(!form) return;
    signInField('user')?.focus();
    fetch('/api/fin/status', { cache:'no-store' }).then(res => res.ok ? res.json() : null).catch(() => null).then(status => {
      const input = signInField('server');
      if(input && !input.value && status && status.server_url) input.value = status.server_url;
    });
  }
  function resumeSignedIn(){
    E.set({ signedOut:false, signedOutWhy:null, signInForm:null });
    try { if(window.DashboardData && window.DashboardData.start) window.DashboardData.start(); } catch(e){}
  }
  listen(document, 'submit', ev => {
    if(window.EKO !== E || !(ev.target instanceof Element) || !ev.target.matches('.signinform')) return;
    ev.preventDefault();
    const signIn = hostSignIn(), f = E.state.signInForm;
    if(!signIn || !f || f.busy) return;
    const user = signInField('user').value.trim(), server = signInField('server').value.trim(), pass = signInField('pass').value;
    E.set({ signInForm:{ user, server, busy:true, err:null } });
    Promise.resolve().then(() => signIn(user, pass, server)).catch(() => 'failed').then(result => {
      if(window.EKO !== E || !E.state.signedOut) return;
      if(result === 'ok'){ resumeSignedIn(); return; }
      E.set({ signInForm:{ user, server, busy:false, err: result } });
      signInField('pass')?.focus();
    });
  });
  /* A session that was live and now answers 401: expired, FIN dropped it, or the backend restarted */
  listen(window, 'eko-session-lost', () => {
    if(window.EKO !== E || E.state.signedOut || signingOut) return;
    try { if(window.DashboardData && window.DashboardData.stop) window.DashboardData.stop(); } catch(e){}
    showSignedOut('lost');
  });
  /* Signed in again from anywhere: back once this browser has a session and FIN is connected */
  let signInCheck = 0;
  listen(window, 'eko-auth-changed', () => {
    if(window.EKO !== E || !E.state.signedOut) return;
    const check = ++signInCheck;
    const ok = url => fetch(url, { cache:'no-store', credentials:'same-origin' }).then(res => res.ok ? res.json() : null).catch(() => null);
    Promise.all([ok('/api/auth/me'), ok('/api/fin/status')]).then(([me, status]) => {
      if(check !== signInCheck || window.EKO !== E || !E.state.signedOut || !me || !status || !status.connected) return;
      resumeSignedIn();
    });
  });

  /* Reset is everything back to how the viewer opens: camera, floor, style,
     layers, and the selection too (popup, equipment colour, asset panel).
     The Systems views restore their configured models. */
  function resetViewer(){
    const heat = E.state.pageId === 'heatmap';
    const layer = E.defaultPageLayer();
    E.state.dock.floorAlone = false;   /* Reset goes back to how the viewer opens: the floor filter is cumulative again */
    E.state.dock.layerContext = heat;   /* only the heat map keeps site and other models around its layers */
    if(heat){
      E.state.hmRoomView = null;
      E.state.hmSel = null;
      if(E.engine && E.engine.highlightGid) E.engine.highlightGid(null);
      applyHeatView(E, true);
    } else {
      E.engine.resetView?.();
      E.engine.isolateLevel?.('ALL');
      E.engine.setLayerVisibility?.(layer);
    }
    if(E.engine.clearMeasure) E.engine.clearMeasure();
    if(E.engine.clearSection) E.engine.clearSection();
    window.dispatchEvent(new Event('eko-tree-reset'));   /* what the model tree hid comes back with the floors and layers */
    if(E.engine.showAllElements) E.engine.showAllElements();
    E.state.elHidden = false;
    E.set(Object.assign({
      dock: heat
        ? Object.assign({}, E.state.dock, { tool:null, slice:false, bloom:null, style:heatSetup().style, tone:'blue', minimap:false, level: heatSetup().floor, floorAlone: heatSetup().alone, layer, layerContext:true })
        : { tool:null, slice:false, bloom:null, style: usesMepStyle(layer) ? E.systemsStyle : E.defaultStyle, tone:'blue', level:'ALL', floorAlone:false, layer, layerContext: false, alerts:'all', minimap:false },
      histAge:null, measureResult:null
    }, NO_SEL));
  }

  /* The popup frame for a document (O&M and warranty PDFs): #docov, so the surface manager closes it on Escape and navigation.
     `download` adds the download link; `tab` the open-in-a-new-tab link. */
  function openFramePopup(o){
    const title = o.title || '';
    const dl = C.esc(E.t('docDownload'));
    const tab = C.esc(E.t('docOpenLarge'));
    ACTS.docClose();
    const ov = document.createElement('div');
    ov.id = 'docov';
    ov.innerHTML = `<div class="docbox" role="dialog" aria-modal="true" aria-label="${C.esc(title)}">
        <div class="dochead">
          <h2 class="doctitle">${C.esc(title)}</h2>
          <div class="docacts">
            ${o.download ? `<a class="iconbtn tipU" href="${C.esc(o.download)}" download data-tip="${dl}" aria-label="${dl}">${C.icon('download', 15)}</a>` : ''}
            ${o.tab ? `<a class="iconbtn tipU" href="${C.esc(o.tab)}" target="_blank" rel="noopener noreferrer" data-tip="${tab}" aria-label="${tab}">${C.icon('external', 15)}</a>` : ''}
          </div>
          <button type="button" class="wmaxx docx" data-act="docClose" aria-label="${C.esc(E.t('close'))}">✕</button>
        </div>
        <iframe class="docframe" title="${C.esc(title)}"></iframe>
      </div>`;
    ov.addEventListener('click', ev => { if (ev.target === ov) ACTS.docClose(); });
    const frame = ov.querySelector('.docframe');
    const armed = new WeakSet();
    /* The PDF viewer keeps its own key presses, so Escape has to be read inside the frame. */
    const armFrame = () => {
      try {
        const win = frame.contentWindow;
        if (!win || armed.has(win)) return;
        armed.add(win);
        win.addEventListener('keydown', ev => {
          if (ev.key !== 'Escape') return;
          ev.preventDefault();
          if (window.EKO_SURF) window.EKO_SURF.escape();
          else ACTS.docClose();
        });
      } catch (e) {}
    };
    frame.addEventListener('load', armFrame);
    frame.src = o.src;
    (window.DASHBOARD_ROOT || document.body).appendChild(ov);
    armFrame();
    ov.querySelector('.docx').focus();
  }
  /* The Hospital roof schematic (layouts/hospital-roof.js) fills the main content area (#mount) in place of the dashboard page, with a Back to
     Dashboard button. It is not a dialog: no overlay, no backdrop. render() rebuilds #mount on every state change and live data changes state every
     few seconds, so the view's element is KEPT (roofHost), put back as it is, and only its values are updated: what is turning keeps turning. */
  function openRoofView(){
    roofHost = window.EKO_ROOF.create(E);
    if (window.EKO_SURF) window.EKO_SURF.closeAll();
    E.set({ roofView: true, assetSel: null, dlg: null, mobMore: false });
  }
  function closeRoofView(){ roofHost = null; E.state.roofView = false; }
  /* The first room click keeps the heatmap camera. Back, Escape, and leaving Rooms restore it. */
  function endRoomFly(patch){
    const view = E.state.hmRoomView && E.state.hmRoomView.view;
    if(E.engine && E.engine.highlightGid) E.engine.highlightGid(null);
    E.set(Object.assign({ hmSel: null, hmRoomView: null }, patch || {}));
    if(!E.back.fly(view) && E.state.pageId === 'heatmap') applyHeatView(E, true);
  }
  const ACTS = {
    goMod(el){ const m = E.nav.modules.find(x=>x.id===el.dataset.mod);
      /* the module's own page is already open with its items showing: a second click folds them away (the chevron does the same) */
      if((m.subs || []).some(sub => !sub.hidden) && E.state.module === m.id){
        /* collapsed rail: the icon of the page you are on opens or closes its flyout (which shows the active item) without leaving the page */
        if(E.state.navMin){ E.state.exp = E.state.exp[m.id] ? {} : { [m.id]: true }; render(); return; }
        if(!E.state.sub && E.state.navCollapsed !== m.id){ E.state.navCollapsed = m.id; E.state.exp = {}; render(); return; }
      }
      if(!E.state.exp[m.id]) E.state.born = 'nsub:'+m.id;
      E.state.exp = { [m.id]: true }; E.state.moduleLabel = m.label;
      E.go(el.dataset.page || 'stub', m.id, null); },
    goSub(el){ if(E.state.navMin) E.state.exp = {};   /* the collapsed rail's flyout closes on a choice */
      E.go(el.dataset.page || 'stub', el.dataset.mod, el.dataset.sub); },
    /* D94: page-header sub tabs; model mode; the ask dialog on the stacked shell */
    phGo(el){ E.go(el.dataset.page || 'stub', el.dataset.mod, el.dataset.sub || null); },
    modelFs(){ E.set({ modelFs: !E.state.modelFs, born: E.state.modelFs ? null : 'dlg', mkPop:null }); },
    /* Plan looks down on the loaded model. 3D on the heatmap shows its saved view.
       Every other page puts the previous camera back. */
    e3dMode(el){
      const mode = el.dataset.v === 'plan' ? 'plan' : '3d';
      const h = window.EKO_HOST_ENGINE;
      if(h && h.setViewMode) h.setViewMode(mode);
      E.set({ e3dMode: mode });
    },
    e3dFurn(){
      const on = E.state.e3dFurn === false;
      const h = window.EKO_HOST_ENGINE;
      if(h && h.setFurnitureVisible) h.setFurnitureVisible(on);
      E.set({ e3dFurn: on });
    },
    nfPage(){ E.go('notifications', configuredDashboard() ? 'notifications' : 'overview', null); },
    bvaRange(el){ E.set({ bvaRange: el.dataset.v }); },
    pwTrendRange(el){ if(window.EKO_TIP) window.EKO_TIP.hide(); E.set({ pwTrendRange: el.dataset.v }); },
    ewPeriod(el){ E.set({ ewPeriod: el.dataset.v }); },
    ewDate(el){ if(el.validity && el.validity.badInput) return;   /* a half-typed date: keep the last full one until this one is complete */
      E.set(el.dataset.f === 'from' ? { ewFrom: el.value } : { ewTo: el.value }); },
    wtTrendRange(el){ if(window.EKO_TIP) window.EKO_TIP.hide(); E.set({ wtTrendRange: el.dataset.v }); },
    gsTrendRange(el){ if(window.EKO_TIP) window.EKO_TIP.hide(); E.set({ gsTrendRange: el.dataset.v }); },
    pwBoard(el){
      if(window.EKO_TIP) window.EKO_TIP.hide();
      const v = el.dataset.i;
      E.set({ pwBoard: String(E.state.pwBoard) === String(v) ? null : v });
    },
    anomRange(el){ E.set({ anomRange: el.dataset.v, anomFrom: null, anomTo: null, anomWinRange: null }); },
    anomDay(el){
      const v = Number(el.dataset.d);
      const cur = (E.state.anomDays || []).slice();
      const i = cur.indexOf(v);
      if (i >= 0) cur.splice(i, 1); else cur.push(v);
      E.set({ anomDays: cur });
    },
    anomPmu(el){
      const v = el.dataset.id;
      const cur = (E.state.anomPmus || []).slice();
      const i = cur.indexOf(v);
      if (i >= 0) cur.splice(i, 1); else cur.push(v);
      E.set({ anomPmus: cur });
    },
    /* Widget maximise (client request): ⛶ opens the widget enlarged in a
       centred dialog — a live snapshot clone, closed by ✕, Esc or the
       backdrop. Charts scale up because they are width-relative SVGs. */
    wmax(el){
      const w = el.closest('.pwwidget,.pwtile,.alcard,.syscard,.ovk');
      if(!w) return;
      ACTS.wmaxClose();
      const ov = document.createElement('div');
      ov.id = 'wmaxov';
      const wl = w.querySelector('.alcardt, .ovklbl, .pwth'); const wlbl = wl ? wl.textContent.trim() : '';
      const wc = w.querySelector('.alcardm, .ovkcap'); const wcap = wc ? wc.textContent.trim() : '';
      ov.innerHTML = `<div class="wmaxbox" role="dialog" aria-modal="true">
        <button class="wmaxai aibtn tipU" data-act="aiOpen" data-ai-label="${C.esc(wlbl)}" data-ai-cap="${C.esc(wcap)}" data-tip="${C.esc(E.t('ai.about'))}" aria-label="${C.esc(E.t('ai.about'))}">${C.icon('spark', 16)}</button>
        <button class="wmaxx" data-act="wmaxClose" aria-label="${C.esc(E.t('close'))}">✕</button>
        <div class="wmaxbody"></div></div>`;
      const clone = w.cloneNode(true);
      clone.querySelectorAll('.wchrome').forEach(n => n.remove());
      ov.querySelector('.wmaxbody').appendChild(clone);
      ov.addEventListener('click', ev => { if(ev.target === ov) ACTS.wmaxClose(); });
      (window.DASHBOARD_ROOT || document.body).appendChild(ov);
      ov.querySelector('.wmaxx').focus();
    },
    wmaxClose(){ const ov = document.getElementById('wmaxov'); if(ov) ov.remove(); },
    /* O&M and warranty. Hosted mode stays on /api/fin/file. Standalone opens the FIN record on this host. */
    docOpen(el){
      let url = '';
      let download = '';
      try {
        const u = new URL(el.dataset.url || '', location.origin);
        if (u.origin !== location.origin) return;
        const cfg = window.DashboardData && window.DashboardData.config;
        const rec = u.pathname.match(/^\/api\/([^/]+)\/rec\/(p:[A-Za-z0-9_]+:r:[0-9a-fA-F-]+)\/file$/);
        if (cfg && cfg.directMode && rec && rec[1] === cfg.project) {
          url = u.pathname;
          download = url;
        } else if (u.pathname === '/api/fin/file') {
          const ref = u.searchParams.get('ref') || '';
          if (!/^@p:[A-Za-z0-9_]+:r:[0-9a-fA-F-]+$/.test(ref)) return;
          url = '/api/fin/file?ref=' + encodeURIComponent(ref);
          download = url + '&download=1';
        } else return;
      } catch (e) { return; }
      if (url.indexOf('/api/fin/') === 0 && window.EKO_PROJECT_BASE) {
        url = window.EKO_PROJECT_BASE + url;
        download = window.EKO_PROJECT_BASE + download;
      }
      openFramePopup({ title: el.dataset.title || 'PDF', src: url, download, tab: url });
    },
    /* The Eko Hospital roof schematic, listed in the Assets register for that project only. It opens in the main content area (not a popup) with a
       Back to Dashboard button, and reads the same live FIN equipment feed as every asset panel. */
    roofOpen(){ openRoofView(); },
    roofBack(){ closeRoofView(); E.set({}); },
    docClose(){ const ov = document.getElementById('docov'); if (ov) ov.remove(); },
    /* Asset panel wide mode: a real state toggle (not a snapshot) so the
       tabs, work-order buttons and live values keep working while wide. */
    apWide(){ E.set({ apWide: !E.state.apWide }); },
    goPage(el){ E.go(el.dataset.page || 'stub', E.state.module, el.dataset.sub || null); },
    goAlarms(){ E.go('marsa-overview', 'overview', null); },
    teaser(el){ const m = E.nav.modules.find(x=>x.id===el.dataset.mod);
      if(m) E.state.moduleLabel = m.label;
      E.set({ born:'dlg', teaserKey: el.dataset.teaser, dlg:'teaser', mobMore:false }); },
    pageBack(){ if(window.EKO_SURF) window.EKO_SURF.back(); },
    /* D125/D126: add-ons — the administration page's switches */
    addonState(el){ window.EKO_ADDONS.setState(E, el.dataset.key, el.dataset.v); window.EKO_ADDONS.apply(E); if(E.state.module && window.EKO_ADDONS.lockFor(E, E.state.module, E.state.sub)){   /* re-stamp first: if the page we are on just became an add-on, go to the landing */ const l = E.landing(); E.state.pageId = l.pageId; E.state.module = l.module; E.state.sub = null; } render(); },
    addonShow(el){ window.EKO_ADDONS.setOption(E, 'showAddOns', el.dataset.v === '1'); render(); },
    addonReset(){ window.EKO_ADDONS.reset(); render(); },
    navExp(el, ev){ ev.stopPropagation(); const id = el.dataset.mod;
      const willOpen = E.state.navCollapsed === id || !(E.state.exp[id] || E.state.module === id);   /* what the rail shows now: the active module is open unless folded away */
      E.state.navCollapsed = willOpen ? null : id;
      E.state.exp = willOpen ? { [id]: true } : {};
      if(willOpen) E.state.born = 'nsub:'+id;
      render(); },
    navMin(){ E.state.navMin = !E.state.navMin; if(!E.state.navMin) E.state.born = 'navx';
      navStore.set('eko-nav', E.state.navMin?'min':'full'); render(); },
    sysExpTgl(el, ev){ ev.stopPropagation(); const g = el.dataset.v;
      E.state.sysExp[g] = E.state.sysExp[g] === false; render(); },
    ovpMin(){ if(window.EKO_SCN && window.EKO_SCN.on(E)){ E.state.scnOvpOpen = !E.state.scnOvpOpen; render(); return; }   /* E15 port (D182): the scenario's own setting, the user's choice kept */
      E.state.ovpMin = !E.state.ovpMin; ls.set('eko-ovp', E.state.ovpMin?'min':'full'); render(); },
    panMin(){ E.state.panMin = !E.state.panMin; ls.set('eko-pan', E.state.panMin?'min':'full'); render(); },
    regMin(){ E.state.regMin = !E.state.regMin; ls.set('eko-reg', E.state.regMin?'min':'full'); render(); },
    mobMore(){ E.set({ born: E.state.mobMore?null:'dlg', mobMore: !E.state.mobMore }); },

    lang(el){ E.lang = el.dataset.v; ls.set('eko-lang', E.lang); applyLang(); render(); },
    theme(el){ E.state.themeMode = el.dataset.v; ls.set('eko-theme-mode', el.dataset.v); applyTheme(); render(); },
    /* D129: the top-bar toggle cycles light and dark explicitly (Auto is a Settings choice) */
    themeToggle(){ const dark = (window.DASHBOARD_ROOT||document.documentElement).getAttribute('data-theme') !== 'light'; E.state.themeMode = dark ? 'light' : 'dark'; ls.set('eko-theme-mode', E.state.themeMode); applyTheme(); render(); },
    settingsTab(el){ E.state.rlAsk = false; E.set({ settingsTab: el.dataset.v }); },
    signOut(){ E.set({ born:'dlg', dlg:'signout' }); },
    projectOpen(el){ window.EKO_PROJECTS.open(el.dataset.id || null); },
    signOut2(){
      if(signingOut) return;
      signingOut = true;
      endFinSession().finally(() => {
        signingOut = false;
        showSignedOut('signedOut');
      });
    },
    /* Packaged viewer: /login on the backend that is still running. Studio reloads; FIN is reconnected from the studio panel. */
    signIn(){ if(packagedViewer() && !readsFinDirectly()){ location.assign((window.EKO_PROJECT_BASE || '') + '/login'); return; } location.reload(); },
    wallOpen(){ const url = wallUrl(wallScope(), 'tab', E.state.wallCfgId); E.state.dlg = null; if(window.__wallOpenHook) window.__wallOpenHook(url); else window.open(url, '_blank', 'noopener'); render(); },   /* D107 */
    /* D109: the control room settings dialog, per display */
    wallCfg(el){ const id = E.state.wallCfgId || 'default', k = el.dataset.k, v = el.value, patch = {};
      if(k === 'panel'){ const m = /^(\d+)x(\d+)$/.exec(v); patch.panelW = m ? +m[1] : null; patch.panelH = m ? +m[2] : null; }
      else { const n = parseFloat(v); if(!isFinite(n)) return; patch[k] = n; }
      window.EKO_WALL.saveSettings(id, patch); render(); },
    wallCfgPane(el){ const id = E.state.wallCfgId || 'default', s = window.EKO_WALL.settingsFor(E, id), set = new Set(s.panes); if(el.checked) set.add(el.value); else set.delete(el.value); window.EKO_WALL.saveSettings(id, { panes: window.EKO_WALL.PANES.filter(p => set.has(p)) }); render(); },
    wallCfgId(el){ E.state.wallCfgId = (String(el.value || '').trim().replace(/[^\w-]/g, '') || 'default'); render(); },
    wallCfgReset(){ window.EKO_WALL.resetSettings(E.state.wallCfgId || 'default'); render(); },
    /* D111: the wall's own controls */
    wallGear(el, ev){ window.EKO_WALL.ACTS.wallGear(el, ev); }, wallClose(el, ev){ window.EKO_WALL.ACTS.wallClose(el, ev); }, wallExit(el, ev){ window.EKO_WALL.ACTS.wallExit(el, ev); },
    wallLock(el, ev){ window.EKO_WALL.ACTS.wallLock(el, ev); }, wallSet(el, ev){ window.EKO_WALL.ACTS.wallSet(el, ev); },
    wallOpenAsset(el, ev){ window.EKO_WALL.ACTS.wallOpenAsset(el, ev); }, wallOpenSite(el, ev){ window.EKO_WALL.ACTS.wallOpenSite(el, ev); },
    disclose(el){ const k = el.dataset.v || el.dataset.k; E.state.disclose[k] = !E.disclose(k); saveDisclose(); render(); },
    discloseOff(el){ const k = el.dataset.v || el.dataset.k; E.state.disclose[k] = false; saveDisclose(); render(); },
    rolePreview(el){ const r = el.dataset.v; E.state.rolePreview = r === (E.data.user || {}).role ? null : r; ss.set('eko-role-preview', E.state.rolePreview || '');
      E.state.disclose = loadDisclose(); E.state.dlg = null; const l = E.landing(); E.go(l.pageId, l.module, l.sub); },
    viewAs(el){ const P = window.EKO_PERSONA; if(!P || !P.set(E, el.dataset.v)) return;
      E.state.dlg = null; E.state.ovpMin = false; E.state.assetSel = null;
      const l = P.landing(E) || E.landing(); const ok = !!(window.EKO_LAYOUTS && window.EKO_LAYOUTS[l.pageId]);
      E.go(ok ? l.pageId : E.overviewId(), ok ? l.module : 'overview', ok ? (l.sub || null) : null); },
    dlg(el){ const r = el.getBoundingClientRect();
      E.state.dlgAnchor = (r.left + r.right) / 2;
      E.state.dlgAnchorBottom = r.bottom;
      if(el.dataset.v === 'alerts') E.state.alertDetails = true;
      E.set({ born:'dlg', dlg: el.dataset.v, palQ:'', palSel:0, mobMore:false, helpTab: el.dataset.tab || 'legend', settingsTab: el.dataset.stab || E.state.settingsTab }); },   /* a menu closes on selection (R1) */
    helpTab(el){ E.set({ helpTab: el.dataset.v }); },
    closeDlg(){ E.state.rlAsk = false; E.set({ dlg:null, mobMore:false }); },
    none(){},

    alarmSnd(el){ ls.set('eko-alarm-snd-on', el.checked ? '1' : '0'); if (el.checked) playAlarmSound(); },
    alarmSndPick(el){ if (ALARM_SOUNDS.some(s => s.id === el.value)) ls.set('eko-alarm-snd', el.value); playAlarmSound(); },
    /* Alarm filters change the display only, never the ribbon. */
    fltSev(el){ const s = E.state.alarmF.sev, v = el.dataset.v;
      s.has(v) ? s.delete(v) : s.add(v); render(); },
    ackTgl(){ E.set({ showAcked: !E.state.showAcked }); },
    fltReset(){ E.state.alarmF.sev.clear();
      ss.del('eko-mk'); E.set({ showAcked: true, markersOn: true }); },
    alertDetails(){ E.set({ alertDetails: E.state.alertDetails === false }); },
    alertGo(el){
      if (E.coreUi) window.EKO_POPUI?.close(true);
      E.set({ born:'asset', dlg:null, assetSel: el.dataset.asset,
        apTab: E.coreUi ? 'alarms' : E.state.apTab || 'alarms', apAlarmId: el.dataset.alarm || null, mkPop: null });
    },
    mkDetails(el){
      const alarm = E.alarm(el.dataset.alarm);
      if (!alarm || E.state.mkPop !== alarm.id || E.state.signedOut) return;
      focusEquipment(alarm.asset, alarm);
    },
    fltSys(el){ const s = E.state.alarmF.sys, v = el.dataset.v;
      s.has(v) ? s.delete(v) : s.add(v); render(); },
    tgTgl(el){ const g = el.dataset.g;
      E.state.triageOpen[g] = E.state.triageOpen[g] === false; render(); },
    alHist(el){ const id = el.dataset.v;
      E.state.alHistOpen[id] = !E.state.alHistOpen[id]; render();
      const b = document.querySelector('[data-act="alHist"][data-v="' + CSS.escape(id) + '"]'); if(b) b.focus({ preventScroll: true }); },   /* render() rebuilds the button: keep the keyboard where it was */

    /* Asset journey: any entry point opens the ONE docked panel. */
    openAsset(el){
      const assetId = el.dataset.asset;
      const tab = el.dataset.tab || E.state.apTab || 'alarms';
      E.set({ born: E.state.assetSel?null:'asset', assetSel: assetId, apTab: tab, apAlarmId: null, mkPop:null });   /* the camera stays put: Locate in 3D moves it */
    },
    async connShow(el){
      const on = el.getAttribute('aria-pressed') !== 'true';
      let shown = false;
      try { shown = await window.EKO_HOST_ENGINE?.showConnected?.(el.dataset.asset, on); } catch { shown = false; }
      if(window.EKO !== E) return;
      if(on && !shown) toast(E.t('conn.showFailed'), 'warn');
      render();
    },
    closeAsset(){
      const patch = { assetSel: null, apAlarmId: null };
      const focused = E.state.mkFrom?.for === E.state.paint;
      leaveSelection(patch);
      if (!focused && E.state.pageId !== 'heatmap') goHome();
    },
    apTab(el){ E.set({ apTab: el.dataset.v }); },
    cardAlarm(el){ E.set({ apAlarmId: el.dataset.alarm }); },
    /* E15 port (D180): Full analytics opens the page that owns the asset, the panel still docked; a fire or security asset opens Security, or Systems where Security is locked (Marsa Al Arab) */
    apFull(el){ const a = (E.data.assets || []).find(x => x.id === el.dataset.asset) || {};
      const SYS = { hvac:'hvac', vent:'hvac', pumps:'hvac', elec:'electrical', fire:'life', sec:'security' };
      const sec = a.sys === 'fire' ? 'fire' : a.sys === 'sec' ? 'access' : null;
      if(sec && window.EKO_SEC && !(window.EKO_ADDONS && window.EKO_ADDONS.lockFor(E, 'security', sec))){ E.go('sec-' + sec, 'security', sec); return; }
      E.go('systems', 'systems', SYS[a.sys] || null); },
    apHistStep(el){ apHistGo(apHistAt() + (+el.dataset.v)); },
    alAll(){ E.set({ alAll: !E.state.alAll }); },
    resetLayout(){ E.set({ rlAsk:true }); },
    resetLayout2(){ E.state.rlAsk = false;
      ss.del('eko-mk'); E.state.markersOn = true;                     /* D70: markers visible again */
      if(window.EKO_SPLIT) window.EKO_SPLIT.resetAll(); else E.set({}); },
    cwo(el){ const id = el.dataset.asset;
      /* D50: optimistic create through the CMMS facade — the morph shows
         "Raising\u2026" until wo.accepted returns with the external number;
         a failure queues with backoff and raises ONE error notification
         with Retry (the button returns to idle so a manual re-raise works). */
      E.state.woPhase = E.state.woPhase || {};
      E.state.woPhase[id] = 'raising'; render();
      if(window.EKO_CMMS) window.EKO_CMMS.createWorkOrder({ assetId: id });
      else { delete E.state.woPhase[id]; render(); } },
    woOpen(el){ E.set({ assetSel: el.dataset.asset, apTab: 'alarms' }); },
    async locate(el){ const id = el.dataset.asset;
      if(E.state.locFocus?.pending && E.state.locFocus.assetSel === id) return;
      const selectedAlarm = E.alarm(E.state.apAlarmId);
      const a = selectedAlarm?.asset === id ? selectedAlarm : E.data.alarms.find(x => x.asset === id);
      const request = ++locateRequest;
      const current = (page, asset) => window.EKO === E && !E.state.signedOut && request === locateRequest
        && E.state.pageId === page && E.state.assetSel === asset;
      const from = { pageId: E.state.pageId, module: E.state.module, sub: E.state.sub };
      const selected = E.state.assetSel;
      const options = { besidePanel: true, bimId: a?.bimId };
      let found;
      try {
        const engine = E.engine;
        found = engine.canFrameAsset ? await engine.canFrameAsset(id, options) : engine.locatable?.(id);
      } catch { found = false; }
      if(!current(from.pageId, selected)) return;
      if(found === false){ toast(E.t('assetLocateFailed', { name: id }), 'warn'); return; }
      /* Three cases, none saved. The desktop Asset Register has its own model strip: Locate in 3D is a view
         state there (locFocus) that hides only the central grid, so the Studio chrome and the asset panel stay.
         A stacked layout (no strip) opens the Overview's full-screen model, and Back returns to this page.
         Any other page just moves the camera, as it always did. */
      const strip = document.querySelector('.regmodelwrap, .regrail');   /* the collapsed model is the Model rail: Locate opens it */
      const onStrip = !!strip && strip.getClientRects().length > 0;
      const prevFocus = E.state.locFocus?.pending ? null : E.state.locFocus;
      const prevFullscreen = E.state.modelFs;
      let focus = null;
      if(!onStrip && E.stacked()){
        if(E.state.pageId !== 'marsa-overview') E.go('marsa-overview', 'overview', null);   /* go() ends any focus and resets the model */
        focus = { assetSel: id, back: from.pageId === 'marsa-overview' ? null : from, pending: true };
        E.set({ locFocus: focus, assetSel: id, modelFs: true, mkPop: null });
      } else if(onStrip){
        focus = { assetSel: id, back: null, pending: true };
        E.set({ locFocus: focus, assetSel: id, mkPop: null });
      }
      const page = E.state.pageId, asset = E.state.assetSel;
      const back = wayBack(id);
      try { found = await E.engine.flyTo(id, options); }
      catch { found = false; }
      if(!current(page, asset)) return;
      if(found === false){
        if(focus?.back) E.go(from.pageId, from.module, from.sub);
        if(focus) E.set({ locFocus: prevFocus, modelFs: prevFullscreen, assetSel: selected });
        toast(E.t('assetLocateFailed', { name: id }), 'warn');
        return;
      }
      if(focus) focus.pending = false;
      E.set({ mkFrom: back, mkPulse: a?.id || null, paint: id });
      if(a) setTimeout(() => { if(E.state.mkFrom === back) E.set({ mkPulse: null }); }, 2200);
    },
    /* Back to Assets (also Escape): leaves the focus. On the strip that is only the flag (the panel and the
       highlight stay); a stacked layout goes back to the page it came from, and go() resets the model for it. */
    /* Back from the model to the view that opened it (Live Twin: Back to Schematic), stored in state.bimBack by that view */
    bimBack(){ const b = E.state.bimBack; if(!b) return; E.state.bimBack = null; E.state.modelFs = false; E.go(b.from.pageId, b.from.module, b.from.sub); },
    locBack(){ const lf = E.state.locFocus; if(!lf) return;
      if(lf.back){ E.go(lf.back.pageId, lf.back.module, lf.back.sub); E.set({ assetSel: lf.assetSel, mkFrom: null }); }
      else { Object.assign(E.state, { locFocus: null, modelFs: false, assetSel: lf.assetSel || E.state.assetSel }); leaveSelection(); } },

    /* One handler for the bar, the sheet, the radial, and the shortcut keys.
       Select and Measure share the click. Slice stays on until it is clicked off or Reset. */
    vtool(el){ const k = el.dataset.v, d = E.state.dock, VT = window.EKO_VT;
      const def = VT.byId(k);
      /* D74: a tool the engine cannot run says why when clicked */
      if(def && VT.state(E, def).dis){ toast(E.t('toolNeedsLive', { t: E.t(def.label) })); return; }
      const prev = d.bloom;
      E.state.radial = null;
      if(k === 'closeMore'){ d.bloom = null; render(); return; }
      if(k === 'reset'){ resetViewer(); return; }
      if(!def) return;
      /* The tree shares the summary panel with nothing else, so picking any other tool closes it the way
         clicking Tree again does (the summary comes back where it was). Reset and the phone's More leave it. */
      if(E.state.treeOpen && ['tool','bloom','toggle'].includes(def.kind)){
        E.state.sumScrollBack = E.state.sumScroll || 0; E.state.treeOpen = false;
      }
      if(def.kind === 'tool'){
        /* Select and Measure take clicks. Slice is a latch: it stays on beside them.
           Clicking Slice while another tool has the clicks re-arms the cut.
           Clicking it again, while it has the clicks, removes the planes. */
        if(k === 'slice'){
          if(d.tool === 'measure' && E.engine.clearMeasure) E.engine.clearMeasure();
          if(d.tool === 'select') E.dropSelection();
          if(d.tool === 'slice' && d.slice){
            d.slice = false; d.tool = null;
            if(E.engine.clearSection) E.engine.clearSection();
          } else {
            d.slice = true; d.tool = 'slice';
            if(E.engine.startSlice) E.engine.startSlice();
          }
          d.bloom = null;
        } else {
          const next = d.tool === k ? null : k;
          if(d.tool === 'measure' && next !== 'measure' && E.engine.clearMeasure) E.engine.clearMeasure();
          if(d.tool === 'select' && next !== 'select') E.dropSelection();
          if(d.tool === 'slice' && E.engine.stopSlice) E.engine.stopSlice();
          d.tool = next; d.bloom = null;
          if(next === 'measure' && E.engine.startMeasure) E.engine.startMeasure('point');
        }
      }
      else if(def.kind === 'panel'){
        if(E.stacked()) return;
        /* The summary and the tree share one panel. Opening the tree leaves the summary's state alone
           (collapsed or not, scrolled where it was); closing brings it back as it was. */
        const pad = document.querySelector('#ovp:not([data-tree]) .ovpad');
        if(!E.state.treeOpen){ if(pad) E.state.sumScroll = pad.scrollTop; }
        else E.state.sumScrollBack = E.state.sumScroll || 0;
        const closing = E.state.treeOpen;
        E.state.treeOpen = !E.state.treeOpen; d.bloom = null;
        /* Closing the tree is Reset View: what it hid, the floors and the layers all come back. Opening leaves the view alone. */
        if(closing){ resetViewer(); return; }
      }
      else if(def.kind === 'toggle'){ d.minimap = !d.minimap; d.bloom = null; if(d.minimap) E.state.born = 'bloom'; }
      else if(def.kind === 'more'){ const inMore = ['more','layers','style'].includes(d.bloom);
        d.bloom = (el.classList && el.classList.contains && el.classList.contains('vmback')) ? 'more' : (inMore ? null : 'more'); }
      else if(def.kind === 'bloom'){ d.bloom = d.bloom === k ? null : k; }
      if(d.bloom && d.bloom !== prev) E.state.born = 'bloom';
      render(); },
    elHide(){ const id = E.state.paint; if(!id) return; E.engine.hideElement(id); E.state.elHidden = true; E.clearSelection(); },
    elIsolate(){ const id = E.state.paint; if(!id) return; E.engine.isolateElement(id); E.set({ elHidden: true, elMenu: null }); },
    elShowAll(){ E.engine.showAllElements(); E.set({ elHidden: false, elMenu: null }); },
    elClear(){ E.clearSelection(); },
    setLevel(el){ showLevel(el.dataset.v, true); },
    /* Isolate floor: the picked floor alone instead of that floor and everything below it. The picker stays open. */
    floorAlone(){ const d = E.state.dock; d.floorAlone = !d.floorAlone;
      if(d.level !== 'ALL' && E.engine && typeof E.engine.isolateLevel === 'function') E.engine.isolateLevel(d.level, true);
      render(); },
    setLayer(el){
      const layer = el.dataset.v;
      let sel = window.EKO_VT.pickedLayers(E).slice();
      if(layer === 'all') sel = [];
      else if(sel.indexOf(layer) >= 0) sel = sel.filter(id => id !== layer);
      else sel.push(layer);
      E.state.dock.layer = sel.length ? sel : 'all';
      E.state.dock.layerContext = false;   /* a pick from the menu shows exactly what was picked */
      if(E.engine && typeof E.engine.setLayerVisibility === 'function') E.engine.setLayerVisibility(E.state.dock.layer);
      render();
    },
    setStyle(el){ E.state.dock.style = el.dataset.v; E.state.dock.bloom = null; render(); },   /* D72: every choice closes */
    /* D88–D91: reports — build → narrate → freeze → store → notify → preview */
    async rpRun(spec){ if(E.state.rpBusy) return; E.set({ rpBusy:true });
      try{ const doc = await window.EKO_R.generate(E, spec);
        E.state.rpBusy = false; E.state.report = doc; E.state.dlg = null; E.state.rp = { intent:null, text:'' }; E.state.askHint = null;
        E.go('report-preview', 'reports', null); }
      catch(err){ E.state.rpBusy = false; console.error(err); toast(E.t('rpFailed'), 'warn'); render(); } },
    rpGen(el){ ACTS.rpRun({ templateId: el.dataset.v, siteKey:E.data.key, period:null, params:{} }); },
    rpRegen(){ const d = E.state.report; if(d) ACTS.rpRun(JSON.parse(JSON.stringify(d.spec))); },
    rpSugg(){ const s = window.EKO_RI.suggest(E); ACTS.rpRun({ templateId:s.templateId, siteKey:E.data.key, period:s.period, params:s.params }); },
    rpPick(el){ const tpl = window.EKO_R.templates()[el.dataset.v];
      if(!tpl.needsAlarm){ ACTS.rpGen(el); return; }
      const s = window.EKO_RI.suggest(E);
      const intent = { text:'', templateId:tpl.id, period:tpl.defaultPeriod, params:{ alarmId: s.params.alarmId || E.data.alarms[0].id }, ambiguous:false };
      if(window.EKO_SURF) window.EKO_SURF.noteOpener({ act:'dlg', v:'rpconfirm' });
      E.set({ born:'dlg', dlg:'rpconfirm', rp:{ intent, text:'' } }); },
    /* D92: the ONE AI entry is the Ask EKO bar; a report ask opens the
       confirmation dialog with what was understood */
    rpAsk(el, text){ const q = String(text || '').trim(); if(!q) return;
      const intent = window.EKO_RI.parse(E, q);
      if(window.EKO_SURF) window.EKO_SURF.noteOpener({ act:'dlg', v:'rpconfirm' });
      E.set({ born:'dlg', dlg:'rpconfirm', rp:{ intent, text:q }, askHint:null }); },
    rpAskFocus(){ E.state.dlg = null; if(window.EKO_AI){ if(window.EKO_SURF) window.EKO_SURF.noteOpener({ act:'rpAskFocus' }); window.EKO_AI.open(null); } E.set({ askHint:'report', born:'ai' }); },   /* D133: the conversation opens in report mode */
    rpConfirm(){ const it = E.state.rp.intent; if(!it || !it.templateId) return;
      ACTS.rpRun({ templateId:it.templateId, siteKey:E.data.key, period:it.period || null, params:it.params || {} }); },
    rpHub(){ E.state.dlg = null; E.go('reports', 'reports', null); },
    rpHubF(el){ E.set({ rpHubF: el.dataset.v }); },
    rpHubRemoved(){ E.set({ rpHubRemoved: !E.state.rpHubRemoved }); },
    rpOpen(el){ const d = window.EKO_R.store.get(el.dataset.v); if(!d) return; E.state.report = d; E.state.dlg = null; E.go('report-preview', 'reports', null); },
    rpPdf(){ if(E.state.report){ window.EKO_RX.pdf(E, E.state.report); render(); } },
    rpPdfId(el){ const d = window.EKO_R.store.get(el.dataset.v); if(d){ window.EKO_RX.pdf(E, d); render(); } },
    rpXlsx(){ if(E.state.report){ window.EKO_RX.xlsx(E, E.state.report); toast(E.t('rpXlsxDone'), 'ok'); render(); } },
    /* removal is soft and undoable: the id stays citable, the audit says who and when */
    rpDel(el){ const id = el.dataset.v; window.EKO_R.store.remove(E, id);
      toast(E.t('rpRemovedToast', { id }), 'info', { label:E.t('rpUndo'), act:'rpRestore', v:id }); render(); },
    rpRestore(el){ const id = el.dataset.v; window.EKO_R.store.restore(E, id); toast(E.t('rpRestoredToast', { id }), 'ok'); render(); },
    /* D73: the bar collapses to one icon and back; persists like the nav */
    vbarTgl(){ E.state.vbarMin = !E.state.vbarMin; E.state.dock.bloom = null; ls.set('eko-vbar', E.state.vbarMin ? 'min' : 'full'); render(); },
    /* D72: floor stepper — levels are listed top to bottom in site data */
    lvlStep(el){ const lv = window.EKO_VT.levelsOf(E), d = E.state.dock;
      const i = lv.indexOf(d.level);
      let n;
      if(d.level === 'ALL'){ const g = lv.findIndex(x => /ground/i.test(x)); n = el.dataset.v === 'up' ? (g >= 0 ? g : 0) : lv.length - 1; }
      else n = el.dataset.v === 'up' ? i - 1 : i + 1;
      if(n < 0 || n >= lv.length) return;
      showLevel(lv[n], false); },
    setTone(el){
      E.state.dock.tone = el.dataset.v;
      if (window.StudioViewer && window.StudioViewer.setXrayColor) window.StudioViewer.setXrayColor(el.dataset.v);
      else window.dispatchEvent(new CustomEvent('dashboard-event', { detail: { action: 'setXrayColor', color: el.dataset.v } }));
      render();
    },
    setAlerts(el){ E.state.dock.alerts = el.dataset.v === 'none' ? 'none' : el.dataset.v;
      E.state.dock.bloom = null; render(); },

    tlRange(el){ E.set({ tlRange: el.dataset.v, tlMenu: el.dataset.v === 'custom', histAge: null }); },   /* Custom keeps the menu open for its dates */
    tlRangeSel(el){ E.set({ tlRange: el.value }); },
    tlMenu(){ E.set({ tlMenu: !E.state.tlMenu, tlMetricMenu: false }); },
    tlDate(el){ if(el.validity && el.validity.badInput) return;
      const next = el.dataset.f === 'from' ? { tlFrom: el.value } : { tlTo: el.value }, f = next.tlFrom ?? E.state.tlFrom, to = next.tlTo ?? E.state.tlTo;
      E.set(Object.assign(next, { histAge: null, tlMenu: !(f && to && f <= to) })); },   /* both dates picked, in order: the menu closes */
    /* D128 (restores the two-step over D69): a marker click opens the popup
       anchored to the marker; "Details" in the popup opens the panel. Clicking
       the open popup's own marker closes it. A cluster shows its worst alarm
       with the count. */
    mkOpen(el){ openAlarmMarker(E.alarm(el.dataset.alarm), 0); },
    mkAsset(el){ if(el.dataset.asset) openMarkerPopup('asset:' + el.dataset.asset, 0); },
    mkToggle(){ setAlarmMarkers(!E.state.markersOn); },
    /* the point labels on the selected equipment's 3D graphic (hvacLabels.ts reads EKO.state.eqLabelsOn): labels only, never the model */
    eqLabelsToggle(){ const on = E.state.eqLabelsOn === false; ss.set('eko-eql', on ? '1' : '0'); E.set({ eqLabelsOn: on }); },
    ackAlarm(el, ev){
      ev?.stopPropagation();
      const a = E.alarm(el.dataset.alarm);
      if (!a || a.ack) return;
      if (E.coreUi) {
        if (E.canAcknowledgeAlarm(a)) ACTS.alertGo({ dataset: { asset: a.asset, alarm: a.id } });
        return;
      }
      if(window.EKO_PWA) window.EKO_PWA.haptic('ack');
      const d = new Date();
      a.ack = { time: String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'), who: E.initials() || '—' };
      render();
    },
    /* By-system row: ONE click from the Overview filters the register to
       that system's alarmed assets (spec: filter by system, ≤2 clicks). */
    fltSysGo(el){
      if(configuredPageGate(E.nav, 'assets', 'assets-register', 'reg')) { E.go('assets-register', 'assets', 'reg'); return; }
      leavePanel('assets-register'); E.set({ pageId:'assets-register', module:'assets', sub:'reg',
      regQ:'', regStF:null, regSysF: el.dataset.v, regSevF:null }); },
    regSysClear(){ E.set({ regSysF:null }); },
    /* D100: a quick filter link ("2 stale") sets one grid filter */
    dgQuick(el){ const s = window.EKO_DG.st(E, window.EKO_DG.specs.assets); const f = s.filters[el.dataset.k]; s.filters[el.dataset.k] = (f && f.in && f.in.length === 1 && f.in[0] === el.dataset.v) ? {} : { in:[el.dataset.v] }; s.dirty = true; render(); },
    regSevClear(){ E.set({ regSevF:null }); },
    tlHist(){ if(E.state.histAge==null) E.set({ histAge: 2 }); },
    tlMetric(el){ E.set({ tlMetric: el.dataset.v, tlMetricMenu: false }); },
    tlMetricMenu(){ E.set({ tlMetricMenu: !E.state.tlMetricMenu, tlMenu: false }); },
    /* Timeline stepping walks the SAME derived event list the timeline draws
       (E.events(), ageH in hours) — D56 fix: it read a data field that does
       not exist and threw on every click. */
    tlPrev(){ const cur = E.state.histAge==null ? 0 : E.state.histAge;
      const older = E.events().filter(e=>e.ageH>cur+.01);
      if(older.length) E.set({ histAge: older.sort((a,b)=>a.ageH-b.ageH)[0].ageH }); },
    tlNext(){ const cur = E.state.histAge; if(cur==null) return;
      const newer = E.events().filter(e=>e.ageH<cur-.01);
      E.set({ histAge: newer.length ? newer.sort((a,b)=>b.ageH-a.ageH)[0].ageH : null }); },
    mkClu(el){ const al = (el && el.dataset.alarm && E.alarm(el.dataset.alarm)) || E.data.alarms.find(x=>x.sev==='critical') || E.data.alarms[0];
      openAlarmMarker(al, +((el && el.dataset.n) || 0)); },
    viewBack(){ E.back.go(); },
    mkClose(){ E.set({ mkPop: null, mkPopN: 0 }); },

    /* Timeline. */
    tlScrub(el, ev){ const r = el.getBoundingClientRect();
      let f = (ev.clientX - r.left) / r.width;
      if((window.DASHBOARD_ROOT||document.documentElement).dir === 'rtl') f = 1 - f;
      const W = window.EKO_V.tlWin(E), age = W.back + (1 - Math.max(0, Math.min(1, f))) * W.hours;
      E.set({ histAge: age < 0.5 ? null : age }); },
    tlEvent(el, ev){ ev.stopPropagation(); E.set({ histAge: Number(el.dataset.age) }); },
    tlLive(){ E.set({ histAge: null }); },

    /* Palette + ask. */
    palGo(el){ const h = E._palHits[Number(el.dataset.i)];
      if(!h) return;
      if(h.kind === 'asset'){
        if(configuredPageGate(E.nav, 'assets', 'assets-register', 'reg')) { E.go('assets-register', 'assets', 'reg'); return; }
        leavePanel('assets-register'); E.set({ dlg:null, assetSel:h.label, pageId:'assets-register', module:'assets', sub:'reg' }); }
      else if(h.kind === 'tool'){ E.state.dlg = null;
        if(!document.getElementById('vbar')) E.go('marsa-overview', 'overview', null);
        ACTS.vtool({ dataset:{ v:h.tool } }); }
      else if(h.locked){ E.state.dlg = null; ACTS.teaser({ dataset:{ mod:h.mod, teaser:h.teaser } }); }   /* D122: a locked page opens its teaser, as the nav does */
      else { E.state.dlg = null; E.go(h.go.page, h.go.mod, h.go.sub || null); } },
    hmParamMenu(){ E.set({ hmParamMenu: !E.state.hmParamMenu, hmMenu: false }); },
    hmMode(el){
      E.state.hmParamMenu = false;
      E.state.hmMode = el.dataset.v;
      var spec = window.EKO_HEAT_SPEC && EKO_HEAT_SPEC.measure(el.dataset.v);
      if(spec && spec.window && E._hmTimer){ clearInterval(E._hmTimer); E._hmTimer = null; }
      if (window.EKO_HEAT) window.EKO_HEAT.apply(E.state.hmRange);
      E.set(spec && spec.window
        ? { hmMode: el.dataset.v, hmPlay: false, hmStep: null, hmStepLabel: '' }
        : { hmMode: el.dataset.v });
    },
    hmRange(el){
      if (!['live', 'h6', 'today', 'week', 'month', 'custom'].includes(el.dataset.v)) return;
      if(E._hmTimer){ clearInterval(E._hmTimer); E._hmTimer = null; }
      /* A13: Custom range shows its two dates; the range applies once both are picked (hmDate) */
      if (el.dataset.v === 'custom') { const { hmFrom, hmTo } = E.state; if (window.EKO_HEAT && hmFrom && hmTo && hmFrom <= hmTo) window.EKO_HEAT.apply('custom', { from: hmFrom, to: hmTo }); }
      else if (window.EKO_HEAT) window.EKO_HEAT.apply(el.dataset.v);
      E.set({ hmRange: el.dataset.v, hmPlay: false, hmStep: null, hmStepLabel: '', hmMenu: el.dataset.v === 'custom' });   /* Custom keeps the menu open for its dates */
    },
    hmMenu(){ E.set({ hmMenu: !E.state.hmMenu, hmParamMenu: false }); },
    /* the Heat map's step track: a step picked by hand stops the play and shows that step */
    hmSeek(el){
      if(E._hmTimer){ clearInterval(E._hmTimer); E._hmTimer = null; }
      const i = Number(el.value), label = window.EKO_HEAT ? window.EKO_HEAT.step(i) : '';
      E.set({ hmPlay: false, hmStep: i, hmStepLabel: label || '' });
    },
    hmDate(el){
      if (el.validity && el.validity.badInput) return;   /* a half-typed date: keep the last full one */
      const next = el.dataset.f === 'from' ? { hmFrom: el.value } : { hmTo: el.value };
      const from = next.hmFrom ?? E.state.hmFrom, to = next.hmTo ?? E.state.hmTo;
      if (window.EKO_HEAT && from && to && from <= to) window.EKO_HEAT.apply('custom', { from, to });
      E.set(Object.assign(next, { hmPlay: false, hmStep: null, hmStepLabel: '', hmMenu: !(from && to && from <= to) }));   /* both dates picked, in order: the menu closes */
    },
    hmBarMin(){ E.set({ hmMin: !E.state.hmMin, hmMenu: false, hmParamMenu: false }); },
    hmPlay(){
      if(E.state.hmPlay){
        if(E._hmTimer){ clearInterval(E._hmTimer); E._hmTimer = null; }
        if(window.EKO_HEAT) window.EKO_HEAT.step(null);
        E.set({ hmPlay: false, hmStep: null, hmStepLabel: '' });
        return;
      }
      if(E.state.hmRange === 'live' && window.EKO_HEAT){ window.EKO_HEAT.apply('today'); E.state.hmRange = 'today'; }   /* play steps through a window: LIVE plays today */
      var n = window.EKO_HEAT ? window.EKO_HEAT.count() : 0;
      if(!n) return;
      var i = 0;
      var run = function(){
        var label = window.EKO_HEAT.step(i);
        E.set({ hmPlay: true, hmStep: i, hmStepLabel: label || '' });
        i = (i + 1) % n;
      };
      run();
      E._hmTimer = setInterval(run, 1000);
    },
    hmList(el){
      const next = el.dataset.v === 'rooms' ? 'rooms' : 'sensors';
      if(next !== 'rooms' && E.state.hmRoomView){ endRoomFly({ hmList: next }); return; }
      E.set({ hmList: next, hmSel: null });
    },
    hmLevel(el){
      const key = el.dataset.v || '';
      const open = { ...(E.state.hmOpen || {}) };
      open[key] = !open[key];
      E.set({ hmOpen: open });
    },
    hmSel(el){
      const v = el.dataset.v || '';
      const room = ((E.data.heat && E.data.heat.rooms) || []).find(r => r.guid === v);
      if(room){
        if(E.state.hmRoomView && E.state.hmRoomView.guid === v) return;
        const eng = E.engine;
        const kept = E.state.hmRoomView && E.state.hmRoomView.view;
        const view = kept || E.back.save();
        E.set({ hmSel: v, hmRoomView: { guid: v, view: view } });
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if(!E.state.hmRoomView || E.state.hmRoomView.guid !== v || !eng) return;
          if(eng.flyToGid) eng.flyToGid(v);
          if(eng.highlightGid) eng.highlightGid(v);
        }));
        return;
      }
      if(E.state.hmRoomView){ endRoomFly({ hmSel: E.state.hmSel === v ? null : v }); return; }
      E.set({ hmSel: E.state.hmSel === v ? null : v });
    },
    hmOutline(){ E.set({ hmOutline: !E.state.hmOutline }); },
    hmStill(){
      const heat = (window.INJECTED_PROJECT_CONFIG || {}).heatmap || {};
      const host = window.EKO_HOST_ENGINE;
      if(host && host.setOccupancyStill) host.setOccupancyStill(heat.stillRooms === false);
    },
    hmLayer(el){ const l = { ...E.state.hmLayers };
      l[el.dataset.v] = !l[el.dataset.v]; E.set({ hmLayers: l }); }
  };
  /* E15: the Brief's and its focus card's actions join the app's (no name is shared) */
  [window.EKO_BRIEF, window.EKO_BFOCUS, window.EKO_E14, window.EKO_HO].forEach(m => { if(m && m.ACTS) Object.keys(m.ACTS).forEach(k => { if(!ACTS[k]) ACTS[k] = m.ACTS[k]; }); });
  /* a plug-in module's own actions (src/modules/registry.ts); never one of the app's names */
  if(window.EKO_PLUGIN_ACTS) Object.keys(window.EKO_PLUGIN_ACTS).forEach(k => { if(!ACTS[k]) ACTS[k] = window.EKO_PLUGIN_ACTS[k]; });
  /* E15, demo builds only: preview as another person on the site (data.demoUsers), to show a handover received by the next shift */
  ACTS.previewUser = el => { if(!(window.EKO_BUILD && window.EKO_BUILD.demo)) return;
    const p = (E.data.demoUsers || []).find(x => x.name === el.dataset.v); if(!p) return;
    E.data.user = Object.assign({}, E.data.user, { name: p.name, nameAr: p.nameAr, initials: p.initials, role: p.role });
    E.state.rolePreview = null; ss.set('eko-role-preview', ''); E.state.disclose = loadDisclose();
    if(window.EKO_NOTIF && window.EKO_NOTIF.setViewer) window.EKO_NOTIF.setViewer(p.name);
    E.state.dlg = null; if(window.EKO_BRIEF) window.EKO_BRIEF.reset(); E.set({}); };
  E.runAct = (name, data) => { const f = ACTS[name]; if(f) f({ dataset: data || {}, value: (data || {}).v }); };   /* E15: an action by name (js/e14.js) */

  function setAlarmMarkers(on) {
    ss.set('eko-mk', on ? '1' : '0');
    E.set(on ? { markersOn: true } : { markersOn: false, mkPop: null });
  }

  /* the card opens and the camera frames the equipment beside it */
  function focusEquipment(assetId, alarm) {
    const pageId = E.state.pageId;
    const from = { ...wayBack(assetId), pending: true };
    if (E.coreUi) window.EKO_POPUI?.close(true);
    E.set({ born: 'asset', dlg: null, assetSel: assetId, apTab: 'alarms', apAlarmId: alarm?.id || null,
      mkPop: null, mkPopN: 0, paint: assetId, mkFrom: from });
    requestAnimationFrame(async () => {
      const current = () => window.EKO === E && E.state.pageId === pageId && E.state.mkFrom === from;
      if (!current()) return;
      if (E.state.assetSel !== assetId || !document.getElementById('vpmain')) { E.set({ mkFrom: null }); return; }
      let moved;
      try { moved = await E.engine.flyTo(assetId, { besidePanel: true, bimId: alarm?.bimId }); }
      catch { moved = false; }
      if (current()) E.set({ mkFrom: moved === false ? null : { for: assetId, view: from.view } });
    });
  }

  /* the Alarm Center's row menu: Acknowledge in EKO for an alarm id */
  E.acknowledge = id => { const a = E.alarm(id); if (a && !a.ack && E.canAcknowledgeAlarm(a)) acknowledgeAlarm(a); };
  function acknowledgeAlarm(a) {
    if (window.EKO_PWA) window.EKO_PWA.haptic('ack');
    a.ack = E.makeAck(Date.now(), E.initials() || '—');
    render();
  }

  if (E.coreUi) {
    listen(window, 'eko-ui', ev => {
      if (window.EKO !== E) return;
      const d = ev.detail || {};
      const action = window.EKO_SNAP.action(d);
      if (action?.type === 'set-alarm-markers') { setAlarmMarkers(action.visible); return; }
      if (E.state.signedOut) return;
      if (d.action === 'popup.close') {
        if (E.alarm(E.state.mkPop)?.asset === d.assetId) ACTS.mkClose();
        return;
      }
      if (action?.type === 'open-equipment') {
        if (d.fromPopup) { ACTS.mkDetails({ dataset: { alarm: d.alarmId } }); return; }
        const alarm = E.alarm(d.alarmId);
        if (alarm?.asset === action.equipmentId || E.data.assets.some(r => r.id === action.equipmentId)) {
          focusEquipment(action.equipmentId, alarm?.asset === action.equipmentId ? alarm : null);
        }
        return;
      }
      if (action && window.EKO_LAYUI) {
        const methods = {
          'set-layer': ['setLayer', action.groupId, action.visible],
          'reset-layers': ['reset'],
          'save-layer-preset': ['savePreset', action.name],
          'apply-layer-preset': ['applyPreset', action.presetId],
          'delete-layer-preset': ['deletePreset', action.presetId],
        };
        if (Object.hasOwn(methods, action.type)) {
          const [method, ...args] = methods[action.type];
          try { window.EKO_VT.layersPanel(E)[method](...args); }
          catch (error) { toast(error.message, 'bad'); }
          return;
        }
      }
      if (!d.assetId || d.assetId !== E.state.assetSel) return;
      if (d.action === 'wo.raise' && !E.medicalLiveUi) { ACTS.cwo({ dataset: { asset: d.assetId } }); return; }

      if (action?.type === 'focus-asset') E.runAct('locate', { asset: action.equipmentId });
      /* Shelve (WP-CORE-06B): 1, 4 or 8 hours, recorded on the alarm with when; End shelving clears it. Life safety never reaches here (the button is disabled). */
      if (d.action === 'alarm.shelve' || d.action === 'alarm.unshelve') {
        const a = E.alarm(d.alarmId);
        if (a && E.canAcknowledgeAlarm(a)) { a.shelved = d.action === 'alarm.shelve' && Number.isFinite(d.until) ? { until: d.until, at: Date.now() } : null; render(); }
        return;
      }
      if (action?.type === 'acknowledge-alarm') {
        const a = E.alarm(action.alarmId);
        const asset = E.data.assets.find(item => item.id === d.assetId);
        if (E.canAcknowledgeAlarm(a) && !a.ack && (a.asset === d.assetId || asset?.alarms?.includes(a.id))) acknowledgeAlarm(a);
      }
      if (d.action === 'card.tab') {
        const tabs = { alarm: 'alarms', analytics: 'analytics', activity: 'activity', docs: 'om', control: 'control' };
        if (Object.hasOwn(tabs, d.value)) E.set({ apTab: tabs[d.value] });
      }
      if (d.action === 'card.action' && d.value === 'workorder') E.set({ apTab: 'workorder' });
      if (d.action === 'doc.open') E.runAct('docOpen', { url: d.value, title: d.title });
      if (d.action === 'wo.view' && E.data.assets.find(r => r.id === d.assetId)?.workOrders?.some(o => o.id === d.value)) {
        E.set({ apTab: 'workorder' });
      }
      if (d.action === 'ask.open' && window.EKO_AI) {
        const asset = E.data.assets.find(item => item.id === d.assetId);
        window.EKO_AI.ACTS.aiOpen({ dataset: { aiLabel: d.assetId, aiTopic: 'alarms', aiCap: asset?.level || '' } });
      }
    });
  }

  /* E15 port: the click and change handlers of the ported ESG, Security, Evacuation, Maintenance and scenario modules, looked up
     after ours in the pack's order (a name already in ACTS or an earlier module keeps winning) */
  const E15_CLICK = ['ESG', 'SECP', 'SECW', 'EVACP', 'FRAME', 'OCC', 'SEC', 'EVAC', 'SCN', 'OPS', 'E14'];
  const E15_CHANGE = [['OCC', 'CHG'], ['ESG', 'ACTS'], ['SECP', 'ACTS'], ['EVACP', 'CHG'], ['SEC', 'ACTS'], ['SCN', 'CHG']];
  const e15Pick = (list, k) => { for(const item of list){ const [n, p] = Array.isArray(item) ? item : [item, 'ACTS']; const m = window['EKO_' + n], t = m && m[p]; if(t && Object.prototype.hasOwnProperty.call(t, k)) return t[k]; } };
  const e15Act = k => e15Pick(E15_CLICK, k), e15Chg = k => e15Pick(E15_CHANGE, k);

  listen(document, 'click', ev => {
    if (window.EKO !== E) return;
    if ((E.state.tlMenu || E.state.hmMenu || E.state.tlMetricMenu || E.state.hmParamMenu) && !(ev.target.closest && ev.target.closest('.tlrng'))) E.set({ tlMenu: false, hmMenu: false, tlMetricMenu: false, hmParamMenu: false });   /* the range menu closes on a click outside it */
    const el = ev.target.closest('[data-act]');
    if(!el) return;
    if(window.EKO_SURF) window.EKO_SURF.noteClick(el);           /* R5: remember the opener */
    if(window.EKO_ESG && window.EKO_ESG.partnerDenied && window.EKO_ESG.partnerDenied(E, el.dataset.act)){ if(window.EKO_FB) window.EKO_FB.toast({ text: E.t('esg.p.readOnly'), tone: 'info' }); return; }   /* E15 port (D176 B2): the partner is read only */
    const fn = ACTS[el.dataset.act] || (window.EKO_AI && window.EKO_AI.ACTS[el.dataset.act]) || (window.EKO_CTL && window.EKO_CTL.ACTS[el.dataset.act]) || (window.EKO_NF && window.EKO_NF.ACTS[el.dataset.act]) || (window.EKO_PWA && window.EKO_PWA.ACTS[el.dataset.act]) || (window.EKO_FB && window.EKO_FB.ACTS[el.dataset.act]) || (window.EKO_DG && window.EKO_DG.ACTS[el.dataset.act]) || (window.EKO_PF && window.EKO_PF.ACTS[el.dataset.act]) || (window.EKO_POINT_CONTROL && window.EKO_POINT_CONTROL.ACTS[el.dataset.act]) || e15Act(el.dataset.act);   /* E15 port */
    if(fn) fn(el, ev);
  });

  listen(document, 'input', ev => {
    if(ev.target.matches && ev.target.matches('.anomfrom, .anomto')){
      const box = ev.target.closest('.anomslide');
      if(!box) return;
      const fromEl = box.querySelector('.anomfrom');
      const toEl = box.querySelector('.anomto');
      const max = +fromEl.max;
      let from = +fromEl.value;
      let to = +toEl.value;
      if(ev.target === fromEl && from > to - 1){ from = Math.max(0, to - 1); fromEl.value = String(from); }
      if(ev.target === toEl && to < from + 1){ to = Math.min(max, from + 1); toEl.value = String(to); }
      ev.target.style.zIndex = '3';
      E.state.anomFrom = from;
      E.state.anomTo = to;
      E.state.anomWinRange = E.state.anomRange || '24h';
      if(window.EKO_A && window.EKO_A.redrawEvidence) window.EKO_A.redrawEvidence(E);
      return; }
    if(ev.target.matches && ev.target.matches('.hpq')){            /* D78: filter the legend in place */
      const q = ev.target.value.trim().toLowerCase(), box = ev.target.closest('.dlghelp');
      box.querySelectorAll('.hprow').forEach(r => { r.hidden = !!q && !(r.dataset.q || '').includes(q); });
      box.querySelectorAll('.hpsec').forEach(s => { s.hidden = !!q && ![...s.querySelectorAll('.hprow')].some(r => !r.hidden); });
      return; }
    if(ev.target.id === 'palin'){ E.state.palQ = ev.target.value; E.state.palSel = 0;
      paintOverlays();
      const pal = $('palin'); pal.focus(); pal.setSelectionRange(pal.value.length, pal.value.length); }
    if(ev.target.matches('.rphubq')){ E.state.rpHubQ = ev.target.value;          /* D92 */
      const lib = document.querySelector('.rplib'); if(lib) lib.outerHTML = window.EKO_RV.library(E); return; }
    if(ev.target.matches('.regsearch')){ E.state.regQ = ev.target.value;
      const sc = document.querySelector('.regwrap');
      if(sc){ const doc = window.EKO_LAYOUTS[E.state.pageId];
        sc.outerHTML = C.registerTable(E, (doc.widgets.find(w=>w.type==='registerTable')||{}).binding||{});
        const inp = document.querySelector('.regsearch');
        inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
  });
  /* D91: the intent confirmation form is editable before anything generates */
  listen(document, 'change', ev => {
    if(ev.target.matches && ev.target.matches('.anomfrom, .anomto')){ if(window.EKO === E) E.set({}); return; }
    if(!(ev.target.matches && ev.target.matches('.rpf')) || !E.state.rp || !E.state.rp.intent) return;
    const it = E.state.rp.intent, f = ev.target.dataset.f;
    if(f === 'templateId'){ it.templateId = ev.target.value || null; it.ambiguous = !it.templateId;
      const tpl = it.templateId && window.EKO_R.templates()[it.templateId];
      if(tpl && tpl.needsAlarm && !it.params.alarmId) it.params.alarmId = E.data.alarms[0].id;
      if(tpl && !it.period) it.period = tpl.defaultPeriod; }
    else if(f === 'period') it.period = window.EKO_R.periodOf(ev.target.value);
    else if(f === 'alarmId') it.params.alarmId = ev.target.value;
    else if(f === 'includeAlarms') it.params.includeAlarms = ev.target.checked;
    render();
  });
  listen(document, 'click', ev => {
    if (window.EKO !== E) return;
    const th = ev.target.closest('[data-act="regSort"]');
    if(th){ const k = th.dataset.k;
      if(E.state.regSort === k) E.state.regSortDir = E.state.regSortDir==='asc'?'desc':'asc';
      else { E.state.regSort = k; E.state.regSortDir = 'asc'; }
      render(); }
    const stf = ev.target.closest('[data-act="regStF"]');
    if(stf){ E.state.regStF = E.state.regStF === stf.dataset.v ? null : stf.dataset.v; render(); }
  });
  let hmRoomFrame = 0;
  listen(document, 'scroll', ev => {
    const t = ev.target;
    if(!t || !t.classList || !t.classList.contains('hmrooms') || window.EKO !== E) return;
    if(hmRoomFrame) return;
    hmRoomFrame = requestAnimationFrame(() => { hmRoomFrame = 0; if(window.EKO_A && window.EKO_A.fillHeatRooms) window.EKO_A.fillHeatRooms(E); });
  }, true);
  listen(document, 'keydown', ev => {
    if (window.EKO !== E) return;
    if(E.state.wall){ if(window.EKO_WALL) window.EKO_WALL.onKey(ev); return; }   /* D108: Escape exits; any other key only raises the exit hint */
    if(E.state.signedOut) return;   /* the page behind the sign-in takes no shortcuts */
    if(ev.target.classList && ev.target.classList.contains('aphnav')){
      const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7 }[ev.key], n = +ev.target.dataset.n;
      const k = ev.key === 'Home' ? 0 : ev.key === 'End' ? n - 1 : d != null ? apHistAt() + d : null;
      if(k != null){ ev.preventDefault(); apHistGo(k, true); return; }
    }
    if(ev.key === 'Escape' && ev.target.id === 'aiin' && E.state.askHint){ E.set({ askHint:null }); return; }   /* D133: leave report mode, keep the conversation */
    if((ev.ctrlKey || ev.metaKey) && ev.key === '/' && !E.state.signedOut){ ev.preventDefault();   /* D133: the launcher's shortcut */
      if(window.EKO_SURF) window.EKO_SURF.noteOpener({ act:'aiOpen', id:'ailaunch' });
      if(window.EKO_AI){ window.EKO_AI.open(null); E.set({ born:'ai' }); } return; }
    if(ev.target.id === 'palin'){
      if(ev.key === 'Escape'){ ev.preventDefault(); if(window.EKO_SURF) window.EKO_SURF.escape(); return; }
      const n = (E._palHits||[]).length;
      if(ev.key === 'ArrowDown'){ E.state.palSel = Math.min(n-1, E.state.palSel+1); paintOverlays(); ev.preventDefault(); }
      if(ev.key === 'ArrowUp'){ E.state.palSel = Math.max(0, E.state.palSel-1); paintOverlays(); ev.preventDefault(); }
      if(ev.key === 'Enter'){ ev.preventDefault(); const h = E._palHits[E.state.palSel];   /* D121: preventDefault, or the opener that regains focus is activated by the same key and reopens the palette */
        if(h) ACTS.palGo({ dataset:{ i:String(E.state.palSel) } }); }
      return;
    }
    if(ev.target.matches && ev.target.matches('input, textarea, select, [contenteditable="true"]') && ev.key !== 'Escape') return;
    /* The ruler is a chain: Enter closes it. Escape still puts the tool down. */
    if(ev.key === 'Enter' && !ev.ctrlKey && !ev.metaKey && !ev.altKey
      && E.state.dock && E.state.dock.tool === 'measure' && E.engine && E.engine.finishMeasure){
      ev.preventDefault(); E.engine.finishMeasure(); return; }
    /* D121: keyboard operability — Enter and Space activate any role=button element that is not a native control;
       arrows walk a menu's items (the surface manager focuses the first item on open) */
    if((ev.key === 'Enter' || ev.key === ' ') && ev.target instanceof Element && ev.target.matches('[role="button"][data-act]') && !ev.target.matches('button, a, input, select, textarea')){ ev.preventDefault(); ev.target.click(); return; }
    const menuRoot = ev.target instanceof Element && ev.target.closest('[role="menu"]');
    if(menuRoot && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(ev.key)){
      const items = [...menuRoot.querySelectorAll('[role^="menuitem"], button.accitem, button.palrow')].filter(el => !el.disabled && el.offsetParent !== null);
      if(items.length){ const i = items.indexOf(ev.target); const n = ev.key === 'Home' ? 0 : ev.key === 'End' ? items.length - 1 : ev.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length; items[n].focus(); ev.preventDefault(); return; }
    }
    /* R3 (D67): Escape closes the topmost surface only — the surface manager
       knows the stack; on a full page with nothing open it goes Back. */
    if(ev.key === 'Escape'){
      if(window.EKO_SURF) window.EKO_SURF.escape();
      return;
    }
    if(ev.key === '?' && !ev.ctrlKey && !ev.metaKey){ ev.preventDefault();
      if(window.EKO_SURF) window.EKO_SURF.noteOpener({ act:'dlg', v:'help' });
      E.set({ born:'dlg', dlg:'help', helpTab:'legend' }); return; }   /* D78 */
    /* D69: viewer tool shortcuts — plain keys, only while a controls bar exists */
    if(!ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.shiftKey && document.getElementById('vbar') && window.EKO_LAYOUTS.tools){
      if(ev.key === window.EKO_LAYOUTS.tools.expandKey && !window.EKO_VT.phone()){ ev.preventDefault(); ACTS.vbarTgl(); return; }
      const def = window.EKO_LAYOUTS.tools.all.find(t => t.key.toLowerCase() === ev.key.toLowerCase());
      if(def && def.kind !== 'more'){ ev.preventDefault(); ACTS.vtool({ dataset:{ v:def.id } }); return; }
    }
    if(ev.key === '[') ACTS.navMin();
    if((ev.ctrlKey||ev.metaKey) && ev.key.toLowerCase() === 'k'){ ev.preventDefault();
      if(window.EKO_SURF) window.EKO_SURF.noteOpener({ act:'dlg', v:'pal' });
      E.set({ dlg:'pal', palQ:'', palSel:0 }); }
    if(ev.key.toLowerCase() === 't' && !ev.ctrlKey && !ev.shiftKey){
      const seq = { auto:'light', light:'dark', dark:'auto' };
      E.state.themeMode = seq[E.state.themeMode]; ls.set('eko-theme-mode', E.state.themeMode);
      applyTheme(); render(); }
    if(ev.shiftKey && ev.key.toLowerCase() === 'r'){
      E.lang = E.lang === 'en' ? 'ar' : 'en'; ls.set('eko-lang', E.lang); applyLang(); render(); }
    if(ev.key === 'End' && E.state.histAge != null) E.set({ histAge:null });
  });
  /* Ctrl+P / the browser's Print on an open report prints the report document
     through the same print view as the PDF button — no server involved */
  listen(window, 'beforeprint', () => {
    if(E.state.pageId === 'report-preview' && E.state.report && window.EKO_RX && !document.getElementById('rpprint') && document.querySelector('.rpwrap .rpdoc'))
      window.EKO_RX.printView(E, E.state.report);
  });
  listen(window, 'afterprint', () => { if(window.EKO_RX) window.EKO_RX.removePrintView(); });
  listen(document, 'pointerdown', ev => {
    if(window.EKO !== E || ev.button !== 0 || !(ev.target.closest && ev.target.closest('.aphnav'))) return;
    ev.preventDefault();
    const pick = x => { const el = document.querySelector('.aphnav'); if(!el) return; const b = el.getBoundingClientRect(); apHistGo(Math.floor((x - b.left) / b.width * +el.dataset.n)); };
    const move = e => pick(e.clientX);
    const end = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', end); document.removeEventListener('pointercancel', end); apHistGo(apHistAt(), true); };
    pick(ev.clientX);
    listen(document, 'pointermove', move); listen(document, 'pointerup', end); listen(document, 'pointercancel', end);
  });
  listen(document, 'keydown', ev => {
    if(ev.key === 'Enter' && ev.target.matches && ev.target.matches('tr[data-act]')){
      if(window.EKO_SURF) window.EKO_SURF.noteClick(ev.target); ACTS.openAsset(ev.target); }
  });
  listen(document, 'change', ev => {
    const el = ev.target.closest && ev.target.closest('[data-chg]');
    if(el && window.EKO_ESG && window.EKO_ESG.partnerDenied && window.EKO_ESG.partnerDenied(E, el.dataset.chg)) return;   /* E15 port (D176 B2) */
    const cfn = el && (ACTS[el.dataset.chg] || (window.EKO_AI && window.EKO_AI.ACTS[el.dataset.chg]) || (window.EKO_CTL && window.EKO_CTL.ACTS[el.dataset.chg]) || (window.EKO_NF && window.EKO_NF.ACTS[el.dataset.chg]) || (window.EKO_PWA && window.EKO_PWA.ACTS[el.dataset.chg]) || e15Chg(el.dataset.chg));   /* E15 port */
    if(cfn) cfn(el, ev);
  });

  /* D103: ?estate=1000 selects the 1,000-site test fixture; ?role=executive previews the executive landing */
  try{ const u = new URL(location.href), demo = !!(window.EKO_BUILD && window.EKO_BUILD.demo); if(demo && u.searchParams.get('estate') === '1000') E.state.estateFixture = '1000'; const lp = u.searchParams.get('lang'); if(lp === 'ar' || lp === 'en'){ E.lang = lp; ls.set('eko-lang', lp); }   /* D108: a kiosk URL fixes the wall's language */
    const rp = u.searchParams.get('role'); if(demo && rp && (E.data.roles || {})[rp]) E.state.rolePreview = rp; }catch(e){}
  if(E.state.rolePreview && !(E.data.roles || {})[E.state.rolePreview]) E.state.rolePreview = null;
  if(window.EKO_DG){ window.EKO_DG.specs.assets = window.EKO_GRIDS.assets(E); window.EKO_DG.specs.portfolio = window.EKO_GRIDS.portfolio(E); window.EKO_DG.init(E); }   /* D100 — registered before the first render: a role may land on the portfolio (D105) */
  if(window.EKO_PF) window.EKO_PF.init(E);   /* D103 */
  if(window.EKO_HO) window.EKO_HO.init(E);          /* E15: the handover store, before the Brief reads it */
  if(window.EKO_BRIEF){ window.EKO_BRIEF.init(E);   /* E15: read the stored lastSeen before the first render, then stamp this one */
    listen(document, 'click', () => window.EKO_BRIEF.touch(), true); }   /* a user action moves lastSeen (debounced); a poll never does */
  if(window.EKO_PERSONA) window.EKO_PERSONA.init(E);
  { if(window.EKO_ADDONS) window.EKO_ADDONS.apply(E); const l = E.landing(); E.state.pageId = l.pageId; E.state.module = l.module; E.state.sub = l.sub || null; }   /* D105: the role picks the landing */
  try{ const u = new URL(location.href); if(u.searchParams.get('page') === 'portfolio' && (E.data.sites || []).length > 1 && u.searchParams.get('display') !== 'wall'){ E.state.pageId = 'portfolio'; E.state.module = 'overview'; } }catch(e){}   /* D108: the estate wall exits to the portfolio */
  try{ const u = new URL(location.href); if(window.EKO_ESG && !E.state.wall && u.searchParams.get('display') !== 'wall') window.EKO_ESG.deepLink(E, u); }catch(e){}   /* E15 port (D175): ?page=esg and ?page=esg&view=<sub-view> */
  E.state.disclose = loadDisclose();
  try{ const u = new URL(location.href); if(u.searchParams.get('display') === 'wall'){ E.state.wall = true; E.state.wallOpt = { scope: u.searchParams.get('scope') || null, distance: u.searchParams.get('distance'), dwell: u.searchParams.get('dwell'), brightness: u.searchParams.get('brightness'), motion: u.searchParams.get('motion'), shifts: u.searchParams.get('shifts'), scale: u.searchParams.get('scale'), panel: u.searchParams.get('panel'), panelIn: u.searchParams.get('panelIn'), theme: u.searchParams.get('theme'), lock: u.searchParams.get('lock'), id: u.searchParams.get('id') || 'default', viaTab: u.searchParams.get('via') === 'tab' }; if(window.EKO_WALL) window.EKO_WALL.start(E); } }catch(e){}   /* D106 */
  applyTheme(); applyLang(); E.state.born = 'boot'; render();
  /* A reload opens Overview. Leave the heatmap camera and its floor behind. */
  if(!E.state.wall && E.state.pageId !== 'heatmap') E.releaseHeatView();
  try{ const op = new URL(location.href).searchParams.get('open'); if(op && !E.state.wall){ const [kind, id] = op.split(':'); if(kind === 'asset' && id) ACTS.openAsset({ dataset: { asset: id } }); else if(kind === 'site' && id && window.EKO_PF) window.EKO_PF.ACTS.siteGo({ dataset: { site: id } }); } }catch(e){}   /* D111: the wall hands a row to the workstation */
  if(window.EKO_NOTIF){
    window.EKO_NOTIF.hooks.onAdd = () => { render(); };
  }
  if(window.EKO_CMMS) window.EKO_CMMS.init(E);
  if(window.EKO_LLM) window.EKO_LLM.init(E);                       /* D91: the narration seam */
  if(window.EKO_AI){ window.EKO_AI.wire(E);                        /* D132: Ask EKO */
    window.EKO_AI.setRoute(q => { if(window.EKO_RI && (E.state.askHint === 'report' || window.EKO_RI.isReportRequest(q))){ ACTS.rpAsk(null, q); return true; } return false; }); }   /* D133: a report ask goes to the report engine */
  try{ E.state.tags = JSON.parse(localStorage.getItem('eko-tags-' + ((E.data.user && E.data.user.name) || 'user')) || '{}'); }catch(e){ E.state.tags = {}; }
  if(window.EKO_SPLIT) window.EKO_SPLIT.init(E);
  if(window.EKO_SHEET) window.EKO_SHEET.init(E);
  if(window.EKO_TIP) window.EKO_TIP.init(E);
  if(window.EKO_HIT) window.EKO_HIT.init();                       /* E17: 24 px targets, 44 px on the touch layouts */
  if(window.EKO_FB) window.EKO_FB.init(E);
  if(window.EKO_SURF) window.EKO_SURF.init(E);
  if(window.EKO_PWA) window.EKO_PWA.init(E);
  listen(window, 'viewer-command', ev => {
    const d = ev.detail || {};
    if (d.action === 'openAssetByBimId' && d.bimId) {
      if (!d.fromTree && E.state.dock && E.state.dock.tool !== 'select') return;   /* the tree selects without arming the tool */
      const HE = window.EKO_HOST_ENGINE;
      const assets = E.data.assets || [];
      const found = assets.find(a => a.bimId === d.bimId || (HE && HE.bimIdFor && HE.bimIdFor(a.id) === d.bimId));
      const mapped = !found && HE && HE.listMapped ? HE.listMapped().find(m => m.bimId === d.bimId) : null;
      const id = found ? found.id : (mapped ? mapped.id : null);
      if (id) { selectEquipment(id, { born:'pop', mkPop: 'asset:' + id, mkPopN: 0 }, !!d.fromTree); return; }
      const hs = !d.fromTree && hotspotOf(d.bimId); if(hs){ hotspot(hs); return; }   /* E15 port (D180) */
      /* Not in the register: the same card, filled from the element itself. */
      E.state.pickEl = { bimId: d.bimId, name: d.name || '', type: d.type || '', category: d.category || '' };
      selectEquipment(d.bimId, { born:'pop', mkPop: 'el:' + d.bimId, mkPopN: 0 }, !!d.fromTree);
    }
  });

  /* Live resize: marker projection and chart geometry are computed at render
     time, so crossing a breakpoint by dragging the window must re-render. */
  let rzT = null;
  listen(window, 'resize', () => {
    clearTimeout(rzT); rzT = setTimeout(render, 150);
  });
})();
