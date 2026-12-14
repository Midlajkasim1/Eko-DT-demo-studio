/* Data Centre plug-in: FIN data. The pages show the equipment the project lists in Settings > Data Mapping > Data Centre Equipment,
   each reading from the FIN point chosen for it there.
   Live: each Data Centre page shows the FIN equipment that belongs to it, and only FIN's readings ("--" where FIN has none).
   A page FIN has nothing for keeps "Not configured". Live + Demo: a page FIN has data for opens on it, with a switch to the demo's own view; the others show the demo. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || P.WIDGETS.dcSummary.dcLive) return;
  const { esc, active, worstFirst, raisedMs } = U;
  const C = () => window.EKO_C;
  const mode = ((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {}).mode;

  const WORDS = {
    /* kinds */
    chiller: ['Chillers', 'المبردات'], cdu: ['Liquid cooling units (CDU)', 'وحدات التبريد السائل (CDU)'], crah: ['CRAH units', 'وحدات CRAH'],
    fcw: ['Fan coil walls', 'جدران ملفات المراوح'], rtu: ['Rooftop units', 'وحدات السطح'], vav: ['VAV units', 'وحدات VAV'], fd: ['Fire dampers', 'مخمدات الحريق'],
    ups: ['UPS', 'وحدات UPS'], upsdb: ['UPS boards', 'لوحات UPS'], pdu: ['PDUs', 'وحدات PDU'], mdb: ['Main boards (MDB)', 'اللوحات الرئيسية (MDB)'],
    smdb: ['Sub-main boards', 'اللوحات الفرعية الرئيسية'], mcc: ['Motor control centres', 'مراكز التحكم بالمحركات'], db: ['Distribution boards', 'لوحات التوزيع'],
    tx: ['Transformers', 'المحولات'], rmu: ['Ring main unit', 'وحدة الحلقة الرئيسية'], ats: ['Transfer switch', 'مفتاح التحويل'], gen: ['Generators', 'المولدات'],
    rack: ['Racks', 'الخزائن'], hall: ['Data halls', 'قاعات البيانات'], rth: ['Room sensors', 'مستشعرات الغرف'],
    /* columns */
    unit: ['Equipment', 'المعدة'], state: ['State', 'الحالة'], load: ['Load', 'الحمل'], power: ['Power', 'القدرة'], supply: ['Supply', 'الإمداد'], ret: ['Return', 'الراجع'],
    supplyW: ['Water supply', 'إمداد المياه'], returnW: ['Water return', 'راجع المياه'], setp: ['Set point', 'نقطة الضبط'], flow: ['Flow', 'التدفق'], cooling: ['Cooling', 'التبريد'],
    rated: ['Rated', 'المقنن'], used: ['Used', 'المستخدم'], cop: ['COP', 'معامل الأداء'], dt: ['Delta T', 'فرق الحرارة'], hours: ['Run hours', 'ساعات التشغيل'], pump: ['Pump speed', 'سرعة المضخة'],
    fan: ['Fan speed', 'سرعة المروحة'], valve: ['Valve', 'الصمام'], filter: ['Filter drop', 'هبوط الفلتر'], dew: ['Dew point', 'نقطة الندى'],
    leak: ['Leak', 'التسرب'], approach: ['Approach', 'التقارب'], dp: ['Pressure difference', 'فرق الضغط'], facS: ['Facility supply', 'إمداد المنشأة'], facR: ['Facility return', 'راجع المنشأة'],
    airS: ['Supply air', 'هواء الإمداد'], airR: ['Return air', 'الهواء الراجع'], hum: ['Return humidity', 'رطوبة الراجع'], airflow: ['Airflow', 'تدفق الهواء'], cont: ['Containment', 'ضغط الحجرة'],
    zone: ['Zone', 'المنطقة'], damper: ['Damper', 'المخمد'], outside: ['Outside air', 'الهواء الخارجي'], fire: ['Fire signal', 'إشارة الحريق'], battery: ['Battery', 'البطارية'], runtime: ['Battery time', 'زمن البطارية'],
    voltB: ['Battery voltage', 'جهد البطارية'], voltI: ['Input voltage', 'جهد الدخل'], voltO: ['Output voltage', 'جهد الخرج'], inP: ['Input power', 'قدرة الدخل'], outP: ['Output power', 'قدرة الخرج'],
    eff: ['Efficiency', 'الكفاءة'], upsMode: ['Mode', 'الوضع'], breaker: ['Breaker', 'القاطع'], amps: ['Current', 'التيار'], volt: ['Voltage', 'الجهد'], hz: ['Frequency', 'التردد'],
    pf: ['Power factor', 'معامل القدرة'], chL: ['Chillers', 'المبردات'], rtuL: ['Rooftop units', 'وحدات السطح'], crahL: ['CRAH units', 'وحدات CRAH'], fcwL: ['Fan walls', 'جدران المراوح'], lifeL: ['Life safety', 'سلامة الأرواح'],
    lightL: ['Lighting', 'الإنارة'], smallL: ['Small power', 'القدرة الصغيرة'], cduL: ['CDU units', 'وحدات CDU'], mv: ['Primary voltage', 'الجهد الابتدائي'], lv: ['Secondary voltage', 'الجهد الثانوي'], winding: ['Winding', 'الملف'],
    src1: ['Source 1', 'المصدر 1'], src2: ['Source 2', 'المصدر 2'], srcA: ['Source A', 'المصدر A'], srcB: ['Source B', 'المصدر B'], onSrc: ['On source', 'على المصدر'], auto: ['Auto mode', 'الوضع التلقائي'],
    fuel: ['Fuel', 'الوقود'], coolant: ['Coolant', 'سائل التبريد'], startV: ['Start battery', 'بطارية البدء'], top: ['Inlet top', 'الدخول الأعلى'], mid: ['Inlet middle', 'الدخول الأوسط'], bot: ['Inlet bottom', 'الدخول الأسفل'],
    out: ['Outlet', 'الخروج'], pA: ['Power A', 'القدرة A'], pB: ['Power B', 'القدرة B'], points: ['Readings', 'القراءات'],
    /* states */
    alarm: ['Alarm', 'إنذار'], run: ['Running', 'يعمل'], stop: ['Stopped', 'متوقف'], normal: ['Normal', 'طبيعي'], noData: ['No reading', 'لا قراءة'],
    on: ['On', 'تشغيل'], off: ['Off', 'إيقاف'], yes: ['Yes', 'نعم'], no: ['No', 'لا'], ok: ['OK', 'سليم'], avail: ['Available', 'متاح'], unavail: ['Not available', 'غير متاح'],
    /* figures */
    kCool: ['Cooling output, chillers', 'خرج التبريد، المبردات'], kCoolP: ['Cooling power', 'قدرة التبريد'], kChw: ['Chilled water supply', 'إمداد المياه المبردة'], kMdb: ['Main board power', 'قدرة اللوحة الرئيسية'],
    kUps: ['UPS output', 'خرج UPS'], kPdu: ['PDU load', 'حمل PDU'], kBat: ['Lowest battery time', 'أقل زمن بطارية'], kBatC: ['Lowest battery charge', 'أقل شحن بطارية'], kAir: ['Warmest hall return air', 'أدفأ هواء راجع'],
    kOut: ['Outside air', 'الهواء الخارجي'], kCop: ['Chiller COP, average', 'متوسط معامل أداء المبردات'], kLoad: ['Chiller load, average', 'متوسط حمل المبردات'], kChRun: ['Chillers running', 'المبردات العاملة'],
    kCdu: ['Liquid cooling output', 'خرج التبريد السائل'], kUpsE: ['UPS efficiency, average', 'متوسط كفاءة UPS'], kPf: ['Power factor, average', 'متوسط معامل القدرة'], kGen: ['Generator', 'المولد'], kSrc: ['Transfer switch on', 'مفتاح التحويل على'],
    kEq: ['Equipment mapped', 'المعدات المربوطة'], kRead: ['Equipment with readings', 'معدات لها قراءات'], kPts: ['Readings received', 'القراءات المستلمة'], kNone: ['Equipment without readings', 'معدات بلا قراءات'], kTx: ['Hottest transformer winding', 'أسخن ملف محول'],
    kInlet: ['Hottest rack inlet', 'أعلى دخول خزانة'], kEnv: ['Time in the recommended envelope', 'الوقت ضمن النطاق الموصى به'], kPue: ['PUE', 'PUE'], kCue: ['CUE', 'CUE'],
    kCoolIt: ['Cooling per kW of IT', 'التبريد لكل ك.و من تقنية المعلومات'], kCo2: ['CO2, this month', 'CO2 هذا الشهر'], kWue: ['WUE', 'WUE'], kWater: ['Water use, this month', 'استهلاك المياه هذا الشهر'],
    kFac: ['Facility energy, this month', 'طاقة المنشأة هذا الشهر'], kIt: ['IT energy, this month', 'طاقة تقنية المعلومات هذا الشهر'], kPeak: ['Peak demand, this month', 'ذروة الطلب هذا الشهر'],
    kGenP: ['Generator output', 'خرج المولدات'], kGenF: ['Lowest generator fuel', 'أقل وقود مولد'], kGenT: ['Hottest generator coolant', 'أسخن سائل تبريد مولد'], kGenV: ['Lowest start battery voltage', 'أقل جهد لبطارية البدء'],
    kItLoad: ['IT load', 'حمل تقنية المعلومات'], kFuelA: ['Fuel autonomy', 'مدة كفاية الوقود'], kMttr: ['Mean work order duration', 'متوسط مدة أمر العمل'],
    kUpsFeeds: ['UPS feeds', 'تغذيات UPS'], kHallFeeds: ['Hall feeds', 'تغذيات القاعات'], kTop: ['Most loaded hall', 'القاعة الأعلى حملاً'],
    kDays: ['Days to 80 percent power', 'الأيام حتى 80 بالمئة من القدرة'], kStranded: ['Stranded capacity', 'السعة المعطلة'],
    kTcsS: ['TCS supply', 'إمداد TCS'], kTcsR: ['TCS return', 'راجع TCS'], kTcsF: ['TCS flow', 'تدفق TCS'], kTcsDp: ['TCS differential pressure', 'فرق ضغط TCS'], kAppr: ['Approach', 'التقارب'],
    kGenAv: ['Generators available', 'المولدات المتاحة'], kGenNext: ['Next monthly test', 'الاختبار الشهري القادم'], kGenBank: ['Oldest load bank test', 'أقدم اختبار حمل'],
    kMpue: ['Period PUE', 'PUE للفترة'], kRate: ['Last 28 days run rate', 'معدل آخر 28 يومًا'],
    ofN: ['{a} of {n}', '{a} من {n}'], equip: ['Equipment', 'المعدات'], running: ['{a} of {n} running', '{a} من {n} تعمل'], normalN: ['{a} of {n} normal', '{a} من {n} طبيعية'],
    inAlarm: ['{n} in alarm', '{n} في إنذار'], read: ['FIN data, read at {t}', 'بيانات FIN، قُرئت {t}'], noAlarm: ['No active alarm in FIN.', 'لا إنذار نشط في FIN.'], alarms: ['Active alarms', 'الإنذارات النشطة'],
    switch: ['Data shown', 'البيانات المعروضة'], sLive: ['Live from FIN', 'مباشر من FIN'], sDemo: ['Demo', 'عرض تجريبي']
  };
  Object.entries(WORDS).forEach(([k, [en, ar]]) => { I.en['dc.lv.' + k] = en; I.ar['dc.lv.' + k] = ar; });
  const w = (E, k, vars) => U.t(E, 'dc.lv.' + k, vars);

  /* ---------------------------------------------------------------- FIN model */
  const fold = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  /* a point's ID without the project: "p:name:r:abc" and "p:{project}:r:abc" are the same point */
  const refKey = ref => String(ref || '').replace(/^@/, '').replace(/^p:[^:]*:r:/, '');
  const mapping = () => (window.INJECTED_PROJECT_CONFIG || {}).dcEquipment || [];
  /* the equipment Data Mapping lists, each reading from the point chosen for it; nothing is matched by name */
  function build(assets, links){
    /* FIN's equipment carries finId; the demo's records do not */
    const byRef = new Map();
    (assets || []).filter(a => a && a.finId !== undefined && Array.isArray(a.points)).forEach(asset => asset.points.forEach(p => { if(p && p.id) byRef.set(refKey(p.id), { p, asset }); }));
    const list = !byRef.size ? [] : (links || mapping()).filter(m => m && m.type && (m.name || m.equip)).map(m => {
      const pts = new Map();
      let asset = null;
      Object.entries(m.points || {}).forEach(([field, ref]) => {
        const hit = byRef.get(refKey(ref));
        if(!hit) return;
        asset = asset || hit.asset;
        if(hit.p.reporting !== false) pts.set(fold(field), hit.p);
      });
      return { id: m.name || m.equip, kind: m.type, assetId: asset ? asset.id : null, asset: asset || { st: 'ok' }, pts };
    }).sort((x, y) => x.id.localeCompare(y.id, 'en', { numeric: true }));
    const by = {};
    list.forEach(q => { (by[q.kind] = by[q.kind] || []).push(q); });
    return { list, of: kind => by[kind] || [], get: id => list.find(q => fold(q.id) === fold(id)) || null };
  }
  const MODELS = new WeakMap();
  function fin(E){
    const a = E.data.assets || [], links = mapping();
    let m = MODELS.get(a);
    if(!m || m.links !== links) MODELS.set(a, m = { links, model: build(a, links) });
    return m.model;
  }
  const pt = (q, name) => q && q.pts.get(fold(name)) || null;
  const boolOf = (q, name) => { const p = pt(q, name); return p && typeof p.bool === 'boolean' ? p.bool : null; };
  const numOf = (q, name) => {
    const p = pt(q, name);
    if(!p || typeof p.bool === 'boolean') return null;
    const n = parseFloat(String(p.currentValue == null ? '' : p.currentValue).replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  };
  const textOf = (q, name) => { const p = pt(q, name), v = p && String(p.text || p.currentValue || '').trim(); return v && v !== '—' && v !== '--' ? v : null; };
  const unitOf = (q, name) => { const p = pt(q, name); return p && p.unit ? String(p.unit) : ''; };
  const sum = v => v.length ? v.reduce((a, b) => a + b, 0) : null;
  const avg = v => v.length ? sum(v) / v.length : null;
  const most = v => v.length ? Math.max(...v) : null;
  const least = v => v.length ? Math.min(...v) : null;
  const vals = (list, name) => list.map(q => numOf(q, name)).filter(v => v != null);
  /* a point that says the unit is in alarm while it is on */
  const ALARMS = ['AlarmStatus', 'IncomerTripStatus', 'TripStatus', 'LeakDetectionAlarm', 'HighTempAlarm', 'FireAlarmSignal'];
  const inAlarm = q => q.asset.st === 'alarm' || ALARMS.some(n => boolOf(q, n) === true);
  /* a unit's state: its word, the colour of its dot, and whether the word is FIN's own */
  function stateOf(q){
    if(inAlarm(q)) return ['alarm', 'critical'];
    if(!q.pts.size) return ['noData', 'neutral'];
    const run = boolOf(q, 'RunStatus');
    if(run != null) return run ? ['run', 'ok'] : ['stop', 'neutral'];
    const m = textOf(q, 'UPSMode');
    if(m && !/^normal$/i.test(m)) return [m, 'high', true];
    return m || ALARMS.some(n => boolOf(q, n) === false) ? ['normal', 'ok'] : ['noData', 'neutral'];
  }

  /* ------------------------------------------------------------------ tables */
  const shown = (v, u) => esc(U.num(v, Math.abs(v) >= 100 || Number.isInteger(v) ? 0 : Math.abs(v) < 5 ? 2 : 1)) + (u ? ` <small>${esc(u)}</small>` : '');
  const val = (q, name) => { const n = numOf(q, name); return n != null ? shown(n, unitOf(q, name)) : textOf(q, name) ? esc(textOf(q, name)) : '--'; };
  /* FIN's own word for the point's state when it has one, else this one */
  const flag = (name, on, off) => (E, q) => { const b = boolOf(q, name), p = pt(q, name); return b == null ? '--' : p.text && !/^(on|off|true|false)$/i.test(p.text) ? esc(p.text) : esc(w(E, b ? on : off)); };
  const used = (load, rated) => (E, q) => { const a = numOf(q, load), b = numOf(q, rated); return a == null || !b ? '--' : shown(Math.round(a / b * 100), '%'); };
  const breaker = flag('BreakerStatus', 'on', 'off'), incomer = flag('IncomerBreakerStatus', 'on', 'off'), leak = flag('LeakDetectionAlarm', 'alarm', 'ok');
  /* kind -> its columns: [heading, FIN point or a function] */
  const COLS = {
    chiller: [['load', 'ChillerLoad'], ['supplyW', 'CHWSTemp'], ['setp', 'CHWSTempSp'], ['returnW', 'CHWRTemp'], ['flow', 'CHWFlow'], ['cooling', 'CoolingOutput'], ['power', 'ActivePower'], ['cop', 'ChillerCOP'], ['hours', 'OperatingHours']],
    cdu: [['load', 'CDULoad'], ['cooling', 'CoolingOutput'], ['supply', 'TCSSupplyTemp'], ['setp', 'TCSSupplyTempSp'], ['ret', 'TCSReturnTemp'], ['flow', 'TCSFlow'], ['dp', 'TCSDiffPressure'], ['facS', 'FWSSupplyTemp'], ['facR', 'FWSReturnTemp'],
      ['approach', 'ApproachTemp'], ['valve', 'FWSValvePos'], ['pump', 'PumpSpeed'], ['filter', 'FilterDp'], ['dew', 'RoomDewPoint'], ['leak', leak], ['power', 'ActivePower']],
    crah: [['airS', 'SATAvg'], ['airR', 'RATAvg'], ['setp', 'RATSp'], ['hum', 'RAHum'], ['fan', 'FanSpeed'], ['valve', 'CHWValvePos'], ['cooling', 'CoolingOutput'], ['power', 'ActivePower'], ['leak', leak]],
    fcw: [['airS', 'SATAvg'], ['setp', 'SATSp'], ['airR', 'RATAvg'], ['hum', 'RAHum'], ['cont', 'ContainmentDP'], ['fan', 'FanSpeed'], ['valve', 'CHWValvePos'], ['cooling', 'CoolingOutput'], ['power', 'ActivePower'], ['leak', leak]],
    rtu: [['airS', 'SAT'], ['setp', 'SATSp'], ['airR', 'RAT'], ['outside', 'OATemp'], ['fan', 'SupplyFanSpeed'], ['airflow', 'SupplyAirFlow'], ['cooling', 'CoolingOutput'], ['power', 'ActivePower']],
    vav: [['zone', 'ZoneTemp'], ['setp', 'ZoneTempSp'], ['airflow', 'AirFlow'], ['damper', 'DamperPos']],
    fd: [['damper', flag('DamperStatus', 'on', 'off')], ['fire', flag('FireAlarmSignal', 'alarm', 'ok')]],
    ups: [['upsMode', 'UPSMode'], ['load', 'UPSLoad'], ['outP', 'OutputPower'], ['rated', 'RatedCapacity'], ['battery', 'BatteryCharge'], ['runtime', 'BatteryRuntime'], ['inP', 'InputPower'], ['eff', 'UPSEfficiency']],
    upsdb: [['breaker', incomer], ['power', 'ActivePower'], ['volt', 'Voltage']],
    pdu: [['breaker', breaker], ['power', 'ActivePower'], ['rated', 'RatedCapacity'], ['used', used('ActivePower', 'RatedCapacity')], ['amps', 'Current'], ['volt', 'Voltage']],
    mdb: [['breaker', incomer], ['power', 'ActivePower'], ['amps', 'Current'], ['volt', 'Voltage'], ['hz', 'Frequency'], ['pf', 'PowerFactor']],
    smdb: [['breaker', incomer], ['power', 'ActivePower'], ['chL', 'ChillerLoad'], ['rtuL', 'RTULoad'], ['crahL', 'CRAHLoad'], ['fcwL', 'FCWLoad'], ['cduL', 'CDULoad'], ['lifeL', 'LifeSafetyLoad'], ['lightL', 'LightingLoad'], ['smallL', 'SmallPowerLoad']],
    mcc: [['power', 'ActivePower'], ['amps', 'Current'], ['volt', 'Voltage']],
    db: [['power', 'ActivePower'], ['lightL', 'LightingLoad'], ['smallL', 'SmallPowerLoad']],
    tx: [['mv', 'PrimaryVoltage'], ['lv', 'SecondaryVoltage'], ['winding', 'WindingTemp']],
    rmu: [['breaker', breaker], ['src1', flag('Source1Sts', 'yes', 'no')], ['src2', flag('Source2Sts', 'yes', 'no')], ['volt', 'Voltage']],
    ats: [['onSrc', 'ActiveSource'], ['srcA', flag('SourceA_Available', 'avail', 'unavail')], ['srcB', flag('SourceB_Available', 'avail', 'unavail')]],
    gen: [['auto', flag('AutoMode', 'yes', 'no')], ['breaker', flag('GenBreakerStatus', 'on', 'off')], ['power', 'ActivePower'], ['volt', 'Voltage'], ['hz', 'Frequency'], ['fuel', 'FuelLevel'], ['coolant', 'CoolantTemp'], ['startV', 'StartBatteryVoltage']],
    rack: [['top', 'InletTempTop'], ['mid', 'InletTempMiddle'], ['bot', 'InletTempBottom'], ['out', 'OutletTemp'], ['pA', 'PowerA'], ['pB', 'PowerB'], ['power', 'RackTotalPower']]
  };
  /* the same equipment read another way on one page */
  const VIEWS = {
    capacity: { chiller: [['load', 'ChillerLoad'], ['cooling', 'CoolingOutput'], ['rated', 'ChillerCapacity']], cdu: [['load', 'CDULoad'], ['cooling', 'CoolingOutput'], ['rated', 'CoolingCapacity']],
      fcw: [['cooling', 'CoolingOutput'], ['rated', 'CoolingCapacity'], ['used', used('CoolingOutput', 'CoolingCapacity')]], crah: [['cooling', 'CoolingOutput'], ['rated', 'CoolingCapacity'], ['used', used('CoolingOutput', 'CoolingCapacity')]],
      ups: [['outP', 'OutputPower'], ['rated', 'RatedCapacity'], ['load', 'UPSLoad']] },
    eff: { chiller: [['cop', 'ChillerCOP'], ['load', 'ChillerLoad'], ['cooling', 'CoolingOutput'], ['power', 'ActivePower'], ['dt', 'CHWDeltaT']], ups: [['eff', 'UPSEfficiency'], ['load', 'UPSLoad'], ['inP', 'InputPower'], ['outP', 'OutputPower']] },
    pq: { mdb: [['volt', 'Voltage'], ['amps', 'Current'], ['hz', 'Frequency'], ['pf', 'PowerFactor']], ups: [['upsMode', 'UPSMode'], ['voltI', 'InputVoltage'], ['voltO', 'OutputVoltage'], ['voltB', 'BatteryVoltage']],
      gen: [['volt', 'Voltage'], ['hz', 'Frequency']] },
    thermal: { rack: [['top', 'InletTempTop'], ['out', 'OutletTemp']], fcw: [['airS', 'SATAvg'], ['airR', 'RATAvg']], crah: [['airS', 'SATAvg'], ['airR', 'RATAvg']], rtu: [['airS', 'SAT'], ['airR', 'RAT']], vav: [['zone', 'ZoneTemp']] }
  };
  const open = id => `data-act="openAsset" data-asset="${esc(id)}"`;
  const dot = tone => `<span class="dcDot" data-tone="${tone}" aria-hidden="true"></span>`;
  const stateCell = (E, q) => { const [k, tone, own] = stateOf(q); return `${dot(tone)}${esc(own ? k : w(E, k))}`; };
  function counts(E, list){
    const st = list.map(q => stateOf(q)[0]), n = list.length, has = k => st.filter(s => s === k).length;
    const base = list.some(q => boolOf(q, 'RunStatus') != null) ? w(E, 'running', { a: list.filter(q => boolOf(q, 'RunStatus') === true).length, n })
      : has('noData') === n ? w(E, 'noData') : w(E, 'normalN', { a: has('normal'), n });
    return has('alarm') ? base + ' · ' + w(E, 'inAlarm', { n: has('alarm') }) : base;
  }
  const grid = (E, list, cols) => `<div class="dcLvWrap" tabindex="0"><table class="dcLvT"><thead><tr><th scope="col">${esc(w(E, 'unit'))}</th><th scope="col">${esc(w(E, 'state'))}</th>${cols.map(c =>
    `<th scope="col" class="dcLvN">${esc(w(E, c[0]))}</th>`).join('')}</tr></thead><tbody>${list.map((q, i) =>
    `<tr><th scope="row">${q.assetId ? `<button type="button" class="dcLvId" dir="ltr" ${open(q.assetId)}>${esc(q.id)}</button>` : `<span dir="ltr">${esc(q.id)}</span>`}</th><td>${stateCell(E, q)}</td>${cols.map(c => `<td class="dcLvN"><span dir="ltr">${c[1][i]}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  function table(E, kind, list, view){
    const spec = (view && VIEWS[view] && VIEWS[view][kind]) || COLS[kind] || [];
    /* a column no unit has a reading for is left out */
    const cols = spec.map(([h, c]) => [h, list.map(q => typeof c === 'function' ? c(E, q) : val(q, c))]).filter(c => c[1].some(v => v !== '--'));
    return `<div class="alcard dcCard dcLvCard" data-kind="${kind}"${attrs('dc.w.' + kind)}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, kind))}</span><span class="dcMeta">${esc(counts(E, list))}</span></div>${grid(E, list, cols)}</div>`;
  }
  const pointsTable = (E, list) => `<div class="alcard dcCard dcLvCard">${grid(E, list, [['points', list.map(q => String(q.pts.size))]])}</div>`;

  /* ----------------------------------------------------------------- figures */
  const COOLERS = ['chiller', 'cdu', 'crah', 'fcw', 'rtu'];
  const fig = (v, u) => v == null ? null : shown(v, u);
  const on = F => F.of('chiller').filter(q => boolOf(q, 'RunStatus') !== false);
  const mean = (F, name, u) => fig(avg(vals(F.of('cdu'), name)), u);
  const FIG = {
    kChRun: F => { const l = F.of('chiller').filter(q => boolOf(q, 'RunStatus') != null); return l.length ? E => esc(w(E, 'ofN', { a: l.filter(q => boolOf(q, 'RunStatus')).length, n: l.length })) : null; },
    kCool: F => fig(sum(vals(F.of('chiller'), 'CoolingOutput')), 'kW'),
    kCoolP: F => fig(sum([].concat(...COOLERS.map(k => vals(F.of(k), 'ActivePower')))), 'kW'),
    kChw: F => fig(avg(vals(on(F), 'CHWSTemp')), '°C'),
    kLoad: F => fig(avg(vals(on(F), 'ChillerLoad')), '%'),
    kCop: F => fig(avg(vals(on(F), 'ChillerCOP')), ''),
    kCdu: F => fig(sum(vals(F.of('cdu'), 'CoolingOutput')), 'kW'),
    kMdb: F => fig(sum(vals(F.of('mdb'), 'ActivePower')), 'kW'),
    kUps: F => fig(sum(vals(F.of('ups'), 'OutputPower')), 'kW'),
    kPdu: F => fig(sum(vals(F.of('pdu'), 'ActivePower')), 'kW'),
    kBat: F => fig(least(vals(F.of('ups'), 'BatteryRuntime')), 'min'),
    kBatC: F => fig(least(vals(F.of('ups'), 'BatteryCharge')), '%'),
    kUpsE: F => fig(avg(vals(F.of('ups'), 'UPSEfficiency')), '%'),
    kPf: F => fig(avg(vals(F.of('mdb'), 'PowerFactor')), ''),
    kTx: F => fig(most(vals(F.of('tx'), 'WindingTemp')), '°C'),
    kAir: F => fig(most(vals(F.of('fcw').concat(F.of('crah')), 'RATAvg')), '°C'),
    kOut: F => fig(avg(vals(F.of('rtu'), 'OATemp')), '°C'),
    kSrc: F => { const x = F.of('ats').map(q => textOf(q, 'ActiveSource')).find(Boolean); return x ? esc(x) : null; },
    kGen: F => { const g = F.of('gen')[0]; return g ? E => stateCell(E, g) : null; },
    kInlet: F => fig(most([].concat(...['InletTempTop', 'InletTempMiddle', 'InletTempBottom'].map(n => vals(F.of('rack'), n)))), '°C'),
    kGenP: F => fig(sum(vals(F.of('gen'), 'ActivePower')), 'kW'),
    kGenF: F => fig(least(vals(F.of('gen'), 'FuelLevel')), '%'),
    kGenT: F => fig(most(vals(F.of('gen'), 'CoolantTemp')), '°C'),
    kGenV: F => fig(least(vals(F.of('gen'), 'StartBatteryVoltage')), 'V'),
    kTcsS: F => mean(F, 'TCSSupplyTemp', '°C'), kTcsR: F => mean(F, 'TCSReturnTemp', '°C'), kTcsF: F => fig(sum(vals(F.of('cdu'), 'TCSFlow')), unitOf(F.of('cdu')[0], 'TCSFlow')),
    kTcsDp: F => mean(F, 'TCSDiffPressure', unitOf(F.of('cdu')[0], 'TCSDiffPressure')), kAppr: F => mean(F, 'ApproachTemp', 'K'),
    /* site totals and records: only FIN's own point can say these */
    kEnv: () => null, kPue: () => null, kCue: () => null, kCoolIt: () => null, kCo2: () => null, kWue: () => null, kWater: () => null, kFac: () => null, kIt: () => null, kPeak: () => null,
    kItLoad: () => null, kFuelA: () => null, kMttr: () => null, kUpsFeeds: () => null, kHallFeeds: () => null, kTop: () => null, kDays: () => null, kStranded: () => null,
    kGenAv: () => null, kGenNext: () => null, kGenBank: () => null, kMpue: () => null, kRate: () => null,
    kEq: F => String(F.list.length), kRead: F => String(F.list.filter(q => q.pts.size).length), kNone: F => String(F.list.filter(q => !q.pts.size).length),
    kPts: F => String(F.list.reduce((n, q) => n + q.pts.size, 0))
  };
  /* a figure with its own point in Data Mapping reads that point, in place of the sum over the equipment */
  const OWN = { kMdb: ['dc_mdb_power', 'kW'], kUps: ['dc_ups_output', 'kW'], kPdu: ['dc_pdu_load', 'kW'], kUpsE: ['dc_ups_efficiency', '%'], kBat: ['dc_battery_time', 'min'],
    kBatC: ['dc_battery_charge', '%'], kPf: ['dc_power_factor', ''], kTx: ['dc_tx_winding', '°C'], kChw: ['dc_chw_supply', '°C'], kCool: ['dc_chiller_cooling', 'kW'],
    kChRun: ['dc_chillers_running', ''], kGen: ['dc_gen_state', ''], kSrc: ['dc_ats_source', ''], kLoad: ['dc_chiller_load', '%'], kCop: ['dc_chiller_cop', ''], kCoolP: ['dc_cooling_power', 'kW'], kCdu: ['dc_cdu_cooling', 'kW'], kAir: ['dc_return_air', '°C'], kOut: ['dc_outside_air', '°C'],
    kInlet: ['dc_rack_inlet', '°C'], kEnv: ['dc_envelope', '%'], kPue: ['dc_pue', ''], kCue: ['dc_cue', ''], kCoolIt: ['dc_cooling_ratio', ''], kCo2: ['dc_co2', 't'], kWue: ['dc_wue', 'L/kWh'],
    kWater: ['dc_water_use', 'm³'], kFac: ['dc_facility_energy', 'MWh'], kIt: ['dc_it_energy', 'MWh'], kPeak: ['dc_peak_power', 'kW'],
    kGenP: ['dc_gen_power', 'kW'], kGenF: ['dc_gen_fuel', '%'], kGenT: ['dc_gen_coolant', '°C'], kGenV: ['dc_gen_battery', 'V'],
    kItLoad: ['dc_it_load', 'kW'], kFuelA: ['dc_fuel_autonomy', 'h'], kMttr: ['dc_mttr', 'h'], kUpsFeeds: ['dc_ups_feeds', ''], kHallFeeds: ['dc_hall_feeds', ''],
    kTop: ['dc_loaded_hall', ''], kDays: ['dc_days_to_80', ''], kStranded: ['dc_stranded', 'kW'], kTcsS: ['dc_tcs_supply', '°C'], kTcsR: ['dc_tcs_return', '°C'],
    kTcsF: ['dc_tcs_flow', 'L/min'], kTcsDp: ['dc_tcs_dp', 'bar'], kAppr: ['dc_approach', 'K'], kGenAv: ['dc_gen_available', ''], kGenNext: ['dc_gen_next_test', ''],
    kGenBank: ['dc_gen_load_bank', ''], kMpue: ['dc_period_pue', ''], kRate: ['dc_run_rate', 'MWh/day'] };
  const mapped = id => !!OWN[id] && ((window.INJECTED_PROJECT_CONFIG || {}).dcFigures || []).includes(OWN[id][0]);
  function reading(id){
    const [key, unit] = OWN[id], power = (window.DashboardData || {}).power || {}, v = power[key];
    if(v == null || v === '') return '--';
    const n = Number(v);
    return Number.isFinite(n) ? shown(n, (power.units || {})[key] || unit) : esc(v);
  }
  const figure = (E, F, id) => { if(mapped(id)) return reading(id); const v = FIG[id](F); return v == null ? '--' : typeof v === 'function' ? v(E) : v; };
  /* Dashboard Setup's switch, name and order for a card or widget of this module */
  const attrs = id => { const c = C(); return c && c.kpiAttrs ? c.kpiAttrs(id) : ''; };
  const tiles = (E, F, pg) => `<div class="dcLvTiles">${Object.entries(TILES[pg]).map(([card, id]) => `<div class="dcLvTile" data-fig="${id}"${attrs(`dc.${pg}.${card}`)}><span data-dashboard-kpi-label>${esc(w(E, id))}</span><b>${figure(E, F, id)}</b></div>`).join('')}</div>`;
  /* the same tiles as a list, for the panels over the model; cards: only these of the page */
  const tileList = (E, F, pg, cards) => `<div class="dcFigs">${(cards || Object.keys(TILES[pg])).map(card => { const id = TILES[pg][card];
    return `<div class="dcFig" data-fig="${id}"${attrs(`dc.${pg}.${card}`)}><span class="dcFigL" data-dashboard-kpi-label>${esc(w(E, id))}</span><span class="dcFigV"><b>${figure(E, F, id)}</b></span></div>`; }).join('')}</div>`;
  const readAt = E => { const ms = Date.parse(E.data.equipmentAt); return Number.isFinite(ms) ? `<p class="dcMeta dcLvAt">${esc(w(E, 'read', { t: U.hhmm(ms) }))}</p>` : ''; };

  /* ------------------------------------------------------------------- pages */
  /* Each page's tiles, in the order of its cards in Dashboard Setup: card -> figure. The card's switch is dc.<page>.<card> (catalog.ts). */
  const TILES = {
    ov: { it: 'kItLoad', pue: 'kPue', inlet: 'kInlet', ups: 'kBat', fuel: 'kFuelA', mttr: 'kMttr', wue: 'kWue', chrun: 'kChRun', chcool: 'kCool', chw: 'kChw', air: 'kAir',
      mdb: 'kMdb', upsout: 'kUps', pdu: 'kPdu', ats: 'kSrc', gen: 'kGen', out: 'kOut' },
    power: { chillers: 'kChRun', generators: 'kGen', ups: 'kUpsFeeds', halls: 'kHallFeeds', mdb: 'kMdb', upsout: 'kUps', pdu: 'kPdu', batt: 'kBat', charge: 'kBatC', ats: 'kSrc' },
    pq: { pf: 'kPf', winding: 'kTx', ats: 'kSrc' },
    schem: { chrun: 'kChRun', chw: 'kChw', mdb: 'kMdb', upsout: 'kUps', pdu: 'kPdu' },
    thermal: { inlet: 'kInlet', envelope: 'kEnv', air: 'kAir', out: 'kOut', chw: 'kChw', chcool: 'kCool', cdu: 'kCdu', coolp: 'kCoolP' },
    capacity: { site: 'kItLoad', top: 'kTop', days: 'kDays', stranded: 'kStranded', load: 'kLoad', upsout: 'kUps', pdu: 'kPdu' },
    cdu: { sup: 'kTcsS', ret: 'kTcsR', flow: 'kTcsF', dp: 'kTcsDp', app: 'kAppr', heat: 'kCdu', chw: 'kChw' },
    gens: { av: 'kGenAv', dry: 'kFuelA', next: 'kGenNext', bank: 'kGenBank', gen: 'kGen', ats: 'kSrc', genp: 'kGenP', genf: 'kGenF', gent: 'kGenT', genv: 'kGenV' },
    eff: { pue: 'kPue', cue: 'kCue', clf: 'kCoolIt', kwt: 'kCoolP', cop: 'kCop', chcool: 'kCool', upseff: 'kUpsE' },
    kpi: { pue: 'kPue', cue: 'kCue', cool: 'kCoolIt', co2: 'kCo2', wue: 'kWue', mwo: 'kMttr', worst: 'kInlet', envelope: 'kEnv', days: 'kDays',
      fac: 'kFac', it: 'kIt', mpue: 'kMpue', rate: 'kRate', peak: 'kPeak', water: 'kWater' },
    points: { equip: 'kEq', points: 'kPts', read: 'kRead', none: 'kNone' },
    health: { equip: 'kEq', read: 'kRead', none: 'kNone', points: 'kPts' }
  };

  /* ------------------------------------------------------------------- pages */
  const PAGES = {
    dcPower: { page: 'dc-power', sub: 'power', tiles: 'power', kinds: ['rmu', 'tx', 'ats', 'mdb', 'ups', 'upsdb', 'pdu', 'smdb', 'mcc', 'db'] },
    dcPq: { page: 'dc-pq', sub: 'pq', tiles: 'pq', kinds: ['mdb', 'ups', 'tx', 'gen'], view: 'pq' },
    dcSchem: { page: 'dc-schem', sub: 'schem', tiles: 'schem', kinds: ['chiller', 'cdu', 'crah', 'fcw', 'rtu', 'vav', 'fd'] },
    dcGens: { page: 'dc-gens', sub: 'gens', tiles: 'gens', kinds: ['gen', 'ats', 'rmu'], need: ['gen'] },
    dcCdu: { page: 'dc-cdu', sub: 'cdu', tiles: 'cdu', kinds: ['cdu'] },
    dcCap: { page: 'dc-capacity', sub: 'capacity', tiles: 'capacity', kinds: ['ups', 'pdu', 'chiller', 'fcw', 'crah', 'cdu'], view: 'capacity' },
    dcEff: { page: 'dc-eff', sub: 'eff', tiles: 'eff', kinds: ['chiller', 'ups'], view: 'eff' },
    dcKpi: { page: 'dc-kpi', sub: 'kpi', tiles: 'kpi', kinds: [], need: ['chiller', 'ups', 'pdu', 'mdb'] },
    dcPt: { page: 'dc-points', sub: 'points', tiles: 'points', body: (E, F) => pointsTable(E, F.list) },
    /* the equipment with the fewest readings first */
    dcDh: { page: 'dc-health', sub: 'health', tiles: 'health', body: (E, F) => pointsTable(E, F.list.slice().sort((a, b) => a.pts.size - b.pts.size)) }
  };
  function board(E, spec){
    const F = fin(E), kinds = (spec.kinds || []).filter(k => F.of(k).length);
    if(!Object.values(TILES[spec.tiles]).some(mapped) && (!F.list.length || !(spec.body || (spec.need || spec.kinds).some(k => F.of(k).length)))) return null;
    return `<div class="pwarea dcLv" data-pg="${spec.page}"><div class="pwheadrow"><span class="alcardt pgtitle">${esc(E.navName('datacentre', spec.sub))}</span>${readAt(E)}</div>${tiles(E, F, spec.tiles)}${
      spec.body ? spec.body(E, F) : kinds.map(k => table(E, k, F.of(k), spec.view)).join('')}</div>`;
  }
  const kindList = (E, F, kinds) => `<ul class="dcLvList">${kinds.filter(k => F.of(k).length).map(k => {
    const l = F.of(k), st = l.map(q => stateOf(q)[1]);
    return `<li>${dot(['critical', 'high', 'ok'].find(x => st.includes(x)) || 'neutral')}<span>${esc(w(E, k))}</span><b>${esc(counts(E, l))}</b></li>`; }).join('')}</ul>`;
  const ALL = ['chiller', 'cdu', 'crah', 'fcw', 'rtu', 'vav', 'rmu', 'tx', 'ats', 'gen', 'mdb', 'ups', 'upsdb', 'pdu', 'smdb', 'mcc', 'rack', 'fd'];
  function alarmCard(E){
    const list = active(E).slice().sort(worstFirst);
    const rows = list.map(a => `<button type="button" class="dcAl" ${open(a.asset)} data-tab="alarms"><span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" aria-hidden="true"></span><span class="dcAlTag" dir="ltr">${esc(a.asset)}</span><span class="dcAlText">${
      esc((E.lang === 'ar' ? a.plainAr : a.plainEn) || '')}</span><span class="ekNNTime">${raisedMs(a) ? esc(U.hhmm(raisedMs(a))) : ''}</span></button>`).join('');
    /* "no alarm" is said only once FIN's alarm list has been read */
    return `<div class="alcard dcCard"${attrs('dc.w.alarms')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'alarms'))}</span></div>${rows || `<p class="alempty">${esc(E.data.alarmFeedAt ? w(E, 'noAlarm') : E.t('dc.none'))}</p>`}</div>`;
  }
  const equipCard = (E, F) => `<div class="alcard dcCard"${attrs('dc.w.equipment')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'equip'))}</span></div>${kindList(E, F, ALL)}</div>`;
  const eye = E => C().mkEye ? C().mkEye(E) : '';
  /* the pages that sit over the model: a summary on the start side, a panel on the end side */
  const SIDES = {
    dcSummary: (E, F) => C().summaryShell(E, E.t('dc.ov.summary'), readAt(E) + tileList(E, F, 'ov')),
    dcPanel: (E, F) => C().modShell(E, E.t('dc.ov.panel'), '', eye(E), alarmCard(E) + equipCard(E, F), 'alarms', true),
    dcThermalSummary: (E, F) => C().summaryShell(E, E.t('dc.th.t'), readAt(E) + tileList(E, F, 'thermal') + kindList(E, F, ['chiller', 'cdu', 'crah', 'fcw', 'rtu', 'vav', 'rack'])),
    dcThermalPanel: (E, F) => C().modShell(E, E.t('dc.th.t'), '', eye(E), ['rack', 'fcw', 'crah', 'rtu', 'vav'].filter(k => F.of(k).length).map(k => table(E, k, F.of(k), 'thermal')).join(''), 'alarms', true),
    dcTriageSummary: (E, F) => C().summaryShell(E, w(E, 'equip'), readAt(E) + kindList(E, F, ALL)),
    dcTriagePanel: E => C().modShell(E, E.t('dc.tg.t'), '', '', alarmCard(E))
  };

  /* in Live, a page with no demo site behind it shows FIN's equipment; with none, the page stays as it is ("Not configured") */
  const bar = E => `<div class="dcLvSw" role="group" aria-label="${esc(w(E, 'switch'))}">${[['', 'sLive'], ['1', 'sDemo']].map(([v, k]) =>
    `<button type="button" class="dcTgF" data-act="dcLvDemo" data-v="${v}" aria-pressed="${(E.state.dcLvDemo || '') === v}">${esc(w(E, k))}</button>`).join('')}</div>`;
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, { dcLvDemo: el => window.EKO.set({ dcLvDemo: el.dataset.v }) });
  const AREA = /^(\s*<div class="pwarea[^>]*>)/;
  /* Live + Demo: a full page has the switch; one over the model shows FIN's figures above the demo's */
  function both(E, own, draw){
    if(mode !== 'hybrid') return own(E);
    if(draw.over) return draw.over(E, own(E));
    const live = draw(E);
    if(!live) return own(E);
    return (E.state.dcLvDemo ? own(E) : live).replace(AREA, (m, a) => a + bar(E));
  }
  function wrap(id, draw){
    const own = P.WIDGETS[id];
    if(!own) return;
    P.WIDGETS[id] = E => E.data.dataCentre ? both(E, own, draw) : draw(E) || own(E);
    P.WIDGETS[id].dcLive = true;
  }
  Object.entries(PAGES).forEach(([id, spec]) => wrap(id, E => board(E, spec)));
  const OVER = {
    dcSummary: (E, F, html) => html.replace('<section class="dcRed"', () => readAt(E) + tileList(E, F, 'ov', ['chrun', 'chcool', 'chw', 'air', 'mdb', 'upsout', 'pdu']) + '<section class="dcRed"'),
    dcPanel: (E, F, html) => html.replace('<div class="alcard dcCard">', () => equipCard(E, F) + '<div class="alcard dcCard">'),
    dcThermalSummary: (E, F, html) => html.replace('<div class="dcThermal">', () => '<div class="dcThermal">' + readAt(E) + tileList(E, F, 'thermal', ['inlet', 'air', 'out', 'chw']))
  };
  Object.entries(SIDES).forEach(([id, draw]) => {
    const some = F => F.list.length || Object.keys(OWN).some(mapped);
    const side = E => { const F = fin(E); return some(F) ? draw(E, F) : null; };
    side.over = (E, html) => { const F = fin(E); return OVER[id] && some(F) ? OVER[id](E, F, html) : html; };
    wrap(id, side);
  });

  /* ------------------------------------------------------------- Live + Demo */
  /* FIN's reading where FIN has one; the demo's own value everywhere else */
  function overlay(dc, F){
    const put = (o, k, v, d) => { if(o && v != null) o[k] = +v.toFixed(d || 0); };
    /* chillers, in order */
    const chillers = F.of('chiller'), run = chillers.filter(q => boolOf(q, 'RunStatus') === true);
    Object.keys(dc.schematic.chillers).forEach((id, i) => { const q = chillers[i], c = dc.schematic.chillers[id]; put(c, 'loadPct', numOf(q, 'ChillerLoad')); put(c, 'leavingC', numOf(q, 'CHWSTemp'), 1); });
    if(chillers.length){
      Object.assign(dc.thermal.chillers, { running: run.length, total: chillers.length });
      /* the demo's words about a tripped chiller give way to what FIN says */
      const group = dc.redundancy.find(r => r.id === 'chillers');
      if(group){
        group.sinceAgo = null;
        ['en', 'ar'].forEach(lang => { group[lang] = group['now' + lang[0].toUpperCase() + lang[1]] = U.t({ t: k => I[lang][k] }, 'dc.lv.running', { a: run.length, n: chillers.length }); });
      }
    }
    put(dc.schematic.chw, 'supplyC', avg(vals(run, 'CHWSTemp')), 1);
    put(dc.schematic.chw, 'returnC', avg(vals(run, 'CHWRTemp')), 1);
    /* UPS: by the name Data Mapping gives it, the demo's (UPS-1A) or FIN's usual one */
    [['UPS-1A', 'UPS_A_01'], ['UPS-2A', 'UPS_A_02'], ['UPS-1B', 'UPS_B_01'], ['UPS-2B', 'UPS_B_02']].forEach(([id, name]) => {
      const q = F.get(id) || F.get(name), n = dc.power.nodes.find(x => x.id === id);
      put(n, 'kw', numOf(q, 'OutputPower')); put(n, 'pct', numOf(q, 'UPSLoad')); put(n, 'batteryMin', numOf(q, 'BatteryRuntime')); put(dc.schematic.ups.inputKw, id, numOf(q, 'InputPower'));
    });
    const low = least(vals(F.of('ups'), 'BatteryRuntime'));
    if(low != null) Object.assign(dc.figures.ups, { value: low, change: null, captionEn: '', captionAr: '', trend: null });
    /* liquid cooling: the duty unit's facility valve, pump and filter, and the room */
    const c = dc.cdu, duty = F.of('cdu')[0], valve = numOf(duty, 'FWSValvePos');
    put(c.cdus[0], 'valvePct', valve); put(c.valve, 'cmdPct', valve); put(c.valve, 'fbPct', valve);
    put(c.room, 'dewPointC', numOf(duty, 'RoomDewPoint'), 1);
    put(c.cdus[0], 'pumpSpeedPct', numOf(duty, 'PumpSpeed')); put(c.pumps[0], 'speedPct', numOf(duty, 'PumpSpeed'));
  }
  const site = window.EKO_DATA && window.EKO_DATA.marsa;
  if(mode === 'hybrid' && site && site.dataCentre && Array.isArray(site.assets)){
    /* FIN's equipment joins the demo's instead of taking its place: the demo pages open the demo's own records */
    const demo = site.assets;
    let now = demo;
    /* both lists are in the register: its total is their count */
    Object.defineProperty(site, 'registerTotal', { configurable: true, enumerable: true, get: () => null, set(){} });
    Object.defineProperty(site, 'assets', { configurable: true, enumerable: true, get: () => now, set: list => {
      const live = (Array.isArray(list) ? list : []).filter(a => a && a.finId !== undefined), have = new Set(live.map(a => a.id));
      now = live.length ? live.concat(demo.filter(a => !have.has(a.id))) : demo;
      if(live.length) overlay(site.dataCentre, build(live));
    } });
  }
  window.EKO_DC_LIVE = { build, numOf, boolOf, stateOf };
})();
