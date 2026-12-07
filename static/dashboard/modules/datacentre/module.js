/* Data Centre plug-in module (registered in src/modules/registry.ts). Loaded only for a project on the Data Centre
   template, after the page archetypes and before app.js. It adds its own words, menu entry, layouts and pages, and
   puts its Overview in place of the standard one; the shared dashboard files name none of them. "addon" keeps the
   menu entry only while Dashboard Setup lists it. Sample names and figures live in demo-data.js, never here. */
(function(){
  'use strict';
  const I = window.EKO_I18N, L = window.EKO_LAYOUTS, P = window.EKO_P;
  if(!I || !I.en || !I.ar || !L || !L.nav || !P) return;

  Object.assign(I.en, {
    'dc.mod': 'Data Centre',
    'dc.nav.power': 'Power chain',
    'dc.pc.normal': 'Normal · Redundancy state now: {s}',
    'dc.pc.planned': 'Planned',
    'dc.pc.title': 'Power chain',
    'dc.pc.i': 'What feeds each hall now, from the utility and the generators through the transfer switches, the UPS systems and the PDUs. Press a unit to open it.',
    'dc.pc.col.sources': 'Sources',
    'dc.pc.col.transfer': 'Transfer',
    'dc.pc.col.ups': 'UPS',
    'dc.pc.col.pdu': 'PDU',
    'dc.pc.col.halls': 'Halls',
    'dc.pc.gens': 'Generators {r} of {n}',
    'dc.pc.gensState': 'standing by, N+{s}',
    'dc.pc.of': '{v} of {c} kW',
    'dc.pc.in': 'feed {f} · {v} kW in',
    'dc.pc.load': '{v} kW, {p}% · feed {f}',
    'dc.pc.battery': 'battery {m} min',
    'dc.pc.work': 'Planned · {wo}',
    'dc.pc.board': 'Mechanical board',
    'dc.pc.boardIn': 'utility and generator',
    'dc.pc.boardKw': '{v} kW, not UPS backed',
    'dc.pc.hallOne': '{v} kW · {f} feed only',
    'dc.pc.leg.on': 'Solid: energised',
    'dc.pc.leg.standby': 'Dashed: standby',
    'dc.pc.leg.off': 'Grey: de energised',
    'dc.pc.hallsT': 'Hall feeds',
    'dc.pc.hallsAll': 'Every hall on feeds A and B',
    'dc.pc.hallWin': '{hall} on {f} only, {a} to {b} ({wo})',
    'dc.ov.summary': 'Site status',
    'dc.ov.panel': 'Halls and alarms',
    'dc.none': 'Not configured',
    'dc.demo': 'Demo data.',
    'dc.action': '{hall}: {n} not acknowledged in EKO',
    'dc.red.t': 'Redundancy',
    'dc.red.chillers': 'Chillers',
    'dc.red.generators': 'Generators',
    'dc.red.ups': 'UPS feeds',
    'dc.red.halls': 'Hall feeds',
    'dc.red.i': 'A coloured dot is an active alarm in that group. Green: a unit is spare and there is no alarm. A grey ring: a state that is not an alarm, such as a hall on one feed.',
    'dc.red.single': '{hall} on {feed} only',
    'dc.red.dual': 'Every hall has both feeds',
    'dc.racks': 'racks above the envelope',
    'dc.k.it': 'IT load',
    'dc.k.pue': 'PUE, last 60 min',
    'dc.k.inlet': 'Worst inlet',
    'dc.k.ups': 'UPS autonomy',
    'dc.k.fuel': 'Fuel autonomy',
    'dc.k.mttr': 'Mean work order duration (raised to closed)',
    'dc.k.wue': 'WUE',
    'dc.u.min': 'min',
    'dc.u.h': 'h',
    'dc.u.MW': 'MW',
    'dc.u.kW': 'kW',
    'dc.u.°C': '°C',
    'dc.change': '{v} {u} on yesterday',
    'dc.same': 'no change on yesterday',
    'dc.nn.t': 'Not normal now',
    'dc.nn.i': 'Equipment that is not in its normal state now: tripped or stopped, degraded, standing, a sensor not reporting, in work or shelved. Filled icon: not yet acknowledged in EKO. Outline: acknowledged in EKO and still active.',
    'dc.nn.tripped': 'Tripped',
    'dc.nn.stopped': 'Stopped',
    'dc.nn.degraded': 'Degraded',
    'dc.nn.standing': 'Standing',
    'dc.nn.stale': 'Sensor not reporting',
    'dc.nn.alarm': 'Alarm',
    'dc.nn.planned': 'Planned',
    'dc.nn.work': 'In work',
    'dc.nn.shelved': 'Shelved until {t}',
    'dc.nn.none': 'No equipment out of its normal state',
    'dc.h.t': 'Data halls',
    'dc.h.i': 'Each hall: IT load of its design figure, the hottest rack inlet and its active alarms. The dot is the worst alarm priority in the hall. Roof alarms are not counted per hall.',
    'dc.h.line': 'Hottest inlet {c} °C',
    'dc.h.al1': '1 alarm',
    'dc.h.al': '{n} alarms',
    'dc.h.planned': '{feed} feed only (planned)',
    'dc.h.one': 'On feed {feed} alone',
    'dc.h.band': 'Hottest rack inlet {c} °C, band {lo} to {hi}',
    'dc.h.over': '{n} racks above the envelope',
    'dc.h.dual': 'Feeds A and B available',
    'dc.h.single': 'Feed {feed} only',
    'dc.h.room': 'Room to add {p} kW of power, {c} kW of cooling',
    'dc.al.t': 'Site alarms, critical and high',
    'dc.al.after': '{t} critical and high: {g} raised after the {root} alarm; {other} on its own',
    'dc.al.count': '{t} critical and high',
    'dc.al.none': 'No critical or high alarms',
    'dc.al.center': 'Alarm Center, {n} active',
    /* the shared Shift brief marks a critical alarm with hospital wording */
    'br14d.risk': 'critical alarm'
  });
  Object.assign(I.ar, {
    'dc.mod': 'مركز البيانات',
    'dc.nav.power': 'سلسلة الطاقة',
    'dc.pc.normal': 'طبيعي · حالة التكرار الاحتياطي الآن: {s}',
    'dc.pc.planned': 'مخطط',
    'dc.pc.title': 'سلسلة الطاقة',
    'dc.pc.i': 'ما يغذي كل قاعة الآن، من المرافق والمولدات عبر مفاتيح التحويل ووحدات UPS ووحدات توزيع الطاقة. اضغط وحدة لفتحها.',
    'dc.pc.col.sources': 'المصادر',
    'dc.pc.col.transfer': 'التحويل',
    'dc.pc.col.ups': 'UPS',
    'dc.pc.col.pdu': 'PDU',
    'dc.pc.col.halls': 'القاعات',
    'dc.pc.gens': 'المولدات {r} من {n}',
    'dc.pc.gensState': 'في الاستعداد، N+{s}',
    'dc.pc.of': '{v} من {c} ك.و',
    'dc.pc.in': 'التغذية {f} · {v} ك.و داخلة',
    'dc.pc.load': '{v} ك.و، {p}% · التغذية {f}',
    'dc.pc.battery': 'البطارية {m} دقيقة',
    'dc.pc.work': 'مخطط · {wo}',
    'dc.pc.board': 'لوحة الميكانيكا',
    'dc.pc.boardIn': 'المرافق والمولد',
    'dc.pc.boardKw': '{v} ك.و، دون دعم UPS',
    'dc.pc.hallOne': '{v} ك.و · التغذية {f} فقط',
    'dc.pc.leg.on': 'متصل: موصول بالطاقة',
    'dc.pc.leg.standby': 'متقطع: في الاستعداد',
    'dc.pc.leg.off': 'رمادي: مفصول عن الطاقة',
    'dc.pc.hallsT': 'تغذيات القاعات',
    'dc.pc.hallsAll': 'كل القاعات على التغذيتين A وB',
    'dc.pc.hallWin': '{hall} على {f} فقط، من {a} إلى {b} ({wo})',
    'dc.ov.summary': 'حالة الموقع',
    'dc.ov.panel': 'القاعات والإنذارات',
    'dc.none': 'غير مهيأ',
    'dc.demo': 'بيانات تجريبية.',
    'dc.action': '{hall}: {n} دون إقرار في EKO',
    'dc.red.t': 'التكرار الاحتياطي',
    'dc.red.chillers': 'المبردات',
    'dc.red.generators': 'المولدات',
    'dc.red.ups': 'تغذيات UPS',
    'dc.red.halls': 'تغذيات القاعات',
    'dc.red.i': 'النقطة الملونة تعني إنذارا نشطا في المجموعة. الأخضر: توجد وحدة احتياطية ولا إنذار. الحلقة الرمادية: حالة ليست إنذارا، مثل قاعة على تغذية واحدة.',
    'dc.red.single': '{hall} على {feed} فقط',
    'dc.red.dual': 'لكل قاعة تغذيتان',
    'dc.racks': 'خزائن فوق النطاق',
    'dc.k.it': 'حمل تقنية المعلومات',
    'dc.k.pue': 'PUE، آخر 60 دقيقة',
    'dc.k.inlet': 'أعلى حرارة دخول',
    'dc.k.ups': 'زمن بطارية UPS',
    'dc.k.fuel': 'زمن الوقود',
    'dc.k.mttr': 'متوسط مدة أمر العمل (من الإنشاء إلى الإغلاق)',
    'dc.k.wue': 'WUE',
    'dc.u.min': 'دقيقة',
    'dc.u.h': 'ساعة',
    'dc.u.MW': 'م.و',
    'dc.u.kW': 'ك.و',
    'dc.u.°C': '°م',
    'dc.change': '{v} {u} عن أمس',
    'dc.same': 'دون تغيير عن أمس',
    'dc.nn.t': 'غير طبيعي الآن',
    'dc.nn.i': 'المعدات التي ليست في حالتها الطبيعية الآن: مفصولة أو متوقفة، متدهورة، قائمة منذ مدة، مستشعر لا يرسل قراءات، تحت العمل أو مؤجلة. الرمز الممتلئ: دون إقرار في EKO. المفرغ: تم الإقرار وما زال نشطا.',
    'dc.nn.tripped': 'مفصول',
    'dc.nn.stopped': 'متوقف',
    'dc.nn.degraded': 'أداء متدهور',
    'dc.nn.standing': 'قائم',
    'dc.nn.stale': 'المستشعر لا يرسل قراءات',
    'dc.nn.alarm': 'إنذار',
    'dc.nn.planned': 'مخطط',
    'dc.nn.work': 'تحت العمل',
    'dc.nn.shelved': 'مؤجل حتى {t}',
    'dc.nn.none': 'لا توجد معدات خارج حالتها الطبيعية',
    'dc.h.t': 'قاعات البيانات',
    'dc.h.i': 'لكل قاعة: حمل تقنية المعلومات من رقم التصميم، وأعلى حرارة دخول خزانة، والإنذارات النشطة. النقطة هي أعلى أولوية إنذار في القاعة. إنذارات السطح لا تحسب ضمن القاعات.',
    'dc.h.line': 'أعلى حرارة دخول {c} °م',
    'dc.h.al1': 'إنذار واحد',
    'dc.h.al': '{n} إنذارات',
    'dc.h.planned': 'تغذية {feed} فقط (مخطط)',
    'dc.h.one': 'على التغذية {feed} وحدها',
    'dc.h.band': 'أعلى حرارة دخول خزانة {c} °م، النطاق من {lo} إلى {hi}',
    'dc.h.over': '{n} خزائن فوق النطاق',
    'dc.h.dual': 'التغذيتان A وB متاحتان',
    'dc.h.single': 'تغذية {feed} فقط',
    'dc.h.room': 'متسع لإضافة {p} ك.و من الطاقة و{c} ك.و من التبريد',
    'dc.al.t': 'إنذارات الموقع، الحرجة والعالية',
    'dc.al.after': '{t} حرجة وعالية: {g} ظهرت بعد إنذار {root}؛ {other} منفرد',
    'dc.al.count': '{t} حرجة وعالية',
    'dc.al.none': 'لا توجد إنذارات حرجة أو عالية',
    'dc.al.center': 'مركز الإنذارات، {n} نشطة',
    'br14d.risk': 'إنذار حرج'
  });

  const modules = L.nav.modules;
  if(!modules.some(m => m.id === 'datacentre')){
    modules.splice(modules.findIndex(m => m.id === 'overview') + 1, 0,
      /* the entry itself opens the Overview, as in the reference; its pages are listed under it */
      { id: 'datacentre', label: 'dc.mod', icon: 'columns', pageId: 'marsa-overview', addon: true,
        subs: [ { id: 'power', label: 'dc.nav.power', pageId: 'dc-power' } ] });
  }

  L['dc-power'] = { schemaVersion: 1, pageId: 'dc-power', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcPower', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };

  /* the Overview keeps the page id every other part of the dashboard opens; only what it shows is the module's */
  L['marsa-overview'] = { schemaVersion: 1, pageId: 'marsa-overview', archetype: 'categoryLanding', site: 'marsa', askChips: [],
    widgets: [
      { id: 'summary', type: 'dcSummary', grid: { x: 0, y: 0, w: 5, h: 12 } },
      { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, dock: 'full', timeline: true } },
      { id: 'panel', type: 'dcPanel', grid: { x: 18, y: 0, w: 6, h: 12 } } ] };

  /* Demo only: the demo records take the place of the other site's sample records, so the alarm counts, the
     Alarm Center and the asset panel agree with the Overview. In Live, app.js clears the sample itself. */
  const setup = (window.INJECTED_PROJECT_CONFIG || {}).dashboard || {};
  const demo = setup.mode === 'demo' ? window.EKO_DC_DEMO : null;
  const site = window.EKO_DATA && window.EKO_DATA.marsa;
  if(demo && site){
    const records = demo.records(Date.now());
    Object.assign(site, {
      alarms: records.alarms, assets: records.assets, families: demo.families, alarmsClear: [], metrics: {},
      summary: (site.summary || []).map(item => Object.assign({}, item, { spark: null, sparkCompare: null, deltaEn: '', deltaAr: '' })),
      registerTotal: null, dataCentre: demo.site
    });
    delete site.energyModel;
  }

  if(window.document && window.document.head){
    const style = window.document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/static/dashboard/modules/datacentre/module.css?v=' + Date.now();
    style.className = 'dt-dashboard-injected';
    window.document.head.appendChild(style);
  }

  /* ------------------------------------------------------------------ helpers */
  const C = () => window.EKO_C;
  const esc = v => C().esc(v);
  const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => vars[k] == null ? '' : vars[k]);
  const t = (E, key, vars) => vars ? fill(E.t(key), vars) : E.t(key);
  /* a record's own words: en / ar, or captionEn / captionAr and the like */
  const word = (E, row, key) => row[key ? key + (E.lang === 'ar' ? 'Ar' : 'En') : E.lang === 'ar' ? 'ar' : 'en'];
  const num = (v, d) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const unitWord = (E, unit) => unit && I.en['dc.u.' + unit] ? E.t('dc.u.' + unit) : unit || '';
  const RANK = { critical: 3, high: 2, medium: 1 };
  const raisedMs = a => a.raisedAtMs != null ? a.raisedAtMs : Date.parse(a.raisedAt) || 0;
  const worstFirst = (a, b) => (RANK[b.sev] || 1) - (RANK[a.sev] || 1) || raisedMs(a) - raisedMs(b);
  const worst = list => list.slice().sort(worstFirst)[0];
  const open = E => (E.data.alarms || []).filter(a => !C().alarmReturned(a));
  const active = E => open(E).filter(a => !C().alarmShelved(a));
  const hallOf = (E, assetId) => ((E.data.assets || []).find(a => a.id === assetId) || {}).hall || null;
  const info = (E, lines, key) => window.EKO_TIP && window.EKO_TIP.info
    ? window.EKO_TIP.info(lines.filter(Boolean).concat(E.data.dataCentre ? [E.t('dc.demo')] : []).join('\n'), key, E.t('dc.mod')) : '';
  const alarmCenterOn = () => (((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {}).modules || []).includes('alarm-center');
  const goAlarms = 'data-act="goMod" data-mod="alarm-center" data-page="alarm-center"';
  const openAsset = id => `data-act="openAsset" data-asset="${esc(id)}" data-tab="alarms"`;
  const clock = (E, ms) => window.EKO_OVUI ? window.EKO_OVUI.when(ms, E.lang, E.nowMs()) : new Date(ms).toTimeString().slice(0, 5);
  const priority = a => `<span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" aria-hidden="true"></span>`;

  /* ------------------------------------------------------------- site status */
  function actionLine(E){
    const dc = E.data.dataCentre;
    if(!dc) return '';
    const byHall = {};
    active(E).filter(a => !a.ack).forEach(a => { const h = hallOf(E, a.asset); if(h) (byHall[h] = byHall[h] || []).push(a); });
    const top = Object.keys(byHall).sort((a, b) => byHall[b].length - byHall[a].length)[0];
    const hall = dc.halls.find(h => h.id === top);
    if(!hall) return '';
    const first = worst(byHall[top]);
    const text = t(E, 'dc.action', { hall: word(E, hall), n: byHall[top].length });
    return `<button type="button" class="dcAction" data-sev="${esc(first.sev)}" ${alarmCenterOn() ? goAlarms : openAsset(first.asset)}>${priority(first)}<span>${esc(text)}</span></button>`;
  }

  function redundancy(E){
    const dc = E.data.dataCentre;
    const head = `<div class="dcH"><span>${esc(E.t('dc.red.t'))}</span>${info(E, [E.t('dc.red.i')], 'dc-red')}</div>`;
    if(!dc) return `<section class="dcRed">${head}<p class="dcNone">${esc(E.t('dc.none'))}</p></section>`;
    const items = dc.redundancy.map(group => {
      const alarm = worst(active(E).filter(a => group.assets.includes(a.asset)));
      return { id: group.id, tone: alarm ? alarm.sev : group.spare >= 1 ? 'ok' : 'neutral', note: word(E, group) };
    });
    const single = dc.halls.filter(h => h.feeds.length < 2);
    items.push({ id: 'halls', tone: single.length ? 'neutral' : 'ok', note: single.length
      ? single.map(h => t(E, 'dc.red.single', { hall: word(E, h), feed: h.feeds })).join(', ') : E.t('dc.red.dual') });
    const above = dc.halls.reduce((sum, h) => sum + (h.racksAbove || 0), 0);
    return `<section class="dcRed">${head}<ul>${items.map(item =>
      `<li data-red="${item.id}" title="${esc(item.note)}"><span class="dcDot" data-tone="${item.tone}" aria-hidden="true"></span>${esc(E.t('dc.red.' + item.id))}</li>`).join('')}</ul>
      <p class="dcRacks"><b>${above}</b> ${esc(E.t('dc.racks'))}</p></section>`;
  }

  function trend(values){
    if(!Array.isArray(values) || values.length < 2) return '';
    const lo = Math.min(...values), span = Math.max(...values) - lo || 1;
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1) * 100).toFixed(1)},${(20 - (v - lo) / span * 18).toFixed(1)}`).join('');
    return `<svg class="dcSpark" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  const FIGURES = ['it', 'pue', 'inlet', 'ups', 'fuel', 'mttr', 'wue'];
  function figureCaption(E, f){
    if(f.change == null) return word(E, f, 'caption') || '';
    if(f.change === 0) return E.t('dc.same');
    return t(E, 'dc.change', { v: (f.change > 0 ? '+' : '') + f.change, u: unitWord(E, f.changeUnit) });
  }
  function figures(E){
    const dc = E.data.dataCentre;
    return `<div class="dcFigs">${FIGURES.map(id => {
      const f = dc && dc.figures[id];
      const label = esc(E.t('dc.k.' + id));
      if(!f) return `<div class="dcFig" data-fig="${id}"><span class="dcFigL">${label}</span><span class="dcFigV dcNone">${esc(E.t('dc.none'))}</span></div>`;
      const unit = unitWord(E, f.unit);
      const value = f.value == null ? `<b>${esc(word(E, f, 'text'))}</b>` : `<b>${esc(num(f.value, f.decimals))}</b>${unit ? ' <small>' + esc(unit) + '</small>' : ''}`;
      const tone = id !== 'inlet' ? '' : f.value > dc.band.allowableC ? 'critical' : f.value > dc.band.recommendedC[1] ? 'high' : '';
      return `<div class="dcFig" data-fig="${id}">
        <span class="dcFigL">${tone ? `<span class="dcDot" data-tone="${tone}" aria-hidden="true"></span>` : ''}${label}</span>
        <span class="dcFigV">${value}</span>${info(E, [word(E, f), f.asset], 'dc-' + id)}
        <span class="dcFigC">${esc(figureCaption(E, f))}</span>${trend(f.trend)}</div>`;
    }).join('')}</div>`;
  }

  P.WIDGETS.dcSummary = E => C().summaryShell(E, E.t('dc.ov.summary'), actionLine(E) + redundancy(E) + figures(E));

  /* --------------------------------------------------------- not normal now */
  /* one row per piece of equipment: alarms worst first then oldest, then open work windows, then shelved alarms. A
     reading outside its limit (kind "condition") is listed only once it has stood more than a day. An alarm that
     says nothing about its kind (a live feed) is always listed. */
  function notNormalRows(E){
    const now = E.nowMs(), standing = a => now - raisedMs(a) > 24 * 36e5;
    const seen = new Set(), rows = [];
    const add = row => { if(!seen.has(row.asset)){ seen.add(row.asset); rows.push(row); } };
    active(E).slice().sort(worstFirst).forEach(a => {
      if(a.kind === 'condition' && !standing(a)) return;
      const kind = a.kind && a.kind !== 'condition' ? a.kind : standing(a) ? 'standing' : 'alarm';
      add({ type: 'alarm', asset: a.asset, alarm: a, what: E.t('dc.nn.' + kind), time: clock(E, raisedMs(a)) });
    });
    ((E.data.dataCentre || {}).work || []).forEach(w =>
      add({ type: 'work', asset: w.asset, what: E.t('dc.nn.work'), time: clock(E, now - w.startedAgo * 60000), wo: w.wo }));
    open(E).filter(a => C().alarmShelved(a)).forEach(a => {
      const until = (a.shelved && a.shelved.until) || a.shelvedUntil;
      add({ type: 'shelved', asset: a.asset, what: until ? t(E, 'dc.nn.shelved', { t: clock(E, until) }) : '', time: '' });
    });
    return rows;
  }

  function notNormal(E){
    const rows = notNormalRows(E);
    const mark = r => r.type === 'alarm' ? priority(r.alarm)
      : r.type === 'work' ? `<span class="dcPlanned">${esc(E.t('dc.nn.planned'))}</span>` : '<span class="ekPriIc" aria-hidden="true"></span>';
    const body = rows.map(r => `<button type="button" class="ekNNRow" data-row="${r.type}"${r.type === 'shelved' ? ' data-shelved="1"' : ''} ${openAsset(r.asset)}>${mark(r)}
      <span class="ekNNName" dir="ltr">${esc(r.asset)}</span><span class="ekNNWhat"${r.wo ? ` title="${esc(r.wo)}"` : ''}>${esc(r.what)}</span><span class="ekNNTime">${esc(r.time)}</span></button>`).join('');
    return `<section class="ekNN dcNN"${C().kpiAttrs ? C().kpiAttrs('widget.overview.alarmsPanelT') : ''}>
      <h3 class="ovtitle"><span data-dashboard-kpi-label>${esc(E.t('dc.nn.t'))}</span><b class="ekNNCount">${rows.length}</b>${info(E, [E.t('dc.nn.i')], 'dc-nn')}</h3>
      ${body || `<p class="ekNNNone">${esc(E.t('dc.nn.none'))}</p>`}</section>`;
  }

  /* ------------------------------------------------------------- data halls */
  function hallCard(E, hall){
    const dc = E.data.dataCentre;
    const alarms = active(E).filter(a => hallOf(E, a.asset) === hall.id);
    const top = worst(alarms);
    const count = !alarms.length ? '' : alarms.length === 1 ? E.t('dc.h.al1') : t(E, 'dc.h.al', { n: alarms.length });
    const single = hall.feeds.length < 2;
    const line = single && hall.planned ? t(E, 'dc.h.planned', { feed: hall.feeds })
      : [t(E, 'dc.h.line', { c: num(hall.inletC, 1) }), count].filter(Boolean).join(' · ');
    const lines = [
      t(E, 'dc.h.band', { c: num(hall.inletC, 1), lo: dc.band.recommendedC[0], hi: dc.band.recommendedC[1] }),
      hall.racksAbove ? t(E, 'dc.h.over', { n: hall.racksAbove }) : '',
      single ? t(E, 'dc.h.single', { feed: hall.feeds }) : E.t('dc.h.dual'),
      count, t(E, 'dc.h.room', { p: num(hall.powerHeadKw), c: num(hall.coolHeadKw) })
    ];
    const share = Math.max(0, Math.min(100, hall.itKw / (hall.capKw || 1) * 100));
    return `<div class="dcHall" data-hall="${esc(hall.id)}">
      <div class="dcHallN"><span class="dcDot" data-tone="${top ? top.sev : 'ok'}" aria-hidden="true"></span><span>${esc(word(E, hall))}</span>
        ${single && !hall.planned ? `<span class="dcFeed">${esc(t(E, 'dc.h.one', { feed: hall.feeds }))}</span>` : ''}${info(E, lines, 'dc-hall-' + hall.id)}</div>
      <div class="dcHallV"><b>${esc(num(hall.itKw))}</b> / ${esc(num(hall.capKw))} ${esc(E.t('dc.u.kW'))}</div>
      <div class="dcBar" aria-hidden="true"><i style="inline-size:${share.toFixed(1)}%"></i></div>
      <div class="dcHallL"${hall.inletC > dc.band.recommendedC[1] ? ' data-hot="1"' : ''}>${esc(line)}</div></div>`;
  }

  function halls(E){
    const dc = E.data.dataCentre;
    return `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.h.t'))}</span>${info(E, [E.t('dc.h.i')], 'dc-halls')}</div>
      ${dc ? dc.halls.map(h => hallCard(E, h)).join('') : `<p class="dcNone">${esc(E.t('dc.none'))}</p>`}</div>`;
  }

  /* ------------------------------------------------------------- site alarms */
  function siteAlarms(E){
    const all = active(E);
    const serious = all.filter(a => a.sev === 'critical' || a.sev === 'high');
    const roots = serious.filter(a => !a.causedBy).sort(worstFirst);
    const withEffects = roots.filter(r => serious.some(a => a.causedBy === r.asset));
    const others = roots.filter(r => !withEffects.includes(r));
    const meta = !serious.length ? ''
      : withEffects.length === 1 && others.length
        ? t(E, 'dc.al.after', { t: serious.length, g: serious.length - roots.length, root: withEffects[0].asset, other: others.map(a => a.asset).join(', ') })
        : t(E, 'dc.al.count', { t: serious.length });
    const rows = roots.map(a => `<button type="button" class="dcAl" ${openAsset(a.asset)}>${priority(a)}
      <span class="dcAlTag" dir="ltr">${esc(a.asset)}</span><span class="dcAlText">${esc((E.lang === 'ar' ? a.plainAr : a.plainEn) || '')}</span><span class="ekNNTime">${esc(clock(E, raisedMs(a)))}</span></button>`).join('');
    return `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.al.t'))}</span></div>
      ${meta ? `<p class="dcMeta">${esc(meta)}</p>` : ''}${rows || `<p class="alempty">${esc(E.t('dc.al.none'))}</p>`}
      ${alarmCenterOn() ? `<button type="button" class="btnG btnSm dcMore" ${goAlarms}>${esc(t(E, 'dc.al.center', { n: all.length }))}</button>` : ''}</div>`;
  }

  P.WIDGETS.dcPanel = E => C().modShell(E, E.t('dc.ov.panel'), '', C().mkEye ? C().mkEye(E) : '',
    notNormal(E) + halls(E) + siteAlarms(E), 'alarms', true);

  /* ------------------------------------------------------------ power chain */
  const nowText = (E, group) => {
    const since = group.sinceAgo != null ? clock(E, E.nowMs() - group.sinceAgo * 60000) : '';
    return fill(word(E, group, 'now') || word(E, group), { t: since });
  };
  /* the halls tile: a hall on one feed, with its planned window when there is one */
  function hallFeeds(E){
    const dc = E.data.dataCentre, now = E.nowMs();
    const single = dc.halls.filter(h => h.feeds.length < 2);
    if(!single.length) return E.t('dc.pc.hallsAll');
    return single.map(h => {
      const w = (dc.work || []).find(x => x.hall === h.id);
      return w ? t(E, 'dc.pc.hallWin', { hall: word(E, h), f: h.feeds, a: clock(E, now - w.startedAgo * 60000), b: clock(E, now + w.endsIn * 60000), wo: w.wo })
        : t(E, 'dc.red.single', { hall: word(E, h), feed: h.feeds });
    }).join(', ');
  }

  /* the banner, worst first: every active alarm on a unit of the chain; on a unit of a redundancy group (a chiller) only
     an alarm that takes it out of service (tripped, stopped, degraded), or one that does not say; then the open work windows */
  const OUT = ['tripped', 'stopped', 'degraded'];
  function powerBanner(E){
    const dc = E.data.dataCentre;
    const chain = new Set(dc.power.nodes.map(n => n.id).concat(dc.power.gens.units.map(u => u.id)));
    const groups = new Set([].concat(...dc.redundancy.map(g => g.assets)));
    const alarms = active(E).filter(a => chain.has(a.asset) || (groups.has(a.asset) && (!a.kind || OUT.includes(a.kind)))).sort(worstFirst);
    const items = alarms.map(a => `<button type="button" class="dcBanItem" ${openAsset(a.asset)}>${priority(a)}<span dir="ltr">${esc(a.asset)}</span> <span>${esc((E.lang === 'ar' ? a.shortAr || a.plainAr : a.shortEn || a.plainEn) || '')}</span></button>`)
      .concat((dc.work || []).map(w => `<button type="button" class="dcBanItem" ${openAsset(w.asset)}><span class="dcPlanned">${esc(E.t('dc.pc.planned'))}</span><span dir="ltr">${esc(w.asset)} ${esc(w.wo)}</span></button>`));
    if(!items.length){
      const state = dc.redundancy.map(g => E.t('dc.red.' + g.id) + ' ' + nowText(E, g)).concat(E.t('dc.pc.hallsT') + ' ' + hallFeeds(E)).join('; ');
      return `<div class="dcBanner" data-sev="ok">${esc(t(E, 'dc.pc.normal', { s: state }))}</div>`;
    }
    return `<div class="dcBanner" data-sev="${alarms.length ? esc(alarms[0].sev) : 'planned'}">${items.join('')}</div>`;
  }

  /* one tile per redundancy group: neutral with its words; coloured, and opening the record, while an alarm stands on it */
  function powerTiles(E){
    const dc = E.data.dataCentre;
    const tile = (id, text, note, alarm) => `<div class="dcTile"${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}>
      <div class="dcH"><span>${esc(E.t(id))}</span>${info(E, [note], 'dc-pc-' + id)}</div>
      ${alarm ? `<button type="button" class="dcTileV" ${openAsset(alarm.asset)}>${esc(text)}</button>` : `<p class="dcTileV">${esc(text)}</p>`}</div>`;
    return `<div class="dcTiles">${dc.redundancy.map(g => tile('dc.red.' + g.id, nowText(E, g), word(E, g), worst(active(E).filter(a => g.assets.includes(a.asset)))))
      .join('')}${tile('dc.red.halls', hallFeeds(E), E.t('dc.h.i'), null)}</div>`;
  }

  /* the drawing: five columns left to right in both languages (a power flow drawing), in one SVG */
  const COLS = ['sources', 'transfer', 'ups', 'pdu', 'halls'];
  const W = 1040, TOP = 34, NODE_W = 184, LINE = 15, GAP = (W - NODE_W) / (COLS.length - 1);
  function nodeLines(E, n){
    const dc = E.data.dataCentre, work = (dc.work || []).find(w => w.asset === n.id);
    if(n.kind === 'gens'){
      const g = dc.power.gens;
      return [t(E, 'dc.pc.gens', { r: g.ready, n: g.total }), t(E, 'dc.pc.gensState', { s: g.spare })];
    }
    if(n.kind === 'hall'){
      const h = dc.halls.find(x => x.id === n.hall);
      return [word(E, h), h.feeds.length < 2 ? t(E, 'dc.pc.hallOne', { v: num(h.itKw), f: h.feeds }) : t(E, 'dc.pc.of', { v: num(h.itKw), c: num(h.capKw) })];
    }
    if(n.kind === 'board') return [E.t('dc.pc.board'), n.id + ': ' + E.t('dc.pc.boardIn'), t(E, 'dc.pc.boardKw', { v: num(n.kw) })];
    if(work) return [n.id, t(E, 'dc.pc.work', { wo: work.wo })];
    const lines = [n.id];
    if(n.capKw) lines.push(t(E, 'dc.pc.of', { v: num(n.kw), c: num(n.capKw) }));
    else if(n.kwIn != null) lines.push(t(E, 'dc.pc.in', { f: n.feed, v: num(n.kwIn) }));
    else if(n.kw != null) lines.push(t(E, 'dc.pc.load', { v: num(n.kw), p: n.pct, f: n.feed }));
    if(n.batteryMin != null) lines.push(t(E, 'dc.pc.battery', { m: n.batteryMin }));
    return lines;
  }
  function powerDrawing(E){
    const dc = E.data.dataCentre, P0 = dc.power;
    const g = P0.gens, gensExtra = 2 * 22 + g.notes.length * 2 * LINE + 6;
    const box = {}, height = [];
    COLS.forEach((c, col) => {
      const nodes = P0.nodes.filter(n => n.col === col);
      const sizes = nodes.map(n => 12 + nodeLines(E, n).length * LINE + (n.kind === 'gens' ? gensExtra : 0));
      height[col] = sizes.reduce((a, b) => a + b, 0) + (nodes.length - 1) * 14;
      box[col] = { nodes, sizes };
    });
    const H = Math.max(560, ...height.map(h => h + 40)) + TOP;
    const pos = {};
    COLS.forEach((c, col) => {
      const { nodes, sizes } = box[col], free = (H - TOP - height[col]) / (nodes.length + 1);
      let y = TOP + free;
      nodes.forEach((n, i) => { pos[n.id] = { x: col * GAP, y, h: sizes[i], n }; y += sizes[i] + 14 + free; });
    });
    const links = P0.links.map(([from, to, state]) => {
      const a = pos[from], b = pos[to]; if(!a || !b) return '';
      const x1 = a.x + NODE_W, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2;
      return `<path class="dcLink" data-state="${state || 'on'}" d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`;
    }).join('');
    const nodes = Object.values(pos).map(({ x, y, h, n }) => {
      const alarm = worst(active(E).filter(a => a.asset === n.id));
      const work = (dc.work || []).find(w => w.asset === n.id);
      const lines = nodeLines(E, n);
      const text = lines.map((l, i) => `<text x="${x + 10}" y="${y + 20 + i * LINE}" class="${i === 0 ? 'dcNodeT' : 'dcNodeS'}"${i === 0 && !n.kind ? ' data-tag="1"' : ''}>${esc(l)}</text>`).join('');
      let extra = '';
      if(n.kind === 'gens'){
        const top = y + 14 + lines.length * LINE;
        extra = g.units.map((u, i) => `<rect class="dcGen" ${openAsset(u.id)} x="${x + 10 + (i % 6) * 24}" y="${top + Math.floor(i / 6) * 22}" width="18" height="16" rx="2"><title>${esc(u.id)}</title></rect>`).join('')
          + g.notes.map((note, i) => `<text x="${x + 14}" y="${top + 58 + i * 2 * LINE}" class="dcNodeS" dir="ltr">• ${esc(note.asset)}</text><text x="${x + 22}" y="${top + 58 + LINE + i * 2 * LINE}" class="dcNodeS">${esc(word(E, note))}</text>`).join('');
      }
      const act = n.kind === 'gens' || n.kind === 'board' ? '' : n.kind === 'hall' ? '' : ` ${openAsset(n.id)}`;
      const mark = alarm ? `<g transform="translate(${x + NODE_W - 10},${y - 6})"><circle r="9" class="dcNodeMark" data-sev="${esc(alarm.sev)}"/><text y="4" text-anchor="middle" class="dcNodeMarkT">!</text></g>` : '';
      return `<g class="dcNode"${act} data-kind="${n.kind || 'unit'}"${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}${work ? ' data-work="1"' : ''}${n.kind === 'board' ? ' data-work="1"' : ''}>
        <rect x="${x}" y="${y}" width="${NODE_W}" height="${h}" rx="6"/>${text}${extra}${mark}</g>`;
    }).join('');
    const heads = COLS.map((c, col) => `<text x="${col * GAP}" y="14" class="dcColT">${esc(E.t('dc.pc.col.' + c).toLocaleUpperCase())}</text>`).join('');
    return `<svg class="dcChain" dir="ltr" viewBox="-4 0 ${W + 8} ${H}" role="img" aria-label="${esc(E.t('dc.pc.title'))}">${heads}${links}${nodes}</svg>
      <div class="dcLegend"><span data-state="on">${esc(E.t('dc.pc.leg.on'))}</span><span data-state="standby">${esc(E.t('dc.pc.leg.standby'))}</span><span data-state="off">${esc(E.t('dc.pc.leg.off'))}</span></div>`;
  }

  P.WIDGETS.dcPower = E => {
    const dc = E.data.dataCentre;
    const head = `<div class="pwheadrow"><span class="alcardt pgtitle">${esc(E.navName('datacentre', 'power'))}</span></div>`;
    if(!dc || !dc.power) return `<div class="pwarea dcPower" data-pg="dc-power">${head}<p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    return `<div class="pwarea dcPower" data-pg="dc-power">${powerBanner(E)}${powerTiles(E)}
      <div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.pc.title'))}</span>${info(E, [E.t('dc.pc.i')], 'dc-pc')}</div>${powerDrawing(E)}</div></div>`;
  };
})();
