/* Data Centre plug-in: "Add a data hall". If a hall is added from a template, what does it bring, where does it show, and can the
   site's generators and chillers take it? A three step dialog opened from Capacity (Template, Details, Review). The new hall is a
   demo: it is page state (E.state.dcHall), kept while this page is open and gone on a reload or on "Remove the demo hall". It
   writes nothing to any system and invents no reading: it shows design figures and "no data" until its points report.
   It adds parts to four pages through `window.EKO_DC_AH`: a fifth hall card on the Overview, its row and header line on Capacity,
   the planned feeds above the Power chain drawing, and its source row on Data health. The plant check is arithmetic on the
   design records in demo-data.js (`power.gens`, `capacity`, `addHall`). Loaded after capacity.js. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || window.EKO_DC_AH) return;
  const { esc, num, info, iso, hhmm, tgDay, active, subOn } = U;

  const WORDS = [
    ['add', 'Add a data hall', 'إضافة قاعة بيانات'],
    ['remove', 'Remove the demo hall', 'إزالة القاعة التجريبية'],
    ['rmAsk', 'Remove {n}? It is kept on this page; nothing else changes.', 'إزالة {n}؟ هي محفوظة في هذه الصفحة؛ ولا يتغير شيء آخر.'],
    ['rmGo', 'Remove', 'إزالة'],
    ['rmNo', 'Keep it', 'إبقاؤها'],
    ['dlgT', 'Add a data hall', 'إضافة قاعة بيانات'],
    ['close', 'Close', 'إغلاق'],
    ['step', 'Step {i} of 3', 'الخطوة {i} من 3'],
    ['s1', 'Template', 'القالب'], ['s2', 'Details', 'التفاصيل'], ['s3', 'Review', 'المراجعة'],
    ['tplA', 'Copy of {h}', 'نسخة من {h}'],
    ['tplAL', 'Racks, rows, sensors, alarm rules and layout of {h}', 'خزائن وصفوف ومستشعرات وقواعد إنذار ومخطط {h}'],
    ['tplB', 'Liquid cooled pod template', 'قالب وحدة مبردة بالسائل'],
    ['tplBL', 'From the illustrative AI pod: liquid cooled racks, two CDUs, the row manifold', 'من وحدة الذكاء الاصطناعي التوضيحية: خزائن مبردة بالسائل، ووحدتا CDU، ومشعب الصف'],
    ['illus', 'illustrative', 'توضيحي'],
    ['carries', 'What the template carries', 'ما يحمله القالب'],
    ['cAssets', 'Assets', 'الأصول'],
    ['cAssetsV', '{r} racks in {w} rows, {s} supply air unit, {p} PDUs, {u} UPS', '{r} خزانة في {w} صفوف، و {s} وحدة هواء إمداد، و {p} PDU، و {u} UPS'],
    ['cAssetsB', '{r} racks in 1 row, {c} CDUs, the row manifold, {p} PDUs, {u} UPS', '{r} خزائن في صف واحد، و {c} وحدات CDU، ومشعب الصف، و {p} PDU، و {u} UPS'],
    ['cPts', 'Points per rack', 'النقاط لكل خزانة'],
    ['cPtsV', '{n}: inlet top, mid and bottom, outlet, strips A and B', '{n}: الدخول العلوي والأوسط والسفلي، والخروج، والقضيبان A و B'],
    ['cPtsB', '{n}: the six rack points plus flow, supply and return from the manifold', '{n}: نقاط الخزانة الست مع التدفق والإمداد والعودة من المشعب'],
    ['cRules', 'Alarm rules', 'قواعد الإنذار'],
    ['cTags', 'Tags (proposed)', 'الوسوم (مقترحة)'],
    ['cTagsV', 'rack: equip rack · inlets: point sensor air temp · strips: point sensor elec power', 'الخزانة: equip rack · الدخول: point sensor air temp · القضبان: point sensor elec power'],
    ['cTagsB', 'rack: equip rack · flow: point sensor water flow · CDU: equip (tag to confirm)', 'الخزانة: equip rack · التدفق: point sensor water flow · CDU: equip (الوسم يؤكد لاحقا)'],
    ['cAdds', 'Points it adds', 'النقاط التي يضيفها'],
    ['cAddsV', '{n} points', '{n} نقطة'],
    ['rIn', 'Rack inlet above {v} °C (recommended)', 'دخول الخزانة فوق {v} °م (الموصى به)'],
    ['rAl', 'Rack inlet above {v} °C (allowable)', 'دخول الخزانة فوق {v} °م (المسموح)'],
    ['rSa', 'Supply air above {v} °C', 'هواء الإمداد فوق {v} °م'],
    ['rSt', 'Sensor not reporting', 'مستشعر لا يبلغ'],
    ['rCdu', 'The CDU rules of the Liquid cooling page', 'قواعد CDU في صفحة التبريد السائل'],
    ['fName', 'Name', 'الاسم'],
    ['fKw', 'Design IT load, kW', 'حمل تقنية المعلومات التصميمي، ك.و'],
    ['fFeeds', 'Feeds', 'التغذيات'],
    ['fFeedsV', '{a} and {b}, new, planned', '{a} و {b}، جديدة، مخططة'],
    ['fCool', 'Cooling', 'التبريد'],
    ['coolChw', 'Chilled water loop', 'حلقة المياه المبردة'],
    ['coolCdu', 'CDU (liquid)', 'CDU (سائل)'],
    ['fSrc', 'Data source', 'مصدر البيانات'],
    ['fSrcV', 'FIN instance {f} (new)', 'مثيل FIN باسم {f} (جديد)'],
    ['kwBad', 'Enter a design load from {a} to {b} kW', 'أدخل حملا تصميميا من {a} إلى {b} ك.و'],
    ['nameBad', 'Enter a name', 'أدخل اسما'],
    ['fedInfo', 'In production each hall can have its own FIN instance; EKO shows them in one view. How instances are linked is to be confirmed at design.', 'في التشغيل الفعلي يمكن أن يكون لكل قاعة مثيل FIN خاص بها؛ ويعرضها EKO في عرض واحد. طريقة ربط المثيلات تؤكد عند التصميم.'],
    ['demoInfo', 'Demo: the hall is kept on this page. No reading is invented for it: it shows design figures and "no live data" until its points report.', 'تجريبي: القاعة محفوظة في هذه الصفحة. ولا تختلق لها أي قراءة: تعرض أرقام التصميم و "لا بيانات حية" حتى تبلغ نقاطها.'],
    ['srcCfg', 'Source: site configuration, not a reading (the demo hall is kept on this page).', 'المصدر: إعداد الموقع، وليس قراءة (القاعة التجريبية محفوظة في هذه الصفحة).'],
    ['addI', 'Adds a demo hall from a template and checks what the site plant can carry at design. Nothing is written to any system.', 'تضيف قاعة تجريبية من قالب وتفحص ما تتحمله معدات الموقع عند التصميم. ولا يكتب شيء في أي نظام.'],
    /* the Review */
    ['scen', 'Scenario result', 'نتيجة السيناريو'],
    ['verdict', '{n}, {k} kW design IT, added to the site design: {v}', '{n}، {k} ك.و تقنية معلومات تصميمية، مضافة إلى تصميم الموقع: {v}'],
    ['vOver', '{a} of {b} checks over the limit, {c} not checked', '{a} من {b} فحوصات فوق الحد، و {c} غير مفحوصة'],
    ['vNone', 'none of the {b} checks over the limit, {c} not checked', 'لا فحص من {b} فوق الحد، و {c} غير مفحوصة'],
    ['calc', 'calculated {t}', 'حسب عند {t}'],
    ['finding', 'Finding (not an alarm) · {a} of {b} site plant checks over the limit at design with {n}', 'ملاحظة (ليست إنذارا) · {a} من {b} فحوصات لمعدات الموقع فوق الحد عند التصميم مع {n}'],
    ['scenI1', 'Method: arithmetic on design records, ratings and the present plant states (rule).', 'الطريقة: حساب على سجلات التصميم والتصنيفات وحالات المعدات الحالية (قاعدة).'],
    ['scenI2', 'Inputs: {t}, {k} kW design IT; the design facility to IT ratio, the ratings and the minimums are assumed.', 'المدخلات: {t}، {k} ك.و تقنية معلومات تصميمية؛ ونسبة المنشأة إلى تقنية المعلومات والتصنيفات والحدود الدنيا مفترضة.'],
    ['scenI3', 'What this calculation gives if these inputs hold. No likelihood is attached.', 'ما يعطيه هذا الحساب إذا ثبتت هذه المدخلات. ولا يرتبط به أي احتمال.'],
    ['pT', 'Site plant check', 'فحص معدات الموقع'],
    ['pGen', 'Generators', 'المولدات'], ['pCh', 'Chillers', 'المبردات'], ['pUps', 'New UPS pair', 'زوج UPS الجديد'], ['pUp', 'Upstream path', 'مسار التغذية العلوي'],
    ['stFit', 'Spare at design', 'يوجد احتياطي في التصميم'], ['stNear', 'Near the limit', 'قريب من الحد'], ['stOver', 'Over the limit', 'فوق الحد'], ['stNc', 'Not checked', 'غير مفحوص'],
    ['stLimGen', 'At the limit: no spare set at design', 'عند الحد: لا مولد احتياطي في التصميم'],
    ['stLimCh', 'At the limit: no spare chiller at design', 'عند الحد: لا مبرد احتياطي في التصميم'],
    ['pN', 'N+{s}', 'N+{s}'], ['pShort', '{d} short', 'ينقص {d}'],
    ['alNow', '{l} in alarm now', '{l} في إنذار الآن'],
    ['pGenV', '{n} sets needed at design ({l} kW over {r} kW) of {i} installed, {x}', '{n} مولدات مطلوبة عند التصميم ({l} ك.و على {r} ك.و) من {i} مركبة، {x}'],
    ['pChV', '{n} needed at {c} °C ({h} kW over {k} kW a chiller) of {i} installed, {x}', '{n} مطلوبة عند {c} °م ({h} ك.و على {k} ك.و للمبرد) من {i} مركبة، {x}'],
    ['pUpsV', '{a} and {b}: no rating yet', '{a} و {b}: لا تصنيف بعد'],
    ['pUpV', 'switchboard section and transfer switch for {a} and {b}: to design', 'قسم لوحة التوزيع ومفتاح النقل لـ {a} و {b}: قيد التصميم'],
    ['pNot', 'Not checked here: the utility supply and the fuel autonomy at design.', 'غير مفحوص هنا: إمداد المرافق واستقلالية الوقود عند التصميم.'],
    ['iGen', 'Design facility load with the hall: {d} kW, the site design {g} kW plus {k} kW of new IT times {q} (the site design facility to IT ratio, {g} over {it} kW). Sets needed: that load over {r} kW, one set\'s continuous rating, rounded up. At the limit: as many sets needed as installed. Near the limit: spare below the site\'s design N+{u}. Ratings and the ratio are demo values, assumed.', 'حمل المنشأة التصميمي مع القاعة: {d} ك.و، تصميم الموقع {g} ك.و مضافا إليه {k} ك.و من تقنية المعلومات الجديدة مضروبة في {q} (نسبة حمل المنشأة إلى تقنية المعلومات في التصميم، {g} على {it} ك.و). المولدات المطلوبة: هذا الحمل على {r} ك.و، التصنيف المستمر لمولد واحد، مقربا إلى الأعلى. عند الحد: عدد المولدات المطلوبة يساوي المركبة. قريب من الحد: الاحتياطي دون N+{u} في تصميم الموقع. التصنيفات والنسبة قيم تجريبية مفترضة.'],
    ['iCh', 'Design heat with the hall: about {h0} kW (the site design heat, assumed) plus {k} kW of new IT times {f} (the in-hall fan share). One chiller at the {c} °C design day: {r} kW at {rc} °C less {dp} % a kelvin, {k1} kW. At the limit: as many chillers needed as installed. Near the limit: spare below the site\'s design N+{u}. Ratings are demo values, assumed.', 'الحمل الحراري التصميمي مع القاعة: نحو {h0} ك.و (الحمل الحراري التصميمي للموقع، مفترض) مضافا إليه {k} ك.و من تقنية المعلومات الجديدة مضروبة في {f} (حصة مراوح القاعة). مبرد واحد في يوم التصميم {c} °م: {r} ك.و عند {rc} °م ناقص {dp} % لكل كلفن، {k1} ك.و. عند الحد: عدد المبردات المطلوبة يساوي المركبة. قريب من الحد: الاحتياطي دون N+{u} في تصميم الموقع. التصنيفات قيم تجريبية مفترضة.'],
    ['iChPod', ' For the liquid cooled template the share that goes to liquid is not taken off here (to confirm).', ' في قالب التبريد السائل لا تخصم هنا الحصة التي تذهب إلى السائل (تؤكد لاحقا).'],
    ['iUps', 'No rating exists yet for {a} and {b}, so the new hall\'s design load is not checked against them.', 'لا يوجد تصنيف بعد لـ {a} و {b}، لذلك لا يفحص الحمل التصميمي للقاعة الجديدة مقابلهما.'],
    ['iUp', 'The switchboard section and the transfer switch that would feed {a} and {b} are not designed yet, so their path is not checked.', 'قسم لوحة التوزيع ومفتاح النقل اللذان سيغذيان {a} و {b} لم يصمما بعد، لذلك لا يفحص مسارهما.'],
    ['phT', 'Phased view', 'العرض المرحلي'],
    ['phNow', 'Now', 'الآن'], ['phWith', 'With {n}', 'مع {n}'],
    ['phIt', 'Site design IT', 'تقنية المعلومات التصميمية للموقع'], ['phLoad', 'Design facility load', 'حمل المنشأة التصميمي'],
    ['phStage', 'Stage', 'المرحلة'],
    ['rvT', 'What will appear, and where', 'ما الذي سيظهر، وأين'],
    ['rv1', 'Overview: a fifth hall card, "Commissioning, no live data yet"', 'نظرة عامة: بطاقة قاعة خامسة، "قيد التشغيل التجريبي، لا بيانات حية بعد"'],
    ['rv2', 'Capacity: its row, {k} kW design and 0 kW used; the site design total {t} MW', 'السعة: صفها، {k} ك.و تصميمي و 0 ك.و مستخدم؛ وإجمالي تصميم الموقع {t} م.و'],
    ['rv3', 'Power chain: {a}, {b} and their PDUs, drawn as planned', 'سلسلة الطاقة: {a} و {b} ووحدات PDU التابعة لهما، مرسومة كمخططة'],
    ['rv4', 'Data health: {s} for this hall, {n} points expected, 0 reporting', 'سلامة البيانات: {s} لهذه القاعة، و {n} نقطة متوقعة، ولا نقطة تبلغ'],
    ['rv5', 'Kept on this page for the demo: a reload or "Remove the demo hall" takes it away. Nothing is written to any system.', 'محفوظة في هذه الصفحة للعرض التجريبي: إعادة التحميل أو "إزالة القاعة التجريبية" تزيلها. ولا يكتب شيء في أي نظام.'],
    ['back', 'Back', 'رجوع'], ['next', 'Next', 'التالي'], ['cancel', 'Cancel', 'إلغاء'], ['addGo', 'Add hall (demo)', 'إضافة القاعة (تجريبي)'],
    /* what the hall adds to the other pages */
    ['comm', 'Commissioning, no live data yet', 'قيد التشغيل التجريبي، لا بيانات حية بعد'],
    ['design', '{k} kW design', '{k} ك.و تصميمي'],
    ['noData', 'No data', 'لا بيانات'], ['noDataL', 'no data', 'لا بيانات'],
    ['planned', 'planned', 'مخطط'], ['demoTag', 'demo', 'تجريبي'],
    ['cpLine', 'added from "{t}" on {d}; {f} (new); no live data yet', 'أضيفت من "{t}" في {d}؛ {f} (جديد)؛ لا بيانات حية بعد'],
    ['cpRow', 'commissioning', 'قيد التشغيل التجريبي'],
    ['cpSite', 'Site design with the new hall: {t} MW', 'تصميم الموقع مع القاعة الجديدة: {t} م.و'],
    ['incl', 'includes 1 planned hall', 'يشمل قاعة مخططة واحدة'],
    ['chk', 'Site plant check: {v}', 'فحص معدات الموقع: {v}'],
    ['chkOver', '{a} of {b} over the limit', '{a} من {b} فوق الحد'], ['chkNone', 'none of {b} over the limit', 'لا فحص من {b} فوق الحد'],
    ['pcT', 'Planned: {n} (demo hall)', 'مخطط: {n} (قاعة تجريبية)'],
    ['pcL', 'Planned, drawn dashed: not in service, no readings', 'مخطط، مرسوم بخط متقطع: ليس في الخدمة، بلا قراءات'],
    ['upNote', 'upstream section not designed', 'القسم العلوي لم يصمم بعد'],
    ['dhNew', '{f} (new)', '{f} (جديد)']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.ah.' + k] = en; I.ar['dc.ah.' + k] = ar; });
  const w = (E, k, v) => U.t(E, 'dc.ah.' + k, v);

  /* ---------- the facts ---------- */
  const DC = E => (E && E.data && E.data.dataCentre) || null;
  const on = E => { const d = DC(E); return !!(d && d.addHall && d.capacity && d.power && d.power.gens); };
  const hall = E => on(E) && E.state.dcHall ? E.state.dcHall : null;
  const siteKw = E => (DC(E).halls || []).reduce((s, h) => s + (h.capKw || 0), 0);
  const nameOf = E => { const h = hall(E); return h ? h.name : w(E, 'dlgT'); };
  const tplName = (E, k) => k === 'pod' ? w(E, 'tplB') : w(E, 'tplA', { h: baseName(E) });
  const baseName = E => { const d = DC(E), h = (d.halls || []).find(x => x.id === d.addHall.baseHall); return h ? U.word(E, h) : ''; };
  const sepOf = E => E.lang === 'ar' ? '، ' : ', ';

  /* the points and parts a template brings (HALL-C01, HALL-C02) */
  function tpl(E, k){
    const d = DC(E), A = d.addHall, C = d.capacity, th = ((d.thermal || {}).halls || []).find(q => q.hall === A.baseHall);
    if(k === 'pod'){
      const per = A.podPer, pts = A.podRacks * per + A.podCdus * A.cduPts + A.facilityPts + 2 * A.pduPts + 2 * A.upsPts;
      return { k, racks: A.podRacks, rows: 1, cdus: A.podCdus, per, pts, rules: [w(E, 'rCdu'), w(E, 'rSt')], cool: 'cdu' };
    }
    const racks = C.halls[A.baseHall].used, pts = racks * A.perRack + A.supplyAirPts + 2 * A.pduPts + 2 * A.upsPts;
    return { k: 'h2e', racks, rows: th ? th.rows.length : 0, sa: 1, per: A.perRack, pts, cool: 'chw',
      rules: [w(E, 'rIn', { v: d.band.recommendedC[1] }), w(E, 'rAl', { v: d.band.allowableC }), w(E, 'rSa', { v: num(d.thermal.supplyLimitC) }), w(E, 'rSt')] };
  }

  /* the site plant check at design with the new hall (HALL-C04 to HALL-C06, HALL-C09, HALL-C10, HALL-C13). Over the limit: more is
     needed than installed. At the limit: exactly as many as installed. Near the limit: spare above zero and below the design
     redundancy. Spare at design otherwise. Not checked while a rating is missing. Utility and fuel at design are not checked here. */
  function plant(E, kw, tp){
    const d = DC(E), A = d.addHall, C = d.capacity, G = d.power.gens, sit = siteKw(E) || 4000;
    const gR = G.ratingKw, gD = G.designKw, gI = G.total, gU = (((d.redundancy || []).find(x => x.id === 'generators') || {}).spare) || (gI - Math.ceil(gD / gR)), q = gD / sit;
    const load = gD + kw * q, gNeed = Math.ceil(load / gR - 1e-9), gS = gI - gNeed;
    const ch = C.chillers, fan = C.fanShare, k1 = ch.capKw * (1 - ch.deratePerK * (A.designDayC - ch.ratedAtC)), heat = A.designHeatKw + kw * (1 + fan);
    const cNeed = Math.max(ch.n, Math.ceil(heat / k1 - 1e-9)), cS = ch.installed - cNeed, cU = ch.installed - ch.n;
    const st = (need, inst, s, u) => need > inst ? 'over' : s === 0 && u > 0 ? 'limit' : s < u ? 'near' : 'fit';
    const x = s => s >= 0 ? w(E, 'pN', { s }) : w(E, 'pShort', { d: -s });
    return [
      { k: 'gen', st: st(gNeed, gI, gS, gU), v: w(E, 'pGenV', { n: gNeed, l: num(load), r: num(gR), i: gI, x: x(gS) }),
        i: w(E, 'iGen', { d: num(load), g: num(gD), k: num(kw), q: num(q, 2), it: num(sit), r: num(gR), u: gU }) },
      { k: 'ch', st: st(cNeed, ch.installed, cS, cU), v: w(E, 'pChV', { n: cNeed, c: A.designDayC, h: num(heat), k: num(k1), i: ch.installed, x: x(cS) }),
        i: w(E, 'iCh', { h0: num(A.designHeatKw), k: num(kw), f: num(1 + fan, 2), c: A.designDayC, r: num(ch.capKw), rc: ch.ratedAtC, dp: num(ch.deratePerK * 100, 1), k1: num(k1), u: cU }) + (tp === 'pod' ? w(E, 'iChPod') : '') },
      { k: 'ups', st: 'nc', v: w(E, 'pUpsV', { a: A.ups[0], b: A.ups[1] }), i: w(E, 'iUps', { a: A.ups[0], b: A.ups[1] }) },
      { k: 'up', st: 'nc', v: w(E, 'pUpV', { a: A.ups[0], b: A.ups[1] }), i: w(E, 'iUp', { a: A.ups[0], b: A.ups[1] }) }];
  }
  const tally = rows => ({ over: rows.filter(r => r.st === 'over').length, nc: rows.filter(r => r.st === 'nc').length, n: rows.length });
  const verdictOf = (E, rows) => { const t = tally(rows); return w(E, t.over ? 'vOver' : 'vNone', { a: num(t.over), b: t.n, c: t.nc }); };
  const stWord = (E, r) => w(E, r.st === 'limit' ? (r.k === 'gen' ? 'stLimGen' : 'stLimCh') : { fit: 'stFit', near: 'stNear', over: 'stOver', nc: 'stNc' }[r.st]);

  /* the units of a plant line with an active alarm, named with their priority after the design figures */
  function alNow(E, k){
    const pfx = { gen: 'GEN-', ch: 'CH-' }[k]; if(!pfx) return '';
    const rank = { critical: 3, high: 2, medium: 1 };
    const list = active(E).filter(a => rank[a.sev] && String(a.asset).indexOf(pfx) === 0).sort((a, b) => rank[b.sev] - rank[a.sev]);
    return list.length ? (E.lang === 'ar' ? '؛ ' : '; ') + w(E, 'alNow', { l: list.map(a => iso(E, a.asset) + ' (' + E.t('dc.cp.pri.' + a.sev) + ')').join(sepOf(E)) }) : '';
  }
  const plantHtml = (E, rows) => `<section class="dcAhSec dcAhPl" aria-label="${esc(w(E, 'pT'))}"><h4>${esc(w(E, 'pT'))}</h4><ul class="dcAhPlL">${rows.map(r => `<li data-k="${r.k}" data-st="${r.st}">
      <span class="dcAhPlN">${esc(w(E, { gen: 'pGen', ch: 'pCh', ups: 'pUps', up: 'pUp' }[r.k]))}</span><span class="dcAhPlS"><i class="dcAhMk" aria-hidden="true"></i>${esc(stWord(E, r))}</span>
      <span class="dcAhPlV">${esc(r.v + alNow(E, r.k))}</span>${info(E, [r.i, w(E, 'srcCfg')], 'dc-ah-pl-' + r.k)}</li>`).join('')}</ul><p class="dcMeta">${esc(w(E, 'pNot'))}</p></section>`;

  /* now and with each planned hall: site design IT, design facility load and the check words */
  function phased(E, kw, name, tp){
    const G = DC(E).power.gens, sit = siteKw(E), q = G.designKw / sit, line = (k, tot, load, rows) => `<tr><th scope="row">${esc(k)}</th><td>${esc(iso(E, num(tot) + ' ' + E.t('dc.u.kW')))}</td><td>${esc(iso(E, num(load) + ' ' + E.t('dc.u.kW')))}</td>
      <td>${esc(stWord(E, rows[0]))}</td><td>${esc(stWord(E, rows[1]))}</td></tr>`;
    const heads = [w(E, 'phStage'), w(E, 'phIt'), w(E, 'phLoad'), w(E, 'pGen'), w(E, 'pCh')];
    return `<section class="dcAhSec" data-k="phased"><h4>${esc(w(E, 'phT'))}</h4><div class="dcCpWrap"><table class="dcCpT"><thead><tr>${heads.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>
      ${line(w(E, 'phNow'), sit, G.designKw, plant(E, 0, tp))}${line(w(E, 'phWith', { n: name }), sit + kw, G.designKw + kw * q, plant(E, kw, tp))}</tbody></table></div></section>`;
  }

  /* ---------- the dialog ---------- */
  const st = E => E.state.dcAh || null;
  const stepsBar = (E, i) => `<ol class="dcAhSt" aria-label="${esc(w(E, 'step', { i }))}">${[1, 2, 3].map(n => `<li data-on="${n === i}" data-done="${n < i}"><span>${n}</span>${esc(w(E, 's' + n))}</li>`).join('')}</ol>`;
  function step1(E, d, T){
    const opt = (k, title, line, tag) => `<button type="button" class="dcAhOpt" role="radio" aria-checked="${d.tpl === k}" data-act="dcAhTpl" data-v="${k}"><b>${esc(title)}${tag ? ` <span class="dcAhTag">${esc(tag)}</span>` : ''}</b><span>${esc(line)}</span></button>`;
    const row = (k, v) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`, A = DC(E).addHall, hn = baseName(E);
    return `<div class="dcAhOpts" role="radiogroup" aria-label="${esc(w(E, 's1'))}">${opt('h2e', w(E, 'tplA', { h: hn }), w(E, 'tplAL', { h: hn }))}${opt('pod', w(E, 'tplB'), w(E, 'tplBL'), w(E, 'illus'))}</div>
      <section class="dcAhSec"><h4>${esc(w(E, 'carries'))}</h4><dl class="dcAhKv">${[
        row(w(E, 'cAssets'), T.k === 'pod' ? w(E, 'cAssetsB', { r: T.racks, c: T.cdus, p: 2, u: 2 }) : w(E, 'cAssetsV', { r: T.racks, w: T.rows, s: T.sa, p: 2, u: 2 })),
        row(w(E, 'cPts'), w(E, T.k === 'pod' ? 'cPtsB' : 'cPtsV', { n: T.per })), row(w(E, 'cRules'), T.rules.join(E.lang === 'ar' ? '؛ ' : '; ')),
        row(w(E, 'cTags'), w(E, T.k === 'pod' ? 'cTagsB' : 'cTagsV')), row(w(E, 'cAdds'), w(E, 'cAddsV', { n: num(T.pts) }))].join('')}</dl></section>`;
  }
  function step2(E, d){
    const A = DC(E).addHall, seg = (k, l) => `<button type="button" class="dcAhSeg" role="radio" aria-checked="${d.cool === k}" data-act="dcAhCool" data-v="${k}">${esc(w(E, l))}</button>`;
    return `<div class="dcAhForm"><label class="dcAhF"><span>${esc(w(E, 'fName'))}</span><input type="text" data-f="name" maxlength="40" value="${esc(d.name)}" dir="auto"${d.err === 'nameBad' ? ' aria-invalid="true"' : ''}></label>
      <label class="dcAhF"><span>${esc(w(E, 'fKw'))}</span><input type="text" data-f="kw" inputmode="numeric" value="${esc(String(d.kw))}" dir="ltr"${d.err === 'kwBad' ? ' aria-invalid="true"' : ''}></label>
      <div class="dcAhF"><span>${esc(w(E, 'fFeeds'))}</span><b class="dcAhRo">${esc(w(E, 'fFeedsV', { a: iso(E, A.ups[0]), b: iso(E, A.ups[1]) }))}</b></div>
      <div class="dcAhF"><span id="dcAhCoolL">${esc(w(E, 'fCool'))}</span><div class="dcAhSegs" role="radiogroup" aria-labelledby="dcAhCoolL">${seg('chw', 'coolChw')}${seg('cdu', 'coolCdu')}</div></div>
      <div class="dcAhF"><span>${esc(w(E, 'fSrc'))}</span><b class="dcAhRo">${esc(w(E, 'fSrcV', { f: iso(E, A.fin) }))}</b>${info(E, [w(E, 'fedInfo')], 'dc-ah-fed')}</div>
      ${d.err ? `<p class="dcAhErr" role="alert">${esc(d.err === 'kwBad' ? w(E, 'kwBad', { a: num(A.minKw), b: num(A.maxKw) }) : w(E, 'nameBad'))}</p>` : ''}</div>`;
  }
  /* the Review: a Scenario result, then the checks, the phased view and what will appear where */
  function review(E, h, calcAt, view){
    const A = DC(E).addHall, T = tpl(E, h.tpl), rows = plant(E, h.kw, h.tpl), tl = tally(rows), tot = (siteKw(E) + h.kw) / 1000;
    const lines = [w(E, 'scenI1'), w(E, 'scenI2', { t: tplName(E, h.tpl), k: num(h.kw) }), w(E, 'scenI3')];
    const head = `<div class="dcAhVd"><p class="dcAhVl"><b>${esc(w(E, 'scen'))}</b> · ${esc(w(E, 'verdict', { n: h.name, k: num(h.kw), v: verdictOf(E, rows) }) + ' · ' + w(E, 'calc', { t: iso(E, hhmm(calcAt)) }))}</p>${info(E, lines, 'dc-ah-verdict')}</div>`
      + (tl.over ? `<p class="dcAhFd">${esc(w(E, 'finding', { a: num(tl.over), b: tl.n - tl.nc, n: h.name }))}</p>` : '');
    const where = `<section class="dcAhSec"><h4>${esc(w(E, 'rvT'))}</h4><ul class="dcAhRv"><li><b>${esc(h.name)}</b> · ${esc(tplName(E, h.tpl))} · ${esc(w(E, h.cool === 'cdu' ? 'coolCdu' : 'coolChw'))}</li>
      <li>${esc(w(E, 'rv1'))}</li><li>${esc(w(E, 'rv2', { k: num(h.kw), t: num(tot, 1) }))}</li><li>${esc(w(E, 'rv3', { a: iso(E, A.ups[0]), b: iso(E, A.ups[1]) }))}</li>
      <li>${esc(w(E, 'rv4', { s: w(E, 'dhNew', { f: iso(E, A.fin) }), n: num(T.pts) }))}</li></ul><p class="dcMeta">${esc(w(E, 'rv5'))}</p></section>`;
    return head + plantHtml(E, rows) + phased(E, h.kw, h.name, h.tpl) + (view ? '' : where);
  }
  function dialog(E){
    const d = st(E); if(!d || !on(E)) return '';
    const i = d.step, view = !!d.view, T = tpl(E, d.tpl), cur = view ? hall(E) : d;
    const body = i === 1 ? step1(E, d, T) : i === 2 ? step2(E, d) : review(E, view ? cur : d, view ? cur.calcAt : E.nowMs(), view);
    const acts = view ? `<div class="dcAhActs"><span class="dcAhSp"></span><button type="button" class="btnP btnSm" data-act="dcAhX" data-focus="1">${esc(w(E, 'close'))}</button></div>`
      : `<div class="dcAhActs"><button type="button" class="btnG btnSm" data-act="${i > 1 ? 'dcAhStep' : 'dcAhX'}" data-v="back">${esc(w(E, i > 1 ? 'back' : 'cancel'))}</button><span class="dcAhSp"></span>${i < 3
        ? `<button type="button" class="btnP btnSm" data-act="dcAhStep" data-v="next" data-focus="1">${esc(w(E, 'next'))}</button>` : `<button type="button" class="btnP btnSm" data-act="dcAhAdd" data-focus="1">${esc(w(E, 'addGo'))}</button>`}</div>`;
    return `<div class="dcAhOv" role="dialog" aria-modal="true" aria-labelledby="dcAhT" data-step="${i}"><div class="dcAhBox"><header><h3 id="dcAhT">${esc(w(E, 'dlgT'))}</h3>${view ? '' : stepsBar(E, i)}
      <button type="button" class="btnG btnSm dcAhClose" data-act="dcAhX" aria-label="${esc(w(E, 'close'))}">×</button></header><div class="dcAhBody">${body}</div>${acts}</div></div>`;
  }

  /* ---------- the parts the other pages gain ---------- */
  /* Capacity: the button, or the hall's header line with its check and "Remove the demo hall" (asks once) */
  function bar(E){
    if(!on(E)) return '';
    const h = hall(E), tip = info(E, [w(E, 'addI'), w(E, 'fedInfo'), w(E, 'demoInfo'), w(E, 'srcCfg')], 'dc-ah-cap');
    if(!h) return `<button type="button" class="btnG btnSm dcAhAdd" data-act="dcAhOpen">${esc(w(E, 'add'))}</button>${tip}`;
    const A = DC(E).addHall, tl = tally(plant(E, h.kw, h.tpl)), chk = w(E, tl.over ? 'chkOver' : 'chkNone', { a: num(tl.over), b: tl.n - tl.nc });
    const rm = E.state.dcAhRm ? `<span class="dcAhAsk" role="alert"><span>${esc(w(E, 'rmAsk', { n: h.name }))}</span><button type="button" class="btnP btnSm" data-act="dcAhRmGo">${esc(w(E, 'rmGo'))}</button><button type="button" class="btnG btnSm" data-act="dcAhRmNo" data-focus="1">${esc(w(E, 'rmNo'))}</button></span>`
      : `<button type="button" class="btnG btnSm dcAhRm" data-act="dcAhRm">${esc(w(E, 'remove'))}</button>`;
    return `<span class="dcAhLine"><span class="dcAhDot" aria-hidden="true"></span><b>${esc(h.name)}</b> <span class="dcAhTag">${esc(w(E, 'demoTag'))}</span> ${esc(w(E, 'cpLine', { t: tplName(E, h.tpl), d: tgDay(E, h.at), f: iso(E, A.fin) }))} · ${esc(w(E, 'cpSite', { t: num((siteKw(E) + h.kw) / 1000, 1) }))}
      · <button type="button" class="dcAhLink" data-act="dcAhCheck">${esc(w(E, 'chk', { v: chk }))}</button></span>${rm}${tip}`;
  }
  const extraKw = E => { const h = hall(E); return h ? h.kw : 0; };
  const incl = E => hall(E) ? w(E, 'incl') : '';
  function row(E){
    const h = hall(E); if(!h) return '';
    const nd = esc(w(E, 'noDataL')), cell = v => `<td>${esc(v)}</td>`;
    return `<tr class="dcAhRow" data-hall="H3E"><th scope="row">${esc(h.name)} <span class="dcCpCap">${esc(w(E, 'cpRow'))}</span></th>${cell(iso(E, '0 / ' + num(h.kw) + ' (0%)'))}<td>${nd}</td>${cell(iso(E, '0 / ' + num(h.racks)))}<td>${nd}</td><td>${nd}</td><td>${nd}</td><td>${nd}</td></tr>`;
  }
  /* Overview: a fifth hall card; it opens Capacity where that page is on */
  function ovCard(E){
    const h = hall(E); if(!h) return '';
    const tip = info(E, [w(E, 'comm'), w(E, 'fedInfo'), w(E, 'demoInfo'), w(E, 'srcCfg')], 'dc-ah-ov');
    const inner = `<div class="dcHallN"><span class="dcDot" data-tone="neutral" aria-hidden="true"></span><span>${esc(h.name)}</span></div>
      <div class="dcHallV"><b>${esc(w(E, 'noData'))}</b> · ${esc(w(E, 'design', { k: num(h.kw) }))} <span class="dcAhTag">${esc(w(E, 'planned'))}</span></div>
      <div class="dcBar" aria-hidden="true"><i style="inline-size:0%"></i></div><div class="dcHallL">${esc(w(E, 'comm'))}</div>`;
    return `<div class="dcHall dcAhHall" data-hall="H3E">${subOn('capacity')
      ? `<button type="button" class="dcAhHallB" data-act="goSub" data-mod="datacentre" data-sub="capacity" data-page="dc-capacity">${inner}</button>` : inner}${tip}</div>`;
  }
  /* Power chain: both paths to the new hall above the drawing, dashed, with a note on the switch end */
  function strip(E){
    const h = hall(E); if(!h) return '';
    const A = DC(E).addHall, nd = id => `<span class="dcAhNd"><b>${esc(id)}</b><i>${esc(w(E, 'planned'))}</i></span>`, arr = '<span class="dcAhAr" aria-hidden="true"></span>';
    /* the switch end is an existing box with only its name; the note that its upstream section is not designed is its tooltip */
    const src = f => `<span class="dcAhNd dcAhSrc" title="${esc(w(E, 'upNote'))}"><b>ATS-${f}</b></span>`;
    const path = f => `<span class="dcAhPath">${src(f)}${arr}${nd(A.ups[f === 'A' ? 0 : 1])}${arr}${nd(A.pdus[f === 'A' ? 0 : 1])}</span>`;
    return `<div class="dcAhPc" dir="ltr" data-hall="H3E"><span class="dcAhPct"${E.lang === 'ar' ? ' dir="rtl"' : ''} title="${esc(w(E, 'pcL'))}"><span class="dcAhLg" aria-hidden="true"></span>${esc(w(E, 'pcT', { n: h.name }))}</span>${path('A')}${path('B')}</div>`;
  }
  /* Data health: the source of the new hall and the points it expects */
  function dhRow(E){
    const h = hall(E); if(!h) return '';
    return `<tr class="dcAhRow" data-hall="H3E"><th scope="row">${esc(h.name)} <span class="dcAhTag">${esc(w(E, 'planned'))}</span></th><td>${esc(w(E, 'dhNew', { f: iso(E, DC(E).addHall.fin) }))}</td><td class="dcDhN">${esc(num(h.pts))} / 0</td></tr>`;
  }

  /* ---------- the actions ---------- */
  const focusSoon = sel => { if(window.setTimeout) window.setTimeout(() => { const b = window.document.querySelector(sel); if(b && b.focus) b.focus(); }, 60); };
  const digits = s => String(s).replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776));
  /* the values typed in step 2 are read when a button is pressed, so typing never re-renders the field */
  function read(E, d){
    const els = window.document.querySelectorAll ? window.document.querySelectorAll('.dcAhOv [data-f]') : [];
    Array.from(els).forEach(el => { if(el.dataset.f === 'name') d.name = String(el.value).trim(); if(el.dataset.f === 'kw') d.kw = Math.round(+digits(el.value).replace(/[,\s]/g, '')); });
    const A = DC(E).addHall;
    if(!d.name){ d.err = 'nameBad'; return false; }
    if(!(d.kw >= A.minKw && d.kw <= A.maxKw)){ d.err = 'kwBad'; return false; }
    d.err = null; return true;
  }
  const put = (E, d) => E.set({ dcAh: d });
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcAhOpen: () => { const E = window.EKO; if(!on(E)) return; put(E, { step: 1, tpl: 'h2e', name: DC(E).addHall.defaultName, kw: 1000, cool: 'chw', err: null }); focusSoon('.dcAhOpt[aria-checked="true"]'); },
    dcAhTpl: el => { const E = window.EKO, d = Object.assign({}, st(E)); if(!d.step) return; d.tpl = el.dataset.v === 'pod' ? 'pod' : 'h2e'; d.cool = d.tpl === 'pod' ? 'cdu' : 'chw'; put(E, d); focusSoon('.dcAhOpt[data-v="' + d.tpl + '"]'); },
    dcAhCool: el => { const E = window.EKO, d = Object.assign({}, st(E)); if(!d.step) return; read(E, d); d.err = null; d.cool = el.dataset.v === 'cdu' ? 'cdu' : 'chw'; put(E, d); focusSoon('.dcAhSeg[data-v="' + d.cool + '"]'); },
    dcAhStep: el => {
      const E = window.EKO, d = Object.assign({}, st(E)); if(!d.step) return;
      if(el.dataset.v === 'next'){ if(d.step === 2 && !read(E, d)){ put(E, d); return; } d.step = Math.min(3, d.step + 1); }
      else { if(d.step === 2) read(E, d); d.err = null; d.step = Math.max(1, d.step - 1); }
      put(E, d); focusSoon('.dcAhOv [data-focus]');
    },
    dcAhAdd: () => {
      const E = window.EKO, d = st(E); if(!d || d.view || d.step !== 3) return;
      const T = tpl(E, d.tpl), now = E.nowMs();
      E.set({ dcHall: { name: d.name, kw: d.kw, tpl: d.tpl, cool: d.cool, racks: T.racks, pts: T.pts, at: now, calcAt: now }, dcAh: null, dcAhRm: false });
      focusSoon('.dcAhRm');
    },
    dcAhX: () => { const E = window.EKO; E.set({ dcAh: null }); focusSoon('.dcAhAdd, .dcAhLink'); },
    dcAhCheck: () => { const E = window.EKO; if(hall(E)) put(E, { step: 3, view: true }); focusSoon('.dcAhOv [data-focus]'); },
    dcAhRm: () => { const E = window.EKO; E.set({ dcAhRm: true }); focusSoon('.dcAhAsk [data-focus]'); },
    dcAhRmNo: () => { const E = window.EKO; E.set({ dcAhRm: false }); focusSoon('.dcAhRm'); },
    dcAhRmGo: () => { const E = window.EKO; E.set({ dcHall: null, dcAhRm: false, dcAh: null }); focusSoon('.dcAhAdd'); }
  });

  /* the dialog lies over the page's own area (as the large plan does) */
  const before = window.EKO_PLUGIN_AFTER;
  window.EKO_PLUGIN_AFTER = E => {
    if(before) before(E);
    const m = window.document.querySelector('.dcAhOv'), host = m && m.closest('.dcCp') && m.closest('.dcCp').parentElement;
    if(!m || !host) return;
    const r = host.getBoundingClientRect(), top = Math.max(0, r.top), bottom = Math.min(window.innerHeight - 56, r.bottom);
    Object.assign(m.style, { top: Math.round(top) + 'px', left: Math.round(r.left) + 'px', width: Math.round(r.width) + 'px', height: Math.round(bottom - top) + 'px' });
  };
  if(typeof document !== 'undefined' && document.addEventListener){
    document.addEventListener('keydown', ev => {
      const E = window.EKO;
      if(ev.key !== 'Escape' || !E || !E.state || ev.defaultPrevented || document.querySelector('.ipop[aria-expanded="true"]')) return;
      if(E.state.dcAh){ ev.preventDefault(); ev.stopPropagation(); E.set({ dcAh: null }); }
      else if(E.state.dcAhRm && document.querySelector('.dcAhAsk')){ ev.preventDefault(); E.set({ dcAhRm: false }); }
    }, { capture: true, signal: window.EKO_DASHBOARD_LIFETIME || undefined });
  }

  window.EKO_DC_AH = { on, hall, bar, dialog, row, ovCard, strip, dhRow, extraKw, incl, plant, tpl, tally };
})();
