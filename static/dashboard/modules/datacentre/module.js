/* Data Centre plug-in module (registered in src/modules/registry.ts). Loaded only for a project on the Data Centre
   template, after the page archetypes and before app.js. It adds its own words, menu entry, layouts and pages, and
   puts its Overview in place of the standard one; the shared dashboard files name none of them. "addon" keeps the
   menu entry only while Dashboard Setup lists it. Sample names and figures live in demo-data.js, never here. */
(function(){
  'use strict';
  const I = window.EKO_I18N, L = window.EKO_LAYOUTS, P = window.EKO_P;
  if(!I || !I.en || !I.ar || !L || !L.nav || !P) return;

  Object.assign(I.en, {
    'dc.mod': 'Data Centre',
    'dc.nav.power': 'Power chain',
    'dc.nav.thermal': 'Thermal',
    'dc.th.t': 'Thermal',
    'dc.th.within': 'within the envelope',
    'dc.th.site': 'Site',
    'dc.th.chooseRow': 'Choose a row',
    'dc.th.row': 'Row {r}',
    'dc.th.legend': 'Rack temperature',
    'dc.th.legendI': 'Each rack by its top inlet sensor. Recommended 18 to 27 °C, allowable up to 32 °C (ASHRAE TC 9.9). A high alarm is raised above 27 °C, a critical alarm above 32 °C.',
    'dc.th.band.ok': '18 to 27 °C',
    'dc.th.band.high': 'above 27 °C',
    'dc.th.band.crit': 'above 32 °C',
    'dc.th.band.low': 'below 18 °C',
    'dc.th.stale': 'stale',
    'dc.th.rose': 'dot: rose more than 5 K in 15 min',
    'dc.th.hot': 'Hot spots by row',
    'dc.th.hotRow': '{hall}, Row {r}',
    'dc.th.hotRose': '{rack} · {n} rose more than 5 K in 15 min',
    'dc.th.noHot': 'No rack above the envelope',
    'dc.th.pick': 'Pick a hall',
    'dc.th.hall': 'Hall',
    'dc.th.supply': 'Supply air',
    'dc.th.supplyV': '{v} °C · limit {l} °C · {s}',
    'dc.th.above': 'above its limit',
    'dc.th.below': 'within its limit',
    'dc.th.it': 'IT load',
    'dc.th.worst': 'Worst rack inlet',
    'dc.th.over': 'Racks above the envelope',
    'dc.th.chillers': 'Chillers running',
    'dc.th.of': '{a} of {b}',
    'dc.th.dew': 'Dew point',
    'dc.th.notMetered': 'not metered',
    'dc.pc.normal': 'Normal · Redundancy state now: {s}',
    'dc.pc.planned': 'Planned',
    'dc.pc.title': 'Power chain',
    'dc.pc.i': 'What feeds each hall now, from the utility and the generators through the transfer switches, the UPS systems and the PDUs. Press a unit to open it.',
    'dc.pc.col.sources': 'Sources',
    'dc.pc.col.transfer': 'Transfer',
    'dc.pc.col.ups': 'UPS',
    'dc.pc.col.pdu': 'PDU',
    'dc.pc.col.halls': 'Halls',
    'dc.pc.gens': 'Generators {r} of {n}',
    'dc.pc.gensState': 'standing by, N+{s}',
    'dc.pc.of': '{v} of {c} kW',
    'dc.pc.in': 'feed {f} · {v} kW in',
    'dc.pc.load': '{v} kW, {p}% · feed {f}',
    'dc.pc.battery': 'battery {m} min',
    'dc.pc.work': 'Planned · {wo}',
    'dc.pc.board': 'Mechanical board',
    'dc.pc.boardIn': 'utility and generator',
    'dc.pc.boardKw': '{v} kW, not UPS backed',
    'dc.pc.hallOne': '{v} kW · {f} feed only',
    'dc.pc.leg.on': 'Solid: energised',
    'dc.pc.leg.standby': 'Dashed: standby',
    'dc.pc.leg.off': 'Grey: de energised',
    'dc.pc.hallsT': 'Hall feeds',
    'dc.pc.hallsAll': 'Every hall on feeds A and B',
    'dc.pc.hallWin': '{hall} on {f} only, {a} to {b} ({wo})',
    'dc.pc.tab.chain': 'Power chain',
    'dc.pc.tab.single': 'Single line',
    'dc.pc.tab.events': 'Power events',
    'dc.pc.leg.a': 'Path A',
    'dc.pc.leg.b': 'Path B',
    'dc.z.fit': 'Fit',
    'dc.z.out': 'Zoom out',
    'dc.z.in': 'Zoom in',
    'dc.z.reset': 'Reset to fit',
    'dc.tr.l': 'Trace a rack',
    'dc.tr.room': 'Room',
    'dc.tr.row': 'Row',
    'dc.tr.rack': 'Rack',
    'dc.tr.chip': 'Trace',
    'dc.tr.t': 'Rack feed trace',
    'dc.tr.where': '{hall}, Row {r}',
    'dc.tr.i': 'Per the model and the breaker states now. EKO does not see the server\'s dual cording or the load split inside the rack. Each rack is served by the PDU of its room and feed; there is no circuit per rack.',
    'dc.tr.clear': 'Clear trace',
    'dc.tr.openRack': 'Open rack',
    'dc.tr.both': 'Both paths available',
    'dc.tr.single': 'One path only ({f} open: {w})',
    'dc.tr.none': 'No path ({w})',
    'dc.tr.win': 'maintenance window',
    'dc.tr.out': 'out of service',
    'dc.tr.path': 'Path {f}',
    'dc.tr.ok': 'available',
    'dc.tr.broken': 'broken',
    'dc.tr.planned': 'isolated (planned, {wo})',
    'dc.tr.genbus': 'Generator bus',
    'dc.tr.strip': 'strip {f}',
    'dc.tr.onUtil': 'on utility · {v} kW',
    'dc.tr.closed': 'closed · {v} kW · {p}%',
    'dc.tr.closedKw': 'closed · {v} kW',
    'dc.tr.standby': 'standby',
    'dc.tr.open': 'open',
    'dc.tr.winT': '{f} feed isolated {a} to {b} ({wo})',
    'dc.sl.t': 'Simplified single line; ratings assumed',
    'dc.sl.i': 'An assumed single line: on a live site it is drawn from the site\'s own single line. The MV figure is the sum of the LV boards; the MV side is not metered and transformer losses are not included. Breaker and switch positions are assumed; on a site they come from the EPMS. One generator bus is drawn.',
    'dc.sl.mv': '{v} kW, sum of LV boards (MV not metered)',
    'dc.sl.mvBus': '{kv} kV bus',
    'dc.sl.tx': '{id} {kv} kV / {v} V',
    'dc.sl.txR': 'rating not given',
    'dc.sl.lv': 'Main LV board, {v} V',
    'dc.sl.genBus': 'Generator bus',
    'dc.sl.inferred': 'inferred from {a}',
    'dc.sl.standby': 'standing by',
    'dc.sl.board': '{v} kW, mechanical board meters',
    'dc.sl.boardKw': '{v} kW',
    'dc.sl.pdu': '{v} kW, {p}%',
    'dc.sl.closed': 'closed',
    'dc.sl.open': 'open',
    'dc.sl.lg.ass': 'Italic, A: assumed (no site drawing for this site)',
    'dc.sl.lg.read': 'position read from the site',
    'dc.sl.lg.inf': 'dashed box: inferred from another point',
    'dc.sl.lg.hatch': 'hatched: not monitored, no position shown',
    'dc.sl.lg.rbi': 'R rectifier, B battery, I inverter',
    'dc.sl.lg.tx': 'two circles: transformer',
    'dc.ev.t': 'Power events',
    'dc.ev.i': 'Device events of the last 24 hours on the power chain, rebuilt from the device logs (the UPS card, the transfer switch controller and the generator controller, on the site\'s time source). FIN records their arrival; EKO reads FIN every 60 s.',
    'dc.ev.n1': '1 event in the last 24 hours',
    'dc.ev.n': '{n} events in the last 24 hours',
    'dc.ev.none': 'No power event in the last 24 hours',
    'dc.ev.row': 'Utility lost at {a} for {d}; generators carried the site {f} to {to}; no PDU alarm recorded',
    'dc.ev.open': 'Open the ladder',
    'dc.ev.close': 'Close the ladder',
    'dc.ev.title': 'Reconstructed from the device event logs; EKO read it within its poll. Not observed live.',
    'dc.ev.titleI': 'The device time is the event time, where the controllers keep logs with synchronised clocks. FIN records the change with its own time stamp; EKO reads within its poll.',
    'dc.ev.showed': 'What EKO showed at the time',
    'dc.ev.group': 'At {t} EKO showed steps {a} to {b} at once: their order within the minute comes from the device logs.',
    'dc.ev.c.n': 'Step',
    'dc.ev.c.ev': 'Event',
    'dc.ev.c.dev': 'Device time',
    'dc.ev.c.fin': 'FIN arrival',
    'dc.ev.c.eko': 'EKO read',
    'dc.ev.c.by': 'Logged by',
    'dc.ev.c.paths': 'Path A · Path B · Mechanical',
    'dc.ev.by.ats': 'Transfer switch controller',
    'dc.ev.by.ups': 'UPS card',
    'dc.ev.by.gen': 'Generator controller',
    'dc.ev.p.util': 'Utility',
    'dc.ev.p.batt': 'Battery',
    'dc.ev.p.genBatt': 'Generator, UPS on battery',
    'dc.ev.p.gen': 'Generator',
    'dc.ev.p.none': 'No supply',
    'dc.ev.foot': 'Energy by source and the generator run',
    'dc.ev.footI': 'The generators carried the site from {f} to {to} ({m} min), about {g} kWh. The UPS batteries carried the IT load for {s} s before the transfer, about {b} kWh. Modelled from the loads at this minute, not metered for the event.',
    'dc.ev.dur': '{m} min {s} s',
    'dc.ov.summary': 'Site status',
    'dc.ov.panel': 'Halls and alarms',
    'dc.none': 'Not configured',
    'dc.demo': 'Demo data.',
    'dc.action': '{hall}: {n} not acknowledged in EKO',
    'dc.red.t': 'Redundancy',
    'dc.red.chillers': 'Chillers',
    'dc.red.generators': 'Generators',
    'dc.red.ups': 'UPS feeds',
    'dc.red.halls': 'Hall feeds',
    'dc.red.i': 'A coloured dot is an active alarm in that group. Green: a unit is spare and there is no alarm. A grey ring: a state that is not an alarm, such as a hall on one feed.',
    'dc.red.single': '{hall} on {feed} only',
    'dc.red.dual': 'Every hall has both feeds',
    'dc.racks': 'racks above the envelope',
    'dc.k.it': 'IT load',
    'dc.k.pue': 'PUE, last 60 min',
    'dc.k.inlet': 'Worst inlet',
    'dc.k.ups': 'UPS autonomy',
    'dc.k.fuel': 'Fuel autonomy',
    'dc.k.mttr': 'Mean work order duration (raised to closed)',
    'dc.k.wue': 'WUE',
    'dc.u.min': 'min',
    'dc.u.h': 'h',
    'dc.u.MW': 'MW',
    'dc.u.kW': 'kW',
    'dc.u.°C': '°C',
    'dc.change': '{v} {u} on yesterday',
    'dc.same': 'no change on yesterday',
    'dc.nn.t': 'Not normal now',
    'dc.nn.i': 'Equipment that is not in its normal state now: tripped or stopped, degraded, standing, a sensor not reporting, in work or shelved. Filled icon: not yet acknowledged in EKO. Outline: acknowledged in EKO and still active.',
    'dc.nn.tripped': 'Tripped',
    'dc.nn.stopped': 'Stopped',
    'dc.nn.degraded': 'Degraded',
    'dc.nn.standing': 'Standing',
    'dc.nn.stale': 'Sensor not reporting',
    'dc.nn.alarm': 'Alarm',
    'dc.nn.planned': 'Planned',
    'dc.nn.work': 'In work',
    'dc.nn.shelved': 'Shelved until {t}',
    'dc.nn.none': 'No equipment out of its normal state',
    'dc.h.t': 'Data halls',
    'dc.h.i': 'Each hall: IT load of its design figure, the hottest rack inlet and its active alarms. The dot is the worst alarm priority in the hall. Roof alarms are not counted per hall.',
    'dc.h.line': 'Hottest inlet {c} °C',
    'dc.h.al1': '1 alarm',
    'dc.h.al': '{n} alarms',
    'dc.h.planned': '{feed} feed only (planned)',
    'dc.h.one': 'On feed {feed} alone',
    'dc.h.band': 'Hottest rack inlet {c} °C, band {lo} to {hi}',
    'dc.h.over': '{n} racks above the envelope',
    'dc.h.dual': 'Feeds A and B available',
    'dc.h.single': 'Feed {feed} only',
    'dc.h.room': 'Room to add {p} kW of power, {c} kW of cooling',
    'dc.al.t': 'Site alarms, critical and high',
    'dc.al.after': '{t} critical and high: {g} raised after the {root} alarm; {other} on its own',
    'dc.al.count': '{t} critical and high',
    'dc.al.none': 'No critical or high alarms',
    'dc.al.center': 'Alarm Center, {n} active',
    /* the shared Shift brief marks a critical alarm with hospital wording */
    'br14d.risk': 'critical alarm'
  });
  Object.assign(I.ar, {
    'dc.mod': 'مركز البيانات',
    'dc.nav.power': 'سلسلة الطاقة',
    'dc.nav.thermal': 'الحرارة',
    'dc.th.t': 'الحرارة',
    'dc.th.within': 'ضمن النطاق',
    'dc.th.site': 'الموقع',
    'dc.th.chooseRow': 'اختر صفا',
    'dc.th.row': 'الصف {r}',
    'dc.th.legend': 'حرارة الخزائن',
    'dc.th.legendI': 'كل خزانة حسب مستشعر الدخول العلوي. الموصى به من 18 إلى 27 °م، والمسموح حتى 32 °م (ASHRAE TC 9.9). يرفع إنذار عال فوق 27 °م وإنذار حرج فوق 32 °م.',
    'dc.th.band.ok': 'من 18 إلى 27 °م',
    'dc.th.band.high': 'فوق 27 °م',
    'dc.th.band.crit': 'فوق 32 °م',
    'dc.th.band.low': 'تحت 18 °م',
    'dc.th.stale': 'قراءة قديمة',
    'dc.th.rose': 'نقطة: ارتفاع أكثر من 5 K خلال 15 دقيقة',
    'dc.th.hot': 'النقاط الساخنة حسب الصف',
    'dc.th.hotRow': '{hall}، الصف {r}',
    'dc.th.hotRose': '{rack} · {n} ارتفعت أكثر من 5 K خلال 15 دقيقة',
    'dc.th.noHot': 'لا توجد خزانة فوق النطاق',
    'dc.th.pick': 'اختر قاعة',
    'dc.th.hall': 'القاعة',
    'dc.th.supply': 'هواء الإمداد',
    'dc.th.supplyV': '{v} °م · الحد {l} °م · {s}',
    'dc.th.above': 'فوق حده',
    'dc.th.below': 'ضمن حده',
    'dc.th.it': 'حمل تقنية المعلومات',
    'dc.th.worst': 'أعلى حرارة دخول خزانة',
    'dc.th.over': 'خزائن فوق النطاق',
    'dc.th.chillers': 'المبردات العاملة',
    'dc.th.of': '{a} من {b}',
    'dc.th.dew': 'نقطة الندى',
    'dc.th.notMetered': 'غير مقاسة',
    'dc.pc.normal': 'طبيعي · حالة التكرار الاحتياطي الآن: {s}',
    'dc.pc.planned': 'مخطط',
    'dc.pc.title': 'سلسلة الطاقة',
    'dc.pc.i': 'ما يغذي كل قاعة الآن، من المرافق والمولدات عبر مفاتيح التحويل ووحدات UPS ووحدات توزيع الطاقة. اضغط وحدة لفتحها.',
    'dc.pc.col.sources': 'المصادر',
    'dc.pc.col.transfer': 'التحويل',
    'dc.pc.col.ups': 'UPS',
    'dc.pc.col.pdu': 'PDU',
    'dc.pc.col.halls': 'القاعات',
    'dc.pc.gens': 'المولدات {r} من {n}',
    'dc.pc.gensState': 'في الاستعداد، N+{s}',
    'dc.pc.of': '{v} من {c} ك.و',
    'dc.pc.in': 'التغذية {f} · {v} ك.و داخلة',
    'dc.pc.load': '{v} ك.و، {p}% · التغذية {f}',
    'dc.pc.battery': 'البطارية {m} دقيقة',
    'dc.pc.work': 'مخطط · {wo}',
    'dc.pc.board': 'لوحة الميكانيكا',
    'dc.pc.boardIn': 'المرافق والمولد',
    'dc.pc.boardKw': '{v} ك.و، دون دعم UPS',
    'dc.pc.hallOne': '{v} ك.و · التغذية {f} فقط',
    'dc.pc.leg.on': 'متصل: موصول بالطاقة',
    'dc.pc.leg.standby': 'متقطع: في الاستعداد',
    'dc.pc.leg.off': 'رمادي: مفصول عن الطاقة',
    'dc.pc.hallsT': 'تغذيات القاعات',
    'dc.pc.hallsAll': 'كل القاعات على التغذيتين A وB',
    'dc.pc.hallWin': '{hall} على {f} فقط، من {a} إلى {b} ({wo})',
    'dc.pc.tab.chain': 'سلسلة الطاقة',
    'dc.pc.tab.single': 'المخطط الأحادي',
    'dc.pc.tab.events': 'أحداث الطاقة',
    'dc.pc.leg.a': 'المسار A',
    'dc.pc.leg.b': 'المسار B',
    'dc.z.fit': 'ملاءمة',
    'dc.z.out': 'تصغير',
    'dc.z.in': 'تكبير',
    'dc.z.reset': 'إعادة إلى الملاءمة',
    'dc.tr.l': 'تتبع خزانة',
    'dc.tr.room': 'الغرفة',
    'dc.tr.row': 'الصف',
    'dc.tr.rack': 'الخزانة',
    'dc.tr.chip': 'تتبع',
    'dc.tr.t': 'تتبع تغذية الخزانة',
    'dc.tr.where': '{hall}، الصف {r}',
    'dc.tr.i': 'حسب النموذج وحالات القواطع الآن. لا يرى EKO التوصيل المزدوج للخادم ولا توزيع الحمل داخل الخزانة. تغذى كل خزانة من وحدة PDU الخاصة بغرفتها وتغذيتها؛ ولا توجد دائرة لكل خزانة.',
    'dc.tr.clear': 'مسح التتبع',
    'dc.tr.openRack': 'فتح الخزانة',
    'dc.tr.both': 'المساران متاحان',
    'dc.tr.single': 'مسار واحد فقط ({f} مفتوح: {w})',
    'dc.tr.none': 'لا مسار ({w})',
    'dc.tr.win': 'نافذة صيانة',
    'dc.tr.out': 'خارج الخدمة',
    'dc.tr.path': 'المسار {f}',
    'dc.tr.ok': 'متاح',
    'dc.tr.broken': 'منقطع',
    'dc.tr.planned': 'معزول (مخطط، {wo})',
    'dc.tr.genbus': 'قضيب المولدات',
    'dc.tr.strip': 'الشريط {f}',
    'dc.tr.onUtil': 'على المرافق · {v} ك.و',
    'dc.tr.closed': 'مغلق · {v} ك.و · {p}%',
    'dc.tr.closedKw': 'مغلق · {v} ك.و',
    'dc.tr.standby': 'في الاستعداد',
    'dc.tr.open': 'مفتوح',
    'dc.tr.winT': 'التغذية {f} معزولة من {a} إلى {b} ({wo})',
    'dc.sl.t': 'مخطط أحادي مبسط؛ القيم الاسمية مفترضة',
    'dc.sl.i': 'مخطط أحادي مفترض: في الموقع الحي يرسم من المخطط الأحادي للموقع نفسه. رقم الجهد المتوسط هو مجموع لوحات الجهد المنخفض؛ جانب الجهد المتوسط غير مقاس ولا تحسب خسائر المحولات. مواضع القواطع والمفاتيح مفترضة؛ وفي الموقع تأتي من نظام EPMS. يرسم قضيب مولدات واحد.',
    'dc.sl.mv': '{v} ك.و، مجموع لوحات الجهد المنخفض (الجهد المتوسط غير مقاس)',
    'dc.sl.mvBus': 'قضيب {kv} ك.ف',
    'dc.sl.tx': '{id} {kv} ك.ف / {v} ف',
    'dc.sl.txR': 'القيمة الاسمية غير معطاة',
    'dc.sl.lv': 'لوحة الجهد المنخفض الرئيسية، {v} ف',
    'dc.sl.genBus': 'قضيب المولدات',
    'dc.sl.inferred': 'مستنتج من {a}',
    'dc.sl.standby': 'في الاستعداد',
    'dc.sl.board': '{v} ك.و، عدادات لوحة الميكانيكا',
    'dc.sl.boardKw': '{v} ك.و',
    'dc.sl.pdu': '{v} ك.و، {p}%',
    'dc.sl.closed': 'مغلق',
    'dc.sl.open': 'مفتوح',
    'dc.sl.lg.ass': 'مائل، A: مفترض (لا يوجد مخطط للموقع)',
    'dc.sl.lg.read': 'موضع مقروء من الموقع',
    'dc.sl.lg.inf': 'مربع متقطع: مستنتج من نقطة أخرى',
    'dc.sl.lg.hatch': 'مظلل: غير مراقب، لا يظهر موضع',
    'dc.sl.lg.rbi': 'R مقوم، B بطارية، I عاكس',
    'dc.sl.lg.tx': 'دائرتان: محول',
    'dc.ev.t': 'أحداث الطاقة',
    'dc.ev.i': 'أحداث الأجهزة خلال آخر 24 ساعة في سلسلة الطاقة، معاد بناؤها من سجلات الأجهزة (بطاقة UPS ووحدة تحكم مفتاح التحويل ووحدة تحكم المولد، على مصدر الوقت في الموقع). يسجل FIN وصولها؛ ويقرأ EKO من FIN كل 60 ث.',
    'dc.ev.n1': 'حدث واحد خلال آخر 24 ساعة',
    'dc.ev.n': '{n} أحداث خلال آخر 24 ساعة',
    'dc.ev.none': 'لا يوجد حدث طاقة خلال آخر 24 ساعة',
    'dc.ev.row': 'انقطاع المرافق عند {a} لمدة {d}؛ حملت المولدات الموقع من {f} إلى {to}؛ لم يسجل إنذار PDU',
    'dc.ev.open': 'فتح التسلسل',
    'dc.ev.close': 'إغلاق التسلسل',
    'dc.ev.title': 'معاد بناؤه من سجلات أحداث الأجهزة؛ قرأه EKO ضمن دورة قراءته. لم يرصد مباشرة.',
    'dc.ev.titleI': 'وقت الجهاز هو وقت الحدث، حيث تحفظ وحدات التحكم سجلات بساعات متزامنة. يسجل FIN التغيير بختم وقته الخاص؛ ويقرأ EKO ضمن دورة قراءته.',
    'dc.ev.showed': 'ما عرضه EKO في حينه',
    'dc.ev.group': 'عند {t} عرض EKO الخطوات من {a} إلى {b} دفعة واحدة: ترتيبها داخل الدقيقة يأتي من سجلات الأجهزة.',
    'dc.ev.c.n': 'الخطوة',
    'dc.ev.c.ev': 'الحدث',
    'dc.ev.c.dev': 'وقت الجهاز',
    'dc.ev.c.fin': 'الوصول إلى FIN',
    'dc.ev.c.eko': 'قراءة EKO',
    'dc.ev.c.by': 'سجله',
    'dc.ev.c.paths': 'المسار A · المسار B · الميكانيكا',
    'dc.ev.by.ats': 'وحدة تحكم مفتاح التحويل',
    'dc.ev.by.ups': 'بطاقة UPS',
    'dc.ev.by.gen': 'وحدة تحكم المولد',
    'dc.ev.p.util': 'المرافق',
    'dc.ev.p.batt': 'البطارية',
    'dc.ev.p.genBatt': 'المولد، وUPS على البطارية',
    'dc.ev.p.gen': 'المولد',
    'dc.ev.p.none': 'لا تغذية',
    'dc.ev.foot': 'الطاقة حسب المصدر وتشغيل المولدات',
    'dc.ev.footI': 'حملت المولدات الموقع من {f} إلى {to} ({m} دقيقة)، نحو {g} ك.و.س. وحملت بطاريات UPS حمل تقنية المعلومات {s} ث قبل التحويل، نحو {b} ك.و.س. محسوب من أحمال هذه الدقيقة، وغير مقاس للحدث.',
    'dc.ev.dur': '{m} دقيقة {s} ث',
    'dc.ov.summary': 'حالة الموقع',
    'dc.ov.panel': 'القاعات والإنذارات',
    'dc.none': 'غير مهيأ',
    'dc.demo': 'بيانات تجريبية.',
    'dc.action': '{hall}: {n} دون إقرار في EKO',
    'dc.red.t': 'التكرار الاحتياطي',
    'dc.red.chillers': 'المبردات',
    'dc.red.generators': 'المولدات',
    'dc.red.ups': 'تغذيات UPS',
    'dc.red.halls': 'تغذيات القاعات',
    'dc.red.i': 'النقطة الملونة تعني إنذارا نشطا في المجموعة. الأخضر: توجد وحدة احتياطية ولا إنذار. الحلقة الرمادية: حالة ليست إنذارا، مثل قاعة على تغذية واحدة.',
    'dc.red.single': '{hall} على {feed} فقط',
    'dc.red.dual': 'لكل قاعة تغذيتان',
    'dc.racks': 'خزائن فوق النطاق',
    'dc.k.it': 'حمل تقنية المعلومات',
    'dc.k.pue': 'PUE، آخر 60 دقيقة',
    'dc.k.inlet': 'أعلى حرارة دخول',
    'dc.k.ups': 'زمن بطارية UPS',
    'dc.k.fuel': 'زمن الوقود',
    'dc.k.mttr': 'متوسط مدة أمر العمل (من الإنشاء إلى الإغلاق)',
    'dc.k.wue': 'WUE',
    'dc.u.min': 'دقيقة',
    'dc.u.h': 'ساعة',
    'dc.u.MW': 'م.و',
    'dc.u.kW': 'ك.و',
    'dc.u.°C': '°م',
    'dc.change': '{v} {u} عن أمس',
    'dc.same': 'دون تغيير عن أمس',
    'dc.nn.t': 'غير طبيعي الآن',
    'dc.nn.i': 'المعدات التي ليست في حالتها الطبيعية الآن: مفصولة أو متوقفة، متدهورة، قائمة منذ مدة، مستشعر لا يرسل قراءات، تحت العمل أو مؤجلة. الرمز الممتلئ: دون إقرار في EKO. المفرغ: تم الإقرار وما زال نشطا.',
    'dc.nn.tripped': 'مفصول',
    'dc.nn.stopped': 'متوقف',
    'dc.nn.degraded': 'أداء متدهور',
    'dc.nn.standing': 'قائم',
    'dc.nn.stale': 'المستشعر لا يرسل قراءات',
    'dc.nn.alarm': 'إنذار',
    'dc.nn.planned': 'مخطط',
    'dc.nn.work': 'تحت العمل',
    'dc.nn.shelved': 'مؤجل حتى {t}',
    'dc.nn.none': 'لا توجد معدات خارج حالتها الطبيعية',
    'dc.h.t': 'قاعات البيانات',
    'dc.h.i': 'لكل قاعة: حمل تقنية المعلومات من رقم التصميم، وأعلى حرارة دخول خزانة، والإنذارات النشطة. النقطة هي أعلى أولوية إنذار في القاعة. إنذارات السطح لا تحسب ضمن القاعات.',
    'dc.h.line': 'أعلى حرارة دخول {c} °م',
    'dc.h.al1': 'إنذار واحد',
    'dc.h.al': '{n} إنذارات',
    'dc.h.planned': 'تغذية {feed} فقط (مخطط)',
    'dc.h.one': 'على التغذية {feed} وحدها',
    'dc.h.band': 'أعلى حرارة دخول خزانة {c} °م، النطاق من {lo} إلى {hi}',
    'dc.h.over': '{n} خزائن فوق النطاق',
    'dc.h.dual': 'التغذيتان A وB متاحتان',
    'dc.h.single': 'تغذية {feed} فقط',
    'dc.h.room': 'متسع لإضافة {p} ك.و من الطاقة و{c} ك.و من التبريد',
    'dc.al.t': 'إنذارات الموقع، الحرجة والعالية',
    'dc.al.after': '{t} حرجة وعالية: {g} ظهرت بعد إنذار {root}؛ {other} منفرد',
    'dc.al.count': '{t} حرجة وعالية',
    'dc.al.none': 'لا توجد إنذارات حرجة أو عالية',
    'dc.al.center': 'مركز الإنذارات، {n} نشطة',
    'br14d.risk': 'إنذار حرج'
  });

  const modules = L.nav.modules;
  if(!modules.some(m => m.id === 'datacentre')){
    modules.splice(modules.findIndex(m => m.id === 'overview') + 1, 0,
      /* the entry itself opens the Overview, as in the reference; its pages are listed under it */
      { id: 'datacentre', label: 'dc.mod', icon: 'columns', pageId: 'marsa-overview', addon: true,
        subs: [ { id: 'power', label: 'dc.nav.power', pageId: 'dc-power' }, { id: 'thermal', label: 'dc.nav.thermal', pageId: 'dc-thermal' } ] });
  }

  /* Thermal sits over the model, as the Overview does: the chooser on the start side, the halls on the end side */
  L['dc-thermal'] = { schemaVersion: 1, pageId: 'dc-thermal', archetype: 'categoryLanding', site: 'marsa', askChips: [],
    widgets: [
      { id: 'summary', type: 'dcThermalSummary', grid: { x: 0, y: 0, w: 5, h: 12 } },
      { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, dock: 'full', timeline: false } },
      { id: 'panel', type: 'dcThermalPanel', grid: { x: 18, y: 0, w: 6, h: 12 } } ] };

  /* the module's own clicks; app.js adds them to its actions without replacing any of its own */
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcHall: el => window.EKO.set({ dcHall: el.dataset.v || null, dcRow: null }),
    dcRow: el => window.EKO.set({ dcHall: el.dataset.hall || window.EKO.state.dcHall, dcRow: el.dataset.v || null }),
    /* Power chain: its tab, the rack trace (a select's change) and the drawing's zoom */
    dcPcTab: el => window.EKO.set({ dcPcTab: el.dataset.v }),
    dcTrHall: el => window.EKO.set({ dcTrHall: el.value || null, dcTrRow: null, dcTrace: null }),
    dcTrRow: el => window.EKO.set({ dcTrRow: el.value || null, dcTrace: null }),
    dcTrRack: el => window.EKO.set({ dcTrace: el.value || null }),
    dcTrClear: () => window.EKO.set({ dcTrace: null, dcTrHall: null, dcTrRow: null }),
    dcOpenRack: el => { const E = window.EKO; E.state.dcHall = el.dataset.hall; E.state.dcRow = el.dataset.row; E.go('dc-thermal', 'datacentre', 'thermal'); },
    dcZoom: el => { const z = window.EKO.state.dcZoom || 1, v = el.dataset.v;
      window.EKO.set({ dcZoom: v === 'in' ? Math.min(3, z * 1.25) : v === 'out' ? Math.max(0.5, z / 1.25) : 1 }); },
    dcEvLadder: () => window.EKO.set({ dcEvShut: !window.EKO.state.dcEvShut }),
    dcEvShowed: () => window.EKO.set({ dcEvShowed: !window.EKO.state.dcEvShowed })
  });
  /* they leave with this dashboard: the next project may be on another template */
  if(window.EKO_DASHBOARD_LIFETIME) window.EKO_DASHBOARD_LIFETIME.addEventListener('abort', () => { delete window.EKO_PLUGIN_ACTS; }, { once: true });

  L['dc-power'] = { schemaVersion: 1, pageId: 'dc-power', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcPower', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };

  /* the Overview keeps the page id every other part of the dashboard opens; only what it shows is the module's */
  L['marsa-overview'] = { schemaVersion: 1, pageId: 'marsa-overview', archetype: 'categoryLanding', site: 'marsa', askChips: [],
    widgets: [
      { id: 'summary', type: 'dcSummary', grid: { x: 0, y: 0, w: 5, h: 12 } },
      { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, dock: 'full', timeline: true } },
      { id: 'panel', type: 'dcPanel', grid: { x: 18, y: 0, w: 6, h: 12 } } ] };

  /* Demo only: the demo records take the place of the other site's sample records, so the alarm counts, the
     Alarm Center and the asset panel agree with the Overview. In Live, app.js clears the sample itself. */
  const setup = (window.INJECTED_PROJECT_CONFIG || {}).dashboard || {};
  const demo = setup.mode === 'demo' ? window.EKO_DC_DEMO : null;
  const site = window.EKO_DATA && window.EKO_DATA.marsa;
  if(demo && site){
    const records = demo.records(Date.now());
    Object.assign(site, {
      alarms: records.alarms, assets: records.assets, families: demo.families, alarmsClear: [], metrics: {},
      summary: (site.summary || []).map(item => Object.assign({}, item, { spark: null, sparkCompare: null, deltaEn: '', deltaAr: '' })),
      registerTotal: null, dataCentre: demo.site
    });
    delete site.energyModel;
  }

  if(window.document && window.document.head){
    const style = window.document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/static/dashboard/modules/datacentre/module.css?v=' + Date.now();
    style.className = 'dt-dashboard-injected';
    window.document.head.appendChild(style);
  }

  /* ------------------------------------------------------------------ helpers */
  const C = () => window.EKO_C;
  const esc = v => C().esc(v);
  const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => vars[k] == null ? '' : vars[k]);
  const t = (E, key, vars) => vars ? fill(E.t(key), vars) : E.t(key);
  /* a record's own words: en / ar, or captionEn / captionAr and the like */
  const word = (E, row, key) => row[key ? key + (E.lang === 'ar' ? 'Ar' : 'En') : E.lang === 'ar' ? 'ar' : 'en'];
  const num = (v, d) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const unitWord = (E, unit) => unit && I.en['dc.u.' + unit] ? E.t('dc.u.' + unit) : unit || '';
  const RANK = { critical: 3, high: 2, medium: 1 };
  const raisedMs = a => a.raisedAtMs != null ? a.raisedAtMs : Date.parse(a.raisedAt) || 0;
  const worstFirst = (a, b) => (RANK[b.sev] || 1) - (RANK[a.sev] || 1) || raisedMs(a) - raisedMs(b);
  const worst = list => list.slice().sort(worstFirst)[0];
  const open = E => (E.data.alarms || []).filter(a => !C().alarmReturned(a));
  const active = E => open(E).filter(a => !C().alarmShelved(a));
  const hallOf = (E, assetId) => ((E.data.assets || []).find(a => a.id === assetId) || {}).hall || null;
  const info = (E, lines, key) => window.EKO_TIP && window.EKO_TIP.info
    ? window.EKO_TIP.info(lines.filter(Boolean).concat(E.data.dataCentre ? [E.t('dc.demo')] : []).join('\n'), key, E.t('dc.mod')) : '';
  const alarmCenterOn = () => (((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {}).modules || []).includes('alarm-center');
  const goAlarms = 'data-act="goMod" data-mod="alarm-center" data-page="alarm-center"';
  const openAsset = id => `data-act="openAsset" data-asset="${esc(id)}" data-tab="alarms"`;
  const clock = (E, ms) => window.EKO_OVUI ? window.EKO_OVUI.when(ms, E.lang, E.nowMs()) : new Date(ms).toTimeString().slice(0, 5);
  const priority = a => `<span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" aria-hidden="true"></span>`;

  /* ------------------------------------------------------------- site status */
  function actionLine(E){
    const dc = E.data.dataCentre;
    if(!dc) return '';
    const byHall = {};
    active(E).filter(a => !a.ack).forEach(a => { const h = hallOf(E, a.asset); if(h) (byHall[h] = byHall[h] || []).push(a); });
    const top = Object.keys(byHall).sort((a, b) => byHall[b].length - byHall[a].length)[0];
    const hall = dc.halls.find(h => h.id === top);
    if(!hall) return '';
    const first = worst(byHall[top]);
    const text = t(E, 'dc.action', { hall: word(E, hall), n: byHall[top].length });
    return `<button type="button" class="dcAction" data-sev="${esc(first.sev)}" ${alarmCenterOn() ? goAlarms : openAsset(first.asset)}>${priority(first)}<span>${esc(text)}</span></button>`;
  }

  function redundancy(E){
    const dc = E.data.dataCentre;
    const head = `<div class="dcH"><span>${esc(E.t('dc.red.t'))}</span>${info(E, [E.t('dc.red.i')], 'dc-red')}</div>`;
    if(!dc) return `<section class="dcRed">${head}<p class="dcNone">${esc(E.t('dc.none'))}</p></section>`;
    const items = dc.redundancy.map(group => {
      const alarm = worst(active(E).filter(a => group.assets.includes(a.asset)));
      return { id: group.id, tone: alarm ? alarm.sev : group.spare >= 1 ? 'ok' : 'neutral', note: word(E, group) };
    });
    const single = dc.halls.filter(h => h.feeds.length < 2);
    items.push({ id: 'halls', tone: single.length ? 'neutral' : 'ok', note: single.length
      ? single.map(h => t(E, 'dc.red.single', { hall: word(E, h), feed: h.feeds })).join(', ') : E.t('dc.red.dual') });
    const above = dc.halls.reduce((sum, h) => sum + (h.racksAbove || 0), 0);
    return `<section class="dcRed">${head}<ul>${items.map(item =>
      `<li data-red="${item.id}" title="${esc(item.note)}"><span class="dcDot" data-tone="${item.tone}" aria-hidden="true"></span>${esc(E.t('dc.red.' + item.id))}</li>`).join('')}</ul>
      <p class="dcRacks"><b>${above}</b> ${esc(E.t('dc.racks'))}</p></section>`;
  }

  function trend(values){
    if(!Array.isArray(values) || values.length < 2) return '';
    const lo = Math.min(...values), span = Math.max(...values) - lo || 1;
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1) * 100).toFixed(1)},${(20 - (v - lo) / span * 18).toFixed(1)}`).join('');
    return `<svg class="dcSpark" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  const FIGURES = ['it', 'pue', 'inlet', 'ups', 'fuel', 'mttr', 'wue'];
  function figureCaption(E, f){
    if(f.change == null) return word(E, f, 'caption') || '';
    if(f.change === 0) return E.t('dc.same');
    return t(E, 'dc.change', { v: (f.change > 0 ? '+' : '') + f.change, u: unitWord(E, f.changeUnit) });
  }
  function figures(E){
    const dc = E.data.dataCentre;
    return `<div class="dcFigs">${FIGURES.map(id => {
      const f = dc && dc.figures[id];
      const label = esc(E.t('dc.k.' + id));
      if(!f) return `<div class="dcFig" data-fig="${id}"><span class="dcFigL">${label}</span><span class="dcFigV dcNone">${esc(E.t('dc.none'))}</span></div>`;
      const unit = unitWord(E, f.unit);
      const value = f.value == null ? `<b>${esc(word(E, f, 'text'))}</b>` : `<b>${esc(num(f.value, f.decimals))}</b>${unit ? ' <small>' + esc(unit) + '</small>' : ''}`;
      const tone = id !== 'inlet' ? '' : f.value > dc.band.allowableC ? 'critical' : f.value > dc.band.recommendedC[1] ? 'high' : '';
      return `<div class="dcFig" data-fig="${id}">
        <span class="dcFigL">${tone ? `<span class="dcDot" data-tone="${tone}" aria-hidden="true"></span>` : ''}${label}</span>
        <span class="dcFigV">${value}</span>${info(E, [word(E, f), f.asset], 'dc-' + id)}
        <span class="dcFigC">${esc(figureCaption(E, f))}</span>${trend(f.trend)}</div>`;
    }).join('')}</div>`;
  }

  P.WIDGETS.dcSummary = E => C().summaryShell(E, E.t('dc.ov.summary'), actionLine(E) + redundancy(E) + figures(E));

  /* --------------------------------------------------------- not normal now */
  /* one row per piece of equipment: alarms worst first then oldest, then open work windows, then shelved alarms. A
     reading outside its limit (kind "condition") is listed only once it has stood more than a day. An alarm that
     says nothing about its kind (a live feed) is always listed. */
  function notNormalRows(E){
    const now = E.nowMs(), standing = a => now - raisedMs(a) > 24 * 36e5;
    const seen = new Set(), rows = [];
    const add = row => { if(!seen.has(row.asset)){ seen.add(row.asset); rows.push(row); } };
    active(E).slice().sort(worstFirst).forEach(a => {
      if(a.kind === 'condition' && !standing(a)) return;
      const kind = a.kind && a.kind !== 'condition' ? a.kind : standing(a) ? 'standing' : 'alarm';
      add({ type: 'alarm', asset: a.asset, alarm: a, what: E.t('dc.nn.' + kind), time: clock(E, raisedMs(a)) });
    });
    ((E.data.dataCentre || {}).work || []).forEach(w =>
      add({ type: 'work', asset: w.asset, what: E.t('dc.nn.work'), time: clock(E, now - w.startedAgo * 60000), wo: w.wo }));
    open(E).filter(a => C().alarmShelved(a)).forEach(a => {
      const until = (a.shelved && a.shelved.until) || a.shelvedUntil;
      add({ type: 'shelved', asset: a.asset, what: until ? t(E, 'dc.nn.shelved', { t: clock(E, until) }) : '', time: '' });
    });
    return rows;
  }

  function notNormal(E){
    const rows = notNormalRows(E);
    const mark = r => r.type === 'alarm' ? priority(r.alarm)
      : r.type === 'work' ? `<span class="dcPlanned">${esc(E.t('dc.nn.planned'))}</span>` : '<span class="ekPriIc" aria-hidden="true"></span>';
    const body = rows.map(r => `<button type="button" class="ekNNRow" data-row="${r.type}"${r.type === 'shelved' ? ' data-shelved="1"' : ''} ${openAsset(r.asset)}>${mark(r)}
      <span class="ekNNName" dir="ltr">${esc(r.asset)}</span><span class="ekNNWhat"${r.wo ? ` title="${esc(r.wo)}"` : ''}>${esc(r.what)}</span><span class="ekNNTime">${esc(r.time)}</span></button>`).join('');
    return `<section class="ekNN dcNN"${C().kpiAttrs ? C().kpiAttrs('widget.overview.alarmsPanelT') : ''}>
      <h3 class="ovtitle"><span data-dashboard-kpi-label>${esc(E.t('dc.nn.t'))}</span><b class="ekNNCount">${rows.length}</b>${info(E, [E.t('dc.nn.i')], 'dc-nn')}</h3>
      ${body || `<p class="ekNNNone">${esc(E.t('dc.nn.none'))}</p>`}</section>`;
  }

  /* ------------------------------------------------------------- data halls */
  function hallCard(E, hall){
    const dc = E.data.dataCentre;
    const alarms = active(E).filter(a => hallOf(E, a.asset) === hall.id);
    const top = worst(alarms);
    const count = !alarms.length ? '' : alarms.length === 1 ? E.t('dc.h.al1') : t(E, 'dc.h.al', { n: alarms.length });
    const single = hall.feeds.length < 2;
    const line = single && hall.planned ? t(E, 'dc.h.planned', { feed: hall.feeds })
      : [t(E, 'dc.h.line', { c: num(hall.inletC, 1) }), count].filter(Boolean).join(' · ');
    const lines = [
      t(E, 'dc.h.band', { c: num(hall.inletC, 1), lo: dc.band.recommendedC[0], hi: dc.band.recommendedC[1] }),
      hall.racksAbove ? t(E, 'dc.h.over', { n: hall.racksAbove }) : '',
      single ? t(E, 'dc.h.single', { feed: hall.feeds }) : E.t('dc.h.dual'),
      count, t(E, 'dc.h.room', { p: num(hall.powerHeadKw), c: num(hall.coolHeadKw) })
    ];
    const share = Math.max(0, Math.min(100, hall.itKw / (hall.capKw || 1) * 100));
    return `<div class="dcHall" data-hall="${esc(hall.id)}">
      <div class="dcHallN"><span class="dcDot" data-tone="${top ? top.sev : 'ok'}" aria-hidden="true"></span><span>${esc(word(E, hall))}</span>
        ${single && !hall.planned ? `<span class="dcFeed">${esc(t(E, 'dc.h.one', { feed: hall.feeds }))}</span>` : ''}${info(E, lines, 'dc-hall-' + hall.id)}</div>
      <div class="dcHallV"><b>${esc(num(hall.itKw))}</b> / ${esc(num(hall.capKw))} ${esc(E.t('dc.u.kW'))}</div>
      <div class="dcBar" aria-hidden="true"><i style="inline-size:${share.toFixed(1)}%"></i></div>
      <div class="dcHallL"${hall.inletC > dc.band.recommendedC[1] ? ' data-hot="1"' : ''}>${esc(line)}</div></div>`;
  }

  function halls(E){
    const dc = E.data.dataCentre;
    return `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.h.t'))}</span>${info(E, [E.t('dc.h.i')], 'dc-halls')}</div>
      ${dc ? dc.halls.map(h => hallCard(E, h)).join('') : `<p class="dcNone">${esc(E.t('dc.none'))}</p>`}</div>`;
  }

  /* ------------------------------------------------------------- site alarms */
  function siteAlarms(E){
    const all = active(E);
    const serious = all.filter(a => a.sev === 'critical' || a.sev === 'high');
    const roots = serious.filter(a => !a.causedBy).sort(worstFirst);
    const withEffects = roots.filter(r => serious.some(a => a.causedBy === r.asset));
    const others = roots.filter(r => !withEffects.includes(r));
    const meta = !serious.length ? ''
      : withEffects.length === 1 && others.length
        ? t(E, 'dc.al.after', { t: serious.length, g: serious.length - roots.length, root: withEffects[0].asset, other: others.map(a => a.asset).join(', ') })
        : t(E, 'dc.al.count', { t: serious.length });
    const rows = roots.map(a => `<button type="button" class="dcAl" ${openAsset(a.asset)}>${priority(a)}
      <span class="dcAlTag" dir="ltr">${esc(a.asset)}</span><span class="dcAlText">${esc((E.lang === 'ar' ? a.plainAr : a.plainEn) || '')}</span><span class="ekNNTime">${esc(clock(E, raisedMs(a)))}</span></button>`).join('');
    return `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.al.t'))}</span></div>
      ${meta ? `<p class="dcMeta">${esc(meta)}</p>` : ''}${rows || `<p class="alempty">${esc(E.t('dc.al.none'))}</p>`}
      ${alarmCenterOn() ? `<button type="button" class="btnG btnSm dcMore" ${goAlarms}>${esc(t(E, 'dc.al.center', { n: all.length }))}</button>` : ''}</div>`;
  }

  P.WIDGETS.dcPanel = E => C().modShell(E, E.t('dc.ov.panel'), '', C().mkEye ? C().mkEye(E) : '',
    notNormal(E) + halls(E) + siteAlarms(E), 'alarms', true);

  /* ------------------------------------------------------------ power chain */
  const nowText = (E, group) => {
    const since = group.sinceAgo != null ? clock(E, E.nowMs() - group.sinceAgo * 60000) : '';
    return fill(word(E, group, 'now') || word(E, group), { t: since });
  };
  /* the halls tile: a hall on one feed, with its planned window when there is one */
  function hallFeeds(E){
    const dc = E.data.dataCentre, now = E.nowMs();
    const single = dc.halls.filter(h => h.feeds.length < 2);
    if(!single.length) return E.t('dc.pc.hallsAll');
    return single.map(h => {
      const w = (dc.work || []).find(x => x.hall === h.id);
      return w ? t(E, 'dc.pc.hallWin', { hall: word(E, h), f: h.feeds, a: clock(E, now - w.startedAgo * 60000), b: clock(E, now + w.endsIn * 60000), wo: w.wo })
        : t(E, 'dc.red.single', { hall: word(E, h), feed: h.feeds });
    }).join(', ');
  }

  /* the banner, worst first: every active alarm on a unit of the chain; on a unit of a redundancy group (a chiller) only
     an alarm that takes it out of service (tripped, stopped, degraded), or one that does not say; then the open work windows */
  const OUT = ['tripped', 'stopped', 'degraded'];
  function powerBanner(E){
    const dc = E.data.dataCentre;
    const chain = new Set(dc.power.nodes.map(n => n.id).concat(dc.power.gens.units.map(u => u.id)));
    const groups = new Set([].concat(...dc.redundancy.map(g => g.assets)));
    const alarms = active(E).filter(a => chain.has(a.asset) || (groups.has(a.asset) && (!a.kind || OUT.includes(a.kind)))).sort(worstFirst);
    const items = alarms.map(a => `<button type="button" class="dcBanItem" ${openAsset(a.asset)}>${priority(a)}<span dir="ltr">${esc(a.asset)}</span> <span>${esc((E.lang === 'ar' ? a.shortAr || a.plainAr : a.shortEn || a.plainEn) || '')}</span></button>`)
      .concat((dc.work || []).map(w => `<button type="button" class="dcBanItem" ${openAsset(w.asset)}><span class="dcPlanned">${esc(E.t('dc.pc.planned'))}</span><span dir="ltr">${esc(w.asset)} ${esc(w.wo)}</span></button>`));
    if(!items.length){
      const state = dc.redundancy.map(g => E.t('dc.red.' + g.id) + ' ' + nowText(E, g)).concat(E.t('dc.pc.hallsT') + ' ' + hallFeeds(E)).join('; ');
      return `<div class="dcBanner" data-sev="ok">${esc(t(E, 'dc.pc.normal', { s: state }))}</div>`;
    }
    return `<div class="dcBanner" data-sev="${alarms.length ? esc(alarms[0].sev) : 'planned'}">${items.join('')}</div>`;
  }

  /* one tile per redundancy group: neutral with its words; coloured, and opening the record, while an alarm stands on it */
  function powerTiles(E){
    const dc = E.data.dataCentre;
    const tile = (id, text, note, alarm) => `<div class="dcTile"${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}>
      <div class="dcH"><span>${esc(E.t(id))}</span>${info(E, [note], 'dc-pc-' + id)}</div>
      ${alarm ? `<button type="button" class="dcTileV" ${openAsset(alarm.asset)}>${esc(text)}</button>` : `<p class="dcTileV">${esc(text)}</p>`}</div>`;
    return `<div class="dcTiles">${dc.redundancy.map(g => tile('dc.red.' + g.id, nowText(E, g), word(E, g), worst(active(E).filter(a => g.assets.includes(a.asset)))))
      .join('')}${tile('dc.red.halls', hallFeeds(E), E.t('dc.h.i'), null)}</div>`;
  }

  /* the drawing: five columns left to right in both languages (a power flow drawing), in one SVG */
  const COLS = ['sources', 'transfer', 'ups', 'pdu', 'halls'];
  const W = 1040, TOP = 34, NODE_W = 184, LINE = 15, GAP = (W - NODE_W) / (COLS.length - 1);
  function nodeLines(E, n, tr){
    const dc = E.data.dataCentre, work = (dc.work || []).find(w => w.asset === n.id);
    if(n.kind === 'gens'){
      const g = dc.power.gens;
      return [t(E, 'dc.pc.gens', { r: g.ready, n: g.total }), t(E, 'dc.pc.gensState', { s: g.spare })];
    }
    if(n.kind === 'hall'){
      const h = dc.halls.find(x => x.id === n.hall);
      return [word(E, h), h.feeds.length < 2 ? t(E, 'dc.pc.hallOne', { v: num(h.itKw), f: h.feeds }) : t(E, 'dc.pc.of', { v: num(h.itKw), c: num(h.capKw) })]
        .concat(tr && tr.hall === n.hall ? [tr.rack.id] : []);
    }
    if(n.kind === 'board') return [E.t('dc.pc.board'), n.id + ': ' + E.t('dc.pc.boardIn'), t(E, 'dc.pc.boardKw', { v: num(n.kw) })];
    if(work) return [n.id, t(E, 'dc.pc.work', { wo: work.wo })];
    const lines = [n.id];
    if(n.capKw) lines.push(t(E, 'dc.pc.of', { v: num(n.kw), c: num(n.capKw) }));
    else if(n.kwIn != null) lines.push(t(E, 'dc.pc.in', { f: n.feed, v: num(n.kwIn) }));
    else if(n.kw != null) lines.push(t(E, 'dc.pc.load', { v: num(n.kw), p: n.pct, f: n.feed }));
    if(n.batteryMin != null) lines.push(t(E, 'dc.pc.battery', { m: n.batteryMin }));
    return lines;
  }
  /* the drawings stay left to right in both languages; an Arabic line inside them still reads right to left */
  const rtl = (E, s) => E.lang === 'ar' ? '‫' + s + '‬' : s;
  /* the alarm marker on a node's corner, in the alarm's priority colour */
  const markAt = (alarm, x, y) => alarm ? `<g transform="translate(${x},${y})"><circle r="9" class="dcNodeMark" data-sev="${esc(alarm.sev)}"/><text y="4" text-anchor="middle" class="dcNodeMarkT">!</text></g>` : '';
  /* a drawing's width at the present zoom: 1 fits the card */
  const zoomStyle = (E, minPx) => { const z = E.state.dcZoom || 1; return `style="inline-size:${(z * 100).toFixed(0)}%;min-inline-size:${Math.round(minPx * z)}px"`; };
  const pathAttr = (tr, key) => tr && tr.on[key] ? ` data-path="${tr.on[key]}"` : '';
  function powerDrawing(E, tr){
    const dc = E.data.dataCentre, P0 = dc.power;
    const g = P0.gens, gensExtra = 2 * 22 + g.notes.length * 2 * LINE + 6;
    const box = {}, height = [];
    COLS.forEach((c, col) => {
      const nodes = P0.nodes.filter(n => n.col === col);
      const sizes = nodes.map(n => 12 + nodeLines(E, n, tr).length * LINE + (n.kind === 'gens' ? gensExtra : 0));
      height[col] = sizes.reduce((a, b) => a + b, 0) + (nodes.length - 1) * 14;
      box[col] = { nodes, sizes };
    });
    const H = Math.max(560, ...height.map(h => h + 40)) + TOP;
    const pos = {};
    COLS.forEach((c, col) => {
      const { nodes, sizes } = box[col], free = (H - TOP - height[col]) / (nodes.length + 1);
      let y = TOP + free;
      nodes.forEach((n, i) => { pos[n.id] = { x: col * GAP, y, h: sizes[i], n }; y += sizes[i] + 14 + free; });
    });
    const links = P0.links.map(([from, to, state]) => {
      const a = pos[from], b = pos[to]; if(!a || !b) return '';
      const x1 = a.x + NODE_W, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2;
      return `<path class="dcLink" data-state="${state || 'on'}"${pathAttr(tr, from + '>' + to)} d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`;
    }).join('');
    const nodes = Object.values(pos).map(({ x, y, h, n }) => {
      const alarm = worst(active(E).filter(a => a.asset === n.id));
      const work = (dc.work || []).find(w => w.asset === n.id);
      const lines = nodeLines(E, n, tr);
      const text = lines.map((l, i) => `<text x="${x + 10}" y="${y + 20 + i * LINE}" class="${i === 0 ? 'dcNodeT' : 'dcNodeS'}"${i === 0 && !n.kind ? ' data-tag="1"' : ''}>${rtl(E, esc(l))}</text>`).join('');
      let extra = '';
      if(n.kind === 'gens'){
        const top = y + 14 + lines.length * LINE;
        extra = g.units.map((u, i) => `<rect class="dcGen" ${openAsset(u.id)} x="${x + 10 + (i % 6) * 24}" y="${top + Math.floor(i / 6) * 22}" width="18" height="16" rx="2"><title>${esc(u.id)}</title></rect>`).join('')
          + g.notes.map((note, i) => `<text x="${x + 14}" y="${top + 58 + i * 2 * LINE}" class="dcNodeS" dir="ltr">• ${esc(note.asset)}</text><text x="${x + 22}" y="${top + 58 + LINE + i * 2 * LINE}" class="dcNodeS">${rtl(E, esc(word(E, note)))}</text>`).join('');
      }
      const act = n.kind === 'gens' || n.kind === 'board' ? '' : n.kind === 'hall' ? '' : ` ${openAsset(n.id)}`;
      return `<g class="dcNode"${act} data-kind="${n.kind || 'unit'}"${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}${work ? ' data-work="1"' : ''}${n.kind === 'board' ? ' data-work="1"' : ''}${pathAttr(tr, n.id)}>
        <rect x="${x}" y="${y}" width="${NODE_W}" height="${h}" rx="6"/>${text}${extra}${markAt(alarm, x + NODE_W - 10, y - 6)}</g>`;
    }).join('');
    const heads = COLS.map((c, col) => `<text x="${col * GAP}" y="14" class="dcColT">${esc(E.t('dc.pc.col.' + c).toLocaleUpperCase())}</text>`).join('');
    return `<svg class="dcChain" dir="ltr"${tr ? ' data-trace="1"' : ''} ${zoomStyle(E, 900)} viewBox="-4 0 ${W + 8} ${H}" role="img" aria-label="${esc(E.t('dc.pc.title'))}">${heads}${links}${nodes}</svg>`;
  }
  const lineLegend = (E, tr) => `<div class="dcLegend"><span data-state="on">${esc(E.t('dc.pc.leg.on'))}</span><span data-state="standby">${esc(E.t('dc.pc.leg.standby'))}</span><span data-state="off">${esc(E.t('dc.pc.leg.off'))}</span>${tr
    ? `<span data-state="pathA">${esc(E.t('dc.pc.leg.a'))}</span><span data-state="pathB">${esc(E.t('dc.pc.leg.b'))}</span>` : ''}</div>`;

  /* ------------------------------------------------------------- rack trace */
  /* both feed paths of one rack, from the chain's own links: the PDU of its hall and feed, the UPS before it, the
     transfer switch before that and its sources. A path is broken where a link is off (open, or in a work window). */
  function rackOf(E, id){
    const th = ((E.data.dataCentre || {}).thermal || { halls: [] }).halls;
    for(const h of th) for(const r of h.rows){ const k = r.racks.find(x => x.id === id); if(k) return { hall: h.hall, row: r.id, rack: k }; }
    return null;
  }
  function traceOf(E, id){
    const dc = E.data.dataCentre, at = dc && dc.power && dc.thermal && rackOf(E, id);
    if(!at) return null;
    const P0 = dc.power, hall = dc.halls.find(h => h.id === at.hall);
    const into = nid => P0.links.filter(l => l[1] === nid).map(l => l[0]);
    const stateOf = (a, b) => { const l = P0.links.find(x => x[0] === a && x[1] === b); return l ? l[2] || 'on' : 'on'; };
    const paths = ['A', 'B'].map(f => {
      const pdu = P0.nodes.find(n => n.type === 'pdu' && n.hall === at.hall && n.feed === f);
      if(!pdu) return null;
      const ups = into(pdu.id)[0], ats = ups && into(ups)[0];
      const steps = (ats ? into(ats).map(src => ({ a: src, b: ats })) : []).concat([{ a: ats, b: ups }, { a: ups, b: pdu.id }, { a: pdu.id, b: 'hall:' + at.hall, strip: true }])
        .filter(s => s.a && s.b).map(s => Object.assign(s, { state: stateOf(s.a, s.b) }));
      const ok = !steps.some(s => s.state === 'off');
      return { feed: f, pdu, steps, ok, work: ok ? null : (dc.work || []).find(w => w.asset === pdu.id) || null,
        strip: hall.feeds.includes(f) ? +(at.rack.kw / hall.feeds.length).toFixed(1) : 0 };
    }).filter(Boolean);
    /* what each path lights in a drawing: its nodes and links, "AB" where both pass */
    const on = {};
    const mark = (key, f) => { on[key] = on[key] && on[key] !== f ? 'AB' : f; };
    paths.forEach(p => p.steps.forEach(s => { mark(s.a, p.feed); mark(s.b, p.feed); mark(s.a + '>' + s.b, p.feed); }));
    return Object.assign(at, { paths, on });
  }
  const hhmmss = ms => { const d = new Date(ms); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(v => String(v).padStart(2, '0')).join(':'); };
  const hhmm = ms => hhmmss(ms).slice(0, 5);
  function traceStep(E, p, s){
    const dc = E.data.dataCentre, node = id => dc.power.nodes.find(n => n.id === id) || {}, now = E.nowMs();
    if(s.state === 'off') return p.work
      ? t(E, 'dc.tr.winT', { f: p.feed, a: hhmm(now - p.work.startedAgo * 60000), b: hhmm(now + p.work.endsIn * 60000), wo: p.work.wo }) : E.t('dc.tr.open');
    if(s.state === 'standby') return E.t('dc.tr.standby');
    if(node(s.a).type === 'util') return t(E, 'dc.tr.onUtil', { v: num(node(s.b).kwIn) });
    if(s.strip) return t(E, 'dc.tr.closedKw', { v: num(p.strip, 1) });
    return t(E, 'dc.tr.closed', { v: num(node(s.b).kw), p: node(s.b).pct });
  }
  function traceCard(E, tr){
    const dc = E.data.dataCentre, hall = dc.halls.find(h => h.id === tr.hall);
    const bad = tr.paths.filter(p => !p.ok), why = p => E.t(p.work ? 'dc.tr.win' : 'dc.tr.out');
    const state = !bad.length ? E.t('dc.tr.both') : bad.length < tr.paths.length
      ? t(E, 'dc.tr.single', { f: bad.map(p => p.feed).join(', '), w: why(bad[0]) }) : t(E, 'dc.tr.none', { w: why(bad[0]) });
    const name = (s, p) => [(dc.power.nodes.find(n => n.id === s.a) || {}).kind === 'gens' ? E.t('dc.tr.genbus') : s.a,
      s.strip ? t(E, 'dc.tr.strip', { f: p.feed }) : s.b];
    const path = p => `<section class="dcTrPath" data-feed="${p.feed}"><h4><i aria-hidden="true"></i>${esc(t(E, 'dc.tr.path', { f: p.feed }))}
        <span>${esc(p.ok ? E.t('dc.tr.ok') : p.work ? t(E, 'dc.tr.planned', { wo: p.work.wo }) : E.t('dc.tr.broken'))}</span></h4>
      ${p.steps.map(s => `<div class="dcTrStep" data-state="${s.state}"><span dir="ltr">${name(s, p).map(v => `<bdi${/[A-Z]{2,}-/.test(v) ? ' class="dcId"' : ''}>${esc(v)}</bdi>`).join(' › ')}</span><b>${esc(traceStep(E, p, s))}</b></div>`).join('')}</section>`;
    return `<aside class="dcSide alcard" aria-label="${esc(E.t('dc.tr.t'))}"><div class="dcH"><span class="alcardt">${esc(E.t('dc.tr.t'))}</span>${info(E, [E.t('dc.tr.i')], 'dc-tr')}</div>
      <p class="dcTrWho"><button type="button" class="dcTrRack" dir="ltr" ${openAsset(tr.rack.id)}>${esc(tr.rack.id)}</button> ${esc(t(E, 'dc.tr.where', { hall: word(E, hall), r: tr.row }))}</p>
      <p class="dcTrState" data-ok="${bad.length ? 0 : 1}">${esc(state)}</p>
      <div class="dcTrBtns"><button type="button" class="btnG btnSm" data-act="dcTrClear">${esc(E.t('dc.tr.clear'))}</button>
        <button type="button" class="btnG btnSm" data-act="dcOpenRack" data-hall="${esc(tr.hall)}" data-row="${esc(tr.row)}">${esc(E.t('dc.tr.openRack'))}</button></div>
      <div class="dcTrPaths">${tr.paths.map(path).join('')}</div></aside>`;
  }
  /* Room, Row, Rack: each opens the next; a rack draws its trace */
  function tracePicker(E, tr){
    const dc = E.data.dataCentre, hallId = E.state.dcTrHall || (tr && tr.hall), rowId = E.state.dcTrRow || (tr && tr.row);
    const th = hallId && thermalOf(E, hallId), row = th && th.rows.find(r => r.id === rowId);
    const opt = (v, label, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(label)}</option>`;
    const sel = (act, key, on, options) => `<select class="dcSel" data-chg="${act}" aria-label="${esc(E.t(key))}"${on ? '' : ' disabled'}>${opt('', E.t(key), false)}${options}</select>`;
    return `<div class="dcTrPick"><span>${esc(E.t('dc.tr.l'))}</span>
      ${sel('dcTrHall', 'dc.tr.room', true, dc.halls.map(h => opt(h.id, word(E, h), h.id === hallId)).join(''))}
      ${sel('dcTrRow', 'dc.tr.row', !!th, th ? th.rows.map(r => opt(r.id, t(E, 'dc.th.row', { r: r.id }), r.id === rowId)).join('') : '')}
      ${sel('dcTrRack', 'dc.tr.rack', !!row, row ? row.racks.map(k => opt(k.id, k.id, tr && k.id === tr.rack.id)).join('') : '')}</div>`;
  }
  const ZOOM_ICON = {
    out: '<path d="M4 8h8"/>',
    in: '<path d="M4 8h8M8 4v8"/>',
    reset: '<path d="M3.5 8a4.5 4.5 0 1 0 1.3-3.2"/><path d="M3 2.5v3h3"/>'
  };
  const zoomBar = E => `<div class="dcZoom"><button type="button" class="dcZb dcFit" data-act="dcZoom" data-v="fit">${esc(E.t('dc.z.fit'))}</button>${['out', 'in', 'reset'].map(v =>
    `<button type="button" class="dcZb" data-act="dcZoom" data-v="${v}" aria-label="${esc(E.t('dc.z.' + v))}" title="${esc(E.t('dc.z.' + v))}"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">${ZOOM_ICON[v]}</svg></button>`).join('')}</div>`;

  /* ---------------------------------------------------------------- thermal */
  const thermalOf = (E, hallId) => ((E.data.dataCentre || {}).thermal || { halls: [] }).halls.find(h => h.hall === hallId);
  const racksOf = th => [].concat(...th.rows.map(r => r.racks));
  /* a rack's band from the site's envelope: the same limits the alarms use */
  function band(E, k){
    const b = E.data.dataCentre.band;
    if(k.stale) return 'stale';
    return k.inletC > b.allowableC ? 'crit' : k.inletC > b.recommendedC[1] ? 'high' : k.inletC < b.recommendedC[0] ? 'low' : 'ok';
  }
  const hallTone = (E, hallId) => { const a = worst(active(E).filter(x => hallOf(E, x.asset) === hallId)); return a ? a.sev : 'ok'; };
  function hotRows(E){
    const dc = E.data.dataCentre, out = [];
    dc.thermal.halls.forEach(th => th.rows.forEach(row => {
      const over = row.racks.filter(k => !k.stale && k.inletC > dc.band.recommendedC[1]);
      if(!over.length) return;
      const top = over.slice().sort((a, b) => b.inletC - a.inletC)[0];
      out.push({ hall: th.hall, row: row.id, top, rose: row.racks.filter(k => k.rose).length });
    }));
    return out.sort((a, b) => b.top.inletC - a.top.inletC).slice(0, 5);
  }
  function legend(E){
    const sw = k => `<span class="dcSw" data-band="${k}"><i></i>${esc(E.t('dc.th.band.' + k))}</span>`;
    return `<section class="dcLeg"><div class="dcH"><span>${esc(E.t('dc.th.legend'))}</span>${info(E, [E.t('dc.th.legendI')], 'dc-th-leg')}</div>
      <div class="dcSws">${['ok', 'high', 'crit', 'low'].map(sw).join('')}<span class="dcSw" data-band="stale"><i></i>${esc(E.t('dc.th.stale'))}</span><span class="dcSw dcRoseSw"><i></i>${esc(E.t('dc.th.rose'))}</span></div></section>`;
  }
  function thermalChooser(E){
    const dc = E.data.dataCentre, sel = E.state.dcHall && dc.halls.find(h => h.id === E.state.dcHall);
    if(!sel) return `<div class="dcHallList">${dc.halls.map(h => {
      const th = thermalOf(E, h.id), racks = th ? racksOf(th) : [];
      const over = racks.filter(k => !k.stale && k.inletC > dc.band.recommendedC[1]).length;
      const top = Math.max(...racks.filter(k => !k.stale).map(k => k.inletC));
      return `<button type="button" class="dcHallRow" data-act="dcHall" data-v="${esc(h.id)}" data-sev="${hallTone(E, h.id)}">
        <span class="dcHallRowN">${esc(word(E, h))}</span><b>${esc(num(top, 1) + ' ' + unitWord(E, '°C'))}</b>
        <span class="dcHallRowS">${esc(over ? t(E, 'dc.h.over', { n: over }) : E.t('dc.th.within'))}</span></button>`;
    }).join('')}</div>`;
    const th = thermalOf(E, sel.id), row = th && th.rows.find(r => r.id === E.state.dcRow);
    const crumbs = `<p class="dcCrumb"><button type="button" class="dcBack" data-act="dcHall" data-v="">${esc(E.t('dc.th.site'))}</button> › <b>${esc(word(E, sel))}</b></p>`;
    const chips = th ? `<div class="dcChips">${th.rows.map(r => `<button type="button" class="dcChip" data-act="dcRow" data-v="${esc(r.id)}" aria-pressed="${!!row && row.id === r.id}">${esc(r.id)}</button>`).join('')}</div>` : '';
    const racks = row ? `<div class="dcRackGrid" role="list" aria-label="${esc(t(E, 'dc.th.row', { r: row.id }))}">${row.racks.map(k => `<button type="button" role="listitem" class="dcRack" data-band="${band(E, k)}"${k.rose ? ' data-rose="1"' : ''} ${openAsset(k.id)} title="${esc(k.id)}">
        <span dir="ltr">${esc(k.id.slice(-3))}</span><b>${k.stale ? '--' : esc(num(k.inletC, 1))}</b></button>`).join('')}</div>`
      : `<p class="dcNone">${esc(E.t('dc.th.chooseRow'))}</p>`;
    return crumbs + chips + racks;
  }
  function hotSpots(E){
    const rows = hotRows(E), dc = E.data.dataCentre;
    return `<section class="dcHot"><h3 class="dcHotT">${esc(E.t('dc.th.hot'))}</h3>${rows.length ? rows.map(r => {
      const hall = dc.halls.find(h => h.id === r.hall);
      return `<button type="button" class="dcHotRow" data-act="dcRow" data-hall="${esc(r.hall)}" data-v="${esc(r.row)}" data-sev="${band(E, r.top) === 'crit' ? 'critical' : 'high'}">
        <span>${esc(t(E, 'dc.th.hotRow', { hall: word(E, hall), r: r.row }))}</span><b>${esc(num(r.top.inletC, 1) + ' ' + unitWord(E, '°C'))}</b>
        <span class="dcHallRowS" dir="auto">${esc(r.rose ? t(E, 'dc.th.hotRose', { rack: r.top.id, n: r.rose }) : r.top.id)}</span></button>`;
    }).join('') : `<p class="dcNone">${esc(E.t('dc.th.noHot'))}</p>`}</section>`;
  }
  P.WIDGETS.dcThermalSummary = E => {
    const dc = E.data.dataCentre;
    const inner = dc && dc.thermal ? thermalChooser(E) + legend(E) + hotSpots(E) : `<p class="dcNone">${esc(E.t('dc.none'))}</p>`;
    return C().summaryShell(E, E.t('dc.th.t'), `<div class="dcThermal">${inner}</div>`);
  };

  function hallDetail(E, hall){
    const dc = E.data.dataCentre, th = thermalOf(E, hall.id), racks = th ? racksOf(th).filter(k => !k.stale) : [];
    const over = racks.filter(k => k.inletC > dc.band.recommendedC[1]).length;
    const limit = dc.thermal.supplyLimitC;
    const line = (key, value, tone) => `<div class="dcKv"${tone ? ` data-sev="${tone}"` : ''}><span>${esc(E.t(key))}</span><b>${esc(value)}</b></div>`;
    return `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(word(E, hall))}</span>
        <button type="button" class="dcBack" data-act="dcHall" data-v="">${esc(E.t('dc.th.site'))}</button></div>
      ${line('dc.th.supply', t(E, 'dc.th.supplyV', { v: num(th.supplyC, 1), l: num(limit, 1), s: E.t(th.supplyC > limit ? 'dc.th.above' : 'dc.th.below') }), th.supplyC > limit ? 'high' : '')}
      ${line('dc.th.it', num(hall.itKw) + ' ' + E.t('dc.u.kW'))}
      ${line('dc.th.worst', num(Math.max(...racks.map(k => k.inletC)), 1) + ' ' + unitWord(E, '°C'), over ? 'high' : '')}
      ${line('dc.th.over', String(over))}
      ${line('dc.th.chillers', t(E, 'dc.th.of', { a: dc.thermal.chillers.running, b: dc.thermal.chillers.total }))}
      ${line('dc.th.dew', E.t('dc.th.notMetered'))}
      ${word(E, th, 'note') ? `<p class="dcMeta">${esc(word(E, th, 'note'))}</p>` : ''}</div>`;
  }
  P.WIDGETS.dcThermalPanel = E => {
    const dc = E.data.dataCentre, sel = dc && E.state.dcHall && dc.halls.find(h => h.id === E.state.dcHall);
    const body = !dc ? `<p class="dcNone">${esc(E.t('dc.none'))}</p>`
      : sel ? hallDetail(E, sel)
      : `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.th.pick'))}</span></div>
          ${dc.halls.map(h => hallCard(E, h).replace('<div class="dcHall"', `<div class="dcHall dcPick" data-act="dcHall" data-v="${esc(h.id)}" role="button" tabindex="0"`)).join('')}</div>`;
    return C().modShell(E, E.t(sel ? 'dc.th.hall' : 'dc.h.t'), '', C().mkEye ? C().mkEye(E) : '', body, 'alarms', true);
  };

  /* ------------------------------------------------------------ single line */
  /* the same chain as an electrical single line, top to bottom: the utility, the MV breaker and bus, the transformers,
     the LV board in two sections with its coupler, the generator bus, the transfer switches, the UPS systems
     (rectifier, battery, inverter), the PDU breakers, the PDUs and the halls. Feed A on the left in both languages. */
  const SL_W = 1240;
  function singleLine(E, tr){
    const dc = E.data.dataCentre, P0 = dc.power, S = P0.single || {}, W = SL_W, mid = W / 2;
    const state = (a, b) => { const l = P0.links.find(x => x[0] === a && x[1] === b); return l ? l[2] || 'on' : 'on'; };
    const util = P0.nodes.find(n => n.type === 'util'), gens = P0.nodes.find(n => n.kind === 'gens'), board = P0.nodes.find(n => n.kind === 'board');
    const ats = P0.nodes.filter(n => n.type === 'ats');
    const ups = ['A', 'B'].map(f => P0.nodes.filter(n => n.type === 'ups' && n.feed === f));
    const upsRow = [].concat(ups[0], board ? [board] : [], ups[1]);
    const pdus = [].concat(...dc.halls.map(h => P0.nodes.filter(n => n.type === 'pdu' && n.hall === h.id).sort((a, b) => a.feed.localeCompare(b.feed))));
    const work = id => (dc.work || []).find(w => w.asset === id);
    const alarmOf = id => worst(active(E).filter(a => a.asset === id));
    const T = (x, y, inner, cls, anchor) => `<text x="${x}" y="${y}" class="${cls || 'dcNodeS'}"${anchor ? ` text-anchor="${anchor}"` : ''}>${rtl(E, inner)}</text>`;
    const ass = s => `<tspan class="dcAss">${esc(s)}</tspan> <tspan class="dcA">A</tspan>`;
    const seg = (d, st, key) => `<path class="dcSeg" data-state="${st}"${pathAttr(tr, key)} d="${d}"/>`;
    const dot = (x, y) => `<circle class="dcJoin" cx="${x}" cy="${y}" r="2.6"/>`;
    const sq = (x, y, cls, title) => `<rect class="${cls}" x="${x - 6}" y="${y}" width="12" height="12">${title ? `<title>${esc(title)}</title>` : ''}</rect>`;
    /* a box: its lines (already escaped), the first one the name; units open their record */
    const box = (n, x, y, w, lines, opts) => {
      const o = opts || {}, alarm = n.id && alarmOf(n.id), h = 10 + lines.length * 15;
      return `<g class="dcNode" data-kind="${o.kind || 'unit'}"${o.kind ? '' : ' ' + openAsset(n.id)}${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}${o.dashed ? ' data-work="1"' : ''}${pathAttr(tr, o.key || n.id)}>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>${lines.map((l, i) => T(x + 8, y + 16 + i * 15, l, i === 0 ? 'dcNodeT' : 'dcNodeS')).join('')}${markAt(alarm, x + w - 8, y - 4)}</g>`;
    };
    const out = [];
    const Y = { mvBus: 88, lv: 166, gen: 184, ats: 204, atsBus: 256, ups: 268, rbi: 332, brk: 400, pdu: 420, hall: 480 };
    /* the utility, the MV breaker (not monitored) and the MV bus */
    const xA = Math.round(W * 0.27), xB = Math.round(W * 0.73);
    out.push(box(util, mid - 110, 6, 220, [esc(util.id), esc(t(E, 'dc.pc.of', { v: num(util.kw), c: num(util.capKw) }))]));
    out.push(seg(`M${mid},46 V58 M${mid},70 V${Y.mvBus}`, 'on', ''), `<rect class="dcHatch" x="${mid - 6}" y="58" width="12" height="12"/>`);
    out.push(T(mid - 14, 68, esc(t(E, 'dc.sl.mv', { v: num(util.kw) })), 'dcNodeS', 'end'), T(mid + 14, 68, ass(word(E, S, 'mvBreaker') || '')));
    out.push(seg(`M${xA},${Y.mvBus} H${xB}`, 'on', ''), dot(mid, Y.mvBus), T(xA - 8, Y.mvBus - 4, ass(t(E, 'dc.sl.mvBus', { kv: S.mvKv })), 'dcNodeS', 'end'));
    /* the two transformers and LV incomers, the LV board in two sections and its coupler */
    (S.tx || []).forEach((id, i) => {
      const x = i ? xB : xA, side = i ? 'end' : '', dx = i ? -16 : 16;
      out.push(dot(x, Y.mvBus), seg(`M${x},${Y.mvBus} V97 M${x},129 V140 M${x},152 V${Y.lv}`, 'on', ''),
        `<circle class="dcTx" cx="${x}" cy="106" r="9"/><circle class="dcTx" cx="${x}" cy="120" r="9"/>`, `<rect class="dcHatch" x="${x - 6}" y="140" width="12" height="12"/>`,
        T(x + dx, 106, ass(t(E, 'dc.sl.tx', { id, kv: S.mvKv, v: S.lvV })), 'dcNodeS', side), T(x + dx, 120, ass(E.t('dc.sl.txR')), 'dcNodeS', side),
        T(x + (i ? -12 : 12), 150, ass((S[E.lang === 'ar' ? 'incomersAr' : 'incomersEn'] || [])[i] || ''), 'dcNodeS', side), dot(x, Y.lv));
    });
    out.push(T(16, Y.lv - 6, esc(t(E, 'dc.sl.lv', { v: S.lvV }))), seg(`M16,${Y.lv} H${mid - 8} M${mid + 8},${Y.lv} H${W - 130}`, 'on', ''),
      `<rect class="dcHatch" x="${mid - 6}" y="${Y.lv - 6}" width="12" height="12"/>`, T(mid, Y.lv - 12, ass(S.coupler || ''), 'dcNodeS', 'middle'));
    /* the generators, their breaker (inferred from the transfer switches) and the generator bus, on standby */
    if(gens){
      const g = P0.gens, gx = W - 60;
      out.push(`<g${pathAttr(tr, gens.id)} class="dcGenSym"><circle cx="${gx}" cy="40" r="15"/>${T(gx, 45, 'G', 'dcNodeT', 'middle')}</g>`,
        T(gx - 24, 36, esc(t(E, 'dc.pc.gens', { r: g.ready, n: g.total })), 'dcNodeT', 'end'), T(gx - 24, 51, esc(E.t('dc.sl.standby')), 'dcNodeS', 'end'),
        seg(`M${gx},55 V112 M${gx},124 V${Y.gen}`, 'standby', ''), `<rect class="dcInf" x="${gx - 6}" y="112" width="12" height="12"/>`,
        T(gx - 14, 116, ass(S.genBreaker || ''), 'dcNodeS', 'end'), T(gx - 14, 131, esc(t(E, 'dc.sl.inferred', { a: ats.map(a => a.id).join(', ') })), 'dcNodeS', 'end'),
        seg(`M16,${Y.gen} H${gx}`, 'standby', ''), T(W - 16, Y.gen + 14, esc(E.t('dc.sl.genBus')), 'dcNodeS', 'end'));
    }
    /* the UPS row: feed A, the mechanical board, feed B */
    const slot = W / upsRow.length, centre = {};
    upsRow.forEach((n, i) => { centre[n.id] = Math.round(i * slot + slot / 2); });
    /* the transfer switches over their UPS systems; ATS-M over the board */
    const children = id => P0.links.filter(l => l[0] === id && P0.nodes.some(n => n.id === l[1] && n.type === 'ups')).map(l => l[1]);
    ats.concat(board ? [board] : []).forEach(n => {
      const kids = n.kind === 'board' ? [] : children(n.id);
      const cx = kids.length ? Math.round(kids.reduce((a, k) => a + centre[k], 0) / kids.length) : centre[n.id];
      const w = n.kind === 'board' ? 240 : 180;
      out.push(seg(`M${cx - 30},${Y.lv} V${Y.ats}`, state(util.id, n.id), util.id + '>' + n.id), dot(cx - 30, Y.lv));
      if(gens) out.push(seg(`M${cx + 30},${Y.gen} V${Y.ats}`, state(gens.id, n.id), gens.id + '>' + n.id), dot(cx + 30, Y.gen));
      out.push(n.kind === 'board'
        ? box(n, cx - w / 2, Y.ats, w, [ass(n.id), esc(t(E, 'dc.sl.board', { v: num(n.kw) }))], { kind: 'board' })
        : box(n, cx - w / 2, Y.ats, w, [esc(n.id), esc(t(E, 'dc.pc.in', { f: n.feed, v: num(n.kwIn) }))]));
      if(n.kind === 'board') out.push(seg(`M${cx},${Y.ats + 40} V${Y.ups}`, 'on', ''),
        box(n, cx - 80, Y.ups, 160, [esc(E.t('dc.pc.board')), esc(t(E, 'dc.sl.boardKw', { v: num(n.kw) }))], { kind: 'board', dashed: true, key: '' }));
      else {
        out.push(seg(`M${cx},${Y.ats + 40} V${Y.atsBus}`, 'on', n.id), dot(cx, Y.atsBus));
        kids.forEach(k => out.push(seg(`M${cx},${Y.atsBus} H${centre[k]} V${Y.ups}`, state(n.id, k), n.id + '>' + k)));
      }
    });
    /* each UPS: its box, rectifier, battery and inverter, and its own bus down to its PDU breakers */
    const pduSlot = W / pdus.length, pduX = {};
    pdus.forEach((p, i) => { pduX[p.id] = Math.round(i * pduSlot + pduSlot / 2); });
    [].concat(ups[0], ups[1]).forEach((u, k) => {
      const cx = centre[u.id], busY = 364 + k * 8;
      out.push(box(u, cx - 98, Y.ups, 196, [esc(u.id), esc(t(E, 'dc.pc.load', { v: num(u.kw), p: u.pct, f: u.feed })), esc(t(E, 'dc.pc.battery', { m: u.batteryMin }))]));
      out.push(`<g class="dcRbi"${pathAttr(tr, u.id)}>${['R', 'B', 'I'].map((l, i) => `<rect x="${cx - 42 + i * 30}" y="${Y.rbi}" width="24" height="20" rx="2"/>${T(cx - 30 + i * 30, Y.rbi + 14, l, 'dcNodeS', 'middle')}`).join('')}</g>`,
        seg(`M${cx - 30},${Y.ups + 55} V${Y.rbi} M${cx - 18},${Y.rbi + 10} H${cx - 12} M${cx + 12},${Y.rbi + 10} H${cx + 18}`, 'on', u.id));
      const kids = P0.links.filter(l => l[0] === u.id && pduX[l[1]] != null).map(l => l[1]);
      kids.forEach(p => out.push(seg(`M${cx + 30},${Y.rbi + 20} V${busY} H${pduX[p]} V${Y.brk}`, state(u.id, p), u.id + '>' + p)));
      if(kids.length > 1) out.push(dot(cx + 30, busY));
    });
    /* the PDU breakers (read from the site), the PDUs and the halls */
    pdus.forEach(p => {
      const x = pduX[p.id], st = state(P0.links.find(l => l[1] === p.id)[0], p.id), w = work(p.id);
      out.push(sq(x, Y.brk, 'dcBrk' + (st === 'off' ? ' dcBrkOpen' : ''), E.t(st === 'off' ? 'dc.sl.open' : 'dc.sl.closed')), seg(`M${x},${Y.brk + 12} V${Y.pdu}`, st, ''));
      out.push(box(p, x - pduSlot / 2 + 8, Y.pdu, pduSlot - 16, [esc(p.id), esc(w ? w.wo : t(E, 'dc.sl.pdu', { v: num(p.kw), p: p.pct }))], { dashed: !!w }));
      out.push(seg(`M${x},${Y.pdu + 40} V${Y.hall}`, state(p.id, 'hall:' + p.hall), p.id + '>hall:' + p.hall));
    });
    dc.halls.forEach(h => {
      const mine = pdus.filter(p => p.hall === h.id);
      if(!mine.length) return;
      const x1 = pduX[mine[0].id] - pduSlot / 2 + 8, x2 = pduX[mine[mine.length - 1].id] + pduSlot / 2 - 8;
      const line = h.feeds.length < 2 ? t(E, 'dc.pc.hallOne', { v: num(h.itKw), f: h.feeds }) : t(E, 'dc.pc.of', { v: num(h.itKw), c: num(h.capKw) });
      out.push(box({ id: '' }, x1, Y.hall, x2 - x1, [esc(word(E, h)), esc(line)].concat(tr && tr.hall === h.id ? [esc(tr.rack.id)] : []), { kind: 'hall', key: 'hall:' + h.id }));
    });
    const defs = '<defs><pattern id="dcHatchP" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0 V4" class="dcHatchL"/></pattern></defs>';
    return `<svg class="dcChain dcSl" dir="ltr"${tr ? ' data-trace="1"' : ''} ${zoomStyle(E, 900)} viewBox="0 0 ${W} ${Y.hall + 64}" role="img" aria-label="${esc(E.t('dc.sl.t'))}">${defs}${out.join('')}</svg>`;
  }
  const slLegend = (E, tr) => `<div class="dcLegend dcSlLeg"><span data-k="ass"><b>A</b> ${esc(E.t('dc.sl.lg.ass'))}</span><span data-state="on">${esc(E.t('dc.pc.leg.on'))}</span>
    <span data-state="standby">${esc(E.t('dc.pc.leg.standby'))}</span><span data-state="off">${esc(E.t('dc.pc.leg.off'))}</span><span data-k="read">${esc(E.t('dc.sl.lg.read'))}</span>
    <span data-k="inf">${esc(E.t('dc.sl.lg.inf'))}</span><span data-k="hatch">${esc(E.t('dc.sl.lg.hatch'))}</span><span>${esc(E.t('dc.sl.lg.rbi'))}</span><span>${esc(E.t('dc.sl.lg.tx'))}</span>${tr
    ? `<span data-state="pathA">${esc(E.t('dc.pc.leg.a'))}</span><span data-state="pathB">${esc(E.t('dc.pc.leg.b'))}</span>` : ''}</div>`;

  /* ----------------------------------------------------------- power events */
  /* the last 24 hours' events from the device logs, the latest first; its ladder, step by step, with each source */
  function powerEvents(E){
    const dc = E.data.dataCentre, evs = dc.power.events || [], now = E.nowMs();
    const head = `<div class="dcH"><span class="alcardt">${esc(E.t('dc.ev.t'))}</span>${info(E, [E.t('dc.ev.i')], 'dc-ev')}</div>
      <p class="dcMeta">${esc(!evs.length ? E.t('dc.ev.none') : evs.length === 1 ? E.t('dc.ev.n1') : t(E, 'dc.ev.n', { n: evs.length }))}</p>`;
    if(!evs.length) return `<div class="alcard dcCard dcEv">${head}</div>`;
    const ev = evs[0], base = Math.floor(now / 60000) * 60000 - ev.agoMin * 60000 + (ev.sec || 0) * 1000;
    const at = s => base + s.at * 1000, fin = s => at(s) + s.fin * 1000, eko = s => Math.floor(fin(s) / 60000) * 60000 + 60000;
    const step = key => ev.steps.find(s => s.key === key) || ev.steps[0];
    const lost = step('lost'), back = step('utilBack'), tf = step('transfer'), rt = step('retransfer');
    const gap = back.at - lost.at, open = !E.state.dcEvShut, showed = !!E.state.dcEvShowed;
    const row = t(E, 'dc.ev.row', { a: ev.asset, d: t(E, 'dc.ev.dur', { m: Math.floor(gap / 60), s: gap % 60 }), f: hhmm(at(tf)), to: hhmm(at(rt)) });
    const evRow = `<button type="button" class="dcEvRow" data-act="dcEvLadder" aria-expanded="${open}" title="${esc(E.t(open ? 'dc.ev.close' : 'dc.ev.open'))}">
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="${open ? 'M4 6l4 4 4-4' : 'M6 4l4 4-4 4'}"/></svg><b class="dcMono">${hhmm(at(lost))}</b><span>${esc(row)}</span></button>`;
    if(!open) return `<div class="alcard dcCard dcEv">${head}${evRow}</div>`;
    let body = '';
    ev.steps.forEach((s, i) => {
      body += `<tr><td>${i + 1}</td><td>${esc(word(E, s))} ${info(E, [word(E, s, 'src')], 'dc-ev-' + s.key)}</td>
        <td class="dcMono">${hhmmss(at(s))}</td><td class="dcMono">${hhmmss(fin(s))}</td><td class="dcMono">${hhmmss(eko(s))}</td>
        <td>${esc(E.t('dc.ev.by.' + s.by))}<small dir="${E.lang === 'ar' && s.devicesAr ? 'rtl' : 'ltr'}">${esc((E.lang === 'ar' && s.devicesAr) || s.devices)}</small></td>
        <td><span class="dcSrcs">${s.paths.map(p => `<span class="dcSrc" data-src="${p}">${esc(E.t('dc.ev.p.' + p))}</span>`).join('')}</span></td></tr>`;
      const next = ev.steps[i + 1];
      if(showed && (!next || eko(next) !== eko(s))){
        const first = ev.steps.findIndex(x => eko(x) === eko(s));
        if(i > first) body += `<tr class="dcEvGrp"><td colspan="7">${esc(t(E, 'dc.ev.group', { t: hhmmss(eko(s)), a: first + 1, b: i + 1 }))}</td></tr>`;
      }
    });
    const cols = ['n', 'ev', 'dev', 'fin', 'eko', 'by', 'paths'].map(c => `<th scope="col">${esc(E.t('dc.ev.c.' + c))}</th>`).join('');
    const util = dc.power.nodes.find(n => n.type === 'util') || { kw: 0 };
    const upsKw = dc.power.nodes.filter(n => n.type === 'ups').reduce((sum, n) => sum + (n.kw || 0), 0);
    const run = rt.at - tf.at, batt = tf.at - lost.at;
    const foot = t(E, 'dc.ev.footI', { f: hhmm(at(tf)), to: hhmm(at(rt)), m: Math.round(run / 60), g: num(util.kw * run / 3600), s: batt, b: num(upsKw * batt / 3600, 1) });
    return `<div class="alcard dcCard dcEv">${head}${evRow}
      <div class="dcEvTools"><p><b>${esc(E.t('dc.ev.title'))}</b>${info(E, [E.t('dc.ev.titleI')], 'dc-ev-t')}</p>
        <button type="button" class="btnG btnSm" data-act="dcEvShowed" aria-pressed="${showed}">${esc(E.t('dc.ev.showed'))}</button></div>
      <div class="dcEvWrap"><table class="dcLadder"><thead><tr>${cols}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="dcEvFoot">${esc(E.t('dc.ev.foot'))}${info(E, [foot], 'dc-ev-foot')}</p></div>`;
  }

  /* ------------------------------------------------------------- the page */
  const PC_TABS = ['chain', 'single', 'events'];
  P.WIDGETS.dcPower = E => {
    const dc = E.data.dataCentre;
    const head = `<div class="pwheadrow"><span class="alcardt pgtitle">${esc(E.navName('datacentre', 'power'))}</span></div>`;
    if(!dc || !dc.power) return `<div class="pwarea dcPower" data-pg="dc-power">${head}<p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const tab = PC_TABS.includes(E.state.dcPcTab) ? E.state.dcPcTab : 'chain';
    const tr = tab !== 'events' && E.state.dcTrace ? traceOf(E, E.state.dcTrace) : null;
    const tabs = `<div class="pftabs dcTabs" role="tablist">${PC_TABS.map(id =>
      `<button type="button" class="pftab" role="tab" aria-selected="${id === tab}" data-act="dcPcTab" data-v="${id}">${esc(E.t('dc.pc.tab.' + id))}</button>`).join('')}</div>`;
    let card;
    if(tab === 'events') card = powerEvents(E);
    else {
      const single = tab === 'single';
      const chip = tr ? `<span class="dcTrChip"><b>${esc(E.t('dc.tr.chip'))}</b> <span dir="ltr">${esc(tr.rack.id)}</span>
        <button type="button" class="btnG btnSm" data-act="dcTrClear">${esc(E.t('dc.tr.clear'))}</button></span>` : '';
      card = `<div class="alcard dcCard dcPcCard"><div class="dcH dcPcHead"><span class="alcardt">${esc(E.t(single ? 'dc.sl.t' : 'dc.pc.title'))}</span>${info(E, [E.t(single ? 'dc.sl.i' : 'dc.pc.i')], single ? 'dc-sl' : 'dc-pc')}${chip}
          <span class="dcGrow"></span>${tracePicker(E, tr)}${zoomBar(E)}</div>
        <div class="dcPcBody"><div class="dcDraw">${single ? singleLine(E, tr) : powerDrawing(E, tr)}</div>${tr ? traceCard(E, tr) : ''}</div>
        ${single ? slLegend(E, tr) : lineLegend(E, tr)}</div>`;
    }
    return `<div class="pwarea dcPower" data-pg="dc-power">${powerBanner(E)}${powerTiles(E)}${tabs}${card}</div>`;
  };
})();
