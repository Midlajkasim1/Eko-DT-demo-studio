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
    ['picI', 'The pictures are drawn from the finished case after each run: the air paths from the supply faces, the surfaces at 27 and 32 °C, the plane at 1.8 m and one turn around the room. Temperatures are on a fixed 18 to 40 °C scale that is not the alarm palette; air above 40 °C shows as 40 °C.', 'تُرسم الصور من الحالة المنتهية بعد كل تشغيل: مسارات الهواء من أسطح الإمداد، والأسطح عند 27 و32 °م، والمستوى عند 1.8 م، ودورة واحدة حول الغرفة. الحرارة على مقياس ثابت من 18 إلى 40 °م ليس لوحة الإنذار؛ ويظهر الهواء فوق 40 °م كأنه 40 °م.'],
    ['streamlines', 'Air paths', 'مسارات الهواء'],
    ['clip', 'Clip, one turn', 'مقطع، دورة واحدة'],
    ['clipN', 'the clip plays in this view', 'يعمل المقطع في هذه النافذة'],
    ['openV', 'Open {v} large', 'افتح {v} كبيرًا'],
    ['inp', 'Inputs: readings at {t}; run {r}; energy closure {c} %', 'المدخلات: قراءات {t}؛ زمن التشغيل {r}؛ إغلاق الطاقة {c} %'],
    ['solver', 'open source, run on this computer', 'مفتوح المصدر، يعمل على هذا الجهاز'],
    ['cap', 'Modelled, computed on this machine · {s} · model {v} · {a} · {sv} · fixed 18 to 40 °C scale; air above 40 °C shows as 40 °C', 'مُحاكى، محسوب على هذا الجهاز · {s} · النموذج {v} · {a} · {sv} · مقياس ثابت من 18 إلى 40 °م؛ يظهر الهواء فوق 40 °م كأنه 40 °م'],
    ['plane', 'Plane at 1.8 m', 'مستوى 1.8 م'],
    ['env', 'Warm air envelope', 'غلاف الهواء الدافئ'],
    ['planeT', 'Modelled air temperature, 1.8 m', 'حرارة الهواء المُحاكاة، 1.8 م'],
    ['big', 'Open large', 'افتح كبيرًا'],
    ['close', 'Close', 'إغلاق'],
    ['tblT', 'Row {r}, {hall}: measured and modelled inlet, °C', 'الصف {r}، {hall}: الدخول المقيس والمُحاكى، °م'],
    ['tblI', 'Modelled cells are scenario results of the chosen scenario, in plain text and never in an alarm colour. A difference over 3 K is bold. Measured cells are readings from the demo engine.', 'الخلايا المُحاكاة نتائج سيناريو المختار، بنص عادي وبلا لون إنذار. الفرق فوق 3 K بخط عريض. الخلايا المقيسة قراءات من محرك العرض.'],
    ['row', 'Row {r}', 'الصف {r}'],
    ['hl', 'CFD study, {hall}: modelled, not a reading', 'دراسة CFD، {hall}: مُحاكاة، وليست قراءة'],
    ['openT', 'Open in Thermal', 'فتح في الحرارة'],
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

  /* the stored pictures of the two runs (drawn by the solver's render step, copied from the finished case): four per run and the
     plane at 1.8 m, each with a small copy for the tile */
  const PICS = '/static/dashboard/modules/datacentre/cfd/';
  const VIEWS = [['streamlines', 'streamlines.png', 'thumb_streamlines.png', 'dc.cfd.streamlines'], ['iso27', 'iso27.png', 'thumb_iso27.png', 'dc.cfd.env'],
    ['slice18', 'slice18.png', 'thumb_slice18.png', 'dc.cfd.plane'], ['turntable', 'turntable.gif', 'thumb_turntable.png', 'dc.cfd.clip']];
  const SLICE = ['slice', 'slice.png', 'slice.png', 'dc.cfd.planeT'];
  const viewOf = id => id === 'slice' ? SLICE : VIEWS.find(v => v[0] === id) || null;
  const capOf = (E, c, s) => t(E, 'dc.cfd.cap', { s: label(E, c, s), v: c.model, a: t(E, 'dc.cfd.inp', { t: nowHm(E), r: c.runs[s].run, c: num(c.runs[s].closure, 1) }), sv: E.t('dc.cfd.solver') });
  const img = (scn, f) => PICS + scn + '/' + f;

  function panel(E, pg){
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
    const scenarios = `<div class="alcard dcCard"${U.tag('dc.cfd.w.scenarios')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(t(E, 'dc.cfd.scnT', { hall }))}</span>${info(E, [E.t('dc.cfd.scnI')], 'dc-cfd-scn')}</div>
      <p class="dcCfdVer"><span>${esc(E.t('dc.cfd.ver'))}</span><b class="dcCfdChip">${esc(c.model)}</b>${info(E, [E.t('dc.cfd.verI')], 'dc-cfd-ver')}</p>
      <p class="dcMeta">${esc(E.t('dc.cfd.coarse'))}</p>
      <p class="dcMeta">${esc(t(E, 'dc.cfd.units', { v: c.model, n: c.units }))}${info(E, [E.t('dc.cfd.unitsI')], 'dc-cfd-units')}</p>
      <div class="dcCfdScs">${card('base')}${card('row')}</div><p class="dcMeta">${esc(E.t('dc.cfd.off'))}</p></div>`;
    const tile = v => `<button type="button" class="dcCfdTile" data-act="dcCfdPic" data-v="${v[0]}" aria-label="${esc(t(E, 'dc.cfd.openV', { v: E.t(v[3]) }))}"><span class="dcCfdImg"><img src="${img(scn, v[2])}" alt="" loading="lazy">${v[0] === 'turntable' ? '<i class="dcCfdPlay" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M5 3.5v9l7-4.5z"/></svg></i>' : ''}</span><span>${esc(E.t(v[3]))}</span></button>`;
    const pictures = `<div class="alcard dcCard"${U.tag('dc.cfd.w.pictures')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('dc.cfd.picT'))}</span>${info(E, [capOf(E, c, scn), E.t('dc.cfd.picI')], 'dc-cfd-pic')}</div>
      <div class="dcCfdTiles">${VIEWS.map(tile).join('')}</div></div>`;
    const rid = table(E, c).some(r => r.row === E.state.dcCfdRow) ? E.state.dcCfdRow : c.runs.row.row, rowData = table(E, c).find(x => x.row === rid);
    const tbl = `<div class="alcard dcCard"${U.tag('dc.cfd.w.row')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(t(E, 'dc.cfd.tblT', { r: rid, hall }))}</span>${info(E, [E.t('dc.cfd.tblI')], 'dc-cfd-tbl')}</div>
      <div class="dcChips">${table(E, c).map(r => `<button type="button" class="dcChip" data-act="dcCfdRow" data-v="${r.row}" aria-pressed="${r.row === rid}">${esc(t(E, 'dc.cfd.row', { r: r.row }))}</button>`).join('')}</div>
      <div class="dcCfdWrap"><table class="dcCfdT"><thead><tr><th>${esc(E.t('dc.cfd.cRack'))}</th><th>${esc(E.t('dc.cfd.cMeas'))}</th><th>${esc(E.t('dc.cfd.cTop'))}</th><th>${esc(E.t('dc.cfd.cBot'))}</th><th>${esc(E.t('dc.cfd.cDiff'))}</th>${pg ? `<th><span class="dcCduSr">${esc(E.t('dc.cfd.openT'))}</span></th>` : ''}</tr></thead><tbody>
      ${rowData.racks.map(x => { const d = x.m ? x.m.top - x.k.inletC : null;
        return `<tr><td><button type="button" class="dcBack" data-act="dcCfdRack" data-v="${esc(x.k.id)}" dir="ltr">${esc(x.k.id.slice(-3))}</button></td><td dir="ltr"${!x.k.stale && dc.band && x.k.inletC > dc.band.recommendedC[1] ? ' class="dcCfdHot"' : ''}>${x.k.stale ? '--' : esc(num(x.k.inletC, 1))}</td>
          <td dir="ltr">${x.m ? esc(num(x.m.top, 1)) : '--'}</td><td dir="ltr">${x.m ? esc(num(x.m.bot, 1)) : '--'}</td><td dir="ltr"${d != null && Math.abs(d) > c.withinK ? ' class="dcCfdBig"' : ''}>${d == null || x.k.stale ? '--' : esc(sgn(d))}</td>${pg ? `<td><button type="button" class="dcCfdOpen" data-act="dcCfdRack" data-v="${esc(x.k.id)}">${esc(E.t('dc.cfd.openT'))}</button></td>` : ''}</tr>`; }).join('')}</tbody></table></div></div>`;
    const planeCard = `<div class="alcard dcCard"${U.tag('dc.cfd.w.plane')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('dc.cfd.planeT'))}</span>${info(E, [capOf(E, c, scn)], 'dc-cfd-slice')}</div>
      <button type="button" class="dcCfdTile dcCfdWide" data-act="dcCfdPic" data-v="slice" aria-label="${esc(t(E, 'dc.cfd.openV', { v: E.t('dc.cfd.planeT') }))}"><span class="dcCfdImg"><img src="${img(scn, SLICE[1])}" alt="${esc(E.t('dc.cfd.planeT') + ', ' + label(E, c, scn))}" loading="lazy"></span></button></div>`;
    const all = diffs(E, c), within = all.filter(x => Math.abs(x.d) <= c.withinK).length, over = all.length - within, open = !!E.state.dcCfdVs;
    const vs = `<div class="alcard dcCard"${U.tag('dc.cfd.w.vs')}><button type="button" class="dcLegH dcCfdVs" data-act="dcCfdVs" aria-expanded="${open}"><span><b data-dashboard-kpi-label>${esc(E.t('dc.cfd.vs'))}</b><em>${esc(t(E, 'dc.cfd.over', { n: over, k: c.withinK, t: nowHm(E) }))}</em></span><i aria-hidden="true"></i></button>
      ${open ? `<p class="dcMeta">${esc(t(E, 'dc.cfd.vsI', { p: Math.round(c.calibratedShare * 100), k: c.withinK, a: within, b: all.length }))}</p><div class="dcCfdVl">${all.slice().sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).filter(x => Math.abs(x.d) > c.withinK)
        .map(x => `<button type="button" class="dcHotRow" data-act="dcCfdRack" data-v="${esc(x.id)}"><span dir="ltr">${esc(x.id)}</span><b dir="ltr">${esc(sgn(x.d))} K</b></button>`).join('')}</div>` : ''}</div>`;
    const bv = viewOf(E.state.dcCfdPic), clip = bv && bv[0] === 'turntable';
    const big = bv ? `<div class="dcCfdOv" data-act="dcCfdPicBg"><div class="dcCfdOvBox" role="dialog" aria-modal="true" aria-label="${esc(E.t(bv[3]))}"><div class="dcCfdOvH"><h2>${esc(E.t(bv[0] === 'slice18' ? 'dc.cfd.planeT' : bv[3]))}</h2>
      <button type="button" class="btnG btnSm" data-act="dcCfdPic" data-v="" id="dcCfdOvX">${esc(E.t('dc.cfd.close'))}</button></div>
      <div class="dcCfdOvI"><img src="${img(scn, bv[1])}" alt="${esc(E.t(bv[3]) + '. ' + capOf(E, c, scn))}"></div><p class="dcMeta">${esc(capOf(E, c, scn))}${clip ? ' · ' + esc(E.t('dc.cfd.clipN')) : ''}</p></div></div>` : '';
    if(pg) return { scenarios, pictures, tbl, planeCard, vs, big };
    return `<div class="dcCfdP"><p class="dcRkBack"><button type="button" class="btnG btnSm dcBackTo" data-act="dcCfdClose"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>${esc(E.t(back))}</button></p>
      <p class="dcCap">${esc(E.t('dc.cfd.colour'))}</p><div class="dcCfdSgs">${seg('sensors', 'dc.cfd.sensors')}${seg('model', 'dc.cfd.model')}</div>
      <p class="dcMeta">${esc(t(E, 'dc.cfd.lead', { hall }))}</p>${scenarios}${pictures}${tbl}${planeCard}${vs}${big}</div>`;
  }
  CF.panel = panel;
  /* the study as a page of its own (menu entry CFD): the scenarios across the top, the row table beside the folded list of
     disagreements, then the pictures and the plane. The same state keys as the panel, so a choice made in either shows in both */
  P.WIDGETS.dcCfdPg = E => {
    const c = cfdOf(E);
    if(!c) return `<div class="pwarea dcCfdPg" data-pg="dc-cfd"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const p = panel(E, true);
    return `<div class="pwarea dcCfdPg dcCfdP" data-pg="dc-cfd"><div class="alcard dcCard dcCfdHl"><span class="alcardt">${esc(t(E, 'dc.cfd.hl', { hall: hallName(E, c.hall) }))}</span></div>
      ${p.scenarios}<div class="dcCfdTv">${p.tbl}${p.vs}</div>${p.pictures}${p.planeCard}${p.big}</div>`;
  };
  CF.on = E => !!(E.state.dcCfd && cfdOf(E));

  function setPic(v){
    const E = window.EKO, back = E.state.dcCfdPic;
    E.set({ dcCfdPic: v });
    if(window.requestAnimationFrame && window.document) window.requestAnimationFrame(() => { const d = window.document, n = v ? d.getElementById('dcCfdOvX') : back && d.querySelector('.dcCfdTile[data-v="' + back + '"]'); if(n && n.focus) n.focus({ preventScroll: true }); });
  }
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
    /* a picture opens large; Close, Esc or a press outside it returns, and the focus goes back to the tile */
    dcCfdPic: el => setPic(el.dataset.v || null),
    dcCfdPicBg: (el, ev) => { if(ev && ev.target === el) setPic(null); },
    /* a rack of the table or the list: Thermal at that rack */
    dcCfdRack: el => {
      const E = window.EKO, c = cfdOf(E), id = el.dataset.v;
      /* from the CFD page the rack opens on the Thermal page, with the way back to this one */
      if(E.state.pageId === 'dc-cfd'){
        for(const r of thOf(E, c).rows) if(r.racks.some(k => k.id === id)){ Object.assign(E.state, { dcHall: c.hall, dcRow: r.id, dcRack: id, dcRoOpen: null, dcCfd: false, dcCfdPic: null, dcThFrom: 'cfd' }); E.go('dc-thermal', 'datacentre', 'thermal'); return; }
      }
      for(const r of thOf(E, c).rows) if(r.racks.some(k => k.id === id)){ E.set({ dcHall: c.hall, dcRow: r.id, dcRack: id, dcCfd: false, dcCfdPic: null }); return; }
    }
  });
  if(window.document && window.document.addEventListener){
    window.document.addEventListener('keydown', ev => { const E = window.EKO;
      if(ev.key === 'Escape' && E && E.state && E.state.dcCfdPic && !ev.defaultPrevented){ ev.preventDefault(); ev.stopPropagation(); setPic(null); }
    }, { signal: window.EKO_DASHBOARD_LIFETIME || undefined });
  }
})();
