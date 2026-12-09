/* Data Centre plug-in: the Schematic's item panel. What the chosen mark is, its state, its own figures, what it depends
   on and what it feeds, and the list of a zone's equipment. Loaded after schematic.js, which draws the marks. Every
   sample name and figure comes from demo-data.js. */
(function(){
  'use strict';
  const I = window.EKO_I18N, SC = window.EKO_DC_SC, U = window.EKO_DC_UI;
  if(!I || !SC || !U || SC.panel) return;
  const { esc, word, num, info, worstFirst, raisedMs, hhmm, hhmmss, hallName, showBtn, whBtn, evBase, gnFacts, gnRun, subOn, NBSP, DAY_MS } = U;
  const { w, facts, says, mark, clock } = SC;

  const WORDS = [
    ['hint', 'Select equipment to see what it depends on and what it feeds.', 'اختر معدة لترى ما تعتمد عليه وما تغذيه.'],
    ['close', 'Close the panel', 'إغلاق اللوحة'],
    ['about', 'About this equipment', 'عن هذه المعدة'],
    ['src', 'Source: {s}', 'المصدر: {s}'],
    ['raised', 'raised {t}', 'بدأ {t}'],
    ['acked', 'acknowledged {t}', 'أُقر {t}'],
    ['unacked', 'not acknowledged', 'غير مُقر'],
    ['since', 'since {t}', 'منذ {t}'],
    ['more', '+{n} more', '+{n} أخرى'],
    ['trD', 'Trace what depends on it', 'تتبع ما يعتمد على هذا'],
    ['trU', 'Trace what it depends on', 'تتبع ما يعتمد عليه هذا'],
    ['noTrace', 'Not in the dependency map: no trace', 'ليس في خريطة الاعتماد: لا تتبع'],
    ['units', 'Units', 'الوحدات'],
    ['dep', 'Depends on', 'يعتمد على'],
    ['feeds', 'Feeds', 'يغذي'],
    ['none', 'Nothing in the dependency map', 'لا شيء في خريطة الاعتماد'],
    ['asmW', 'assumed', 'مفترض'],
    ['asmT', 'Assumed, not from the site drawing', 'مفترض، ليس من مخطط الموقع'],
    ['offTrip', 'This chiller supplies nothing now: tripped', 'هذا المبرد لا يغذي شيئا الآن: مفصول'],
    ['offWin', 'Off in the planned window', 'متوقف ضمن النافذة المخططة'],
    ['openRack', 'Open rack', 'فتح الخزانة'],
    ['zList', '{z} · {n} assets', '{z} · {n} معدات'],
    ['zRoof', 'Roof', 'السطح'],
    ['zNames', 'List the equipment of {z}', 'عرض معدات {z}'],
    ['running', 'Running', 'يعمل'],
    ['online', 'Online', 'متصل'],
    ['on', 'On', 'يعمل'],
    ['onUtil', 'On utility', 'على الشبكة'],
    ['normal', 'Normal', 'طبيعي'],
    ['oneFeed', 'Feed {f} alone (window)', 'على {f} فقط (نافذة)'],
    ['k.util', 'Utility incomer', 'مدخل الشبكة'],
    ['k.ats', 'Transfer switch', 'مفتاح التحويل'],
    ['k.atsM', 'Transfer switch, mechanical board', 'مفتاح التحويل، اللوحة الميكانيكية'],
    ['k.genbus', 'Generator bus, {n} sets in parallel', 'ناقل المولدات، {n} مولدات على التوازي'],
    ['k.gen', 'Standby generator', 'مولد احتياطي'],
    ['k.ups', 'UPS', 'UPS'],
    ['k.pdu', 'PDU, feed {f}', 'وحدة توزيع الطاقة، التغذية {f}'],
    ['k.mech', 'Mechanical board', 'اللوحة الميكانيكية'],
    ['k.chiller', 'Air cooled chiller', 'مبرد يعمل بالهواء'],
    ['k.fan', 'Roof fan', 'مروحة سطح'],
    ['k.sa', 'Supply air point (sensor point, not a model element)', 'نقطة هواء الإمداد (نقطة استشعار، ليست عنصرا في النموذج)'],
    ['k.loop', 'Chilled water headers, site sensor point {id}; each link to a chiller or a hall is assumed', 'مجمعات المياه المبردة، نقطة استشعار الموقع {id}؛ كل رابط إلى مبرد أو قاعة مفترض'],
    ['k.hall', 'Data hall', 'قاعة بيانات'],
    ['k.row', 'Row {r}, {n} racks, dual corded on {a} and {b}', 'الصف {r}، {n} خزانة، بتغذية مزدوجة من {a} و {b}'],
    ['lvGF', 'Ground floor', 'الطابق الأرضي'],
    ['lvRF', 'Roof', 'السطح'],
    ['racksN', '{n} racks', '{n} خزانة'],
    ['ofN', '{a} of {b}', '{a} من {b}'],
    ['pt.load', 'Load', 'الحمل'],
    ['pt.leave', 'Chilled water leaving', 'المياه المبردة الخارجة'],
    ['pt.approach', 'Condenser approach', 'تقارب المكثف'],
    ['pt.limit', 'Limit', 'الحد'],
    ['pt.mode', 'Mode', 'الوضع'],
    ['pt.io', 'Input / output', 'المدخل / المخرج'],
    ['pt.strings', 'Battery strings', 'سلاسل البطاريات'],
    ['pt.auto', 'Autonomy', 'زمن البطارية'],
    ['pt.basis', 'Basis', 'الأساس'],
    ['pt.design', 'Design', 'التصميم'],
    ['pt.position', 'Position', 'الوضع'],
    ['pt.toGen', 'Last transfer to the generators', 'آخر تحويل إلى المولدات'],
    ['pt.toUtil', 'Retransfer to the utility', 'إعادة التحويل إلى الشبكة'],
    ['pt.lost', 'Last utility loss', 'آخر فقدان للشبكة'],
    ['pt.back', 'Utility returned', 'عودة الشبكة'],
    ['pt.redund', 'Redundancy', 'الاحتياطية'],
    ['pt.dry', 'First set dry in', 'أول مولد ينفد وقوده خلال'],
    ['pt.fuel', 'Fuel level', 'مستوى الوقود'],
    ['pt.runH', 'Run hours', 'ساعات التشغيل'],
    ['pt.test', 'Last monthly test', 'آخر اختبار شهري'],
    ['pt.runFrom', 'Last run started', 'بدء آخر تشغيل'],
    ['pt.runTo', 'Last run stopped', 'توقف آخر تشغيل'],
    ['pt.runLoad', 'Load in the last run', 'الحمل في آخر تشغيل'],
    ['pt.chRun', 'Chillers running', 'المبردات العاملة'],
    ['pt.supply', 'Supply air', 'هواء الإمداد'],
    ['pt.worst', 'Worst inlet', 'أسوأ حرارة دخول'],
    ['pt.it', 'IT load', 'حمل تقنية المعلومات'],
    ['pt.racks', 'Racks in use', 'الخزائن المستخدمة'],
    ['v.utility', 'Utility', 'الشبكة'],
    ['v.autoBasis', 'estimated by EKO from present load', 'تقدير EKO من الحمل الحالي'],
    ['v.design', 'at design load {a} strings give {m} min, below the {min} min minimum', '{m} د عند حمل التصميم ({a} سلاسل)، دون الحد الأدنى {min} د'],
    ['v.dAgo', '{n} d ago', 'قبل {n} يوم'],
    ['v.h', '{v} h', '{v} س'],
    ['v.k', '{v} K', '{v} ك'],
    ['v.nPlus', 'N+{n}', 'N+{n}'],
    ['v.lpm', '{v} L/min', '{v} ل/د'],
    ['v.pctKw', '{p} % ({kw})', '{p} ٪ ({kw})'],
    ['v.kwOf', '{a} / {b}', '{a} / {b}'],
    ['note.trip', '{a} feeds nothing now: tripped at {t} (BMS record). The trace shows what it serves when running.', '{a} لا يغذي شيئا الآن: فُصل عند {t} (سجل BMS). يظهر التتبع ما يخدمه أثناء التشغيل.'],
    ['note.loop', '{h} on the same loop (assumed) show no inlet crossing since {t}.', '{h} على الحلقة نفسها (مفترض) لا تظهر تجاوزا لحرارة الدخول منذ {t}.'],
    ['note.loopAll', 'Every hall on the loop shows an inlet crossing since {t}.', 'كل القاعات على الحلقة تظهر تجاوزا لحرارة الدخول منذ {t}.'],
    ['note.win', '{a} feeds nothing now: planned window {f} to {to} ({wo}). The trace shows what it serves outside the window.', '{a} لا يغذي شيئا الآن: نافذة مخططة من {f} إلى {to} ({wo}). يظهر التتبع ما يخدمه خارج النافذة.'],
    ['and', 'and', 'و'],
    ['pod.sec', 'Secondary supply / return', 'الإمداد / العودة الثانوي'],
    ['pod.flow', 'Flow', 'التدفق'],
    ['pod.appr', 'Approach', 'الاقتراب'],
    ['pod.leak', 'Leak state, {id}', 'حالة التسرب، {id}'],
    ['pod.noLeak', 'No leak', 'لا تسرب']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.sc.' + k] = en; I.ar['dc.sc.' + k] = ar; });

  /* a number and its unit never part */
  const nb = s => String(s).replace(/(\d) (?=(%|٪|kW|°C|°م|K|min|h|L|ك|د|س)(?![A-Za-z]))/g, '$1' + NBSP);
  const kwS = (E, v) => w(E, 'kw', { v: num(Math.round(v)) });
  const degS = (E, v) => w(E, 'degC', { v: num(v, 1) });
  const two = n => String(n).padStart(2, '0');

  /* ------------------------------------------------------------- what a mark is */
  const rowOf = (F, id) => F.rows.find(r => r.key === id) || null;
  const hallOf = id => /^hall:/.test(id) ? id.slice(5) : '';
  const fanIds = F => Array.from({ length: F.sc.fans.total }, (_, i) => F.sc.fans.prefix + two(i + 1));
  const genUnit = (F, id) => F.dc.power.gens.units.find(u => u.id === id) || null;
  function kindOf(F, id){
    if(/^z:/.test(id)) return 'zone';
    if(id === 'aipod') return 'aipod';
    if(rowOf(F, id)) return 'row';
    if(hallOf(id)) return 'hall';
    if(id === F.dc.power.gens.id) return 'genbus';
    if(id === F.dc.depends.cooling.loop.id) return 'loop';
    if(id === 'MECH') return 'mech';
    if(genUnit(F, id)) return 'gen';
    if(F.dc.depends.cooling.chillers.includes(id)) return 'chiller';
    if(Object.values(F.sc.supply).includes(id)) return 'sa';
    if(id.startsWith(F.sc.fans.prefix)) return 'fan';
    const n = F.node(id);
    return n.kind === 'board' ? 'atsM' : n.type || null;
  }
  const hallOfSa = (F, id) => Object.keys(F.sc.supply).find(h => F.sc.supply[h] === id) || '';
  /* a mark that has a name in words, not a tag number */
  const named = (F, id) => ['row', 'hall', 'genbus', 'loop', 'mech'].includes(kindOf(F, id));
  function nameOf(E, F, id){
    const k = kindOf(F, id), r = rowOf(F, id);
    if(k === 'row') return w(E, 'rowHall', { r: r.row, h: hallName(E, r.hall) });
    if(k === 'hall') return hallName(E, hallOf(id));
    return k === 'genbus' ? w(E, 'genBus') : k === 'loop' ? w(E, 'loop') : k === 'mech' ? w(E, 'mechBoard') : id;
  }
  const roomName = (E, F, id) => {
    const n = F.node(id), pdu = n.type === 'pdu' ? n : F.dc.power.nodes.find(q => q.type === 'pdu' && F.dc.power.links.some(l => l[0] === id && l[1] === q.id));
    const room = pdu && F.sc.rooms.find(r => r.halls.includes(pdu.hall));
    return room ? word(E, room) : '';
  };
  function zoneOfItem(E, F, id){
    const k = kindOf(F, id);
    if(k === 'ups' || k === 'pdu') return roomName(E, F, id);
    if(k === 'sa') return hallName(E, hallOfSa(F, id));
    if(k === 'fan') return w(E, 'lvRF');
    return ['chiller', 'util', 'ats', 'gen'].includes(k) ? w(E, 'lvGF') : '';
  }
  function kindWords(E, F, id){
    const k = kindOf(F, id), r = rowOf(F, id);
    if(k === 'row') return w(E, 'k.row', { r: r.row, n: r.racks.length, a: (pduFor(F, r.hall, 'A') || {}).id, b: (pduFor(F, r.hall, 'B') || {}).id });
    return w(E, 'k.' + k, { f: F.node(id).feed, n: F.dc.power.gens.total, id: F.sc.header });
  }
  const pduFor = (F, hall, feed) => F.dc.power.nodes.find(n => n.type === 'pdu' && n.hall === hall && n.feed === feed);

  /* ------------------------------------------------------------ alarms and state */
  function idsOf(F, id){
    const k = kindOf(F, id);
    if(k === 'row') return rowOf(F, id).racks.map(r => r.id);
    if(k === 'hall') return F.rowsOf(hallOf(id)).reduce((all, r) => all.concat(r.racks.map(q => q.id)), [F.sc.supply[hallOf(id)]]);
    if(k === 'genbus') return F.dc.power.gens.units.map(u => u.id);
    return [k === 'loop' ? F.sc.header : id];
  }
  const alarmsOf = (F, id) => F.of(idsOf(F, id)).filter(a => a.sev);
  function stateOf(E, F, id){
    const a = alarmsOf(F, id)[0], k = kindOf(F, id);
    if(a) return { pri: a.sev, s: w(E, 'p.' + a.sev) };
    if(F.planned(id)) return { pri: 'planned', s: w(E, 'p.planned') };
    if(k === 'chiller'){
      const c = F.chillers.find(q => q.id === id);
      return c.tripped ? { s: w(E, 'tripped'), off: true } : { s: w(E, c.standby ? 'standby' : 'running') };
    }
    if(k === 'hall'){
      const rec = F.dc.halls.find(h => h.id === hallOf(id));
      if(rec && rec.feeds.length < 2) return { s: w(E, 'oneFeed', { f: rec.feeds }) };
    }
    const key = k === 'ups' ? 'online' : k === 'pdu' ? 'on' : k === 'gen' || k === 'genbus' ? 'standby' : k === 'ats' || k === 'atsM' ? 'onUtil' : k === 'fan' ? 'running' : 'normal';
    return { s: w(E, key) };
  }
  const pill = s => s.pri
    ? `<span class="dcScPill" data-p="${s.pri}"><svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">${mark(s.pri, 0, 0)}</svg>${esc(s.s)}</span>`
    : `<span class="dcScPill">${esc(s.s)}</span>`;
  /* the state line: the worst alarm in a few words, since when, and how many other things are in alarm with it */
  function stateLine(E, F, id){
    const list = alarmsOf(F, id), a = list[0];
    if(!a) return '';
    const row = rowOf(F, id);
    const words = !row && a.inletLimitC ? w(E, 'rackHot', { l: a.inletLimitC }) : says(E, F, a, row).tag;
    const keys = new Set(list.map(q => F.rowOfRack(q.asset) ? 'racks' : q.asset));
    return [words, w(E, 'since', { t: clock(E, raisedMs(a)) })].concat(keys.size > 1 ? [w(E, 'more', { n: keys.size - 1 })] : []).join(' · ');
  }

  /* ----------------------------------------------------------------- its figures */
  const hottest = racks => racks.filter(k => !k.stale).reduce((best, k) => !best || k.inletC > best.inletC ? k : best, null);
  const eventTime = (E, F, key) => {
    const ev = (F.dc.power.events || [])[0], step = ev && ev.steps.find(s => s.key === key);
    return step ? hhmmss(evBase(E, ev) + step.at * 1000) : '';
  };
  function points(E, F, id){
    const k = kindOf(F, id), P = F.dc.power, out = [];
    const add = (key, value, src) => { if(value !== '' && value != null) out.push([w(E, 'pt.' + key), value, src]); };
    if(k === 'chiller'){
      const c = F.chillers.find(q => q.id === id);
      const load = () => add('load', c.loadPct != null ? w(E, 'pct', { v: c.loadPct }) : '', 'BMS');
      const leave = () => add('leave', c.noFlowEn ? word(E, c, 'noFlow') : c.leavingC != null ? degS(E, c.leavingC) : '', 'BMS');
      const approach = () => add('approach', c.approachK != null ? w(E, 'v.k', { v: num(c.approachK, 1) }) : '', 'BMS');
      if(c.limitK){ approach(); add('limit', w(E, 'v.k', { v: c.limitK }), 'BMS'); load(); }
      else if(c.standby){ leave(); load(); approach(); }
      else { load(); leave(); }
    } else if(k === 'ups'){
      const n = F.node(id), u = F.sc.ups, strings = n.strings || [u.strings, u.strings];
      add('mode', word(E, u.mode), 'EPMS');
      add('load', w(E, 'v.pctKw', { p: n.pct, kw: w(E, 'v.kwOf', { a: kwS(E, n.kw), b: kwS(E, u.ratedKw) }) }), 'EPMS');
      add('io', u.inputKw[id] != null ? w(E, 'v.kwOf', { a: kwS(E, u.inputKw[id]), b: kwS(E, n.kw) }) : '', 'EPMS');
      add('strings', w(E, 'ofN', { a: strings[0], b: strings[1] }), 'EPMS');
      add('auto', w(E, 'min', { v: n.batteryMin }), 'EPMS');
      add('basis', w(E, 'v.autoBasis'));
      if(u.designMin[id] != null && u.designMin[id] < u.minMin) add('design', w(E, 'v.design', { a: strings[0], m: num(u.designMin[id], 1), min: u.minMin }));
    } else if(k === 'pdu'){
      const n = F.node(id);
      add('load', w(E, 'v.pctKw', { p: n.pct || 0, kw: kwS(E, n.kw || 0) }), 'EPMS');
    } else if(k === 'ats'){
      add('position', w(E, 'v.utility'), 'EPMS');
      add('toGen', eventTime(E, F, 'transfer'), 'EPMS');
      add('toUtil', eventTime(E, F, 'retransfer'), 'EPMS');
    } else if(k === 'util'){
      add('lost', eventTime(E, F, 'lost'), 'EPMS');
      add('back', eventTime(E, F, 'utilBack'), 'EPMS');
    } else if(k === 'atsM' || k === 'mech'){
      const board = P.nodes.find(n => n.kind === 'board');
      add('load', board && board.kw != null ? kwS(E, board.kw) : '', 'EPMS');
    } else if(k === 'genbus'){
      const G = gnFacts(E, P.gens);
      add('redund', w(E, 'v.nPlus', { n: P.gens.spare }), 'EPMS');
      add('dry', w(E, 'v.h', { v: num(G.hours(G.first), 1) }) + ' · ' + G.first.id, 'EPMS');
    } else if(k === 'gen'){
      const u = genUnit(F, id), R = gnRun(E, P.gens);
      add('fuel', w(E, 'pct', { v: u.fuelPct }), 'EPMS');
      add('runH', w(E, 'v.h', { v: num(u.runH, 1) }), 'EPMS');
      add('test', w(E, 'v.dAgo', { n: Math.floor(u.testAgoH / 24) }), 'CMMS');
      if(R){
        add('runFrom', hhmm(R.from), 'EPMS');
        add('runTo', hhmm(R.to), 'EPMS');
        add('runLoad', w(E, 'v.pctKw', { p: R.pct, kw: kwS(E, R.kw) }), 'EPMS');
      }
    } else if(k === 'loop'){
      const c = F.dc.thermal.chillers, spare = (F.dc.redundancy.find(r => r.id === 'chillers') || {}).spare;
      add('chRun', w(E, 'ofN', { a: c.running, b: c.total }), 'BMS');
      add('redund', spare != null ? w(E, 'v.nPlus', { n: spare }) : '', 'BMS');
    } else if(k === 'sa'){
      const th = F.dc.thermal.halls.find(h => h.hall === hallOfSa(F, id));
      add('supply', th ? degS(E, th.supplyC) : '', 'BMS');
      add('limit', w(E, 'degC', { v: num(F.dc.thermal.supplyLimitC) }), 'BMS');
    } else if(k === 'row'){
      const r = rowOf(F, id), top = hottest(r.racks);
      add('worst', top ? degS(E, top.inletC) : '', 'DCIM');
      add('it', kwS(E, r.racks.reduce((sum, q) => sum + (q.kw || 0), 0)), 'DCIM');
    } else if(k === 'hall'){
      const h = hallOf(id), rec = F.dc.halls.find(q => q.id === h), th = F.dc.thermal.halls.find(q => q.hall === h);
      const racks = F.rowsOf(h).reduce((all, r) => all.concat(r.racks), []), top = hottest(racks), used = F.sc.racksUsed[h];
      add('it', w(E, 'v.kwOf', { a: kwS(E, rec.itKw), b: kwS(E, rec.capKw) }), 'DCIM');
      add('supply', th ? degS(E, th.supplyC) : '', 'BMS');
      add('worst', top ? degS(E, top.inletC) + ' · ' + top.id : '', 'DCIM');
      add('racks', used != null ? w(E, 'ofN', { a: used, b: racks.length }) : '', 'DCIM');
    }
    return out.slice(0, k === 'ups' ? 7 : 6);
  }

  /* ---------------------------------------------------------- the dependency map */
  /* from, to, whether the link is assumed. The power links are the site's; the cooling ones are all assumed */
  function links(F){
    const P = F.dc.power, c = F.dc.depends.cooling, out = [];
    const board = (P.nodes.find(n => n.kind === 'board') || {}).id;
    const add = (from, to, asm, dom, upOnly) => out.push({ from, to, asm, dom, upOnly });
    P.links.forEach(([from, to]) => add(from, to, to === board || /^hall:/.test(to), 'power'));
    P.gens.units.forEach(u => add(u.id, P.gens.id, false, 'power'));
    if(board) add(board, 'MECH', true, 'power');
    c.chillers.forEach(id => { add('MECH', id, false, 'power'); add(id, c.loop.id, true, 'cool'); });
    c.halls.forEach(h => add(c.loop.id, 'hall:' + h, true, 'cool'));
    Object.values(F.sc.supply).forEach(sa => add(c.loop.id, sa, true, 'cool', true));
    return out;
  }
  /* one step each way. A row takes what its hall takes; a hall also holds its rows */
  function hop(F, id){
    const L = links(F), row = rowOf(F, id), base = row ? 'hall:' + row.hall : id, board = (F.dc.power.nodes.find(n => n.kind === 'board') || {}).id;
    const up = L.filter(l => l.to === base).map(l => ({ id: l.from, link: l }));
    const down = row ? [] : L.filter(l => l.from === id && !l.upOnly).map(l => ({ id: l.to, link: l }))
      .sort((a, b) => (a.id === board ? 1 : 0) - (b.id === board ? 1 : 0));
    if(hallOf(id)) F.rowsOf(hallOf(id)).forEach(r => down.push({ id: r.key, link: null }));
    return { up, down };
  }
  /* why a link carries nothing now */
  function offOf(F, link){
    if(!link) return '';
    if(link.dom === 'power' && F.node(link.from).type === 'pdu' && F.planned(link.from)) return 'offWin';
    if(link.dom === 'cool' && F.chillers.some(c => c.id === link.from && c.tripped)) return 'offTrip';
    return '';
  }
  function itemLine(E, F, it){
    const off = offOf(F, it.link);
    return `<li><button type="button" class="dcScIt" data-act="dcScSel" data-v="${esc(it.id)}"><span class="dcScIn${named(F, it.id) ? '' : ' dcMono'}"><bdi>${esc(nameOf(E, F, it.id))}</bdi>${it.link && it.link.asm ? `<small title="${esc(w(E, 'asmT'))}">${esc(w(E, 'asmW'))}</small>` : ''}</span>${pill(stateOf(E, F, it.id))}${off ? `<em>${esc(w(E, off))}</em>` : ''}</button></li>`;
  }
  /* the generator sets of a list are folded into one line */
  function itemList(E, F, items){
    if(!items.length) return `<p class="dcNone">${esc(w(E, 'none'))}</p>`;
    const sets = items.filter(i => genUnit(F, i.id)), rest = items.filter(i => !genUnit(F, i.id)), open = !!E.state.dcScSets, g = F.dc.power.gens;
    const fold = sets.length ? `<li><button type="button" class="dcScFold" data-act="dcScSets" aria-expanded="${open}">${esc(w(E, 'gens', { a: g.ready, b: g.total }) + ' · ' + w(E, 'standby'))}</button>${open ? `<ul class="dcScList">${sets.map(i => itemLine(E, F, i)).join('')}</ul>` : ''}</li>` : '';
    return `<ul class="dcScList">${rest.map(i => itemLine(E, F, i)).join('')}${fold}</ul>`;
  }
  const section = (E, key, items, inner) => `<h4>${esc(w(E, key))} · ${items.length}</h4>${inner}`;

  /* ----------------------------------------------------------------- about it */
  const ackMs = ack => ack.atMs != null ? ack.atMs : Date.parse(ack.at);
  function sourceOf(E, F, id){
    const k = kindOf(F, id), S = F.sc.sources;
    const key = ['chiller', 'fan', 'sa', 'loop'].includes(k) ? 'bms' : k === 'atsM' ? 'atsM' : k === 'gen' || k === 'genbus' ? 'gen' : ['row', 'hall'].includes(k) ? 'dcim' : 'epms';
    return word(E, S[key]);
  }
  const tripOf = (F, id) => F.chillers.some(c => c.id === id && c.tripped) ? F.of([id])[0] : null;
  /* the halls on a tripped chiller's loop that have shown no inlet crossing since it tripped */
  function loopNote(E, F, id){
    const trip = tripOf(F, id);
    if(!trip) return '';
    const t0 = raisedMs(trip), halls = F.dc.depends.cooling.halls;
    const clear = halls.filter(h => !F.of(idsOf(F, 'hall:' + h)).some(a => a.sev && raisedMs(a) >= t0 && (a.inletLimitC || a.asset === F.sc.supply[h])));
    const nm = clear.map(h => hallName(E, h));
    const joined = nm.length < 2 ? nm.join('') : E.lang === 'ar' ? nm.join('، ') : nm.slice(0, -1).join(', ') + ' ' + w(E, 'and') + ' ' + nm[nm.length - 1];
    return clear.length ? w(E, 'note.loop', { h: joined, t: clock(E, t0) }) : w(E, 'note.loopAll', { t: clock(E, t0) });
  }
  /* what the records say about a tripped chiller or an open window. Under a trace the loop's note is on the panel */
  function notes(E, F, id){
    const out = [], trip = tripOf(F, id);
    if(trip){
      out.push(w(E, 'note.trip', { a: id, t: clock(E, raisedMs(trip)) }));
      if(!E.state.dcScTr) out.push(loopNote(E, F, id));
    }
    const win = F.planned(id);
    if(win) out.push(w(E, 'note.win', { a: id, f: clock(E, win.from), to: clock(E, win.to), wo: win.work.wo }));
    return out;
  }
  function about(E, F, id, zone, pts){
    const list = alarmsOf(F, id);
    const alarmLine = a => {
      const ack = a.ack ? w(E, 'acked', { t: Number.isFinite(ackMs(a.ack)) ? clock(E, ackMs(a.ack)) : a.ack.time }) : w(E, 'unacked');
      return w(E, 'p.' + a.sev) + ': ' + word(E, a, 'plain') + (list.length > 1 ? ' (' + a.asset + ')' : '') + ', ' + w(E, 'raised', { t: clock(E, raisedMs(a)) }) + ', ' + ack;
    };
    return [kindWords(E, F, id) + (zone ? ' · ' + zone : ''), w(E, 'src', { s: sourceOf(E, F, id) })]
      .concat(list.slice(0, 4).map(alarmLine), list.length > 4 ? ['+ ' + (list.length - 4)] : [], notes(E, F, id),
        pts.filter(p => p[2]).slice(0, 3).map(p => p[0] + ': ' + p[2]));
  }

  /* ------------------------------------------------------------------ the zones */
  function zoneIds(F, z){
    const P = F.dc.power;
    if(/^h:/.test(z)) return [F.sc.supply[z.slice(2)]].concat(F.rowsOf(z.slice(2)).map(r => r.key));
    if(z === 'roof') return fanIds(F);
    if(/^er\d$/.test(z)){
      const room = F.sc.rooms[Number(z.slice(2)) - 1];
      const pdus = room.halls.reduce((all, h) => all.concat(['A', 'B'].map(f => (pduFor(F, h, f) || {}).id).filter(Boolean)), []);
      const ups = [...new Set(pdus.map(p => (P.links.find(l => l[1] === p) || [])[0]).filter(Boolean))].sort();
      return ups.concat(pdus);
    }
    if(z === 'msb'){
      const ats = P.nodes.filter(n => n.type === 'ats').map(n => n.id), board = P.nodes.find(n => n.kind === 'board');
      return [ats[0], board && board.id, ats[1]].filter(Boolean);
    }
    if(z === 'yard') return P.nodes.filter(n => n.type === 'util').map(n => n.id).concat(P.gens.units.map(u => u.id));
    return z === 'mech' ? ['MECH'].concat(F.dc.depends.cooling.chillers) : [];
  }
  function zoneName(E, F, z){
    if(/^h:/.test(z)) return hallName(E, z.slice(2));
    if(/^er\d$/.test(z)) return word(E, F.sc.rooms[Number(z.slice(2)) - 1]);
    return w(E, z === 'msb' ? 'zMsb' : z === 'yard' ? 'zYard' : z === 'mech' ? 'zMech' : 'zRoof');
  }
  const closeBtn = E => `<button type="button" class="dcScX" data-act="dcScSel" data-v="" aria-label="${esc(w(E, 'close'))}" title="${esc(w(E, 'close'))}"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>`;
  /* a zone's equipment, what is not normal first */
  function zonePanel(E, F, z){
    const ids = zoneIds(F, z);
    const RANK = { critical: 5, high: 4, medium: 3, planned: 2 };
    const rows = ids.map((id, i) => { const s = stateOf(E, F, id); return { id, i, s, r: s.pri ? RANK[s.pri] : s.off ? 1 : 0 }; })
      .sort((a, b) => b.r - a.r || a.i - b.i);
    return `<div class="dcScPh"><p><b>${esc(w(E, 'zList', { z: zoneName(E, F, z), n: ids.length }))}</b></p>${closeBtn(E)}</div>
      <ul class="dcScList">${rows.map(q => `<li><button type="button" class="dcScIt" data-act="dcScSel" data-v="${esc(q.id)}"><span class="dcScIn${named(F, q.id) ? '' : ' dcMono'}"><bdi>${esc(nameOf(E, F, q.id))}</bdi></span>${pill(q.s)}</button></li>`).join('')}</ul>`;
  }

  /* ---------------------------------------------------- the illustrative row */
  const dl = pts => pts.length ? `<dl class="dcScKp">${pts.map(p => `<div><dt>${esc(p[0])}</dt><dd><bdi>${esc(nb(p[1]))}</bdi></dd></div>`).join('')}</dl>` : '';
  function podPanel(E, F){
    const p = F.sc.aipod;
    const pts = p.cdus.map(c => [c.id, w(E, c.duty ? 'duty' : 'cduStandby')]).concat(
      [[w(E, 'pod.sec'), w(E, 'degC', { v: p.supplyC + ' / ' + p.returnC })], [w(E, 'pod.flow'), w(E, 'v.lpm', { v: num(p.flowLpm) })], [w(E, 'pod.appr'), w(E, 'v.k', { v: p.approachK })]],
      p.cdus.map(c => [w(E, 'pod.leak', { id: c.id }), w(E, 'pod.noLeak')]));
    return `<div class="dcScPh"><p><b>${esc(word(E, p))}</b></p>${info(E, p.about.map(a => word(E, a)), 'dc-sc-pod')}${closeBtn(E)}</div>
      <p class="dcScIll">${esc(word(E, p, 'note'))}</p>${dl(pts)}`;
  }

  /* ----------------------------------------------------------------- the item */
  function itemPanel(E, F, id){
    const k = kindOf(F, id), row = rowOf(F, id), hall = hallOf(id);
    const zone = zoneOfItem(E, F, id), pts = points(E, F, id), H = hop(F, id), g = F.dc.power.gens;
    const state = stateOf(E, F, id), line = stateLine(E, F, id);
    const units = k === 'genbus' ? g.units.map(u => ({ id: u.id, link: null })) : null;
    const inMap = !!SC.inMap && SC.inMap(F, id), dir = E.state.dcScTr, loop = inMap && dir ? loopNote(E, F, id) : '';
    const trBtn = (v, key) => `<button type="button" class="btnG btnSm" data-act="dcScTr" data-v="${v}" aria-pressed="${dir === v}">${esc(w(E, key))}</button>`;
    const trace = !inMap ? `<p class="dcNone">${esc(w(E, 'noTrace'))}</p>`
      : `<div class="dcScTr">${trBtn('down', 'trD')}${trBtn('up', 'trU')}</div>${loop ? `<p class="dcScLoop">${esc(loop)}</p>` : ''}${dir ? SC.checkList(E, F, id) : ''}`;
    const acts = [];
    if(!['genbus', 'mech', 'loop'].includes(k)){
      const alarmed = row ? alarmsOf(F, id)[0] : null, mid = row ? row.racks[Math.floor((row.racks.length - 1) / 2)].id : '';
      acts.push(whBtn(E, row ? (alarmed ? alarmed.asset : mid) : hall ? F.sc.supply[hall] : id));
      if(!['ats', 'atsM', 'util'].includes(k)) acts.push(showBtn(E, row ? (alarmed ? alarmed.asset : mid) : hall ? F.sc.supply[hall] : id));
      if(alarmed && subOn('thermal')) acts.push(`<button type="button" class="btnG btnSm" data-act="dcScRack" data-v="${esc(alarmed.asset)}" title="${esc(alarmed.asset)}">${esc(w(E, 'openRack'))}</button>`);
    }
    const sub = row ? w(E, 'racksN', { n: row.racks.length }) : kindWords(E, F, id) + (zone ? ' · ' + zone : '');
    return `<div class="dcScPh"><p><b${named(F, id) ? '' : ' class="dcMono"'}><bdi>${esc(nameOf(E, F, id))}</bdi></b> <span>${esc(sub)}</span></p>${info(E, about(E, F, id, zone, pts), 'dc-sc-pi-' + id)}${closeBtn(E)}</div>
      <div class="dcScSt">${pill(state)}${line ? `<span>${esc(nb(line))}</span>` : ''}</div>
      ${dl(pts)}${trace}
      ${units ? section(E, 'units', units, `<ul class="dcScList">${units.map(i => itemLine(E, F, i)).join('')}</ul>`) : ''}
      ${section(E, 'dep', H.up, itemList(E, F, H.up))}
      ${section(E, 'feeds', H.down, itemList(E, F, H.down))}
      ${acts.length ? `<div class="dcScActs">${acts.join('')}</div>` : ''}`;
  }

  /* the panel beside the drawing: nothing chosen, a zone's list, the illustrative row, or one item */
  SC.panel = (E, F) => {
    const id = E.state.dcScSel, k = id ? kindOf(F, id) : null;
    const inner = !k ? `<p class="dcScHint">${esc(w(E, 'hint'))}</p>` : k === 'zone' ? zonePanel(E, F, id.slice(2)) : k === 'aipod' ? podPanel(E, F) : itemPanel(E, F, id);
    return `<aside class="dcScPanel"${k ? '' : ' data-empty="1"'}>${inner}</aside>`;
  };
  SC.zoneName = zoneName;
  /* what schematic-trace.js walks */
  SC.map = { kindOf, nameOf, rowOf, hallOf, idsOf, links, offOf };

  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcScSets: () => { const E = window.EKO; E.set({ dcScSets: !E.state.dcScSets }); },
    /* the rack's row in Thermal, with the rack's own card open */
    dcScRack: el => {
      const E = window.EKO, id = el.dataset.v, row = facts(E).rowOfRack(id);
      if(!row) return;
      E.state.dcHall = row.hall; E.state.dcRow = row.row;
      E.go('dc-thermal', 'datacentre', 'thermal');
      E.set({ assetSel: id, apTab: 'alarms', apAlarmId: null });
    }
  });
})();
