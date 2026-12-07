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
    board: ['Mechanical board', 'لوحة الميكانيكا']
  };

  const halls = [
    { id: 'H1W', en: 'Data Hall 1 West', ar: 'قاعة البيانات 1 الغربية', itKw: 515, capKw: 1000, inletC: 22.6, feeds: 'AB', powerHeadKw: 485, coolHeadKw: 514 },
    { id: 'H1E', en: 'Data Hall 1 East', ar: 'قاعة البيانات 1 الشرقية', itKw: 536, capKw: 1000, inletC: 22.8, feeds: 'A', planned: true, powerHeadKw: 464, coolHeadKw: 493 },
    { id: 'H2W', en: 'Data Hall 2 West', ar: 'قاعة البيانات 2 الغربية', itKw: 577, capKw: 1000, inletC: 22.4, feeds: 'AB', powerHeadKw: 424, coolHeadKw: 450 },
    { id: 'H2E', en: 'Data Hall 2 East', ar: 'قاعة البيانات 2 الشرقية', itKw: 748, capKw: 1000, inletC: 31.1, feeds: 'AB', racksAbove: 15, powerHeadKw: 252, coolHeadKw: 0 }
  ];

  /* kind says what state the equipment is in: tripped, stopped, degraded, stale (sensor silent), or condition
     (a reading outside its limit while the equipment still runs). causedBy: raised after that equipment's alarm. */
  const RECORDS = [
    { asset: 'CH-DC-GF-03', type: 'chiller', fam: 'cool', sev: 'critical', kind: 'tripped', ago: 38, ack: 36, level: 'ground', shortEn: 'tripped', shortAr: 'مفصول',
      en: 'Chiller tripped (BMS record: compressor trip, high discharge pressure)', ar: 'فُصل المبرد (سجل BMS: فصل الضاغط، ضغط تفريغ مرتفع)' },
    { asset: 'SA-H2E', type: 'air', fam: 'cool', sev: 'high', kind: 'condition', ago: 23, hall: 'H2E', level: 'hall', causedBy: 'CH-DC-GF-03',
      en: 'Supply air above its limit in Data Hall 2 East', ar: 'هواء الإمداد فوق حده في قاعة البيانات 2 الشرقية' },
    { asset: 'FAN-DC-RF-07', type: 'fan', fam: 'cool', sev: 'high', kind: 'stopped', ago: 95, ack: 89, level: 'roof',
      en: 'Roof fan stopped on its motor overload', ar: 'توقفت مروحة السطح عند حماية الحمل الزائد للمحرك' },
    { asset: 'CH-DC-GF-05', type: 'chiller', fam: 'cool', sev: 'medium', kind: 'condition', ago: 11 * DAY + 600, ack: 11 * DAY + 565, level: 'ground',
      en: 'Condenser approach rising toward its limit', ar: 'تقارب المكثف يرتفع نحو حده' },
    { asset: 'UPS-2B', type: 'ups', fam: 'power', sev: 'medium', kind: 'degraded', ago: DAY + 420, ack: DAY + 400, level: 'ground', shortEn: '4 of 5 strings', shortAr: '4 من 5 سلاسل',
      en: 'UPS battery string out of service (high internal resistance)', ar: 'سلسلة بطاريات UPS خارج الخدمة (مقاومة داخلية مرتفعة)' },
    ...['09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'].map((n, i) => (
      { asset: 'RK-DC-H2-E' + n, type: 'rack', fam: 'it', sev: 'high', kind: 'condition', ago: 20 + (i * 5) % 7, hall: 'H2E', level: 'hall', causedBy: 'CH-DC-GF-03',
        en: 'Rack inlet above the recommended envelope', ar: 'دخول الخزانة فوق النطاق الموصى به' })),
    { asset: 'RK-DC-H1-B10', type: 'rack', fam: 'it', sev: 'medium', kind: 'condition', ago: 150, hall: 'H1W', level: 'hall',
      en: 'Strip B carries 5.8 of 7.4 kW (imbalance limit 60 %, site rule assumed)', ar: 'الشريط B يحمل 5.8 من 7.4 ك.و (حد عدم التوازن 60 %، قاعدة الموقع مفترضة)' },
    { asset: 'RK-DC-H2-B12', type: 'rack', fam: 'it', sev: 'medium', kind: 'stale', ago: 21, hall: 'H2W', level: 'hall',
      en: 'Rack inlet sensor not reporting', ar: 'مستشعر دخول الخزانة لا يرسل قراءات' },
    { asset: 'ACU-DC-GF-01', type: 'acu', fam: 'cool', sev: 'medium', kind: 'condition', ago: 200, shelvedFor: 180, level: 'ground',
      en: 'Telecom shelter air conditioner filter dirty', ar: 'مرشح مكيف غرفة الاتصالات متسخ' }
  ];

  /* a planned maintenance window that is open now */
  const work = [ { asset: 'PDU-H1E-B', type: 'pdu', level: 'hall', hall: 'H1E', wo: 'WO-7299', startedAgo: 90, endsIn: 150 } ];

  /* fresh records for one dashboard session: the dashboard changes them (acknowledge, shelve) */
  function records(now){
    const iso = min => new Date(now - min * 60000).toISOString();
    const alarms = RECORDS.map(r => {
      const who = 'Shift engineer';
      return Object.assign({
        id: 'dc-' + r.asset, asset: r.asset, sev: r.sev, fam: r.fam, sys: SYS[r.fam], cat: 'sys', kind: r.kind,
        plainEn: r.en, plainAr: r.ar, techEn: r.en, techAr: r.ar, locEn: r.asset, locAr: r.asset, shortEn: r.shortEn, shortAr: r.shortAr,
        raisedAt: iso(r.ago), ack: r.ack ? { at: iso(r.ack), who } : null,
        lifecycle: [['Raised', '', true], ['Acknowledged', '', !!r.ack]]
      }, r.causedBy ? { causedBy: r.causedBy } : null,
        r.shelvedFor ? { shelved: { until: now + r.shelvedFor * 60000 } } : null);
    });
    const listed = new Set(RECORDS.concat(work).map(r => r.asset));
    const chain = power.nodes.filter(n => n.type && !listed.has(n.id)).map(n => ({ asset: n.id, type: n.type, level: n.level || 'ground', fam: 'power' }))
      .concat(power.gens.units.map(u => ({ asset: u.id, type: 'gen', level: 'ground', fam: 'power' })));
    const assets = RECORDS.concat(work, chain).map(r => {
      const own = alarms.filter(a => a.asset === r.asset);
      return { id: r.asset, sys: r.fam || 'power', hall: r.hall || null, st: own.some(a => !a.shelved) ? 'alarm' : 'ok',
        alarms: own.map(a => a.id), typeEn: TYPE[r.type][0], typeAr: TYPE[r.type][1],
        level: LEVEL[r.level][0], levelAr: LEVEL[r.level][1], zone: '', zoneAr: '', tags: [], params: [], activity: [] };
    });
    return { alarms, assets };
  }

  /* the power chain, left to right: sources, transfer, UPS, PDU, halls. col: the column; kW figures at this minute.
     A link is energised unless it says standby (ready, not carrying load) or off (de energised, in a window). */
  const power = {
    gens: { id: 'GEN', total: 12, ready: 12, spare: 2,
      units: ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(n => ({ id: 'GEN-DC-GF-' + n })),
      notes: [ { asset: 'GEN-DC-GF-04', en: 'test due in 6 h', ar: 'اختبار مستحق خلال 6 ساعات' },
        { asset: 'GEN-DC-GF-09', en: 'low load in tests', ar: 'حمل منخفض في الاختبارات' } ] },
    nodes: [
      { id: 'GEN', col: 0, kind: 'gens' },
      { id: 'UTIL-01', col: 0, type: 'util', kw: 3454, capKw: 6500 },
      { id: 'ATS-A', col: 1, type: 'ats', feed: 'A', kwIn: 1552 },
      { id: 'ATS-M', col: 1, type: 'board', kind: 'board', kw: 906 },
      { id: 'ATS-B', col: 1, type: 'ats', feed: 'B', kwIn: 995 },
      { id: 'UPS-1A', col: 2, type: 'ups', feed: 'A', kw: 805, pct: 37, batteryMin: 27 },
      { id: 'UPS-2A', col: 2, type: 'ups', feed: 'A', kw: 672, pct: 31, batteryMin: 32 },
      { id: 'UPS-1B', col: 2, type: 'ups', feed: 'B', kw: 262, pct: 12, batteryMin: 83 },
      { id: 'UPS-2B', col: 2, type: 'ups', feed: 'B', kw: 672, pct: 31, batteryMin: 25 },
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
    ]
  };

  const wave = (base, swing, n) => Array.from({ length: n }, (_, i) => +(base + swing * Math.sin(i / n * Math.PI * 2)).toFixed(3));

  const site = {
    halls,
    power,
    band: { recommendedC: [18, 27], allowableC: 32 },
    work,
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
      inlet: { value: 31.1, decimals: 1, unit: '°C', change: 0.6, changeUnit: '°C', asset: 'RK-DC-H2-E15', trend: [22.9, 23.1, 22.8, 23, 22.9, 23.2, 22.8, 23, 22.9, 23.1, 26.4, 31.1],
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

  return { families, site, records };
})();
