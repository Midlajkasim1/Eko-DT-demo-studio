/* Data Centre plug-in: the Capacity page. What each hall can still take: its power, cooling and rack positions, which
   of them binds first, and how much power is stranded because of it. Loaded after module.js, which gives the menu entry,
   the page and the shared helpers. Every sample figure comes from demo-data.js; the sums are made here, one rule for the
   tiles and the tables. Advisory: nothing is written to the plant. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || P.WIDGETS.dcCap) return;
  const { esc, t, word, num, info, active, worstFirst, hallName, later, subOn, iso } = U;

  const WORDS = [
    ['mw', 'MW', 'م.و'],
    ['kw', 'kW', 'ك.و'],
    ['d', 'days', 'يومًا'],
    ['site', 'Site IT load', 'حمل تقنية المعلومات للموقع'],
    ['top', 'Most loaded hall', 'القاعة الأعلى حملًا'],
    ['days', 'Days to 80 percent power', 'أيام حتى 80 بالمئة من الطاقة'],
    ['stranded', 'Stranded capacity', 'السعة العالقة'],
    ['siteL', 'plan limit {p} MW · design {c} MW', 'حد الخطة {p} ميغاواط · التصميم {c} ميغاواط'],
    ['topI', 'Its share of design power now; {q}% at its {d} day peak.', 'حصته من القدرة التصميمية الآن؛ {q}% في ذروة {d} أيام.'],
    ['daysL', 'range {lo} to {hi} days', 'النطاق {lo} إلى {hi} يوما'],
    ['strSub', 'all halls, the rule of the table below', 'كل القاعات، بقاعدة الجدول أدناه'],
    ['siteCap', 'of {c} MW design across the four halls', 'من {c} م.و تصميمية عبر القاعات الأربع'],
    ['itSite', 'The four halls\' racks at this minute: {k} kW. The Overview, Capacity and the Brief read this one figure; the KPIs page reads IT at the UPS output, hourly.', 'خزائن القاعات الأربع في هذه الدقيقة: {k} كيلوواط. تقرأ النظرة العامة والسعة والموجز هذا الرقم نفسه؛ وتقرأ صفحة المؤشرات تقنية المعلومات عند مخرج UPS كل ساعة.'],
    ['daysCap2', '{h}, from the {d} day peak ({p}%); a range of {lo} to {hi} days at the growth assumed (12% a year, 8 to 16%, which includes denser racks); where space is nearly full, space binds before power', '{h}، من ذروة {d} أيام ({p}%)؛ بمدى {lo} إلى {hi} يومًا عند النمو المفترض (12% سنويًا، 8 إلى 16%، ويشمل خزائن أكثف)؛ حيث تكاد المساحة تمتلئ تقيّد المساحة قبل القدرة'],
    ['strandedCap2', 'One rule for this tile and the tables: in each hall, what can be used is the smallest of the power headroom, the cooling headroom (0 while the hall is in thermal alarm) and what the free positions take at the present density; the rest of the power headroom is stranded.', 'قاعدة واحدة لهذا المؤشر والجداول: في كل قاعة، ما يمكن استخدامه هو الأصغر بين هامش الطاقة وهامش التبريد (0 ما دامت القاعة في إنذار حراري) وما تستوعبه المواقع الحرة بالكثافة الحالية؛ والباقي من هامش الطاقة عالق.'],
    ['sum', 'Stranded per hall: {s} = {k} kW, by the rule of the table below.', 'العالق لكل قاعة: {s} = {k} ك.و، بقاعدة الجدول أدناه.'],
    ['hlC', '{h}: cooling held at 0 headroom while its thermal alarm stands (rule); power 80% in {lo} to {hi} days', '{h}: التبريد بلا هامش ما دام الإنذار الحراري قائمًا (قاعدة)؛ القدرة 80% خلال {lo} إلى {hi} يومًا'],
    ['hlS', '{h}: space binds; power 80% in {lo} to {hi} days', '{h}: المساحة تقيّد؛ القدرة 80% خلال {lo} إلى {hi} يومًا'],
    ['hl', '{h} at {p}% of its design power; 80% in {lo} to {hi} days', '{h} عند {p}% من قدرته التصميمية؛ 80% خلال {lo} إلى {hi} يوما'],
    ['tblT', 'Power, cooling and space per hall', 'الطاقة والتبريد والمساحة لكل قاعة'],
    ['wiT', 'What if: add racks', 'ماذا لو: إضافة خزائن'],
    ['secs', 'Sections', 'الأقسام'],
    ['s1', 'Stranded capacity', 'السعة العالقة'],
    ['s2', 'Power, cooling and space per hall', 'القدرة والتبريد والمساحة لكل قاعة'],
    ['s3', 'Peak power against design', 'ذروة القدرة مقابل التصميم'],
    ['s4', 'Detail per hall', 'التفاصيل لكل قاعة'],
    ['stT', 'Stranded capacity by what limits it', 'السعة المعزولة حسب ما يحدها'],
    ['h.hall', 'Hall', 'القاعة'],
    ['h.kw', 'Stranded, kW', 'معزولة، كيلوواط'],
    ['h.c', 'What binds', 'ما يقيّد'],
    ['h.p', 'Power headroom, kW', 'هامش الطاقة، كيلوواط'],
    ['h.co', 'Cooling headroom, kW', 'هامش التبريد، كيلوواط'],
    ['h.s', 'Free positions take, kW', 'تأخذ المواضع الحرة، كيلوواط'],
    ['freeIt', 'What would free it (advisory)', 'ما قد يحررها (إرشادي)'],
    ['c.space', 'Space bound', 'مقيدة بالمساحة'],
    ['c.power', 'Power bound', 'مقيدة بالطاقة'],
    ['c.cooling', 'Cooling bound', 'مقيدة بالتبريد'],
    ['fc', '{h}: when the thermal alarm clears, the cooling returns; {n} free positions then take {s} kW at the present density; {k} kW stays stranded unless density rises', '{h}: عند زوال الإنذار الحراري يعود التبريد؛ تأخذ عندها {n} مواقع فارغة {s} ك.و بالكثافة الحالية؛ وتبقى {k} ك.و معزولة ما لم تزد الكثافة'],
    ['fs', '{n} free positions take {s} kW at the present density; {k} kW stays stranded unless density rises', '{n} مواضع حرة تأخذ {s} ك.و بالكثافة الحالية؛ وتبقى {k} ك.و معطلة ما لم ترتفع الكثافة'],
    ['fp', '{k} kW more design power uses it', '{k} كيلوواط إضافية من طاقة التصميم تستخدمها'],
    ['foot1', '{b} kW with {h} cooling bound during the alarm.', '{b} ك.و مع تقييد التبريد في {h} أثناء الإنذار.'],
    ['foot0', '{b} kW by this rule.', '{b} ك.و بهذه القاعدة.'],
    ['i1', 'The Stranded capacity tile reads {a} kW, the sum of this table.', 'يعرض مؤشر السعة العالقة {a} كيلوواط، مجموع هذا الجدول.'],
    ['i2', 'What can be used is the smallest of the power headroom, the cooling headroom and what the free positions take at the present density. The rest of the power headroom is stranded.', 'ما يمكن استخدامه هو الأصغر بين هامش الطاقة وهامش التبريد وما تأخذه المواضع الحرة بالكثافة الحالية. والباقي من هامش الطاقة معزول.'],
    ['i3', 'Advisory: EKO changes nothing.', 'إرشادي: لا يغير EKO شيئا.'],
    ['power', 'Power', 'الطاقة'],
    ['cool', 'Cooling', 'التبريد'],
    ['space', 'Space', 'المساحة'],
    ['pos', 'positions', 'مواضع'],
    ['binds', 'binds first', 'يقيّد أولا'],
    ['coolAl', '0 available while in thermal alarm', '0 متاح أثناء الإنذار الحراري'],
    ['feedOnly', '{f} feed only', 'التغذية {f} فقط'],
    ['tblCap', 'kW against design (cooling: the IT and the in-hall fans); headroom; days to {p} percent from the 7 day peak', 'ك.و مقابل التصميم (التبريد: تقنية المعلومات ومراوح القاعات)؛ الهامش؛ الأيام حتى {p} بالمئة من ذروة 7 أيام'],
    ['foot', 'Design figures, growth and rack positions are assumptions in the site config. Space: rack positions filled.', 'أرقام التصميم والنمو ومواقع الخزائن افتراضات في إعداد الموقع. المساحة: مواقع الخزائن المشغولة.'],
    ['srcCp', 'Rack power every 60 s (demo engine; DCIM in production); design capacities from the design basis (assumptions in the site\'s settings).', 'طاقة الخزائن كل 60 ث (المحرك التجريبي؛ DCIM في التشغيل الفعلي)؛ السعات التصميمية من أساس التصميم (افتراضات في إعدادات الموقع).'],
    ['detT', 'Detail per hall', 'التفاصيل لكل قاعة'],
    ['cool0', '0 available while in thermal alarm, a rule, not a measured figure ({a} of {b} kW installed)', '0 متاح أثناء الإنذار الحراري، قاعدة وليس رقمًا مقاسًا ({a} من {b} كيلوواط مركّب)'],
    ['full', 'full', 'ممتلئة'],
    ['dRange', '{lo} to {hi}', '{lo} إلى {hi}'],
    ['now', 'Reached', 'بلغت'],
    ['lim.design', 'design', 'التصميم'],
    ['of.space', 'of space', 'من المساحة'],
    ['of.power', 'of power', 'من الطاقة'],
    ['of.cooling', 'of cooling', 'من التبريد'],
    ['d.hall', 'Hall', 'القاعة'],
    ['d.power', 'Power kW', 'الطاقة ك.و'],
    ['d.cool', 'Cooling kW', 'التبريد ك.و'],
    ['d.space', 'Space', 'المساحة'],
    ['d.heads', 'Headroom power · cooling', 'الهامش طاقة · تبريد'],
    ['d.feed', 'One feed headroom', 'هامش التغذية الواحدة'],
    ['d.str', 'Stranded, kW (cause)', 'العالقة، ك.و (السبب)'],
    ['d.days', 'Days to 80%', 'أيام حتى 80%'],
    ['add', 'Add a data hall', 'إضافة قاعة بيانات'],
    ['addI', 'Adds a data hall from a template, in three steps: template, details, review.', 'يضيف قاعة بيانات من قالب في ثلاث خطوات: القالب والتفاصيل والمراجعة.'],
    ['elec', 'Electrical {n}', 'كهرباء {n}'],
    ['plan', 'Plan', 'المخطط'],
    ['planI1', 'Drawn from data: the hall records and the rack, chiller and generator positions. No model is needed, so this works on a site before any BIM model exists.', 'مرسوم من البيانات: سجلات القاعات ومواضع الخزائن والمبردات والمولدات. لا يلزم نموذج، لذا يعمل في موقع قبل وجود أي نموذج BIM.'],
    ['planI2', 'Racks by the Thermal rule, alarms by the rule of the model. PDU places are assumed; cooling units show only where the CFD case places them, also assumed.', 'الخزائن وفق قاعدة الحرارة، والإنذارات وفق قاعدة النموذج. مواضع وحدات PDU مفترضة، ووحدات التبريد تظهر فقط حيث تضعها حالة CFD وهي مفترضة أيضا.'],
    ['planI3', 'Click a hall to open it, a rack to open the rack. The plan follows the selection.', 'انقر قاعة لفتحها أو خزانة لفتح الخزانة. يتبع المخطط التحديد.'],
    ['stale', 'stale', 'قديمة'],
    ['dot', 'Dot: alarm, colour by priority', 'نقطة: إنذار، اللون حسب الأولوية'],
    ['bands', 'Rack inlet bands', 'نطاقات حرارة دخول الخزائن'],
    ['kOk', '{lo} to {hi} °C', '{lo} إلى {hi} °م'],
    ['kHigh', 'above {hi} °C', 'فوق {hi} °م'],
    ['kOver', 'above {a} °C', 'فوق {a} °م'],
    ['kFree', 'free position', 'موضع شاغر'],
    ['maxT', 'Site plan: power, cooling and space', 'مخطط الموقع: القدرة والتبريد والمساحة'],
    ['maxHint', 'Press a hall to select it and mark its bars; press a rack for its power, cooling share and position.', 'اضغط قاعة لتحديدها وتمييز أشرطتها؛ واضغط خزانة لترى قدرتها وحصتها من التبريد وموضعها.'],
    ['none', 'Press a rack or a hall on the plan.', 'اضغط خزانة أو قاعة على المخطط.'],
    ['rkWhere', '{h}, row {r}', '{h}، الصف {r}'],
    ['rkUsed', 'Position in use', 'موضع مستخدم'],
    ['rkFree', 'Free position', 'موضع شاغر'],
    ['rkFreeC', 'Takes about {k} kW at the hall\'s present density', 'يأخذ نحو {k} كيلوواط بالكثافة الحالية للقاعة'],
    ['rkPwL', 'Power', 'القدرة'],
    ['rkPw', '{k} kW, strip rated {r} kW', '{k} كيلوواط، تصنيف الشريط {r} كيلوواط'],
    ['rkCoolL', 'Cooling share', 'حصة التبريد'],
    ['rkCool', '{k} kW of the hall\'s {c} kW cooling load ({p}%)', '{k} كيلوواط من حمل تبريد القاعة البالغ {c} كيلوواط ({p}%)'],
    ['rkCoolB', 'Basis: the rack\'s power times the hall\'s cooling to IT ratio, {f}', 'الأساس: قدرة الخزانة مضروبة في نسبة التبريد إلى تقنية المعلومات في القاعة، {f}'],
    ['rkInlet', 'Inlet', 'الدخول'],
    ['open', 'Open in Thermal', 'فتح في الحرارة'],
    ['hPos', '{u} of {o} positions in use', '{u} من {o} موضعًا مستخدمًا'],
    ['hBars', 'Its bars are marked in Power, cooling and space per hall.', 'أشرطتها مميزة في القدرة والتبريد والمساحة لكل قاعة.'],
    ['close', 'Close', 'إغلاق'],
    ['expand', 'Expand', 'توسيع'],
    ['trT', 'Peak power against design, 30 days back, and days to 80 percent', 'ذروة الطاقة مقابل التصميم، 30 يوما مضت، والأيام حتى 80 بالمئة'],
    ['trH', 'Daily peak (rack strips)', 'الذروة اليومية (أشرطة الخزائن)'],
    ['trI', 'The solid line is each hall\'s daily peak hour against its design IT, from the engine\'s history.', 'الخط المتصل هو ساعة الذروة اليومية لكل قاعة مقابل تصميم تقنية المعلومات، من سجل المحرك.'],
    ['trI2', 'The dashed line runs to 80 percent at the middle of the growth range; the days shown are the range, as on the tile.', 'يمتد الخط المتقطع إلى 80 بالمئة عند منتصف نطاق النمو؛ الأيام المعروضة هي النطاق كما في المؤشر.'],
    ['today', 'Today', 'اليوم'],
    ['d80', '{h}: 80 percent in {lo} to {hi} days', '{h}: 80 بالمئة خلال {lo} إلى {hi} يوما'],
    ['trP', 'At the assumed growth, {g}% a year ({lo} to {hi}%), projection', 'بالنمو المفترض، {g}% سنويًا ({lo} إلى {hi}%)، إسقاط'],
    ['hallN', 'Hall {n}', 'قاعة {n}']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.cp.' + k] = en; I.ar['dc.cp.' + k] = ar; });

  const round = v => Math.round(v);
  const CP = window.EKO_DC_CP = {};
  const hallOf = (E, id) => ((E.data.assets || []).find(a => a.id === id) || {}).hall || null;
  const openAsset = id => `data-act="openAsset" data-asset="${esc(id)}" data-tab="alarms"`;
  const priority = a => `<span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" aria-hidden="true"></span>`;
  /* a hall is in thermal alarm while its supply air alarm is active: its cooling headroom reads 0 by rule */
  const thermAl = (E, id) => active(E).some(a => a.asset === 'SA-' + id);

  /* One row a hall. The rule for what binds: what can be used is the smallest of the power headroom, the cooling headroom
     (0 while the hall is in thermal alarm) and what the free positions take at the present density; the rest of the power
     headroom is stranded, and the smallest of the three is what binds. */
  function calc(E){
    const dc = E.data.dataCentre, C = dc && dc.capacity;
    if(!C || !dc.halls) return null;
    const plan = C.planPct / 100, ln = Math.log;
    const days = (pk, g) => pk >= plan ? 0 : ln(plan / pk) / ln(1 + g / 100) * 365;
    return dc.halls.filter(h => C.halls[h.id]).map(h => {
      const d = C.halls[h.id], it = h.itKw, cap = h.capKw, coolKw = it * (1 + C.fanShare), coolCap = C.designCoolKw, pk = d.peakKw / cap;
      const al = thermAl(E, h.id), power = cap - it, coolRaw = coolCap - coolKw, cool = al ? 0 : coolRaw;
      const free = Math.max(0, d.of - d.used), space = free * it / d.used, use = Math.min(power, cool, space);
      /* the racks of the hall, the free positions with none in them, and each used rack's power scaled so they add up to the hall's IT load */
      const th = ((dc.thermal || {}).halls || []).find(q => q.hall === h.id), freeSet = new Set(d.free || []), racks = [];
      ((th && th.rows) || []).forEach(row => row.racks.forEach(rk => racks.push(Object.assign({ row: row.id }, rk, { free: freeSet.has(rk.id) }))));
      const sum = racks.reduce((a, rk) => a + (rk.free ? 0 : rk.kw), 0) || 1;
      racks.forEach(rk => { rk.kw = rk.free ? 0 : +(rk.kw * it / sum).toFixed(1); });
      return { id: h.id, h, it, cap, coolKw, coolCap, al, power, coolRaw, cool, free, space, use, used: d.used, of: d.of, racks, freeSet,
        daily: (d.daily || []).map(v => v / cap * 100),
        cause: use === cool ? 'cooling' : use === space ? 'space' : 'power', kw: Math.max(0, power - use),
        powerPct: it / cap * 100, coolPct: coolKw / coolCap * 100, spacePct: d.used / d.of * 100, peakPct: pk * 100,
        days: { mid: round(days(pk, C.growthPct)), lo: round(days(pk, C.growthRange[1])), hi: round(days(pk, C.growthRange[0])) } };
    });
  }
  CP.calc = calc;
  /* whole numbers that add up to the whole of their sum, the largest remainders rounded up */
  function parts(vals){
    const base = vals.map(Math.floor), left = round(vals.reduce((a, b) => a + b, 0)) - base.reduce((a, b) => a + b, 0);
    vals.map((v, i) => [v - base[i], i]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, left)).forEach(([, i]) => { base[i]++; });
    return base;
  }

  const hallBtn = (E, id) => subOn('thermal')
    ? `<button type="button" class="dcCpHall" data-act="dcCpHall" data-v="${esc(id)}">${esc(hallName(E, id))}</button>` : `<span>${esc(hallName(E, id))}</span>`;
  const rng = (E, d) => d.mid ? t(E, 'dc.cp.dRange', { lo: num(d.lo), hi: num(d.hi) }) : E.t('dc.cp.now');

  function banner(E, top){
    const text = t(E, top.cause === 'cooling' ? 'dc.cp.hlC' : top.cause === 'space' ? 'dc.cp.hlS' : 'dc.cp.hl',
      { h: hallName(E, top.id), p: num(top.powerPct), lo: num(top.days.lo), hi: num(top.days.hi) });
    /* the hall's own supply air alarm first: it is what holds its cooling at 0 */
    const own = active(E).filter(a => (a.hall || hallOf(E, a.asset)) === top.id).sort((a, b) => (b.asset === 'SA-' + top.id) - (a.asset === 'SA-' + top.id) || worstFirst(a, b));
    return own.length ? `<button type="button" class="dcAction" data-sev="${esc(own[0].sev)}" ${openAsset(own[0].asset)}>${priority(own[0])}<span>${esc(text)}</span></button>`
      : `<div class="dcBanner" data-sev="ok"><b>${esc(text)}</b></div>`;
  }

  function tiles(E, rows, top, str){
    const C = E.data.dataCentre.capacity, cap = rows.reduce((s, r) => s + r.cap, 0), tot = rows.reduce((s, r) => s + r.it, 0);
    const tile = (key, value, unit, sub, lines) => `<div class="dcTile"><div class="dcH"><span>${esc(E.t('dc.cp.' + key))}</span>${info(E, lines, 'dc-cp-' + key)}</div>
      <p class="dcGnV"><b>${esc(iso(E, value))}</b>${unit ? ` <small>${esc(unit)}</small>` : ''}</p><p class="dcGnSub">${esc(sub)}</p></div>`;
    return `<div class="dcTiles">
      ${tile('site', num(tot / 1000, 2), E.t('dc.cp.mw'), t(E, 'dc.cp.siteL', { p: num(cap / 1000 * C.planPct / 100, 1), c: num(cap / 1000, 1) }),
        [t(E, 'dc.cp.siteCap', { c: num(cap / 1000, 1) }), t(E, 'dc.cp.itSite', { k: num(round(tot)) })])}
      ${tile('top', num(round(top.powerPct)) + '%', '', hallName(E, top.id), [t(E, 'dc.cp.topI', { q: num(round(top.peakPct)), d: C.peakDays })])}
      ${tile('days', top.days.mid ? num(top.days.mid) : E.t('dc.cp.now'), top.days.mid ? E.t('dc.cp.d') : '', top.days.mid ? t(E, 'dc.cp.daysL', { lo: num(top.days.lo), hi: num(top.days.hi) }) : '',
        [t(E, 'dc.cp.daysCap2', { h: hallName(E, top.id), d: C.peakDays, p: num(round(top.peakPct)), lo: num(top.days.lo), hi: num(top.days.hi) })])}
      ${tile('stranded', num(round(str)), E.t('dc.cp.kw'), E.t('dc.cp.strSub'),
        [E.t('dc.cp.strandedCap2'), t(E, 'dc.cp.sum', { s: parts(rows.map(r => r.kw)).map((k, i) => hallName(E, rows[i].id) + ' ' + num(k)).join(' + '), k: num(round(str)) })])}</div>`;
  }

  const card = (E, i, title, tip, body) => `<div class="alcard dcCard dcCpCard" data-sec="${i}"><div class="dcH"><span class="alcardt">${esc(title)}</span>${info(E, tip, 'dc-cp-s' + i)}</div>${body}</div>`;
  const table = (heads, rows) => `<div class="dcCpWrap"><table class="dcCpT"><thead><tr>${heads.map(([h, n]) => `<th scope="col"${n ? ' class="dcCpN"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;

  function stranded(E, rows, str){
    const free = r => r.cause === 'cooling'
      ? t(E, 'dc.cp.fc', { h: hallName(E, r.id), n: r.free, s: num(round(Math.min(r.space, r.power))), k: num(round(Math.max(0, r.power - Math.min(r.power, r.coolRaw, r.space)))) })
      : r.cause === 'space' ? t(E, 'dc.cp.fs', { n: r.free, s: num(round(r.space)), k: num(round(r.kw)) }) : t(E, 'dc.cp.fp', { k: num(round(r.kw)) });
    const body = rows.map(r => `<tr><th scope="row">${hallBtn(E, r.id)}</th><td class="dcCpN"><b>${esc(num(round(r.kw)))}</b></td>
      <td>${esc(E.t('dc.cp.c.' + r.cause))}${r.al ? ' · ' + esc(E.t('dc.cp.coolAl')) : ''}${info(E, [E.t('dc.cp.freeIt') + ': ' + free(r)], 'dc-cp-st-' + r.id)}</td>
      <td class="dcCpN">${esc(num(round(r.power)))}</td><td class="dcCpN">${esc(num(round(r.cool)))}</td><td class="dcCpN">${esc(num(round(r.space)))}</td></tr>`).join('');
    const al = rows.find(r => r.al), n = round(str);
    const heads = [[E.t('dc.cp.h.hall')], [E.t('dc.cp.h.kw'), 1], [E.t('dc.cp.h.c')], [E.t('dc.cp.h.p'), 1], [E.t('dc.cp.h.co'), 1], [E.t('dc.cp.h.s'), 1]];
    return card(E, 0, E.t('dc.cp.stT'), [t(E, al ? 'dc.cp.foot1' : 'dc.cp.foot0', { b: num(n), h: al ? hallName(E, al.id) : '' }), t(E, 'dc.cp.i1', { a: num(n) }), E.t('dc.cp.i2'), E.t('dc.cp.i3')], table(heads, body));
  }

  /* the bars of one hall: each as a share of what it is rated for, the one that binds first marked; a mark at the plan limit */
  function hallBars(E, r, plan){
    const row = (k, label, text, pct, sub) => `<div class="dcCpRow"><div class="dcCpRL"><span>${esc(label)}</span>${r.cause === k ? `<b class="dcCpBind">${esc(E.t('dc.cp.binds'))}</b>` : ''}<span class="dcCpRV">${esc(iso(E, text))}</span></div>
      <span class="dcCpBar" data-bind="${r.cause === k ? 1 : 0}"><i style="inline-size:${Math.max(0, Math.min(100, pct))}%"></i><b style="inset-inline-start:${plan}%"></b></span>${sub ? `<p class="dcCpSub">${esc(sub)}</p>` : ''}</div>`;
    const kw = E.t('dc.cp.kw');
    return `<div class="dcCpHallBars" data-sel="${E.state.dcCpSelHall === r.id ? 1 : 0}"><p class="dcCpHN">${hallBtn(E, r.id)}${r.h.feeds === 'A' ? `<span class="dcCpTag">${esc(t(E, 'dc.cp.feedOnly', { f: 'A' }))}</span>` : ''}</p>
      ${row('power', E.t('dc.cp.power'), num(round(r.it)) + ' / ' + num(r.cap) + ' ' + kw, r.powerPct)}
      ${row('cooling', E.t('dc.cp.cool'), num(round(r.coolKw)) + ' / ' + num(r.coolCap) + ' ' + kw, r.coolPct, r.al ? E.t('dc.cp.coolAl') : '')}
      ${row('space', E.t('dc.cp.space'), r.used + ' / ' + r.of + ' ' + E.t('dc.cp.pos'), r.spacePct)}</div>`;
  }
  function perHall(E, rows){
    const C = E.data.dataCentre.capacity, sel = E.state.dcCpSelHall, drawn = !!CP.plan;
    const open = !E.state.dcCpPlanOff;
    const plan = !drawn ? '' : `<div class="dcCpPlan" data-open="${open ? 1 : 0}"><div class="dcCpPlanH"><button type="button" class="dcCpPlanT" data-act="dcCpPlanTg" aria-expanded="${open}">${esc(E.t('dc.cp.plan'))}<span aria-hidden="true">${open ? '▴' : '▾'}</span></button>
      ${info(E, [E.t('dc.cp.planI1'), E.t('dc.cp.planI2'), E.t('dc.cp.planI3')], 'dc-cp-plan')}
      ${open ? `<button type="button" class="dcCpExp" data-act="dcCpMax" title="${esc(E.t('dc.cp.expand'))}" aria-label="${esc(E.t('dc.cp.expand'))}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M9.500 2.500h4v4M6.500 13.500h-4v-4M13.500 2.500 9 7M2.500 13.500 7 9"/></svg></button>` : ''}</div>
      ${open ? CP.plan(E, rows, { selHall: sel }) + CP.legend(E) : ''}</div>`;
    return card(E, 1, E.t('dc.cp.tblT'), [t(E, 'dc.cp.tblCap', { p: C.planPct }), E.t('dc.cp.foot'), E.t('dc.cp.srcCp')],
      `<div class="dcCpTwo"><div class="dcCpHalls">${rows.map(r => hallBars(E, r, C.planPct)).join('')}</div>${plan}</div>`);
  }

  /* each hall's daily peak against its design for the last 30 days, and a line to the plan limit at the growth assumed;
     where it is reached inside 120 days the point is marked and named with its range */
  function chart(E, rows){
    const C = E.data.dataCentre.capacity, HZ = 120, PLAN = C.planPct, Wd = 1000, Hd = 300, L0 = 40, R0 = 200, T0 = 12, B0 = 26, y0 = 40, y1 = 90;
    const xs = d => L0 + (d + 30) / (30 + HZ) * (Wd - L0 - R0), ys = v => T0 + (1 - (v - y0) / (y1 - y0)) * (Hd - T0 - B0), f = v => v.toFixed(1);
    const tick = (x, y, s, a) => `<text class="dcCpAx" x="${f(x)}" y="${f(y)}" text-anchor="${a}">${esc(s)}</text>`;
    const grid = [40, 60, 80].map(v => `<line class="dcCpGl" data-plan="${v === PLAN ? 1 : 0}" x1="${L0}" x2="${Wd - R0}" y1="${f(ys(v))}" y2="${f(ys(v))}"/>${tick(L0 - 6, ys(v) + 4, v + '%', 'end')}`).join('');
    const axis = [-30, 0, 30, 60, 90, 120].map(d => tick(xs(d), Hd - 8, d === 0 ? E.t('dc.cp.today') : (d > 0 ? '+' : '') + d + ' ' + E.t('dc.cp.d'), 'middle')).join('');
    /* the names at the line ends, kept a line apart */
    const ends = rows.map(r => { const last = r.daily[r.daily.length - 1], d = r.days.mid, yEnd = ys(d ? last + (PLAN - last) * Math.min(1, HZ / d) : last); return { r, y: yEnd }; }).sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => { if(i && e.y - ends[i - 1].y < 13) e.y = ends[i - 1].y + 13; });
    const lines = rows.map(r => {
      const n = r.daily.length, path = r.daily.map((v, i) => (i ? 'L' : 'M') + f(xs(i - (n - 1))) + ' ' + f(ys(v))).join(''), last = r.daily[n - 1], d = r.days.mid;
      const proj = d ? `<line class="dcCpProj" x1="${f(xs(0))}" y1="${f(ys(last))}" x2="${f(xs(Math.min(d, HZ)))}" y2="${f(ys(last + (PLAN - last) * Math.min(1, HZ / d)))}"/>` : '';
      const hit = d && d <= HZ ? `<circle class="dcCpD80" cx="${f(xs(d))}" cy="${f(ys(PLAN))}" r="4"/><text class="dcCpNote" x="${f(xs(d) + 8)}" y="${f(ys(PLAN) - 8)}">${esc(t(E, 'dc.cp.d80', { h: hallName(E, r.id), lo: num(r.days.lo), hi: num(r.days.hi) }))}</text>` : '';
      return `<path class="dcCpTl" d="${path}"/>${proj}${hit}`;
    }).join('') + ends.map(e => tick(Wd - R0 + 8, e.y + 4, hallName(E, e.r.id), 'start').replace('class="dcCpAx"', 'class="dcCpAx" dir="auto"')).join('');
    const svg = `<svg class="dcCpChart" viewBox="0 0 ${Wd} ${Hd}" role="img" aria-label="${esc(E.t('dc.cp.trT'))}" dir="ltr">${grid}<line class="dcCpNow" x1="${f(xs(0))}" x2="${f(xs(0))}" y1="${T0}" y2="${Hd - B0}"/>${lines}${axis}</svg>`;
    const key = `<p class="dcCpKey"><span><i></i>${esc(E.t('dc.cp.trH'))}</span><span><i data-dash="1"></i>${esc(t(E, 'dc.cp.trP', { g: C.growthPct, lo: C.growthRange[0], hi: C.growthRange[1] }))}</span></p>`;
    return card(E, 2, E.t('dc.cp.trT'), [E.t('dc.cp.trI'), E.t('dc.cp.trI2')], svg + key);
  }

  function detail(E, rows){
    const kw = n => num(round(n));
    const body = rows.map(r => `<tr><th scope="row">${esc(hallName(E, r.id))}</th>
      <td>${esc(iso(E, kw(r.it) + ' / ' + num(r.cap) + ' (' + round(r.powerPct) + '%)'))}</td>
      <td>${esc(iso(E, kw(r.coolKw) + ' / ' + num(r.coolCap) + ' (' + round(r.coolPct) + '%)'))}</td>
      <td>${esc(iso(E, r.used + ' / ' + r.of + ' (' + round(r.spacePct) + '%)'))}${r.used >= r.of ? ` <span class="dcCpCap">${esc(E.t('dc.cp.full'))}</span>` : ''}</td>
      <td>${esc(iso(E, kw(r.power) + ' · ' + (r.al ? t(E, 'dc.cp.cool0', { a: kw(r.coolKw), b: num(r.coolCap) }) : kw(r.cool))))}</td>
      <td>${esc(iso(E, kw(r.power)))} <span class="dcCpCap">${esc(E.t('dc.cp.lim.design'))}</span></td>
      <td>${esc(iso(E, kw(r.kw)))} <span class="dcCpCap">${esc(E.t('dc.cp.of.' + r.cause))}</span></td>
      <td>${esc(iso(E, rng(E, r.days)))}</td></tr>`).join('');
    const heads = ['hall', 'power', 'cool', 'space', 'heads', 'feed', 'str', 'days'].map(k => [E.t('dc.cp.d.' + k)]);
    return card(E, 3, E.t('dc.cp.detT'), [E.t('dc.cp.foot')], table(heads, body));
  }

  P.WIDGETS.dcCap = E => {
    const rows = calc(E);
    if(!rows || !rows.length) return `<div class="pwarea dcCp" data-pg="dc-capacity"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const top = rows.slice().sort((a, b) => b.powerPct - a.powerPct)[0], str = rows.reduce((s, r) => s + r.kw, 0);
    const secs = [[0, E.t('dc.cp.s1'), stranded(E, rows, str)], [1, E.t('dc.cp.s2'), perHall(E, rows)], [2, E.t('dc.cp.s3'), chart(E, rows)], [3, E.t('dc.cp.s4'), detail(E, rows)]];
    const sel = secs.some(s => s[0] === E.state.dcCpSec) ? E.state.dcCpSec : 0;
    const tabs = `<div class="pftabs dcTabs" role="tablist"><button type="button" class="pftab" role="tab" aria-selected="true">${esc(E.t('dc.cp.tblT'))}</button>
      <button type="button" class="pftab" role="tab" aria-selected="false" disabled title="${esc(E.t('dc.nd.later'))}">${esc(E.t('dc.cp.wiT'))}</button></div>`;
    const chips = `<div class="dcCpSecs" role="group" aria-label="${esc(E.t('dc.cp.secs'))}">${secs.map(s => `<button type="button" class="dcCpChip" data-act="dcCpSec" data-v="${s[0]}" aria-pressed="${s[0] === sel}">${esc(s[1])}</button>`).join('')}</div>`;
    return `<div class="pwarea dcPower dcCp" data-pg="dc-capacity">${banner(E, top)}
      <div class="dcCpAdd">${later(E, 'dc.cp.add')}${info(E, [E.t('dc.cp.addI')], 'dc-cp-add')}</div>
      ${tiles(E, rows, top, str)}${tabs}${chips}${secs.map(s => s[2]).join('')}${E.state.dcCpMax && CP.max ? CP.max(E, rows) : ''}</div>`;
  };

  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    /* a hall's name opens the Thermal page at that hall */
    dcCpHall: el => { const E = window.EKO; E.state.dcHall = el.dataset.v; E.state.dcRow = null; E.go('dc-thermal', 'datacentre', 'thermal'); },
    /* a hall pressed on the plan is chosen and its bars marked; a second press lets it go. A rack pressed on the large plan shows its card */
    dcCpPlanHall: el => { const E = window.EKO, v = el.dataset.v; E.set({ dcCpSelHall: E.state.dcCpSelHall === v ? null : v, dcCpRack: null }); },
    dcCpRack: el => window.EKO.set({ dcCpRack: window.EKO.state.dcCpRack === el.dataset.v ? null : el.dataset.v }),
    dcCpPlanTg: () => { const E = window.EKO; E.set({ dcCpPlanOff: !E.state.dcCpPlanOff }); },
    dcCpMax: () => { window.EKO.set({ dcCpMax: true }); if(window.setTimeout) window.setTimeout(() => { const b = window.document.querySelector('.dcCpMax [data-act="dcCpMaxX"]'); if(b) b.focus(); }, 0); },
    dcCpMaxX: () => window.EKO.set({ dcCpMax: false, dcCpRack: null }),
    dcCpSec: el => {
      const E = window.EKO, s = window.document.querySelector && window.document.querySelector('.dcCp [data-sec="' + el.dataset.v + '"]');
      E.set({ dcCpSec: +el.dataset.v });
      const again = window.document.querySelector && window.document.querySelector('.dcCp [data-sec="' + el.dataset.v + '"]') || s;
      if(again && again.scrollIntoView) again.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  });
  /* the large plan lies over the page's own area, and leaves on Escape */
  const before = window.EKO_PLUGIN_AFTER;
  window.EKO_PLUGIN_AFTER = E => {
    if(before) before(E);
    const m = window.document.querySelector('.dcCpMax'), host = m && m.closest('.dcCp') && m.closest('.dcCp').parentElement;
    if(!m || !host) return;
    const r = host.getBoundingClientRect(), top = Math.max(0, r.top), bottom = Math.min(window.innerHeight - 56, r.bottom);   /* the viewer's bar floats over the foot of the screen */
    Object.assign(m.style, { top: Math.round(top) + 'px', left: Math.round(r.left) + 'px', width: Math.round(r.width) + 'px', height: Math.round(bottom - top) + 'px' });
  };
  if(window.document && window.document.addEventListener){
    window.document.addEventListener('keydown', ev => { const E = window.EKO;
      if(ev.key === 'Escape' && E && E.state && E.state.dcCpMax && !ev.defaultPrevented){ ev.preventDefault(); ev.stopPropagation(); E.set({ dcCpMax: false, dcCpRack: null }); }
    }, { signal: window.EKO_DASHBOARD_LIFETIME || undefined });
  }
})();
