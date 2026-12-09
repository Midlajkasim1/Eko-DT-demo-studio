/* Data Centre plug-in: Open rack. The rack's own panel on the Thermal page: six figures, its alarm, and four tabs (the
   42 U positions, its power and feeds, the last 24 h of its sensors, and what the airflow model says of it), with the
   finding, the site procedure and the work orders under them. Loaded after cfd.js. The 3D view is the viewer's own; the
   panel stands in its place and "Show in model" is the way to the rack there. Every figure comes from demo-data.js. */
(function(){
  'use strict';
  const I = window.EKO_I18N, U = window.EKO_DC_UI, TH = window.EKO_DC_TH;
  if(!I || !U || !TH || window.EKO_DC_RO) return;
  const { esc, t, word, num, info, active, worst, hhmm, subOn, showBtn, rackBoxes, invFeeds, canAck, openAsset, tgTime, unitWord } = U;

  const WORDS = [
    ['top', 'Top', 'العلوي'],
    ['mid', 'Middle', 'الأوسط'],
    ['bot', 'Bottom', 'السفلي'],
    ['out', 'Outlet', 'الخروج'],
    ['stA', 'Strip A', 'الشريط A'],
    ['stB', 'Strip B', 'الشريط B'],
    ['basis', 'Top, middle and bottom are the three front inlet sensors; the outlet is the rear sensor; the strips are the rack\'s two power strips. Read from the site DCIM.', 'العلوي والأوسط والسفلي هي حساسات الدخول الأمامية الثلاثة؛ الخروج هو الحساس الخلفي؛ الشريطان هما شريطا طاقة الخزانة. من DCIM الموقع.'],
    ['close', 'Close rack', 'إغلاق الخزانة'],
    ['tabs', 'Rack views', 'عروض الخزانة'],
    ['elev', 'Elevation', 'المقطع الرأسي'],
    ['power', 'Power', 'الطاقة'],
    ['thermal', 'Thermal', 'الحرارة'],
    ['cfd', 'CFD', 'CFD'],
    ['al', 'Alarm on this rack', 'إنذار على هذه الخزانة'],
    ['means', 'What it means', 'ماذا يعني'],
    ['todo', 'What to do', 'ماذا تفعل'],
    ['ack', 'Acknowledge in EKO', 'إقرار في EKO'],
    ['ackNote', 'Recorded in EKO only; acknowledge at the source too where the site procedure asks.', 'يُسجَّل في EKO فقط؛ أقرّ عند المصدر أيضًا إن طلب إجراء الموقع ذلك.'],
    ['wo', 'Work order {w}, {s}', 'أمر العمل {w}، {s}'],
    ['inAl', 'Open in Alarm Center', 'فتح في مركز الإنذارات'],
    ['inv', 'Investigate', 'تحقيق'],
    ['pos', 'Rack positions, U{a} to U{b}', 'مواضع الخزانة، من U{a} إلى U{b}'],
    ['hover', 'Hover a position for its name; select it to see it here.', 'مرّر على موضع لاسمه؛ حدده لتراه هنا.'],
    ['u1', 'U{a}', 'U{a}'],
    ['uN', 'U{a} to U{b}', 'من U{a} إلى U{b}'],
    ['k.blank', 'Blanking panel', 'لوحة تغطية'],
    ['k.server', 'Server', 'خادم'],
    ['k.cable', 'Cable manager', 'منظّم كابلات'],
    ['k.switch', 'Switch', 'مبدّل'],
    ['k.patch', 'Patch panel', 'لوحة توصيل'],
    ['pwT', 'Rack power', 'طاقة الخزانة'],
    ['strip', 'Strip {f} (feed {f})', 'الشريط {f} (التغذية {f})'],
    ['share', '{k} kW · {p}% of the rack', '{k} ك.و · {p}% من الخزانة'],
    ['total', 'Rack total', 'إجمالي الخزانة'],
    ['totalV', '{k} kW · one strip rated {r} kVA', '{k} ك.و · الشريط الواحد مقنَّن {r} ك.ف.أ'],
    ['feeds', 'Feeds', 'التغذيات'],
    ['feed', 'Feed {f}', 'التغذية {f}'],
    ['feedOn', 'online · {k} kW, {p}% loaded', 'متصلة · {k} ك.و، تحميل {p}%'],
    ['feedWin', 'in its maintenance window', 'في نافذة صيانتها'],
    ['noWin', 'No maintenance window on this room\'s feeds', 'لا توجد نافذة صيانة على تغذيات هذه الغرفة'],
    ['win', 'Maintenance window on {p}: {w}', 'نافذة صيانة على {p}: {w}'],
    ['day', 'Last 24 h', 'آخر 24 ساعة'],
    ['dayI', 'One reading every 15 min from the site DCIM, the last hour a minute at a time. Past readings, not a forecast.', 'قراءة كل 15 دقيقة من DCIM الموقع. قراءات سابقة وليست توقعًا.'],
    ['inTop', 'Inlet, top', 'الدخول، العلوي'],
    ['inMid', 'Inlet, middle', 'الدخول، الأوسط'],
    ['inBot', 'Inlet, bottom', 'الدخول، السفلي'],
    ['outRear', 'Outlet (rear)', 'الخروج (الخلفي)'],
    ['rank', 'Rank in row {r}', 'الترتيب في الصف {r}'],
    ['rankV', '{n} of {m}', '{n} من {m}'],
    ['warmest', ', the warmest', '، الأدفأ'],
    ['band', 'ASHRAE band, top inlet', 'نطاق ASHRAE، الدخول العلوي'],
    ['bandHi', '{v} °C: above the recommended {h} °C, under the allowable {a} °C', '{v} °م: فوق الموصى به {h} °م، وتحت المسموح {a} °م'],
    ['bandCrit', '{v} °C: above the allowable {a} °C', '{v} °م: فوق المسموح {a} °م'],
    ['bandOk', '{v} °C: within the recommended {l} to {h} °C', '{v} °م: ضمن الموصى به من {l} إلى {h} °م'],
    ['bandLow', '{v} °C: below the recommended {l} °C', '{v} °م: دون الموصى به {l} °م'],
    ['stale', 'No reading for {n} min: the 24 h lines and the band are not shown.', 'لا قراءة منذ {n} دقيقة: خطوط 24 ساعة والنطاق غير معروضين.'],
    ['cfdT', 'Modelled inlet, model {v}', 'الدخول المُحاكى، النموذج {v}'],
    ['cfdOpen', 'Open the hall\'s CFD panel', 'افتح لوحة CFD للقاعة'],
    ['cfdN', 'Modelled values come from the hall model; open the hall\'s CFD panel for the pictures.', 'القيم المُحاكاة من نموذج القاعة؛ افتح لوحة CFD للقاعة للصور.'],
    ['cfdNow', 'Measured top now {m} °C · modelled, model {v} · open source, run on this computer', 'العلوي المقيس الآن {m} °م · مُحاكى، النموذج {v} · مفتوح المصدر، يعمل على هذا الجهاز'],
    ['cfdFig', 'Modelled top {a} °C, bottom {b} °C: {d} K against the sensor', 'العلوي المُحاكى {a} °م، السفلي {b} °م: {d} K مقابل المستشعر'],
    ['cfdScn', 'Scenarios are compared on the hall\'s CFD page', 'تُقارن السيناريوهات في صفحة CFD للقاعة']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.ro.' + k] = en; I.ar['dc.ro.' + k] = ar; });

  const RO = window.EKO_DC_RO = {};
  const iso = (E, s) => E.lang === 'ar' ? '⁦' + s + '⁩' : s;
  const TABS = ['elev', 'power', 'thermal', 'cfd'];
  const isOpen = E => !!E.state.dcRack && E.state.dcRoOpen === E.state.dcRack;
  RO.on = isOpen;

  /* what is in each of the 42 positions: the register, with what the DCIM changes have fitted since */
  function items(dc, id){
    const fitted = dc.rackFitted[id] || [], covered = u => fitted.some(([from, h]) => u >= from && u < from + h);
    return dc.rackContents.filter(([u]) => !covered(u)).concat(fitted).map(([u, h, kind]) => ({ from: u, to: u + h - 1, kind })).sort((p, q) => p.from - q.from);
  }
  function elevation(E, k, dc){
    const n = dc.rackUnits, sel = +E.state.dcRoU || 0, list = items(dc, k.id);
    const name = it => E.t('dc.ro.k.' + it.kind) + ', ' + t(E, it.from === it.to ? 'dc.ro.u1' : 'dc.ro.uN', { a: it.from, b: it.to });
    const cur = list.find(it => it.from === sel);
    const labels = Array.from({ length: n }, (_, i) => n - i).filter(u => u === 1 || u % 6 === 0);
    return `<div class="dcRoEl"><div class="dcRoRack" role="group" aria-label="${esc(t(E, 'dc.ro.pos', { a: n, b: 1 }))}">${labels.map(u => `<span class="dcRoU" style="grid-row:${n - u + 1}" dir="ltr">U${u}</span>`).join('')}
        ${list.map(it => `<button type="button" class="dcRoItem" data-kind="${it.kind}" data-sel="${it.from === sel ? 1 : 0}" style="grid-row:${n - it.to + 1} / span ${it.to - it.from + 1}" data-act="dcRoU" data-v="${it.from}" title="${esc(name(it))}" aria-label="${esc(name(it))}" aria-pressed="${it.from === sel}"></button>`).join('')}</div>
      <div class="dcRoKey"><p class="dcMeta">${esc(t(E, 'dc.ro.pos', { a: n, b: 1 }))}</p>
        ${['blank', 'server', 'cable', 'switch', 'patch'].map(kd => `<span class="dcRoK" data-kind="${kd}"><i></i>${esc(E.t('dc.ro.k.' + kd))}</span>`).join('')}
        <p class="dcMeta dcRoPick">${esc(cur ? name(cur) : E.t('dc.ro.hover'))}</p></div></div>`;
  }

  function power(E, k, dc, h){
    const strips = k.strips || h.feeds.split('').map(() => k.kw / h.feeds.length), feeds = ['A', 'B'];
    const line = (f, i) => `<div class="dcKv"><span>${esc(t(E, 'dc.ro.strip', { f }))}</span><b>${esc(iso(E, t(E, 'dc.ro.share', { k: num(strips[i] || 0, 1), p: k.kw ? Math.round((strips[i] || 0) / k.kw * 100) : 0 })))}</b></div>`;
    const pdus = dc.power.nodes.filter(n => n.type === 'pdu' && n.hall === h.id).sort((p, q) => p.feed < q.feed ? -1 : 1);
    const wins = (dc.work || []).filter(w => pdus.some(p => p.id === w.asset));
    return `<h4 class="dcSub">${esc(E.t('dc.ro.pwT'))}</h4>${feeds.map(line).join('')}
      <div class="dcKv"><span>${esc(E.t('dc.ro.total'))}</span><b>${esc(iso(E, t(E, 'dc.ro.totalV', { k: num(k.kw, 1), r: num(dc.capacity.stripRatedKw, 1) })))}</b></div>
      <h4 class="dcSub">${esc(E.t('dc.ro.feeds'))}</h4>${pdus.map(p => `<div class="dcKv"><span>${esc(t(E, 'dc.ro.feed', { f: p.feed }))} <bdi class="dcId" dir="ltr">${esc(p.id)}</bdi></span><b>${esc(iso(E, wins.some(w => w.asset === p.id) ? E.t('dc.ro.feedWin') : t(E, 'dc.ro.feedOn', { k: num(p.kw), p: p.pct })))}</b></div>`).join('')}
      <p class="dcMeta">${wins.length ? esc(wins.map(w => t(E, 'dc.ro.win', { p: w.asset, w: w.wo })).join(' · ')) : esc(E.t('dc.ro.noWin'))}</p>`;
  }

  /* the last 24 h of a sensor: steady with the sensor's own noise; a rack that rose runs up over the last hour to the reading it has now */
  function day(dc, k, key, now){
    const D = dc.rackDay, rise = (k.riseK || 0) * D.riseShare[key], base = now - rise;
    let seed = 0; for(const ch of k.id + key) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
    return Array.from({ length: D.points }, (_, i) => {
      const m = (D.points - 1 - i) * D.stepMin;
      if(!m) return now;
      const f = m <= 60 ? Math.pow(1 - m / 60, 2) : 0, w = D.wobbleC[key] * (Math.sin(i * 2.3 + seed) + 0.5 * Math.sin(i * 5.1 + seed * 2)) / 1.5;
      return +(base + rise * f + w).toFixed(2);
    });
  }
  function spark(vals){
    const lo = Math.min(...vals), hi = Math.max(...vals), W = 90, H = 20, span = hi - lo || 1;
    const pts = vals.map((v, i) => (i / (vals.length - 1) * (W - 3) + 1).toFixed(1) + ',' + (H - 2 - (v - lo) / span * (H - 4)).toFixed(1)).join(' ');
    return `<svg class="dcRoSpark" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
  }
  function thermal(E, k, dc, h, row){
    if(k.stale) return `<p class="dcMeta">${esc(t(E, 'dc.ro.stale', { n: k.staleMin || 0 }))}</p>`;
    const c = unitWord(E, '°C'), b = dc.band, lo = b.recommendedC[0], hi = b.recommendedC[1], al = b.allowableC;
    const sensors = [['inTop', 'top', k.inletC], ['inMid', 'mid', k.midC], ['inBot', 'bot', k.botC], ['outRear', 'out', k.outC]];
    const lines = sensors.map(([lab, key, v]) => `<div class="dcKv dcRoLine"><span>${esc(E.t('dc.ro.' + lab))}</span>${spark(day(dc, k, key, v))}<b>${esc(iso(E, num(v, 1) + ' ' + c))}</b></div>`).join('');
    const ranked = row.racks.filter(x => !x.stale).sort((p, q) => q.inletC - p.inletC), rank = ranked.findIndex(x => x.id === k.id) + 1;
    const min = 15, max = 35, pos = v => Math.max(0, Math.min(100, (v - min) / (max - min) * 100)).toFixed(1);
    const key = k.inletC > al ? 'bandCrit' : k.inletC > hi ? 'bandHi' : k.inletC < lo ? 'bandLow' : 'bandOk';
    return `<h4 class="dcSub">${esc(E.t('dc.ro.day'))}${info(E, [E.t('dc.ro.dayI')], 'dc-ro-day')}</h4>${lines}
      <div class="dcKv"><span>${esc(t(E, 'dc.ro.rank', { r: row.id }))}</span><b>${esc(iso(E, t(E, 'dc.ro.rankV', { n: rank, m: ranked.length }) + (rank === 1 ? E.t('dc.ro.warmest') : '')))}</b></div>
      <h4 class="dcSub">${esc(E.t('dc.ro.band'))}</h4>
      <div class="dcRoBand" dir="ltr"><i style="inset-inline-start:0;inline-size:${pos(lo)}%" data-b="low"></i><i style="inset-inline-start:${pos(lo)}%;inline-size:${(pos(hi) - pos(lo)).toFixed(1)}%" data-b="ok"></i><i style="inset-inline-start:${pos(hi)}%;inline-size:${(pos(al) - pos(hi)).toFixed(1)}%" data-b="hi"></i><b style="inset-inline-start:${pos(k.inletC)}%"></b>
        <span style="inset-inline-start:${pos(min)}%">${min}</span><span style="inset-inline-start:${pos(lo)}%">${lo}</span><span style="inset-inline-start:${pos(hi)}%">${hi}</span><span style="inset-inline-start:${pos(al)}%">${al}</span></div>
      <p class="dcMeta">${esc(iso(E, t(E, 'dc.ro.' + key, { v: num(k.inletC, 1), l: lo, h: hi, a: al })))}</p>`;
  }

  function cfd(E, k, dc){
    const c = dc.cfd, m = c && c.racks[k.id], CF = window.EKO_DC_CFD;
    if(!c || !m) return `<p class="dcMeta">${esc(E.t('dc.cfd.coarse'))}</p>`;
    const now = hhmm(Math.floor(E.nowMs() / 60000) * 60000), d = m.top - k.inletC;
    return `<h4 class="dcSub">${esc(t(E, 'dc.ro.cfdT', { v: c.model }))}</h4><p class="dcMeta">${esc(E.t('dc.cfd.coarse'))}</p>
      ${CF ? `<p><button type="button" class="btnG btnSm" data-act="dcRoCfd">${esc(E.t('dc.ro.cfdOpen'))}</button></p>` : ''}<p class="dcMeta">${esc(E.t('dc.ro.cfdN'))}</p>
      <p>${esc(iso(E, t(E, 'dc.ro.cfdNow', { m: num(k.inletC, 1), v: c.model })))}</p>
      <p>${esc(iso(E, t(E, 'dc.ro.cfdFig', { a: num(m.top, 1), b: num(m.bot, 1), d: (d > 0 ? '+' : d < 0 ? '-' : '') + num(Math.abs(d), 1) })))}</p>
      <div class="dcKv dcRoBase"><span><b>${esc(t(E, 'dc.cfd.base', { t: now }))}</b></span></div>
      <p class="dcMeta">${esc(iso(E, t(E, 'dc.cfd.runL', { t: now, r: c.runs.base.run, c: num(c.runs.base.closure, 1) })))}</p><p class="dcMeta">${esc(E.t('dc.ro.cfdScn'))}</p>`;
  }

  /* the rack's alarm: one line that opens in place into what it means, what to do and what can be done from here */
  function alarmLine(E, k, dc){
    const a = worst(active(E).filter(x => x.asset === k.id));
    if(!a) return '';
    const open = E.state.dcRoAl === a.id, title = word(E, a, 'title') || word(E, a, 'plain');
    const proc = dc.procedures[a.inletHist ? 'inlet' : a.kind === 'stale' ? 'stale' : 'strip'];
    const wo = a.wo ? t(E, 'dc.ro.wo', { w: a.wo.id, s: E.t('dc.tg.wo.' + a.wo.status) }) : '';
    const ack = a.ack ? t(E, 'dc.thr.ackd', { t: tgTime(E, Date.parse(a.ack.at)) }) : E.t('dc.thr.unack');
    return `<div class="dcRoAl" data-sev="${esc(a.sev)}"><button type="button" class="dcRoAlH" data-act="dcRoAl" data-v="${esc(a.id)}" aria-expanded="${open}">
        <span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" aria-hidden="true"></span><b>${esc(title)}</b><time>${esc(iso(E, tgTime(E, Date.parse(a.raisedAt))))}</time><i aria-hidden="true"></i></button>
      <p class="dcRoAlS"><span>${esc(ack)}</span>${TH.limitText(E, a) ? `<span>${esc(TH.limitText(E, a))}</span>` : ''}</p>
      ${open ? `<div class="dcRoAlB"><h5>${esc(E.t('dc.ro.means'))}</h5><p>${esc(word(E, a, 'plain'))}</p>${proc ? `<h5>${esc(E.t('dc.ro.todo'))}</h5><p>${esc(word(E, proc))}</p>` : ''}
        ${wo ? `<p class="dcMeta">${esc(wo)}</p>` : ''}${canAck(E, a) ? `<p><button type="button" class="btnG btnSm" data-act="dcAlAck" data-alarm="${esc(a.id)}">${esc(E.t('dc.ro.ack'))}</button> <span class="dcMeta">${esc(E.t('dc.ro.ackNote'))}</span></p>` : ''}
        <div class="dcNcBtns">${subOn('triage') ? `<button type="button" class="btnG btnSm" data-act="dcRoAlarm" data-v="${esc(a.id)}">${esc(E.t('dc.ro.inAl'))}</button><button type="button" class="btnG btnSm" data-act="dcRoInv" data-v="${esc(a.id)}">${esc(E.t('dc.ro.inv'))}</button>` : ''}</div></div>` : ''}</div>`;
  }

  RO.panel = (E, o) => {
    const { rack: k, row, hall } = o, dc = E.data.dataCentre, h = dc.halls.find(x => x.id === hall.hall), c = unitWord(E, '°C');
    const tab = TABS.includes(E.state.dcRoTab) ? E.state.dcRoTab : 'elev';
    const al = worst(active(E).filter(x => x.asset === k.id)), strips = k.strips || [k.kw / h.feeds.length, k.kw / h.feeds.length];
    const fig = (key, v, unit, tone) => `<div class="dcRoFig"${tone ? ` data-sev="${tone}"` : ''}><span>${esc(E.t('dc.ro.' + key))}</span><b dir="ltr">${v == null ? '--' : esc(num(v, 1))}</b><em>${esc(unit)}</em></div>`;
    const topTone = k.stale ? '' : k.inletC > dc.band.allowableC ? 'critical' : k.inletC > dc.band.recommendedC[1] ? 'high' : '';
    const kw = E.t('dc.u.kW');
    const body = tab === 'elev' ? elevation(E, k, dc) : tab === 'power' ? power(E, k, dc, h) : tab === 'thermal' ? thermal(E, k, dc, h, row) : cfd(E, k, dc);
    return `<div class="alcard dcCard dcRk dcRo">
      <div class="dcRkWho"><span class="dcDot" data-tone="${al ? esc(al.sev) : 'ok'}" aria-hidden="true"></span><b class="dcId" dir="ltr">${esc(k.id)}</b><span>${esc(t(E, 'dc.thr.where', { hall: word(E, h), r: row.id }))}</span>${info(E, [E.t('dc.ro.basis')], 'dc-ro-basis')}</div>
      <div class="dcRoFigs">${fig('top', k.stale ? null : k.inletC, c, topTone)}${fig('mid', k.midC, c)}${fig('bot', k.botC, c)}${fig('out', k.stale ? null : k.outC, c)}</div>
      <div class="dcRoStrips"><div class="dcKv"><span>${esc(E.t('dc.ro.stA'))}</span><b>${esc(iso(E, num(strips[0], 1) + ' ' + kw))}</b></div><div class="dcKv"><span>${esc(E.t('dc.ro.stB'))}</span><b>${esc(iso(E, num(strips[1], 1) + ' ' + kw))}</b></div></div>
      <p class="dcSync">${esc(t(E, 'dc.thr.sync', { t: hhmm(Math.floor(E.nowMs() / 900000) * 900000) }))}${info(E, [E.t('dc.thr.syncI')], 'dc-ro-sync')}</p>
      ${alarmLine(E, k, dc)}
      <div class="dcNcBtns dcRoBtns"><button type="button" class="btnP btnSm" data-act="dcRoClose">${esc(E.t('dc.ro.close'))}</button><button type="button" class="btnG btnSm" ${openAsset(k.id)}>${esc(E.t('dc.thr.details'))}</button>
        ${subOn('power') ? `<button type="button" class="btnG btnSm" data-act="dcRkTrace" data-v="${esc(k.id)}">${esc(E.t('dc.thr.trace'))}</button>` : ''}${showBtn(E, k.id)}</div>
      <div class="pftabs dcRoTabs" role="tablist" aria-label="${esc(E.t('dc.ro.tabs'))}">${TABS.map(id => `<button type="button" class="pftab" role="tab" aria-selected="${id === tab}" data-act="dcRoTab" data-v="${id}">${esc(E.t('dc.ro.' + id))}</button>`).join('')}</div>
      <div class="dcRoBody">${body}</div>
      <div class="dcInvBoxes dcRoBoxes">${rackBoxes(E, k.id)}</div></div>`;
  };

  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcRkOpen: () => { const E = window.EKO; if(E.state.dcRack) E.set({ dcRoOpen: E.state.dcRack, dcRoTab: 'elev', dcRoU: null, dcRoAl: null }); },
    dcRoClose: () => window.EKO.set({ dcRoOpen: null, dcRoU: null, dcRoAl: null }),
    dcRoTab: el => window.EKO.set({ dcRoTab: el.dataset.v, dcRoU: null }),
    dcRoU: el => { const E = window.EKO; E.set({ dcRoU: +E.state.dcRoU === +el.dataset.v ? null : +el.dataset.v }); },
    dcRoAl: el => { const E = window.EKO; E.set({ dcRoAl: E.state.dcRoAl === el.dataset.v ? null : el.dataset.v }); },
    dcRoAlarm: el => { const E = window.EKO; E.state.dcAlSel = el.dataset.v; E.go('dc-triage', 'datacentre', 'triage'); },
    dcRoInv: el => {
      const E = window.EKO, A = window.EKO_PLUGIN_ACTS;
      E.go('dc-triage', 'datacentre', 'triage');
      A.dcInvGo({ dataset: { v: el.dataset.v } });
    },
    dcRoCfd: () => window.EKO_PLUGIN_ACTS.dcCfdOpen({ dataset: {} })
  });
})();
