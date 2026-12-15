/* Data Centre plug-in: the dashboard's own Systems, Assets, Maintenance and Security pages on this site's equipment, as in the
   reference. Assets and Maintenance are the shared pages on this site's records; Systems adds the data halls and each group's
   equipment; Security says what the model does not hold. Demo only: in Live these are the shared pages on FIN data. */
(function(){
  'use strict';
  const I = window.EKO_I18N, L = window.EKO_LAYOUTS, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !L || !P || !U || P.WIDGETS.dcSysSummary) return;
  /* the reference's name for the menu entry; a name typed in Dashboard Setup still comes first */
  I.en.modSecurity = 'Security & life safety';
  I.ar.modSecurity = 'الأمن والسلامة';
  const demo = ['demo', 'hybrid'].includes(((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {}).mode) ? window.EKO_DC_DEMO : null;
  const site = window.EKO_DATA && window.EKO_DATA.marsa;
  if(!demo || !site || !site.dataCentre) return;
  const { esc, t, num, info, word, active, openAsset, subOn, worst, raisedMs, hhmm, iso, sameDay, tgDay, tgTime, showBtn, schemBtn, invTarget, invBtn, inModel, hallOf, hallName, PLAN_IC } = U;
  const C = () => window.EKO_C;

  const WORDS = [
    ['halls', 'Data halls', 'قاعات البيانات'],
    ['hallsI', 'Each hall opens on the Thermal page with its racks in the 3D. The figures: the warmest rack inlet now and the hall\'s feeds', 'كل قاعة تفتح في صفحة الحرارة مع خزائنها في العرض ثلاثي الأبعاد. الأرقام: أعلى حرارة دخول خزانة الآن وتغذيات القاعة'],
    ['hallV', 'inlet {c} °C · {f}', 'الدخول {c} °م · {f}'], ['feed.AB', 'A and B', 'A وB'], ['feed.one', '{f} only', '{f} فقط'],
    ['hallTip', 'Open {h} on the Thermal page', 'فتح {h} في صفحة الحرارة'],
    ['chT', 'Chillers {a} of {n} available', 'المبردات {a} من {n} متاحة'],
    ['ch.run', 'Running · {l}%{c}', 'يعمل · {l}٪{c}'], ['ch.leave', ' · leaving {c} °C', ' · الخارج {c} °م'],
    ['ch.stand', 'Standing by', 'في وضع الاستعداد'], ['ch.trip', 'Tripped', 'متوقف بعطل'],
    ['chwT', 'Chilled water', 'المياه المبردة'], ['hdr', 'Supply header', 'مجمع الإمداد'],
    ['hdrI', 'Chilled water supply temperature at the header: a sensor point, not a model element.', 'حرارة إمداد المياه المبردة عند المجمع: نقطة استشعار، وليست عنصرا في النموذج.'],
    ['saT', 'Supply air per hall', 'هواء الإمداد لكل قاعة'], ['sa', '{c} °C · limit {l} °C', '{c} °م · الحد {l} °م'],
    ['saI', 'Each hall\'s supply air against its alarm limit, {l} °C.', 'هواء الإمداد لكل قاعة مقابل حد الإنذار {l} °م.'],
    ['degC', '{c} °C', '{c} °م'],
    ['incT', 'Incomer and transfer switches', 'المدخل ومفاتيح التحويل'], ['of', '{a} of {b} kW', '{a} من {b} ك.و'], ['kw', '{a} kW', '{a} ك.و'],
    ['utilI', 'The utility incomer: the facility load against the contract capacity (demo values).', 'مدخل الشبكة: حمل المنشأة مقابل السعة التعاقدية (قيم عرض).'],
    ['upsT', 'UPS systems', 'أنظمة UPS'], ['ups', '{l} kW · {p}% · battery {m} min', '{l} ك.و · {p}٪ · البطارية {m} دقيقة'],
    ['pduT', 'PDUs', 'وحدات PDU'], ['pdu', '{l} kW · {p}%', '{l} ك.و · {p}٪'], ['pduOff', 'in its window · feed {f}', 'في نافذته · التغذية {f}'],
    ['feedT', 'Hall feeds', 'تغذيات القاعات'], ['feed.two', 'Feeds A and B available', 'التغذيتان A وB متاحتان'], ['feed.alone', 'Feed {f} only', 'التغذية {f} فقط'],
    ['chI', '{r} running, {s} standing by, {o} tripped · supply header {c} °C · the design needs {n} (configured N)', '{r} تعمل، {s} في الاستعداد، {o} مفصولة · مجمع الإمداد {c} °م · يحتاج التصميم إلى {n} (N المضبوط)'],
    ['pumps', 'Chilled water pumps', 'مضخات المياه المبردة'], ['pumpsI', 'The pumps\' power, assumed (demo value); the pumps are not in the model.', 'قدرة المضخات، مفترضة (قيمة عرض)؛ المضخات ليست في النموذج.'],
    ['saI2', 'Set point {s} °C (assumed). One sensor point per hall, not a model element (the CRAH units are not in the 3D model).', 'نقطة الضبط {s} °م (مفترضة). نقطة استشعار واحدة لكل قاعة، ليست عنصرا في النموذج (وحدات CRAH ليست في النموذج).'],
    ['incI', 'Meters (incomer, UPS, PDU) by power monitoring every 60 s; UPS and transfer switch events by notification (assumed). Demo feed.', 'العدادات (المدخل، UPS، PDU) عبر مراقبة الطاقة كل 60 ث؛ أحداث UPS ومفاتيح التحويل بالإشعار (مفترض). تغذية عرض.'],
    ['upsI', 'Four UPS systems, two per hall (assumed equipment)', 'أربعة أنظمة UPS، اثنان لكل قاعة (معدات مفترضة)'],
    ['weakI', '{u}: {a} strings, {m} min at the present load, estimated by EKO; {d} min at design load, below the {min} min site minimum. The battery maker\'s table governs.', '{u}: {a} سلاسل، {m} دقيقة عند الحمل الحالي بتقدير EKO؛ {d} دقيقة عند حمل التصميم، دون الحد الأدنى للموقع {min} دقائق. جدول صانع البطاريات هو الحاكم.'],
    ['sum', '{n} · {s}', '{n} · {s}'], ['allOk', 'all normal', 'الكل طبيعي'], ['s.trip', '{u} tripped', 'فصل {u}'], ['s.hdr', 'supply header {c} °C', 'مجمع الإمداد {c} °م'],
    ['s.sa', '{h} {c} °C, limit {l} °C', '{h} {c} °م، الحد {l} °م'], ['s.util', '{u} {a} of {b} kW', '{u} {a} من {b} ك.و'], ['s.one', '{h} on {f} only', '{h} على {f} فقط'],
    ['menu', 'Actions for {a}', 'إجراءات {a}'], ['chain', 'Power chain', 'سلسلة الطاقة'], ['lost', 'What if {a} is lost (Power chain)', 'ماذا لو فُقد {a} (سلسلة الطاقة)'],
    ['feedTip', 'Show the feeds of {h} here', 'إظهار تغذيات {h} هنا'], ['fed', 'Fed by {u}; PDUs {p}', 'التغذية من {u}؛ وحدات التوزيع {p}'], ['openTh', 'Open in Thermal', 'فتح في الحرارة'], ['close', 'Close', 'إغلاق'],
    ['al.ack', 'Acknowledged in EKO {t}', 'تم الإقرار في EKO {t}'], ['al.ackBy', 'Acknowledged in EKO {t} by {w}', 'تم الإقرار في EKO {t} بواسطة {w}'], ['al.un', 'Not acknowledged in EKO', 'لم يتم الإقرار في EKO'],
    ['who.Shift engineer', 'the shift engineer', 'مهندس الوردية'], ['who.Duty engineer', 'the duty engineer', 'المهندس المناوب'],
    ['al.when', 'started {t} · for {d}', 'بدأ {t} · منذ {d}'], ['al.after1', '1 alarm raised after it, same hall', 'إنذار واحد صدر بعده'], ['al.after', '{n} alarms raised after it, same hall', '{n} إنذارا صدرت بعده'],
    ['al.lim', '{v}, limit {l}', '{v}، الحد {l}'],
    ['noSub', 'Nothing for this page in the Data Centre demo.', 'لا شيء لهذه الصفحة في عرض مركز البيانات.'],
    ['noAl', 'No active alarm', 'لا إنذار نشط'],
    ['sec.cams', 'Cameras', 'الكاميرات'], ['sec.access', 'Access control', 'التحكم في الدخول'], ['sec.fire', 'Fire detection', 'كشف الحريق'], ['sec.evac', 'Evacuation routes', 'مسارات الإخلاء'],
    ['sec.notModel', 'Not in this model', 'ليست في هذا النموذج'], ['sec.evacNo', 'Not drawn: no doors or exits in the model', 'غير مرسومة: لا أبواب ولا مخارج في النموذج'],
    ['sec.notConn', 'Not connected in this demo', 'غير متصل في هذا العرض'], ['sec.slots', 'Integration slots', 'منافذ التكامل'],
    ['sec.slotsI', 'The model has no cameras, card readers, door contacts or fire devices; the site\'s barriers and traffic lights are model elements with no feed in the demo.', 'لا كاميرات ولا قارئات بطاقات ولا ملامسات أبواب ولا أجهزة حريق في النموذج؛ حواجز الموقع وإشارات المرور عناصر في النموذج بلا تغذية في العرض.'],
    ['sec.slotAcc', 'Access control (mantraps, cages)', 'التحكم في الدخول (غرف العبور، الأقفاص)'], ['sec.slotCctv', 'Video management', 'إدارة الفيديو'],
    ['sec.slotFire', 'Fire alarm and air sampling smoke detection', 'إنذار الحريق وكشف الدخان بأخذ عينات الهواء'], ['sec.slotSupp', 'Gas suppression', 'الإطفاء بالغاز'],
    ['evac', 'Needs the architecture model (doors and rooms)', 'تحتاج إلى النموذج المعماري (الأبواب والغرف)'],
    ['evacI', 'The data centre model has the hall shells and their door openings, but no doors, exits or architecture rooms, so no evacuation plan can be drawn.', 'في نموذج مركز البيانات هياكل القاعات وفتحات أبوابها، لكن لا أبواب ولا مخارج ولا غرف معمارية، فلا يمكن رسم خطة إخلاء.']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.sys.' + k] = en; I.ar['dc.sys.' + k] = ar; });
  const w = (E, k, v) => t(E, 'dc.sys.' + k, v);

  /* ---------- the site's records for the shared pages ---------- */
  const card = (kind, labelEn, labelAr, rest) => Object.assign({ kind, labelEn, labelAr, v: '', u: '', capEn: '', capAr: '', tone: 'ok' }, rest);
  const COOL = ['chiller', 'fan', 'header', 'air'], ELEC = ['util', 'ats', 'ups', 'pdu', 'gen'];
  Object.assign(site, demo.upkeep(), {
    alarmHistory: { types: {}, events: [] },
    registerTotal: site.assets.length,
    landing: Object.assign({}, site.landing, { wosSynced: demo.upkeep().pm.open,
      reg: { headEn: site.assets.length + ' assets', headAr: site.assets.length + ' أصلًا' } }),
    systems: Object.assign({}, site.systems, { groups: [
      { id: 'hvac', hue: '#C56A6A', sysKey: ['HVAC'], labelEn: 'Cooling', labelAr: 'التبريد', kinds: COOL, cards: [
        card('stat', 'OVERALL HEALTH', 'الحالة العامة', { u: '%', fig: 'health' }),
        card('stat', 'CHILLERS', 'المبردات', { fig: 'chillers' }),
        card('stat', 'ROOF FANS', 'مراوح السطح', { fig: 'fans', subOnly: true }),
        card('gauge', 'CHILLED WATER SUPPLY', 'إمداد المياه المبردة', { u: '°C', min: 0, max: 15, fig: 'chw', subOnly: true })] },
      { id: 'electrical', hue: '#C2955A', sysKey: ['Electrical'], labelEn: 'Electrical', labelAr: 'الكهرباء', kinds: ELEC, cards: [
        card('stat', 'OVERALL HEALTH', 'الحالة العامة', { u: '%', fig: 'health' }),
        card('stat', 'GENERATORS', 'المولدات', { fig: 'gens' }),
        card('stat', 'UPS SYSTEMS', 'أنظمة UPS', { fig: 'ups', subOnly: true }),
        card('donut', 'DESIGN CAPACITY IN USE', 'السعة التصميمية المستخدمة', { fig: 'cap', subOnly: true })] }] })
  });

  const onAlarm = (E, id) => active(E).filter(a => a.asset === id);
  const ofKind = (E, kinds) => E.data.assets.filter(a => kinds.includes(a.kind));
  const tripped = (E, id) => onAlarm(E, id).some(a => a.kind === 'tripped' || a.kind === 'stopped');
  function chillers(E){
    const list = E.data.dataCentre.schematic.chillers;
    return Object.keys(list).map(id => Object.assign({ id, run: tripped(E, id) ? 'trip' : list[id].loadPct > 0 ? 'run' : 'stand' }, list[id]));
  }
  /* each card's figure, from the records as they are now */
  const FIG = {
    health(E, g, c){
      const all = ofKind(E, g.kinds), bad = all.filter(a => onAlarm(E, a.id).length).length, pct = (all.length - bad) / all.length * 100;
      c.v = pct.toFixed(1); c.tone = pct >= 95 ? 'ok' : pct >= 85 ? 'warn' : 'crit';
      c.capEn = bad ? `${bad} of ${all.length} assets with an alarm` : `All ${all.length} assets without an alarm`;
      c.capAr = bad ? `${bad} من ${all.length} أصول عليها إنذار` : `كل الأصول الـ${all.length} بلا إنذار`;
    },
    chillers(E, g, c){
      const all = chillers(E), n = k => all.filter(x => x.run === k).length, out = n('trip'), spare = (E.data.dataCentre.redundancy.find(r => r.id === 'chillers') || {}).spare;
      c.v = (all.length - out) + ' / ' + all.length; c.tone = out ? 'warn' : 'ok'; c.wash = out ? 'warn' : '';
      c.capEn = `N+${spare} available · ${n('run')} running`; c.capAr = `N+${spare} متاح · ${n('run')} تعمل`;
      c.chipEn = out ? out + ' tripped' : ''; c.chipAr = out ? out + ' مفصول' : '';
    },
    fans(E, g, c){
      const all = ofKind(E, ['fan']), out = all.filter(a => onAlarm(E, a.id).length).length;
      c.v = (all.length - out) + ' / ' + all.length; c.tone = out ? 'warn' : 'ok'; c.wash = out ? 'warn' : '';
      c.capEn = out ? out + ' stopped' : 'All running'; c.capAr = out ? out + ' متوقفة' : 'كلها تعمل';
    },
    chw(E, g, c){
      const x = E.data.dataCentre.schematic.chw;
      c.val = x.supplyC; c.u = E.lang === 'ar' ? '°م' : '°C';
      c.wordEn = `Supply ${x.supplyC} °C, return ${x.returnC} °C`; c.wordAr = `الإمداد ${x.supplyC} °م، الراجع ${x.returnC} °م`;
    },
    gens(E, g, c){
      const r = E.data.dataCentre.redundancy.find(x => x.id === 'generators') || { assets: [] }, out = r.assets.filter(id => onAlarm(E, id).length).length;
      c.v = (r.assets.length - out) + ' / ' + r.assets.length; c.tone = out ? 'warn' : 'ok';
      c.capEn = `N+${r.spare} available · standing by`; c.capAr = `N+${r.spare} متاح · في وضع الاستعداد`;
    },
    ups(E, g, c){
      const all = ofKind(E, ['ups']), out = all.filter(a => tripped(E, a.id)).length, weak = all.some(a => onAlarm(E, a.id).length);
      c.v = (all.length - out) + ' / ' + all.length; c.tone = weak ? 'warn' : 'ok';
      c.capEn = 'A and B feeds available · assumed equipment'; c.capAr = 'التغذيتان A وB متاحتان · معدات مفترضة';
      c.chipEn = weak ? 'Battery watch' : ''; c.chipAr = weak ? 'مراقبة البطارية' : '';
    },
    cap(E, g, c){
      const h = E.data.dataCentre.halls, it = h.reduce((s, x) => s + x.itKw, 0), cap = h.reduce((s, x) => s + x.capKw, 0);
      c.pct = +(it / cap * 100).toFixed(1); c.wordEn = `${num(it)} of ${num(cap)} kW IT`; c.wordAr = `${num(it)} من ${num(cap)} ك.و تقنية معلومات`;
    }
  };
  /* the page's view of the site: the figures of now, and the alarms without the shelved ones */
  function view(E){
    E.data.systems.groups.forEach(g => g.cards.forEach(c => { if(FIG[c.fig]) FIG[c.fig](E, g, c); }));
    const v = Object.create(E);
    Object.defineProperty(v, 'data', { value: Object.assign({}, E.data, { alarms: active(E) }) });
    return v;
  }

  /* ---------- Systems ---------- */
  const DOTS = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="3" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="8" cy="13" r="1.4"/></svg>';
  const LOC = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="4.2"/><circle cx="8" cy="8" r="1.4"/><path d="M8 1v2.8M8 12.2V15M1 8h2.8M12.2 8H15"/></svg>';
  const worstOf = (E, ids) => worst([].concat(...ids.map(id => onAlarm(E, id))));
  const planned = (E, id) => (E.data.dataCentre.work || []).find(x => x.asset === id);
  /* a row's dot is its own alarm's colour, a dashed ring in a maintenance window, and nothing when all is well */
  const toneOf = (E, id) => { const a = worstOf(E, [id]); return a ? a.sev : planned(E, id) ? 'planned' : 'none'; };
  const row = (tone, label, value, below) => `<div class="dcSyR"><span class="dcDot" data-tone="${tone}" aria-hidden="true"></span><span class="dcSyL">${label}</span><b>${esc(value)}</b>${below ? `<span class="dcSyB">${below}</span>` : ''}</div>`;
  /* one piece of equipment: its tag, and the menu of where it can be opened */
  function menu(E, id){
    const key = 'sy:' + id, open = E.state.dcGnMenu === key, lb = esc(w(E, 'menu', { a: id })), chain = /^(UPS|PDU|ATS|UTIL)-/.test(id) && subOn('power');
    const pop = !open ? '' : `<div class="dcSyPop" role="menu"><p class="dcMono" dir="ltr">${esc(id)}</p>${shows(E, id)}<button type="button" class="btnG btnSm" ${openAsset(id)}>${esc(E.t('dc.tg.details'))}</button>${schemBtn(E, id, 'dc.nd.schem')}${chain
      ? `<button type="button" class="btnG btnSm" data-act="goSub" data-mod="datacentre" data-sub="power" data-page="dc-power">${esc(w(E, 'chain'))}</button><button type="button" class="btnG btnSm" data-act="dcApWi" data-v="${esc(id)}">${esc(w(E, 'lost', { a: id }))}</button>` : ''}</div>`;
    return `<span class="dcSyM"><button type="button" class="dcTgMb" data-act="dcGnMenu" data-v="${esc(key)}" aria-haspopup="menu" aria-expanded="${open}" aria-label="${lb}" title="${lb}">${DOTS}</button>${pop}</span>`;
  }
  const shows = (E, id) => showBtn(E, id).replace(/>([^<]+)<\/button>$/, (m, s) => `>${LOC}<span>${s}</span></button>`);
  const tag = (E, id) => `<button type="button" class="dcNcTag" ${openAsset(id)} dir="ltr">${esc(id)}</button>${menu(E, id)}`;
  const link = (E, h, act, tip) => `<button type="button" class="dcSyT" data-act="${act}" data-v="${esc(h.id)}" title="${esc(w(E, tip, { h: word(E, h) }))}">${esc(word(E, h))}</button>`;
  const hallTag = (E, h) => subOn('thermal') ? link(E, h, 'dcHcThermal', 'hallTip') : esc(word(E, h));
  const block = (E, title, rows, tip, key, cls) => `<section class="dcSy${cls || ''}"><div class="dcSyH"><span>${esc(title)}</span>${tip ? info(E, [tip], 'dc-sys-' + key) : ''}</div>${rows.join('')}</section>`;
  /* a group folds: its worst state and one line on it stay in view. It starts open when one of its equipment has an alarm */
  const kept = () => { try{ return JSON.parse(window.localStorage.getItem('eko-dc-sys') || '{}') || {}; }catch(e){ return {}; } };
  function fold(E, o){
    const bad = worstOf(E, o.ids || []), work = !bad && (o.ids || []).some(id => planned(E, id)), was = Object.assign(kept(), E.state.dcSyOpen), open = o.key in was ? !!was[o.key] : !!bad;
    const chip = bad ? `<span class="dcSyTag"><span class="ekPriIc" data-sev="${esc(bad.sev)}" data-ack="0" aria-hidden="true"></span>${esc(E.t('dc.tg.' + (bad.sev === 'critical' ? 'crit' : bad.sev === 'high' ? 'high' : 'med')))}</span>`
      : work ? `<span class="dcSyTag" data-plan="1">${PLAN_IC}${esc(E.t('dc.pc.planned'))}</span>` : '';
    return `<section class="dcSy dcSyG" data-g="${o.key}"><div class="dcSyGh"><button type="button" class="dcSyF" data-act="dcSyFold" data-v="${o.key}" aria-expanded="${open}"><span class="dcSyC" aria-hidden="true">${open ? '▾' : E.lang === 'ar' ? '◂' : '▸'}</span><span class="dcSyW"><b>${esc(o.title)}</b>${chip}</span>
      <span class="dcSyS">${esc(w(E, 'sum', { n: o.rows.length, s: o.sum || w(E, 'allOk') }))}</span></button>${o.tip ? info(E, o.tip, 'dc-sys-' + o.key) : ''}</div>${open ? o.rows.join('') : ''}</section>`;
  }
  const feeds = (E, h) => h.feeds.length > 1 ? w(E, 'feed.AB') : w(E, 'feed.one', { f: h.feeds });
  const hallsOf = E => block(E, w(E, 'halls'), E.data.dataCentre.halls.map(h =>
    row(h.racksAbove || h.feeds.length < 2 ? 'warn' : 'none', hallTag(E, h), w(E, 'hallV', { c: num(h.inletC, 1), f: feeds(E, h) }))), w(E, 'hallsI'), 'halls', ' dcSyHalls');

  function coolingOf(E){
    const dc = E.data.dataCentre, S = dc.schematic, chs = chillers(E), lim = S.chw.limitC, n = k => chs.filter(x => x.run === k).length, out = chs.find(x => x.run === 'trip');
    const air = dc.halls.map(h => ({ h, id: S.supply[h.id], c: (dc.thermal.halls.find(x => x.hall === h.id) || {}).supplyC })), hot = air.filter(x => x.c > lim).sort((a, b) => b.c - a.c)[0], hdr = num(S.chw.supplyC, 1);
    return fold(E, { key: 'ch', title: w(E, 'chT', { a: chs.length - n('trip'), n: chs.length }), ids: chs.map(x => x.id), sum: out && w(E, 's.trip', { u: iso(E, out.id) }),
        tip: [w(E, 'chI', { r: n('run'), s: n('stand'), o: n('trip'), c: hdr, n: S.chw.needs })],
        rows: chs.map(x => row(toneOf(E, x.id), tag(E, x.id), x.run === 'run' ? w(E, 'ch.run', { l: num(x.loadPct), c: x.leavingC == null ? '' : w(E, 'ch.leave', { c: num(x.leavingC, 1) }) }) : w(E, 'ch.' + x.run))) })
      + fold(E, { key: 'plant', title: w(E, 'chwT'), ids: [S.header], sum: w(E, 's.hdr', { c: hdr }), rows: [
        row(toneOf(E, S.header), esc(w(E, 'hdr')) + info(E, [w(E, 'hdrI')], 'dc-sys-hdr'), w(E, 'degC', { c: hdr })),
        row('none', esc(w(E, 'pumps')) + info(E, [w(E, 'pumpsI')], 'dc-sys-pump'), w(E, 'kw', { a: num(S.chw.pumpsKw) }))] })
      + fold(E, { key: 'sa', title: w(E, 'saT'), ids: air.map(x => x.id), sum: hot && w(E, 's.sa', { h: word(E, hot.h), c: num(hot.c, 1), l: lim }), tip: [w(E, 'saI', { l: lim }), w(E, 'saI2', { s: S.chw.setC })],
        rows: air.map(x => row(toneOf(E, x.id), hallTag(E, x.h), w(E, 'sa', { c: num(x.c, 1), l: lim }))) });
  }
  function powerOf(E){
    const dc = E.data.dataCentre, P0 = dc.power, of = type => P0.nodes.filter(n => n.type === type), hall = id => dc.halls.find(h => h.id === id), ids = list => list.map(n => n.id);
    const S = dc.schematic.ups, pdus = of('pdu').slice().sort((a, b) => dc.halls.indexOf(hall(a.hall)) - dc.halls.indexOf(hall(b.hall)) || (a.feed < b.feed ? -1 : 1)), upss = of('ups').slice().sort((a, b) => a.id < b.id ? -1 : 1);
    const feedsUps = u => (P0.links || []).filter(l => l[0] === u.id).map(l => pdus.find(p => p.id === l[1])).filter(Boolean);
    const fedBy = (h, list) => list.filter(n => n.type === 'pdu' ? n.hall === h.id : feedsUps(n).some(p => p.hall === h.id));
    const serves = list => [...new Set(list)].map(id => hall(id)).filter(Boolean).map(h => link(E, h, 'dcSyHall', 'feedTip')).join('<span aria-hidden="true">·</span>');
    const weak = u => S.designMin[u.id] ? info(E, [w(E, 'weakI', { u: iso(E, u.id), a: word(E, onAlarm(E, u.id)[0] || {}, 'value') || S.strings, m: num(u.batteryMin), d: S.designMin[u.id], min: S.minMin })], 'dc-sys-' + u.id) : '';
    const inc = of('util').concat(of('ats'), of('board')), util = of('util')[0], bad = upss.find(u => onAlarm(E, u.id).length), win = pdus.find(p => planned(E, p.id)), one = dc.halls.find(h => h.feeds.length < 2), sel = hall(E.state.dcSyHall), list = a => ids(a).map(id => iso(E, id)).join(E.lang === 'ar' ? '، ' : ', ');
    const card = !sel ? '' : `<section class="dcSy dcSyFh" aria-label="${esc(word(E, sel))}"><div class="dcSyH"><b>${esc(word(E, sel))}</b><button type="button" class="dcNcX" data-act="dcSyHall" data-v="" aria-label="${esc(w(E, 'close'))}">×</button></div>
      <p>${esc(w(E, 'fed', { u: list(fedBy(sel, upss)), p: list(fedBy(sel, pdus)) }))}</p>${subOn('thermal') ? `<button type="button" class="btnG btnSm" data-act="dcHcThermal" data-v="${esc(sel.id)}">${esc(w(E, 'openTh'))}</button>` : ''}</section>`;
    return card + fold(E, { key: 'inc', title: w(E, 'incT'), ids: ids(inc), tip: [w(E, 'incI')], sum: util && w(E, 's.util', { u: iso(E, util.id), a: num(util.kw), b: num(util.capKw) }),
        rows: inc.map(n => row(toneOf(E, n.id), n.type === 'board' ? `<span class="dcMono" dir="ltr">${esc(n.id)}</span>` : tag(E, n.id) + (n === util ? info(E, [w(E, 'utilI')], 'dc-sys-util') : ''), n === util ? w(E, 'of', { a: num(n.kw), b: num(n.capKw) }) : w(E, 'kw', { a: num(n.type === 'ats' ? n.kwIn : n.kw) }))) })
      + fold(E, { key: 'ups', title: w(E, 'upsT'), ids: ids(upss), tip: [w(E, 'upsI')], sum: bad && iso(E, bad.id) + ' ' + (word(E, onAlarm(E, bad.id)[0], 'short') || ''),
        rows: upss.map(n => row(toneOf(E, n.id), tag(E, n.id) + weak(n), w(E, 'ups', { l: num(n.kw), p: num(n.pct), m: num(n.batteryMin) }), serves(feedsUps(n).map(p => p.hall)))) })
      + fold(E, { key: 'pdu', title: w(E, 'pduT'), ids: ids(pdus), sum: win && iso(E, win.id) + ' ' + iso(E, planned(E, win.id).wo),
        rows: pdus.map(n => row(toneOf(E, n.id), tag(E, n.id), n.kw == null ? w(E, 'pduOff', { f: n.feed }) : w(E, 'pdu', { l: num(n.kw), p: num(n.pct) }), serves([n.hall]))) })
      + fold(E, { key: 'feeds', title: w(E, 'feedT'), sum: one && w(E, 's.one', { h: word(E, one), f: one.feeds }),
        rows: dc.halls.map(h => row(h.feeds.length > 1 ? 'none' : win && win.hall === h.id ? 'planned' : 'warn', link(E, h, 'dcSyHall', 'feedTip'), h.feeds.length > 1 ? w(E, 'feed.two') : w(E, 'feed.alone', { f: h.feeds }))) });
  }
  /* an alarm as the reference's panel shows it: what, since when, acknowledged or not, and where it can be opened */
  const stamp = (E, ms) => sameDay(ms, E.nowMs()) ? tgTime(E, ms) : tgDay(E, ms) + ' ' + iso(E, hhmm(ms));
  const forHow = (E, mins) => mins < 60 ? t(E, 'dc.tg.min', { m: mins }) : mins >= 5760 ? t(E, 'dc.tg.ageD', { n: Math.floor(mins / 1440) }) : mins >= 1440 || !(mins % 60) ? t(E, 'dc.tg.ageH', { n: Math.floor(mins / 60) }) : t(E, 'dc.tg.hour', { h: Math.floor(mins / 60), m: mins % 60 });
  function alarmRow(E, a){
    const hall = E.data.dataCentre.halls.find(h => h.id === hallOf(E, a.asset)), kids = active(E).filter(x => x.causedBy === a.asset).length, target = invTarget(E, a), ms = raisedMs(a), at = a.ack ? a.ack.atMs || Date.parse(a.ack.at) : 0;
    const m = /^(\S+) \/ (\S+) (\S+)$/.exec(word(E, a, 'value') || ''), unit = m && (m[3] === '%' ? '%' : ' ' + m[3]), who = a.ack && a.ack.who;
    const time = a.ack ? (at ? stamp(E, at) : iso(E, a.ack.time || '')) : '';
    const state = !a.ack ? w(E, 'al.un') : who ? w(E, 'al.ackBy', { t: time, w: I.en['dc.sys.who.' + who] ? w(E, 'who.' + who) : who }) : w(E, 'al.ack', { t: time });
    return `<div class="dcSyA" data-sev="${esc(a.sev)}" data-al="${esc(a.id)}" role="listitem"><span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" role="img" aria-label="${esc(E.t('dc.tg.' + (a.sev === 'critical' ? 'crit' : a.sev === 'high' ? 'high' : 'med')))}"></span>
      <div><p><button type="button" class="dcNcTag" ${openAsset(a.asset)} dir="ltr">${esc(a.asset)}</button> ${esc(word(E, a, 'plain'))}</p>
        <p class="dcSyAs"><span data-un="${a.ack ? 0 : 1}">${esc(state)}</span>${m ? ` <span>${esc(w(E, 'al.lim', { v: iso(E, m[1] + unit), l: iso(E, m[2] + unit) }))}</span>` : ''}</p>
        <p class="dcSyAm">${hall ? hallTag(E, hall) + ' · ' : ''}${esc(w(E, 'al.when', { t: stamp(E, ms), d: forHow(E, Math.max(0, Math.floor((E.nowMs() - ms) / 60000))) }))}${kids ? ` · <b>${esc(w(E, kids === 1 ? 'al.after1' : 'al.after', { n: kids }))}</b>` : ''}</p>
        <div class="dcTgActs">${target ? invBtn(E, target, 'btnG') : ''}${shows(E, a.asset)}<button type="button" class="btnG btnSm" ${openAsset(a.asset)}>${esc(E.t('dc.tg.details'))}</button>${schemBtn(E, a.asset, 'dc.nd.schem')}</div></div></div>`;
  }
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcSyFold: el => { const E = window.EKO, k = el.dataset.v, open = el.getAttribute('aria-expanded') !== 'true', now = Object.assign(kept(), E.state.dcSyOpen, { [k]: open });
      try{ window.localStorage.setItem('eko-dc-sys', JSON.stringify(now)); }catch(e){ /* kept for this visit only */ }
      E.set({ dcSyOpen: now }); },
    dcSyHall: el => { const E = window.EKO, id = el.dataset.v; E.set({ dcSyHall: id && id !== E.state.dcSyHall ? id : null }); }
  });

  P.WIDGETS.dcSysSummary = E => {
    const sub = E.state.sub;
    if(sub === 'hvac') return C().summaryShell(E, E.t('sysHvacMech'), coolingOf(E));
    if(sub === 'electrical') return C().summaryShell(E, E.t('sysElectrical'), powerOf(E));
    if(sub) return C().summaryShell(E, E.navName('systems', sub), `<p class="alempty">${esc(w(E, 'noSub'))}</p>`);
    return window.EKO_A.systemsSummary(view(E)).replace('<div class="sysgroups">', hallsOf(E) + '<div class="sysgroups">');
  };
  P.WIDGETS.dcSysPanel = E => {
    if(E.state.dcInv) return P.WIDGETS.dcTriagePanel(E);   /* Investigate, from a rack alarm's menu */
    const groups = E.data.systems.groups.filter(g => !g.hidden), cur = E.data.systems.groups.find(g => g.id === E.state.sub);
    const list = active(E).filter(a => E.state.sub ? cur && E.alarmInGroup(a, cur) : true), name = cur ? word(E, cur, 'label') : '';
    const back = E.state.sub ? `<button class="iconbtn icon26 dirx" data-act="goPage" data-page="systems" aria-label="${esc(E.t('backToMod', { m: E.t('modSystems') }))}">${C().icon('chevL', 13, 2)}</button>` : '';
    const links = E.state.sub ? '' : `<div class="sysrows">${groups.map(g => `<button class="landrow2" data-act="goSub" data-mod="systems" data-sub="${g.id}" data-page="systems"><span class="lr2pad"><span class="grow taS optname">${esc(word(E, g, 'label'))}</span><span class="dirx cT3">${C().icon('chevR', 14)}</span></span></button>`).join('')}</div>`;
    return C().modShell(E, name || E.t('modSystems'), back, '', `<div class="alcard"${C().kpiAttrs('widget.systems.alarms')}><div class="alcardh"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('activeAlarms'))}</span>
      <span class="alcardm">${esc(cur ? E.t('nActiveSys', { n: list.length, sys: name }) : E.t('nActive', { n: list.length }))}</span></div>
      ${list.length ? `<div class="dcSyAl" role="list">${list.map(a => alarmRow(E, a)).join('')}</div>` : `<p class="dcNone">${esc(w(E, 'noAl'))}</p>`}</div>${links}`);
  };

  /* ---------- Security ---------- */
  /* the hospital's Security & life safety demo, as the extended module set shows it */
  const med = window.EKO_DATA.medical;
  if(med && med.security && !site.security){
    site.security = Object.assign(JSON.parse(JSON.stringify(med.security)), { demoCameras: true });
    const plan = (((med.viewer || {}).scene || {}).images || {}).photo;
    if(plan) site.planImage = plan.charAt(0) === '/' ? plan : '/static/dashboard/' + plan.replace(/^\.\//, '');
  }
  const slot = (E, k, state) => row('ring', esc(w(E, 'sec.' + k)), w(E, 'sec.' + state));
  P.WIDGETS.dcSecSummary = E => C().summaryShell(E, E.t('sec.ovT'), `<section class="dcSy">${[['cams', 'notModel'], ['access', 'notModel'], ['fire', 'notModel'], ['evac', 'evacNo']].map(x => slot(E, x[0], x[1])).join('')}</section>`);
  P.WIDGETS.dcSecPanel = E => C().modShell(E, w(E, 'sec.slots'), '', '', block(E, w(E, 'sec.slots'), ['slotAcc', 'slotCctv', 'slotFire', 'slotSupp'].map(k => slot(E, k, 'notConn')), w(E, 'sec.slotsI'), 'slots'));
  P.WIDGETS.dcEvac = E => `<div class="pwarea secpage" data-pg="sec-evac"><div class="opshl" data-tone="nc"><span class="opshld" aria-hidden="true"></span><b>${esc(w(E, 'evac'))}</b></div><p class="tCap">${esc(w(E, 'evacI'))}</p></div>`;

  /* ---------- Maintenance ---------- */
  /* the dashboard's own page on this site's records, laid out as in the reference: the detail in four tabs, each tile with its whole
     caption, ages to the minute, and the work order system by the name this site gives it */
  P.WIDGETS.dcMnt = E => {
    const kit = C(), fmt = kit.fmt, own = Object.create(E);
    /* equal health scores list in the order of their tags, as in the reference */
    Object.defineProperty(own, 'data', { value: Object.assign({}, E.data, { assets: E.data.assets.slice().sort((x, y) => x.id < y.id ? -1 : 1) }) });
    own.fmtAge = h => { const s = h < 48 ? forHow(E, Math.round(h * 60)) : E.fmtAge(h); return E.lang === 'ar' ? '\u2067' + s + '\u2069' : s; };   /* the table's left-to-right cells would turn an Arabic duration round */
    let html;
    kit.fmt = (v, d) => v == null || v === '' || !isFinite(v) ? fmt(v, d) : num(v, d);
    try{ html = window.EKO_MNT.page(own); }finally{ kit.fmt = fmt; }
    html = html.replace(/CMMS/g, 'CAFM');
    const doc = window.document, tp = doc && doc.createElement && doc.createElement('template');
    if(!tp) return html;
    tp.innerHTML = html;
    tp.content.querySelectorAll('.pwhero > .pwtile').forEach(tile => { const ib = tile.querySelector('.ipop[data-ik^="mnt-"]'), cap = tile.querySelector('.ovkcap');
      if(ib && cap){ cap.textContent = ib.dataset.info.split('\n').join(' · '); ib.remove(); } });
    html = tp.innerHTML;
    return window.EKO_FRAME && window.EKO_MODULES !== 'extended' ? window.EKO_FRAME.apply(E, html) : html;
  };

  /* the page ids stay the dashboard's, so the menu and Dashboard Setup do not change; only what they show is the module's */
  const over = (id, summary, panel) => { L[id] = { schemaVersion: 1, pageId: id, archetype: 'categoryLanding', site: 'marsa', askChips: [], widgets: [
    { id: 'summary', type: summary, grid: { x: 0, y: 0, w: 5, h: 12 } },
    { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, timeline: id === 'systems' } },
    { id: 'panel', type: panel, grid: { x: 18, y: 0, w: 6, h: 12 } } ] }; };
  const full = (id, type) => { L[id] = { schemaVersion: 1, pageId: id, archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type, grid: { x: 0, y: 0, w: 24, h: 12 } } ] }; };
  over('systems', 'dcSysSummary', 'dcSysPanel');
  if(site.security) over('sec', 'secSummary', 'secPanel'); else over('sec', 'dcSecSummary', 'dcSecPanel');
  full('sys-data', 'dcDh');
  full('sec-evac', 'dcEvac');
  full('mnt', 'dcMnt');
})();
