/* Data Centre plug-in: the rack on the Thermal page. The rack's own card in the end panel (its inlet, outlet, delta T,
   power and rise, its alarm, and the ways on from it), the hall cards' room-to-add line, and the CFD model button.
   Loaded after module.js and capacity.js, which give the page and the shared helpers. Every figure comes from
   demo-data.js. Read only: nothing here writes to the plant. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || window.EKO_DC_TH) return;
  const { esc, t, word, num, info, active, worst, hhmm, subOn, showBtn, unitWord } = U;

  const WORDS = [
    ['rack', 'Rack', 'الخزانة'],
    ['room', 'Room / POD', 'الغرفة / الوحدة'],
    ['allRooms', 'All rooms', 'كل الغرف'],
    ['roomI', 'A room or POD is one data hall. Choose one to see its rows and racks.', 'الغرفة أو الوحدة هي قاعة بيانات واحدة. اختر واحدة لترى صفوفها وخزائنها.'],
    ['lgHall', 'Hall alarm state', 'حالة إنذار القاعة'],
    ['lgMarks', 'Marks', 'العلامات'],
    ['outline', 'Hall outline: hall alarm state', 'إطار القاعة: حالة إنذار القاعة'],
    ['normal', 'normal', 'عادي'],
    ['medium', 'medium alarm', 'إنذار متوسط'],
    ['high', 'high alarm', 'إنذار مرتفع'],
    ['critical', 'critical alarm', 'إنذار حرج'],
    ['oneFeed', 'hall on one feed (configuration, not an alarm)', 'قاعة على تغذية واحدة (إعداد وليس إنذارًا)'],
    ['feedChip', '{f} feed only', 'تغذية {f} فقط'],
    ['dots', 'the hall dots use the same colours', 'نقاط القاعات تستخدم الألوان نفسها'],
    ['selected', 'selected: white outline', 'المحددة: إطار أبيض'],
    ['rose', 'dot: rose more than 5 K in 15 min (the site\'s rule, assumed)', 'نقطة: ارتفاع أكثر من 5 K خلال 15 دقيقة (قاعدة الموقع، مفترضة)'],
    ['measured', 'Colours: measured', 'الألوان: مقيسة'],
    ['sync', 'Rack data from the site DCIM, synced {t} (simulated here)', 'بيانات الخزائن من DCIM الموقع، تمت المزامنة {t} (محاكاة هنا)'],
    ['syncI', 'The rack register and its sensors are read from the site DCIM every 15 minutes. Here the readings are simulated.', 'يُقرأ سجل الخزائن وحساساته من DCIM الموقع كل 15 دقيقة. القراءات هنا محاكاة.'],
    ['units', 'Cooling units', 'وحدات التبريد'],
    ['noUnits', 'No unit record for this hall; one supply air point.', 'لا يوجد سجل وحدات لهذه القاعة؛ نقطة هواء إمداد واحدة.'],
    ['room1', 'Room to add {p} kW of power; cooling 0 available while in thermal alarm, a rule, not a measured figure ({a} of {b} kW installed)', 'المتاح للإضافة {p} ك.و من الطاقة؛ التبريد 0 متاح أثناء الإنذار الحراري، قاعدة وليس رقمًا مقاسًا ({a} من {b} ك.و مركّب)'],
    ['back', 'Back to Row {r}', 'العودة إلى الصف {r}'],
    ['open', 'Open rack', 'فتح الخزانة'],
    ['where', '{hall}, Row {r}', '{hall}، الصف {r}'],
    ['unack', 'Not acknowledged in EKO', 'لم يُقر بها في EKO'],
    ['ackd', 'Acknowledged in EKO {t}', 'أُقر بها في EKO {t}'],
    ['limit', 'limit', 'الحد'],
    ['inlet', 'Inlet', 'الدخول'],
    ['outlet', 'Outlet', 'الخروج'],
    ['dT', 'Delta T', 'فرق الحرارة'],
    ['power', 'Power draw', 'سحب الطاقة'],
    ['rise', 'Largest 15 min rise, last hour', 'أكبر ارتفاع خلال 15 دقيقة، آخر ساعة'],
    ['kelvin', 'K', 'K'],
    ['ago', '{n} min ago', 'قبل {n} دقيقة'],
    ['staleL', 'stale (no reading for {n} min)', 'قراءة قديمة (لا قراءة منذ {n} دقيقة)'],
    ['over', 'The inlet is {d} K above the hall\'s supply air ({s} °C): warm air from the rear reaches the front. Engine terms, assumed.', 'دخول الخزانة أعلى من هواء إمداد القاعة بمقدار {d} K ({s} °م): يصل الهواء الدافئ من الخلف إلى الأمام. بمصطلحات المحرك، مفترض.'],
    ['details', 'Details', 'التفاصيل'],
    ['trace', 'Trace feeds', 'تتبع التغذيات'],
    ['backP', 'Back to Thermal', 'العودة إلى الحرارة'],
    ['cfd', 'CFD model', 'نموذج CFD'],
    ['later', 'Opens in a later step', 'يُفتح في خطوة لاحقة']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.thr.' + k] = en; I.ar['dc.thr.' + k] = ar; });

  const TH = window.EKO_DC_TH = {};
  const TG = { critical: 'crit', high: 'high', medium: 'med' };
  const unit = (E, u) => unitWord(E, u);
  const iso = (E, s) => E.lang === 'ar' ? '⁦' + s + '⁩' : s;

  /* the hall card's last line: the room to add, with the cooling rule while the hall is in thermal alarm */
  TH.roomLine = (E, hallId, fallback) => {
    const CP = window.EKO_DC_CP, row = CP && CP.calc && (CP.calc(E) || []).find(r => r.id === hallId);
    if(!row) return fallback;
    return row.al ? t(E, 'dc.thr.room1', { p: num(Math.round(row.power)), a: num(Math.round(row.coolKw)), b: num(row.coolCap) })
      : t(E, 'dc.h.room', { p: num(Math.round(row.power)), c: num(Math.round(row.cool)) });
  };

  /* the CFD model button of the panel header: on once the CFD panel is there */
  TH.cfdButton = E => {
    const CF = window.EKO_DC_CFD, c = (E.data.dataCentre || {}).cfd;
    if(CF && CF.on(E)) return '';
    return `<button type="button" class="btnG btnSm dcCfdBtn" ${CF && c ? 'data-act="dcCfdOpen"' : `disabled title="${esc(E.t('dc.thr.later'))}"`}>${esc(E.t('dc.thr.cfd'))}</button>`;
  };

  /* "31.1 / 27 °C" as "31.1 °C, limit 27 °C"; "78 / 60 %" as "78%, limit 60%" */
  function limitText(E, a){
    const m = /^([\d.]+) \/ ([\d.]+)\s*(.*)$/.exec(word(E, a, 'value') || '');
    if(!m) return '';
    const u = m[3] === '%' ? '%' : m[3] ? ' ' + m[3] : '';
    return iso(E, m[1] + u + ', ' + E.t('dc.thr.limit') + ' ' + m[2] + u);
  }
  const kv = (E, label, value, tone, extra) => `<div class="dcKv"${tone ? ` data-sev="${tone}"` : ''}><span>${esc(label)}${extra || ''}</span><b>${value}</b></div>`;

  TH.limitText = limitText;
  TH.rackCard = (E, o) => {
    if(window.EKO_DC_RO && window.EKO_DC_RO.on(E)) return window.EKO_DC_RO.panel(E, o);
    const { rack: k, row, hall } = o, dc = E.data.dataCentre, h = dc.halls.find(x => x.id === hall.hall), b = dc.band;
    const al = worst(active(E).filter(a => a.asset === k.id));
    const tone = k.stale ? '' : k.inletC > b.allowableC ? 'critical' : k.inletC > b.recommendedC[1] ? 'high' : '';
    const c = unit(E, '°C'), dash = '-';
    const tag = al ? `<p class="dcRkAl" data-sev="${esc(al.sev)}"><span class="ekPriIc" data-sev="${esc(al.sev)}" data-ack="${al.ack ? 1 : 0}" aria-hidden="true"></span>
        <b>${esc(E.t('dc.tg.' + (TG[al.sev] || 'med')))}</b> <span>${esc(al.ack ? t(E, 'dc.thr.ackd', { t: hhmm(Date.parse(al.ack.at)) }) : E.t('dc.thr.unack'))}</span>
        ${limitText(E, al) ? `<span class="dcRkV">${esc(limitText(E, al))}</span>` : ''}</p>` : '';
    const over = k.stale ? 0 : k.inletC - hall.supplyC;
    const recirc = over > 4 ? info(E, [t(E, 'dc.thr.over', { d: num(over, 1), s: num(hall.supplyC, 1) })], 'dc-rk-over') : '';
    const inlet = k.stale ? iso(E, num(k.inletC, 1) + ' ' + c + ', ' + t(E, 'dc.thr.ago', { n: k.staleMin || 0 })) : iso(E, num(k.inletC, 1) + ' ' + c);
    const lines = [
      kv(E, E.t('dc.thr.inlet'), esc(inlet), tone, recirc),
      kv(E, E.t('dc.thr.outlet'), k.stale ? dash : esc(iso(E, num(k.outC, 1) + ' ' + c))),
      kv(E, E.t('dc.thr.dT'), k.stale ? dash : esc(iso(E, num(k.outC - k.inletC, 1) + ' ' + E.t('dc.thr.kelvin')))),
      kv(E, E.t('dc.thr.power'), k.stale ? dash : esc(iso(E, num(k.kw, 1) + ' ' + E.t('dc.u.kW')))),
      kv(E, E.t('dc.thr.rise'), k.stale ? dash : esc(iso(E, '+' + num(k.riseK || 0, 1) + ' ' + E.t('dc.thr.kelvin'))))
    ].join('');
    const sync = `<p class="dcSync">${esc(t(E, 'dc.thr.sync', { t: hhmm(Math.floor(E.nowMs() / 900000) * 900000) }))}${info(E, [E.t('dc.thr.syncI')], 'dc-rk-sync')}</p>`;
    const buttons = `<div class="dcNcBtns">${showBtn(E, k.id)}<button type="button" class="btnG btnSm" data-act="openAsset" data-asset="${esc(k.id)}" data-tab="alarms">${esc(E.t('dc.thr.details'))}</button>
      ${subOn('power') ? `<button type="button" class="btnG btnSm" data-act="dcRkTrace" data-v="${esc(k.id)}">${esc(E.t('dc.thr.trace'))}</button>` : ''}</div>`;
    return `<div class="alcard dcCard dcRk">
      <p class="dcRkBack"><button type="button" class="btnG btnSm dcBackTo" data-act="dcRkBack"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>${esc(t(E, 'dc.thr.back', { r: row.id }))}</button></p>
      <div class="dcRkWho"><b class="dcId" dir="ltr">${esc(k.id)}</b><span>${esc(t(E, 'dc.thr.where', { hall: word(E, h), r: row.id }))}</span>
        <button type="button" class="btnP btnSm" ${window.EKO_DC_RO ? 'data-act="dcRkOpen"' : `disabled title="${esc(E.t('dc.thr.later'))}"`}>${esc(E.t('dc.thr.open'))}</button></div>
      ${tag}${k.stale ? `<p class="dcRkAl dcRkSt">${esc(t(E, 'dc.thr.staleL', { n: k.staleMin || 0 }))}</p>` : ''}${lines}${sync}${buttons}</div>`;
  };

  /* the rack's row, in the hall, in the rack */
  const find = (E, id) => {
    const dc = E.data.dataCentre;
    for(const h of dc.thermal.halls) for(const r of h.rows) if(r.racks.some(x => x.id === id)) return { hall: h.hall, row: r.id };
    return null;
  };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcRack: el => { const E = window.EKO, at = find(E, el.dataset.v); if(at) E.set({ dcHall: at.hall, dcRow: at.row, dcRack: el.dataset.v, dcCfd: false, dcRoOpen: null }); },
    dcRkBack: () => window.EKO.set({ dcRack: null, dcRoOpen: null }),
    dcLegG: el => { const E = window.EKO, off = Object.assign({}, E.state.dcLegOff); off[el.dataset.v] = !off[el.dataset.v]; E.set({ dcLegOff: off }); },
    /* the rack's A and B paths on the Power chain, and the way back */
    dcRkTrace: el => {
      const E = window.EKO, at = find(E, el.dataset.v);
      if(!at) return;
      Object.assign(E.state, { dcTrHall: at.hall, dcTrRow: at.row, dcTrace: el.dataset.v, dcPcTab: 'chain', dcHc: null, dcNd: null, dcPcFrom: 'thermal', dcRack: el.dataset.v, dcHall: at.hall, dcRow: at.row });
      E.go('dc-power', 'datacentre', 'power');
    },
    dcPcBack: () => { const E = window.EKO, home = E.state.dcPcFrom === 'schem' ? ['dc-schem', 'datacentre', 'schem'] : ['dc-thermal', 'datacentre', 'thermal']; E.state.dcPcFrom = null; E.go(...home); }
  });

  const before = window.EKO_PLUGIN_AFTER;
  window.EKO_PLUGIN_AFTER = E => {
    if(before) before(E);
    if(E.state.pageId !== 'dc-power') E.state.dcPcFrom = null;
  };
})();
