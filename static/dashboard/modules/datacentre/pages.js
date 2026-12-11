/* Data Centre plug-in: the dashboard's own Systems, Assets, Maintenance and Security pages on this site's equipment, as in the
   reference. Assets and Maintenance are the shared pages on this site's records; Systems adds the data halls and each group's
   equipment; Security says what the model does not hold. Demo only: in Live these are the shared pages on FIN data. */
(function(){
  'use strict';
  const I = window.EKO_I18N, L = window.EKO_LAYOUTS, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !L || !P || !U || P.WIDGETS.dcSysSummary) return;
  /* the reference's name for the menu entry; a name typed in Dashboard Setup still comes first */
  I.en.modSecurity = 'Security & life safety';
  I.ar.modSecurity = 'الأمن والسلامة';
  const demo = ((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {}).mode === 'demo' ? window.EKO_DC_DEMO : null;
  const site = window.EKO_DATA && window.EKO_DATA.marsa;
  if(!demo || !site || !site.dataCentre) return;
  const { esc, t, num, info, word, active, openAsset, subOn, worst, tgRow, tgOrder } = U;
  const C = () => window.EKO_C;

  const WORDS = [
    ['halls', 'Data halls', 'قاعات البيانات'],
    ['hallsI', 'Each hall opens on the Thermal page with its racks in the 3D. The figures: the warmest rack inlet now and the hall\'s feeds', 'كل قاعة تفتح في صفحة الحرارة مع خزائنها في العرض ثلاثي الأبعاد. الأرقام: أعلى حرارة دخول خزانة الآن وتغذيات القاعة'],
    ['hallV', 'inlet {c} °C · {f}', 'الدخول {c} °م · {f}'], ['feed.AB', 'A and B', 'A وB'], ['feed.one', '{f} only', '{f} فقط'],
    ['hallTip', 'Open {h} on the Thermal page', 'فتح {h} في صفحة الحرارة'],
    ['chT', 'Chillers {a} of {n} available', 'المبردات {a} من {n} متاحة'],
    ['ch.run', 'Running · {l} %{c}', 'يعمل · {l} ٪{c}'], ['ch.leave', ' · leaving {c} °C', ' · الخارج {c} °م'],
    ['ch.stand', 'Standing by', 'في وضع الاستعداد'], ['ch.trip', 'Tripped', 'متوقف بعطل'],
    ['chwT', 'Chilled water', 'المياه المبردة'], ['hdr', 'Supply header', 'مجمع الإمداد'],
    ['hdrI', 'Chilled water supply temperature at the header: a sensor point, not a model element.', 'حرارة إمداد المياه المبردة عند المجمع: نقطة استشعار، وليست عنصرا في النموذج.'],
    ['saT', 'Supply air per hall', 'هواء الإمداد لكل قاعة'], ['sa', '{c} °C · limit {l} °C', '{c} °م · الحد {l} °م'],
    ['saI', 'Each hall\'s supply air against its alarm limit, {l} °C.', 'هواء الإمداد لكل قاعة مقابل حد الإنذار {l} °م.'],
    ['degC', '{c} °C', '{c} °م'],
    ['incT', 'Incomer and transfer switches', 'المدخل ومفاتيح التحويل'], ['of', '{a} of {b} kW', '{a} من {b} ك.و'], ['kw', '{a} kW', '{a} ك.و'],
    ['utilI', 'The utility incomer: the facility load against the contract capacity (demo values).', 'مدخل الشبكة: حمل المنشأة مقابل السعة التعاقدية (قيم عرض).'],
    ['upsT', 'UPS systems', 'أنظمة UPS'], ['ups', '{l} kW · {p} % · battery {m} min', '{l} ك.و · {p} ٪ · البطارية {m} دقيقة'],
    ['pduT', 'PDUs', 'وحدات PDU'], ['pdu', '{l} kW · {p} %', '{l} ك.و · {p} ٪'], ['pduOff', 'Feed {f} in a maintenance window', 'التغذية {f} في نافذة صيانة'],
    ['feedT', 'Hall feeds', 'تغذيات القاعات'], ['feed.two', 'A and B available', 'A وB متاحتان'],
    ['noSub', 'Nothing for this page in the Data Centre demo.', 'لا شيء لهذه الصفحة في عرض مركز البيانات.'],
    ['noAl', 'No active alarm', 'لا إنذار نشط'],
    ['sec.cams', 'Cameras', 'الكاميرات'], ['sec.access', 'Access control', 'التحكم في الدخول'], ['sec.fire', 'Fire detection', 'كشف الحريق'], ['sec.evac', 'Evacuation routes', 'مسارات الإخلاء'],
    ['sec.notModel', 'Not in this model', 'ليست في هذا النموذج'], ['sec.evacNo', 'Not drawn: no doors or exits in the model', 'غير مرسومة: لا أبواب ولا مخارج في النموذج'],
    ['sec.notConn', 'Not connected in this demo', 'غير متصل في هذا العرض'], ['sec.slots', 'Integration slots', 'منافذ التكامل'],
    ['sec.slotsI', 'The model has no cameras, card readers, door contacts or fire devices; the site\'s barriers and traffic lights are model elements with no feed in the demo.', 'لا كاميرات ولا قارئات بطاقات ولا ملامسات أبواب ولا أجهزة حريق في النموذج؛ حواجز الموقع وإشارات المرور عناصر في النموذج بلا تغذية في العرض.'],
    ['sec.slotAcc', 'Access control (mantraps, cages)', 'التحكم في الدخول (غرف العبور، الأقفاص)'], ['sec.slotCctv', 'Video management', 'إدارة الفيديو'],
    ['sec.slotFire', 'Fire alarm and air sampling smoke detection', 'إنذار الحريق وكشف الدخان بأخذ عينات الهواء'], ['sec.slotSupp', 'Gas suppression', 'الإطفاء بالغاز'],
    ['evac', 'Needs the architecture model (doors and rooms)', 'تحتاج إلى النموذج المعماري (الأبواب والغرف)'],
    ['evacI', 'The data centre model has the hall shells and their door openings, but no doors, exits or architecture rooms, so no evacuation plan can be drawn.', 'في نموذج مركز البيانات هياكل القاعات وفتحات أبوابها، لكن لا أبواب ولا مخارج ولا غرف معمارية، فلا يمكن رسم خطة إخلاء.']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.sys.' + k] = en; I.ar['dc.sys.' + k] = ar; });
  const w = (E, k, v) => t(E, 'dc.sys.' + k, v);

  /* ---------- the site's records for the shared pages ---------- */
  const card = (kind, labelEn, labelAr, rest) => Object.assign({ kind, labelEn, labelAr, v: '', u: '', capEn: '', capAr: '', tone: 'ok' }, rest);
  const COOL = ['chiller', 'fan', 'header', 'air'], ELEC = ['util', 'ats', 'ups', 'pdu', 'gen'];
  Object.assign(site, demo.upkeep(), {
    alarmHistory: { types: {}, events: [] },
    registerTotal: site.assets.length,
    landing: Object.assign({}, site.landing, { wosSynced: demo.upkeep().pm.open,
      reg: { headEn: site.assets.length + ' assets', headAr: site.assets.length + ' أصلًا' } }),
    systems: Object.assign({}, site.systems, { groups: [
      { id: 'hvac', hue: '#C56A6A', sysKey: ['HVAC'], labelEn: 'Cooling', labelAr: 'التبريد', kinds: COOL, cards: [
        card('stat', 'OVERALL HEALTH', 'الحالة العامة', { u: '%', fig: 'health' }),
        card('stat', 'CHILLERS', 'المبردات', { fig: 'chillers' }),
        card('stat', 'ROOF FANS', 'مراوح السطح', { fig: 'fans', subOnly: true }),
        card('gauge', 'CHILLED WATER SUPPLY', 'إمداد المياه المبردة', { u: '°C', min: 0, max: 15, fig: 'chw', subOnly: true })] },
      { id: 'electrical', hue: '#C2955A', sysKey: ['Electrical'], labelEn: 'Electrical', labelAr: 'الكهرباء', kinds: ELEC, cards: [
        card('stat', 'OVERALL HEALTH', 'الحالة العامة', { u: '%', fig: 'health' }),
        card('stat', 'GENERATORS', 'المولدات', { fig: 'gens' }),
        card('stat', 'UPS SYSTEMS', 'أنظمة UPS', { fig: 'ups', subOnly: true }),
        card('donut', 'DESIGN CAPACITY IN USE', 'السعة التصميمية المستخدمة', { fig: 'cap', subOnly: true })] }] })
  });

  const onAlarm = (E, id) => active(E).filter(a => a.asset === id);
  const ofKind = (E, kinds) => E.data.assets.filter(a => kinds.includes(a.kind));
  const tripped = (E, id) => onAlarm(E, id).some(a => a.kind === 'tripped' || a.kind === 'stopped');
  function chillers(E){
    const list = E.data.dataCentre.schematic.chillers;
    return Object.keys(list).map(id => Object.assign({ id, run: tripped(E, id) ? 'trip' : list[id].loadPct > 0 ? 'run' : 'stand' }, list[id]));
  }
  /* each card's figure, from the records as they are now */
  const FIG = {
    health(E, g, c){
      const all = ofKind(E, g.kinds), bad = all.filter(a => onAlarm(E, a.id).length).length, pct = (all.length - bad) / all.length * 100;
      c.v = pct.toFixed(1); c.tone = pct >= 95 ? 'ok' : pct >= 85 ? 'warn' : 'crit';
      c.capEn = bad ? `${bad} of ${all.length} assets with an alarm` : `All ${all.length} assets without an alarm`;
      c.capAr = bad ? `${bad} من ${all.length} أصول عليها إنذار` : `كل الأصول الـ${all.length} بلا إنذار`;
    },
    chillers(E, g, c){
      const all = chillers(E), n = k => all.filter(x => x.run === k).length, out = n('trip'), spare = (E.data.dataCentre.redundancy.find(r => r.id === 'chillers') || {}).spare;
      c.v = (all.length - out) + ' / ' + all.length; c.tone = out ? 'warn' : 'ok'; c.wash = out ? 'warn' : '';
      c.capEn = `N+${spare} available · ${n('run')} running`; c.capAr = `N+${spare} متاح · ${n('run')} تعمل`;
      c.chipEn = out ? out + ' tripped' : ''; c.chipAr = out ? out + ' مفصول' : '';
    },
    fans(E, g, c){
      const all = ofKind(E, ['fan']), out = all.filter(a => onAlarm(E, a.id).length).length;
      c.v = (all.length - out) + ' / ' + all.length; c.tone = out ? 'warn' : 'ok'; c.wash = out ? 'warn' : '';
      c.capEn = out ? out + ' stopped' : 'All running'; c.capAr = out ? out + ' متوقفة' : 'كلها تعمل';
    },
    chw(E, g, c){
      const x = E.data.dataCentre.schematic.chw;
      c.val = x.supplyC; c.u = E.lang === 'ar' ? '°م' : '°C';
      c.wordEn = `Supply ${x.supplyC} °C, return ${x.returnC} °C`; c.wordAr = `الإمداد ${x.supplyC} °م، الراجع ${x.returnC} °م`;
    },
    gens(E, g, c){
      const r = E.data.dataCentre.redundancy.find(x => x.id === 'generators') || { assets: [] }, out = r.assets.filter(id => onAlarm(E, id).length).length;
      c.v = (r.assets.length - out) + ' / ' + r.assets.length; c.tone = out ? 'warn' : 'ok';
      c.capEn = `N+${r.spare} available · standing by`; c.capAr = `N+${r.spare} متاح · في وضع الاستعداد`;
    },
    ups(E, g, c){
      const all = ofKind(E, ['ups']), out = all.filter(a => tripped(E, a.id)).length, weak = all.some(a => onAlarm(E, a.id).length);
      c.v = (all.length - out) + ' / ' + all.length; c.tone = weak ? 'warn' : 'ok';
      c.capEn = 'A and B feeds available · assumed equipment'; c.capAr = 'التغذيتان A وB متاحتان · معدات مفترضة';
      c.chipEn = weak ? 'Battery watch' : ''; c.chipAr = weak ? 'مراقبة البطارية' : '';
    },
    cap(E, g, c){
      const h = E.data.dataCentre.halls, it = h.reduce((s, x) => s + x.itKw, 0), cap = h.reduce((s, x) => s + x.capKw, 0);
      c.pct = +(it / cap * 100).toFixed(1); c.wordEn = `${num(it)} of ${num(cap)} kW IT`; c.wordAr = `${num(it)} من ${num(cap)} ك.و تقنية معلومات`;
    }
  };
  /* the page's view of the site: the figures of now, and the alarms without the shelved ones */
  function view(E){
    E.data.systems.groups.forEach(g => g.cards.forEach(c => { if(FIG[c.fig]) FIG[c.fig](E, g, c); }));
    const v = Object.create(E);
    Object.defineProperty(v, 'data', { value: Object.assign({}, E.data, { alarms: active(E) }) });
    return v;
  }

  /* ---------- Systems ---------- */
  const toneOf = (E, ids, calm) => { const a = worst([].concat(...ids.map(id => onAlarm(E, id)))); return a ? a.sev : calm || 'ok'; };
  const row = (tone, label, value) => `<div class="dcSyR"><span class="dcDot" data-tone="${tone}" aria-hidden="true"></span><span class="dcSyL">${label}</span><b>${esc(value)}</b></div>`;
  const tag = id => `<button type="button" class="dcSyT" ${openAsset(id)} dir="ltr">${esc(id)}</button>`;
  const hallTag = (E, h) => subOn('thermal')
    ? `<button type="button" class="dcSyT" data-act="dcHcThermal" data-v="${esc(h.id)}" title="${esc(w(E, 'hallTip', { h: word(E, h) }))}">${esc(word(E, h))}</button>` : esc(word(E, h));
  const block = (E, title, rows, tip, key) => `<section class="dcSy"><div class="dcSyH"><span>${esc(title)}</span>${tip ? info(E, [tip], 'dc-sys-' + key) : ''}</div>${rows.join('')}</section>`;
  const feeds = (E, h) => h.feeds.length > 1 ? w(E, 'feed.AB') : w(E, 'feed.one', { f: h.feeds });
  const hallsOf = E => block(E, w(E, 'halls'), E.data.dataCentre.halls.map(h =>
    row(h.racksAbove || h.feeds.length < 2 ? 'medium' : 'neutral', hallTag(E, h), w(E, 'hallV', { c: num(h.inletC, 1), f: feeds(E, h) }))), w(E, 'hallsI'), 'halls');

  function coolingOf(E){
    const dc = E.data.dataCentre, S = dc.schematic, chs = chillers(E), lim = S.chw.limitC;
    return block(E, w(E, 'chT', { a: chs.filter(x => x.run !== 'trip').length, n: chs.length }), chs.map(x => row(toneOf(E, [x.id]), tag(x.id),
        x.run === 'run' ? w(E, 'ch.run', { l: num(x.loadPct), c: x.leavingC == null ? '' : w(E, 'ch.leave', { c: num(x.leavingC, 1) }) }) : w(E, 'ch.' + x.run))))
      + block(E, w(E, 'chwT'), [row(toneOf(E, [S.header]), esc(w(E, 'hdr')), w(E, 'degC', { c: num(S.chw.supplyC, 1) }))], w(E, 'hdrI'), 'hdr')
      + block(E, w(E, 'saT'), dc.halls.map(h => { const th = dc.thermal.halls.find(x => x.hall === h.id) || {};
        return row(toneOf(E, [S.supply[h.id]]), hallTag(E, h), w(E, 'sa', { c: num(th.supplyC, 1), l: lim })); }), w(E, 'saI', { l: lim }), 'sa');
  }
  function powerOf(E){
    const dc = E.data.dataCentre, of = type => dc.power.nodes.filter(n => n.type === type);
    return block(E, w(E, 'incT'), of('util').map(n => row(toneOf(E, [n.id]), tag(n.id), w(E, 'of', { a: num(n.kw), b: num(n.capKw) })))
        .concat(of('ats').map(n => row(toneOf(E, [n.id]), tag(n.id), w(E, 'kw', { a: num(n.kwIn) }))), of('board').map(n => row(toneOf(E, [n.id]), tag(n.id), w(E, 'kw', { a: num(n.kw) })))), w(E, 'utilI'), 'util')
      + block(E, w(E, 'upsT'), of('ups').map(n => row(toneOf(E, [n.id]), tag(n.id), w(E, 'ups', { l: num(n.kw), p: num(n.pct), m: num(n.batteryMin) }))))
      + block(E, w(E, 'pduT'), of('pdu').map(n => row(toneOf(E, [n.id], n.kw == null ? 'neutral' : 'ok'), tag(n.id), n.kw == null ? w(E, 'pduOff', { f: n.feed }) : w(E, 'pdu', { l: num(n.kw), p: num(n.pct) }))))
      + block(E, w(E, 'feedT'), dc.halls.map(h => row(h.feeds.length > 1 ? 'ok' : 'neutral', hallTag(E, h), h.feeds.length > 1 ? w(E, 'feed.two') : w(E, 'feed.one', { f: h.feeds }))));
  }

  P.WIDGETS.dcSysSummary = E => {
    const sub = E.state.sub;
    if(sub === 'hvac') return C().summaryShell(E, E.t('sysHvacMech'), coolingOf(E));
    if(sub === 'electrical') return C().summaryShell(E, E.t('sysElectrical'), powerOf(E));
    if(sub) return C().summaryShell(E, E.navName('systems', sub), `<p class="alempty">${esc(w(E, 'noSub'))}</p>`);
    return window.EKO_A.systemsSummary(view(E)).replace('<div class="sysgroups">', hallsOf(E) + '<div class="sysgroups">');
  };
  P.WIDGETS.dcSysPanel = E => {
    if(E.state.dcInv) return P.WIDGETS.dcTriagePanel(E);   /* Investigate, from a rack alarm's menu */
    const groups = E.data.systems.groups.filter(g => !g.hidden), cur = E.data.systems.groups.find(g => g.id === E.state.sub);
    const list = active(E).filter(a => E.state.sub ? cur && E.alarmInGroup(a, cur) : true).sort(tgOrder), name = cur ? word(E, cur, 'label') : '';
    const back = E.state.sub ? `<button class="iconbtn icon26 dirx" data-act="goPage" data-page="systems" aria-label="${esc(E.t('backToMod', { m: E.t('modSystems') }))}">${C().icon('chevL', 13, 2)}</button>` : '';
    const links = E.state.sub ? '' : `<div class="sysrows">${groups.map(g => `<button class="landrow2" data-act="goSub" data-mod="systems" data-sub="${g.id}" data-page="systems"><span class="lr2pad"><span class="grow taS optname">${esc(word(E, g, 'label'))}</span><span class="dirx cT3">${C().icon('chevR', 14)}</span></span></button>`).join('')}</div>`;
    return C().modShell(E, name || E.t('modSystems'), back, '', `<div class="alcard"${C().kpiAttrs('widget.systems.alarms')}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('activeAlarms'))}</span>
      <span class="alcardm">${esc(cur ? E.t('nActiveSys', { n: list.length, sys: name }) : E.t('nActive', { n: list.length }))}</span></div>
      <div class="dcTg">${list.length ? `<div class="dcTgList" role="list">${list.map(a => tgRow(E, a)).join('')}</div>` : `<p class="dcNone">${esc(w(E, 'noAl'))}</p>`}</div></div>${links}`);
  };

  /* ---------- Security ---------- */
  const slot = (E, k, state) => row('neutral', esc(w(E, 'sec.' + k)), w(E, 'sec.' + state));
  P.WIDGETS.dcSecSummary = E => C().summaryShell(E, E.t('sec.ovT'), `<section class="dcSy">${[['cams', 'notModel'], ['access', 'notModel'], ['fire', 'notModel'], ['evac', 'evacNo']].map(x => slot(E, x[0], x[1])).join('')}</section>`);
  P.WIDGETS.dcSecPanel = E => C().modShell(E, w(E, 'sec.slots'), '', '', block(E, w(E, 'sec.slots'), ['slotAcc', 'slotCctv', 'slotFire', 'slotSupp'].map(k => slot(E, k, 'notConn')), w(E, 'sec.slotsI'), 'slots'));
  P.WIDGETS.dcEvac = E => `<div class="pwarea secpage" data-pg="sec-evac"><div class="opshl" data-tone="nc"><span class="opshld" aria-hidden="true"></span><b>${esc(w(E, 'evac'))}</b></div><p class="tCap">${esc(w(E, 'evacI'))}</p></div>`;

  /* the page ids stay the dashboard's, so the menu and Dashboard Setup do not change; only what they show is the module's */
  const over = (id, summary, panel) => { L[id] = { schemaVersion: 1, pageId: id, archetype: 'categoryLanding', site: 'marsa', askChips: [], widgets: [
    { id: 'summary', type: summary, grid: { x: 0, y: 0, w: 5, h: 12 } },
    { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, timeline: id === 'systems' } },
    { id: 'panel', type: panel, grid: { x: 18, y: 0, w: 6, h: 12 } } ] }; };
  const full = (id, type) => { L[id] = { schemaVersion: 1, pageId: id, archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type, grid: { x: 0, y: 0, w: 24, h: 12 } } ] }; };
  over('systems', 'dcSysSummary', 'dcSysPanel');
  over('sec', 'dcSecSummary', 'dcSecPanel');
  full('sys-data', 'dcDh');
  full('sec-evac', 'dcEvac');
})();
