/* Data Centre plug-in: the airflow model (CFD) panel on the Thermal page. It takes the place of the selection panel while
   open: the scenarios the model was run for, pictures drawn from its stored result, the measured and the modelled inlet of
   every rack in a row, and the racks the model and the sensors disagree on. Every figure is a Scenario result: modelled,
   not a reading, never in an alarm colour. Loaded after thermal-rack.js. The runs are stored in demo-data.js; nothing is
   run and nothing is written to the plant. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || !window.EKO_DC_TH || window.EKO_DC_CFD) return;
  const { esc, t, num, info, hhmm, hallName } = U;

  const WORDS = [
    ['t', 'CFD (open source solver on this machine)', 'CFD (محلل مفتوح المصدر على هذا الجهاز)'],
    ['backR', 'Back to rack', 'العودة إلى الخزانة'],
    ['backT', 'Back to Thermal', 'العودة إلى الحرارة'],
    ['colour', 'Colour the racks by', 'لوّن الخزائن حسب'],
    ['sensors', 'Sensors (measured)', 'المستشعرات (مقيسة)'],
    ['model', 'CFD model (modelled)', 'نموذج CFD (مُحاكى)'],
    ['lead', 'A computer simulation of air flow in {hall}, run on this machine; it is compared with the sensors and used to test what if cases.', 'محاكاة حاسوبية لتدفق الهواء في {hall}، تعمل على هذا الجهاز؛ تُقارن بالمستشعرات وتُستخدم لاختبار حالات ماذا لو.'],
    ['scnT', 'Scenarios, {hall}', 'السيناريوهات، {hall}'],
    ['scnI', 'Each card is a stored run of the airflow model of this hall: a steady state under the inputs named on it. A scenario result says nothing about how long a change takes, and it is not a reading.', 'كل بطاقة تشغيل مخزَّن لنموذج تدفق الهواء لهذه القاعة: حالة مستقرة بالمدخلات المذكورة عليها. نتيجة السيناريو لا تقول شيئًا عن زمن التغيير وليست قراءة.'],
    ['ver', 'Model', 'النموذج'],
    ['verI', 'Model v1 is the one stored model of this hall.', 'النموذج v1 هو النموذج المخزَّن الوحيد لهذه القاعة.'],
    ['coarse', 'Coarse model for comparing scenarios; not calibrated against this room.', 'نموذج تقريبي لمقارنة السيناريوهات؛ غير معايَر على هذه الغرفة.'],
    ['units', 'model {v} ({n} units assumed at the hall ends)', 'النموذج {v} ({n} وحدات مفترضة عند طرفي القاعة)'],
    ['unitsI', 'The site has no cooling unit points, so the model assumes the unit airflows. Method: airflow model, steady state (physics). Demo data.', 'لا يملك الموقع نقاط وحدات تبريد، لذلك يفترض النموذج تدفقات الوحدات. الطريقة: نموذج تدفق الهواء، حالة مستقرة (فيزياء). بيانات تجريبية.'],
    ['base', 'Base run, the readings at {t}', 'التشغيل الأساسي، قراءات {t}'],
    ['rowS', 'Row {r} at {k} kW a rack', 'الصف {r} عند {k} ك.و للخزانة'],
    ['runL', 'modelled · Inputs: readings at {t}; run {r}; energy closure {c} %', 'مُحاكى · المدخلات: قراءات {t}؛ زمن التشغيل {r}؛ إغلاق الطاقة {c} %'],
    ['baseOf', 'Row {r}: the base the scenario compares with', 'الصف {r}: الأساس الذي يقارن به السيناريو'],
    ['against', 'Row {r}: worst inlet {w} K, mean {m} K against the base run; not calibrated: for comparison', 'الصف {r}: أعلى دخول {w} K، المتوسط {m} K مقابل التشغيل الأساسي؛ غير معايَر: للمقارنة'],
    ['cardI', 'Inputs: rack heat per rack and hall supply air read at {t}; cooling unit airflows assumed. Energy closure is not an accuracy figure. What this calculation gives if these inputs hold; no likelihood is attached. Demo data.', 'المدخلات: حرارة كل خزانة وهواء إمداد القاعة بقراءات {t}؛ تدفقات وحدات التبريد مفترضة. إغلاق الطاقة ليس رقم دقة. ما يعطيه هذا الحساب إن بقيت المدخلات؛ لا يُنسب إليه احتمال. بيانات تجريبية.'],
    ['off', 'Runs are off in this demo; the stored results are shown.', 'التشغيل معطّل في هذا العرض؛ تُعرض النتائج المخزَّنة.'],
    ['picT', 'Pictures of the air', 'صور الهواء'],
    ['picI', 'Drawn from the stored result of the chosen scenario on a fixed 18 to 40 °C scale that is not the alarm palette. The air path and the clip pictures come from the solver and are not stored in this demo.', 'مرسومة من النتيجة المخزَّنة للسيناريو المختار على مقياس ثابت من 18 إلى 40 °م ليس لوحة الإنذار. صورتا مسارات الهواء والمقطع تأتيان من المحلل وغير مخزَّنتين في هذا العرض.'],
    ['plane', 'Plane at 1.8 m', 'مستوى 1.8 م'],
    ['env', 'Warm air envelope', 'غلاف الهواء الدافئ'],
    ['planeT', 'Modelled air temperature, 1.8 m', 'حرارة الهواء المُحاكاة، 1.8 م'],
    ['envC', 'Racks whose modelled top inlet is above 27 °C and above 32 °C', 'الخزائن التي يتجاوز دخولها العلوي المُحاكى 27 °م و32 °م'],
    ['big', 'Open large', 'افتح كبيرًا'],
    ['close', 'Close', 'إغلاق'],
    ['scale', '18 to 40 °C', '18 إلى 40 °م'],
    ['tblT', 'Row {r}, {hall}: measured and modelled inlet, °C', 'الصف {r}، {hall}: الدخول المقيس والمُحاكى، °م'],
    ['tblI', 'Modelled cells are scenario results of the chosen scenario, in plain text and never in an alarm colour. A difference over 3 K is bold. Measured cells are readings from the demo engine.', 'الخلايا المُحاكاة نتائج سيناريو المختار، بنص عادي وبلا لون إنذار. الفرق فوق 3 K بخط عريض. الخلايا المقيسة قراءات من محرك العرض.'],
    ['row', 'Row {r}', 'الصف {r}'],
    ['cRack', 'Rack', 'الخزانة'],
    ['cMeas', 'Measured top', 'العلوي المقيس'],
    ['cTop', 'Modelled top', 'العلوي المُحاكى'],
    ['cBot', 'Modelled bottom', 'السفلي المُحاكى'],
    ['cDiff', 'Difference, K', 'الفرق، K'],
    ['vs', 'Measured against modelled', 'المقيس مقابل المُحاكى'],
    ['over', '{n} racks over {k} K · as measured at {t}', '{n} خزانة فوق {k} K · كما قيس في {t}'],
    ['vsI', 'The racks sorted by the size of the difference between the modelled top inlet and the sensor. Press one to open it in Thermal. Not calibrated while fewer than {p} % of the racks are within {k} K ({a} of {b} now).', 'الخزائن مرتبة بحجم الفرق بين الدخول العلوي المُحاكى والمستشعر. اضغط واحدة لفتحها في الحرارة. غير معايَر ما دام أقل من {p} % من الخزائن ضمن {k} K (الآن {a} من {b}).'],
    ['note', 'Lower figure: modelled top inlet, {s}, model {v}', 'الرقم السفلي: الدخول العلوي المُحاكى، {s}، النموذج {v}']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.cfd.' + k] = en; I.ar['dc.cfd.' + k] = ar; });

  const CF = window.EKO_DC_CFD = {};
  const cfdOf = E => { const dc = E.data.dataCentre; return dc && dc.cfd && dc.thermal ? dc.cfd : null; };
  const thOf = (E, c) => E.data.dataCentre.thermal.halls.find(h => h.hall === c.hall);
  const scnOf = E => E.state.dcCfdScn === 'row' ? 'row' : 'base';
  const iso = (E, s) => E.lang === 'ar' ? '⁦' + s + '⁩' : s;
  const sgn = v => (v > 0 ? '+' : v < 0 ? '-' : '') + num(Math.abs(v), 1);
  const nowHm = E => hhmm(Math.floor(E.nowMs() / 60000) * 60000);

  /* a rack's modelled top and bottom inlet in the chosen scenario; the scenario changes row E only */
  function model(E, c, rack, row){
    const m = c.racks[rack.id];
    if(!m) return null;
    if(scnOf(E) !== 'row' || row !== c.runs.row.row || c.scn[rack.id] == null) return { top: m.top, bot: m.bot };
    return { top: c.scn[rack.id], bot: +(m.bot - (m.top - c.scn[rack.id])).toFixed(1) };
  }
  const label = (E, c, s) => s === 'row' ? t(E, 'dc.cfd.rowS', { r: c.runs.row.row, k: num(c.runs.row.kw, 1) }) : t(E, 'dc.cfd.base', { t: nowHm(E) });

  /* what the rack tile of the hall adds while the panel is open: the modelled top inlet and the difference */
  CF.tile = (E, k, row, hallId) => {
    const c = cfdOf(E);
    if(!c || !E.state.dcCfd || hallId !== c.hall || k.stale) return '';
    const m = model(E, c, k, row);
    return m ? `<i class="dcCfdM" dir="ltr">${esc(num(m.top, 1))}</i><em dir="ltr">${esc(sgn(m.top - k.inletC))}</em>` : '';
  };
  CF.note = (E, hallId) => {
    const c = cfdOf(E);
    return c && E.state.dcCfd && hallId === c.hall ? t(E, 'dc.cfd.note', { s: label(E, c, scnOf(E)), v: c.model }) : '';
  };

  /* the racks of the hall with what the model says of each */
  function table(E, c){
    const th = thOf(E, c);
    return th.rows.map(r => ({ row: r.id, racks: r.racks.map(k => ({ k, m: model(E, c, k, r.id), base: c.racks[k.id] })) }));
  }
  const diffs = (E, c) => [].concat(...table(E, c).map(r => r.racks.filter(x => !x.k.stale && x.base).map(x => ({ id: x.k.id, row: r.row, d: x.base.top - x.k.inletC })))); /* the base run: what the model reads against the sensors */

  /* a colour on the fixed 18 to 40 °C neutral ramp (a viridis-like ramp, never the alarm palette) */
  const STOPS = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  function ramp(v){
    const x = Math.max(0, Math.min(1, (v - 18) / 22)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i;
    return 'rgb(' + [0, 1, 2].map(n => Math.round(STOPS[i][n] + (STOPS[i + 1][n] - STOPS[i][n]) * f)).join(',') + ')';
  }
  function picture(E, c, kind){
    const rows = table(E, c), W = 300, cw = 9, ch = 16, gap = 8, h = rows.length * (ch + gap) + 6;
    const cells = rows.map((r, ri) => r.racks.map((x, i) => {
      const v = x.m ? x.m.top : x.k.inletC, fill = kind === 'plane' ? ramp(v) : v > 32 ? '#5b4b8a' : v > 27 ? '#b3a7d6' : '#e3e8f0';
      return `<rect x="${4 + i * (cw + 0.4)}" y="${4 + ri * (ch + gap)}" width="${cw}" height="${ch}" rx="1.5" fill="${fill}"><title>${esc(x.k.id + ' ' + num(v, 1) + ' °C')}</title></rect>`;
    }).join('') + `<text x="${W - 2}" y="${14 + ri * (ch + gap)}" text-anchor="end" font-size="8" fill="currentColor">${esc(r.row)}</text>`).join('');
    return `<svg class="dcCfdPic" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(E.t(kind === 'plane' ? 'dc.cfd.planeT' : 'dc.cfd.envC'))}">${cells}</svg>`;
  }
  const scaleBar = E => `<p class="dcCfdScale" dir="ltr"><i style="background:linear-gradient(90deg,${STOPS.map(s => 'rgb(' + s.join(',') + ')').join(',')})"></i><span>18</span><span>27</span><span>32</span><span>40 °C</span></p>`;

  function panel(E){
    const c = cfdOf(E), dc = E.data.dataCentre, hall = hallName(E, c.hall), scn = scnOf(E);
    const back = E.state.dcRack ? 'dc.cfd.backR' : 'dc.cfd.backT';
    const seg = (v, key) => `<button type="button" class="dcCfdSg" data-act="dcCfdSrc" data-v="${v}" aria-pressed="${(E.state.dcCfdSrc || 'sensors') === v}">${esc(E.t(key))}</button>`;
    const card = s => {
      const r = c.runs[s], sel = scn === s, line = t(E, 'dc.cfd.runL', { t: nowHm(E), r: r.run, c: num(r.closure, 1) });
      const rows = table(E, c).find(x => x.row === c.runs.row.row).racks.filter(x => !x.k.stale && x.base);
      const worstB = Math.max(...rows.map(x => x.base.top)), worstS = Math.max(...rows.map(x => c.scn[x.k.id])), mean = rows.reduce((a, x) => a + c.scn[x.k.id] - x.base.top, 0) / rows.length;
      const third = s === 'base' ? t(E, 'dc.cfd.baseOf', { r: c.runs.row.row }) : t(E, 'dc.cfd.against', { r: c.runs.row.row, w: sgn(worstS - worstB), m: sgn(mean) });
      return `<div class="dcCfdScW"><button type="button" class="dcCfdSc" data-act="dcCfdScn" data-v="${s}" aria-pressed="${sel}"><b>${esc(label(E, c, s))}</b><span>${esc(iso(E, line))}</span><span>${esc(iso(E, third))}</span></button>${info(E, [t(E, 'dc.cfd.cardI', { t: nowHm(E) })], 'dc-cfd-' + s)}</div>`;
    };
    const scenarios = `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(t(E, 'dc.cfd.scnT', { hall }))}</span>${info(E, [E.t('dc.cfd.scnI')], 'dc-cfd-scn')}</div>
      <p class="dcCfdVer"><span>${esc(E.t('dc.cfd.ver'))}</span><b class="dcCfdChip">${esc(c.model)}</b>${info(E, [E.t('dc.cfd.verI')], 'dc-cfd-ver')}</p>
      <p class="dcMeta">${esc(E.t('dc.cfd.coarse'))}</p>
      <p class="dcMeta">${esc(t(E, 'dc.cfd.units', { v: c.model, n: c.units }))}${info(E, [E.t('dc.cfd.unitsI')], 'dc-cfd-units')}</p>
      <div class="dcCfdScs">${card('base')}${card('row')}</div><p class="dcMeta">${esc(E.t('dc.cfd.off'))}</p></div>`;
    const pic = (kind, key) => `<button type="button" class="dcCfdTile" data-act="dcCfdPic" data-v="${kind}" title="${esc(E.t('dc.cfd.big'))}">${picture(E, c, kind)}<span>${esc(E.t(key))}</span></button>`;
    const pictures = `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.cfd.picT'))}</span>${info(E, [E.t('dc.cfd.picI')], 'dc-cfd-pic')}</div>
      <div class="dcCfdTiles">${pic('plane', 'dc.cfd.plane')}${pic('env', 'dc.cfd.env')}</div>${scaleBar(E)}</div>`;
    const rid = table(E, c).some(r => r.row === E.state.dcCfdRow) ? E.state.dcCfdRow : c.runs.row.row, rowData = table(E, c).find(x => x.row === rid);
    const tbl = `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(t(E, 'dc.cfd.tblT', { r: rid, hall }))}</span>${info(E, [E.t('dc.cfd.tblI')], 'dc-cfd-tbl')}</div>
      <div class="dcChips">${table(E, c).map(r => `<button type="button" class="dcChip" data-act="dcCfdRow" data-v="${r.row}" aria-pressed="${r.row === rid}">${esc(t(E, 'dc.cfd.row', { r: r.row }))}</button>`).join('')}</div>
      <div class="dcCfdWrap"><table class="dcCfdT"><thead><tr><th>${esc(E.t('dc.cfd.cRack'))}</th><th>${esc(E.t('dc.cfd.cMeas'))}</th><th>${esc(E.t('dc.cfd.cTop'))}</th><th>${esc(E.t('dc.cfd.cBot'))}</th><th>${esc(E.t('dc.cfd.cDiff'))}</th></tr></thead><tbody>
      ${rowData.racks.map(x => { const d = x.m ? x.m.top - x.k.inletC : null;
        return `<tr><td><button type="button" class="dcBack" data-act="dcCfdRack" data-v="${esc(x.k.id)}" dir="ltr">${esc(x.k.id.slice(-3))}</button></td><td dir="ltr">${x.k.stale ? '--' : esc(num(x.k.inletC, 1))}</td>
          <td dir="ltr">${x.m ? esc(num(x.m.top, 1)) : '--'}</td><td dir="ltr">${x.m ? esc(num(x.m.bot, 1)) : '--'}</td><td dir="ltr"${d != null && Math.abs(d) > c.withinK ? ' class="dcCfdBig"' : ''}>${d == null || x.k.stale ? '--' : esc(sgn(d))}</td></tr>`; }).join('')}</tbody></table></div></div>`;
    const planeCard = `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.cfd.planeT'))}</span></div>
      <button type="button" class="dcCfdTile dcCfdWide" data-act="dcCfdPic" data-v="plane" title="${esc(E.t('dc.cfd.big'))}">${picture(E, c, 'plane')}</button></div>`;
    const all = diffs(E, c), within = all.filter(x => Math.abs(x.d) <= c.withinK).length, over = all.length - within, open = !!E.state.dcCfdVs;
    const vs = `<div class="alcard dcCard"><button type="button" class="dcLegH dcCfdVs" data-act="dcCfdVs" aria-expanded="${open}"><span><b>${esc(E.t('dc.cfd.vs'))}</b><em>${esc(t(E, 'dc.cfd.over', { n: over, k: c.withinK, t: nowHm(E) }))}</em></span><i aria-hidden="true"></i></button>
      ${open ? `<p class="dcMeta">${esc(t(E, 'dc.cfd.vsI', { p: Math.round(c.calibratedShare * 100), k: c.withinK, a: within, b: all.length }))}</p><div class="dcCfdVl">${all.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).filter(x => Math.abs(x.d) > c.withinK)
        .map(x => `<button type="button" class="dcHotRow" data-act="dcCfdRack" data-v="${esc(x.id)}"><span dir="ltr">${esc(x.id)}</span><b dir="ltr">${esc(sgn(x.d))} K</b></button>`).join('')}</div>` : ''}</div>`;
    const big = E.state.dcCfdPic ? `<div class="dcCfdBigBox" role="dialog" aria-label="${esc(E.t(E.state.dcCfdPic === 'plane' ? 'dc.cfd.planeT' : 'dc.cfd.env'))}"><div class="dcH"><span class="alcardt">${esc(E.t(E.state.dcCfdPic === 'plane' ? 'dc.cfd.planeT' : 'dc.cfd.env'))}</span>
      <button type="button" class="btnG btnSm" data-act="dcCfdPic" data-v="">${esc(E.t('dc.cfd.close'))}</button></div>${picture(E, c, E.state.dcCfdPic)}${E.state.dcCfdPic === 'plane' ? scaleBar(E) : `<p class="dcMeta">${esc(E.t('dc.cfd.envC'))}</p>`}</div>` : '';
    return `<div class="dcCfdP"><p class="dcRkBack"><button type="button" class="btnG btnSm dcBackTo" data-act="dcCfdClose"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>${esc(E.t(back))}</button></p>
      <p class="dcCap">${esc(E.t('dc.cfd.colour'))}</p><div class="dcCfdSgs">${seg('sensors', 'dc.cfd.sensors')}${seg('model', 'dc.cfd.model')}</div>
      <p class="dcMeta">${esc(t(E, 'dc.cfd.lead', { hall }))}</p>${scenarios}${pictures}${tbl}${planeCard}${vs}${big}</div>`;
  }
  CF.panel = panel;
  CF.on = E => !!(E.state.dcCfd && cfdOf(E));

  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    /* the panel is the one hall's: pressing the button chooses it */
    dcCfdOpen: () => {
      const E = window.EKO, c = cfdOf(E);
      if(!c) return;
      if(E.state.dcHall !== c.hall) Object.assign(E.state, { dcHall: c.hall, dcRow: null, dcRack: null });
      E.set({ dcCfd: true });
    },
    dcCfdClose: () => window.EKO.set({ dcCfd: false, dcCfdPic: null }),
    dcCfdSrc: el => window.EKO.set({ dcCfdSrc: el.dataset.v }),
    dcCfdScn: el => window.EKO.set({ dcCfdScn: el.dataset.v === 'row' ? 'row' : 'base' }),
    dcCfdRow: el => window.EKO.set({ dcCfdRow: el.dataset.v }),
    dcCfdVs: () => window.EKO.set({ dcCfdVs: !window.EKO.state.dcCfdVs }),
    dcCfdPic: el => window.EKO.set({ dcCfdPic: el.dataset.v || null }),
    /* a rack of the table or the list: Thermal at that rack */
    dcCfdRack: el => {
      const E = window.EKO, c = cfdOf(E), id = el.dataset.v;
      for(const r of thOf(E, c).rows) if(r.racks.some(k => k.id === id)){ E.set({ dcHall: c.hall, dcRow: r.id, dcRack: id, dcCfd: false, dcCfdPic: null }); return; }
    }
  });
  if(window.document && window.document.addEventListener){
    window.document.addEventListener('keydown', ev => { const E = window.EKO;
      if(ev.key === 'Escape' && E && E.state && E.state.dcCfdPic && !ev.defaultPrevented){ ev.preventDefault(); ev.stopPropagation(); E.set({ dcCfdPic: null }); }
    }, { signal: window.EKO_DASHBOARD_LIFETIME || undefined });
  }
})();
