/* Data Centre plug-in: milliseconds from the sequence of events recorder (SER) in the last power event. A switch "Seconds | Milliseconds"
   sits on the Power events ladder and in the What happened panel for that event. Milliseconds shows the recorder's rows (site data,
   `records.ser`, every row assumed for the demo) inline with the ladder's device records, each with its time source, the recorder's
   clock line, and what the 1 ms stamps change: two records in the same second at 1 s now have an order, by the one rule the panel
   uses (an order holds only when the gap is at least both time uncertainties added). EKO imports the recorder's own log with its
   own stamps; it does not poll for milliseconds. Protection acts in the relays, the UPS and the transfer switches, never in EKO.
   Read only to the plant. The state it keeps is `dcMs` on the page state. */
(function(){
  'use strict';
  const I = window.EKO_I18N, U = window.EKO_DC_UI;
  if(!I || !U || window.EKO_DC_SER) return;
  const { esc, word, hhmmss, iso } = U;

  const WORDS = [
    ['sw', 'Time stamps', 'الطوابع الزمنية'],
    ['sec', 'Seconds', 'الثواني'],
    ['ms', 'Milliseconds', 'أجزاء الثانية'],
    ['swTip', 'Seconds: the device records as the EPMS holds them, to 1 s. Milliseconds: the recorder\'s own 1 ms stamps of the same sequence, inline.',
      'الثواني: سجلات الأجهزة كما يحفظها EPMS بدقة ثانية واحدة. أجزاء الثانية: طوابع المسجل نفسه بدقة 1 مللي ثانية للتسلسل نفسه، ضمن الصفوف.'],
    ['chipDev', 'Device clock · 1 s', 'ساعة الجهاز · 1 ث'],
    ['chipDer', 'Switch state, derived', 'حالة المفتاح، مشتقة'],
    ['chipSer', 'Recorder (SER) · 1 ms', 'المسجل (SER) · 1 مللي ث'],
    ['cT', 'Time', 'الوقت'], ['cEv', 'Event', 'الحدث'], ['cDev', 'Device', 'الجهاز'], ['cSrc', 'Time source', 'مصدر الوقت'],
    ['clock', 'Recorder clock: {c} (assumed in this demo)', 'ساعة المسجل: {c} (مفترضة في هذا العرض)'],
    ['clkGps', 'GPS master, IEEE 1588', 'ساعة رئيسية متزامنة مع GPS، IEEE 1588'],
    ['clockNone', 'Recorder clock: not known', 'ساعة المسجل: غير معروفة'],
    ['ordT', 'Ordered by the recorder\'s 1 ms stamps', 'مرتبة بطوابع المسجل بدقة 1 مللي ثانية'],
    ['ordOne', '{a} and {b} read the same second at 1 s ({t}); the recorder puts them {g} ms apart, so their order holds.',
      '{a} و{b} في الثانية نفسها بدقة 1 ث ({t})؛ ويفصل المسجل بينهما {g} مللي ثانية، فيثبت ترتيبهما.'],
    ['ordNone', 'At 1 s no two records of this sequence share a second.', 'بدقة 1 ث لا يشترك سجلان من هذا التسلسل في ثانية واحدة.'],
    ['eqAssumed', 'assumed equipment, its recorder point assumed', 'معدة مفترضة، ونقطتها في المسجل مفترضة'],
    ['uvPick', 'Incomer undervoltage pickup ({n})', 'التقاط انخفاض الجهد في المدخل ({n})'],
    ['uvTrip', 'Incomer undervoltage trip ({n}): utility lost', 'فصل انخفاض الجهد في المدخل ({n}): فقدان الشبكة العامة'],
    ['brkOpen', 'Incomer breaker open ({n})', 'فتح قاطع المدخل ({n})'],
    ['upsInLost', 'UPS input lost', 'فقدان دخل UPS'],
    ['upsBatt', 'UPS on battery', 'UPS على البطارية'],
    ['genStart', 'Engine start signal to the generators', 'إشارة تشغيل المحركات إلى المولدات'],
    ['genReady', 'Generator bus ready: voltage and frequency in range', 'جاهزية قضيب المولدات: الجهد والتردد ضمن المدى'],
    ['atsGen', 'Transfer to the generators', 'التحويل إلى المولدات'],
    ['i1', 'EKO imports the recorder\'s own event log, with the recorder\'s own time stamps (1 ms, from its GPS master clock). It does not poll for milliseconds: the log arrives after the event, as a file or through the EPMS.',
      'يستورد EKO سجل أحداث المسجل نفسه بطوابعه الزمنية الخاصة (1 مللي ثانية من ساعته الرئيسية المتزامنة مع GPS). ولا يستطلع EKO بدقة أجزاء الثانية: يصل السجل بعد الحدث، ملفا أو عبر EPMS.'],
    ['i2', 'Protection acts in the relays, the UPS and the transfer switches, in milliseconds, not in EKO. EKO is read only to the plant.',
      'تعمل الحماية في المرحلات وUPS ومفاتيح التحويل خلال أجزاء من الثانية، لا في EKO. ويقرأ EKO من المحطة فقط.'],
    ['i3', 'Two records are ordered only when their gap is at least both time uncertainties added: device clocks at 1 s cannot order two records in the same second; 1 ms stamps from one clock order them from 2 ms apart.',
      'لا يُرتب سجلان إلا إذا كانت الفجوة بينهما لا تقل عن مجموع عدم اليقين في وقتيهما: ساعات الأجهزة بدقة 1 ث لا ترتب سجلين في الثانية نفسها؛ وطوابع 1 مللي ثانية من ساعة واحدة ترتبهما متى تباعدا 2 مللي ثانية أو أكثر.'],
    ['i4', 'Demo data: the recorder rows and its clock are assumed; the site\'s recorder, its points and its clock source are to be confirmed.',
      'بيانات تجريبية: صفوف المسجل وساعته مفترضة؛ ويُؤكد لاحقا مسجل الموقع ونقاطه ومصدر ساعته.']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.ser.' + k] = en; I.ar['dc.ser.' + k] = ar; });
  /* the What happened panel's words for the recorder's records */
  [['dc.wh.kind.ser', 'recorder record', 'سجل المسجل'],
   ['dc.wh.q.ser', 'recorder time, 1 ms (SER, GPS master, assumed)', 'وقت المسجل، 1 مللي ث (SER، ساعة GPS رئيسية، مفترضة)'],
   ['dc.wh.qs.ser', 'recorder, 1 ms', 'المسجل، 1 مللي ث'],
   ['dc.wh.ev.ser', '{x}', '{x}']].forEach(([k, en, ar]) => { I.en[k] = en; I.ar[k] = ar; });
  const w = (E, k, v) => U.t(E, 'dc.ser.' + k, v);
  const p2 = v => String(v).padStart(2, '0'), p3 = v => String(v).padStart(3, '0');

  const eventOf = E => { const dc = E.data && E.data.dataCentre; return dc && dc.power && (dc.power.events || [])[0] || null; };
  const dataOf = E => { const dc = E.data && E.data.dataCentre; return dc && dc.records && dc.records.ser || null; };
  /* the page has a power event and recorder rows */
  const on = E => !!(E && E.data && eventOf(E) && dataOf(E) && U.subOn('power'));
  const ms = E => on(E) && !!E.state.dcMs;
  const lostAt = E => { const ev = eventOf(E), s = ev.steps.find(x => x.key === 'lost') || ev.steps[0]; return U.evBase(E, ev) + s.at * 1000; };
  /* the recorder's rows at their times: the loss instant plus each row's offset */
  function rows(E){ if(!on(E)) return []; const t0 = lostAt(E);
    return dataOf(E).rows.map((r, i) => Object.assign({}, r, { i, t: t0 + r.dt })); }
  const tms = (E, t) => { const d = new Date(t); return iso(E, hhmmss(t) + '.' + p3(d.getMilliseconds())); };
  const text = (E, r) => w(E, r.k, { n: r.ansi || '' });
  const clockLine = E => { const c = (dataOf(E) || {}).clock || {}; return c.source ? w(E, 'clock', { c: c.source === 'GPS master, IEEE 1588' ? w(E, 'clkGps') : c.source }) : w(E, 'clockNone'); };

  /* the ordering: neighbouring ladder records in the same second whose main recorder stamps are at least 2 ms apart */
  function ordered(E){ const ev = eventOf(E), R = rows(E), t0 = U.evBase(E, ev), out = [];
    for(let i = 0; i + 1 < ev.steps.length; i++){ const a = ev.steps[i], b = ev.steps[i + 1];
      if(Math.floor((t0 + a.at * 1000) / 1000) !== Math.floor((t0 + b.at * 1000) / 1000)) continue;
      const sa = R.find(r => r.step === a.key && r.main), sb = R.find(r => r.step === b.key && r.main); if(!sa || !sb) continue;
      const g = Math.abs(sb.t - sa.t); out.push({ a, b, sa, sb, g, ord: g >= 2 }); }
    return out; }

  const info = E => U.info(E, [w(E, 'i1'), w(E, 'i2'), w(E, 'i3'), w(E, 'i4')], 'dc-ser');
  /* the switch: two buttons, one pressed; the same on the ladder and in the What happened panel */
  function sw(E){ if(!on(E)) return ''; const m = ms(E);
    return `<span class="dcSerSw" role="group" aria-label="${esc(w(E, 'sw'))}" title="${esc(w(E, 'swTip'))}"><span class="dcSerSwL">${esc(w(E, 'sw'))}</span>${[['0', 'sec', !m], ['1', 'ms', m]].map(([v, k, p]) =>
      `<button type="button" class="seg dcSerSeg" data-act="dcMs" data-v="${v}" aria-pressed="${p}" data-on="${p}">${esc(w(E, k))}</button>`).join('')}</span>`; }
  /* the note under the switch in Milliseconds: the clock, what the 1 ms stamps order, the info */
  function note(E){ if(!ms(E)) return ''; const O = ordered(E).filter(o => o.ord);
    const lines = O.length ? O.map(o => w(E, 'ordOne', { a: word(E, o.a), b: word(E, o.b), t: iso(E, hhmmss(U.evBase(E, eventOf(E)) + o.a.at * 1000)), g: o.g })) : [w(E, 'ordNone')];
    return `<div class="dcSerNote"><p class="dcSerClk">${esc(clockLine(E))}${info(E)}</p><p class="dcSerOrd"><b>${esc(w(E, 'ordT'))}</b> · ${lines.map(esc).join(' ')}</p></div>`; }

  /* the ladder in Milliseconds: each device record, then the recorder's rows of its step, each with its time source */
  function ladder(E){ const ev = eventOf(E); if(!ev) return ''; const R = rows(E), t0 = U.evBase(E, ev);
    const devs = s => { const d = (E.lang === 'ar' && s.devicesAr) || s.devices || ''; return d; };
    const chip = (k, cls) => `<span class="dcSerChip" data-k="${cls}">${esc(w(E, k))}</span>`;
    const body = ev.steps.map(s => { const S = R.filter(q => q.step === s.key).sort((a, b) => a.t - b.t), derived = s.key === 'stable';
      const main = `<tr class="dcSerDev"><td class="dcMono">${esc(iso(E, hhmmss(t0 + s.at * 1000)))}</td><th scope="row">${esc(word(E, s))}</th><td class="dcSerD" dir="ltr">${esc(devs(s))}</td><td>${chip(derived ? 'chipDer' : 'chipDev', derived ? 'der' : 'dev')}</td></tr>`;
      return main + S.map(q => `<tr class="dcSerRow"${q.main ? ' data-main="1"' : ''}><td class="dcMono">${esc(tms(E, q.t))}</td><th scope="row">${esc(text(E, q))}${q.assumedEq ? ` <span class="dcSerAs">${esc(w(E, 'eqAssumed'))}</span>` : ''}</th><td class="dcSerD" dir="ltr">${esc((q.devNote ? [q.devNote] : q.dev).join(', '))}</td><td>${chip('chipSer', 'ser')}</td></tr>`).join(''); }).join('');
    return `${note(E)}<div class="dcEvWrap"><table class="dcLadder dcSerT"><thead><tr>${['cT', 'cEv', 'cDev', 'cSrc'].map(k => `<th scope="col">${esc(w(E, k))}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`; }

  /* the What happened panel in Milliseconds: a ladder record takes its step's main recorder stamp; the recorder's other rows are records of
     their own (kind "ser"), shown in the list and the brackets, never a chain's head */
  function store(E, out){ if(!ms(E)) return; const R = rows(E);
    out.forEach(e => { if(!e.step) return; const m = R.find(r => r.step === e.step && r.main); if(!m) return; e.t = m.t; e.q = 'ser'; e.u = 0.001; e.serMain = true; });
    R.filter(r => !r.main).forEach(r => out.push({ id: 'SER-' + (r.i + 1), t: r.t, kind: 'ser', key: 'ser', vars: { x: text(E, r) }, assets: r.dev.slice(), src: 'EPMS', q: 'ser', u: 0.001, ser: r })); }

  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcMs: el => { const E = window.EKO; if(!E || !on(E)) return; const v = el.dataset.v === '1'; if(!!E.state.dcMs === v) return; E.set({ dcMs: v }); }
  });

  window.EKO_DC_SER = { on, ms, rows, ordered, tms, text, sw, note, ladder, store, clockLine };
})();
