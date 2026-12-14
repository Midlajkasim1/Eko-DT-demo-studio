/* Data Centre plug-in: the Correlation page. Around an incident, what did IT load, the power path, cooling and heat do on one time
   axis, and when did each alarm start and get acknowledged? Four lanes, each with its own scale and unit: UPS output, power path
   (the incomer and the mechanical board), cooling (the running chillers' kW and the count running) and heat (the supply air of
   the hall and the worst rack inlet of its hottest row). Above them one tag per alarm mark, with a short bar to its
   acknowledgement. Hover reads every lane at the minute, a click pins the cursor, the arrow keys move it a minute (Shift: ten).
   The page draws nothing after the last minute and says nothing about what led to what.
   The loads are the KPIs page's own hourly loads, so both pages say the same figure. The heat lane, the chillers' share and the
   rest of the sample settings are in demo-data.js (`corr`). Nothing here writes to the plant. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI, KP = window.EKO_DC_KP;
  if(!I || !P || !U || !KP || P.WIDGETS.dcCo) return;
  const { esc, t, num, info, active, worstFirst, raisedMs, hhmm, hhmmss, iso, tgDay, sameDay, hallName, evBase, tgFlood, subOn } = U;

  const WORDS = [
    /* the status line and the filter row */
    ['hl', 'Chiller trip at {t}; {n} alarm marks over the {per}', 'فصل المبرد عند {t}؛ {n} علامات إنذار خلال {per}'],
    ['hl0', '{n} alarm marks over the {per}; no chiller trip', '{n} علامات إنذار خلال {per}؛ لا فصل لمبرد'],
    ['hl1', '{n} alarm mark over the {per}; no chiller trip', 'علامة إنذار واحدة خلال {per}؛ لا فصل لمبرد'],
    ['hlOk', 'No alarm marks over the {per}', 'لا علامات إنذار خلال {per}'],
    ['sevCritical', 'Critical', 'حرج'], ['sevHigh', 'High', 'عالية'], ['sevMedium', 'Medium', 'متوسطة'],
    ['per8', 'last 8 hours', 'آخر 8 ساعات'], ['per24', 'last 24 hours', 'آخر 24 ساعة'],
    ['span', '{a} to {b}', '{a} إلى {b}'], ['perL', 'Period', 'الفترة'], ['p8', '8 h', '8 س'], ['p24', '24 h', '24 س'],
    /* the chart */
    ['chartT', 'IT load, power path, cooling and heat on one time axis', 'حمل تقنية المعلومات ومسار الطاقة والتبريد والحرارة على محور زمني واحد'],
    ['cursorA', 'Time cursor: the arrow keys move it by a minute', 'مؤشر الوقت: تحركه مفاتيح الأسهم دقيقة واحدة'],
    ['lIt', 'UPS output', 'مخرج UPS'], ['lPw', 'Power path', 'مسار الطاقة'], ['lCh', 'Cooling', 'التبريد'], ['lHt', 'Heat', 'الحرارة'],
    ['kIt', 'UPS output', 'مخرج UPS'], ['kInc', 'Incomer', 'المدخل'], ['kMech', 'Mechanical board', 'اللوحة الميكانيكية'],
    ['kChKw', 'Chillers kW', 'ك.و المبردات'], ['kChN', 'Running, of {i}', 'تعمل، من {i}'], ['nAx', '{n} running', '{n} تعمل'],
    ['kSa', 'Supply air, {h}', 'هواء الإمداد، {h}'], ['kRow', 'Row {r} worst inlet', 'أعلى دخول في الصف {r}'],
    ['board', 'board {v}', 'اللوحة {v}'],
    ['goHvac', 'HVAC', 'التكييف'], ['goRow', 'Thermal, row {r}', 'الحرارة، الصف {r}'],
    /* the marks */
    ['mTrip', '{a} trip', 'فصل {a}'], ['mRow', 'Row {r} first inlet alarm', 'أول إنذار دخول في الصف {r}'],
    ['mFlood', 'Flood, {n} in 10 min', 'فيض، {n} خلال 10 د'], ['mDip', '{a} lost, cleared', 'انقطاع {a}، زال'],
    ['mAcked', 'acknowledged in EKO {t}', 'تم الإقرار في EKO عند {t}'],
    ['gap', 'Utility lost {a} to {b}; generators carried the site to {c}', 'انقطاع المرفق من {a} إلى {b}؛ حملت المولدات الموقع حتى {c}'],
    /* the readout */
    ['at', 'At', 'عند'], ['reset', 'Back to the last minute', 'العودة إلى آخر دقيقة'],
    ['roPw', '{a} incomer · {b} mechanical board incl. lighting ({s}%)', '{a} المدخل · {b} اللوحة الميكانيكية مع الإنارة ({s}%)'],
    ['roGen', 'on generators (incomer 0 kW) · {b} mechanical', 'على المولدات (المدخل 0 ك.و) · {b} ميكانيكي'],
    ['roCh', '{a} · {n} running', '{a} · {n} تعمل'],
    ['roHt', 'supply air {a} · row {r} {b}', 'هواء الإمداد {a} · الصف {r} {b}'],
    ['whTip', "What happened from {a} to {b}, the chart's window", 'ماذا حدث من {a} إلى {b}، نافذة المخطط'],
    /* the popovers */
    ['iWhat', 'What was measured, minute by minute, on one time axis; each lane has its own scale and unit', 'ما قيس، دقيقة بدقيقة، على محور زمني واحد؛ لكل مسار مقياسه ووحدته'],
    ['iOrder', 'The chart shows the order in time; it does not say what led to what. The person reads it.', 'يعرض المخطط الترتيب الزمني؛ ولا يقول ما الذي أدى إلى ماذا. الشخص هو من يقرؤه.'],
    ['iMarks', "Marks: the alarms' onsets; a short bar ends where the alarm was acknowledged in EKO. A mark opens the Alarm Center at its alarm", 'العلامات: بدايات الإنذارات؛ ينتهي شريط قصير حيث تم الإقرار بالإنذار في EKO. تفتح العلامة مركز الإنذارات عند إنذارها'],
    ['iFlood', 'A flood is more than {f} new alarms in 10 minutes (ISA-18.2).', 'التدفق هو أكثر من {f} إنذارات جديدة خلال 10 دقائق (ISA-18.2).'],
    ['iScales', 'Nothing is drawn after the last minute', 'لا يُرسم شيء بعد آخر دقيقة'],
    ['iIt', "UPS output: the four UPS output points summed, the racks plus the PDU losses. It reads above the IT load on Overview and Capacity, which is the four halls' rack power", 'مخرج UPS: مجموع نقاط مخارج UPS الأربع، الخزائن مع فقد وحدات التوزيع. يزيد على حمل تقنية المعلومات في النظرة العامة والسعة، وهو قدرة خزائن القاعات الأربع'],
    ['iIvH', 'Meters are read every 60 s; EKO sums energy per clock hour. (Demo: the engine holds hourly loads, so the line steps on the hour.)', 'تُقرأ العدادات كل 60 ث؛ يجمع EKO الطاقة لكل ساعة ساعية. (عرض: يحتفظ المحرك بأحمال ساعية، لذا يتغير الخط عند رأس الساعة.)'],
    ['iPw', 'The incomer and the mechanical board (chillers, pumps, fans, lighting) in one lane, each on its own scale. The share is the board over the incomer; the KPIs page gives the cooling share, which leaves the lighting out.', 'المدخل واللوحة الميكانيكية (المبردات والمضخات والمراوح والإنارة) في مسار واحد، لكل منهما مقياسه. الحصة هي اللوحة على المدخل؛ وتعطي صفحة مؤشرات الأداء حصة التبريد التي تستثني الإنارة.'],
    ['iPwGap', 'The shaded span is where the incomer read 0 kW: the generators carried the site. It is drawn as a gap, never at a false value.', 'المساحة المظللة هي حيث قرأ المدخل 0 ك.و: حملت المولدات الموقع. تُرسم فجوة ولا تُرسم بقيمة غير صحيحة.'],
    ['iCh', "The running chillers' electrical kW summed, and the count running (a step line, from 0 to the installed)", 'مجموع ك.و الكهربائية للمبردات العاملة، وعدد العاملة (خط درجي، من 0 إلى المركّب)'],
    ['iIvBms', 'Interval: BMS every 5 min (demo feed); the plant load is hourly', 'الفاصل: نظام إدارة المبنى كل 5 د (تغذية تجريبية)؛ حمل المحطة ساعي'],
    ['iChNote', 'A tripped chiller is replaced by a standby unit (the trip alarm says so), so the count running can stay the same', 'يحل محل المبرد المفصول مبرد احتياطي (كما يقول إنذار الفصل)، لذا قد يبقى عدد العاملة كما هو'],
    ['iHt', "Supply air of {h} (one sensor point per hall) and row {r}'s worst rack inlet (the top inlet sensors, as on the KPIs page)", 'هواء الإمداد في {h} (نقطة استشعار واحدة لكل قاعة) وأعلى دخول خزانة في الصف {r} (مستشعرات الدخول العلوية، كما في صفحة مؤشرات الأداء)'],
    ['iHtPts', 'the top inlet sensors of {a} to {b}', 'مستشعرات الدخول العلوية من {a} إلى {b}'],
    ['iIvHt', 'Interval: supply air, BMS every 5 min (demo feed); rack sensors every {s} s', 'الفاصل: هواء الإمداد، نظام إدارة المبنى كل 5 د (تغذية تجريبية)؛ مستشعرات الخزائن كل {s} ث'],
    ['iHtNote', "No return air point on this site; the in hall cooling units have no points: the hall's supply air stands in, a sensor point, not a model element", 'لا نقطة لهواء الراجع في هذا الموقع؛ ولا نقاط لوحدات التبريد داخل القاعة: يحل محلها هواء الإمداد في القاعة، نقطة استشعار وليس عنصرًا في النموذج'],
    ['iPts', 'Points: {p}', 'النقاط: {p}'],
    ['srcAll', 'Source: derived from UTIL-01, UPS-1A-OUT to UPS-2B-OUT, MCC-CH-A, MCC-CH-B, MCC-FAN, RK-DC-*-INLET (EPMS, DCIM)', 'المصدر: مشتق من UTIL-01, UPS-1A-OUT to UPS-2B-OUT, MCC-CH-A, MCC-CH-B, MCC-FAN, RK-DC-*-INLET (EPMS, DCIM)'],
    ['srcIt', 'Source: UPS-1A-OUT to UPS-2B-OUT via EPMS', 'المصدر: UPS-1A-OUT to UPS-2B-OUT عبر EPMS'],
    ['srcPw', 'Source: UTIL-01, ATS-M via EPMS', 'المصدر: UTIL-01, ATS-M عبر EPMS'],
    ['srcCh', 'Source: CH-DC-GF-01 to 06 via BMS', 'المصدر: CH-DC-GF-01 to 06 عبر BMS'],
    ['srcHt', 'Source: {s}, RK-DC-*-INLET via BMS, DCIM', 'المصدر: {s}, RK-DC-*-INLET عبر BMS وDCIM'],
    ['rd', 'Read: {t}, every 60 s', 'القراءة: {t}، كل 60 ث'],
    ['rdBms', 'Read: {t}; BMS every 5 min (EKO reads FIN every 60 s)', 'القراءة: {t}؛ نظام إدارة المبنى كل 5 د (يقرأ EKO نظام FIN كل 60 ث)']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.co.' + k] = en; I.ar['dc.co.' + k] = ar; });

  const MIN = 6e4, HOUR = 36e5, LANES = ['it', 'pw', 'ch', 'ht'];
  const dcOf = E => E.data.dataCentre;
  const w = (E, k, v) => t(E, 'dc.co.' + k, v);
  const L = (E, en, ar) => E.lang === 'ar' ? ar : en;
  const kw0 = v => num(Math.round(v));
  const deg = E => E.lang === 'ar' ? '°م' : '°C';
  const hash = n => { const x = Math.sin(n * 91.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const endMin = E => Math.floor(E.nowMs() / MIN) * MIN;
  const periodOf = E => E.state.dcCoP === '24h' ? 24 : 8;
  /* a clock time, with the day in front when it is not today */
  const clock = (E, ms) => sameDay(ms, E.nowMs()) ? hhmm(ms) : tgDay(E, ms) + ' ' + hhmm(ms);

  /* ---------- the heat lane's place: the hall and row of the worst inlet alarm, else the hottest row ---------- */
  function focus(E){
    const halls = (dcOf(E).thermal || {}).halls || [], rows = [];
    halls.forEach(h => (h.rows || []).forEach(r => rows.push({ hall: h.hall, row: r.id, racks: r.racks, supplyC: h.supplyC })));
    const ids = new Map(); rows.forEach(r => r.racks.forEach(k => ids.set(k.id, r)));
    const inlet = active(E).filter(a => a.inletHist && ids.has(a.asset)).sort(worstFirst);
    let pick = inlet.length ? ids.get(inlet[0].asset) : null;
    if(!pick){ const hot = rows.filter(r => r.racks.some(k => !k.stale)).sort((a, b) => Math.max(...b.racks.filter(k => !k.stale).map(k => k.inletC)) - Math.max(...a.racks.filter(k => !k.stale).map(k => k.inletC)))[0]; pick = hot || rows[0]; }
    return pick || null;
  }

  /* ---------- the alarms this page marks ---------- */
  function trip(E){ return (E.data.alarms || []).filter(a => /^CH-/.test(a.asset || '') && a.kind === 'tripped').sort((a, b) => raisedMs(a) - raisedMs(b))[0] || null; }
  const ackMs = a => a && a.ack ? (a.ack.atMs != null ? a.ack.atMs : Date.parse(a.ack.at)) : null;
  /* the utility event: lost, the incomer back and the retransfer, in site time */
  function event(E){
    const ev = (((dcOf(E).power || {}).events) || [])[0];
    if(!ev) return null;
    const base = evBase(E, ev), at = k => { const s = ev.steps.find(x => x.key === k); return s ? base + s.at * 1000 : null; };
    return { asset: ev.asset || 'UTIL-01', lost: at('lost'), back: at('utilBack'), retransfer: at('retransfer') };
  }
  function marks(E, ts){
    const A = E.data.alarms || [], f = focus(E), t0 = ts[0], t1 = ts[ts.length - 1], out = [], tr = trip(E);
    const fan = A.filter(a => /^FAN-/.test(a.asset || '') && a.sev !== 'medium').sort((a, b) => raisedMs(a) - raisedMs(b))[0];
    const ids = new Set(f ? f.racks.map(k => k.id) : []);
    const row = A.filter(a => a.inletHist && ids.has(a.asset)).sort((a, b) => raisedMs(a) - raisedMs(b))[0];
    const sa = f ? A.find(a => a.asset === 'SA-' + f.hall) : null;
    if(fan) out.push({ k: 'fan', t: raisedMs(fan), ack: ackMs(fan), al: fan, label: fan.asset });
    if(tr) out.push({ k: 'trip', t: raisedMs(tr), ack: ackMs(tr), al: tr, label: w(E, 'mTrip', { a: tr.asset }) });
    if(row) out.push({ k: 'row', t: raisedMs(row), ack: ackMs(row), al: row, label: w(E, 'mRow', { r: f.row }) });
    if(sa) out.push({ k: 'sa', t: raisedMs(sa), ack: ackMs(sa), al: sa, label: sa.asset });
    tgFlood(E).floods.forEach(fl => out.push({ k: 'flood', t: fl.at, ack: null, al: null, label: w(E, 'mFlood', { n: fl.n }) }));
    const ev = event(E);
    if(ev && ev.lost) out.push({ k: 'dip', t: ev.lost, ack: null, al: null, label: w(E, 'mDip', { a: ev.asset }) });
    return out.filter(m => m.t >= t0 && m.t <= t1).sort((a, b) => a.t - b.t);
  }

  /* ---------- the lanes, minute by minute ---------- */
  const cache = { key: '', v: null };
  function series(E, P){
    const dc = dcOf(E), c = dc.corr, now = endMin(E), f = focus(E), ev = event(E), key = [now, P, dc.kpi.itKw, f && f.row].join('|');
    if(cache.key === key) return cache.v;
    const ts = []; for(let k = P * 60 - 1; k >= 0; k--) ts.push(now - k * MIN);
    const v = { ts, it: [], inc: [], mech: [], chKw: [], chN: [], sa: [], row: [], gap: ev && ev.lost && ev.retransfer ? [ev.lost, ev.retransfer] : null };
    const chill = (dc.thermal || {}).chillers || { running: 4, total: 6 }, B = dc.band, lim = (dc.thermal || {}).supplyLimitC, rs = dc.rackSensor || {}, wait = ((rs.onDelayPolls || 2) - 1) * (rs.pollS || 60) * 1000;
    /* the heat lane's anchors: the trip, the minute each limit was crossed (the alarm's raise less the polls it waits for), the reading now */
    const tr = trip(E), A = E.data.alarms || [], ids = new Set(f ? f.racks.map(k => k.id) : []);
    const rAl = A.filter(a => a.inletHist && ids.has(a.asset)).sort((a, b) => raisedMs(a) - raisedMs(b))[0], sAl = f ? A.find(a => a.asset === 'SA-' + f.hall) : null;
    const live = f ? f.racks.filter(k => !k.stale) : [], top = live.length ? live.reduce((p, q) => q.inletC > p.inletC ? q : p) : null;
    const rowNow = top ? top.inletC : null, rowBase = top ? top.inletC - (top.riseK > 0 ? top.riseK : 3) : null, saNow = f ? f.supplyC : null, saBase = lim != null ? lim - c.supplyBelowC : saNow;
    const tripAt = tr ? raisedMs(tr) : null;
    const ramp = (tt, base, final, limit, crossAt, rampMin) => {
      if(final == null) return null;
      const noise = c.wobbleC * hash(tt / MIN);
      if(tripAt == null || crossAt == null || final <= limit || tt < tripAt) return (tripAt == null || final <= limit ? final : base) + noise;
      if(tt < crossAt) return base + (limit - base) * (tt - tripAt) / Math.max(MIN, crossAt - tripAt) + noise;
      const x = Math.min(1, (tt - crossAt) / (rampMin * MIN));
      return limit + (final - limit) * (1 - (1 - x) * (1 - x)) + noise;
    };
    ts.forEach(tt => {
      const h = KP.hourLoad(E, KP.hourStart(tt)), dead = v.gap && tt >= v.gap[0] && tt < v.gap[1];
      v.it.push(h.it); v.inc.push(dead ? 0 : h.total); v.mech.push(h.cool + h.house);
      v.chKw.push(h.cool * c.chillerShare); v.chN.push(chill.running);
      v.sa.push(ramp(tt, saBase, saNow, lim, sAl ? raisedMs(sAl) - wait : null, c.supplyRampMin));
      v.row.push(ramp(tt, rowBase, rowNow, B.recommendedC[1], rAl ? raisedMs(rAl) - wait : null, c.rowRampMin));
    });
    cache.key = key; cache.v = v;
    return v;
  }
  function readouts(E, S, i){
    const u = E.t('dc.u.kW'), c = deg(E), f = focus(E), inc = S.inc[i], mech = S.mech[i], r = f ? f.row : '';
    return { at: clock(E, S.ts[i]), it: kw0(S.it[i]) + ' ' + u,
      pw: inc > 0.5 ? w(E, 'roPw', { a: kw0(inc) + ' ' + u, b: kw0(mech) + ' ' + u, s: num(Math.round(mech / inc * 100)) }) : w(E, 'roGen', { b: kw0(mech) + ' ' + u }),
      ch: w(E, 'roCh', { a: kw0(S.chKw[i]) + ' ' + u, n: S.chN[i] }),
      ht: w(E, 'roHt', { a: num(S.sa[i], 1) + ' ' + c, b: S.row[i] != null ? num(S.row[i], 1) + ' ' + c : '-', r }) };
  }

  /* ---------- drawing ---------- */
  function scale(vals, minSpan, zero){
    const v = vals.filter(q => q != null && isFinite(q)); let lo = zero ? 0 : Math.min(...v), hi = Math.max(...v);
    const pad = Math.max((hi - lo) * 0.15, (minSpan - (hi - lo)) / 2, 0);
    if(!zero) lo -= pad; hi += zero ? (hi - lo) * 0.08 : pad;
    return [lo, hi];
  }
  /* a line over the minutes: a null or a gap is never joined across; a step line moves up or down at the minute */
  function path(vals, [lo, hi], step, skip){
    const n = vals.length; let d = '', prev = null, open = false;
    vals.forEach((v, i) => {
      if(v == null || (skip && skip(v))){ open = false; prev = null; return; }
      const x = (i / Math.max(1, n - 1) * 1000).toFixed(1), y = (96 - (v - lo) / Math.max(1e-9, hi - lo) * 92).toFixed(2);
      d += !open ? 'M' + x + ' ' + y : step && prev != null && prev !== y ? 'H' + x + 'V' + y : 'L' + x + ' ' + y;
      open = true; prev = y;
    });
    return d;
  }
  const key = (cls, s) => `<span><i class="${cls}"></i>${esc(s)}</span>`;
  const lane = (E, k, title, keys, svg, axes, act) => `<div class="dcCoLane" data-lane="${k}"><div class="dcCoLl" dir="${E.lang === 'ar' ? 'rtl' : 'ltr'}"><span class="dcCoLt"><b>${esc(title)}</b>${act || ''}</span><span class="dcCoKey">${keys}</span></div>
    <div class="dcCoPlot"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${svg}</svg>${axes}</div></div>`;
  const ax = (sc, unit) => `<span class="dcCoAx" data-e="hi">${esc(num(sc[1]))} ${esc(unit)}</span><span class="dcCoAx" data-e="lo">${esc(num(sc[0]))} ${esc(unit)}</span>`;
  const priority = (E, a) => `<span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" role="img" aria-label="${esc(w(E, 'sev' + a.sev.charAt(0).toUpperCase() + a.sev.slice(1)))}"></span>`;
  const read = (E, ms) => w(E, 'rd', { t: iso(E, hhmmss(ms)) });

  function banner(E, M){
    const per = w(E, periodOf(E) === 24 ? 'per24' : 'per8'), tr = M.find(m => m.k === 'trip');
    if(tr) return `<button type="button" class="dcAction" data-sev="${esc(tr.al.sev)}" data-act="openAsset" data-asset="${esc(tr.al.asset)}" data-tab="alarms">${priority(E, tr.al)}<span>${esc(w(E, 'hl', { t: iso(E, clock(E, tr.t)), n: num(M.length), per }))}</span></button>`;
    const worst = M.filter(m => m.al && !m.al.cleared).map(m => m.al).sort(worstFirst)[0];
    const text = !M.length ? w(E, 'hlOk', { per }) : w(E, M.length === 1 ? 'hl1' : 'hl0', { n: num(M.length), per });
    return worst ? `<button type="button" class="dcAction" data-sev="${esc(worst.sev)}" data-act="openAsset" data-asset="${esc(worst.asset)}" data-tab="alarms">${priority(E, worst)}<span>${esc(text)}</span></button>`
      : `<div class="dcBanner" data-sev="ok"><b>${esc(text)}</b></div>`;
  }
  function tags(E, M, pos){
    const ends = [];
    M.forEach(m => { const p = pos(m.t), wd = 4 + 1.1 * (m.label.length + 6); let r = ends.findIndex(e2 => p - wd > e2); if(r < 0){ r = ends.length; ends.push(p); } else ends[r] = p; m.row = r; });
    const rows = Math.max(1, ends.length);
    const act = m => m.k === 'dip' ? (subOn('power') ? 'dcPqWhat' : '') : 'dcCoAl';
    const html = M.map(m => {
      const title = clock(E, m.t) + ' · ' + m.label + (m.ack ? ' · ' + w(E, 'mAcked', { t: clock(E, m.ack) }) : ''), a = act(m);
      return `<${a ? `button type="button" data-act="${a}"` : 'span'} class="dcCoTag" dir="${E.lang === 'ar' ? 'rtl' : 'ltr'}" data-v="${esc(m.al ? m.al.id : m.k)}" data-k="${m.k}" style="right:${(100 - pos(m.t)).toFixed(2)}%;top:${m.row * 20}px" title="${esc(title)}"><time>${esc(clock(E, m.t))}</time> <bdi>${esc(m.label)}</bdi></${a ? 'button' : 'span'}>`;
    }).join('');
    return { html, rows };
  }
  const SC = { page: null };

  function chart(E, P, S, M){
    const f = focus(E), dc = dcOf(E), n = S.ts.length, t0 = S.ts[0], t1 = S.ts[n - 1], pos = ms => (ms - t0) / Math.max(1, t1 - t0) * 100, u = E.t('dc.u.kW'), c = deg(E);
    const cur = E.state.dcCoCur != null && E.state.dcCoCur >= t0 && E.state.dcCoCur <= t1 ? E.state.dcCoCur : t1, ci = Math.max(0, Math.min(n - 1, Math.round((cur - t0) / MIN))), RO = readouts(E, S, ci);
    const tg = tags(E, M, pos), installed = (dc.thermal.chillers || {}).total || 6, hall = f ? hallName(E, f.hall) : '', r = f ? f.row : '';
    const marksH = M.map(m => `<i class="dcCoMk" data-k="${m.k}" style="inset-inline-start:${pos(m.t).toFixed(3)}%;inset-block-start:${m.row * 20 + 18}px"></i>${m.ack && m.ack <= t1 ? `<i class="dcCoAck" style="inset-inline-start:${pos(m.t).toFixed(3)}%;inline-size:${(pos(m.ack) - pos(m.t)).toFixed(3)}%;inset-block-start:${m.row * 20 + 18}px" title="${esc(w(E, 'mAcked', { t: clock(E, m.ack) }))}"></i>` : ''}`).join('');
    const sIt = scale(S.it, 200), sInc = scale(S.inc.filter(v => v > 100), 200), sMe = scale(S.mech, 200), sCh = scale(S.chKw, 200), sHt = scale(S.sa.concat(S.row), 4);
    let gapRect = '';
    if(S.gap){
      const ev = event(E), g0 = S.ts.findIndex(x => x >= S.gap[0]), g1 = S.ts.reduce((q, x, i) => x < S.gap[1] ? i : q, -1);
      if(g0 >= 0 && g1 >= g0) gapRect = `<rect class="dcCoGap" x="${(g0 / Math.max(1, n - 1) * 1000).toFixed(1)}" y="0" width="${Math.max(2, (g1 - g0) / Math.max(1, n - 1) * 1000).toFixed(1)}" height="100"><title>${esc(w(E, 'gap', { a: hhmmss(ev.lost), b: hhmmss(ev.back), c: hhmm(ev.retransfer) }))}</title></rect>`;
    }
    const hvac = hvacOn() ? `<button type="button" class="btnG btnSm" data-act="goSub" data-page="systems" data-mod="systems" data-sub="hvac">${esc(w(E, 'goHvac'))}</button>` : '';
    const row = f && subOn('thermal') ? `<button type="button" class="btnG btnSm" data-act="dcCoRow" data-hall="${esc(f.hall)}" data-v="${esc(f.row)}">${esc(w(E, 'goRow', { r }))}</button>` : '';
    const lanes = [
      lane(E, 'it', w(E, 'lIt'), key('dcCoS1', w(E, 'kIt')), `<path class="dcCoP1" d="${path(S.it, sIt)}"/>`, ax(sIt, u)),
      lane(E, 'pw', w(E, 'lPw'), key('dcCoS1', w(E, 'kInc')) + key('dcCoS2', w(E, 'kMech')), `${gapRect}<path class="dcCoP1" d="${path(S.inc, sInc, false, v => v < sInc[0])}"/><path class="dcCoP2" d="${path(S.mech, sMe)}"/>`,
        `<span class="dcCoAx" data-e="hi">${esc(num(sInc[1]))} ${esc(u)} · ${esc(w(E, 'board', { v: num(sMe[1]) }))}</span><span class="dcCoAx" data-e="lo">${esc(num(sInc[0]))} ${esc(u)} · ${esc(w(E, 'board', { v: num(sMe[0]) }))}</span>`),
      lane(E, 'ch', w(E, 'lCh'), key('dcCoS1', w(E, 'kChKw')) + key('dcCoS3', w(E, 'kChN', { i: installed })), `<path class="dcCoP1" d="${path(S.chKw, sCh)}"/><path class="dcCoP3" d="${path(S.chN, [-0.2, installed + 0.2], true)}"/>`,
        `<span class="dcCoAx" data-e="hi">${esc(num(sCh[1]))} ${esc(u)}</span><span class="dcCoAx" data-e="lo">${esc(num(sCh[0]))} ${esc(u)}</span><span class="dcCoAx dcCoAx2" data-e="hi">${esc(w(E, 'nAx', { n: installed }))}</span><span class="dcCoAx dcCoAx2" data-e="lo">${esc(w(E, 'nAx', { n: 0 }))}</span>`, hvac),
      lane(E, 'ht', w(E, 'lHt'), key('dcCoS1', w(E, 'kSa', { h: hall })) + key('dcCoS2', w(E, 'kRow', { r })), `<path class="dcCoP1" d="${path(S.sa, sHt)}"/><path class="dcCoP2" d="${path(S.row, sHt)}"/>`, ax(sHt, c), row)];
    const step = P === 24 ? 3 : 1, hours = [];
    for(let h = KP.hourStart(t0) < t0 ? KP.hourStart(t0) + HOUR : t0; h <= t1; h += HOUR) if(P === 8 || new Date(h).getHours() % step === 0) hours.push(h);
    const axis = `<div class="dcCoAxis">${hours.map(h => `<span style="inset-inline-start:${pos(h).toFixed(2)}%">${esc(hhmm(h))}</span>`).join('')}</div>`;
    const tagsPx = tg.rows * 20 + 4, curPct = pos(S.ts[ci]).toFixed(3);
    SC.page = { S, t0, t1, n, E };
    return `<div class="dcCoChart" dir="ltr" data-n="${n}"><div class="dcCoTags" style="block-size:${tagsPx}px">${tg.html}</div>${lanes.join('')}${axis}
      <div class="dcCoOver">${marksH}<i class="dcCoCur" style="inset-inline-start:${curPct}%;inset-block-start:${tagsPx}px"></i></div>
      <div class="dcCoHit" style="inset-block-start:${tagsPx}px" tabindex="0" role="slider" aria-label="${esc(w(E, 'cursorA'))}" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${ci}" aria-valuetext="${esc(RO.at)}"></div>
      <div class="dcCoTip" dir="${E.lang === 'ar' ? 'rtl' : 'ltr'}" hidden></div></div>`;
  }
  const hvacOn = () => { const L0 = window.EKO_LAYOUTS, ms = (L0 && L0.nav && L0.nav.modules) || [], m = ms.find(x => x.id === 'systems'); return !!m && (m.subs || []).some(s => s.id === 'hvac' && !s.locked); };

  function readout(E, S, M){
    const n = S.ts.length, cur = E.state.dcCoCur != null && E.state.dcCoCur >= S.ts[0] && E.state.dcCoCur <= S.ts[n - 1] ? E.state.dcCoCur : S.ts[n - 1], ci = Math.max(0, Math.min(n - 1, Math.round((cur - S.ts[0]) / MIN))), RO = readouts(E, S, ci);
    const f = focus(E), dc = dcOf(E), ptsCh = Array.from({ length: ((dc.thermal || {}).chillers || {}).total || 6 }, (_, i) => 'CH-DC-GF-' + String(i + 1).padStart(2, '0')).join(' · ');
    const rows = f ? f.racks.map(k => k.id) : [], rr = f ? f.row : '', sa = f ? 'SA-' + f.hall : '';
    const gapNote = S.gap ? [w(E, 'iPwGap')] : [];
    const line = (k, label, val, lines) => `<p class="dcCoRo" data-lane="${k}"><span class="dcCoRol">${esc(label)}</span><b class="dcCoRov" data-v="${k}">${esc(iso(E, val))}</b>${info(E, lines, 'dc-co-' + k)}</p>`;
    const rd = read(E, E.nowMs());
    const whBtn = `<button type="button" class="btnG btnSm dcWhEntry" data-act="dcWhOpen" data-from="corr" data-wf="${S.ts[0]}" data-wt="${S.ts[n - 1]}" title="${esc(w(E, 'whTip', { a: iso(E, clock(E, S.ts[0])), b: iso(E, clock(E, S.ts[n - 1])) }))}"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.4 1.6"/></svg>${esc(E.t('dc.inv.what'))}</button>`;
    return `<div class="dcCoRos"><p class="dcCoRoh"><span>${esc(w(E, 'at'))}</span> <b data-v="at">${esc(iso(E, RO.at))}</b>${ci !== n - 1 ? ` <button type="button" class="btnG btnSm" data-act="dcCoCur" data-v="">${esc(w(E, 'reset'))}</button>` : ''} ${whBtn}</p>
      ${line('it', w(E, 'lIt'), RO.it, [w(E, 'iIt'), w(E, 'iPts', { p: 'UPS-1A-OUT · UPS-1B-OUT · UPS-2A-OUT · UPS-2B-OUT' }), w(E, 'iIvH'), w(E, 'srcIt'), rd])}
      ${line('pw', w(E, 'lPw'), RO.pw, [w(E, 'iPw')].concat(gapNote, [w(E, 'iPts', { p: 'UTIL-01 · ATS-M (MCC-CH-A, MCC-CH-B, MCC-FAN, LV-HOUSE)' }), w(E, 'iIvH'), w(E, 'srcPw'), rd]))}
      ${line('ch', w(E, 'lCh'), RO.ch, [w(E, 'iCh'), w(E, 'iPts', { p: ptsCh }), w(E, 'iIvBms'), w(E, 'iChNote'), w(E, 'srcCh'), w(E, 'rdBms', { t: iso(E, hhmmss(E.nowMs())) })])}
      ${line('ht', w(E, 'lHt'), RO.ht, [w(E, 'iHt', { h: f ? hallName(E, f.hall) : '', r: rr }), w(E, 'iPts', { p: sa + ' · ' + w(E, 'iHtPts', { a: rows[0] || '', b: rows[rows.length - 1] || '' }) }), w(E, 'iIvHt', { s: (dc.rackSensor || {}).pollS || 60 }), w(E, 'iHtNote'), w(E, 'srcHt', { s: sa }), rd])}</div>`;
  }

  P.WIDGETS.dcCo = E => {
    const dc = dcOf(E);
    if(!dc || !dc.corr || !dc.kpi) return `<div class="pwarea dcCo" data-pg="dc-corr"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const Pd = periodOf(E), S = series(E, Pd), M = marks(E, S.ts), n = S.ts.length;
    const top = `<div class="dcCoTop"><span class="dcCoSpan">${esc(w(E, 'span', { a: iso(E, clock(E, S.ts[0] - MIN)), b: iso(E, clock(E, S.ts[n - 1])) }))}</span><span class="dcCoPer"><span class="dcCoPerL" id="dcCoPerL">${esc(w(E, 'perL'))}</span><span class="dcCoSeg" role="group" aria-labelledby="dcCoPerL">${[[8, '8h', 'p8'], [24, '24h', 'p24']].map(([q, v, k]) => `<button type="button" class="btnG btnSm" data-act="dcCoP" data-v="${v}" aria-pressed="${Pd === q}">${esc(w(E, k))}</button>`).join('')}</span></span></div>`;
    const fl = tgFlood(E).line, lines = [w(E, 'iWhat'), w(E, 'iOrder'), w(E, 'iMarks'), w(E, 'iFlood', { f: fl }), w(E, 'iScales'), w(E, 'srcAll'), read(E, E.nowMs())];
    const card = `<div class="alcard dcCard dcCoCard"${U.tag('dc.corr.w.chart')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'chartT'))}</span>${info(E, lines, 'dc-co-chart')}</div>${chart(E, Pd, S, M)}${readout(E, S, M)}</div>`;
    return `<div class="pwarea dcPower dcCo" data-pg="dc-corr">${banner(E, M)}${top}${card}</div>`;
  };

  /* ---------- hover and the cursor: no re-render on hover ---------- */
  function hoverAt(el, ev){
    const pg = SC.page, E = window.EKO, ch = el.closest('.dcCoChart');
    if(!ch || !pg || E.state.pageId !== 'dc-corr') return null;
    const r = el.getBoundingClientRect(), f = Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width))), i = Math.round(f * (pg.n - 1)), RO = readouts(E, pg.S, i);
    const cu = ch.querySelector('.dcCoCur'); if(cu) cu.style.insetInlineStart = (i / Math.max(1, pg.n - 1) * 100).toFixed(3) + '%';
    const tip = ch.querySelector('.dcCoTip');
    if(tip){
      tip.hidden = false; tip.innerHTML = `<b>${esc(iso(E, RO.at))}</b>` + LANES.map(k => `<span><em>${esc(w(E, 'l' + k.charAt(0).toUpperCase() + k.slice(1)))}</em> ${esc(iso(E, RO[k]))}</span>`).join('');
      const wd = tip.offsetWidth, x0 = ev.clientX - r.left;
      tip.style.left = (el.offsetLeft + Math.max(0, Math.min(r.width - wd, x0 + 14 + wd > r.width ? x0 - wd - 14 : x0 + 14))) + 'px'; tip.style.top = el.offsetTop + 'px';
    }
    paint(RO);
    el.setAttribute('aria-valuenow', i); el.setAttribute('aria-valuetext', RO.at);
    return pg.S.ts[i];
  }
  function paint(RO){
    const root = document.querySelector('.dcCo'); if(!root) return;
    LANES.forEach(k => { const b = root.querySelector('.dcCoRov[data-v="' + k + '"]'); if(b) b.textContent = iso(window.EKO, RO[k]); });
    const a = root.querySelector('.dcCoRoh [data-v="at"]'); if(a) a.textContent = iso(window.EKO, RO.at);
  }
  function restore(){
    const E = window.EKO, pg = SC.page; if(!pg || E.state.pageId !== 'dc-corr') return;
    const ch = document.querySelector('.dcCoChart'); if(!ch) return;
    const cur = E.state.dcCoCur != null && E.state.dcCoCur >= pg.t0 && E.state.dcCoCur <= pg.t1 ? E.state.dcCoCur : pg.t1, i = Math.round((cur - pg.t0) / MIN), RO = readouts(E, pg.S, i);
    const cu = ch.querySelector('.dcCoCur'); if(cu) cu.style.insetInlineStart = (i / Math.max(1, pg.n - 1) * 100).toFixed(3) + '%';
    const tip = ch.querySelector('.dcCoTip'); if(tip) tip.hidden = true;
    paint(RO);
    const h = ch.querySelector('.dcCoHit'); if(h){ h.setAttribute('aria-valuenow', i); h.setAttribute('aria-valuetext', RO.at); }
  }
  const hit = ev => ev && ev.target && ev.target.closest ? ev.target.closest('.dcCoHit') : null;
  if(typeof document !== 'undefined'){
    document.addEventListener('pointermove', ev => { const el = hit(ev); if(el) hoverAt(el, ev); }, true);
    document.addEventListener('pointerout', ev => { const el = hit(ev); if(el && !(ev.relatedTarget && el.contains(ev.relatedTarget))) restore(); }, true);
    document.addEventListener('click', ev => { const el = hit(ev); if(!el) return; const at = hoverAt(el, ev); if(at != null) window.EKO.set({ dcCoCur: at }); }, true);
    document.addEventListener('keydown', ev => {
      const el = hit(ev); if(!el || !/^Arrow(Left|Right)$/.test(ev.key)) return;
      const E = window.EKO, pg = SC.page; if(!pg) return;
      ev.preventDefault();
      const was = E.state.dcCoCur != null && E.state.dcCoCur < pg.t1, cur = E.state.dcCoCur != null ? E.state.dcCoCur : pg.t1, d = (ev.key === 'ArrowRight' ? 1 : -1) * (ev.shiftKey ? 10 : 1) * MIN;
      const next = Math.max(pg.t0, Math.min(pg.t1, cur + d));
      E.state.dcCoCur = next;
      /* the cursor moves in place, so a held key keeps its focus; the page is drawn again only where "Back to the last minute" appears or goes */
      if(was !== next < pg.t1){ E.set({ dcCoCur: next }); requestAnimationFrame(() => { const h = document.querySelector('.dcCoHit'); if(h) h.focus(); }); return; }
      restore();
    }, true);
  }

  /* ---------- the actions ---------- */
  /* an alarm mark: the Alarm Center with that alarm's group open and its row marked and in view; with no Alarm Center, its equipment card */
  const mark = (id, n) => { const r = document.querySelector('.dcTgRow[data-al="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); if(r){ document.querySelectorAll('.dcTgRow[data-mk]').forEach(q => q.removeAttribute('data-mk')); r.setAttribute('data-mk', '1'); r.scrollIntoView({ block: 'center' }); } else if(n < 20) setTimeout(() => mark(id, n + 1), 100); };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcCoP: el => window.EKO.set({ dcCoP: el.dataset.v === '24h' ? '24h' : '8h' }),
    dcCoCur: el => window.EKO.set({ dcCoCur: el.dataset.v ? +el.dataset.v : null }),
    dcCoAl: el => {
      const E = window.EKO, id = el.dataset.v, a = (E.data.alarms || []).find(x => x.id === id);
      if(!a){ if(subOn('triage')) E.go('dc-triage', 'datacentre', 'triage'); return; }
      if(!subOn('triage')){ E.set({ assetSel: a.asset, apTab: 'alarms', apAlarmId: null }); return; }
      const open = Object.assign({}, E.state.dcAlOpen); open[a.causedBy || a.id] = true; E.state.dcAlOpen = open;
      E.go('dc-triage', 'datacentre', 'triage'); setTimeout(() => mark(id, 0), 120);
    },
    dcCoRow: el => { const E = window.EKO; Object.assign(E.state, { dcHall: el.dataset.hall, dcRow: el.dataset.v, dcRack: null, dcRoOpen: null, dcCfd: false, dcThFrom: 'corr' }); E.go('dc-thermal', 'datacentre', 'thermal'); }
  });
  window.EKO_DC_CO = { series, marks, focus, readouts };
})();
