/* Data Centre plug-in: the KPIs page. How efficient the site was over a named period (PUE, CUE, cooling, CO2), how long each
   row's worst rack inlet stayed inside the ASHRAE envelope, how full each room and row is, and the site's energy for the month
   and the year. Loaded after capacity.js (the Utilisation tab reuses its sums) and thermal-rack.js. The sample figures are in
   demo-data.js (`kpi`); the loads of every clock hour are made here from them, and every tile, chart and table adds up the
   same hours. Nothing on the page writes to the plant. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI, CP = window.EKO_DC_CP;
  if(!I || !P || !U || !CP || !CP.calc || P.WIDGETS.dcKpi) return;
  const { esc, t, num, info, active, worstFirst, raisedMs, hhmm, hhmmss, iso, tgDay, hallName, later, showBtn } = U;

  const POINTS = 'UTIL-01 · UPS-1A-OUT · UPS-1B-OUT · UPS-2A-OUT · UPS-2B-OUT';
  const WORDS = [
    ['room', 'Room / POD', 'الغرفة / الحجيرة (POD)'],
    ['roomAll', 'All rooms', 'كل الغرف'],
    ['roomI1', 'A POD is a tagged grouping of rows with its own power and cooling; on this site each room is the module. On a site with PODs the grouping follows the tag, configured per site.', 'POD مجموعة موسومة من الصفوف لها طاقتها وتبريدها؛ في هذا الموقع كل غرفة هي الوحدة. في موقع فيه PODs يتبع التجميع الوسم، ويُضبط لكل موقع.'],
    ['roomI2', 'On this page the choice shows that room\'s rows; the energy figures are the site\'s', 'في هذه الصفحة يعرض الاختيار صفوف تلك الغرفة؛ أرقام الطاقة للموقع كله'],
    ['roomI3', 'Source: site configuration, not a reading', 'المصدر: إعدادات الموقع، وليست قراءة'],
    ['span', '{a} to {b}', '{a} إلى {b}'],
    ['period', 'Period', 'الفترة'],
    ['p1', '1 h', '1 س'],
    ['p24', '24 h', '24 س'],
    ['corr', 'Correlation', 'الارتباط'],
    ['tab.energy', 'Energy', 'الطاقة'],
    ['tab.thermal', 'Thermal', 'الحرارة'],
    ['tab.util', 'Utilisation', 'الاستخدام'],
    ['tab.water', 'Energy and water', 'الطاقة والمياه'],
    ['row', 'Row {r}', 'الصف {r}'],
    ['hl', '{r}, {h}: {s}% of the period above the recommended envelope', '{r}، {h}: {s}% من الفترة فوق النطاق الموصى به'],
    ['hl0', 'Every row within the recommended envelope this period', 'كل الصفوف ضمن النطاق الموصى به في هذه الفترة'],
    ['w1', 'last 60 min', 'آخر 60 دقيقة'],
    ['w24', 'last 24 hours', 'آخر 24 ساعة'],
    ['per1', 'last hour', 'الساعة الأخيرة'],
    ['per24', 'last 24 hours', 'آخر 24 ساعة'],
    ['src', 'Figures from the site\'s points as read by EKO; EKO poll 60 s; plant refresh as the BMS and meters deliver it; period ends at {t}.', 'أرقام من نقاط الموقع كما يقرؤها EKO؛ استقصاء EKO كل 60 ث؛ تحديث المعدات كما تسلّمه أنظمة BMS والعدادات؛ تنتهي الفترة عند {t}.'],
    /* the energy tiles */
    ['pue', 'PUE, {w}', 'PUE، {w}'],
    ['pueS', 'category 1, facility over IT at the UPS output', 'الفئة 1، المنشأة على تقنية المعلومات عند مخرج UPS'],
    ['cue', 'CUE (interim), {w}', 'CUE (مرحلي)، {w}'],
    ['cueU', 'kgCO2e/kWh', 'kgCO2e/kWh'],
    ['cueS', 'grid factor is a stand in', 'معامل الشبكة قيمة بديلة'],
    ['cool', 'Cooling per kW of IT (UPS output)', 'التبريد لكل ك.و من تقنية المعلومات (مخرج UPS)'],
    ['coolU', 'kW/kW', 'ك.و/ك.و'],
    ['coolS', '{s}% of facility power', '{s}% من طاقة المنشأة'],
    ['co2', 'CO2 as calculated', 'CO2 كما حُسب'],
    ['co2U', 't CO2e', 'طن CO2e'],
    ['co2S', 'location based, one grid factor', 'حسب الموقع، بمعامل شبكة واحد'],
    ['wue', 'WUE', 'WUE'],
    ['wueS', 'no source point on this site', 'لا توجد نقطة مصدر في هذا الموقع'],
    ['mwo', 'Mean work order duration (raised to closed), last 90 days', 'متوسط مدة أمر العمل (من الطلب إلى الإغلاق)، آخر 90 يومًا'],
    ['mwoU', 'h', 'س'],
    ['mwoS', '{n} corrective orders closed', '{n} أمر تصحيحي أُغلق'],
    ['i.pue', 'Facility kWh over UPS output kWh, {per}: {a} / {b} kWh', 'kWh المنشأة على kWh مخرج UPS، {per}: {a} / {b} kWh'],
    ['i.pts', 'Points: ' + POINTS, 'النقاط: ' + POINTS],
    ['i.hourly', 'Meters are read every 60 s; EKO sums energy per clock hour; the 1 h period is one hourly interval. (Demo: the engine holds hourly loads.)', 'تُقرأ العدادات كل 60 ث؛ يجمع EKO الطاقة لكل ساعة ساعية؛ فترة الساعة الواحدة فاصل ساعي واحد. (عرض: يحتفظ المحرك بأحمال ساعية.)'],
    ['i.cat', 'Category 1: the IT energy is measured at the UPS output', 'الفئة 1: تُقاس طاقة تقنية المعلومات عند مخرج UPS'],
    ['i.meas', 'Measured at the incomer meter (UTIL-01) and the UPS output meters (UPS-1A, 1B, 2A, 2B), over the period shown.', 'يُقاس عند عداد المدخل (UTIL-01) وعدادات مخرج UPS (UPS-1A و1B و2A و2B) خلال الفترة المعروضة.'],
    ['i.min', 'At this minute: incomer {i} kW, UPS output {u} kW, which divides to {r}. This figure is the hour; the Power chain shows the minute.', 'في هذه الدقيقة: الدخل {i} ك.و، خرج UPS {u} ك.و، وناتج القسمة {r}. هذا الرقم للساعة؛ وسلسلة الطاقة تعرض الدقيقة.'],
    ['i.it', 'The IT load tile, {k} kW, is the racks. The UPS output adds {l} kW of PDU losses. PUE category 1 uses the UPS output.', 'بلاطة حمل تقنية المعلومات، {k} كيلوواط، هي الخزائن. ويضيف مخرج UPS {l} كيلوواط من فواقد PDU. تستخدم الفئة 1 من PUE مخرج UPS.'],
    ['i.stdPue', 'Standard: ISO/IEC 30134-2 (PUE)', 'المعيار: ISO/IEC 30134-2 (PUE)'],
    ['i.stdCue', 'Standard: ISO/IEC 30134-8 (CUE)', 'المعيار: ISO/IEC 30134-8 (CUE)'],
    ['i.stdCool', 'Standard: the reciprocal of the cooling efficiency ratio, ISO/IEC 30134-7 (CER)', 'المعيار: مقلوب نسبة كفاءة التبريد، ISO/IEC 30134-7 (CER)'],
    ['i.stdWue', 'Standard: ISO/IEC 30134-9 (WUE)', 'المعيار: ISO/IEC 30134-9 (WUE)'],
    ['i.srcFac', 'Source: derived from UTIL-01, UPS-1A-OUT to UPS-2B-OUT (EPMS)', 'المصدر: مشتق من UTIL-01 وUPS-1A-OUT إلى UPS-2B-OUT (EPMS)'],
    ['i.srcGen', 'Source: derived from UTIL-01 and the generators (facility sources), UPS-1A-OUT to UPS-2B-OUT (EPMS)', 'المصدر: مشتق من UTIL-01 والمولدات (مصادر المنشأة) وUPS-1A-OUT إلى UPS-2B-OUT (EPMS)'],
    ['i.srcIt', 'Source: derived from UPS-1A-OUT to UPS-2B-OUT (EPMS)', 'المصدر: مشتق من UPS-1A-OUT إلى UPS-2B-OUT (EPMS)'],
    ['i.read', 'Read: {t}, every 60 s', 'القراءة: {t}، كل 60 ث'],
    ['i.cue', 'Grid factor x interim PUE, the same period as the PUE: {f} x {p}', 'معامل الشبكة × PUE المرحلي، الفترة نفسها لـ PUE: {f} × {p}'],
    ['i.factor', 'Grid factor {f} kgCO2e per kWh: a stand-in, to be set from DEWA\'s latest published factor', 'معامل الشبكة {f} kgCO2e لكل kWh: قيمة بديلة، تُضبط من آخر معامل تنشره هيئة كهرباء ومياه دبي'],
    ['i.cool', 'Cooling system (chillers, pumps, fans) kWh over IT kWh at the UPS output (the IT the PUE uses), {per}: {a} / {b} kWh', 'kWh نظام التبريد (المبردات والمضخات والمراوح) على kWh تقنية المعلومات عند مخرج UPS (تقنية المعلومات التي يستخدمها PUE)، {per}: {a} / {b} kWh'],
    ['i.share', 'Cooling share: cooling system kWh over facility kWh, {a} / {b} kWh', 'حصة التبريد: kWh نظام التبريد على kWh المنشأة، {a} / {b} kWh'],
    ['i.cover', 'This ratio covers {per}: cooling and fans {a} kWh over IT at the UPS output {b} kWh, as the PUE. At this minute the racks draw {k} kW.', 'تغطي هذه النسبة {per}: التبريد والمراوح {a} كيلوواط ساعة على تقنية المعلومات عند مخرج UPS {b} كيلوواط ساعة، كما في PUE. في هذه الدقيقة تسحب الخزائن {k} كيلوواط.'],
    ['i.mech', 'The Mechanical board, {m} kW at this minute, is cooling and fans {c} kW plus lighting {h} kW.', 'لوحة الميكانيكا، {m} كيلوواط في هذه الدقيقة، هي التبريد والمراوح {c} كيلوواط مع الإنارة {h} كيلوواط.'],
    ['i.coolPts', 'Points: MCC-CH-A · MCC-CH-B · MCC-FAN · UPS-1A to UPS-2B output (IT at the UPS output)', 'النقاط: MCC-CH-A · MCC-CH-B · MCC-FAN · مخرج UPS-1A إلى UPS-2B (تقنية المعلومات عند مخرج UPS)'],
    ['i.heat', 'Heat removed is taken as the IT load: no heat meter on this site', 'تُؤخذ الحرارة المنزوعة كحمل تقنية المعلومات: لا يوجد عداد حرارة في هذا الموقع'],
    ['i.crah', 'The halls have in-hall cooling units (CRAH), not in the 3D model and with no points on this site; their fans are taken as {p}% of IT (assumed), on MCC-FAN with the roof fans; the CFD case places four at assumed positions', 'في القاعات وحدات تبريد داخلية (CRAH) ليست في النموذج الثلاثي الأبعاد ولا نقاط لها في هذا الموقع؛ تُؤخذ مراوحها {p}% من تقنية المعلومات (مفترض) على MCC-FAN مع مراوح السطح؛ وتضع حالة CFD أربعًا في مواضع مفترضة'],
    ['i.co2', 'Facility kWh x grid factor, {per}: {a} kWh x {f} = {c} t', 'kWh المنشأة × معامل الشبكة، {per}: {a} kWh × {f} = {c} طن'],
    ['i.co2b', 'Basis: location based, one grid factor (the CUE\'s factor, ISO/IEC 30134-8)', 'الأساس: حسب الموقع، بمعامل شبكة واحد (معامل CUE، ISO/IEC 30134-8)'],
    ['i.wue1', 'Needs: the site water meters for cooling and humidification (L per IT kWh)', 'يحتاج: عدادات مياه الموقع للتبريد والترطيب (لتر لكل kWh تقنية معلومات)'],
    ['i.wue2', 'None on this site: its air cooled chillers use no make up water (assumed)', 'لا يوجد في هذا الموقع: مبرداته بتبريد هوائي ولا تستخدم مياه تعويض (مفترض)'],
    ['i.wue3', 'Source: no water meter point on this site', 'المصدر: لا توجد نقطة عداد مياه في هذا الموقع'],
    ['i.mwo1', '**What:** mean work order duration, raised to closed, last 90 days: how long a corrective work order stays open on average.', '**ما هو:** متوسط مدة أمر العمل، من الطلب إلى الإغلاق، آخر 90 يومًا: كم يبقى أمر العمل التصحيحي مفتوحًا في المتوسط.'],
    ['i.mwo2', '**How:** for each corrective order closed in the last 90 days, closed minus raised; the mean over {n} orders.', '**الحساب:** لكل أمر تصحيحي أُغلق في آخر 90 يومًا، الإغلاق ناقص الطلب؛ المتوسط على {n} أمرًا.'],
    ['i.mwo3', '**Counts:** response, waiting for parts and access, repair and testing; not the time from the fault to the order being raised. It is a work order figure, not a mean time to restoration.', '**يشمل:** الاستجابة، وانتظار القطع والوصول، والإصلاح والاختبار؛ ولا يشمل الوقت من العطل حتى طلب الأمر. هو رقم لأوامر العمل، وليس متوسط زمن الاستعادة.'],
    ['i.mwo4', '**Source:** CAFM work order records, read every 15 min (demo data).', '**المصدر:** سجلات أوامر العمل في CAFM، تُقرأ كل 15 دقيقة (بيانات عرض).'],
    /* the chart and the power split */
    ['ch24', 'PUE and where the power goes, last 24 hours', 'PUE وأين تذهب الطاقة، آخر 24 ساعة'],
    ['ch1', 'PUE and where the power goes, {a} to {b}', 'PUE وأين تذهب الطاقة، من {a} إلى {b}'],
    ['chAxis', 'iPUE', 'iPUE'],
    ['chPt', 'PUE {v}, {a} to {b}', 'PUE {v}، من {a} إلى {b}'],
    ['chI1', 'PUE each hour: facility kWh over IT kWh at the UPS output (UTIL-01 over UPS-1A-OUT to UPS-2B-OUT). The bar splits the pinned hour: IT at the UPS output, cooling and fans, UPS and distribution losses (the remainder), other.', 'PUE لكل ساعة: كيلوواط ساعة للمنشأة على كيلوواط ساعة لتقنية المعلومات عند مخرج UPS (UTIL-01 على UPS-1A-OUT إلى UPS-2B-OUT). يقسم الشريط الساعة المثبتة: تقنية المعلومات عند مخرج UPS، والتبريد والمراوح، وفواقد UPS والتوزيع (الباقي)، وغير ذلك.'],
    ['chI2', 'Other is lighting and house load, as the engine holds it. No figure here is new: these are the loads the tiles add up.', 'غيرها هو الإنارة وأحمال المبنى كما يحفظها المحرك. لا يوجد رقم جديد هنا: هذه هي الأحمال التي تجمعها المؤشرات.'],
    ['chI3', 'Source: UTIL-01 and the UPS output meters via EPMS, hourly loads.', 'المصدر: UTIL-01 وعدادات خرج UPS عبر EPMS، أحمال بالساعة.'],
    ['chNote', 'Meters are read every 60 s; EKO sums energy per clock hour; the 1 h period is one hourly interval. (Demo: the engine holds hourly loads.)', 'تُقرأ العدادات كل 60 ث؛ يجمع EKO الطاقة لكل ساعة؛ فترة الساعة الواحدة فاصل ساعي واحد. (عرض: يحتفظ المحرك بأحمال ساعية.)'],
    ['goes', 'Where the facility power goes, {a} to {b} ({v} kW)', 'أين تذهب طاقة المنشأة، من {a} إلى {b} ({v} كيلوواط)'],
    ['gIt', 'IT at the UPS output, hourly', 'تقنية المعلومات عند مخرج UPS، بالساعة'],
    ['gCool', 'Cooling and fans', 'التبريد والمراوح'],
    ['gLoss', 'UPS and distribution losses (remainder)', 'فواقد UPS والتوزيع (الباقي)'],
    ['gOther', 'Other', 'غير ذلك'],
    ['kw', 'kW', 'ك.و'],
    /* thermal */
    ['wT', 'Worst inlet now', 'أعلى دخول الآن'],
    ['wIn', 'within the recommended envelope', 'ضمن النطاق الموصى به'],
    ['wOver', 'above the recommended envelope', 'فوق النطاق الموصى به'],
    ['wOver32', 'above the allowable {a} °C', 'فوق المسموح به {a} °م'],
    ['wWhere', 'row {r}, {h}', 'الصف {r}، {h}'],
    ['wThermal', 'Thermal', 'الحرارة'],
    ['wI1', 'The hottest rack inlet now: the same reading as the Overview and Thermal. Dry bulb alone; the envelope\'s humidity and dew point limits are not checked on this site', 'أعلى دخول خزانة الآن: القراءة نفسها في النظرة العامة وصفحة الحرارة. درجة الحرارة الجافة وحدها؛ حدود الرطوبة ونقطة الندى في النطاق لا تُفحص في هذا الموقع'],
    ['wI2', 'Points: {a} top inlet', 'النقاط: {a} الدخول العلوي'],
    ['wI3', 'Interval: 60 s (DCIM; demo engine)', 'الفاصل: 60 ث (DCIM؛ المحرك التجريبي)'],
    ['wI4', 'Recommended up to {r} °C, A1 allowable {a} °C (ASHRAE TC 9.9).', 'الموصى به حتى {r} °م، والمسموح به للفئة A1 حتى {a} °م (ASHRAE TC 9.9).'],
    ['wI5', 'Source: RK-DC-*-INLET via DCIM', 'المصدر: RK-DC-*-INLET عبر DCIM'],
    ['envT', 'Time in the ASHRAE envelope, by row', 'الوقت ضمن نطاق ASHRAE، حسب الصف'],
    ['since', 'above {c} °C since {t}', 'فوق {c} °م منذ {t}'],
    ['alarmSince', ' · rack alarms since {t}', ' · إنذارات الخزائن منذ {t}'],
    ['kRec', 'Recommended {a} to {b} °C', 'الموصى به {a} إلى {b} °م'],
    ['kAlw', 'Allowable A1 {a} to {b} °C', 'المسموح به A1 {a} إلى {b} °م'],
    ['kOut', 'Outside the allowable (above {a} °C or below {b} °C)', 'خارج المسموح (فوق {a} °م أو دون {b} °م)'],
    ['envI1', 'Share of the {per} each row\'s worst rack inlet spent in each band', 'حصة {per} التي قضاها أعلى دخول خزانة في كل صف ضمن كل نطاق'],
    ['envI2', 'Bands: recommended {a} to {b} °C; allowable A1 {b} to {c} °C (and {d} to {a} °C); above {c} °C', 'النطاقات: الموصى به {a} إلى {b} °م؛ المسموح به A1 {b} إلى {c} °م (و{d} إلى {a} °م)؛ فوق {c} °م'],
    ['envI3', 'Sensor: each rack\'s top front inlet sensor, the hottest of its three', 'المستشعر: مستشعر الدخول الأمامي العلوي لكل خزانة، الأعلى حرارة بين الثلاثة'],
    ['envI4', 'Interval: 60 s; {n} readings per row', 'الفاصل: 60 ث؛ {n} قراءة لكل صف'],
    ['envI5', 'Points: the top inlet sensor of every rack, RK-DC-H1-A01 to RK-DC-H2-F30 (DCIM; demo engine)', 'النقاط: مستشعر الدخول العلوي لكل خزانة، من RK-DC-H1-A01 إلى RK-DC-H2-F30 (DCIM؛ المحرك التجريبي)'],
    ['envI6', 'A sensor not reporting holds its last reading, as on the Thermal page', 'يحتفظ المستشعر الذي لا يرسل بآخر قراءة له، كما في صفحة الحرارة'],
    ['envI7', 'Standard: ASHRAE TC 9.9 thermal guidelines, class A1', 'المعيار: الإرشادات الحرارية ASHRAE TC 9.9، الفئة A1'],
    ['env24', 'Time in the ASHRAE envelope per row, last 24 hours', 'الوقت ضمن غلاف ASHRAE لكل صف، آخر 24 ساعة'],
    ['env24I', 'Each row by its worst rack inlet, minute by minute over the last 24 hours. Bars add up to 100 percent.', 'كل صف بأسوأ مدخل خزانة فيه، دقيقة بدقيقة خلال آخر 24 ساعة. مجموع الأعمدة 100 بالمئة.'],
    /* utilisation */
    ['dD', 'Days to 80 percent power', 'أيام حتى 80 بالمئة من الطاقة'],
    ['dU', 'days', 'يومًا'],
    ['dS', '{h} · range {lo} to {hi} days', '{h} · النطاق {lo} إلى {hi} يومًا'],
    ['dCap', 'Capacity', 'السعة'],
    ['dReuse', 'The Capacity page\'s figure, reused here, not recomputed', 'رقم صفحة السعة، مستخدم هنا دون إعادة حساب'],
    ['dSrc', 'Source: derived from rack strips and hall design records (DCIM)', 'المصدر: مشتق من أشرطة الخزائن وسجلات تصميم القاعات (DCIM)'],
    ['uT', 'Power, cooling and space by room and row', 'الطاقة والتبريد والمساحة حسب الغرفة والصف'],
    ['uWhere', 'Room or row', 'الغرفة أو الصف'],
    ['uPower', 'Power', 'الطاقة'],
    ['uCool', 'Cooling', 'التبريد'],
    ['uSpace', 'Space', 'المساحة'],
    ['uLimit', 'Limit', 'القيد'],
    ['lim.power', 'power', 'الطاقة'],
    ['lim.cooling', 'cooling', 'التبريد'],
    ['lim.space', 'space', 'المساحة'],
    ['uKey', 'Bold: the limit · framed: {p}% or more (the capacity plan\'s line)', 'غامق: القيد · بإطار: {p}% أو أكثر (خط خطة السعة)'],
    ['uI1', 'Each cell: the used share of its design figure, now; the limit is the highest of the three', 'كل خلية: الحصة المستخدمة من رقمها التصميمي، الآن؛ القيد هو الأعلى بين الثلاثة'],
    ['uI2', 'Power: the rack strips A and B summed against the room design {d} kW (each PDU rated {p} kW, each UPS {u} kW)', 'الطاقة: مجموع شريطي الخزائن A وB مقابل تصميم الغرفة {d} ك.و (قدرة كل PDU {p} ك.و، وكل UPS {u} ك.و)'],
    ['uI3', 'Cooling: the IT and the in-hall fans\' heat ({f}% of IT, assumed) against the room cooling design {c} kW', 'التبريد: حرارة تقنية المعلومات ومراوح القاعات ({f}% من تقنية المعلومات، مفترض) مقابل تصميم تبريد الغرفة {c} ك.و'],
    ['uI4', 'Space: racks with equipment against the positions (rack register)', 'المساحة: الخزائن التي فيها معدات مقابل المواضع (سجل الخزائن)'],
    ['uI5', 'A row\'s design figures: its room\'s, pro rata by its positions (assumed)', 'الأرقام التصميمية للصف: أرقام غرفته بالتناسب مع مواضعه (مفترض)'],
    ['uI6', 'The room figures are the Capacity page\'s', 'أرقام الغرف هي أرقام صفحة السعة'],
    ['uI7', 'Interval: rack strips every 60 s (DCIM; demo engine)', 'الفاصل: شرائط الخزائن كل 60 ث (DCIM؛ المحرك التجريبي)'],
    ['uI8', 'Points: strips A and B of every rack, RK-DC-H1-A01 to RK-DC-H2-F30 (DCIM; demo engine)', 'النقاط: الشريطان A وB لكل خزانة، من RK-DC-H1-A01 إلى RK-DC-H2-F30 (DCIM؛ المحرك التجريبي)'],
    ['none', 'No data for this room.', 'لا بيانات لهذه الغرفة.'],
    /* energy and water */
    ['mtdLead', 'Site totals, month to date to {t}; the periods are rows of the table below', 'إجماليات الموقع، من بداية الشهر حتى {t}؛ والفترات صفوف الجدول أدناه'],
    ['fac', 'Facility energy', 'طاقة المنشأة'],
    ['facS', 'month to date, to {t}', 'من بداية الشهر حتى {t}'],
    ['facI', 'Hourly energy into the site, summed from the start of the month to the last full hour: from the utility at UTIL-01 and, while they carry the site, from the generators. The same hours as the 24 hour chart.', 'الطاقة الساعية الداخلة إلى الموقع، مجموعة من بداية الشهر حتى آخر ساعة كاملة: من الشبكة العامة عند UTIL-01، ومن المولدات حين تحمل الموقع. الساعات نفسها في مخطط 24 ساعة.'],
    ['it', 'IT energy', 'طاقة تقنية المعلومات'],
    ['itS', 'month to date, at the UPS output', 'من بداية الشهر، عند مخرج UPS'],
    ['itI', 'The racks and the PDU losses, at the four UPS output meters: the basis of the interim PUE.', 'الخزائن وفواقد PDU عند عدادات خرج UPS الأربعة: أساس PUE المؤقت.'],
    ['mpue', 'Period PUE', 'PUE الفترة'],
    ['mpueS', 'month to date, category 1', 'من بداية الشهر، الفئة 1'],
    ['mpueI1', '{f} MWh over {i} MWh this month.', '{f} م.و.س على {i} م.و.س هذا الشهر.'],
    ['mpueI2', 'Category 1, measured at UTIL-01 and the UPS outputs. A figure for this period, not a yearly one.', 'الفئة 1، مقيس عند UTIL-01 وخرج UPS. رقم لهذه الفترة، وليس سنويًا.'],
    ['rate', 'Last 28 days run rate', 'معدل التشغيل لآخر 28 يومًا'],
    ['rateU', 'MWh a day', 'م.و.س يوميًا'],
    ['rateS', 'mean of the 28 full days to {d}', 'متوسط 28 يومًا كاملة حتى {d}'],
    ['rateI1', 'Facility energy over the 28 full days to {d}: {t} MWh, divided by 28 = {v} MWh a day.', 'طاقة المنشأة خلال 28 يومًا كاملة حتى {d}: {t} م.و.س، مقسومة على 28 = {v} م.و.س يوميًا.'],
    ['rateI2', 'A measured average of past days from the hourly energy; no month end figure is projected.', 'متوسط مقيس لأيام مضت من الطاقة الساعية؛ لا يُسقَط رقم لنهاية الشهر.'],
    ['peak', 'Peak hourly demand this month', 'ذروة الطلب الساعي هذا الشهر'],
    ['peakS', '{p}% of the {c} kW contracted maximum (assumed)', '{p}% من الحد المتعاقد عليه {c} ك.و (مفترض)'],
    ['peakI1', 'The highest hourly average at the incomer this month, {t} (the utility\'s demand interval may be shorter).', 'أعلى متوسط ساعي عند الدخل هذا الشهر، {t} (قد تكون فترة الطلب لدى المرفق أقصر).'],
    ['peakI2', 'Contracted maximum: a demo value in the site configuration (assumed).', 'الحد المتعاقد عليه: قيمة تجريبية في إعدادات الموقع (مفترضة).'],
    ['srcPeak', 'Source: derived from UTIL-01 (EPMS)', 'المصدر: مشتق من UTIL-01 (EPMS)'],
    ['mwh', 'MWh', 'م.و.س'],
    ['dayT', 'Daily energy, last 30 days', 'الطاقة اليومية، آخر 30 يومًا'],
    ['dayI', 'Each day from the engine\'s hourly history. The last bar is today so far.', 'كل يوم من سجل المحرك الساعي. العمود الأخير هو اليوم حتى الآن.'],
    ['monT', 'Monthly energy, last 12 months', 'الطاقة الشهرية، آخر 12 شهرًا'],
    ['monI', 'Each month from the same history. The last bar is this month so far.', 'كل شهر من السجل نفسه. العمود الأخير هو هذا الشهر حتى الآن.'],
    ['kFac', 'Facility', 'المنشأة'],
    ['kIt', 'IT', 'تقنية المعلومات'],
    ['byT', 'By period', 'حسب الفترة'],
    ['byI', 'Ending at the last full hour. The PUE of each row covers that period.', 'تنتهي عند آخر ساعة كاملة. PUE كل صف يخص تلك الفترة.'],
    ['byP', 'Period', 'الفترة'],
    ['byF', 'Facility, MWh', 'المنشأة، م.و.س'],
    ['byI2', 'IT, MWh', 'تقنية المعلومات، م.و.س'],
    ['byE', 'Period PUE', 'PUE الفترة'],
    ['by1h', '1 h', '1 س'],
    ['by24h', '24 h', '24 س'],
    ['by30d', '30 d', '30 ي'],
    ['by12m', '12 m', '12 ش'],
    ['water', 'Water', 'المياه'],
    ['waterI1', 'No water meter point on this site, so no figure is shown.', 'لا توجد نقطة عداد مياه في هذا الموقع، لذا لا يظهر رقم.'],
    ['waterI2', 'WUE needs the site water meters for cooling and humidification (L per IT kWh). None on this site: its air cooled chillers use no make up water (assumed).', 'يحتاج WUE إلى عدادات مياه الموقع للتبريد والترطيب (لتر لكل kWh تقنية معلومات). لا يوجد منها في هذا الموقع: مبرداته بتبريد هوائي ولا تستخدم مياه تعويض (مفترض).'],
    ['wWue', 'WUE', 'WUE'],
    ['wUse', 'Water use', 'استهلاك المياه'],
    ['wPt', 'Point needed', 'النقطة المطلوبة'],
    ['notMet', 'not metered', 'غير مقاس'],
    ['wNeed', 'the site water meters for cooling and humidification; none on this site (air cooled chillers, assumed)', 'عدادات مياه الموقع للتبريد والترطيب؛ لا يوجد منها في هذا الموقع (مبردات بتبريد هوائي، مفترض)']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.kpi.' + k] = en; I.ar['dc.kpi.' + k] = ar; });

  const HOUR = 36e5, DAY = 864e5, MIN = 6e4, TAU = 2 * Math.PI;
  const K = E => E.data.dataCentre.kpi;
  const dcOf = E => E.data.dataCentre;
  const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const hourStart = ms => { const d = new Date(ms); d.setMinutes(0, 0, 0); return d.getTime(); };
  const startOfDay = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const startOfMonth = (ms, back) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth() - (back || 0), 1).getTime(); };
  const read = (E, ms) => t(E, 'dc.kpi.i.read', { t: hhmmss(ms) });

  /* ---------- the loads of one clock hour: IT at the UPS output, cooling and fans, UPS and distribution losses, house ---------- */
  const memo = { key: '', m: new Map() };
  function hourLoad(E, h){
    const c = K(E), anchor = startOfMonth(E.nowMs());
    if(memo.key !== anchor + '|' + c.itKw){ memo.key = anchor + '|' + c.itKw; memo.m = new Map(); }
    let x = memo.m.get(h);
    if(x) return x;
    const d = new Date(h), hod = d.getHours(), day = (h - new Date(d.getFullYear(), 0, 1).getTime()) / DAY, shape = Math.sin(TAU * (hod - 15) / 24), air = Math.cos(TAU * (hod - K(E).outdoor.peakHour) / 24);
    const it = c.itKw * (1 - c.growthPerMonth * Math.max(0, (anchor - h) / (30 * DAY))) * (1 + c.swing.it * shape + 0.004 * hash(h / HOUR));
    const cool = it * (c.coolRatio + c.swing.cool * air + c.season * (1 + Math.cos(TAU * (day - 200) / 365)) / 2 + 0.004 * (0.92 * hash(hod + 9) + 0.08 * hash(h / HOUR + 9)));
    const loss = it * c.lossRatio;
    x = { it, cool, loss, house: c.houseKw, total: it + cool + loss + c.houseKw };
    memo.m.set(h, x);
    return x;
  }
  /* the energy of a stretch: each clock hour's load by the share of the hour inside it, kWh */
  function energy(E, from, to){
    const s = { fac: 0, it: 0, cool: 0, loss: 0, house: 0 };
    for(let h = hourStart(from); h < to; h += HOUR){
      const ov = (Math.min(to, h + HOUR) - Math.max(from, h)) / HOUR;
      if(ov <= 0) continue;
      const x = hourLoad(E, h);
      s.fac += x.total * ov; s.it += x.it * ov; s.cool += x.cool * ov; s.loss += x.loss * ov; s.house += x.house * ov;
    }
    return s;
  }
  const lastFull = E => hourStart(E.nowMs());
  const nowMin = E => Math.floor(E.nowMs() / MIN) * MIN;

  /* the month so far, the days, the months and the periods of the Energy and water tab, made once an hour */
  const wide = { key: '', v: null };
  function totals(E){
    const lf = lastFull(E), key = lf + '|' + K(E).itKw;
    if(wide.key === key) return wide.v;
    const today = startOfDay(E.nowMs()), mStart = startOfMonth(E.nowMs());
    const days = [];
    for(let i = 29; i >= 0; i--){ const a = new Date(new Date(today).getFullYear(), new Date(today).getMonth(), new Date(today).getDate() - i).getTime(); days.push({ at: a, partial: i === 0, e: energy(E, a, Math.min(a + DAY, lf)) }); }
    const months = [];
    for(let i = 11; i >= 0; i--){ const a = startOfMonth(E.nowMs(), i), b = i ? startOfMonth(E.nowMs(), i - 1) : lf; months.push({ at: a, partial: i === 0, e: energy(E, a, Math.min(b, lf)) }); }
    let peak = { kw: 0, at: mStart };
    for(let h = mStart; h < lf; h += HOUR){ const x = hourLoad(E, h); if(x.total > peak.kw) peak = { kw: x.total, at: h }; }
    const v = { days, months, peak, mtd: energy(E, mStart, lf),
      run28: energy(E, today - 28 * DAY, today), p30: energy(E, lf - 30 * DAY, lf), p12: energy(E, lf - 365 * DAY, lf) };
    wide.key = key; wide.v = v;
    return v;
  }

  /* ---------- the rows' time in the envelope ---------- */
  const rowsOf = E => [].concat(...((dcOf(E).thermal || {}).halls || []).map(h => h.rows.map(r => ({ hall: h.hall, row: r.id, racks: r.racks }))));
  /* share of the period each row's worst inlet spent above the recommended top: from the minute its racks rose above it (the alarm's
     raise time less the polls the alarm waits for) to now. A row never above is all recommended */
  function envelope(E, per){
    const dc = dcOf(E), B = dc.band, alarms = active(E), wait = ((dc.rackSensor || {}).onDelayPolls - 1) * ((dc.rackSensor || {}).pollS || 60) * 1000, span = per * 60;
    return rowsOf(E).map(r => {
      const ids = new Set(r.racks.map(k => k.id)), live = r.racks.filter(k => !k.stale), worst = live.length ? Math.max(...live.map(k => k.inletC)) : null;
      const al = alarms.filter(a => ids.has(a.asset)).sort(worstFirst);
      let above = 0, since = null;
      if(worst != null && worst > B.recommendedC[1] && al.length){
        since = Math.floor((Math.min(...al.map(raisedMs)) - wait) / MIN) * MIN;
        above = Math.max(0, Math.min(span, Math.round((nowMin(E) - since) / MIN)));
      }
      const pct = Math.min(100, Math.round(above / span * 100)), out = worst != null && worst > B.allowableC ? pct : 0, alw = pct - out;
      return Object.assign({ worst, al, since, alarmAt: al.length ? Math.min(...al.map(raisedMs)) : null, rec: 100 - pct, alw, out, over: pct }, r);
    });
  }

  /* ---------- small pieces ---------- */
  const rowTag = (E, r) => t(E, 'dc.kpi.row', { r: r });
  const per = (E, p) => E.t(p === 24 ? 'dc.kpi.per24' : 'dc.kpi.per1');
  const win = (E, p) => E.t(p === 24 ? 'dc.kpi.w24' : 'dc.kpi.w1');
  const periodOf = E => E.state.dcKpP === '24h' ? 24 : 1;
  const tabOf = E => ['energy', 'thermal', 'util', 'water'].includes(E.state.dcKpTab) ? E.state.dcKpTab : 'energy';
  const hallsShown = E => { const all = (dcOf(E).halls || []), r = E.state.dcKpRoom; return r ? all.filter(h => h.id === r) : all; };
  const span = (E, p) => { const now = nowMin(E), a = now - p * HOUR; return t(E, 'dc.kpi.span', p === 24 ? { a: tgDay(E, a) + ' ' + hhmm(a), b: tgDay(E, now) + ' ' + hhmm(now) } : { a: hhmm(a), b: hhmm(now) }); };
  const priority = a => `<span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" aria-hidden="true"></span>`;
  const tile = (E, key, label, value, unit, subs, lines, cls, extra) => `<div class="dcTile dcKpTile${cls ? ' ' + cls : ''}"${U.tag('dc.kpi.' + key)}><div class="dcH"><span data-dashboard-kpi-label>${esc(label)}</span>${info(E, lines, 'dc-kp-' + key)}</div>
    ${value == null ? '' : `<p class="dcGnV"><b>${esc(iso(E, value))}</b>${unit ? ` <small>${esc(unit)}</small>` : ''}</p>`}${subs.filter(Boolean).map(s => `<p class="dcGnSub">${esc(iso(E, s))}</p>`).join('')}${extra || ''}</div>`;
  const card = (E, key, title, lines, body, cls) => `<div class="alcard dcCard dcKpCard${cls ? ' ' + cls : ''}"${U.tag('dc.kpi.w.' + key)}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(title)}</span>${info(E, lines, 'dc-kp-' + key)}</div>${body}</div>`;
  const heads = list => `<thead><tr>${list.map(([h, n]) => `<th scope="col"${n ? ' class="dcCpN"' : ''}>${esc(h)}</th>`).join('')}</tr></thead>`;

  /* ---------- the status banner ---------- */
  function banner(E, env){
    const worst = env.filter(r => r.over > 0).sort((a, b) => b.over - a.over)[0];
    if(!worst) return `<div class="dcBanner" data-sev="ok"><b>${esc(E.t('dc.kpi.hl0'))}</b></div>`;
    const text = t(E, 'dc.kpi.hl', { r: iso(E, rowTag(E, worst.row)), h: hallName(E, worst.hall), s: num(worst.over) }), a = worst.al[0];
    return a ? `<button type="button" class="dcAction" data-sev="${esc(a.sev)}" data-act="dcKpRack" data-v="${esc(a.asset)}" data-hall="${esc(worst.hall)}" data-row="${esc(worst.row)}">${priority(a)}<span>${esc(text)}</span></button>`
      : `<div class="dcBanner" data-sev="high"><b>${esc(text)}</b></div>`;
  }

  /* ---------- Energy ---------- */
  function energyTab(E){
    const c = K(E), p = periodOf(E), now = nowMin(E), s = energy(E, now - p * HOUR, now), pue = s.fac / s.it, gf = c.gridFactor;
    const fig = dcOf(E).figures || {}, racks = Math.round(((fig.it || {}).value || 0) * 1000), cur = hourLoad(E, lastFull(E)), mttr = fig.mttr || {};
    const pl = per(E, p), w = win(E, p);
    const common = [E.t('dc.kpi.i.pts'), E.t('dc.kpi.i.hourly')];
    const lines = {
      pue: [t(E, 'dc.kpi.i.pue', { per: pl, a: num(Math.round(s.fac)), b: num(Math.round(s.it)) })].concat(common, [E.t('dc.kpi.i.cat'), E.t('dc.kpi.i.meas'),
        t(E, 'dc.kpi.i.min', { i: num(Math.round(cur.total)), u: num(Math.round(cur.it)), r: num(cur.total / cur.it, 2) }),
        t(E, 'dc.kpi.i.it', { k: num(racks), l: num(Math.max(0, Math.round(cur.it) - racks)) }), E.t('dc.kpi.i.stdPue'), E.t('dc.kpi.i.srcFac'), read(E, E.nowMs())]),
      cue: [t(E, 'dc.kpi.i.cue', { f: num(gf, 1), p: num(pue, 2) })].concat(common, [t(E, 'dc.kpi.i.factor', { f: num(gf, 1) }), E.t('dc.kpi.i.stdCue'), E.t('dc.kpi.i.srcFac'), read(E, E.nowMs())]),
      cool: [t(E, 'dc.kpi.i.cool', { per: pl, a: num(Math.round(s.cool)), b: num(Math.round(s.it)) }), t(E, 'dc.kpi.i.share', { a: num(Math.round(s.cool)), b: num(Math.round(s.fac)) }),
        t(E, 'dc.kpi.i.cover', { per: pl, a: num(Math.round(s.cool)), b: num(Math.round(s.it)), k: num(racks) }),
        t(E, 'dc.kpi.i.mech', { m: num(Math.round(cur.cool + cur.house)), c: num(Math.round(cur.cool)), h: num(Math.round(cur.house)) }), E.t('dc.kpi.i.coolPts'), E.t('dc.kpi.i.hourly'), E.t('dc.kpi.i.heat'),
        t(E, 'dc.kpi.i.crah', { p: num((dcOf(E).capacity || {}).fanShare * 100) }), E.t('dc.kpi.i.stdCool'), E.t('dc.kpi.i.srcFac'), read(E, E.nowMs())],
      co2: [t(E, 'dc.kpi.i.co2', { per: pl, a: num(Math.round(s.fac)), f: num(gf, 1), c: num(s.fac * gf / 1000, 2) })].concat(common, [t(E, 'dc.kpi.i.factor', { f: num(gf, 1) }), E.t('dc.kpi.i.co2b'), E.t('dc.kpi.i.srcFac'), read(E, E.nowMs())]),
      wue: [E.t('dc.kpi.i.wue1'), E.t('dc.kpi.i.wue2'), E.t('dc.kpi.i.stdWue'), E.t('dc.kpi.i.wue3')],
      mwo: [E.t('dc.kpi.i.mwo1'), t(E, 'dc.kpi.i.mwo2', { n: c.orders }), E.t('dc.kpi.i.mwo3'), E.t('dc.kpi.i.mwo4')]
    };
    const tiles = `<div class="dcKpTiles">
      ${tile(E, 'pue', t(E, 'dc.kpi.pue', { w }), num(pue, 2), '', [E.t('dc.kpi.pueS')], lines.pue)}
      ${tile(E, 'cue', t(E, 'dc.kpi.cue', { w }), num(gf * pue, 2), E.t('dc.kpi.cueU'), [E.t('dc.kpi.cueS')], lines.cue)}
      ${tile(E, 'cool', E.t('dc.kpi.cool'), num(s.cool / s.it, 2), E.t('dc.kpi.coolU'), [t(E, 'dc.kpi.coolS', { s: num(Math.round(s.cool / s.fac * 100)) })], lines.cool)}
      ${tile(E, 'co2', E.t('dc.kpi.co2'), num(s.fac * gf / 1000, 2), E.t('dc.kpi.co2U'), [span(E, p), E.t('dc.kpi.co2S')], lines.co2)}
      ${tile(E, 'wue', E.t('dc.kpi.wue'), null, '', [E.t('dc.kpi.wueS')], lines.wue, 'dcKpSlot')}
      ${tile(E, 'mwo', E.t('dc.kpi.mwo'), num(mttr.value || 0, 1), E.t('dc.kpi.mwoU'), [t(E, 'dc.kpi.mwoS', { n: c.orders })], lines.mwo)}</div>`;
    /* the chart: the PUE of each of the last 24 full hours, or the one hour; and where the last full hour's power went */
    const lf = lastFull(E), hours = p === 24 ? Array.from({ length: 24 }, (_, i) => lf - (24 - i) * HOUR) : [lf - HOUR];
    const pts = hours.map(h => { const x = hourLoad(E, h); return { h, v: x.total / x.it }; });
    const last = hourLoad(E, lf - HOUR), lastV = last.total / last.it, a = hhmm(lf - HOUR), b = hhmm(lf);
    const goes = [['gIt', last.it, 'it'], ['gCool', last.cool, 'cool'], ['gLoss', last.loss, 'loss'], ['gOther', last.house, 'other']];
    const bar = goes.map(([k, v, c]) => `<i data-k="${c}" style="inline-size:${(v / last.total * 100).toFixed(2)}%"></i>`).join('');
    const legend = goes.map(([k, v, c]) => `<span><em data-k="${c}"></em>${esc(E.t('dc.kpi.' + k))} <b>${esc(iso(E, num(Math.round(v)) + ' ' + E.t('dc.kpi.kw')))}</b> ${esc(iso(E, num(v / last.total * 100, c === 'it' || c === 'cool' ? 0 : 1) + '%'))}</span>`).join('');
    const chart = card(E, 'ch', p === 24 ? E.t('dc.kpi.ch24') : t(E, 'dc.kpi.ch1', { a, b }), [E.t('dc.kpi.chI1'), E.t('dc.kpi.i.hourly'), E.t('dc.kpi.chI2'), E.t('dc.kpi.chI3')],
      pueChart(E, pts, p === 24, t(E, 'dc.kpi.chPt', { v: num(lastV, 2), a, b })) +
      `<p class="dcMeta">${esc(E.t('dc.kpi.chNote'))}</p><p class="dcKpGoes">${esc(t(E, 'dc.kpi.goes', { a, b, v: num(Math.round(last.total)) }))}</p><div class="dcKpSplit" role="img" aria-label="${esc(E.t('dc.kpi.goes'))}">${bar}</div><div class="dcKpLeg">${legend}</div>`);
    return tiles + chart;
  }
  /* the PUE line over the last 24 clock hours (axis 1.0 to 1.5), or the one hour as a dot on the axis */
  function pueChart(E, pts, day, label){
    const W = Math.max(480, +E.state.dcKpCw || 1000), x0 = 44, x1 = W - 12, y0 = day ? 26 : 36, y1 = day ? 192 : 56, ys = v => y1 - (Math.max(1, Math.min(1.5, v)) - 1) / 0.5 * (y1 - y0), ticks = [1, 1.1, 1.2, 1.3, 1.4, 1.5];
    const last = pts[pts.length - 1], xs = i => day ? x0 + 8 + (x1 - x0 - 24) * i / (pts.length - 1) : x0 + (x1 - x0) * (last.v - 1) / 0.5;
    if(!day){
      const x = xs(0);
      return `<svg class="dcKpSvg" data-ch="pue" viewBox="0 0 ${W} 88" role="img" aria-label="${esc(label)}"><line class="dcKpAx" x1="${x0}" x2="${x1}" y1="${y1}" y2="${y1}"/>${ticks.map(v => { const tx = x0 + (x1 - x0) * (v - 1) / 0.5; return `<line class="dcKpTk" x1="${tx}" x2="${tx}" y1="${y1 - 3}" y2="${y1 + 3}"/><text class="dcKpTx" x="${tx}" y="${y1 + 18}" text-anchor="middle">${esc(num(v, 1))}</text>`; }).join('')}
        <text class="dcKpTx" x="${x0 - 6}" y="${y1 + 4}" text-anchor="end">${esc(E.t('dc.kpi.chAxis'))}</text><circle class="dcKpDot" cx="${x}" cy="${y1}" r="4"/><text class="dcKpLb" x="${Math.min(x, x1 - 10)}" y="${y1 - 14}" text-anchor="end">${esc(iso(E, label))}</text></svg>`;
    }
    const line = pts.map((q, i) => (i ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(q.v).toFixed(1)).join(' '), first = new Date(pts[0].h);
    const xt = pts.map((q, i) => i % 4 ? '' : `<text class="dcKpTx" x="${xs(i).toFixed(1)}" y="${y1 + 20}" text-anchor="middle">${esc(iso(E, (new Date(q.h).toDateString() === first.toDateString() ? tgDay(E, q.h) + ' ' : '') + hhmm(q.h)))}</text>`).join('');
    return `<svg class="dcKpSvg" data-ch="pue" viewBox="0 0 ${W} 228" role="img" aria-label="${esc(label)}"><text class="dcKpTx" x="4" y="10">${esc(E.t('dc.kpi.chAxis'))}</text>
      ${ticks.map(v => `<line class="dcKpGrid" x1="${x0}" x2="${x1}" y1="${ys(v).toFixed(1)}" y2="${ys(v).toFixed(1)}"/><text class="dcKpTx" x="${x0 - 6}" y="${(ys(v) + 4).toFixed(1)}" text-anchor="end">${esc(num(v, 1))}</text>`).join('')}
      <rect class="dcKpNow" x="${(xs(pts.length - 1) - 12).toFixed(1)}" y="${y0}" width="24" height="${y1 - y0}"/><path class="dcKpLine" d="${line}"/><circle class="dcKpDot" cx="${xs(pts.length - 1).toFixed(1)}" cy="${ys(last.v).toFixed(1)}" r="4"/>
      <text class="dcKpLb" x="${(xs(pts.length - 1) + 12).toFixed(1)}" y="${(ys(last.v) - 12).toFixed(1)}" text-anchor="end">${esc(iso(E, label))}</text>${xt}</svg>`;
  }

  /* ---------- Thermal ---------- */
  function worstRack(E){
    let w = null;
    rowsOf(E).forEach(r => r.racks.forEach(k => { if(!k.stale && (!w || k.inletC > w.k.inletC)) w = { k, r }; }));
    return w;
  }
  function thermalTab(E){
    const dc = dcOf(E), B = dc.band, p = periodOf(E), env = envelope(E, p), env24 = p === 24 ? env : envelope(E, 24), w = worstRack(E);
    if(!w) return `<p class="dcNone">${esc(E.t('dc.none'))}</p>`;
    const state = w.k.inletC > B.allowableC ? t(E, 'dc.kpi.wOver32', { a: B.allowableC }) : w.k.inletC > B.recommendedC[1] ? E.t('dc.kpi.wOver') : E.t('dc.kpi.wIn');
    const worstTile = `<div class="dcTile dcKpTile dcKpWorst" data-b="${w.k.inletC > B.allowableC ? 'crit' : w.k.inletC > B.recommendedC[1] ? 'high' : 'ok'}"${U.tag('dc.kpi.worst')}><div class="dcH"><span data-dashboard-kpi-label>${esc(E.t('dc.kpi.wT'))}</span>${info(E, [E.t('dc.kpi.wI1'), t(E, 'dc.kpi.wI2', { a: w.k.id }), E.t('dc.kpi.wI3'), t(E, 'dc.kpi.wI4', { r: B.recommendedC[1], a: B.allowableC }), E.t('dc.kpi.wI5'), read(E, E.nowMs())], 'dc-kp-worst')}</div>
      <p class="dcGnV"><b>${esc(iso(E, num(w.k.inletC, 1)))}</b> <small>°C</small></p>
      <p class="dcGnSub"><bdi dir="ltr" class="dcMono">${esc(w.k.id)}</bdi></p><p class="dcGnSub">${esc(t(E, 'dc.kpi.wWhere', { r: iso(E, w.r.row), h: hallName(E, w.r.hall) }))}</p>
      <p class="dcKpState" data-b="${w.k.inletC > B.allowableC ? 'crit' : w.k.inletC > B.recommendedC[1] ? 'high' : 'ok'}"><i aria-hidden="true"></i>${esc(state)}</p>
      <div class="dcKpBtns"><button type="button" class="btnG btnSm" data-act="dcKpRack" data-v="${esc(w.k.id)}" data-hall="${esc(w.r.hall)}" data-row="${esc(w.r.row)}">${esc(E.t('dc.kpi.wThermal'))}</button>${showBtn(E, w.k.id)}</div></div>`;
    const halls = hallsShown(E).filter(h => env.some(r => r.hall === h.id)).map(h => `<div class="dcKpHallG"><p class="dcKpHallN">${esc(hallName(E, h.id))}</p>${env.filter(r => r.hall === h.id).map(r => {
      const note = r.since != null && r.over > 0 ? `<p class="dcKpNote">${esc(iso(E, t(E, 'dc.kpi.since', { c: B.recommendedC[1], t: hhmm(r.since) }) + t(E, 'dc.kpi.alarmSince', { t: hhmm(r.alarmAt) })))}</p>` : '';
      return `<div class="dcKpEnvR"><span class="dcKpRn">${esc(iso(E, rowTag(E, r.row)))}</span><span class="dcKpEb" role="img" aria-label="${esc(iso(E, r.rec + '% · ' + r.alw + '% · ' + r.out + '%'))}"><i data-b="rec" style="inline-size:${r.rec}%"></i><i data-b="alw" style="inline-size:${r.alw}%"></i><i data-b="out" style="inline-size:${r.out}%"></i></span><span class="dcKpEv" dir="ltr">${r.rec}% · ${r.alw}% · ${r.out}%</span></div>${note}`; }).join('')}</div>`).join('');
    const key = `<p class="dcKpKey"><span><em data-b="rec"></em>${esc(t(E, 'dc.kpi.kRec', { a: B.recommendedC[0], b: B.recommendedC[1] }))}</span><span><em data-b="alw"></em>${esc(t(E, 'dc.kpi.kAlw', { a: B.recommendedC[1], b: B.allowableC }))}</span><span><em data-b="out"></em>${esc(t(E, 'dc.kpi.kOut', { a: B.allowableC, b: 15 }))}</span></p>`;
    const envInfo = [t(E, 'dc.kpi.envI1', { per: per(E, p) }), t(E, 'dc.kpi.envI2', { a: B.recommendedC[0], b: B.recommendedC[1], c: B.allowableC, d: 15 }), E.t('dc.kpi.envI3'), t(E, 'dc.kpi.envI4', { n: num(p * 60) }), E.t('dc.kpi.envI5'), E.t('dc.kpi.envI6'), E.t('dc.kpi.envI7'), E.t('dc.kpi.wI5'), read(E, E.nowMs())];
    const top = `<div class="dcKpTwo">${worstTile}${card(E, 'env', E.t('dc.kpi.envT'), envInfo, `<div class="dcKpHalls">${halls}</div>${key}`)}</div>`;
    const groups = (dc.halls || []).map(h => `<div class="dcKpCg"><div class="dcKpCols">${env24.filter(r => r.hall === h.id).map(r => `<span class="dcKpCol" title="${esc(iso(E, rowTag(E, r.row) + ' · ' + r.rec + '% · ' + r.alw + '% · ' + r.out + '%'))}"><i data-b="out" style="block-size:${r.out}%"></i><i data-b="alw" style="block-size:${r.alw}%"></i><i data-b="rec" style="block-size:${r.rec}%"></i><em>${esc(r.row)}</em></span>`).join('')}</div><p>${esc(hallName(E, h.id))}</p></div>`).join('');
    const chart = card(E, 'env24', E.t('dc.kpi.env24'), [E.t('dc.kpi.env24I'), E.t('dc.kpi.envI3'), E.t('dc.kpi.envI7'), E.t('dc.kpi.wI5'), read(E, E.nowMs())],
      `<div class="dcKpChartW"><div class="dcKpYa"><span>100%</span><span>50%</span><span>0%</span></div><div class="dcKpCg2">${groups}</div></div>${key}`);
    return top + chart;
  }

  /* ---------- Utilisation: the Capacity page's room figures, and each row's by the same rules, pro rata by positions ---------- */
  function utilTab(E){
    const rows = CP.calc(E), C = dcOf(E).capacity;
    if(!rows || !rows.length) return `<p class="dcNone">${esc(E.t('dc.none'))}</p>`;
    const top = rows.slice().sort((a, b) => b.powerPct - a.powerPct)[0], plan = C.planPct, pct = v => Math.round(v);
    const cell = (v, lim) => `<td class="dcKpU" data-lim="${lim ? 1 : 0}" data-hi="${v >= plan ? 1 : 0}" data-u="${v >= 90 ? 4 : v >= plan ? 3 : v >= 70 ? 2 : v >= 50 ? 1 : 0}"><span>${esc(pct(v))}%</span></td>`;
    const sel = hallsShown(E).map(h => rows.find(r => r.id === h.id)).filter(Boolean);
    /* one block per hall, two halls a row */
    const cols = heads([[E.t('dc.kpi.uWhere')], [E.t('dc.kpi.uPower')], [E.t('dc.kpi.uCool')], [E.t('dc.kpi.uSpace')], [E.t('dc.kpi.uLimit')]]);
    const body = sel.map(r => {
      const vals = [r.powerPct, r.coolPct, r.spacePct], mx = Math.max(...vals);
      const hall = `<tr class="dcKpUh"><th scope="row"><button type="button" class="dcCpHall" data-act="dcKpHall" data-v="${esc(r.id)}">${esc(hallName(E, r.id))}</button></th>${vals.map(v => cell(v, v === mx)).join('')}<td>${esc(E.t('dc.kpi.lim.' + r.cause))}</td></tr>`;
      const ids = [...new Set(r.racks.map(k => k.row))];
      return `<table class="dcCpT dcKpUt">${cols}<tbody>` + hall + ids.map(id => {
        const rk = r.racks.filter(k => k.row === id), share = rk.length / r.racks.length, kw = rk.reduce((a, k) => a + k.kw, 0);
        const v = [kw / (r.cap * share) * 100, kw * (1 + C.fanShare) / (r.coolCap * share) * 100, rk.filter(k => !k.free).length / rk.length * 100], m = Math.max(...v);
        return `<tr><th scope="row" class="dcKpUr"><button type="button" class="dcCpHall" data-act="dcKpRow" data-hall="${esc(r.id)}" data-v="${esc(id)}">${esc(iso(E, rowTag(E, id)))}</button></th>${v.map(x => cell(x, x === m)).join('')}<td>${esc(E.t('dc.kpi.lim.' + ['power', 'cooling', 'space'][v.indexOf(m)]))}</td></tr>`;
      }).join('') + '</tbody></table>';
    }).join('');
    const dayTile = tile(E, 'days', E.t('dc.kpi.dD'), top.days.mid ? num(top.days.mid) : E.t('dc.cp.now'), top.days.mid ? E.t('dc.kpi.dU') : '',
      [t(E, 'dc.kpi.dS', { h: hallName(E, top.id), lo: num(top.days.lo), hi: num(top.days.hi) })],
      [t(E, 'dc.cp.daysCap2', { h: hallName(E, top.id), d: C.peakDays, p: num(Math.round(top.peakPct)), lo: num(top.days.lo), hi: num(top.days.hi) }), E.t('dc.kpi.dReuse'), E.t('dc.kpi.dSrc'), read(E, E.nowMs())], 'dcKpDays',
      `<div class="dcKpBtns">${U.subOn('capacity') ? `<button type="button" class="btnG btnSm" data-act="dcKpCap">${esc(E.t('dc.kpi.dCap'))}</button>` : later(E, 'dc.kpi.dCap')}</div>`);
    const h0 = rows[0];
    const lines = [E.t('dc.kpi.uI1'), t(E, 'dc.kpi.uI2', { d: num(h0.cap), p: num(C.pduKw), u: num(C.upsKw) }), t(E, 'dc.kpi.uI3', { f: num(C.fanShare * 100), c: num(h0.coolCap) }), E.t('dc.kpi.uI4'), E.t('dc.kpi.uI5'), E.t('dc.kpi.uI6'), E.t('dc.kpi.uI7'), E.t('dc.kpi.uI8'), E.t('dc.kpi.dSrc'), read(E, E.nowMs())];
    return `<div class="dcKpTwo">${dayTile}${card(E, 'util', E.t('dc.kpi.uT'), lines, `<div class="dcKpUs">${body}</div>
      <p class="dcMeta">${esc(t(E, 'dc.kpi.uKey', { p: plan }))}</p>`)}</div>`;
  }

  /* ---------- Energy and water ---------- */
  function bars(E, list, key, max, ticks, labelAt, unit){
    const W = 520, H = 188, x0 = 46, x1 = W - 6, y0 = 22, y1 = 150, ys = v => y1 - Math.min(1, v / max) * (y1 - y0), step = (x1 - x0) / list.length, bw = Math.max(2, step * 0.36);
    const g = ticks.map(v => `<line class="dcKpGrid" x1="${x0}" x2="${x1}" y1="${ys(v)}" y2="${ys(v)}"/><text class="dcKpTx" x="${x0 - 6}" y="${ys(v) + 4}" text-anchor="end">${esc(num(v))}</text>`).join('');
    const b = list.map((d, i) => { const x = x0 + step * i + step * 0.12, f = d.e.fac / 1000, q = d.e.it / 1000, o = d.partial ? ' data-partial="1"' : '';
      return `<rect class="dcKpBf"${o} x="${x.toFixed(1)}" y="${ys(f).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y1 - ys(f)).toFixed(1)}"><title>${esc(iso(E, labelAt(d) + ' · ' + E.t('dc.kpi.kFac') + ' ' + num(f, 1) + ' ' + E.t('dc.kpi.mwh') + ' · ' + E.t('dc.kpi.kIt') + ' ' + num(q, 1) + ' ' + E.t('dc.kpi.mwh')))}</title></rect>
        <rect class="dcKpBi"${o} x="${(x + bw + 1).toFixed(1)}" y="${ys(q).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y1 - ys(q)).toFixed(1)}"/>`; }).join('');
    const x = list.map((d, i) => i % labelAt.every && !(labelAt.last && i === list.length - 1) ? '' : `<text class="dcKpTx" x="${(x0 + step * i + step * 0.5).toFixed(1)}" y="${y1 + 18}" text-anchor="middle">${esc(iso(E, labelAt(d)))}</text>`).join('');
    return `<svg class="dcKpSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(key)}"><text class="dcKpTx" x="4" y="12">${esc(E.t('dc.kpi.mwh'))}</text>${g}${b}${x}</svg>
      <p class="dcKpKey"><span><em data-b="fac"></em>${esc(E.t('dc.kpi.kFac'))}</span><span><em data-b="it"></em>${esc(E.t('dc.kpi.kIt'))}</span></p>`;
  }
  function waterTab(E){
    const c = K(E), w = totals(E), lf = lastFull(E), mtd = w.mtd, today = startOfDay(E.nowMs()), src = [E.t('dc.kpi.i.srcGen'), read(E, E.nowMs())];
    const mwh = v => num(v / 1000, 1), pue = e => num(e.fac / e.it, 2), run = w.run28.fac / 28 / 1000;
    const tiles = `<div class="dcKpTiles dcKpTiles5">
      ${tile(E, 'fac', E.t('dc.kpi.fac'), mwh(mtd.fac), E.t('dc.kpi.mwh'), [t(E, 'dc.kpi.facS', { t: hhmm(lf) })], [E.t('dc.kpi.facI')].concat(src))}
      ${tile(E, 'it', E.t('dc.kpi.it'), mwh(mtd.it), E.t('dc.kpi.mwh'), [E.t('dc.kpi.itS')], [E.t('dc.kpi.itI'), E.t('dc.kpi.i.srcIt'), read(E, E.nowMs())])}
      ${tile(E, 'mpue', E.t('dc.kpi.mpue'), pue(mtd), '', [E.t('dc.kpi.mpueS')], [t(E, 'dc.kpi.mpueI1', { f: mwh(mtd.fac), i: mwh(mtd.it) }), E.t('dc.kpi.mpueI2'), E.t('dc.kpi.i.srcFac'), read(E, E.nowMs())])}
      ${tile(E, 'rate', E.t('dc.kpi.rate'), num(run, 1), E.t('dc.kpi.rateU'), [t(E, 'dc.kpi.rateS', { d: tgDay(E, today - DAY) })], [t(E, 'dc.kpi.rateI1', { d: tgDay(E, today - DAY), t: num(Math.round(w.run28.fac / 1000)), v: num(run, 1) }), E.t('dc.kpi.rateI2')].concat(src))}
      ${tile(E, 'peak', E.t('dc.kpi.peak'), num(Math.round(w.peak.kw)), E.t('dc.kpi.kw'), [t(E, 'dc.kpi.peakS', { p: num(Math.round(w.peak.kw / c.contractKw * 100)), c: num(c.contractKw) })], [t(E, 'dc.kpi.peakI1', { t: tgDay(E, w.peak.at) + ', ' + hhmm(w.peak.at) }), E.t('dc.kpi.peakI2'), E.t('dc.kpi.srcPeak'), read(E, E.nowMs())])}</div>`;
    const dayLb = d => tgDay(E, d.at), monLb = d => new Date(d.at).toLocaleDateString(E.lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { month: 'short' });
    dayLb.every = 5; dayLb.last = true; monLb.every = 1;
    const charts = `<div class="dcKpTwoEq">${card(E, 'day', E.t('dc.kpi.dayT'), [E.t('dc.kpi.dayI')].concat(src), bars(E, w.days, E.t('dc.kpi.dayT'), 100, [0, 50, 100], dayLb))}
      ${card(E, 'mon', E.t('dc.kpi.monT'), [E.t('dc.kpi.monI')].concat(src), bars(E, w.months, E.t('dc.kpi.monT'), 3000, [0, 1500, 3000], monLb))}</div>`;
    const by = [['by1h', energy(E, nowMin(E) - HOUR, nowMin(E))], ['by24h', energy(E, nowMin(E) - DAY, nowMin(E))], ['by30d', w.p30], ['by12m', w.p12]];
    const table = `<div class="dcCpWrap"><table class="dcCpT dcKpBy">${heads([[E.t('dc.kpi.byP')], [E.t('dc.kpi.byF'), 1], [E.t('dc.kpi.byI2'), 1], [E.t('dc.kpi.byE'), 1]])}<tbody>${by.map(([k, e]) => `<tr><th scope="row">${esc(E.t('dc.kpi.' + k))}</th><td class="dcCpN">${esc(iso(E, k === 'by1h' ? num(e.fac / 1000, 2) : mwh(e.fac)))}</td><td class="dcCpN">${esc(iso(E, k === 'by1h' ? num(e.it / 1000, 2) : mwh(e.it)))}</td><td class="dcCpN">${esc(pue(e))}</td></tr>`).join('')}</tbody></table></div>`;
    const waterRow = (k, v) => `<div class="dcKpWr"><span>${esc(E.t('dc.kpi.' + k))}</span><b>${esc(E.t('dc.kpi.' + v))}</b></div>`;
    const water = card(E, 'water', E.t('dc.kpi.water'), [E.t('dc.kpi.waterI1'), E.t('dc.kpi.waterI2'), E.t('dc.kpi.i.wue3')],
      waterRow('wWue', 'notMet') + waterRow('wUse', 'notMet') + `<div class="dcKpWr"><span>${esc(E.t('dc.kpi.wPt'))}</span><b>${esc(E.t('dc.kpi.wNeed'))}</b></div>`);
    return tiles + charts + `<div class="dcKpTwoEq">${card(E, 'by', E.t('dc.kpi.byT'), [E.t('dc.kpi.byI')].concat(src), table)}${water}</div>`;
  }

  /* ---------- the page ---------- */
  P.WIDGETS.dcKpi = E => {
    if(!dcOf(E) || !K(E)) return `<div class="pwarea dcKp" data-pg="dc-kpi"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const tab = tabOf(E), p = periodOf(E), month = tab === 'water', env = envelope(E, p);
    const tabs = `<div class="pftabs dcTabs" role="tablist">${['energy', 'thermal', 'util', 'water'].map(id => `<button type="button" class="pftab" role="tab" aria-selected="${tab === id}" data-act="dcKpTab" data-v="${id}">${esc(E.t('dc.kpi.tab.' + id))}</button>`).join('')}</div>`;
    const room = `<label class="dcKpRoom"><span>${esc(E.t('dc.kpi.room'))}</span><select class="dcSel" data-chg="dcKpRoom" aria-label="${esc(E.t('dc.kpi.room'))}"><option value=""${E.state.dcKpRoom ? '' : ' selected'}>${esc(E.t('dc.kpi.roomAll'))}</option>${(dcOf(E).halls || []).map(h => `<option value="${esc(h.id)}"${E.state.dcKpRoom === h.id ? ' selected' : ''}>${esc(hallName(E, h.id))}</option>`).join('')}</select>${info(E, [E.t('dc.kpi.roomI1'), E.t('dc.kpi.roomI2'), E.t('dc.kpi.roomI3')], 'dc-kp-room')}</label>`;
    const periods = month ? `<span class="dcKpLead">${esc(t(E, 'dc.kpi.mtdLead', { t: hhmm(E.nowMs()) }))}</span>`
      : `${room}<span class="dcKpSpan">${esc(iso(E, span(E, p)))}</span><span class="dcKpPer"><span>${esc(E.t('dc.kpi.period'))}</span>${[['1h', 'p1'], ['24h', 'p24']].map(([v, k]) => `<button type="button" class="btnG btnSm" data-act="dcKpP" data-v="${v}" aria-pressed="${(p === 24 ? '24h' : '1h') === v}">${esc(E.t('dc.kpi.' + k))}</button>`).join('')}</span><span class="dcKpCorr">${U.subOn('corr') ? `<button type="button" class="btnG btnSm" data-act="dcKpCorr">${esc(E.t('dc.kpi.corr'))}</button>` : later(E, 'dc.kpi.corr')}</span>`;
    const body = tab === 'thermal' ? thermalTab(E) : tab === 'util' ? utilTab(E) : tab === 'water' ? waterTab(E) : energyTab(E);
    return `<div class="pwarea dcPower dcKp" data-pg="dc-kpi">${banner(E, env)}<div class="dcKpFilter">${periods}</div>${tabs}${body}<p class="dcMeta dcKpFoot">${esc(t(E, 'dc.kpi.src', { t: hhmm(E.nowMs()) }))}</p></div>`;
  };

  /* the hourly loads, for the Efficiency page: one calculation behind both */
  window.EKO_DC_KP = { hourLoad, energy, hourStart, HOUR };

  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcKpTab: el => window.EKO.set({ dcKpTab: el.dataset.v }),
    dcKpP: el => window.EKO.set({ dcKpP: el.dataset.v === '24h' ? '24h' : '1h' }),
    dcKpRoom: el => window.EKO.set({ dcKpRoom: el.value || '' }),
    /* a rack of the page opens in Thermal with its card, and Back returns here on the same tab and period */
    dcKpRack: el => { const E = window.EKO; Object.assign(E.state, { dcHall: el.dataset.hall, dcRow: el.dataset.row, dcRack: el.dataset.v, dcRoOpen: null, dcCfd: false, dcThFrom: 'kpi' }); E.go('dc-thermal', 'datacentre', 'thermal'); },
    dcKpHall: el => { const E = window.EKO; Object.assign(E.state, { dcHall: el.dataset.v, dcRow: null, dcRack: null, dcRoOpen: null, dcCfd: false, dcThFrom: 'kpi' }); E.go('dc-thermal', 'datacentre', 'thermal'); },
    dcKpRow: el => { const E = window.EKO; Object.assign(E.state, { dcHall: el.dataset.hall, dcRow: el.dataset.v, dcRack: null, dcRoOpen: null, dcCfd: false, dcThFrom: 'kpi' }); E.go('dc-thermal', 'datacentre', 'thermal'); },
    dcKpCap: () => window.EKO.go('dc-capacity', 'datacentre', 'capacity'),
    dcKpCorr: () => window.EKO.go('dc-corr', 'datacentre', 'corr')
  });

  /* the demo draws the PUE chart at the width of its box, so the figures keep their size; ours learns the width after the first paint and draws once more */
  const before = window.EKO_PLUGIN_AFTER;
  window.EKO_PLUGIN_AFTER = E => {
    if(before) before(E);
    const sv = window.document.querySelector('.dcKpSvg[data-ch="pue"]');
    const wd = sv ? Math.round(sv.getBoundingClientRect().width) : 0;
    if(wd > 480 && Math.abs(wd - (+E.state.dcKpCw || 1000)) > 6) E.set({ dcKpCw: wd });
  };
})();
