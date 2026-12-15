/* Data Centre plug-in: the Efficiency page. Is the site using more energy than its own recent pattern, and has an efficiency
   rule found something in the last 24 h? Four tiles (PUE, CUE, cooling energy over IT energy, kW per ton), the PUE against the
   outdoor air for 24 h with the band of the same hour yesterday, and the three rules (PUE drift, chiller short cycling, PDU feed
   imbalance) with a 24 h strip each. Loaded after kpi.js: the PUE, the CUE and the cooling figure are the KPIs page's own hourly
   loads, so the two pages say the same number. A finding is not an alarm and raises nothing; nothing here writes to the plant.
   The rule settings and the outdoor air are in demo-data.js (`kpi.eff`, `kpi.outdoor`). */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI, KP = window.EKO_DC_KP;
  if(!I || !P || !U || !KP || P.WIDGETS.dcEff) return;
  const { esc, t, num, info, raisedMs, hhmm, hhmmss, iso, tgDay, hallName } = U;

  const POINTS = 'UTIL-01 · UPS-1A-OUT · UPS-1B-OUT · UPS-2A-OUT · UPS-2B-OUT';
  const WORDS = [
    ['tabChart', 'PUE and the outdoor air, last 24 hours', 'PUE والهواء الخارجي، آخر 24 ساعة'],
    ['tabRules', 'Anomaly rules, last 24 h', 'قواعد الحالات الشاذة، آخر 24 س'],
    /* the status line */
    ['hl0', 'No efficiency finding in the last 24 h · PUE {v} over the last 60 minutes', 'لا نتيجة كفاءة في آخر 24 س · PUE {v} خلال آخر 60 دقيقة'],
    ['hlF', '{r}: finding {a} to {b} · PUE {v} over the last 60 minutes', '{r}: نتيجة من {a} إلى {b} · PUE {v} خلال آخر 60 دقيقة'],
    ['tagN', 'Normal', 'عادي'],
    ['tagF', 'Finding', 'نتيجة'],
    ['open', 'Open the rules', 'فتح القواعد'],
    /* the tiles */
    ['pue', 'PUE, last 60 min', 'PUE، آخر 60 دقيقة'],
    ['pueS', 'category 1, facility over IT at the UPS output', 'الفئة 1، المنشأة على تقنية المعلومات عند مخرج UPS'],
    ['pueI1', 'the last 60 minutes, over the IT at the UPS output (the racks plus the PDU losses)', 'آخر 60 دقيقة، على تقنية المعلومات عند مخرج UPS (الخزائن مع فقد وحدات التوزيع)'],
    ['pueI2', 'PUE {v} = incomer {a} kWh / UPS output {b} kWh, {t1} to {t2}.', 'PUE {v} = المدخل {a} كيلوواط ساعة / مخرج UPS {b} كيلوواط ساعة، من {t1} إلى {t2}.'],
    ['cue', 'CUE, last 60 min', 'CUE، آخر 60 دقيقة'],
    ['cueU', 'kgCO2e/kWh', 'kgCO2e/kWh'],
    ['cueS', 'grid factor is a stand in', 'معامل الشبكة بديل مؤقت'],
    ['cueI', 'Grid factor x PUE, last 60 minutes: {f} x {p} = {c} kgCO2e per kWh of IT. The KPIs page\'s CUE at 1 h is the same calculation.', 'معامل الشبكة × PUE، آخر 60 دقيقة: {f} × {p} = {c} kgCO2e لكل kWh من تقنية المعلومات. CUE في صفحة مؤشرات الأداء عند ساعة واحدة هو الحساب نفسه.'],
    ['clf', 'Cooling energy / IT energy (CLF), last 60 min', 'طاقة التبريد / طاقة تقنية المعلومات (CLF)، آخر 60 دقيقة'],
    ['clfS', 'cooling and fans over IT at the UPS output', 'التبريد والمراوح على تقنية المعلومات عند مخرج UPS'],
    ['clfI', 'CLF, cooling load factor: cooling plant and fan kWh over IT kWh at the UPS output, last 60 minutes: {a} / {b} kWh = {v}. The KPIs page\'s cooling per kW of IT at 1 h is the same figure.',
      'CLF، معامل حمل التبريد: kWh محطة التبريد والمراوح على kWh تقنية المعلومات عند مخرج UPS، آخر 60 دقيقة: {a} / {b} kWh = {v}. التبريد لكل ك.و من تقنية المعلومات في صفحة مؤشرات الأداء عند ساعة واحدة هو الرقم نفسه.'],
    ['kwt', 'Cooling system, estimated', 'نظام التبريد، تقدير'],
    ['kwtU', 'kW per ton', 'كيلوواط لكل طن'],
    ['kwtS', 'chillers, pumps and fans over the IT heat; no chilled water flow meter on this site; design curve not in the site data',
      'المبردات والمضخات والمراوح على حرارة تقنية المعلومات؛ لا يوجد عداد تدفق للمياه المبردة في هذا الموقع؛ منحنى التصميم غير موجود في بيانات الموقع'],
    ['kwtI', 'Cooling per kW of IT at the UPS output (the KPIs page, last 60 min) {a} kW per kW, times 3.517 kW of heat per ton of refrigeration = {v} kW per ton. The heat is taken as the IT load; the cooling covers the chillers, pumps and fans, not the chiller plant alone.',
      'التبريد لكل كيلوواط من تقنية المعلومات عند مخرج UPS (صفحة مؤشرات الأداء، آخر 60 دقيقة) {a} كيلوواط لكل كيلوواط، مضروبًا في 3.517 كيلوواط من الحرارة لكل طن تبريد = {v} كيلوواط لكل طن. تؤخذ الحرارة على أنها حمل تقنية المعلومات؛ ويشمل التبريد المبردات والمضخات والمراوح، لا محطة المبردات وحدها.'],
    ['srcCool', 'Source: derived from MCC-CH-A, MCC-CH-B, MCC-FAN, UPS-1A-OUT to UPS-2B-OUT (EPMS)', 'المصدر: مشتق من MCC-CH-A, MCC-CH-B, MCC-FAN, UPS-1A-OUT to UPS-2B-OUT (EPMS)'],
    /* the chart */
    ['axP', 'PUE', 'PUE'],
    ['axAir', 'Outdoor air, {u}', 'الهواء الخارجي، {u}'],
    ['at', '{v} at {t}', '{v} عند {t}'],
    ['cap', 'PUE rises and falls with the outdoor air; the band is the same hour yesterday', 'يرتفع PUE وينخفض مع الهواء الخارجي؛ والنطاق هو الساعة نفسها أمس'],
    ['kPue', 'PUE', 'PUE'],
    ['kBand', 'Band, same hour yesterday', 'النطاق، الساعة نفسها أمس'],
    ['kAir', 'Outdoor air', 'الهواء الخارجي'],
    ['kFind', 'Finding', 'نتيجة'],
    ['chI1', 'air-cooled chillers without economisers: no free cooling at the 7 °C chilled water, so the PUE follows the outdoor temperature', 'مبردات بتبريد هوائي بلا موفّر: لا تبريد مجاني عند مياه مبردة 7 °م، لذا يتبع PUE حرارة الهواء الخارجي'],
    ['chI2', 'The line is the trailing 60 minute PUE, drawn at 10 minute steps. Meters are read every 60 s; EKO sums energy per clock hour. (Demo: the engine holds hourly loads.) The band is the same hour yesterday, its mean plus and minus two standard deviations, the band of the PUE drift rule.',
      'الخط هو PUE خلال الدقائق الستين السابقة، مرسوم بخطوات 10 دقائق. تُقرأ العدادات كل 60 ث؛ يجمع EKO الطاقة لكل ساعة ساعية. (عرض: يحتفظ المحرك بأحمال ساعية.) النطاق هو الساعة نفسها أمس، متوسطها زائد وناقص انحرافين معياريين، وهو نطاق قاعدة انحراف PUE.'],
    ['chI3', 'PUE: an interim figure, facility energy over IT energy at the UPS output, the last 60 minutes. A PUE needs 12 months of data. The in-hall cooling units are not in the model: their fans are an assumed {p} percent of the IT.',
      'PUE: رقم مرحلي، طاقة المنشأة على طاقة تقنية المعلومات عند مخرج UPS، آخر 60 دقيقة. يحتاج PUE إلى 12 شهرًا من البيانات. وحدات التبريد داخل القاعات ليست في النموذج: مراوحها {p} بالمئة مفترضة من تقنية المعلومات.'],
    ['chI4', 'WUE: not configured; the chillers are air-cooled, with no water meter for cooling.', 'WUE: غير مُعدّ؛ المبردات بتبريد هوائي، بلا عداد مياه للتبريد.'],
    ['chI5', 'Facility and IT power from power monitoring every 60 s; outdoor air from the BMS every 5 min (demo feeds).', 'طاقة المنشأة وتقنية المعلومات من مراقبة الطاقة كل 60 ث؛ الهواء الخارجي من نظام إدارة المبنى كل 5 د (تغذيات تجريبية).'],
    ['srcAll', 'Source: derived from UTIL-01, UPS-1A-OUT to UPS-2B-OUT (EPMS)', 'المصدر: مشتق من UTIL-01, UPS-1A-OUT to UPS-2B-OUT (EPMS)'],
    /* the rules */
    ['rT', 'Anomaly rules, last 24 h', 'قواعد الحالات الشاذة، آخر 24 س'],
    ['rWhat', 'Each rule describes what the histories show and says nothing about what comes next', 'تصف كل قاعدة ما تظهره السجلات ولا تقول شيئا عما سيأتي'],
    ['rNone', 'No finding in the last 24 h', 'لا نتيجة في آخر 24 س'],
    ['rBasis', 'Rule based, configured per site', 'قائم على قواعد، مُعدّ لكل موقع'],
    ['rSrc', 'Source: derived from UTIL-01, UPS-1A-OUT to UPS-2B-OUT, MCC-CH-A, MCC-CH-B, MCC-FAN, RK-DC-*-INLET (EPMS, DCIM)', 'المصدر: مشتق من UTIL-01, UPS-1A-OUT to UPS-2B-OUT, MCC-CH-A, MCC-CH-B, MCC-FAN, RK-DC-*-INLET (EPMS, DCIM)'],
    ['pueDrift', 'PUE drift', 'انحراف PUE'],
    ['shortCycle', 'Chiller short cycling', 'تكرار تشغيل المبردات وإيقافها'],
    ['feedImbalance', 'PDU feed imbalance (A and B)', 'عدم توازن تغذيتي PDU (A وB)'],
    ['m1', 'PUE outside the band of the same hour yesterday', 'PUE خارج نطاق الساعة نفسها أمس'],
    ['m2', 'a chiller starting and stopping more than {n} times in {h} h (limit from the site data)', 'مبرد يبدأ ويتوقف أكثر من {n} مرات خلال {h} س (الحد من بيانات الموقع)'],
    ['m3', 'one feed of a PDU pair carrying much more than the other (spread over {p}% for {n} min)', 'تغذية من زوج وحدات التوزيع تحمل أكثر بكثير من الأخرى (فرق فوق {p}% لمدة {n} د)'],
    ['r1on', 'finding: above the band from {a} to {b}', 'نتيجة: فوق النطاق من {a} إلى {b}'],
    ['r1off', 'no finding in 24 h · interim PUE {v}, band {b}', 'لا نتيجة خلال 24 س · PUE المرحلي {v}، النطاق {b}'],
    ['r1rule', 'Rule: interim PUE (trailing 60 min, category 1) above the mean plus {k} standard deviations of the same clock hour 24 h earlier, for {n} minutes in a row. The band is not corrected for outdoor air; a warmer hour than yesterday can trigger it (configured per site)',
      'القاعدة: PUE المرحلي (آخر 60 د، الفئة 1) فوق المتوسط زائد {k} انحراف معياري للساعة نفسها قبل 24 س، لمدة {n} دقيقة متتالية. النطاق غير مصحح لهواء الخارج؛ ساعة أدفأ من الأمس قد تطلقه (يُضبط لكل موقع)'],
    ['r1fig', 'Now {v}; band for this hour {b} (mean {m}, standard deviation {s}, from the hour at {h})', 'الآن {v}؛ نطاق هذه الساعة {b} (المتوسط {m}، الانحراف المعياري {s}، من الساعة عند {h})'],
    ['r1max', 'Longest run above the band in 24 h: {n} min', 'أطول مدة فوق النطاق خلال 24 س: {n} د'],
    ['r2on', 'anomaly: {c}, {n} starts and stops in {h} h', 'حالة شاذة: {c}، {n} تشغيل وإيقاف خلال {h} س'],
    ['r2off', 'no finding in 24 h', 'لا نتيجة خلال 24 س'],
    ['r2rule', 'Rule: a chiller with more than {n} start and stop cycles in any {h} h', 'القاعدة: مبرد بأكثر من {n} دورات تشغيل وإيقاف خلال أي {h} س'],
    ['r2fig', '{u} chillers; {r} running; 1 stop ({a} trip, {t}) and 1 start (standby) in 24 h; no chiller over {n} cycles in {h} h', '{u} مبردات؛ {r} تعمل؛ إيقاف واحد (فصل {a}، {t}) وتشغيل واحد (احتياطي) خلال 24 س؛ لا مبرد تجاوز {n} دورات خلال {h} س'],
    ['r2fig0', '{u} chillers; {r} running; no start or stop in 24 h; no chiller over {n} cycles in {h} h', '{u} مبردات؛ {r} تعمل؛ لا تشغيل ولا إيقاف خلال 24 س؛ لا مبرد تجاوز {n} دورات خلال {h} س'],
    ['r2pts', 'Points: the run status of CH-DC-GF-01 to CH-DC-GF-06 (BMS)', 'النقاط: حالة تشغيل CH-DC-GF-01 إلى CH-DC-GF-06 (نظام إدارة المبنى)'],
    ['r2iv', 'Interval: run status sampled every 5 min (BMS, demo feed), read minute by minute; a start counter from the chiller controller is better', 'الفاصل: حالة التشغيل تؤخذ كل 5 د (نظام إدارة المبنى، تغذية تجريبية)، تُقرأ دقيقة بدقيقة؛ عداد التشغيل من وحدة تحكم المبرد أفضل'],
    ['r2src', 'Source: CH-DC-GF-01 to 06 via BMS', 'المصدر: CH-DC-GF-01 to 06 عبر BMS'],
    ['r2read', 'Read: {t}; BMS every 5 min (EKO reads FIN every 60 s)', 'القراءة: {t}؛ نظام إدارة المبنى كل 5 د (يقرأ EKO من FIN كل 60 ث)'],
    ['r3on', 'anomaly: {r}', 'حالة شاذة: {r}'],
    ['r3off', 'no finding in 24 h', 'لا نتيجة خلال 24 س'],
    ['r3rule', 'Rule: the spread between a room\'s A and B feed PDUs above {p}% of the pair for {n} minutes in a row, outside a maintenance window', 'القاعدة: الفرق بين وحدتي PDU للتغذيتين A وB في الغرفة فوق {p}% من مجموعهما لمدة {n} دقيقة متتالية، خارج نافذة الصيانة'],
    ['r3room', '{h}: {a} {ka} kW, {b} {kb} kW; largest spread {s}%', '{h}: {a} {ka} ك.و، {b} {kb} ك.و؛ أكبر فرق {s}%'],
    ['r3roomWin', '{h}: {a} {ka} kW, {b} {kb} kW; in a maintenance window now, excluded', '{h}: {a} {ka} ك.و، {b} {kb} ك.و؛ ضمن نافذة صيانة الآن، مستثناة'],
    ['r3excl', 'Excludes: a pair with either PDU in a maintenance window ({p}, {wo}, {f} to {to})', 'يستثني: زوجًا فيه أي PDU ضمن نافذة صيانة ({p}، {wo}، {f} إلى {to})'],
    ['r3excl2', 'Excludes: a rack\'s own strip imbalance (RK-DC-H1-B10): that is a rack alarm, not a PDU finding', 'يستثني: عدم توازن شريطي خزانة بعينها (RK-DC-H1-B10): هذا إنذار خزانة، لا نتيجة PDU'],
    ['r3phase', 'The PDU points carry each feed\'s load, not its phases: the rule reads the A and B feeds', 'تحمل نقاط PDU حمل كل تغذية لا أطوارها: تقرأ القاعدة التغذيتين A وB'],
    ['r3pts', 'Points: the PDU loads, PDU-H1W-A to PDU-H2E-B (power monitoring every 60 s)', 'النقاط: أحمال PDU، من PDU-H1W-A إلى PDU-H2E-B (مراقبة الطاقة كل 60 ث)'],
    ['r3src', 'Source: derived from PDU-H1W-A to PDU-H2E-B (EPMS)', 'المصدر: مشتق من PDU-H1W-A to PDU-H2E-B (EPMS)'],
    ['win24', 'Evaluated on the engine\'s last 24 h, minute by minute', 'تُقيَّم على آخر 24 س من المحرك، دقيقة بدقيقة'],
    ['nOne', '{n} finding', 'نتيجة واحدة'],
    ['nOther', '{n} findings', '{n} نتيجة'],
    ['nZero', '{n} findings', 'لا نتائج'],
    ['nTwo', '{n} findings', 'نتيجتان'],
    ['nFew', '{n} findings', '{n} نتائج'],
    ['lFire', 'finding', 'نتيجة'],
    ['lNear', 'near the limit', 'قرب الحد'],
    ['lExcl', 'rule paused or no data ({a} maintenance window {f} to {to})', 'القاعدة متوقفة أو لا بيانات (نافذة صيانة {a} من {f} إلى {to})'],
    ['lExcl0', 'rule paused or no data', 'القاعدة متوقفة أو لا بيانات'],
    ['read', 'Read: {t}, every 60 s', 'القراءة: {t}، كل 60 ث']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.ef.' + k] = en; I.ar['dc.ef.' + k] = ar; });

  const HOUR = KP.HOUR, MIN = 6e4, DAY = 864e5, TAU = 2 * Math.PI;
  const dcOf = E => E.data.dataCentre;
  const K = E => dcOf(E).kpi;
  const nowMin = E => Math.floor(E.nowMs() / MIN) * MIN;
  const read = (E, ms) => t(E, 'dc.ef.read', { t: hhmmss(ms) });
  const clock = (E, ms) => new Date(ms).toDateString() === new Date(E.nowMs()).toDateString() ? hhmm(ms) : tgDay(E, ms) + ' ' + hhmm(ms);

  /* ---------- the trailing 60 minute PUE at a minute, and the band of that clock hour 24 h earlier ---------- */
  function roll(E, ms){
    const h0 = KP.hourStart(ms), f = (ms - h0) / HOUR, a = KP.hourLoad(E, h0), b = KP.hourLoad(E, h0 - HOUR);
    return (a.total * f + b.total * (1 - f)) / (a.it * f + b.it * (1 - f));
  }
  /* mean and standard deviation of the 60 values of the hour a day before, upper and lower edge at k deviations */
  function bandOf(E, ms, memo){
    const h = KP.hourStart(ms - DAY);
    let b = memo.get(h);
    if(b) return b;
    const k = K(E).eff.drift.k, v = [];
    for(let m = 1; m <= 60; m++) v.push(roll(E, h + m * MIN));
    const mu = v.reduce((s, q) => s + q, 0) / v.length, sd = Math.sqrt(v.reduce((s, q) => s + (q - mu) * (q - mu), 0) / v.length);
    b = { mu, sd, hi: mu + k * sd, lo: mu - k * sd, from: h };
    memo.set(h, b);
    return b;
  }
  /* the outdoor air: a sensor reading each hour, a daily low and high with the high at peakHour */
  function outdoor(E, ms){
    const o = K(E).outdoor, hod = new Date(KP.hourStart(ms)).getHours();
    return (o.minC + o.maxC) / 2 + (o.maxC - o.minC) / 2 * Math.cos(TAU * (hod - o.peakHour) / 24);
  }

  /* ---------- the three rules over the last 24 h, minute by minute ---------- */
  const cache = { key: '', v: null };
  function rules(E){
    const now = nowMin(E), key = now + '|' + K(E).itKw;
    if(cache.key === key) return cache.v;
    const c = K(E).eff, ts = [];
    for(let k = 24 * 60 - 1; k >= 0; k--) ts.push(now - k * MIN);
    /* 1. PUE drift: a run above the band of at least forMin minutes is a finding; a shorter run of nearMin or more is near the limit */
    const memo = new Map(), runs = [];
    let run = 0, from = null, over = 0, maxRun = 0;
    const vals = ts.map((ms, i) => {
      const v = roll(E, ms), b = bandOf(E, ms, memo), above = v > b.hi;
      if(above){ if(!run) from = ms; run++; over++; maxRun = Math.max(maxRun, run); }
      if((!above || i === ts.length - 1) && run){ runs.push({ from, to: above ? ms : ts[i - 1], len: run, open: above }); run = 0; }
      return { ms, v, b };
    });
    const nowV = vals[vals.length - 1];
    const drift = { id: 'pueDrift', cfg: c.drift, vals, now: nowV.v, band: nowV.b, maxRun, over,
      fires: runs.filter(r => r.len >= c.drift.forMin).map(r => ({ from: r.from, to: r.to })), near: runs.filter(r => r.len < c.drift.forMin && r.len >= c.drift.nearMin).map(r => ({ from: r.from, to: r.to })) };
    drift.on = drift.fires.length > 0;
    /* 2. chiller short cycling: the trip of a chiller is a stop and the standby unit's start a start; more than maxCycles in any windowH hours is a finding */
    const inDay = a => raisedMs(a) > now - DAY && raisedMs(a) < now + MIN;
    const dc = dcOf(E), ch = (dc.thermal || {}).chillers || {}, trip = (E.data.alarms || []).find(a => /^CH-/.test(a.asset || '') && a.kind === 'tripped' && inDay(a)) ||
      (E.data.alarms || []).find(a => /^CH-/.test(a.asset || '') && a.type === 'chiller' && /trip/i.test(a.kind || a.title || '') && inDay(a));
    const cyc = { id: 'shortCycle', cfg: c.cycle, units: ch.total || 6, running: ch.running || 0, trip: trip ? { asset: trip.asset, at: raisedMs(trip) } : null, fires: [], near: [], on: false };
    /* 3. the A and B feed PDUs of each room: the spread over the pair, outside a maintenance window on either */
    const nodes = ((dc.power || {}).nodes || []).filter(n => n.type === 'pdu'), win = (dc.work || [])[0] || null;
    const wins = (dc.work || []).map(w => ({ asset: w.asset, wo: w.wo, from: now - w.startedAgo * MIN, to: now + w.endsIn * MIN }));
    const rooms = [...new Set(nodes.map(n => n.hall))].map(hall => {
      const a = nodes.find(n => n.hall === hall && n.feed === 'A'), b = nodes.find(n => n.hall === hall && n.feed === 'B'), w = wins.find(x => x.asset === a.id || x.asset === b.id) || null;
      const ka = w && w.asset === a.id ? 0 : (b && w && w.asset === b.id ? (a.kw || 0) : a.kw || 0), kb = w && w.asset === b.id ? 0 : (w && w.asset === a.id ? (b.kw || 0) : b.kw || 0);
      const sp = !w && ka + kb > 0 ? Math.abs(ka - kb) / (ka + kb) * 100 : 0;
      return { hall, a: a.id, b: b.id, ka, kb, win: w, spread: sp, found: sp > c.feed.spreadPct };
    });
    const feed = { id: 'feedImbalance', cfg: c.feed, rooms, win: wins[0] || null, fires: rooms.filter(r => r.found).map(() => ({ from: now - c.feed.forMin * MIN, to: now })), near: [],
      excl: wins.map(w => ({ from: Math.max(w.from, ts[0]), to: Math.min(w.to, now), asset: w.asset, wo: w.wo })) };
    feed.on = feed.fires.length > 0;
    const v = [drift, cyc, feed];
    cache.key = key; cache.v = v;
    return v;
  }
  /* the findings of the last 24 h, latest first: the page status and the rows read this one list */
  function findings(E){
    return rules(E).reduce((a, r) => a.concat(r.fires.map(f => ({ id: r.id, from: f.from, to: f.to }))), []).sort((a, b) => b.to - a.to);
  }

  /* ---------- the four tiles ---------- */
  function figures(E){
    const now = nowMin(E), s = KP.energy(E, now - HOUR, now), cur = KP.hourLoad(E, KP.hourStart(now)), c = K(E);
    return { now, s, cur, pue: s.fac / s.it, cue: c.gridFactor * s.fac / s.it, clf: s.cool / s.it, kwt: s.cool / s.it * c.eff.kwPerTon };
  }
  const tile = (E, key, label, value, unit, sub, lines) => `<div class="dcTile dcKpTile"${U.tag('dc.eff.' + key)}><div class="dcH"><span data-dashboard-kpi-label>${esc(label)}</span>${info(E, lines, 'dc-ef-' + key)}</div>
    <p class="dcGnV"><b>${esc(iso(E, value))}</b>${unit ? ` <small>${esc(unit)}</small>` : ''}</p><p class="dcGnSub">${esc(iso(E, sub))}</p></div>`;
  function tiles(E){
    const f = figures(E), dc = dcOf(E), c = K(E), fig = dc.figures || {}, racks = Math.round(((fig.it || {}).value || 0) * 1000), src = E.t('dc.kpi.i.srcFac'), rd = read(E, E.nowMs());
    const pue = [E.t('dc.ef.pueI1'), t(E, 'dc.ef.pueI2', { v: num(f.pue, 2), a: num(Math.round(f.s.fac)), b: num(Math.round(f.s.it)), t1: hhmm(f.now - HOUR), t2: hhmm(f.now) }), E.t('dc.kpi.i.meas'),
      t(E, 'dc.kpi.i.min', { i: num(Math.round(f.cur.total)), u: num(Math.round(f.cur.it)), r: num(f.cur.total / f.cur.it, 2) }),
      t(E, 'dc.kpi.i.it', { k: num(racks), l: num(Math.max(0, Math.round(f.cur.it) - racks)) }), src, rd];
    const cue = [t(E, 'dc.ef.cueI', { f: num(c.gridFactor, 1), p: num(f.pue, 2), c: num(f.cue, 2) }), t(E, 'dc.kpi.i.factor', { f: num(c.gridFactor, 1) }), src, rd];
    const clf = [t(E, 'dc.ef.clfI', { a: num(Math.round(f.s.cool)), b: num(Math.round(f.s.it)), v: num(f.clf, 2) }), E.t('dc.ef.srcCool'), rd];
    const kwt = [t(E, 'dc.ef.kwtI', { a: num(f.clf, 2), v: num(f.kwt, 1) }), E.t('dc.ef.kwtS'), E.t('dc.ef.srcCool'), rd];
    return `<div class="dcKpTiles dcKpTiles4">${tile(E, 'pue', E.t('dc.ef.pue'), num(f.pue, 2), '', E.t('dc.ef.pueS'), pue)}${tile(E, 'cue', E.t('dc.ef.cue'), num(f.cue, 2), E.t('dc.ef.cueU'), E.t('dc.ef.cueS'), cue)}
      ${tile(E, 'clf', E.t('dc.ef.clf'), num(f.clf, 2), '', E.t('dc.ef.clfS'), clf)}${tile(E, 'kwt', E.t('dc.ef.kwt'), num(f.kwt, 1), E.t('dc.ef.kwtU'), E.t('dc.ef.kwtS'), kwt)}</div>`;
  }

  /* ---------- the status line: the rule results, never fixed ---------- */
  function banner(E){
    const f = figures(E), fs = findings(E), v = num(f.pue, 2);
    if(!fs.length) return `<div class="dcBanner" data-sev="ok"><b>${esc(t(E, 'dc.ef.hl0', { v }))}</b><span class="dcEfTag">${esc(E.t('dc.ef.tagN'))}</span></div>`;
    const x = fs[0], text = t(E, 'dc.ef.hlF', { r: E.t('dc.ef.' + x.id), a: iso(E, clock(E, x.from)), b: iso(E, clock(E, x.to)), v });
    return `<button type="button" class="dcAction" data-sev="finding" data-act="dcEfTab" data-v="rules" aria-label="${esc(E.t('dc.ef.open'))}"><span>${esc(text)}</span><span class="dcEfTag">${esc(E.t('dc.ef.tagF'))}</span></button>`;
  }

  /* ---------- the chart: the PUE every 10 minutes for 24 h, its band, the outdoor air ---------- */
  function chartSvg(E){
    const R = rules(E), d = R[0], now = nowMin(E), pts = [], c = K(E).outdoor;
    for(let k = 143; k >= 0; k--){ const ms = now - k * 10 * MIN, q = d.vals[d.vals.length - 1 - k * 10]; pts.push({ ms, v: q.v, b: q.b, air: outdoor(E, ms) }); }
    const W = 1000, Hh = 470, x0 = 46, x1 = 950, y0 = 34, y1 = 426, xs = i => x0 + (x1 - x0) * i / (pts.length - 1);
    const all = [].concat(...pts.map(q => [q.v, q.b.lo, q.b.hi])), lo = Math.floor(Math.min(...all) * 20) / 20, hi = Math.max(Math.ceil(Math.max(...all) * 20) / 20, lo + 0.1);
    const ys = v => y1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (y1 - y0), ya = v => y1 - (v - c.minC) / (c.maxC - c.minC) * (y1 - y0);
    const ticks = []; for(let v = lo; v <= hi + 1e-9; v += 0.05) ticks.push(+v.toFixed(2));
    const step = (pick, y) => pts.map((q, i) => { const cur = y(pick(q)); return i ? (pick(q) !== pick(pts[i - 1]) ? 'L' + xs(i).toFixed(1) + ' ' + y(pick(pts[i - 1])).toFixed(1) + ' L' + xs(i).toFixed(1) + ' ' + cur.toFixed(1) : 'L' + xs(i).toFixed(1) + ' ' + cur.toFixed(1)) : 'M' + xs(i).toFixed(1) + ' ' + cur.toFixed(1); }).join(' ');
    const upper = step(q => q.b.hi, ys), lower = pts.slice().reverse().map((q, j) => { const i = pts.length - 1 - j, cur = ys(q.b.lo); return j ? (q.b.lo !== pts[i + 1].b.lo ? 'L' + xs(i).toFixed(1) + ' ' + ys(pts[i + 1].b.lo).toFixed(1) + ' L' + xs(i).toFixed(1) + ' ' + cur.toFixed(1) : 'L' + xs(i).toFixed(1) + ' ' + cur.toFixed(1)) : 'L' + xs(i).toFixed(1) + ' ' + cur.toFixed(1); }).join(' ');
    const line = pts.map((q, i) => (i ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(q.v).toFixed(1)).join(' ');
    const finds = d.fires.map(f => { const a = Math.max(0, (f.from - pts[0].ms) / (10 * MIN)), b = Math.min(pts.length - 1, (f.to - pts[0].ms) / (10 * MIN)); return b < 0 ? '' : `<rect class="dcEfFind" x="${xs(a).toFixed(1)}" y="${y0}" width="${Math.max(3, xs(b) - xs(a)).toFixed(1)}" height="${y1 - y0}"/>`; }).join('');
    const last = pts[pts.length - 1], deg = E.lang === 'ar' ? '°م' : '°C';
    const xt = pts.map((q, i) => i % 24 ? '' : `<text class="dcKpTx" x="${xs(i).toFixed(1)}" y="${y1 + 20}" text-anchor="${i ? 'middle' : 'start'}">${esc(iso(E, (i === 0 ? tgDay(E, q.ms) + ' ' : '') + hhmm(q.ms)))}</text>`).join('');
    const label = t(E, 'dc.ef.at', { v: num(last.v, 2), t: hhmm(last.ms) });
    return `<svg class="dcKpSvg dcEfSvg" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(E.t('dc.ef.tabChart'))}">
      <text class="dcKpTx" x="${x0 - 6}" y="12" text-anchor="start">${esc(E.t('dc.ef.axP'))}</text><text class="dcKpTx" x="${x1 + 14}" y="12" text-anchor="end">${esc(t(E, 'dc.ef.axAir', { u: deg }))}</text>
      ${ticks.map(v => `<line class="dcKpGrid" x1="${x0}" x2="${x1}" y1="${ys(v).toFixed(1)}" y2="${ys(v).toFixed(1)}"/><text class="dcKpTx" x="${x0 - 6}" y="${(ys(v) + 4).toFixed(1)}" text-anchor="end">${esc(num(v, 2))}</text>`).join('')}
      <text class="dcKpTx" x="${x1 + 14}" y="${y0 + 4}" text-anchor="end">${esc(num(c.maxC))}</text><text class="dcKpTx" x="${x1 + 14}" y="${y1 + 4}" text-anchor="end">${esc(num(c.minC))}</text>
      ${finds}<path class="dcEfBand" d="${upper} ${lower} Z"/><path class="dcEfAir" d="${step(q => q.air, ya)}"/><path class="dcKpLine" d="${line}"/>
      <circle class="dcKpDot" cx="${xs(pts.length - 1).toFixed(1)}" cy="${ys(last.v).toFixed(1)}" r="4"/><text class="dcKpLb" x="${(xs(pts.length - 1) - 8).toFixed(1)}" y="${(ys(last.v) - 12).toFixed(1)}" text-anchor="end">${esc(iso(E, label))}</text>${xt}</svg>`;
  }
  const card = (E, key, title, lines, body, cls) => `<div class="alcard dcCard dcKpCard${cls ? ' ' + cls : ''}"${U.tag('dc.eff.w.' + key)}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(title)}</span>${info(E, lines, 'dc-ef-' + key)}</div>${body}</div>`;
  function chartTab(E){
    const R = rules(E), fs = R[0].fires.length > 0, key = (cls, k) => `<span><i class="dcEfKey" data-k="${cls}"></i>${esc(E.t('dc.ef.' + k))}</span>`;
    const lines = [E.t('dc.ef.chI1'), E.t('dc.ef.chI2'), t(E, 'dc.ef.chI3', { p: num(((dcOf(E).capacity || {}).fanShare || 0.04) * 100) }), E.t('dc.ef.chI4'), E.t('dc.ef.chI5'), E.t('dc.ef.srcAll'), read(E, E.nowMs())];
    return card(E, 'chart', E.t('dc.ef.tabChart'), lines, chartSvg(E) + `<p class="dcMeta">${esc(E.t('dc.ef.cap'))}</p><div class="dcEfLeg">${key('pue', 'kPue')}${key('band', 'kBand')}${key('air', 'kAir')}${fs ? key('find', 'kFind') : ''}</div>`);
  }

  /* ---------- the rules: a row each, with its state, its count and a 24 h strip ---------- */
  function countWord(E, n){
    const ar = E.lang === 'ar', k = ar ? (n === 0 ? 'nZero' : n === 1 ? 'nOne' : n === 2 ? 'nTwo' : n >= 3 && n <= 10 ? 'nFew' : 'nOther') : n === 1 ? 'nOne' : 'nOther';
    return t(E, 'dc.ef.' + k, { n: num(n) });
  }
  function strip(E, r){
    const now = nowMin(E), a = now - DAY, pos = ms => ((Math.min(Math.max(ms, a), now) - a) / DAY * 100).toFixed(2), mk = (k, f, tt, extra) => `<i data-k="${k}" style="inset-inline-start:${pos(f)}%;inline-size:${Math.max(0.6, +pos(tt) - +pos(f)).toFixed(2)}%" title="${esc(iso(E, extra || clock(E, f) + ' ' + clock(E, tt)))}"></i>`;
    const first = KP.hourStart(a) + 5 * HOUR, labels = [];
    for(let ms = first; ms < now - 3 * HOUR; ms += 3 * HOUR) labels.push(`<b class="dcEfTk" style="inset-inline-start:${pos(ms)}%">${esc(iso(E, (new Date(ms).toDateString() === new Date(a).toDateString() ? tgDay(E, ms) + ' ' : '') + hhmm(ms)))}</b>`);
    return `<span class="dcEfStrip" data-rule="${r.id}" data-n="${r.fires.length}" aria-hidden="true">${(r.excl || []).map(x => mk('excl', x.from, x.to, E.t('dc.ef.lExcl0') + ' · ' + x.asset)).join('')}${r.near.map(x => mk('near', x.from, x.to)).join('')}${r.fires.map(x => mk('fire', x.from, x.to)).join('')}
      <em class="dcEfTk dcEfTkS">${esc(iso(E, tgDay(E, a) + ' ' + hhmm(a)))}</em>${labels.join('')}<em class="dcEfTk dcEfTkE">${esc(iso(E, hhmm(now)))}</em></span>`;
  }
  function rulesTab(E){
    const R = rules(E), [d, cy, fd] = R, c = K(E).eff, fs = findings(E), now = nowMin(E), work = (dcOf(E).work || [])[0];
    const rd = read(E, E.nowMs()), base = E.t('dc.ef.rBasis'), win24 = E.t('dc.ef.win24');
    const row = (r, state, meaning, lines) => `<div class="dcEfRule" data-rule="${r.id}" data-on="${r.on ? 1 : 0}"><span class="dcEfDot" data-tone="${r.on ? 'finding' : 'ok'}" aria-hidden="true"></span>
      <span class="dcEfName"><b>${esc(E.t('dc.ef.' + r.id))}</b><span>${esc(meaning)}</span></span><span class="dcEfState">${esc(iso(E, state))}</span><span class="dcEfCount" data-n="${r.fires.length}">${esc(countWord(E, r.fires.length))}</span>${info(E, lines, 'dc-ef-r-' + r.id)}${strip(E, r)}</div>`;
    const r1 = row(d, d.on ? t(E, 'dc.ef.r1on', { a: clock(E, d.fires[d.fires.length - 1].from), b: clock(E, d.fires[d.fires.length - 1].to) }) : t(E, 'dc.ef.r1off', { v: num(d.now, 2), b: num(d.band.hi, 2) }), E.t('dc.ef.m1'),
      [t(E, 'dc.ef.r1rule', { k: c.drift.k, n: c.drift.forMin }), t(E, 'dc.ef.r1fig', { v: num(d.now, 3), m: num(d.band.mu, 3), s: num(d.band.sd, 3), b: num(d.band.hi, 3), h: clock(E, d.band.from) }), t(E, 'dc.ef.r1max', { n: d.maxRun }), win24,
        E.t('dc.kpi.i.pts'), E.t('dc.kpi.i.hourly'), base, E.t('dc.ef.srcAll'), rd]);
    const trip = cy.trip;
    const r2 = row(cy, cy.on ? t(E, 'dc.ef.r2on', { c: cy.worst ? cy.worst.id : '', n: cy.worst ? cy.worst.n : 0, h: c.cycle.windowH }) : E.t('dc.ef.r2off'), t(E, 'dc.ef.m2', { n: c.cycle.maxCycles, h: c.cycle.windowH }),
      [t(E, 'dc.ef.r2rule', { n: c.cycle.maxCycles, h: c.cycle.windowH }), trip ? t(E, 'dc.ef.r2fig', { u: cy.units, r: cy.running, a: trip.asset, t: hhmm(trip.at), n: c.cycle.maxCycles, h: c.cycle.windowH }) : t(E, 'dc.ef.r2fig0', { u: cy.units, r: cy.running, n: c.cycle.maxCycles, h: c.cycle.windowH }),
        win24, E.t('dc.ef.r2pts'), E.t('dc.ef.r2iv'), base, E.t('dc.ef.r2src'), t(E, 'dc.ef.r2read', { t: hhmmss(E.nowMs()) })]);
    const w = fd.win;
    const r3 = row(fd, fd.on ? t(E, 'dc.ef.r3on', { r: fd.rooms.filter(q => q.found).map(q => hallName(E, q.hall)).join(', ') }) : E.t('dc.ef.r3off'), t(E, 'dc.ef.m3', { p: c.feed.spreadPct, n: c.feed.forMin }),
      [t(E, 'dc.ef.r3rule', { p: c.feed.spreadPct, n: c.feed.forMin })].concat(fd.rooms.map(q => t(E, q.win ? 'dc.ef.r3roomWin' : 'dc.ef.r3room', { h: hallName(E, q.hall), a: q.a, b: q.b, ka: num(Math.round(q.ka)), kb: num(Math.round(q.kb)), s: num(Math.round(q.spread)) })),
        [w ? t(E, 'dc.ef.r3excl', { p: w.asset, wo: w.wo, f: hhmm(w.from), to: hhmm(w.to) }) : '', E.t('dc.ef.r3excl2'), E.t('dc.ef.r3phase'), win24, E.t('dc.ef.r3pts'), base, E.t('dc.ef.r3src'), rd]));
    const leg = `<p class="dcEfLeg dcEfLegR"><span><i class="dcEfKey" data-k="fire"></i>${esc(E.t('dc.ef.lFire'))}</span><span><i class="dcEfKey" data-k="near"></i>${esc(E.t('dc.ef.lNear'))}</span><span><i class="dcEfKey" data-k="excl"></i>${esc(w ? t(E, 'dc.ef.lExcl', { a: w.asset, f: iso(E, hhmm(w.from)), to: iso(E, hhmm(w.to)) }) : E.t('dc.ef.lExcl0'))}</span></p>`;
    return card(E, 'rules', E.t('dc.ef.rT'), [E.t('dc.ef.rWhat'), fs.length ? '' : E.t('dc.ef.rNone'), base, E.t('dc.ef.rSrc'), rd], `<div class="dcEfRules">${r1}${r2}${r3}</div>${leg}`);
  }

  /* ---------- the page ---------- */
  P.WIDGETS.dcEff = E => {
    if(!dcOf(E) || !K(E) || !K(E).eff) return `<div class="pwarea dcEf" data-pg="dc-eff"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const tab = E.state.dcEfTab === 'rules' ? 'rules' : 'chart';
    const tabs = `<div class="pftabs dcTabs" role="tablist">${[['chart', 'tabChart'], ['rules', 'tabRules']].map(([id, k]) => `<button type="button" class="pftab" role="tab" aria-selected="${tab === id}" data-act="dcEfTab" data-v="${id}">${esc(E.t('dc.ef.' + k))}</button>`).join('')}</div>`;
    return `<div class="pwarea dcPower dcEf" data-pg="dc-eff">${banner(E)}${tiles(E)}${tabs}${tab === 'rules' ? rulesTab(E) : chartTab(E)}</div>`;
  };

  window.EKO_DC_EF = { rules, findings, figures, outdoor };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcEfTab: el => window.EKO.set({ dcEfTab: el.dataset.v === 'rules' ? 'rules' : 'chart' })
  });
})();
