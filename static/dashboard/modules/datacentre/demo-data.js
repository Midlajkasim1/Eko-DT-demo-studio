/* Data Centre DEMO data. Every sample name and figure of the module is in this file, and module.js uses it only
   when the project's data mode is Demo. Nothing here is a reading from a real site. Times are minutes before the
   dashboard opens, so the demo always looks like the current shift. */
window.EKO_DC_DEMO = (function(){
  'use strict';
  const DAY = 24 * 60;

  const families = [
    { id: 'cool', en: 'Cooling', ar: 'التبريد' },
    { id: 'power', en: 'Power', ar: 'الطاقة' },
    { id: 'it', en: 'Racks and white space', ar: 'الخزائن ومساحة الخوادم' }
  ];
  const SYS = { cool: 'HVAC', power: 'Electrical', it: 'IT' };
  const LEVEL = { ground: ['Ground floor', 'الطابق الأرضي'], roof: ['Roof', 'السطح'], hall: ['Data hall level', 'طابق قاعات البيانات'] };
  const TYPE = {
    chiller: ['Air cooled chiller', 'مبرد بتبريد هوائي'], fan: ['Roof fan', 'مروحة سطح'], ups: ['UPS', 'وحدة UPS'],
    pdu: ['Power distribution unit', 'وحدة توزيع الطاقة'], rack: ['Server rack', 'خزانة خوادم'],
    air: ['Hall supply air', 'هواء إمداد القاعة'], acu: ['Air conditioner', 'مكيف هواء'],
    util: ['Utility incomer', 'مدخل المرافق'], gen: ['Generator set', 'مولد'], ats: ['Automatic transfer switch', 'مفتاح تحويل تلقائي'],
    board: ['Mechanical board', 'لوحة الميكانيكا'], header: ['Chilled water supply header', 'مجمع إمداد المياه المبردة'],
    barrier: ['Vehicle barrier', 'حاجز المركبات'], mast: ['Telecom mast', 'برج الاتصالات'], light: ['Traffic light', 'إشارة المرور']
  };
  const LEVEL_HALL = 'hall';

  const halls = [
    { id: 'H1W', en: 'Data Hall 1 West', ar: 'قاعة البيانات 1 الغربية', shortEn: '1 West', shortAr: '1 الغربية', itKw: 515, capKw: 1000, inletC: 22.6, feeds: 'AB', powerHeadKw: 485, coolHeadKw: 514 },
    { id: 'H1E', en: 'Data Hall 1 East', ar: 'قاعة البيانات 1 الشرقية', shortEn: '1 East', shortAr: '1 الشرقية', itKw: 536, capKw: 1000, inletC: 22.8, feeds: 'A', planned: true, powerHeadKw: 464, coolHeadKw: 493 },
    { id: 'H2W', en: 'Data Hall 2 West', ar: 'قاعة البيانات 2 الغربية', shortEn: '2 West', shortAr: '2 الغربية', itKw: 577, capKw: 1000, inletC: 22.4, feeds: 'AB', powerHeadKw: 424, coolHeadKw: 450 },
    { id: 'H2E', en: 'Data Hall 2 East', ar: 'قاعة البيانات 2 الشرقية', shortEn: '2 East', shortAr: '2 الشرقية', itKw: 748, capKw: 1000, inletC: 31.1, feeds: 'AB', racksAbove: 15, powerHeadKw: 252, coolHeadKw: 0 }
  ];

  /* kind says what state the equipment is in: tripped, stopped, degraded, stale (sensor silent), or condition
     (a reading outside its limit while the equipment still runs). causedBy: raised after that equipment's alarm.
     For the Alarm Center: src the system it came from, p its priority there, title and detail as listed,
     value [reading, limit, unit] or [count] words, wo the open work order [number, state]. */
  /* the three racks that went above the envelope before the others, minutes ago */
  const RACK_FIRST = { '15': 27, '14': 25, '16': 25 };
  const RECORDS = [
    { asset: 'CH-DC-GF-03', type: 'chiller', fam: 'cool', sev: 'critical', kind: 'tripped', ago: 38, ack: 36, level: 'ground', shortEn: 'tripped', shortAr: 'مفصول', unit: ['chiller', 'المبرد'], src: 'BMS', p: 1, wo: ['WO-7310', 'prog'], woAgo: 30,
      title: ['Chiller tripped', 'فُصل المبرد'], detail: ['compressor trip, high discharge pressure', 'فصل الضاغط، ضغط تفريغ مرتفع'],
      en: 'Chiller tripped (BMS record: compressor trip, high discharge pressure)', ar: 'فُصل المبرد (سجل BMS: فصل الضاغط، ضغط تفريغ مرتفع)' },
    { asset: 'SA-H2E', type: 'air', fam: 'cool', sev: 'high', kind: 'condition', ago: 23, hall: 'H2E', level: 'hall', causedBy: 'CH-DC-GF-03', src: 'BMS', p: 2, event: ['Supply air above its limit', 'هواء الإمداد فوق حده'],
      value: ['21.8 / 21 °C', '21.8 / 21 °C'],
      en: 'Supply air above its limit in Data Hall 2 East', ar: 'هواء الإمداد فوق حده في قاعة البيانات 2 الشرقية' },
    { asset: 'FAN-DC-RF-07', type: 'fan', fam: 'cool', sev: 'high', kind: 'stopped', ago: 95, ack: 89, level: 'roof', src: 'BMS', p: 2, wo: ['WO-7302', 'asgn'], woAgo: 84, event: ['Roof fan stopped', 'توقفت مروحة السطح'],
      detail: ['Motor overload tripped, no run status', 'فصلت حماية المحرك، لا إشارة تشغيل'],
      en: 'Roof fan stopped on its motor overload', ar: 'توقفت مروحة السطح عند حماية الحمل الزائد للمحرك' },
    { asset: 'CH-DC-GF-05', type: 'chiller', fam: 'cool', sev: 'medium', kind: 'condition', cat: 'fdd', ago: 11 * DAY + 600, ack: 11 * DAY + 565, level: 'ground', src: 'BMS', p: 3,
      detail: ['limit 15.0 K', 'الحد 15.0 K'], value: ['13.1 / 15 K', '13.1 / 15 K'],
      en: 'Condenser approach rising toward its limit', ar: 'تقارب المكثف يرتفع نحو حده' },
    { asset: 'UPS-2B', type: 'ups', fam: 'power', sev: 'medium', kind: 'degraded', ago: DAY + 420, ack: DAY + 400, ackBy: 'Duty engineer', level: 'ground', shortEn: '4 of 5 strings', shortAr: '4 من 5 سلاسل', src: 'EPMS', p: 3, wo: ['WO-7276', 'pend'], woAgo: DAY + 390,
      detail: ['String 3 out of service', 'السلسلة 3 خارج الخدمة'], value: ['4 of 5', '4 من 5'],
      en: 'UPS battery string out of service (high internal resistance)', ar: 'سلسلة بطاريات UPS خارج الخدمة (مقاومة داخلية مرتفعة)' },
    ...['09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'].map((n, i) => (
      { asset: 'RK-DC-H2-E' + n, type: 'rack', fam: 'it', sev: 'high', kind: 'condition', ago: RACK_FIRST[n] || 20 + i % 3, hall: 'H2E', level: 'hall', causedBy: 'CH-DC-GF-03', src: 'DCIM', p: 2,
        wo: n === '16' ? ['WO-7311', 'asgn'] : null, woAgo: 13, detail: ['recommended 18 to 27 °C', 'الموصى به 18 إلى 27 °C'], limit: 27,
        en: 'Rack inlet above the recommended envelope', ar: 'دخول الخزانة فوق النطاق الموصى به' })),
    { asset: 'RK-DC-H1-B10', type: 'rack', fam: 'it', sev: 'medium', kind: 'condition', ago: 150, hall: 'H1W', level: 'hall', src: 'DCIM', p: 3, value: ['78 / 60 %', '78 / 60 %'],
      event: ["Strip B carries 78 % of the rack's load (limit 60 %)", 'الشريط B يحمل 78 % من حمل الخزانة (الحد 60 %)'],
      en: 'Strip B carries 5.8 of 7.4 kW (imbalance limit 60 %, site rule assumed)', ar: 'الشريط B يحمل 5.8 من 7.4 ك.و (حد عدم التوازن 60 %، قاعدة الموقع مفترضة)' },
    { asset: 'RK-DC-H2-B12', type: 'rack', fam: 'it', sev: 'medium', kind: 'stale', ago: 21, hall: 'H2W', level: 'hall', src: 'DCIM', p: 4, silentFor: 3,
      en: 'Rack inlet sensor not reporting', ar: 'مستشعر دخول الخزانة لا يرسل قراءات' },
    { asset: 'ACU-DC-GF-01', type: 'acu', fam: 'cool', sev: 'medium', kind: 'condition', ago: 300, shelvedFor: 180, level: 'ground', src: 'BMS', p: 4, why: ['replacement filter on order', 'الفلتر البديل قيد الطلب'],
      en: 'Telecom shelter air conditioner filter dirty', ar: 'مرشح مكيف غرفة الاتصالات متسخ' }
  ];

  /* a planned maintenance window that is open now */
  const work = [ { asset: 'PDU-H1E-B', type: 'pdu', level: 'hall', hall: 'H1E', wo: 'WO-7299', orderedAgo: 108, startedAgo: 90, endsIn: 150, feed: 'B',
    /* what the window holds back: the unit's own alarm, then the one downstream of it */
    expected: [ { en: 'PDU output off', ar: 'مخرج وحدة توزيع الطاقة مفصول' }, { en: 'Racks on one feed (A only)', ar: 'الخزائن على تغذية واحدة (A فقط)' } ] } ];

  /* the equipment with no alarm and no place in the power chain: it is in the asset register only */
  const seq = (n, prefix) => Array.from({ length: n }, (_, i) => prefix + String(i + 1).padStart(2, '0'));
  const REGISTER = [].concat(
    seq(6, 'CH-DC-GF-').map(asset => ({ asset, type: 'chiller', fam: 'cool', level: 'ground' })),
    seq(20, 'FAN-DC-RF-').map(asset => ({ asset, type: 'fan', fam: 'cool', level: 'roof' })),
    { asset: 'CHW-HDR', type: 'header', fam: 'cool', level: 'ground' },
    halls.map(h => ({ asset: 'SA-' + h.id, type: 'air', fam: 'cool', hall: h.id, level: 'hall' })),
    ['BAR-DC-GF-01', 'BAR-DC-GF-02'].map(asset => ({ asset, type: 'barrier', fam: 'site', level: 'ground' })),
    { asset: 'MST-DC-GF-01', type: 'mast', fam: 'site', level: 'ground' },
    ['TL-DC-GF-01', 'TL-DC-GF-02'].map(asset => ({ asset, type: 'light', fam: 'site', level: 'ground' })));
  /* where each is, in the register's words */
  const ZONES = [
    [/^CH-.*0[1-3]$/, 'Hall 1 west wall', 'الجدار الغربي للقاعة 1'], [/^CH-/, 'Hall 2 east wall', 'الجدار الشرقي للقاعة 2'],
    [/^FAN-.*-(0\d|10)$/, 'Hall 1 roof', 'سطح القاعة 1'], [/^FAN-/, 'Hall 2 roof', 'سطح القاعة 2'], [/^GEN-/, 'Generator yard', 'ساحة المولدات'],
    [/^(UPS-1|PDU-H1)/, 'Electrical room (assumed), Data Hall 1', 'غرفة كهرباء (مفترضة)، قاعة البيانات 1'],
    [/^(UPS-2|PDU-H2)/, 'Electrical room (assumed), Data Hall 2', 'غرفة كهرباء (مفترضة)، قاعة البيانات 2'],
    [/^(ATS|UTIL)/, 'Main switch room (not in the model)', 'غرفة المفاتيح الرئيسية (ليست في النموذج)'],
    [/^CHW-/, 'Chilled water loop', 'دائرة المياه المبردة'], [/^(ACU|BAR|MST|TL)-/, 'Site entrance', 'مدخل الموقع'] ];
  const zoneOf = r => { const z = ZONES.find(x => x[0].test(r.asset)), h = halls.find(x => x.id === r.hall); return z ? [z[1], z[2]] : h ? [h.en, h.ar] : ['', '']; };

  /* Maintenance: the open work orders of the CAFM (ago and due in minutes; an alarm's own order keeps the alarm's time), and the
     last 30 days of planned work, response times and closed orders. A fix checked after its order closed is in verified. */
  const ORDERS = [
    { id: 'WO-7310', asset: 'CH-DC-GF-03', type: 'cm', prio: 'P1', state: 'prog', ago: 29, target: 240, en: 'Chiller compressor trip: investigate and reset', ar: 'فصل ضاغط المبرد: التحقيق وإعادة الضبط' },
    { id: 'WO-7311', asset: 'RK-DC-H2-E16', type: 'cm', prio: 'P2', state: 'asgn', ago: 13, target: DAY, en: 'Row E airflow check after the chiller trip (blanking panels, floor grilles)', ar: 'فحص تدفق الهواء في الصف E بعد فصل المبرد (ألواح التغطية، شبكات الأرضية)' },
    { id: 'WO-7302', asset: 'FAN-DC-RF-07', type: 'cm', prio: 'P2', state: 'asgn', ago: 84, target: DAY, en: 'Roof fan motor overload: inspect and reset', ar: 'الحمل الزائد لمحرك مروحة السطح: الفحص وإعادة الضبط' },
    { id: 'WO-7288', asset: 'CH-DC-GF-05', type: 'pm', prio: 'P3', state: 'asgn', ago: 30 * 60, due: 4 * DAY, en: 'Condenser coil clean', ar: 'تنظيف ملف المكثف' },
    { id: 'PM-7295', asset: 'GEN-DC-GF-04', type: 'pm', prio: 'P2', state: 'asgn', ago: 3 * DAY, due: 6 * 60, en: 'Monthly generator test, 30 minutes at 30 percent load or more', ar: 'اختبار المولد الشهري، 30 دقيقة عند 30 بالمئة من الحمل أو أكثر' },
    { id: 'WO-7299', asset: 'PDU-H1E-B', type: 'pm', prio: 'P2', state: 'prog', ago: 108, due: 150, en: 'PDU breaker maintenance (maintenance window, B feed)', ar: 'صيانة قواطع وحدة توزيع الطاقة (نافذة صيانة، التغذية B)' },
    { id: 'WO-7276', asset: 'UPS-2B', type: 'cm', prio: 'P3', state: 'pend', ago: 30.5 * 60, due: 3 * DAY, en: 'UPS battery string 3 isolated after its resistance test: replace the blocks over the limit', ar: 'عُزلت سلسلة بطاريات UPS 3 بعد اختبار المقاومة: استبدال الكتل فوق الحد' } ];
  const orderAgo = o => { const r = RECORDS.find(x => x.wo && x.wo[0] === o.id); return r && r.woAgo || o.ago; };
  function upkeep(){
    const wos = ORDERS.map(o => ({ id: o.id, asset: o.asset, taskEn: o.en, taskAr: o.ar, type: o.type, prio: o.prio, state: o.state,
      openedH: +(orderAgo(o) / 60).toFixed(1), dueH: +((o.due != null ? o.due : o.target - orderAgo(o)) / 60).toFixed(1), closedH: null }));
    const pmBySystem = [
      { sysEn: 'Chillers and roof fans', sysAr: 'المبردات ومراوح السطح', done: 17, due: 17 }, { sysEn: 'Generators', sysAr: 'المولدات', done: 10, due: 10 },
      { sysEn: 'UPS and distribution', sysAr: 'UPS والتوزيع', done: 9, due: 9 }, { sysEn: 'Racks and white space', sysAr: 'الخزائن ومساحة الخوادم', done: 54, due: 56 } ];
    const sum = key => pmBySystem.reduce((n, r) => n + r[key], 0);
    return {
      maintenance: { demo: true, noteEn: 'demo data: the CAFM backlog, PM compliance and response times', wos, pmBySystem, slaMetPct: 94.1,
        response: { windowD: 30, byPrio: [
          { prio: 'critical', n: 4, ackMedMin: 3, ackP90Min: 3, recMedH: 4.5, recP90H: 6.4 }, { prio: 'high', n: 18, ackMedMin: 11, ackP90Min: 29, recMedH: 4.8, recP90H: 9.9 },
          { prio: 'medium', n: 41, ackMedMin: 33, ackP90Min: 56, recMedH: 13.9, recP90H: 32.5 } ] },
        health: { weights: [['alarms', 0.35], ['wos', 0.25], ['pm', 0.2], ['age', 0.2]], basisEn: 'Estimate: weighted contributors, each scored 0 to 100 from the last 90 days. Not a remaining life figure.', basisAr: 'تقدير: عوامل مرجحة، كل منها من 0 إلى 100 من آخر 90 يومًا. ليس رقمًا للعمر المتبقي.' } },
      pm: { open: wos.length, overdue: 0, oldestDays: 0, oldestAsset: null, oldestTaskEn: '', oldestTaskAr: '', dueWithin7: ORDERS.filter(o => o.type === 'pm').length, done: sum('done'), due: sum('due') },
      verified: [ { id: 'VF-DCX1', standIn: true, asset: 'CH-DC-GF-02', alarm: null, wo: 'WO-7241', rec: null, point: 'Chilled water leaving above set point', pointAr: 'المياه المبردة الخارجة فوق نقطة الضبط', unit: '°C',
        limit: 1.5, band: [0, 1], kwhPerUnitDay: 380, before: [1.32, 1.37, 1.47, 1.5, 1.52, 1.49, 1.33, 1.61, 1.57, 1.69, 1.82, 1.7, 1.78, 1.63], after: [0.29, 0.35, 0.35, 0.34, 0.31, 0.35, 0.32, 0.3, 0.36], cddBefore: 0.3, cddAfter: 0.22, fixedDaysAgo: 9, verifiedH: 15 } ]
    };
  }

  /* fresh records for one dashboard session: the dashboard changes them (acknowledge, shelve) */
  /* a rack's top inlet over the last hour, one reading a minute, oldest first: steady, up to the limit by the time its
     alarm was raised (two readings in a row above it), then on to the value it reads now */
  function inletHistory(nowC, raisedAgo, limitC){
    const base = limitC - 1;
    return Array.from({ length: 61 }, (_, i) => {
      const m = 60 - i, wobble = ((m * 7) % 5 - 2) * 0.1;
      if(!m) return nowC;
      if(m > raisedAgo + 6) return +(base + wobble).toFixed(1);
      if(m > raisedAgo + 1) return +(base + (limitC - 0.1 - base) * (raisedAgo + 6 - m) / 5).toFixed(1);
      if(m >= raisedAgo) return +(limitC + (m === raisedAgo ? 0.2 : 0.1)).toFixed(1);
      return +(m > raisedAgo - 6 ? limitC + 0.2 + (nowC - limitC - 0.2) * (raisedAgo - m) / 6 : nowC + wobble / 2).toFixed(1);
    });
  }
  function records(now){
    const iso = min => new Date(now - min * 60000).toISOString();
    const inlet = {};
    thermal.halls.forEach(h => h.rows.forEach(row => row.racks.forEach(k => { inlet[k.id] = k; })));
    const alarms = RECORDS.map(r => {
      /* a rack's value is the inlet reading its Thermal page shows */
      const value = r.limit && inlet[r.asset] ? [0, 1].map(() => inlet[r.asset].inletC.toFixed(1) + ' / ' + r.limit + ' °C') : r.value;
      const who = r.ackBy || 'Shift engineer';
      return Object.assign({
        id: 'dc-' + r.asset, asset: r.asset, sev: r.sev, fam: r.fam, sys: SYS[r.fam], cat: r.cat || 'sys', kind: r.kind,
        plainEn: r.en, plainAr: r.ar, techEn: r.en, techAr: r.ar, locEn: r.asset, locAr: r.asset, shortEn: r.shortEn, shortAr: r.shortAr,
        raisedAt: iso(r.ago), ack: r.ack ? { at: iso(r.ack), who } : null,
        lifecycle: [['Raised', '', true], ['Acknowledged', '', !!r.ack]],
        source: r.src, priorityNo: r.p, unitEn: r.unit && r.unit[0], unitAr: r.unit && r.unit[1], titleEn: r.title && r.title[0], titleAr: r.title && r.title[1],
        detailEn: r.detail && r.detail[0], detailAr: r.detail && r.detail[1], valueEn: value && value[0], valueAr: value && value[1],
        eventEn: r.event && r.event[0], eventAr: r.event && r.event[1]
      }, r.wo ? { wo: { id: r.wo[0], status: r.wo[1], openedAt: iso(r.woAgo) } } : null,
        r.silentFor ? { silentSince: iso(r.ago + r.silentFor) } : null,
        r.limit && inlet[r.asset] ? { inletLimitC: r.limit, inletHist: inletHistory(inlet[r.asset].inletC, r.ago, r.limit), histEnd: now } : null,
        r.causedBy ? { causedBy: r.causedBy } : null,
        r.shelvedFor ? { shelved: { from: now - r.ago * 60000, until: now + r.shelvedFor * 60000, reasonEn: r.why && r.why[0], reasonAr: r.why && r.why[1] } } : null);
    });
    const listed = new Set(RECORDS.concat(work).map(r => r.asset));
    const chain = power.nodes.filter(n => n.type && !listed.has(n.id)).map(n => ({ asset: n.id, type: n.type, level: n.level || 'ground', fam: 'power' }))
      .concat(power.gens.units.map(u => ({ asset: u.id, type: 'gen', level: 'ground', fam: 'power' })));
    const racks = [].concat(...thermal.halls.map(h => [].concat(...h.rows.map(row => row.racks.map(k => ({ asset: k.id, type: 'rack', level: LEVEL_HALL, fam: 'it', hall: h.hall, inletC: k.inletC }))))))
      .filter(k => !listed.has(k.asset));
    const have = new Set([].concat(RECORDS, work, chain).map(r => r.asset));
    const assets = RECORDS.concat(work, chain, racks, REGISTER.filter(r => !have.has(r.asset))).map(r => {
      const own = alarms.filter(a => a.asset === r.asset), orders = ORDERS.filter(o => o.asset === r.asset), zone = zoneOf(r);
      return { id: r.asset, kind: r.type, sys: r.fam === 'site' ? '' : r.fam || 'power', hall: r.hall || null, st: own.some(a => !a.shelved) ? 'alarm' : 'ok',
        alarms: own.map(a => a.id), typeEn: TYPE[r.type][0], typeAr: TYPE[r.type][1],
        level: LEVEL[r.level][0], levelAr: LEVEL[r.level][1], floor: r.level === 'roof' ? 'RF' : 'GF', zone: zone[0], zoneAr: zone[1],
        wos: orders.length, wost: orders.length ? orders[0].state : null, tags: [], activity: [],
        params: inlet[r.asset] ? [['Top inlet', 'DCIM', inlet[r.asset].stale ? 'not reporting' : inlet[r.asset].inletC.toFixed(1) + ' °C']] : [] };
    });
    return { alarms, assets };
  }

  /* the power chain, left to right: sources, transfer, UPS, PDU, halls. col: the column; kW figures at this minute.
     A link is energised unless it says standby (ready, not carrying load) or off (de energised, in a window). */
  const power = {
    /* what each kind of unit is, for its card ({f} the feed, {hall} the hall) */
    about: {
      util: { en: 'Utility incomer (sensor point, not a model element)', ar: 'مدخل الشبكة العامة (نقطة استشعار، ليست عنصرًا في النموذج)' },
      ats: { en: 'Transfer switch, feed {f} (sensor point, not a model element)', ar: 'مفتاح التحويل، التغذية {f} (نقطة استشعار، ليست عنصرًا في النموذج)' },
      board: { en: 'Transfer switch of the mechanical board (assumed)', ar: 'مفتاح تحويل لوحة الميكانيكا (مفترض)' },
      ups: { en: 'UPS system, feed {f} (assumed)', ar: 'نظام UPS، التغذية {f} (مفترض)' },
      pdu: { en: 'PDU for {hall}, feed {f} (assumed)', ar: 'وحدة توزيع الطاقة ل{hall}، التغذية {f} (مفترض)' },
      gen: { en: 'Standby generator (assumed)', ar: 'مولد احتياطي (مفترض)' }
    },
    gens: { id: 'GEN', total: 12, ready: 12, spare: 2,
      /* one set's continuous rating and the design facility load (both assumed), the facility load the fuel hours are
         read against, a base tank and the burn per kWh (assumed) */
      ratingKw: 650, designKw: 6200, loadKw: 3444, tankL: 2000, burnLPerKwh: 0.27,
      /* the monthly test the site holds its sets to, how often it is due, and how often the readings arrive */
      test: { minutes: 30, loadPct: 30, everyDays: 30 },
      read: { ctrlS: 13, ekoS: 60, bmsMin: 5 },
      lowLoad: { asset: 'GEN-DC-GF-09', hours: 1.6, days: 90 },
      /* each set: fuel percent and litres, run hours, its last monthly test (hours before the dashboard opened, minutes,
         percent load) and days since its last load bank test. The fourth is due again in six hours */
      units: [[88, 1769, 269.4, 18 * 24, 38, 33, 164], [90, 1798, 304.4, 11 * 24, 39, 36, 319], [76, 1520, 332.4, 10 * 24, 31, 33, 44],
        [80, 1592, 251.4, 30 * 24 - 6, 33, 33, 199], [84, 1684, 404.4, 21 * 24, 37, 36, 168], [77, 1547, 150.4, 9 * 24, 32, 43, 131],
        [87, 1732, 147.4, 26 * 24, 36, 45, 47], [75, 1495, 301.4, 4 * 24, 30, 45, 202], [87, 1746, 176.4, 17 * 24, 38, 24, 195],
        [85, 1709, 333.4, 18 * 24, 34, 43, 283], [77, 1541, 187.4, 13 * 24, 36, 43, 292], [87, 1749, 232.4, 3 * 24, 38, 33, 189]]
        .map(([fuelPct, fuelL, runH, testAgoH, testMin, testPct, bankAgoDays], i) =>
          ({ id: 'GEN-DC-GF-' + String(i + 1).padStart(2, '0'), fuelPct, fuelL, runH, testAgoH, testMin, testPct, bankAgoDays })),
      notes: [ { asset: 'GEN-DC-GF-04', en: 'test due in 6 h', ar: 'اختبار مستحق خلال 6 ساعات' },
        { asset: 'GEN-DC-GF-09', en: 'low load in tests', ar: 'حمل منخفض في الاختبارات' } ] },
    /* the UPS rating (kW) and the maker's discharge table the battery minutes are read from: kW per string at the UPS output against
       minutes to the end voltage, the strings in service for a UPS with no `strings`, and the test health of the batteries (all test
       values for the demo, not a maker's figures) */
    upsCapKw: 2200,
    battery: { table: [[100, 60], [150, 40], [200, 30], [300, 18], [450, 10], [600, 6]], health: 0.95, strings: 5 },
    nodes: [
      { id: 'GEN', col: 0, kind: 'gens' },
      { id: 'UTIL-01', col: 0, type: 'util', kw: 3454, capKw: 6500 },
      { id: 'ATS-A', col: 1, type: 'ats', feed: 'A', kwIn: 1552 },
      { id: 'ATS-M', col: 1, type: 'board', kind: 'board', kw: 906 },
      { id: 'ATS-B', col: 1, type: 'ats', feed: 'B', kwIn: 995 },
      { id: 'UPS-1A', col: 2, type: 'ups', feed: 'A', kw: 805, pct: 37, batteryMin: 27 },
      { id: 'UPS-2A', col: 2, type: 'ups', feed: 'A', kw: 672, pct: 31, batteryMin: 32 },
      { id: 'UPS-1B', col: 2, type: 'ups', feed: 'B', kw: 262, pct: 12, batteryMin: 83 },
      { id: 'UPS-2B', col: 2, type: 'ups', feed: 'B', kw: 672, pct: 31, batteryMin: 25, strings: [4, 5] },
      { id: 'PDU-H1W-A', col: 3, type: 'pdu', level: 'hall', feed: 'A', kw: 262, pct: 24, hall: 'H1W' },
      { id: 'PDU-H1E-A', col: 3, type: 'pdu', level: 'hall', feed: 'A', kw: 544, pct: 49, hall: 'H1E' },
      { id: 'PDU-H2W-A', col: 3, type: 'pdu', level: 'hall', feed: 'A', kw: 293, pct: 27, hall: 'H2W' },
      { id: 'PDU-H2E-A', col: 3, type: 'pdu', level: 'hall', feed: 'A', kw: 379, pct: 34, hall: 'H2E' },
      { id: 'PDU-H1W-B', col: 3, type: 'pdu', level: 'hall', feed: 'B', kw: 262, pct: 24, hall: 'H1W' },
      { id: 'PDU-H1E-B', col: 3, type: 'pdu', level: 'hall', feed: 'B', hall: 'H1E' },
      { id: 'PDU-H2W-B', col: 3, type: 'pdu', level: 'hall', feed: 'B', kw: 293, pct: 27, hall: 'H2W' },
      { id: 'PDU-H2E-B', col: 3, type: 'pdu', level: 'hall', feed: 'B', kw: 379, pct: 34, hall: 'H2E' },
      ...halls.map(h => ({ id: 'hall:' + h.id, col: 4, kind: 'hall', hall: h.id }))
    ],
    links: [
      ['UTIL-01', 'ATS-A'], ['UTIL-01', 'ATS-M'], ['UTIL-01', 'ATS-B'],
      ['GEN', 'ATS-A', 'standby'], ['GEN', 'ATS-M', 'standby'], ['GEN', 'ATS-B', 'standby'],
      ['ATS-A', 'UPS-1A'], ['ATS-A', 'UPS-2A'], ['ATS-B', 'UPS-1B'], ['ATS-B', 'UPS-2B'],
      ['UPS-1A', 'PDU-H1W-A'], ['UPS-1A', 'PDU-H1E-A'], ['UPS-2A', 'PDU-H2W-A'], ['UPS-2A', 'PDU-H2E-A'],
      ['UPS-1B', 'PDU-H1W-B'], ['UPS-1B', 'PDU-H1E-B', 'off'], ['UPS-2B', 'PDU-H2W-B'], ['UPS-2B', 'PDU-H2E-B'],
      ['PDU-H1W-A', 'hall:H1W'], ['PDU-H1W-B', 'hall:H1W'], ['PDU-H1E-A', 'hall:H1E'], ['PDU-H1E-B', 'hall:H1E', 'off'],
      ['PDU-H2W-A', 'hall:H2W'], ['PDU-H2W-B', 'hall:H2W'], ['PDU-H2E-A', 'hall:H2E'], ['PDU-H2E-B', 'hall:H2E']
    ],
    /* the single line's own elements, none of them read from the site (assumed), and the battery's three stages */
    single: { mvKv: 11, lvV: 400, mvBreakerEn: 'MV incoming breaker', mvBreakerAr: 'قاطع دخل الجهد المتوسط', tx: ['TX-A', 'TX-B'],
      incomersEn: ['LV incomer A', 'LV incomer B'], incomersAr: ['قاطع دخل الجهد المنخفض A', 'قاطع دخل الجهد المنخفض B'],
      coupler: 'BC-LV', genBreaker: 'CB-GEN' },
    /* power events of the last 24 h, from the device logs. agoMin: the first step, minutes before the present ten minutes. Each step: seconds
       after the first (at), seconds to FIN (fin), the device that logged it, and the source of path A, path B and the
       mechanical board (util, batt, genBatt, gen, none). sec: the first step's second within its minute. */
    events: [ { id: 'EV-1', agoMin: 168, sec: 4, asset: 'UTIL-01',
      /* the alarms the event raised, all cleared since: at and to in seconds after its first step */
      cleared: [
        { type: 'util', sev: 'high', assets: ['UTIL-01'], at: 0, to: 146 },
        { type: 'battery', sev: 'high', assets: ['UPS-1A', 'UPS-1B', 'UPS-2A', 'UPS-2B'], at: 0, to: 30 },
        { type: 'ats', sev: 'medium', assets: ['ATS-A', 'ATS-B', 'ATS-M'], at: 10, to: 746, noteEn: 'ATS-M inferred from ATS-A and ATS-B', noteAr: 'ATS-M مستنتج من ATS-A وATS-B' },
        { type: 'gen', sev: 'medium', assets: ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(n => 'GEN-DC-GF-' + n), at: 8, to: 1346 }
      ],
      steps: [
      { key: 'lost', at: 0, fin: 2, by: 'ats', devices: 'UTIL-01', paths: ['batt', 'batt', 'none'],
        en: 'Utility lost at UTIL-01 (undervoltage)', ar: 'انقطاع المرافق عند UTIL-01 (انخفاض الجهد)',
        srcEn: 'The time the transfer switch saw the utility undervoltage.', srcAr: 'الوقت الذي رصد فيه مفتاح التحويل انخفاض جهد المرافق.' },
      { key: 'onBattery', at: 0, fin: 2, by: 'ups', devices: 'UPS-1A, UPS-1B, UPS-2A, UPS-2B', paths: ['batt', 'batt', 'none'],
        en: 'UPS-1A, 1B, 2A, 2B on battery', ar: 'UPS-1A و1B و2A و2B على البطارية',
        srcEn: 'IEC 62040-3: double conversion, no output transfer time on mains loss; the UPS data sheet governs.', srcAr: 'IEC 62040-3: تحويل مزدوج، لا زمن تحويل للخرج عند فقد الشبكة؛ ورقة بيانات UPS هي المرجع.' },
      { key: 'startSignal', at: 1, fin: 2, by: 'ats', devices: 'ATS-A, ATS-B, ATS-M (ATS-M inferred from ATS-A and ATS-B)', devicesAr: 'ATS-A وATS-B وATS-M (ATS-M مستنتج من ATS-A وATS-B)', paths: ['batt', 'batt', 'none'],
        en: 'Engine start signal: ATS-A, ATS-B, ATS-M start contacts to the paralleling controller', ar: 'إشارة تشغيل المحركات: ملامسات التشغيل في ATS-A وATS-B وATS-M إلى وحدة التزامن',
        srcEn: 'NFPA 110 A.6.2.5: a nominal 1 s delay, as set here. Source: the ATS-A and ATS-B controllers.', srcAr: 'NFPA 110 A.6.2.5: تأخير اسمي 1 ث كما هو مضبوط هنا. المصدر: وحدتا تحكم ATS-A وATS-B.' },
      { key: 'genReady', at: 8, fin: 8, by: 'gen', devices: 'GEN-DC-GF-01 … 12', paths: ['batt', 'batt', 'none'],
        en: 'Generator bus ready: one set closed to the dead bus, the others synchronised after it', ar: 'قضيب المولدات جاهز: مولد واحد أغلق على القضيب الميت، ثم تزامنت البقية بعده',
        srcEn: 'The paralleling controller closes the set ready soonest onto the dead bus; the others synchronise after it (assumed sequence).', srcAr: 'تغلق وحدة التزامن المولد الأسرع جاهزية على القضيب الميت؛ وتتزامن البقية بعده (تسلسل مفترض).' },
      { key: 'transfer', at: 10, fin: 2, by: 'ats', devices: 'ATS-A, ATS-B, ATS-M (ATS-M inferred from ATS-A and ATS-B)', devicesAr: 'ATS-A وATS-B وATS-M (ATS-M مستنتج من ATS-A وATS-B)', paths: ['genBatt', 'genBatt', 'gen'],
        en: 'ATS-A, ATS-B, ATS-M transferred to the generators (open transition)', ar: 'تحويل ATS-A وATS-B وATS-M إلى المولدات (تحويل مفتوح)',
        srcEn: 'NFPA 110 Type 10: 10 seconds to restore power at the transfer switch load terminals. Open transition: the mechanical loads were off from the loss until the transfer.', srcAr: 'NFPA 110 النوع 10: عشر ثوان لاستعادة الطاقة عند أطراف حمل مفتاح التحويل. تحويل مفتوح: الأحمال الميكانيكية كانت مفصولة من الانقطاع حتى التحويل.' },
      { key: 'stable', at: 14, fin: 2, by: 'ats', devices: 'ATS-A, ATS-B, ATS-M (ATS-M inferred from ATS-A and ATS-B)', devicesAr: 'ATS-A وATS-B وATS-M (ATS-M مستنتج من ATS-A وATS-B)', paths: ['genBatt', 'genBatt', 'gen'],
        en: 'Generators accepted the load (from the transfer switch state)', ar: 'المولدات قبلت الحمل (من حالة مفتاح التحويل)',
        srcEn: 'Read from the transfer switch state; the frequency and voltage recovery needs a power quality meter (not on this site).', srcAr: 'مقروءة من حالة مفتاح التحويل؛ استعادة التردد والجهد تحتاج عداد جودة طاقة (غير موجود في هذا الموقع).' },
      { key: 'upsMains', at: 30, fin: 2, by: 'ups', devices: 'UPS-1A, UPS-1B, UPS-2A, UPS-2B', paths: ['gen', 'gen', 'gen'],
        en: 'UPS no longer on battery, rectifier walk in complete', ar: 'UPS لم تعد على البطارية، اكتمل التحميل التدريجي للمقوم',
        srcEn: 'Rectifier walk in: 15 to 20 s to full input current.', srcAr: 'التحميل التدريجي للمقوم: من 15 إلى 20 ث حتى تيار الدخل الكامل.' },
      { key: 'utilBack', at: 146, fin: 2, by: 'ats', devices: 'UTIL-01', paths: ['gen', 'gen', 'gen'],
        en: 'Utility returns at UTIL-01', ar: 'عودة المرافق عند UTIL-01',
        srcEn: 'Pickup at about 95 percent of nominal voltage.', srcAr: 'الالتقاط عند نحو 95 بالمئة من الجهد الاسمي.' },
      { key: 'retransfer', at: 746, fin: 2, by: 'ats', devices: 'ATS-A, ATS-B, ATS-M (ATS-M inferred from ATS-A and ATS-B)', devicesAr: 'ATS-A وATS-B وATS-M (ATS-M مستنتج من ATS-A وATS-B)', paths: ['util', 'util', 'util'],
        en: 'Retransfer to the utility (closed transition, utility permission assumed)', ar: 'إعادة التحويل إلى المرافق (تحويل مغلق، بإذن المرافق المفترض)',
        srcEn: 'Retransfer and cool down are site settings, 10 min each here.', srcAr: 'إعادة التحويل والتبريد إعدادات للموقع، 10 دقائق لكل منهما هنا.' },
      { key: 'stopped', at: 1346, fin: 9, by: 'gen', devices: 'GEN-DC-GF-01 … 12', paths: ['util', 'util', 'util'],
        en: 'Generators cool down complete, stopped', ar: 'اكتمل تبريد المولدات وتوقفت',
        srcEn: 'Cool down 10 min as set here (NFPA 110 6.2.10: at least 5 min unloaded).', srcAr: 'تبريد 10 دقائق كما هو مضبوط هنا (NFPA 110 6.2.10: 5 دقائق على الأقل دون حمل).' }
    ] } ]
  };

  /* rack inlets (top sensor): three rows of 30 racks a hall. The normal racks take a fixed spread inside the hall's
     range; the racks the demo story needs are set by name. rose: up more than 5 K in 15 min. */
  const RACKS_PER_ROW = 30;
  const thermalHalls = [
    { hall: 'H1W', prefix: 'RK-DC-H1-', rows: ['A', 'B', 'C'], lowC: 20.0, spanC: 2.0, supplyC: 18.4 },
    { hall: 'H1E', prefix: 'RK-DC-H1-', rows: ['D', 'E', 'F'], lowC: 20.1, spanC: 2.0, supplyC: 18.6 },
    { hall: 'H2W', prefix: 'RK-DC-H2-', rows: ['A', 'B', 'C'], lowC: 20.6, spanC: 1.6, supplyC: 18.5 },
    { hall: 'H2E', prefix: 'RK-DC-H2-', rows: ['D', 'E', 'F'], lowC: 23.2, spanC: 1.8, supplyC: 21.8,
      noteEn: 'Why cooling bound: after the chiller trip this hall, with the least margin, takes warmer supply air (SA-H2E above its limit) and its densest row, E, crosses 27 °C. The plant kept its capacity; the mechanism is modelled (assumed). Headroom reads 0 by rule until the alarm clears.',
      noteAr: 'سبب تقييد التبريد: بعد فصل المبرد تتلقى هذه القاعة، وهي الأقل هامشا، هواء إمداد أدفأ (SA-H2E فوق حده) ويتجاوز صفها الأكثر كثافة، E، 27 °م. حافظت المحطة على سعتها؛ والآلية نموذجية (مفترضة). يقرأ الهامش 0 بحكم القاعدة حتى يزول الإنذار.' }
  ];
  const SET = { 'RK-DC-H1-C01': 22.6, 'RK-DC-H1-D01': 22.8, 'RK-DC-H2-C01': 22.4,
    'RK-DC-H2-E09': 27.5, 'RK-DC-H2-E10': 28.6, 'RK-DC-H2-E11': 29.3, 'RK-DC-H2-E12': 29.6, 'RK-DC-H2-E13': 28.9, 'RK-DC-H2-E14': 30.5,
    'RK-DC-H2-E15': 31.1, 'RK-DC-H2-E16': 30.7, 'RK-DC-H2-E17': 29.5, 'RK-DC-H2-E18': 30.9, 'RK-DC-H2-E19': 30.0, 'RK-DC-H2-E20': 29.4,
    'RK-DC-H2-E21': 28.9, 'RK-DC-H2-E22': 28.7, 'RK-DC-H2-E23': 27.3 };
  /* the racks that carry an alarm: middle and bottom inlet and rear outlet, °C */
  const READ = {
    'RK-DC-H2-E09': [25.6, 23.1, 38.7],
    'RK-DC-H2-E10': [26.0, 23.2, 41.3],
    'RK-DC-H2-E11': [26.5, 23.4, 39.9],
    'RK-DC-H2-E12': [26.7, 23.5, 41.0],
    'RK-DC-H2-E13': [26.4, 23.4, 38.4],
    'RK-DC-H2-E14': [27.2, 23.6, 40.2],
    'RK-DC-H2-E15': [27.8, 23.6, 44.5],
    'RK-DC-H2-E16': [27.5, 23.5, 41.2],
    'RK-DC-H2-E17': [26.7, 23.5, 40.0],
    'RK-DC-H2-E18': [27.6, 23.5, 41.2],
    'RK-DC-H2-E19': [27.1, 23.5, 38.8],
    'RK-DC-H2-E20': [26.6, 23.4, 38.3],
    'RK-DC-H2-E21': [26.2, 23.4, 37.3],
    'RK-DC-H2-E22': [26.2, 23.3, 40.6],
    'RK-DC-H2-E23': [25.3, 23.1, 38.3],
    'RK-DC-H1-B10': [19.9, 19.4, 28.4],
    'RK-DC-H2-B12': [20.8, 20.3, 27.8] };
  /* power strips A and B where they do not share the load evenly, kW */
  const STRIPS = { 'RK-DC-H1-B10': [1.6, 5.8] };
  /* the work orders each of them has had: number, c corrective or p planned, raised and closed in minutes before now */
  const RACK_WOS = {
    'RK-DC-H1-B10': 'PM-3414 p 160639 143186, PM-3413 p 419839 404192',
    'RK-DC-H2-B12': 'PM-3819 p 103463 88536, WO-4055 c 246620 245065, PM-3818 p 362663 348153',
    'RK-DC-H2-E09': 'WO-4142 c 167353 165412, PM-4011 p 240621 224017, WO-4240 c 352294 344551, PM-4010 p 499821 484562',
    'RK-DC-H2-E10': 'PM-4013 p 265071 248344, PM-4012 p 524271 507144',
    'RK-DC-H2-E11': 'WO-4049 c 110415 105613, PM-4015 p 278888 264338, WO-4117 c 389749 387664, WO-4159 c 529099 486759',
    'RK-DC-H2-E12': 'PM-4017 p 158846 141535, PM-4016 p 418046 403115',
    'RK-DC-H2-E13': 'PM-4019 p 154958 137712, PM-4018 p 414158 396647, WO-4102 c 415414 414525',
    'RK-DC-H2-E14': 'PM-4021 p 268252 250069, PM-4020 p 527452 509862',
    'RK-DC-H2-E15': 'WO-4131 c 20514 18475, PM-4024 p 44564 29632, PM-4023 p 303764 286168, WO-4217 c 305489 304374',
    'RK-DC-H2-E16': 'PM-4026 p 245976 230739, WO-4276 c 493491 488124, PM-4025 p 505176 487274',
    'RK-DC-H2-E17': 'PM-4028 p 262642 244098, PM-4027 p 521842 503877',
    'RK-DC-H2-E18': 'PM-4030 p 252734 235068, PM-4029 p 511934 495866',
    'RK-DC-H2-E19': 'PM-4033 p 56093 40182, PM-4032 p 315293 297213, PM-4031 p 574493 559898',
    'RK-DC-H2-E20': 'PM-4035 p 86730 71977, WO-4193 c 299709 299557, PM-4034 p 345930 329284',
    'RK-DC-H2-E21': 'PM-4037 p 233909 216942, PM-4036 p 493109 475490',
    'RK-DC-H2-E22': 'PM-4039 p 225626 210000, PM-4038 p 484826 467039',
    'RK-DC-H2-E23': 'PM-4041 p 97459 79567, WO-4161 c 104894 102971, PM-4040 p 356659 338911, WO-4091 c 462758 462532' };
  /* what is in a rack by position: lowest unit, height, kind. One table, and the units a DCIM change has filled since */
  const CONTENTS = [[1, 1, 'blank'], [2, 1, 'blank'], ...Array.from({ length: 16 }, (_, i) => [3 + i * 2, 2, 'server']),
    ...[35, 36, 37, 38, 39].map(u => [u, 1, 'blank']), [40, 1, 'cable'], [41, 1, 'switch'], [42, 1, 'patch']];
  const FITTED = { 'RK-DC-H2-E15': [[35, 2, 'server']] };
  const ROSE = ['RK-DC-H2-E14', 'RK-DC-H2-E15', 'RK-DC-H2-E16', 'RK-DC-H2-E18', 'RK-DC-H2-E19'];
  const STALE = ['RK-DC-H2-B12'];
  /* the largest 15 min rise in the last hour, K: the five that rose over 5 K, the other racks on an alarm, and the warm hall's row E and D */
  const RISE = { 'RK-DC-H2-E14': 5.3, 'RK-DC-H2-E15': 5.1, 'RK-DC-H2-E16': 5.2, 'RK-DC-H2-E18': 5.6, 'RK-DC-H2-E19': 5.4 };
  const riseOf = (id, hall) => RISE[id] != null ? RISE[id] : SET[id] != null ? 3.1 : hall === 'H2E' ? 2.0 : 0;
  /* minutes since the sensor last reported, for the rack whose reading is stale */
  const STALE_MIN = { 'RK-DC-H2-B12': 24 };
  /* rack power (strip A plus strip B, kW): a fixed spread that adds up to the hall's IT load */
  const share = (i, r) => 0.7 + ((i * 29 + r * 7) % 25) / 25 * 0.6;
  /* a rack that has a rear outlet reading draws about 0.92 kW a kelvin of its inlet to outlet rise; the rest of the hall's IT load is
     shared over the other racks by the fixed spread */
  const inletOf = (h, row, i, r) => { const id = h.prefix + row + String(i + 1).padStart(2, '0'); return SET[id] != null ? SET[id] : +(h.lowC + ((i * 37 + r * 11) % 20) / 20 * h.spanC).toFixed(1); };
  const heatKw = (h, row, i, r) => { const id = h.prefix + row + String(i + 1).padStart(2, '0'); return READ[id] && !STRIPS[id] ? +((READ[id][2] - inletOf(h, row, i, r)) * 0.92).toFixed(1) : null; };
  const thermal = {
    supplyLimitC: 21.0, chillers: { running: 4, total: 6 },
    halls: thermalHalls.map(h => {
      const itKw = halls.find(x => x.id === h.hall).itKw;
      let fixed = 0, spread = 0;
      h.rows.forEach((row, r) => Array.from({ length: RACKS_PER_ROW }, (_, i) => { const f = heatKw(h, row, i, r); if(f != null) fixed += f; else spread += share(i, r); }));
      return { hall: h.hall, supplyC: h.supplyC, noteEn: h.noteEn, noteAr: h.noteAr,
        rows: h.rows.map((row, r) => ({ id: row, racks: Array.from({ length: RACKS_PER_ROW }, (_, i) => {
          const id = h.prefix + row + String(i + 1).padStart(2, '0');
          const inletC = inletOf(h, row, i, r);
          const f = heatKw(h, row, i, r);
          const kw = f != null ? f : +((itKw - fixed) * share(i, r) / spread).toFixed(1);
          const read = READ[id] && { midC: READ[id][0], botC: READ[id][1], outC: READ[id][2] };
          const strips = STRIPS[id] && { strips: STRIPS[id], kw: +(STRIPS[id][0] + STRIPS[id][1]).toFixed(1) };
          /* the rear outlet: read on the racks that carry an alarm, the inlet plus the rack's heat on the others (about 1 K a kW) */
          const outC = read ? read.outC : +(inletC + kw).toFixed(1);
          /* middle and bottom: the sensors read cooler down the rack, towards the hall's supply air */
          const levels = STALE.includes(id) ? null : { midC: +(inletC - 0.35 * (inletC - h.supplyC)).toFixed(1), botC: +(inletC - 0.78 * (inletC - h.supplyC)).toFixed(1) };
          return Object.assign({ id, inletC, kw, outC, riseK: riseOf(id, h.hall) }, levels, read, strips, ROSE.includes(id) ? { rose: true } : null,
            STALE.includes(id) ? { stale: true, staleMin: STALE_MIN[id] } : null);
        }) })) };
    })
  };

  /* the airflow model of Data Hall 2 East: a stored run of what the readings give (the base run) and a stored run with row E at 8 kW
     a rack. The figures are a sample made here from the measured inlets: the model reads warm over the middle of each row, as a
     coarse model with assumed units does. modelled top and bottom inlet, °C. A run does not change when the dashboard is opened. */
  const cfd = (function(){
    const hall = thermal.halls.find(h => h.hall === 'H2E'), AMP = { D: 8.5, E: 11.5, F: 9.5 }, racks = {}, scn = {};
    hall.rows.forEach(row => {
      const bump = row.racks.map((k, i) => Math.pow(Math.sin(Math.PI * (i + 0.5) / row.racks.length), 1.3));
      row.racks.forEach((k, i) => {
        const wobble = ((i * 53 + row.id.charCodeAt(0) * 7) % 11 - 5) / 10;
        const top = +(k.inletC + 2.2 + AMP[row.id] * bump[i] + wobble * 0.8).toFixed(1);
        racks[k.id] = { top, bot: +(top - 3.3 - 4 * bump[i]).toFixed(1) };
      });
      if(row.id !== 'E') return;
      /* row E at 8 kW a rack: the hottest rack falls 1.9 K and the row 1.5 K on the mean, the most where the model reads warmest */
      const tops = row.racks.map(k => racks[k.id].top), hot = tops.indexOf(Math.max(...tops)), m = bump.reduce((a, v) => a + v, 0) / bump.length;
      const b = 0.4 / (bump[hot] - m), a = 1.5 - b * m;
      row.racks.forEach((k, i) => { scn[k.id] = +(racks[k.id].top - (a + b * bump[i])).toFixed(1); });
    });
    return { model: 'v1', units: 4, withinK: 3, calibratedShare: 0.8, hall: 'H2E', racks, scn,
      runs: { base: { run: '8 min 47 s', closure: 99.8 }, row: { run: '9 min 23 s', closure: 99.0, kw: 8.0, row: 'E' } } };
  })();

  /* power quality: the events the EPMS power quality meters of eight feeds logged in the last 24 h, and their ten minute
     voltage and current THD. agoS: seconds before the present ten minutes. type: sag, swell, int (interruption), tra (transient).
     mag: residual (sag, interruption) or peak (swell) voltage, percent of nominal. onset uv: began as an undervoltage.
     thd: 144 values a feed, oldest first; value k ends (143 - k) x 600 s before the present ten minutes; null: no value. */
  const pq = {
    nominal: { v: 400, hz: 50 }, sourceEn: 'EPMS power quality meter (demo)', sourceAr: 'عداد جودة الطاقة في EPMS (تجريبي)',
    refs: { vThd: 8, iTdd: 5 },
    feeds: [
      { id: 'UTIL-01', kind: 'incomer', en: 'Utility incomer', ar: 'مدخل الشبكة العامة' },
      { id: 'ATS-A', kind: 'ats', en: 'Transfer switch A (IT path A)', ar: 'مفتاح التحويل A (مسار تقنية المعلومات A)' },
      { id: 'ATS-B', kind: 'ats', en: 'Transfer switch B (IT path B)', ar: 'مفتاح التحويل B (مسار تقنية المعلومات B)' },
      { id: 'ATS-M', kind: 'ats', en: 'Transfer switch M (mechanical board)', ar: 'مفتاح التحويل M (اللوحة الميكانيكية)' },
      { id: 'UPS-1A', kind: 'ups', en: 'UPS-1A input', ar: 'مدخل UPS-1A' },
      { id: 'UPS-1B', kind: 'ups', en: 'UPS-1B input', ar: 'مدخل UPS-1B' },
      { id: 'UPS-2A', kind: 'ups', en: 'UPS-2A input', ar: 'مدخل UPS-2A' },
      { id: 'UPS-2B', kind: 'ups', en: 'UPS-2B input', ar: 'مدخل UPS-2B' }
    ],
    events: [
      { id: 'pq-m1', feed: 'ATS-M', agoS: 75287.6, durS: 0.09, type: 'sag', mag: 88, ph: 'L1 L2 L3' },
      { id: 'pq-a1', feed: 'UTIL-01', agoS: 63438.7, durS: 0.14, type: 'sag', mag: 78, ph: 'L1 L2' },
      { id: 'pq-a2', feed: 'ATS-A', agoS: 63438.696, durS: 0.14, type: 'sag', mag: 78, ph: 'L1 L2' },
      { id: 'pq-a4', feed: 'ATS-M', agoS: 63438.695, durS: 0.15, type: 'sag', mag: 77, ph: 'L1 L2' },
      { id: 'pq-a3', feed: 'ATS-B', agoS: 63438.694, durS: 0.14, type: 'sag', mag: 79, ph: 'L1 L2' },
      { id: 'pq-a5', feed: 'UPS-1A', agoS: 63438.688, durS: 0.14, type: 'sag', mag: 79, ph: 'L1 L2' },
      { id: 'pq-a6', feed: 'UPS-1B', agoS: 63438.682, durS: 0.14, type: 'sag', mag: 79, ph: 'L1 L2' },
      { id: 'pq-a7', feed: 'UPS-2A', agoS: 63438.679, durS: 0.14, type: 'sag', mag: 80, ph: 'L1 L2' },
      { id: 'pq-a8', feed: 'UPS-2B', agoS: 63438.673, durS: 0.14, type: 'sag', mag: 79, ph: 'L1 L2' },
      { id: 'pq-m2', feed: 'ATS-M', agoS: 58796.9, durS: 0.08, type: 'sag', mag: 89, ph: 'L1 L2 L3' },
      { id: 'pq-s1', feed: 'UPS-2A', agoS: 47201.4, durS: 0.04, type: 'swell', mag: 113, ph: 'L3' },
      { id: 'pq-m3', feed: 'ATS-M', agoS: 42308.3, durS: 0.1, type: 'sag', mag: 88, ph: 'L1 L2 L3' },
      { id: 'pq-m4', feed: 'ATS-M', agoS: 26912.8, durS: 0.09, type: 'sag', mag: 88, ph: 'L1 L2 L3' },
      { id: 'pq-b1', feed: 'ATS-B', agoS: 22722.8, durS: 0.45, type: 'sag', mag: 72, ph: 'L1' },
      { id: 'pq-b2', feed: 'UPS-1B', agoS: 22722.791, durS: 0.45, type: 'sag', mag: 73, ph: 'L1' },
      { id: 'pq-b3', feed: 'UPS-2B', agoS: 22722.786, durS: 0.45, type: 'sag', mag: 73, ph: 'L1' },
      { id: 'pq-u1', feed: 'UPS-1B', agoS: 15110.6, durS: 0.03, type: 'sag', mag: 84, ph: 'L2' },
      { id: 'pq-d1', feed: 'UTIL-01', agoS: 10076, durS: 146, type: 'int', mag: 0, ph: 'L1 L2 L3', onset: 'uv' },
      { id: 'pq-d2', feed: 'ATS-A', agoS: 10076, durS: 10, type: 'int', mag: 0, ph: 'L1 L2 L3', onset: 'uv' },
      { id: 'pq-d3', feed: 'ATS-B', agoS: 10076, durS: 10, type: 'int', mag: 0, ph: 'L1 L2 L3', onset: 'uv' },
      { id: 'pq-d4', feed: 'ATS-M', agoS: 10076, durS: 10, type: 'int', mag: 0, ph: 'L1 L2 L3', onset: 'uv' },
      { id: 'pq-d5', feed: 'UPS-1A', agoS: 10076, durS: 10, type: 'int', mag: 0, ph: 'L1 L2 L3', onset: 'uv' },
      { id: 'pq-d6', feed: 'UPS-1B', agoS: 10076, durS: 10, type: 'int', mag: 0, ph: 'L1 L2 L3', onset: 'uv' },
      { id: 'pq-d7', feed: 'UPS-2A', agoS: 10076, durS: 10, type: 'int', mag: 0, ph: 'L1 L2 L3', onset: 'uv' },
      { id: 'pq-d8', feed: 'UPS-2B', agoS: 10076, durS: 10, type: 'int', mag: 0, ph: 'L1 L2 L3', onset: 'uv' },
      { id: 'pq-m5', feed: 'ATS-M', agoS: 4343.5, durS: 0.09, type: 'sag', mag: 89, ph: 'L1 L2 L3' }
    ],
    thd: { stepS: 600,
      v: {
        'UTIL-01': [2,2,2.1,2.2,2.3,2.1,2.1,2.2,2.3,2.2,2.1,2.3,2.3,2.3,2.2,2.2,2.4,2.2,2.2,2.3,2.3,2.2,2.3,2.4,2.2,2.4,2.3,2.2,2.3,2.3,2.3,2.2,2.2,2.3,2.2,2.2,2.3,2.2,2.2,2.3,2.1,2,2,2,2.1,1.9,1.9,2,1.9,1.9,1.9,2,1.8,1.9,1.8,1.8,1.9,1.8,1.7,1.7,1.7,1.7,1.6,1.5,1.7,1.5,1.6,1.6,1.7,1.7,1.6,1.5,1.6,1.5,1.6,1.6,1.5,1.5,1.6,1.7,1.7,1.5,1.7,1.5,1.5,1.7,1.7,1.5,1.7,1.7,1.6,1.7,1.6,1.7,1.6,1.5,1.5,1.6,1.6,1.5,1.6,1.6,1.5,1.6,1.5,1.5,1.6,1.6,1.7,1.6,1.6,1.6,1.6,1.6,1.7,1.5,1.5,1.5,1.7,1.6,1.6,1.6,1.5,1.5,1.7,1.7,null,1.6,1.6,1.8,1.8,1.7,1.8,1.9,2,1.9,2,1.9,2,2,2,2,2,2],
        'ATS-A': [2.3,2.5,2.5,2.5,2.6,2.5,2.4,2.6,2.7,2.5,2.6,2.5,2.6,2.6,2.6,2.6,2.6,2.6,2.6,2.8,2.8,2.8,2.8,2.7,2.7,2.7,2.7,2.8,2.7,2.7,2.7,2.6,2.6,2.7,2.7,2.5,2.5,2.6,2.5,2.5,2.5,2.5,2.5,2.4,2.3,2.5,2.3,2.4,2.3,2.4,2.4,2.4,2.1,2.3,2.3,2.1,2.1,2.2,2,2,1.9,2,2.1,2,1.9,1.9,2,1.8,2,1.8,1.8,1.9,1.9,2,1.9,1.8,1.9,2,2,1.8,1.9,2,1.9,2,1.9,1.9,1.9,2,2,2,1.9,1.8,1.9,1.8,1.9,2,2,1.9,2,1.9,1.9,1.8,1.9,1.8,1.8,1.9,1.9,1.8,2,1.8,1.9,1.8,1.9,1.9,1.8,1.8,2,2,2,1.9,1.9,1.8,1.8,1.8,1.8,1.9,null,4,2.1,2.1,2.1,2.2,2,2.1,2.1,2.1,2.4,2.4,2.3,2.4,2.3,2.4,2.4,2.4],
        'ATS-B': [2.5,2.4,2.5,2.6,2.6,2.4,2.6,2.6,2.5,2.7,2.5,2.7,2.7,2.6,2.6,2.7,2.7,2.8,2.8,2.7,2.6,2.7,2.7,2.6,2.7,2.8,2.6,2.7,2.8,2.7,2.7,2.7,2.5,2.6,2.5,2.5,2.7,2.5,2.6,2.7,2.5,2.5,2.4,2.5,2.4,2.4,2.4,2.3,2.4,2.3,2.4,2.2,2.3,2.3,2.1,2.2,2,2.1,2.1,1.9,2,1.9,1.9,2,1.8,1.9,2,1.9,1.9,2,1.9,1.8,2,1.9,1.8,2,1.9,1.9,1.9,1.8,1.9,1.9,1.9,2,1.9,2,1.9,1.9,2,1.8,1.9,1.8,1.8,2,1.9,1.8,2,1.9,2,1.9,1.8,1.9,1.8,2,1.9,1.9,1.8,2,1.8,2,1.9,1.8,2,1.9,1.9,1.8,1.8,1.9,1.9,1.8,1.9,1.9,1.8,2,1.8,1.8,null,4,2.1,2.1,2,2,2.2,2.1,2.2,2.2,2.2,2.2,2.4,2.4,2.3,2.3,2.5,2.5],
        'ATS-M': [2.9,3,3.1,3.2,3.1,3.1,3.2,3,3.2,3.3,3.3,3.3,3.1,3.2,3.4,3.3,3.2,3.4,3.3,3.4,3.3,3.2,3.2,3.3,3.3,3.4,3.3,3.3,3.2,3.2,3.3,3.3,3.3,3.1,3.3,3.1,3.3,3.2,3.2,3.2,3,3.2,3.1,2.9,3.1,3.1,2.9,2.8,2.9,2.8,3,2.7,2.7,2.8,2.7,2.8,2.8,2.7,2.7,2.5,2.5,2.5,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.5,2.3,2.4,2.4,2.4,2.3,2.3,2.4,2.3,2.5,2.3,2.5,2.3,2.4,2.4,2.4,2.4,2.5,2.3,2.4,2.4,2.5,2.4,2.3,2.4,2.5,2.4,2.5,2.5,2.4,2.3,2.5,2.5,2.3,2.5,2.3,2.5,2.4,2.5,2.5,2.3,2.5,2.3,2.5,2.3,2.4,2.5,2.4,2.3,2.4,2.3,2.4,2.3,2.5,null,4.7,2.6,2.6,2.5,2.7,2.8,2.8,2.8,2.8,2.9,2.7,3,2.9,3,2.9,3,3],
        'UPS-1A': [2.5,2.4,2.6,2.5,2.5,2.5,2.6,2.6,2.6,2.7,2.6,2.7,2.7,2.6,2.7,2.7,2.8,2.8,2.7,2.8,2.6,2.8,2.7,2.8,2.6,2.6,2.7,2.8,2.8,2.6,2.6,2.7,2.7,2.7,2.7,2.5,2.7,2.5,2.5,2.7,2.5,2.5,2.5,2.5,2.4,2.4,2.5,2.5,2.4,2.4,2.4,2.4,2.2,2.4,2.4,2.2,2.2,2.1,2,2.1,2.1,2,2,2,2,1.9,1.9,2,2.1,1.9,2.1,1.9,1.9,2,1.9,2.1,1.9,2.1,2.1,2.1,2,2,1.9,2,2.1,2.1,2,2,2,2.1,1.9,2,2.1,1.9,2.1,2,2.1,2,2,2.1,2,2,1.9,1.9,2.1,1.9,1.9,2,2,1.9,1.9,2.1,2.1,2,2,1.9,2.1,1.9,1.9,1.9,2,1.9,2.1,2,1.9,1.9,null,4.1,2.2,2.2,2.1,2.3,2.1,2.3,2.2,2.3,2.2,2.2,2.3,2.4,2.4,2.4,2.4,2.4],
        'UPS-1B': [2.5,2.5,2.5,2.6,2.5,2.6,2.5,2.5,2.7,2.6,2.6,2.6,2.7,2.6,2.6,2.6,2.7,2.6,2.6,2.6,2.8,2.8,2.8,2.6,2.8,2.7,2.7,2.6,2.7,2.7,2.7,2.6,2.6,2.5,2.7,2.6,2.5,2.5,2.6,2.6,2.6,2.5,2.4,2.5,2.5,2.4,2.5,2.4,2.4,2.4,2.4,2.3,2.3,2.3,2.2,2.3,2.1,2.1,2.2,2.2,2.2,2.2,2,2.1,1.9,1.9,2,1.9,1.9,2,2,2.1,2,2,1.9,2.1,1.9,1.9,2,2.1,2.1,1.9,2,1.9,1.9,2,1.9,2,1.9,1.9,2,2,2.1,2,1.9,2,1.9,2.1,2.1,2.1,1.9,2,1.9,2.1,2.1,2.1,1.9,1.9,1.9,2,2.1,1.9,2.1,2,1.9,2,2,2,1.9,2,2,2.1,2,2,1.9,1.9,null,4.3,2.2,2.2,2.1,2.1,2.3,2.3,2.1,2.3,2.4,2.3,2.3,2.3,2.3,2.3,2.4,2.4],
        'UPS-2A': [2.5,2.6,2.6,2.5,2.6,2.6,2.7,2.7,2.5,2.7,2.6,2.7,2.8,2.6,2.7,2.7,2.8,2.6,2.6,2.8,2.6,2.6,2.8,2.8,2.6,2.6,2.6,2.8,2.6,2.7,2.8,2.7,2.8,2.7,2.7,2.6,2.7,2.7,2.5,2.6,2.5,2.5,2.5,2.5,2.5,2.6,2.4,2.4,2.5,2.3,2.4,2.3,2.4,2.4,2.3,2.3,2.1,2.2,2.2,2.2,2.1,2.1,2.2,1.9,2.1,2,2,2,2,2,2,1.9,2,1.9,2.1,2.1,2.1,1.9,1.9,2,1.9,1.9,1.9,2.1,2.1,2,2,2,2,2,1.9,1.9,2.1,2,2.1,2.1,2.1,2.1,1.9,2,2.1,2.1,1.9,1.9,1.9,2.1,2,2,1.9,1.9,2,2,2.1,2.1,2.1,2.1,2,2,2.1,2,1.9,2.1,1.9,1.9,1.9,2.1,null,4.2,2.2,2,2.2,2.3,2.3,2.2,2.2,2.3,2.2,2.3,2.4,2.5,2.4,2.4,2.4,2.4],
        'UPS-2B': [2.6,2.6,2.4,2.6,2.5,2.7,2.6,2.7,2.6,2.6,2.6,2.6,2.7,2.6,2.6,2.6,2.6,2.6,2.7,2.6,2.7,2.6,2.8,2.6,2.7,2.6,2.8,2.7,2.7,2.6,2.6,2.7,2.7,2.7,2.6,2.6,2.6,2.5,2.6,2.6,2.6,2.6,2.5,2.6,2.4,2.5,2.3,2.4,2.4,2.4,2.3,2.2,2.3,2.2,2.2,2.1,2.3,2.1,2.3,2.1,2.1,2.2,2,2,2.1,1.9,2,2,2.1,2,2.1,2.1,2,2.1,1.9,2,2,1.9,2.1,2.1,1.9,2.1,1.9,1.9,2,2,2,1.9,1.9,2,2.1,2,2,2.1,1.9,2.1,2,1.9,2.1,1.9,2.1,2,1.9,2,2,2,2.1,1.9,2,2.1,2,1.9,2.1,2,2.1,2.1,2,2,2.1,2,2.1,1.9,2,2,2.1,2.1,null,4.1,2.1,2.1,2.1,2.1,2.2,2.2,2.2,2.3,2.4,2.2,2.4,2.4,2.3,2.5,2.5,2.5]
      },
      i: {
        'UTIL-01': [3.8,3.6,3.9,3.8,4.2,3.6,4.1,4.2,4,3.7,4.2,4.2,4.1,4.3,4,4.3,3.9,3.9,4.3,4.3,4.1,4.2,4.4,4.1,4.4,4.1,4.4,3.9,4.2,4.3,4,3.8,4,4.1,3.9,3.9,4,3.8,4,3.9,4,3.7,3.8,3.7,3.8,3.6,3.9,3.9,3.8,3.8,3.2,3.7,3.5,3.1,3.7,3.5,3.4,3.5,3.2,2.8,3.3,2.8,3,2.7,2.6,2.7,2.6,2.9,3.1,2.9,3,2.7,3,2.9,2.7,2.7,2.8,3.1,2.8,3.1,2.6,2.6,2.9,3.2,2.6,2.9,3,2.9,2.6,2.8,2.8,2.9,2.6,2.7,2.6,3,3,2.8,2.8,3.1,3.2,3,3,2.7,2.7,3,2.6,3.2,2.6,3,2.8,2.8,2.7,3.1,2.8,2.7,3,2.9,3,3.1,3.1,2.7,3.2,2.9,3.1,2.6,null,null,3.3,3.3,3.4,3.6,3.4,3.1,3.4,3.3,3.2,3.6,3.5,3.2,3.4,3.5,3.5,3.5],
        'ATS-A': [4.6,4.9,4.6,4.3,4.6,4.4,4.5,4.7,4.4,4.4,4.7,4.7,4.6,4.5,4.7,4.8,5,4.8,5.2,4.6,5,5.2,5.1,4.8,5,5.2,4.8,4.9,4.8,4.7,4.7,4.6,4.9,4.5,4.8,4.7,5,4.4,4.6,4.6,4.7,4.5,4.5,4.3,4.6,4.2,4.7,4,4.6,4.2,4.4,4.4,4.2,4.4,4.3,4,4.3,3.9,3.7,3.5,4.1,3.6,3.4,3.3,3.3,3.7,3.7,3.6,3.7,3.9,3.9,3.5,3.8,3.9,3.9,3.4,3.8,3.5,3.7,3.9,3.6,3.3,3.5,3.9,3.7,3.5,3.5,3.8,3.8,3.3,3.5,3.7,3.8,3.9,3.9,3.8,3.4,3.7,3.7,3.8,3.9,3.3,3.7,3.9,3.9,3.6,3.7,3.6,3.6,3.4,3.6,3.8,3.3,3.6,3.4,3.3,3.8,3.6,3.9,3.3,3.3,3.3,3.9,3.9,3.7,4,null,4.3,3.9,3.8,4.1,3.6,3.9,3.7,3.9,4.3,4,4.5,4,4.5,4,4.5,4.6,4.6],
        'ATS-B': [4.8,4.7,4.7,4.3,4.7,4.7,4.7,4.8,5,4.9,4.7,4.9,4.7,4.7,5.1,4.9,4.7,4.9,5,4.6,4.8,4.6,4.8,5,5.2,4.8,4.8,5.1,5.1,4.7,4.9,4.8,4.9,4.6,4.8,4.6,4.4,4.5,4.7,4.6,4.4,4.7,4.8,4.4,4.4,4.3,4.1,4.4,4.7,4.4,4.4,4.3,4.1,3.8,4.4,3.8,3.8,3.8,3.6,3.8,3.5,3.5,4,3.7,3.6,3.3,3.5,3.3,3.4,3.7,3.7,3.3,3.5,3.4,3.4,3.5,3.3,3.3,3.5,3.7,3.3,3.5,3.9,3.5,3.7,3.9,3.5,3.9,3.6,3.7,3.4,3.9,3.8,3.9,3.3,3.5,3.8,3.7,3.4,3.5,3.3,3.6,3.8,3.6,3.6,3.5,3.3,3.5,3.3,3.8,3.3,3.6,3.7,3.4,3.6,3.7,3.9,3.4,3.7,3.9,3.4,3.8,3.3,3.5,3.6,4,null,4.4,4,3.9,4.1,4.1,3.9,4,3.9,4.1,4.3,4.3,4.5,4,4,4.3,4.1,4.1],
        'ATS-M': [18.8,19.3,19.3,19.3,19.5,19.4,19.9,20.2,20.1,19.8,20.6,20.4,20.5,20.9,20.7,20.4,21.1,21.1,21.1,20.8,21,20.7,20.8,21.1,20.7,21.1,20.9,21.1,20.6,20.6,20.4,20.8,20.4,20.3,20.3,19.9,19.8,19.6,19.4,19.9,19.7,19,18.9,18.9,18.4,18.5,18.4,18.4,18.1,17.7,17.6,17.4,16.9,17.1,16.5,16,16.3,15.8,15.7,15.2,14.7,14.8,14.2,14,13.8,14.1,13.8,14.3,14.2,14.2,14.3,13.9,14,14,14,14.2,14.2,13.8,13.9,14.2,14,14.3,13.9,14.1,14.1,14.3,14.3,13.7,13.9,14,14,14.2,14,14.3,14.3,14.3,13.9,14.1,13.8,13.8,14.1,13.7,14,14.2,14.3,13.9,14.3,14.3,13.9,13.7,14.1,14,13.9,14.3,14.1,14.2,13.8,13.8,13.9,13.9,13.9,14.2,13.9,13.9,13.9,14.3,null,15.5,15,15.2,15.5,15.6,15.8,16,16.5,16.8,17.1,17.4,17.8,17.7,17.7,18.5,18.4,18.4],
        'UPS-1A': [3.9,3.8,3.8,4.1,4.2,4.1,3.8,4.2,4,4.3,4,3.9,4.3,4,4.2,4,4.3,4.5,4.2,4.4,4.3,4.2,4.5,4.6,4.4,4.2,4.3,4.2,4.3,4.5,4.1,4.4,4.4,4.4,4,4.1,4.4,4.1,3.8,3.9,3.8,4.1,4.1,4,3.9,4.2,3.7,3.6,3.6,4.1,3.4,3.8,3.6,3.4,3.7,3.3,3.7,3.5,3.2,3.2,3.4,3.2,3.4,3.5,2.9,3.2,3.1,3.1,3.3,3.1,3.4,3,3.2,2.9,2.9,3,3.3,3.4,3.4,3.3,3.1,3.2,3.1,3,3.4,3.2,3.2,3.3,3.4,3,3.3,3.2,2.9,3.4,2.8,3.2,3.4,2.8,2.9,2.9,3.1,3.1,2.9,3.1,2.8,2.9,3,3.4,3.2,3.2,3.3,3.2,3.2,2.8,3.2,3.1,3.2,3,3.1,3.2,3.3,2.9,3,3.4,2.8,3,null,3.7,3.3,3.6,3.3,3.8,3.2,3.6,3.3,3.6,3.6,3.5,3.9,3.9,3.8,3.5,4.1,4.1],
        'UPS-1B': [4,3.6,4.2,4.1,4,4.2,4,4.3,4.4,4.1,4.4,4.3,4.1,4.1,4.1,3.9,4.5,4.1,4.4,4.4,4.1,4.3,4.4,4,4.2,4.1,4.4,4,3.9,4.6,4.3,4.1,4.3,4.1,3.9,4.1,4,4.3,3.8,4,3.8,3.9,4.2,4.2,4.2,3.8,3.7,3.9,3.8,3.4,3.4,3.6,4,3.6,3.5,3.7,3.6,3.6,3.4,3.3,3,3.5,3.4,3.4,3.3,2.8,3,3.4,3.2,2.8,3,3.2,3.4,3.3,2.9,3.4,3.2,3,3.1,3.4,3.4,3.4,3.3,3,3.4,2.8,3,3.2,3,3.1,3.2,3.3,3.2,3.3,3.2,2.8,3.2,3.4,3.4,3,3.1,3,2.8,3.4,2.8,3.1,2.8,3,3,3.3,2.8,2.8,3.4,2.9,3.3,2.9,3.4,2.8,2.8,2.8,2.9,3.2,3.2,3.4,2.8,3.2,null,4.1,3.1,3.6,3.7,3.7,3.6,3.8,3.7,3.5,3.7,3.5,3.4,3.6,3.5,4,4.2,4.2],
        'UPS-2A': [3.7,3.7,4.3,4.2,4.4,4.1,4.2,4.2,4.1,4.3,4.4,4.2,4.5,4.5,4.5,4.1,4.1,4,4.3,4.4,4.2,4.5,4.1,4,4.4,4.2,4.6,4.3,4.4,4.6,4.5,4.6,4.5,4.1,3.9,3.9,4.1,4.1,4.4,4.2,3.7,3.8,3.7,3.7,3.7,3.7,3.9,4,3.8,3.7,4,3.5,3.3,3.8,3.6,3.4,3.5,3.2,3.2,3,3.6,3,2.9,3.2,3.1,2.9,2.9,3.2,2.8,2.8,3.4,3.3,3.4,3.4,3.2,3,3.1,3,3.1,2.9,2.8,3.1,3,2.8,3,3.2,2.8,3.1,2.8,2.8,3.4,2.9,2.8,3.4,2.9,2.8,3,3.4,3.3,2.8,3.4,3,3.1,2.9,3,3.2,3.1,3.2,3.3,3.1,3.2,3,3.2,3.2,3.4,3.2,3.2,2.8,2.9,3.3,3.4,2.9,2.9,3.4,2.8,2.9,null,3.9,3.5,3.1,3.4,3.6,3.3,3.6,3.4,3.7,3.4,3.6,3.6,4.1,3.6,4.2,4,4],
        'UPS-2B': [3.6,4.2,3.8,3.9,3.8,4.2,4,4.2,4.1,4.3,4.2,4.4,4,4.2,4.5,4.4,4.3,4.5,4.4,4,4.4,4,4.4,4.3,4.3,4.2,4.5,4.4,4.1,4,4,4.1,4.1,4.1,4.5,4.3,3.9,4.4,4,4,4.1,3.8,3.7,3.9,3.8,3.8,3.9,3.9,3.5,3.5,3.9,4,3.5,3.5,3.9,3.5,3.5,3.2,3.5,3.2,3,3.2,3,2.8,2.8,3.1,2.9,3.4,3,2.9,2.8,3.2,3.2,3.2,3.1,3.4,2.8,3.4,3.1,3.1,3.4,3.2,3.1,3.4,2.9,3.4,3.3,3.2,3.2,3.4,3.1,3.3,3,3,3.2,3.2,3.4,3.3,3.2,3.3,3.4,2.9,3.4,3.1,3.4,2.8,3.2,3.2,2.8,2.8,2.8,3,3.1,3.1,3,3.4,3.1,3.1,3.1,3.3,3.4,3.4,3.1,3.2,2.8,2.9,null,4.1,3.2,3.6,3.3,3.4,3.2,3.2,3.9,3.5,3.9,3.9,3.6,4,4,3.8,3.8,3.8]
      }
    }
  };

  const wave = (base, swing, n) => Array.from({ length: n }, (_, i) => +(base + swing * Math.sin(i / n * Math.PI * 2)).toFixed(3));

  /* Capacity: the plan limit (percent of design power), the growth assumed for the days-to-limit range (percent a year),
     the 7 day peak of each hall's racks, its rack positions (used of all), the cooling the plant is rated for with the
     in-hall fans' share of the IT heat added to each hall's load, and the rated power of one rack strip. All assumptions
     of the site, shown as such. daily: each hall's daily peak for the last 31 days, the last one the 7 day peak, falling
     back at the growth assumed. free: the rack positions with no rack in them, the ones that carry no alarm and are
     not silent, taken in a fixed order. */
  /* "Add a data hall": the facts the new hall's template and plant check use (assumed, as the demo's): the points each part brings,
     the design day and the site design heat the chillers are sized for, the names of the new feeds and the data source */
  const addHall = { defaultName: 'Data Hall 3', perRack: 6, supplyAirPts: 4, pduPts: 5, upsPts: 5, podPer: 9, cduPts: 9, facilityPts: 2, podRacks: 8, podCdus: 2,
    designDayC: 46, designHeatKw: 4400, minKw: 100, maxKw: 5000, ups: ['UPS-3A', 'UPS-3B'], pdus: ['PDU-H3E-A', 'PDU-H3E-B'], fin: 'FIN-H3', baseHall: 'H2E' };
  const capacity = { planPct: 80, growthPct: 12, growthRange: [8, 16], peakDays: 7, fanShare: 0.04, designCoolKw: 1050, pduKw: 1100, upsKw: 2200, stripRatedKw: 22.2, halls: {},
    /* for the What if: the chillers the design needs (N), one chiller's cooling, those able to run now (running and standing by),
       and each UPS's usable battery energy, kWh (assumed) */
    chillers: { n: 4, capKw: 1400, available: 5, installed: 6, ratedAtC: 35, deratePerK: 0.012 }, batteryKwh: { 'UPS-1A': 363.75, 'UPS-1B': 360, 'UPS-2A': 356.25, 'UPS-2B': 285 } };
  [['H1W', 538.7, 69], ['H1E', 560.2, 70], ['H2W', 602.7, 79], ['H2E', 781.6, 85]].forEach(([id, peakKw, used]) => {
    const racks = thermal.halls.find(h => h.hall === id).rows.reduce((all, row) => all.concat(row.racks), []);
    const quiet = racks.filter(r => !r.stale && !RECORDS.some(a => a.asset === r.id));
    const order = racks.map((r, k) => [(k * 37 + 11) % racks.length, r]).sort((x, y) => x[0] - y[0]).map(x => x[1]).filter(r => quiet.includes(r));
    capacity.halls[id] = { peakKw, used, of: racks.length, daily: Array.from({ length: 31 }, (_, k) => +(peakKw * Math.pow(1 + capacity.growthPct / 100, (k - 30) / 365)).toFixed(1)),
      free: order.slice(0, racks.length - used).map(r => r.id) };
  });

  /* the site's energy as the KPIs page reads it: the loads of every clock hour are made from these (page code, kpi.js), so the
     tiles, the charts and the tables all add up. itKw: IT at the UPS output; coolRatio, lossRatio: cooling and UPS and
     distribution losses per kW of it; houseKw: lighting and house load; swing: the day's shape (peak mid afternoon), as a share;
     season: how much more cooling the summer needs than the winter; growthPerMonth: IT growth, so a year ago was lower. gridFactor, kgCO2e per kWh: a stand-in.
     contractKw: the contracted maximum demand (assumed); orders: the corrective work orders behind the mean duration */
  const kpi = { itKw: 2422, coolRatio: 0.332, lossRatio: 0.0566, houseKw: 34, swing: { it: 0.012, cool: 0.022 }, season: 0.05, growthPerMonth: 0.004,
    gridFactor: 0.4, contractKw: 6500, orders: 57,
  /* the outdoor air (BMS sensor): its daily low and high and the hour of the high; the cooling follows it */
  outdoor: { minC: 16, maxC: 28, peakHour: 15 },
  /* the Efficiency rules, set with the site: the PUE band (k standard deviations, minutes in a row, a shorter run is near the limit), chiller cycles, PDU feed spread */
  eff: { drift: { k: 2, forMin: 30, nearMin: 5 }, cycle: { maxCycles: 3, windowH: 2 }, feed: { spreadPct: 30, forMin: 60 }, kwPerTon: 3.517 } };

  /* the DCIM change feed, labelled demo: what the DCIM's asset list gives for one rack (the rack, the lowest U position, the height in U, the kind,
     the nameplate kW, and the DCIM role that made it, never a person). The time is days before today at a clock time. The rack contents before a
     change are the table every rack uses (rackContents). The flag rule is designed and shown as an example only. */
  const dcim = { source: ['DCIM (demo feed)', 'DCIM (تغذية تجريبية)'],
    changes: [
      { id: 'DC-1041', agoD: 3, at: '09:10', rack: 'RK-DC-H2-E15', op: 'add', u: 35, h: 2, kind: 'server', kw: 0.9, role: 'itAdmin' },
      { id: 'DC-1042', agoD: 2, at: '14:30', rack: 'RK-DC-H1-C10', op: 'remove', u: 17, h: 2, kind: 'server', kw: 0.8, role: 'itAdmin' },
      { id: 'DC-1043', agoD: 1, at: '11:05', rack: 'RK-DC-H1-D12', op: 'move', u: 9, h: 2, to: 37, kind: 'server', kw: 0.7, role: 'itAdmin' }],
    rule: { rack: 'RK-DC-H2-B07', riseKw: 1.1, thresholdKw: 1.0, windowD: 7 } };
  /* Data health: the sources, how often each reports and what each holds, the change feed since the shift began, and the systems a
     site lists as slots. The points of the rack sensors are six a rack, counted from the racks; BMS and power points are counts
     of the points mapped from those systems. A change is placed as minutes after the shift start (06:00, 14:00 or 22:00). */
  const health = {
    shifts: ['06:00', '14:00', '22:00'], perRack: 6, dcimEveryMin: 15, cafmRecords: 8, flat: 0, outOfRange: 0, never: 0, offline: 0,
    sources: [
      { id: 'rack', en: 'Rack sensors (demo engine; DCIM in production)', ar: 'مستشعرات الخزائن (المحرك التجريبي؛ DCIM في التشغيل الفعلي)', kind: 'points', lastMin: 1, everyMin: 1 },
      { id: 'bms', en: 'BMS (demo feed)', ar: 'نظام إدارة المبنى (تغذية تجريبية)', kind: 'points', points: 128, lastMin: 2, everyMin: 5 },
      { id: 'epms', en: 'Power monitoring (demo feed)', ar: 'مراقبة الطاقة (تغذية تجريبية)', kind: 'points', points: 135, lastMin: 1, everyMin: 1 },
      { id: 'cafm', en: 'CAFM (demo feed)', ar: 'نظام إدارة الصيانة (تغذية تجريبية)', kind: 'records', lastMin: 6, everyMin: 15 } ],
    changes: [
      { after: 15, src: 'DCIM', en: 'RK-DC-H2-C29 added to Row C, Data Hall 2 West', ar: 'أضيفت RK-DC-H2-C29 إلى الصف C، قاعة البيانات 2 الغربية' },
      { after: 42, src: 'DCIM', en: 'RK-DC-H1-E24 moved from Row D to Row E, Data Hall 1 East', ar: 'نقلت RK-DC-H1-E24 من الصف D إلى الصف E، قاعة البيانات 1 الشرقية' },
      { after: 70, src: 'BMS', en: 'Point SA-H2E renamed in the BMS, the old name retired', ar: 'أعيدت تسمية النقطة SA-H2E في BMS وأوقف الاسم القديم' },
      { after: 95, src: 'CAFM', en: 'Asset ACU-DC-GF-01 filter record updated', ar: 'حدث سجل فلتر الأصل ACU-DC-GF-01' },
      { after: 140, src: 'DCIM', en: 'Strip record added for RK-DC-H1-B10', ar: 'أضيف سجل القضيب لـ RK-DC-H1-B10' } ],
    slots: [
      { en: 'Building management system', ar: 'نظام إدارة المبنى', servesEn: ['chillers', 'roof fans', 'supply air'], servesAr: ['المبردات', 'مراوح السطح', 'هواء الإمداد'] },
      { en: 'Power monitoring system', ar: 'نظام مراقبة الطاقة', servesEn: ['UPS', 'PDU', 'transfer switches', 'utility incomer'], servesAr: ['UPS', 'PDU', 'مفاتيح التحويل', 'مدخل الشبكة العامة'] },
      { en: 'Cooling optimisation results', ar: 'نتائج تحسين التبريد', servesEn: ['cooling optimisation, planned integration'], servesAr: ['تحسين التبريد، تكامل مخطط'] },
      { en: 'DCIM (rack power and environment)', ar: 'DCIM (طاقة الخزائن والبيئة)', servesEn: ['rack inlet and outlet', 'rack power'], servesAr: ['دخول الخزائن وخروجها', 'طاقة الخزائن'] } ] };
  /* Correlation: the minute lines the demo plant does not hold. The loads come from the KPIs hourly loads (the line steps on the hour, as
     the lane note says). The chillers draw this share of the cooling load (the rest is pumps and fans). The heat lane is drawn from
     the alarms: steady until the chiller trip, then up to the alarm limit by the minute the alarm waited for, then on to the reading
     now over rampMin minutes. The supply air sits supplyBelowC under its limit until then. wobbleC is each sensor's steady noise. */
  const corr = { chillerShare: 0.85, supplyBelowC: 1.5, supplyRampMin: 15, rowRampMin: 25, wobbleC: 0.08 };
  /* the equipment the Points used page counts that no other page holds: battery strings in each UPS, pumps in each CDU of the
     illustrative liquid cooling pod, the pod's dry coolers, and the four mechanical board feeders the matrix names */
  const pts = { stringsPerUps: 5, pumpsPerCdu: 2, dryCoolers: 4, mech: ['MCC-CH-A', 'MCC-CH-B', 'MCC-FAN', 'LV-HOUSE'] };
  /* The illustrative liquid cooling pod behind the Liquid cooling (CDU) page: 8 racks of 120 kW (960 kW IT), two row CDUs (one duty, one
     standby), a row manifold, the facility water loop and four dry coolers. Every value here is an assumed demo value, to be replaced
     by the CDU controller, the BMS and the records the people of the site enter. Times are ago in hours (agoH) or days (agoD) or ahead
     in days (inD) from now, so the page reads the same on any day. Limits are site settings kept here, never in the page code. */
  const cdu = {
    basis: 'Illustrative configuration on demo data, to show how EKO represents this equipment. Not a production site.',
    interval: { s: 60, staleN: 3, lastAgoS: 30 },
    itDesignKw: 960,
    racks: Array.from({ length: 8 }, (_, i) => ({ id: 'RK-AI-0' + (i + 1), kw: 120, flowLpm: 153 })),
    cdus: [
      { id: 'CDU-AI-01', role: 'duty', ratedKw: 1000, ready: true, valvePct: 48, filterDpBar: 0.12, leak: 'none', levelPct: 82, pumpSpeedPct: 70 },
      { id: 'CDU-AI-02', role: 'standby', ratedKw: 1000, ready: true, valvePct: 0, filterDpBar: 0.10, leak: 'none', levelPct: 81, pumpSpeedPct: 0 }
    ],
    manifold: 'MAN-AI-01',
    dry: { id: 'DRY-AI', units: 4, assist: false, fansKw: 26, meter: { id: 'WM-AI-01', lph: 0 }, designLph: 1700, designKw: 816 },
    facility: { id: 'FWL-AI', supplyC: 38, returnC: 48, cls: 'W40', classLimitC: 40, flowLpm: 1180 },
    secondary: { supplyC: 42, returnC: 52, dpBar: 1.2 },
    coolant: { name: 'PG25', densityKgL: 1.015, cpKjKgK: 3.94 },
    sensors: { supplyC: [42.0, 42.1, 41.9] },
    valve: { cmdPct: 48, fbPct: 47 },
    pressures: { supplyBar: 2.6, returnBar: 1.4 },
    pumps: [ { id: 'CDU-AI-01 pump A', cdu: 'CDU-AI-01', run: true, speedPct: 70, kw: 11, hours: 6240, fault: false },
             { id: 'CDU-AI-01 pump B', cdu: 'CDU-AI-01', run: false, speedPct: 0, kw: 0, hours: 6180, fault: false },
             { id: 'CDU-AI-02 pump A', cdu: 'CDU-AI-02', run: false, speedPct: 0, kw: 0, hours: 410, fault: false },
             { id: 'CDU-AI-02 pump B', cdu: 'CDU-AI-02', run: false, speedPct: 0, kw: 0, hours: 395, fault: false } ],
    changeover: { everyD: 7, agoH: 314 },
    filter: { dpBar: 0.12, cleanBar: 0.05, limitBar: 0.2, cleanedAgoD: 85 },
    tank: { levelPct: 82, lowPct: 40, emptyPct: 10, weekAgoPct: 84.5 },
    fillsAgoH: [332, 275.3, 243.6],
    leak: { zones: ['LD-AI-Z1', 'LD-AI-Z2', 'LD-AI-Z3'].map(id => ({ id, state: 'OK' })), tray: 'OK' },
    /* the leak scenario of the Walkthroughs menu: a rope zone goes Critical under the row manifold; the lines are the last 15 minutes (assumed) */
    leakDemo: { reader: 'CDU-AI-01', rack: 'RK-AI-05', zone: 'LD-AI-Z2', state: 'Critical', alarmAt: 10,
      zones: [{ id: 'LD-AI-Z1', racks: ['RK-AI-01', 'RK-AI-02', 'RK-AI-03'] }, { id: 'LD-AI-Z2', racks: ['RK-AI-04', 'RK-AI-05', 'RK-AI-06'] }, { id: 'LD-AI-Z3', racks: ['RK-AI-07', 'RK-AI-08'] }],
      dpBar: [1.20, 1.20, 1.20, 1.20, 1.20, 1.20, 1.20, 1.20, 1.20, 1.19, 1.18, 1.17, 1.16, 1.16, 1.15],
      levelPct: [82, 82, 82, 82, 82, 82, 82, 82, 82, 82, 81.6, 81.2, 80.8, 80.4, 80] },
    room: { airC: 27.0, rhPct: 45, dewPointC: null },
    coolantOnline: { ph: 9.1, condUsCm: 1850 },
    feeds: { A: 'OK', B: 'OK' },
    control: { pumpMode: 'DP', pumpSp: 1.2, valveMode: 'supply', valveSpC: 42, dewOverride: false, lead: 'CDU-AI-01', mode: 'auto' },
    alarmCodes: [],
    comms: 'OK',
    rackLimits: { maxSupplyC: 45, minFlowLpm: 140 },
    site: { dewMarginK: 3, dpLowBar: 0.8, pressHighBar: 6, pressLowBar: 0.8, facSupplyHighC: 40, valveDevPct: 10, valveFullPct: 95, spreadK: 1, fillsX: 2, approachDriftK: 1.0, online: { phLo: 8.0, phHi: 10.5, condHi: 3000 } },
    lab: { agoD: 21, nextInD: 71, lab: 'Site laboratory (assumed)', ref: 'LAB-AI-2610', inhibitor: 'IAT', glycolPct: 26.5, ph: 9.4, reserveMl: 6.2, cuPpm: 0.4, fePpm: 0.6, hardPpm: 12, clPpm: 4, so4Ppm: 6 },
    labBasis: 'OCP PG25 guidelines, Table 14 in-use limits; pH 8.0 to 10.5 for an IAT inhibitor',
    labLimits: [ { k: 'glycolPct', lo: 24, hi: 29, u: '%' }, { k: 'ph', lo: 8.0, hi: 10.5, u: '' }, { k: 'reserveMl', lo: 4, u: 'mL' }, { k: 'cuPpm', hi: 3, u: 'ppm' }, { k: 'fePpm', hi: 3, u: 'ppm' },
                 { k: 'hardPpm', hi: 50, u: 'ppm' }, { k: 'clPpm', hi: 25, u: 'ppm' }, { k: 'so4Ppm', hi: 25, u: 'ppm' } ],
    baseline: { agoD: 138, phase: 'Integrated systems test (assumed)', ref: 'CX-AI-L5', hydroBar: 9, hydroMin: 60, hydro: 'pass', flush: 'pass', fillsWeek: 1,
      tests: [ { k: 'pumpFail', r: 'pass' }, { k: 'cduFail', r: 'pass' }, { k: 'leakTest', r: 'pass' }, { k: 'feedLoss', r: 'pass' } ],
      bands: [ { lo: 50, hi: 60, approachK: 2.4, dtK: 10.0, flowLpm: 734, speedPct: 52, dpBar: 1.2, filterBar: 0.05 },
               { lo: 70, hi: 80, approachK: 2.9, dtK: 10.0, flowLpm: 979, speedPct: 61, dpBar: 1.2, filterBar: 0.05 },
               { lo: 90, hi: 100, approachK: 3.4, dtK: 10.0, flowLpm: 1224, speedPct: 68, dpBar: 1.2, filterBar: 0.05 } ] },
    log: [ { k: 'topup', agoH: 243.5, by: 'Shift technician', wo: 'WO-AI-0412', l: 4 }, { k: 'topup', agoH: 275.2, by: 'Shift technician', wo: 'WO-AI-0409', l: 3 },
           { k: 'changeover', agoH: 314, by: 'Shift engineer', wo: 'WO-AI-0405' }, { k: 'topup', agoH: 331.8, by: 'Shift technician', wo: 'WO-AI-0401', l: 3 },
           { k: 'filter', agoH: 85 * 24, by: 'Mechanical contractor', wo: 'WO-AI-0233' } ],
    nextServiceInD: 227,
    /* the modelled loop health trends: the value 30 days ago and a daily swing; the page ends each line on the value now */
    trends: { approach: { d30: 3.6, swing: 0.15 }, filter: { d30: 0.09, swing: 0.004 }, flowKw: { d30: 1.275, swing: 0.01 }, dew: { d30: 15.2, swing: 1.4 }, fillsPerWeek: [1, 1, 3, 0] },
    /* the 26 alarm rules and their site default delays; by: who raises it (cdu: the CDU controller, eko: an EKO rule where the CDU does not); both raising one condition shows one alarm */
    rules: [
      { id: 'A01', k: 'leakCrit', pri: 'critical', by: 'cdu', delayS: 0, src: 'OCP Deschutes; vendor' }, { id: 'A02', k: 'leakWarn', pri: 'high', by: 'cdu', delayS: 0, src: 'vendor' },
      { id: 'A03', k: 'tray', pri: 'critical', by: 'cdu', delayS: 0, src: 'CDU guide specification' }, { id: 'A04', k: 'supHigh', pri: 'high', by: 'cdu', v: 2, delayS: 120, src: 'CDU manual default' },
      { id: 'A05', k: 'supMax', pri: 'critical', by: 'eko', delayS: 60, src: 'rack maker data' }, { id: 'A06', k: 'supLow', pri: 'high', by: 'cdu', v: 2, delayS: 120, src: 'CDU manual default' },
      { id: 'A07', k: 'flowLow', pri: 'critical', by: 'cdu', delayS: 100, src: 'rack flow table; CDU manual delay' }, { id: 'A08', k: 'dpLow', pri: 'high', by: 'cdu', delayS: 60, src: 'site' },
      { id: 'A09', k: 'pressHigh', pri: 'critical', by: 'cdu', delayS: 0, src: 'ASHRAE TC 9.9 bulletin; one vendor 6 bar' }, { id: 'A10', k: 'pressLow', pri: 'high', by: 'cdu', delayS: 60, src: 'CDU manual (0.8 bar)' },
      { id: 'A11', k: 'pumpFault', pri: 'high', by: 'cdu', delayS: 0, src: 'CDU manual; OCP Deschutes' }, { id: 'A12', k: 'redLost', pri: 'high', by: 'eko', delayS: 60, src: 'design intent' },
      { id: 'A13', k: 'stbyNotReady', pri: 'medium', by: 'eko', delayS: 60, src: 'existing demo rule' }, { id: 'A14', k: 'valveDev', pri: 'medium', by: 'cdu', delayS: 60, src: 'CDU manual' },
      { id: 'A15', k: 'facFull', pri: 'medium', by: 'eko', delayS: 600, src: 'site' }, { id: 'A16', k: 'facHigh', pri: 'high', by: 'eko', delayS: 120, src: 'site, facility water class' },
      { id: 'A17', k: 'filter', pri: 'medium', by: 'cdu', delayS: 60, src: 'CDU manual' }, { id: 'A18', k: 'tank', pri: 'high', by: 'cdu', delayS: 0, src: 'CDU manual' },
      { id: 'A19', k: 'fills', pri: 'medium', by: 'eko', delayS: 0, src: 'site' }, { id: 'A20', k: 'spread', pri: 'medium', by: 'cdu', delayS: 30, src: 'CDU manual' },
      { id: 'A21', k: 'dew', pri: 'high', by: 'eko', delayS: 300, src: 'site' }, { id: 'A22', k: 'online', pri: 'medium', by: 'eko', delayS: 1800, src: 'site and coolant supplier' },
      { id: 'A23', k: 'lab', pri: 'medium', by: 'eko', delayS: 0, src: 'OCP PG25 Table 14' }, { id: 'A24', k: 'feed', pri: 'high', by: 'cdu', delayS: 0, src: 'OCP Deschutes' },
      { id: 'A25', k: 'stale', pri: 'high', by: 'eko', delayS: 180, src: 'site stale rule' }, { id: 'A26', k: 'drift', pri: 'medium', by: 'eko', delayS: 0, src: 'commissioning baseline' } ]
  };
  const site = {
    /* the alarm flood line: more new alarms than this in 10 minutes; the shift the history is read over, hours */
    floodLine: 10, shiftH: 8,
    halls,
    capacity, addHall,
    power,
    thermal, cfd, kpi, dcim, health, corr, pts, cdu,
    pq,
    band: { recommendedC: [18, 27], allowableC: 32 },
    /* where things stand on the Capacity plan, in metres on the site model of the sample building: each room's box
       [x0, z0, x1, z1], the chillers and generator sets (centre and size), and for each row the x of its line and the z of its
       racks in order. Drawn as the demo draws them; a project without this draws the plain layout */
    plan: {"rooms":[{"id":"H1W","kind":"hall","hall":"H1","box":[-24.52,-25.23,-16.91,15.08]},{"id":"H1E","kind":"hall","hall":"H1","box":[-16.6,-25.23,-9.11,15.08]},{"id":"H1S","kind":"elec","hall":"H1","box":[-24.52,15.31,-9.11,24.83]},{"id":"H2W","kind":"hall","hall":"H2","box":[-4.08,-25.23,3.53,15.08]},{"id":"H2E","kind":"hall","hall":"H2","box":[3.84,-25.23,11.33,15.08]},{"id":"H2S","kind":"elec","hall":"H2","box":[-4.08,15.31,11.33,24.83]}],"units":[{"id":"CH-DC-GF-01","x":-26.4,"z":8.53,"w":3.14,"d":6.8},{"id":"CH-DC-GF-02","x":-26.45,"z":-5.09,"w":3.14,"d":6.79},{"id":"CH-DC-GF-03","x":-26.43,"z":-18.96,"w":3.14,"d":6.79},{"id":"CH-DC-GF-04","x":13.23,"z":8.29,"w":3.14,"d":6.79},{"id":"CH-DC-GF-05","x":13.23,"z":-5.31,"w":3.14,"d":6.79},{"id":"CH-DC-GF-06","x":13.23,"z":-18.85,"w":3.14,"d":6.79},{"id":"GEN-DC-GF-01","x":24.61,"z":12.81,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-02","x":24.62,"z":10.06,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-03","x":24.61,"z":6.53,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-04","x":24.62,"z":3.78,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-05","x":24.61,"z":-0.79,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-06","x":24.62,"z":-3.54,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-07","x":24.61,"z":-7.07,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-08","x":24.62,"z":-9.82,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-09","x":24.61,"z":-14.33,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-10","x":24.62,"z":-17.08,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-11","x":24.61,"z":-20.61,"w":6.57,"d":2.1},{"id":"GEN-DC-GF-12","x":24.62,"z":-23.36,"w":6.57,"d":2.1}],"rows":{"H1W:A":{"x":-20.93,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H1W:B":{"x":-20.15,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H1W:C":{"x":-17.41,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H1E:D":{"x":-13.18,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H1E:E":{"x":-12.4,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H1E:F":{"x":-9.66,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H2W:A":{"x":-0.44,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H2W:B":{"x":0.34,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H2W:C":{"x":3.08,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H2E:D":{"x":7.1,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H2E:E":{"x":7.88,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78},"H2E:F":{"x":10.62,"z":[11.39,10.62,9.85,9.08,8.31,5.57,4.8,4.03,3.26,2.49,-0.58,-1.35,-2.12,-2.89,-3.66,-6.4,-7.17,-7.94,-8.71,-9.48,-11.97,-12.74,-13.51,-14.28,-15.05,-17.59,-18.36,-19.13,-19.9,-20.67],"w":0.78}}},
    /* how a rack's sensor is read and when its alarm is raised, and the source priorities the site maps to severity */
    rackSensor: { pollS: 60, onDelayPolls: 2 },
    /* the last 24 h of a rack's four sensors, one reading every 15 min; the wobble is each sensor's steady noise, C; a rack that rose runs up over the last hour */
    rackDay: { points: 96, stepMin: 15, wobbleC: { top: 0.35, mid: 0.3, bot: 0.25, out: 0.4 }, riseShare: { top: 1, mid: 0.6, bot: 0.35, out: 1.2 } },
    rackUnits: 42, rackContents: CONTENTS, rackFitted: FITTED, rackWorkOrders: RACK_WOS,
    /* an order that is open now, named by what it is for */
    openOrders: { 'RK-DC-H2-E16': [ { id: 'WO-7311', status: 'asgn', ago: 13, en: 'Row E airflow check after the chiller trip (blanking panels, floor grilles)', ar: 'فحص تدفق الهواء في الصف E بعد فصل المبرد (ألواح التغطية، شبكات الأرضية)' } ] },
    /* the maintenance system EKO sends a request to and reads back (demo): how often, when a new request is due, the numbering */
    cafm: { pollMin: 15, dueH: 24, afterWo: 7300,
      /* the demo close: minutes after the press for what the CAFM and the plant would report, what the inlet settles at, and the technician's note */
      close: { stepsMin: { accepted: 2, prog: 7, done: 31, below: 38, normal: 40, closed: 46 }, inletC: 25.4, midC: 25.3,
        notes: {
          inlet: { en: 'Checked the rack front and refitted the blanking panels in its free positions, so warm exhaust air no longer reaches the inlets.', ar: 'فحص واجهة الخزانة وإعادة تركيب ألواح التغطية في مواضعها الفارغة، فلم يعد الهواء الساخن الخارج يصل إلى مداخل الهواء.' },
          strip: { en: 'Reseated the power cords of two servers on the lighter strip.', ar: 'إعادة تثبيت كابلات الطاقة لخادمين على الشريط الأخف.' },
          stale: { en: 'Reseated the top sensor cable; the DCIM point reads again.', ar: 'إعادة تثبيت كابل المستشعر العلوي؛ نقطة DCIM تقرأ من جديد.' }
        } } },
    /* the site's procedure for each kind of rack alarm (demo text) */
    procedures: {
      inlet: { en: "Check the rack's blanking panels and the floor grilles in front of it; if the alarm was raised after an upstream trip, follow that trip in the Alarm Center.", ar: 'افحص ألواح التغطية في الخزانة وشبكات الأرضية أمامها؛ وإذا صدر الإنذار بعد فصل في المنبع، فتابع ذلك الفصل في مركز الإنذارات.' },
      strip: { en: 'Check the cords and power supplies of the servers on the lighter strip; book it with the next visit to the rack.', ar: 'افحص كابلات ومزودات طاقة الخوادم على الشريط الأخف؛ وأدرجه في الزيارة التالية للخزانة.' },
      stale: { en: "Check the sensor's cable and its DCIM point; the middle and bottom sensors still read.", ar: 'افحص كابل المستشعر ونقطته في DCIM؛ ما زال المستشعران الأوسط والسفلي يقرآن.' }
    },
    priorities: { high: 'P2', critical: 'P1', first: 'P1', last: 'P5' },
    work,
    /* open work orders on equipment with no alarm record of their own, minutes ago */
    otherOrders: [ { id: 'WO-7288', asset: 'CH-DC-GF-05', ago: DAY + 360 }, { id: 'PM-7295', asset: 'GEN-DC-GF-04', ago: 3 * DAY } ],
    /* What happened: the connected systems, how far apart each one's readings are (seconds), how far each kind of time
       stamp can be out (seconds, assumed), and the name the sample acknowledgements carry */
    records: { sources: ['BMS', 'EPMS', 'DCIM', 'CMMS'], readS: { BMS: 300, EPMS: 60, DCIM: 60, CMMS: 300 },
      timeS: { dev: 1, trend: 13, min: 60, bms: 2, epms: 2, dcim: 60, cmms: 300, ack: 1, ser: 0.001 }, shiftWho: 'Shift engineer',
      /* The sequence of events recorder (SER) rows of the utility loss: every row, its time and its point are ASSUMED for the demo
         (no recorder is connected). dt is milliseconds after the loss instant (the power event's 'lost' step); step is the ladder
         row the recorder row sits in the second of; main marks the row whose stamp the ladder record takes in Milliseconds.
         ansi: IEEE C37.2 device numbers (27 undervoltage relay, 52 AC circuit breaker). clock.source null would put
         "recorder clock offset" on the Not known list. */
      ser: { recorder: 'SER-MAIN', resMs: 1, clock: { source: 'GPS master, IEEE 1588', assumed: true },
        rows: [
          { dt: 12,    step: 'lost',        dev: ['UTIL-01'], ansi: '27', k: 'uvPick' },
          { dt: 46,    step: 'lost',        dev: ['UTIL-01'], ansi: '27', k: 'uvTrip', main: true },
          { dt: 81,    step: 'lost',        dev: ['UTIL-01'], ansi: '52', k: 'brkOpen' },
          { dt: 97,    step: 'onBattery',   dev: ['UPS-1A', 'UPS-1B', 'UPS-2A', 'UPS-2B'], k: 'upsInLost' },
          { dt: 99,    step: 'onBattery',   dev: ['UPS-1A', 'UPS-1B', 'UPS-2A', 'UPS-2B'], k: 'upsBatt', main: true },
          { dt: 1003,  step: 'startSignal', dev: ['ATS-A'], k: 'genStart', main: true },
          { dt: 1006,  step: 'startSignal', dev: ['ATS-B'], k: 'genStart' },
          { dt: 1009,  step: 'startSignal', dev: ['ATS-M'], k: 'genStart', assumedEq: true },
          { dt: 8412,  step: 'genReady',    dev: ['GEN-DC-GF-01'], devNote: 'GEN-DC-GF-01 to 12', k: 'genReady', main: true },
          { dt: 10102, step: 'transfer',    dev: ['ATS-A'], k: 'atsGen', main: true },
          { dt: 10105, step: 'transfer',    dev: ['ATS-B'], k: 'atsGen' },
          { dt: 10131, step: 'transfer',    dev: ['ATS-M'], k: 'atsGen', assumedEq: true }
        ] } },
    /* What happened: the dependency map past the power links (cooling, every link of it assumed until a site schematic
       is imported), what is declared about the map, and what the site does not connect. settleS: how long after a
       path is back to normal an event can still belong to it, seconds (assumed) */
    depends: {
      daysOld: 37, links: 55, assumed: 21, settleS: { power: 120, cool: 900 },
      /* a position that is not monitored: its records are read from these */
      inferred: { 'ATS-M': ['ATS-A', 'ATS-B'] },
      cooling: { loop: { id: 'CHW-LOOP', en: 'Chilled water loop', ar: 'حلقة المياه المبردة' },
        chillers: ['01', '02', '03', '04', '05', '06'].map(n => 'CH-DC-GF-' + n), standby: ['CH-DC-GF-02'], halls: ['H1W', 'H1E', 'H2W', 'H2E'] },
      unmonitoredN: 8,
      unmonitored: { en: '8 devices on the single line are not monitored (MV breaker, LV incomers A and B, BC-LV, four maintenance bypasses)',
        ar: '8 أجهزة في المخطط الأحادي غير مراقبة (قاطع الجهد المتوسط، ومدخلا الجهد المنخفض A وB، وBC-LV، وأربعة ممرات صيانة جانبية)' },
      notConnected: { en: 'access control, the fire panel, CCTV, the IT systems (servers and network)',
        ar: 'التحكم في الدخول، ولوحة الحريق، وCCTV، وأنظمة تقنية المعلومات (الخوادم والشبكة)' }
    },
    /* the Schematic: what the drawing shows that no other page reads. The rooms and the halls each serves, the roof
       fans, each chiller's load and leaving water temperature, the short figure a mark carries, the illustrative
       liquid cooled row, and what the page says about its own sources */
    schematic: {
      rooms: [ { en: 'Electrical room, Data Hall 1', ar: 'غرفة كهرباء، قاعة البيانات 1', halls: ['H1W', 'H1E'] },
        { en: 'Electrical room, Data Hall 2', ar: 'غرفة كهرباء، قاعة البيانات 2', halls: ['H2W', 'H2E'] } ],
      header: 'CHW-HDR',
      supply: { H1W: 'SA-H1W', H1E: 'SA-H1E', H2W: 'SA-H2W', H2E: 'SA-H2E' },
      chw: { supplyC: 7, returnC: 9.6, limitC: 21, pumpsKw: 46, setC: 19, needs: 4 },
      fans: { total: 20, prefix: 'FAN-DC-RF-', en: 'duty assumed: hall ventilation', ar: 'المهمة مفترضة: تهوية القاعات' },
      chillers: { 'CH-DC-GF-01': { loadPct: 48, leavingC: 6.9 }, 'CH-DC-GF-02': { loadPct: 0, leavingC: 7.1, approachK: 9.2 },
        'CH-DC-GF-03': { loadPct: 0, noFlowEn: 'No flow (isolation valve closed, assumed)', noFlowAr: 'لا تدفق (صمام العزل مغلق، مفترض)' },
        'CH-DC-GF-04': { loadPct: 48, leavingC: 7.0 }, 'CH-DC-GF-05': { loadPct: 48, leavingC: 7.0, approachK: 13.1, limitK: 15 }, 'CH-DC-GF-06': { loadPct: 48, leavingC: 7.1 } },
      /* each UPS: its rating, input now, battery strings, and the minutes it would hold at its design load */
      ups: { mode: { en: 'Double conversion', ar: 'تحويل مزدوج' }, ratedKw: 2200, strings: 5, minMin: 10,
        inputKw: { 'UPS-1A': 845, 'UPS-1B': 287, 'UPS-2A': 708, 'UPS-2B': 708 }, designMin: { 'UPS-2B': 8.4 } },
      racksUsed: { H1W: 69, H1E: 70, H2W: 79, H2E: 85 },
      /* where each kind of value comes from, and how often */
      sources: {
        bms: { en: 'BMS, demo feed, every 5 min; alarms by BACnet event notification', ar: 'BMS، تغذية العرض، كل 5 د؛ الإنذارات بإشعار أحداث BACnet' },
        epms: { en: 'EPMS, power monitoring demo feed, every 60 s', ar: 'EPMS، تغذية مراقبة الطاقة للعرض، كل 60 ث' },
        dcim: { en: 'DCIM, rack sensors (demo engine; DCIM in production), every 60 s', ar: 'DCIM، مستشعرات الخزائن (محرك العرض؛ DCIM في الإنتاج)، كل 60 ث' },
        gen: { en: 'EPMS, generator controllers every 13 s (assumed)', ar: 'EPMS، وحدات تحكم المولدات كل 13 ث (مفترض)' },
        atsM: { en: 'Assumed, no point: state inferred from ATS-A and ATS-B; load from the mechanical board meters', ar: 'مفترض، بلا نقطة: الحالة مستنتجة من ATS-A وATS-B؛ الحمل من عدادات اللوحة الميكانيكية' }
      },
      marks: { 'CH-DC-GF-05': { en: 'Approach 13.1 K', ar: 'الاقتراب 13.1 K' }, 'RK-DC-H1-B10': { stripPct: 78 } },
      aipod: { cdus: [ { id: 'CDU-AI-01', duty: true }, { id: 'CDU-AI-02', duty: false } ], racks: 8, first: 'RK-AI-01', last: 'RK-AI-08',
        supplyC: 42, returnC: 52, flowLpm: 1224, approachK: 4,
        about: [ { en: 'Coolant distribution, illustrative; adds no alarm and no kW to the site', ar: 'توزيع سائل التبريد، توضيحي؛ لا يضيف إنذارا ولا كيلوواط إلى الموقع' },
          { en: 'Approach: secondary supply less facility supply; large CDUs are rated at about 4 K', ar: 'الاقتراب: الإمداد الثانوي ناقص إمداد المنشأة؛ وتُصنَّف وحدات CDU الكبيرة عند نحو 4 ك' },
          { en: 'Illustrative configuration on demo data, to show how EKO represents this equipment. Not a production site.', ar: 'تهيئة توضيحية على بيانات العرض، لبيان كيف يعرض EKO هذه المعدات. ليست موقعا إنتاجيا.' } ],
        en: 'Liquid cooled row (illustrative)', ar: 'صف مبرد بالسائل (توضيحي)',
        noteEn: 'Illustrative · demo data · not in the power chain or the IT totals', noteAr: 'توضيحي · بيانات عرض · ليس في سلسلة الطاقة ولا في مجاميع تقنية المعلومات' },
      about: [
        { en: "Read only. How the site's systems connect, from the dependency map, dated {date}, and the assumed single line. Status colours come from the alarm records, the same as on every page.",
          ar: 'للقراءة فقط. كيف تتصل أنظمة الموقع، من خريطة الاعتماد المؤرخة {date} والمخطط أحادي الخط المفترض. ألوان الحالة من سجلات الإنذار، كما في كل الصفحات.' },
        { en: 'Sources: BMS for cooling, EPMS for power, DCIM for racks and rack sensors.', ar: 'المصادر: BMS للتبريد، و EPMS للطاقة، و DCIM للخزائن ومستشعراتها.' },
        { en: 'Not connected on this site: fire alarm, access control, CCTV.', ar: 'غير متصل في هذا الموقع: إنذار الحريق، والتحكم في الدخول، والدوائر التلفزيونية المغلقة.' },
        { en: "Dashed: assumed, not from the site drawing. All cooling links are assumed until a site schematic is imported. The halls have in-hall cooling units (CRAH), not in the 3D model and with no points on this site: each hall's supply air point stands in for them.",
          ar: 'متقطع: مفترض، ليس من مخطط الموقع. كل روابط التبريد مفترضة حتى يُستورد مخطط الموقع. للقاعات وحدات تبريد داخلية (CRAH) ليست في النموذج ثلاثي الأبعاد ولا نقاط لها في هذا الموقع: نقطة هواء الإمداد في كل قاعة تقوم مقامها.' },
        { en: 'Chilled water pumps: a power figure in the site data with no equipment record, so they are not drawn.', ar: 'مضخات المياه المبردة: رقم طاقة في بيانات الموقع دون سجل معدة، لذا لا تُرسم.' }
      ]
    },
    redundancy: [
      { id: 'chillers', assets: ['01', '02', '03', '04', '05', '06'].map(n => 'CH-DC-GF-' + n), spare: 1,
        nowEn: 'N+1 since {t} (CH-DC-GF-03 tripped), was N+2', nowAr: 'N+1 منذ {t} (فصل CH-DC-GF-03)، كان N+2', sinceAgo: 38,
        en: 'N+1 available. 4 running, 1 standing by, 1 tripped.', ar: 'N+1 متاح. 4 تعمل، 1 في الاستعداد، 1 مفصول.' },
      { id: 'generators', assets: ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(n => 'GEN-DC-GF-' + n), spare: 2,
        nowEn: 'N+2 available', nowAr: 'N+2 متاح',
        en: 'N+2 available. 12 of 12 standing by.', ar: 'N+2 متاح. 12 من 12 في الاستعداد.' },
      { id: 'ups', assets: ['UPS-1A', 'UPS-1B', 'UPS-2A', 'UPS-2B'], spare: 1,
        nowEn: 'A and B feeds available; UPS-2B on 4 of 5 battery strings', nowAr: 'التغذيتان A وB متاحتان؛ UPS-2B على 4 من 5 سلاسل بطاريات',
        en: 'A and B feeds available. UPS-2B on 4 of 5 battery strings.', ar: 'التغذيتان A وB متاحتان. UPS-2B على 4 من 5 سلاسل بطاريات.' }
    ],
    figures: {
      it: { value: 2.38, decimals: 2, unit: 'MW', change: 1, changeUnit: 'kW', trend: wave(2.38, 0.02, 24),
        en: 'The racks of the four halls at this minute, of 4.0 MW design.', ar: 'حمل خزائن القاعات الأربع في هذه الدقيقة، من تصميم 4.0 م.و.' },
      pue: { value: 1.44, decimals: 2, unit: '', change: 0, changeUnit: '', trend: [1.43, 1.42, 1.43, 1.42, 1.42, 1.43, 1.43, 1.44, 1.44, 1.45, 1.44, 1.44],
        en: 'Energy in over IT energy, last 60 minutes. Not an annual figure.', ar: 'الطاقة الداخلة على طاقة تقنية المعلومات خلال آخر 60 دقيقة. ليس رقما سنويا.' },
      inlet: { value: 31.1, decimals: 1, unit: '°C', change: 5.6, changeUnit: '°C', asset: 'RK-DC-H2-E15', trend: [25.5, 23.1, 22.8, 23, 22.9, 23.2, 22.8, 23, 22.9, 23.1, 26.4, 31.1],
        en: 'Hottest rack inlet. Recommended up to 27 °C, allowable 32 °C (ASHRAE TC 9.9).', ar: 'أعلى حرارة دخول خزانة. الموصى به حتى 27 °م والمسموح 32 °م (ASHRAE TC 9.9).' },
      ups: { value: 25, decimals: 0, unit: 'min', change: 0, changeUnit: 'min', asset: 'UPS-2B', trend: wave(25, 0.8, 24),
        en: 'Lowest battery time at the present load, estimated. Holds while conditions stay as now. Not a forecast.', ar: 'أقل زمن بطارية عند الحمل الحالي، تقديري. يصح ما دامت الظروف كما هي. ليس توقعا.' },
      fuel: { value: 19.3, decimals: 1, unit: 'h', change: -0.2, changeUnit: 'h', asset: 'GEN-DC-GF-08', trend: [19.5, 19.5, 19.5, 19.5, 19.5, 19.5, 19.5, 19.5, 19.5, 19.5, 19.3, 19.3],
        en: 'The first generator set to run dry at the present load, calculated with an assumed burn rate. Holds while conditions stay as now. Not a forecast.', ar: 'أول مولد ينفد وقوده عند الحمل الحالي، محسوب بمعدل استهلاك مفترض. يصح ما دامت الظروف كما هي. ليس توقعا.' },
      mttr: { value: 65.3, decimals: 1, unit: 'h', captionEn: 'last 90 days · 57 corrective orders', captionAr: 'آخر 90 يوما · 57 أمر عمل تصحيحي',
        en: 'Mean time a corrective work order stays open, raised to closed. Not a mean time to restoration.', ar: 'متوسط بقاء أمر العمل التصحيحي مفتوحا من الإنشاء حتى الإغلاق. ليس متوسط زمن الاستعادة.' },
      wue: { textEn: 'Not metered', textAr: 'غير مقاس', captionEn: 'Air cooled chillers; no evaporative cooling water', captionAr: 'مبردات هوائية؛ لا مياه تبريد تبخيري',
        en: 'This site has no water meter, so no figure is shown.', ar: 'لا يوجد عداد مياه في هذا الموقع، لذلك لا يعرض رقم.' }
    }
  };

  return { families, site, records, upkeep };
})();
