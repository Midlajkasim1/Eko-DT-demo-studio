/* Data Centre plug-in: the Liquid cooling (CDU) page, part 1. One illustrative AI pod: eight racks on a row manifold, two row CDUs (one
   duty, one standby), the facility water loop and the dry coolers. The page reads the CDU controller's points (all demo values in
   demo-data.js, kept in the `cdu` block) and shows: a status strip of seven chips, six key tiles with their source and formula in an
   info popover, the loop drawn as boxes and pipes, the alarms of the pod (26 rules checked on the values), the control state, and the
   loop health trends. Values marked Calculated are worked out here from the points; the limits are the site's settings in the data,
   never in this code. The pod is separate from the site: it adds nothing to the site's alarm counts and nothing here writes to
   the plant or to E.data. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || P.WIDGETS.dcCdu) return;
  const { esc, num, info, iso } = U;

  const WORDS = [
    ["zA", "Status", "الحالة"],
    ["cCool", "Cooling", "التبريد"],
    ["cRed", "Redundancy", "الاحتياط"],
    ["cLeak", "Leak, level", "التسرب والمستوى"],
    ["cFac", "Facility side", "جانب المنشأة"],
    ["cLoop", "Loop health", "سلامة الحلقة"],
    ["cDew", "Dew point", "نقطة الندى"],
    ["cDue", "Due", "المستحق"],
    ["stN", "Normal", "طبيعي"],
    ["stA", "Attention", "انتباه"],
    ["stX", "Alarm", "إنذار"],
    ["stD", "No data", "لا بيانات"],
    ["chipAria", "{c}: {s}. {r}", "{c}: {s}. {r}"],
    ["rCool", "{s} °C, {f} L/min per kW", "{s} °م، {f} ل/د لكل ك.و"],
    ["rCoolX", "Supply {s} °C, setpoint {p} °C", "الإمداد {s} °م، نقطة الضبط {p} °م"],
    ["rRed", "N+1 held: pumps, CDUs, feeds A and B", "N+1 قائم: المضخات ووحدات CDU والتغذيتان A و B"],
    ["rRedX", "Pumps {p}; CDUs {c}", "المضخات {p}؛ وحدات CDU {c}"],
    ["rLeak", "No leak; tank {l} %; fills normal", "لا تسرب؛ الخزان {l} ٪؛ التعبئة طبيعية"],
    ["rLeakF", "{n} fill starts in 7 days, baseline {b} a week", "{n} مرات تعبئة في 7 أيام، المرجع {b} في الأسبوع"],
    ["rLeakX", "Leak {z} {st}", "تسرب {z} {st}"],
    ["rLeakT", "Tank {l} %, low limit {lo} %", "الخزان {l} ٪، الحد الأدنى {lo} ٪"],
    ["rFac", "{s} °C, {f} L/min, valve {v} %", "{s} °م، {f} ل/د، الصمام {v} ٪"],
    ["rFacX", "Valve {v} %, no headroom", "الصمام {v} ٪، لا هامش"],
    ["rFacT", "Supply {s} °C, limit {l} °C", "الإمداد {s} °م، الحد {l} °م"],
    ["rLoop", "Approach +{d} K on baseline; filter {f} %; sample in limits", "الاقتراب +{d} ك عن المرجع؛ المرشح {f} ٪؛ العينة ضمن الحدود"],
    ["rLoopX", "Approach +{d} K on baseline", "الاقتراب +{d} ك عن المرجع"],
    ["rLoopF", "Filter {f} % loaded", "امتلاء المرشح {f} ٪"],
    ["rLoopL", "Lab result outside limits", "نتيجة المختبر خارج الحدود"],
    ["rDew", "{m} K above room dew point", "{m} ك فوق نقطة ندى الغرفة"],
    ["rDewX", "{m} K above room dew point, margin {s} K", "{m} ك فوق نقطة ندى الغرفة، الهامش {s} ك"],
    ["rDue", "Nothing overdue; pump changeover in {n} d", "لا شيء متأخر؛ تبديل المضخة بعد {n} يوم"],
    ["rDueX", "Pump changeover overdue", "تبديل المضخة متأخر"],
    ["rDueS", "Coolant sample overdue", "عينة سائل التبريد متأخرة"],
    ["rData", "No reading for {s} s", "لا قراءة منذ {s} ث"],
    ["tSup", "TCS supply", "إمداد TCS"],
    ["tSupR", "Setpoint {p} °C · alarm above {a} °C", "نقطة الضبط {p} °م · إنذار فوق {a} °م"],
    ["tRet", "Return and ΔT", "العودة و ΔT"],
    ["tRetR", "ΔT {d} K · OCP 7.5 to 12 K", "ΔT {d} ك · OCP من 7.5 إلى 12 ك"],
    ["tFlow", "Flow", "التدفق"],
    ["tFlowR", "{k} L/min per kW · minimum {m} L/min", "{k} ل/د لكل ك.و · الحد الأدنى {m} ل/د"],
    ["tDp", "Differential pressure", "فرق الضغط"],
    ["tDpR", "Setpoint {p} bar · alarm below {a} bar", "نقطة الضبط {p} بار · إنذار تحت {a} بار"],
    ["tApp", "Approach", "الاقتراب"],
    ["tAppR", "Baseline {b} K at {lo} to {hi} % load", "المرجع {b} ك عند حمل {lo} إلى {hi} ٪"],
    ["tHeat", "Heat to liquid", "الحرارة إلى السائل"],
    ["tHeatR", "{p} % of {k} kW IT · headroom {h} kW", "{p} ٪ من {k} ك.و · الهامش {h} ك.و"],
    ["srcCdu", "Source: CDU controller via Modbus TCP into FIN (demo value, assumed)", "المصدر: وحدة تحكم CDU عبر Modbus TCP إلى FIN (قيمة تجريبية، مفترضة)"],
    ["srcCalc", "Source: calculated by EKO from {p} (CDU controller via Modbus TCP into FIN; demo values, assumed)", "المصدر: يحسبه EKO من {p} (وحدة تحكم CDU عبر Modbus TCP إلى FIN؛ قيم تجريبية، مفترضة)"],
    ["ivl", "Interval: every {s} s, stale after {n} missed; last update {t}", "الفاصل: كل {s} ث، قديمة بعد {n} فواصل فائتة؛ آخر تحديث {t}"],
    ["calcd", "Calculated", "محسوبة"],
    ["fSup", "Point P01, the mean of the three supply sensors (P02): {a}, {b} and {c} °C, spread {sp} K (C14).", "النقطة P01، متوسط مستشعرات الإمداد الثلاثة (P02): {a} و {b} و {c} °م، الفارق {sp} ك (C14)."],
    ["fRet", "Formula C02: ΔT = return P03 minus supply P01 = {r} minus {s} = {d} K.", "الصيغة C02: ΔT = العودة P03 ناقص الإمداد P01 = {r} ناقص {s} = {d} ك."],
    ["fFlow", "Formula C03: flow per kW = P07 ÷ IT load = {f} ÷ {k} = {q} L/min per kW. The rack minimum is {m} L/min ({r} a rack).", "الصيغة C03: التدفق لكل ك.و = P07 ÷ حمل تقنية المعلومات = {f} ÷ {k} = {q} ل/د لكل ك.و. الحد الأدنى للخزائن {m} ل/د ({r} لكل خزانة)."],
    ["fDp", "Point P06, supply to return; the pumps hold it at their setpoint (P33).", "النقطة P06، من الإمداد إلى العودة؛ تحافظ عليها المضخات عند نقطة ضبطها (P33)."],
    ["fApp", "Formula C01: approach = TCS supply P01 minus facility supply P08 = {s} minus {f} = {a} K. C16: {d} K against the commissioning baseline at the same load band.", "الصيغة C01: الاقتراب = إمداد TCS P01 ناقص إمداد المنشأة P08 = {s} ناقص {f} = {a} ك. C16: {d} ك مقابل مرجع التشغيل الأولي عند نطاق الحمل نفسه."],
    ["fHeat", "Formula C04: heat to liquid = P07 ÷ 60 × density × specific heat × ΔT = {f} ÷ 60 × {r} × {c} × {d} = {q} kW. C05: {p} % of {k} kW IT. C06: headroom = {cap} kW rated after losing the largest CDU minus {q} kW = {h} kW.", "الصيغة C04: الحرارة إلى السائل = P07 ÷ 60 × الكثافة × الحرارة النوعية × ΔT = {f} ÷ 60 × {r} × {c} × {d} = {q} ك.و. C05: {p} ٪ من {k} ك.و. C06: الهامش = {cap} ك.و مقننة بعد فقد أكبر وحدة ناقص {q} ك.و = {h} ك.و."],
    ["zC", "Loop view", "عرض الحلقة"],
    ["srcInfo", "Where the data comes from: CDU controller (Modbus TCP, BACnet/IP or SNMP; Redfish CoolingUnit where the vendor supports it, through a gateway): temperatures, flow, pressures, pumps, valve, filter, leak, level, control state.\nRow manifold sensors: flow and temperature per rack. BMS: facility water (FWS), dry coolers, room air at the CDUs. Server BMC (Redfish): GPU and cold plate temperatures, optional.\nThick lines are pipes (blue supply, violet return). EKO reads these points; it does not control the CDU.", "من أين تأتي البيانات: وحدة تحكم CDU (Modbus TCP أو BACnet/IP أو SNMP؛ و Redfish CoolingUnit حيث يدعمه المورد، عبر بوابة): الحرارة والتدفق والضغوط والمضخات والصمام والمرشح والتسرب والمستوى وحالة التحكم.\nمستشعرات مشعب الصف: التدفق والحرارة لكل خزانة. BMS: مياه المنشأة (FWS) والمبردات الجافة وهواء الغرفة عند وحدات CDU. وحدة BMC للخادم (Redfish): حرارة GPU والألواح الباردة، اختياري.\nالخطوط السميكة أنابيب (الأزرق إمداد، والبنفسجي عودة). يقرأ EKO هذه النقاط؛ ولا يتحكم في وحدة CDU."],
    ["needT", "What an operator needs from a CDU", "ما يحتاجه المشغل من وحدة CDU"],
    ["needSum", "{a} of {n} in this demo", "{a} من {n} في هذا العرض"],
    ["need.supRet", "Supply and return temperature", "حرارة الإمداد والعودة"],
    ["need.flow", "Flow", "التدفق"],
    ["need.dp", "Differential pressure", "فرق الضغط"],
    ["need.pumps", "Pumps, speed, run hours, N+1", "المضخات والسرعة وساعات التشغيل و N+1"],
    ["need.filter", "Filter differential pressure", "فرق ضغط المرشح"],
    ["need.level", "Tank level and fill pump", "مستوى الخزان ومضخة التعبئة"],
    ["need.leak", "Leak detection and drip tray", "كشف التسرب وصينية التقطير"],
    ["need.valve", "Facility valve command and feedback", "أمر صمام المنشأة وتغذيته الراجعة"],
    ["need.fac", "Facility supply, return and flow", "إمداد المنشأة وعودتها وتدفقها"],
    ["need.ph", "Coolant pH and conductivity (online)", "الأس الهيدروجيني والموصلية لسائل التبريد (مباشرة)"],
    ["need.glycol", "Coolant lab result (glycol, inhibitor, metals)", "نتيجة مختبر سائل التبريد (الغليكول والمثبط والمعادن)"],
    ["need.dew", "Room humidity and dew point", "رطوبة الغرفة ونقطة الندى"],
    ["need.ctl", "Control mode and setpoints", "وضع التحكم ونقاط الضبط"],
    ["shown", "in this demo", "في هذا العرض"],
    ["zD", "Alarms on this pod", "إنذارات هذه الوحدة"],
    ["zDinfo", "Rules A01 to A26 checked against the demo values. The pod is separate from the site: its alarms are not in the site's counts.\nAcknowledged in EKO is recorded in EKO (who, role, when); nothing is sent to the CDU or the BMS.", "القواعد A01 إلى A26 مطبقة على القيم التجريبية. الوحدة منفصلة عن الموقع: إنذاراتها ليست ضمن أعداد الموقع.\nالتسجيل في EKO يُحفظ في EKO (من، والدور، ومتى)؛ ولا يُرسل شيء إلى وحدة CDU أو BMS."],
    ["none", "No active alarm on this pod", "لا إنذار نشط في هذه الوحدة"],
    ["ctl", "Control state", "حالة التحكم"],
    ["ctlPump", "Pumps", "المضخات"],
    ["ctlPumpV", "{m} control, setpoint {v} {u}", "تحكم {m}، نقطة الضبط {v} {u}"],
    ["mDP", "Differential pressure", "فرق الضغط"],
    ["mFlow", "Flow", "التدفق"],
    ["mTemp", "Temperature", "الحرارة"],
    ["mSpeed", "Speed", "السرعة"],
    ["ctlValve", "Facility valve", "صمام المنشأة"],
    ["ctlValveV", "On TCS supply temperature, setpoint {v} °C", "على حرارة إمداد TCS، نقطة الضبط {v} °م"],
    ["ctlValveA", "On approach, setpoint {v} K", "على الاقتراب، نقطة الضبط {v} ك"],
    ["ctlDew", "Dew point override", "تجاوز نقطة الندى"],
    ["ctlLead", "Group lead", "قائد المجموعة"],
    ["ctlLeadV", "{a} duty; {b} standby, {r}", "{a} عاملة؛ {b} احتياطية، {r}"],
    ["ready", "ready", "جاهزة"],
    ["notReady", "not ready", "غير جاهزة"],
    ["ctlMode", "CDU mode", "وضع CDU"],
    ["auto", "Automatic", "آلي"],
    ["manual", "Manual", "يدوي"],
    ["local", "Local", "محلي"],
    ["on", "On", "يعمل"],
    ["off", "Off", "متوقف"],
    ["ctlPr", "Pump redundancy", "احتياط المضخات"],
    ["ctlCr", "CDU redundancy", "احتياط وحدات CDU"],
    ["rHeld", "N+1 held", "N+1 قائم"],
    ["rNone", "No spare", "لا احتياط"],
    ["rShort", "Short", "عجز"],
    ["ctlPrV", "{s} ({a} available, {n} running)", "{s} ({a} متاحة، {n} تعمل)"],
    ["ctlFeeds", "Power feeds", "تغذيات الطاقة"],
    ["feedsOk", "A and B healthy", "A و B سليمتان"],
    ["feedsX", "Feed {f} lost", "فقدان التغذية {f}"],
    ["ctlAge", "Data", "البيانات"],
    ["ctlAgeV", "Every {s} s, last update {t}", "كل {s} ث، آخر تحديث {t}"],
    ["zE", "Loop health", "سلامة الحلقة"],
    ["tabT", "Trends", "المنحنيات"],
    ["r24", "24 h", "24 ساعة"],
    ["r7", "7 d", "7 أيام"],
    ["r30", "30 d", "30 يوما"],
    ["mApp", "Approach", "الاقتراب"],
    ["mFil", "Filter ΔP", "ΔP المرشح"],
    ["mFkw", "Flow per kW", "التدفق لكل ك.و"],
    ["mFill", "Fill pump runs", "تشغيل مضخة التعبئة"],
    ["mDew", "Supply and dew point", "الإمداد ونقطة الندى"],
    ["modelled", "Modelled for the demo (assumed), not measured", "نموذج للعرض (مفترض)، غير مقاس"],
    ["refBase", "Baseline {v} K", "المرجع {v} ك"],
    ["refLim", "Alarm {v} bar", "الإنذار {v} بار"],
    ["refOcp", "OCP {v}", "OCP {v}"],
    ["refSup", "Supply {v} °C", "الإمداد {v} °م"],
    ["refDew", "Dew point", "نقطة الندى"],
    ["fillsNone", "No fill pump start in the last 24 h", "لم تعمل مضخة التعبئة في آخر 24 ساعة"],
    ["perDay", "starts a day", "مرات في اليوم"],
    ["perWeek", "starts a week", "مرات في الأسبوع"],
    ["ctlInfo", "Pump redundancy is C09: available pumps minus running pumps (1 or more: N+1 held; 0: no spare; below 0: short). CDU redundancy is C10, the same rule across the group. Data age is C18: stale after three missed intervals.", "احتياط المضخات هو C09: المضخات المتاحة ناقص العاملة (1 أو أكثر: N+1 قائم؛ 0: لا احتياط؛ أقل من 0: عجز). احتياط وحدات CDU هو C10، القاعدة نفسها على المجموعة. عمر البيانات هو C18: قديمة بعد ثلاثة فواصل فائتة."],
    ["d", "d", "يوم"],
    ["h", "h", "ساعة"],
    ["min", "min", "دقيقة"],
    ["dImm", "immediate", "فوري"],
    ["dS", "after {n} s", "بعد {n} ث"],
    ["dM", "after {n} min", "بعد {n} دقيقة"],
    ["p.critical", "Critical", "حرجة"],
    ["p.high", "High", "عالية"],
    ["p.medium", "Medium", "متوسطة"],
    ["u_c", "°C", "°م"],
    ["u_k", "K", "ك"],
    ["u_bar", "bar", "بار"],
    ["u_lpm", "L/min", "ل/د"],
    ["u_kw", "kW", "ك.و"],
    ["u_pct", "%", "٪"],
    ["r.leakCrit", "Leak detector Critical", "كاشف التسرب حرج"],
    ["r.leakWarn", "Leak detector Warning", "كاشف التسرب تحذير"],
    ["r.tray", "Drip tray leak", "تسرب في صينية التقطير"],
    ["r.supHigh", "TCS supply more than {v} K above setpoint", "إمداد TCS أعلى من نقطة الضبط بأكثر من {v} ك"],
    ["r.supMax", "TCS supply above the rack maximum {v} °C", "إمداد TCS فوق الحد الأقصى للخزانة {v} °م"],
    ["r.supLow", "TCS supply more than {v} K below setpoint", "إمداد TCS أقل من نقطة الضبط بأكثر من {v} ك"],
    ["r.flowLow", "TCS flow below {v} L/min", "تدفق TCS أقل من {v} ل/د"],
    ["r.dpLow", "TCS differential pressure below {v} bar", "فرق ضغط TCS أقل من {v} بار"],
    ["r.pressHigh", "System pressure above {v} bar", "ضغط النظام فوق {v} بار"],
    ["r.pressLow", "System pressure below {v} bar", "ضغط النظام تحت {v} بار"],
    ["r.pumpFault", "Pump fault", "عطل مضخة"],
    ["r.redLost", "Redundancy lost", "فقدان الاحتياط"],
    ["r.stbyNotReady", "Standby CDU not ready", "وحدة CDU الاحتياطية غير جاهزة"],
    ["r.valveDev", "Valve deviation above {v} %", "انحراف الصمام فوق {v} ٪"],
    ["r.facFull", "Facility valve at {v} % or more for 10 min", "صمام المنشأة عند {v} ٪ أو أكثر لمدة 10 دقائق"],
    ["r.facHigh", "Facility supply above {v} °C", "إمداد المنشأة فوق {v} °م"],
    ["r.filter", "Filter ΔP above {v} bar", "ΔP المرشح فوق {v} بار"],
    ["r.tank", "Tank below {v} %", "الخزان تحت {v} ٪"],
    ["r.fills", "Fill events above baseline", "مرات التعبئة فوق المرجع"],
    ["r.spread", "Supply sensors more than {v} K apart", "تباعد مستشعرات الإمداد بأكثر من {v} ك"],
    ["r.dew", "Dew point margin below {v} K", "هامش نقطة الندى تحت {v} ك"],
    ["r.online", "Online coolant quality out of range", "جودة سائل التبريد المقاسة مباشرة خارج النطاق"],
    ["r.lab", "Lab result outside in use limits", "نتيجة المختبر خارج حدود الاستخدام"],
    ["r.feed", "Power feed lost", "فقدان تغذية الطاقة"],
    ["r.stale", "No data from the CDU", "لا بيانات من وحدة CDU"],
    ["r.drift", "Approach more than {v} K above its baseline", "الاقتراب أعلى من مرجعه بأكثر من {v} ك"],
    ["p_title", "Liquid cooling (CDU)", "التبريد السائل (CDU)"],
    ["p_info", "This configuration is modelled on demo data to show how EKO represents this equipment. It is not a production site.", "هذا التكوين مبني على بيانات تجريبية لبيان كيف يمثل EKO هذه المعدات. ليس موقع تشغيل فعلي."],
    ["p_info2", "The pod is separate from the site: it adds no alarm to the site's counts and no kW to the site's totals. Every value is assumed; each carries its basis in the equipment card.", "الوحدة منفصلة عن الموقع: لا تضيف أي إنذار إلى أعداد الموقع ولا أي كيلوواط إلى مجاميعه. كل قيمة مفترضة، ومع كل منها أساسها في بطاقة المعدة."],
    ["p_illus", "Illustrative configuration.", "تكوين توضيحي."],
    ["p_dry", "Dry coolers", "المبردات الجافة"],
    ["p_dryV", "{n} units · assist {a}", "{n} وحدات · المساعد {a}"],
    ["p_fwl", "Facility water", "مياه المنشأة"],
    ["p_fwlV", "FWS · supply {s} °C · {c}", "FWS · الإمداد {s} °م · {c}"],
    ["p_hxL", "Plate heat exchanger", "مبادل حراري لوحي"],
    ["p_pumpsV", "Pumps {r} of {n} · {s} %", "المضخات {r} من {n} · {s} ٪"],
    ["p_filtV", "Filter ΔP {v} bar", "ΔP المرشح {v} بار"],
    ["p_leakV", "Leak {v}", "التسرب {v}"],
    ["p_duty", "Duty, running", "عاملة، تعمل"],
    ["p_standbyR", "Standby, ready", "احتياطية، جاهزة"],
    ["p_standbyN", "Standby, not ready", "احتياطية، غير جاهزة"],
    ["p_man", "Row manifold", "مشعب الصف"],
    ["p_manV", "Flow and temperature per rack", "التدفق والحرارة لكل خزانة"],
    ["p_manF", "{f} L/min", "{f} ل/د"],
    ["p_rackV", "{k} kW · {f} L/min", "{k} ك.و · {f} ل/د"],
    ["bySrc.cdu", "CDU controller", "وحدة تحكم CDU"],
    ["bySrc.eko", "EKO rule", "قاعدة EKO"],
    ["bySrc.both", "CDU controller and EKO rule, shown once", "وحدة تحكم CDU وقاعدة EKO، يظهر مرة واحدة"],
    ["p_noneV", "none", "لا يوجد"]
,
    ["labT", "Last lab result", "آخر نتيجة مختبر"],
    ["labSub", "{d} · {lab} · {ref}", "{d} · {lab} · {ref}"],
    ["colP", "Parameter", "المعيار"],
    ["colR", "Result", "النتيجة"],
    ["colL", "In use limit", "حد الاستخدام"],
    ["colS", "State", "الحالة"],
    ["within", "Within", "ضمن الحد"],
    ["outside", "Outside", "خارج الحد"],
    ["lp.glycolPct", "Glycol", "الغليكول"],
    ["lp.ph", "pH ({i})", "الأس الهيدروجيني ({i})"],
    ["lp.reserveMl", "Reserve alkalinity", "القلوية الاحتياطية"],
    ["lp.cuPpm", "Copper", "النحاس"],
    ["lp.fePpm", "Iron", "الحديد"],
    ["lp.hardPpm", "Hardness", "العسر"],
    ["lp.clPpm", "Chloride", "الكلوريد"],
    ["lp.so4Ppm", "Sulfate", "الكبريتات"],
    ["lim", "{a} to {b}", "{a} إلى {b}"],
    ["limLo", "above {a}", "فوق {a}"],
    ["limHi", "below {b}", "تحت {b}"],
    ["labNext", "Next sample due {d}", "العينة التالية مستحقة {d}"],
    ["labOnline", "Online now: pH {p}, conductivity {c} µS/cm, turbidity not fitted", "القياس المباشر الآن: الأس الهيدروجيني {p}، الموصلية {c} ميكروسيمنز/سم، العكارة غير مركبة"],
    ["labSrc", "Limits: {b}", "الحدود: {b}"],
    ["addLab", "Add lab result", "إضافة نتيجة مختبر"],
    ["addBase", "Add baseline", "إضافة مرجع"],
    ["logItem", "Log item", "تسجيل بند"],
    ["engOnly", "Engineers add records", "يضيف المهندسون السجلات"],
    ["cmms", "Open in CAFM", "فتح في CAFM"],
    ["cmmsTip", "The CAFM link is set per site; there is none in this demo", "رابط CAFM يُضبط لكل موقع؛ لا يوجد في هذا العرض"],
    ["baseT", "Commissioning baseline", "مرجع التشغيل الأولي"],
    ["baseSub", "{d} · {ph} · {ref}", "{d} · {ph} · {ref}"],
    ["band", "Load band {lo} to {hi} % (now {n} %)", "نطاق الحمل {lo} إلى {hi} ٪ (الآن {n} ٪)"],
    ["colV", "Value", "القيمة"],
    ["colB", "Commissioning", "التشغيل الأولي"],
    ["colN", "Now", "الآن"],
    ["colD", "Drift", "الانحراف"],
    ["bApp", "Approach", "الاقتراب"],
    ["bDt", "ΔT", "ΔT"],
    ["bFlow", "Flow", "التدفق"],
    ["bSpeed", "Pump speed for this flow", "سرعة المضخة لهذا التدفق"],
    ["bDp", "Differential pressure", "فرق الضغط"],
    ["bFil", "Filter ΔP", "ΔP المرشح"],
    ["bFills", "Fill events a week", "مرات التعبئة في الأسبوع"],
    ["baseTests", "Hydrostatic {b} bar for {m} min: {h} · flush: {f} · failure mode tests: {n} of {t} pass", "اختبار الضغط {b} بار لمدة {m} دقيقة: {h} · الغسل: {f} · اختبارات أنماط العطل: {n} من {t} ناجحة"],
    ["pass", "pass", "ناجح"],
    ["fail", "fail", "راسب"],
    ["mtHours", "Run hours", "ساعات التشغيل"],
    ["mtPump", "Pump", "المضخة"],
    ["mtRun", "Running", "تعمل"],
    ["mtStop", "Stopped", "متوقفة"],
    ["mtChg", "Last pump changeover {d}, {n} days ago, weekly", "آخر تبديل للمضخات {d}، قبل {n} أيام، أسبوعيا"],
    ["mtFil", "Filter last cleaned {d}; loading {p} %", "آخر تنظيف للمرشح {d}؛ الامتلاء {p} ٪"],
    ["mtNext", "Next service {d}", "الخدمة التالية {d}"],
    ["mtLog", "Maintenance and fill log", "سجل الصيانة والتعبئة"],
    ["lg.topup", "Top up {l} L", "تعبئة {l} لتر"],
    ["lg.changeover", "Pump changeover", "تبديل المضخات"],
    ["lg.filter", "Filter cleaned", "تنظيف المرشح"],
    ["lg.other", "{t}", "{t}"],
    ["lgBy", "{by} · {wo}", "{by} · {wo}"],
    ["drLab", "Add lab result", "إضافة نتيجة مختبر"],
    ["drBase", "Add baseline", "إضافة مرجع"],
    ["drLog", "Log item", "تسجيل بند"],
    ["save", "Save", "حفظ"],
    ["cancel", "Cancel", "إلغاء"],
    ["discard", "Discard the entries", "تجاهل الإدخالات"],
    ["dirtyQ", "The entries are not saved.", "الإدخالات غير محفوظة."],
    ["badF", "Check the marked fields", "راجع الحقول المعلَّمة"],
    ["saved", "Added by {u} ({r}) at {t}. Records are added, never changed.", "أضافه {u} ({r}) عند {t}. تُضاف السجلات ولا تُغيَّر."],
    ["fDate", "Date", "التاريخ"],
    ["fLab", "Laboratory", "المختبر"],
    ["fRef", "Report reference", "مرجع التقرير"],
    ["fBand", "Load band, lower % (for example 90)", "نطاق الحمل، الحد الأدنى ٪ (مثلا 90)"],
    ["fItem", "Item", "البند"],
    ["fWo", "Work order reference", "مرجع أمر العمل"],
    ["fL", "Top up, litres", "التعبئة، لتر"],
    ["fSpeed", "Pump speed %", "سرعة المضخة ٪"],
    ["fFlowL", "Flow L/min", "التدفق ل/د"],
    ["fDpB", "Differential pressure bar", "فرق الضغط بار"],
    ["fAppK", "Approach K", "الاقتراب ك"],
    ["fDtK", "ΔT K", "ΔT ك"],
    ["drClose", "Close", "إغلاق"],
    ["rulesT", "Alarm rules (illustrative, site defaults)", "قواعد الإنذار (توضيحية، إعدادات الموقع الافتراضية)"],
    ["gCdu", "Raised by the CDU controller (EKO checks the same points)", "ترفعها وحدة تحكم CDU (ويفحص EKO النقاط نفسها)"],
    ["gEko", "EKO rules (the CDU does not raise these)", "قواعد EKO (لا ترفعها وحدة CDU)"],
    ["colId", "Rule", "القاعدة"],
    ["colCond", "Condition and default", "الشرط والقيمة الافتراضية"],
    ["colPri", "Priority", "الأولوية"],
    ["states", "States, not alarms: dew point override on, pump changeover overdue, coolant sample due or overdue, maintenance due, CDU in manual or local mode.", "حالات وليست إنذارات: تجاوز نقطة الندى يعمل، تبديل المضخات متأخر، عينة سائل التبريد مستحقة أو متأخرة، صيانة مستحقة، وحدة CDU في الوضع اليدوي أو المحلي."],
    ["srcDef", "Default from: {s}", "القيمة الافتراضية من: {s}"],
    ["mtInfo", "Filter loading is C11: (filter ΔP minus its clean value) ÷ (alarm limit minus clean value). Days since the pump changeover is C17, from the pump run states.", "امتلاء المرشح هو C11: (ΔP المرشح ناقص قيمته نظيفا) ÷ (حد الإنذار ناقص القيمة نظيفا). الأيام منذ تبديل المضخات هي C17، من حالات تشغيل المضخات."],
    ["baseInfo", "Drift is C16: the value now minus the commissioning value at the same 10 % load band.", "الانحراف هو C16: القيمة الآن ناقص قيمة التشغيل الأولي عند نطاق الحمل نفسه بخطوة 10 ٪."],
    ["rulesBtn", "Alarm rules ({n})", "قواعد الإنذار ({n})"],
    ["labDemo", "Site laboratory (assumed)", "مختبر الموقع (مفترض)"],
    ["note", "Acknowledge in EKO", "إقرار في EKO"],
    ["noted", "Acknowledged in EKO by {u} ({r}) at {t}. Nothing is sent to the CDU or the BMS.", "أقرّ به {u} ({r}) في EKO عند {t}. لا يُرسل شيء إلى وحدة CDU أو BMS."],
    ["ackCdu", "CDU controller acknowledgement: not acknowledged (as the CDU reports it)", "إقرار وحدة تحكم CDU: غير مُقَر (كما تبلغ عنه وحدة CDU)"],
    ["ackEko", "EKO rule: the source has no acknowledgement", "قاعدة EKO: لا إقرار في المصدر"],
    ["tabC", "Coolant", "سائل التبريد"],
    ["tabB", "Baseline", "المرجع"],
    ["tabM", "Maintenance", "الصيانة"],
    ["alTip", "Rule {id}", "القاعدة {id}"]
,
    ["noteCf", "Acknowledge \"{t}\" in EKO? Nothing is sent to the CDU or the BMS.", "تسجيل «{t}» في EKO؟ لا يُرسل شيء إلى وحدة CDU أو BMS."]
,
    ["b_dep", "Depends on", "يعتمد على"],
    ["b_feeds", "Feeds", "يغذي"],
    ["b_nothing", "Nothing in this illustration", "لا شيء في هذا التوضيح"],
    ["b_close", "Close the card", "إغلاق البطاقة"],
    ["b_cHx", "Heat exchanger", "المبادل الحراري"],
    ["b_cHxV", "Plate", "لوحي"],
    ["b_cPumps", "Pumps running", "المضخات العاملة"],
    ["b_cSpeed", "Pump speed", "سرعة المضخة"],
    ["b_cValve", "Valve", "الصمام"],
    ["b_cFilt", "Filter ΔP", "ΔP المرشح"],
    ["b_cLeak", "Leak", "التسرب"],
    ["b_cLevel", "Reservoir level", "مستوى الخزان"],
    ["b_cReady", "Ready", "جاهزة"],
    ["b_yes", "Yes", "نعم"],
    ["b_no", "No", "لا"],
    ["b_cSup", "Secondary supply / return", "إمداد / عودة الحلقة الثانوية"],
    ["b_cDp", "Differential pressure setpoint", "نقطة ضبط فرق الضغط"],
    ["b_cFlow", "Flow", "التدفق"],
    ["b_cHeat", "Heat to liquid", "الحرارة إلى السائل"],
    ["b_cUnits", "Units", "الوحدات"],
    ["b_cFans", "Fans", "المراوح"],
    ["b_cAssist", "Adiabatic assist", "المساعد الأديباتي"],
    ["b_cWater", "Water this hour", "المياه هذه الساعة"],
    ["b_cFSup", "Supply / return", "الإمداد / العودة"],
    ["b_cClass", "Class", "الفئة"],
    ["b_cClassV", "{c}, supply limit {v} °C", "{c}، حد الإمداد {v} °م"],
    ["b_cTotal", "Total flow", "إجمالي التدفق"],
    ["b_cPer", "Sensed per rack", "القياس لكل خزانة"],
    ["b_cPerV", "Flow, supply and return, {n} racks", "التدفق والإمداد والعودة، {n} خزائن"],
    ["b_cLoad", "IT load", "حمل تقنية المعلومات"],
    ["b_cRackSup", "Supply / return", "الإمداد / العودة"],
    ["b_racksR", "{a} to {b} ({n} racks)", "{a} إلى {b} ({n} خزائن)"],
    ["b_rDuty", "Duty", "عاملة"],
    ["b_rStby", "Standby", "احتياطية"],
    ["b_basis", "Assumed: {b}", "مفترض: {b}"],
    ["b_bs_cduD", "Coolant distribution unit, duty; rating and pump power assumed. Points a CDU controller commonly reports: plate heat exchanger, two pumps (one running), pump speed, valve, filter differential pressure, leak and reservoir level; values assumed", "وحدة توزيع سائل التبريد، عاملة؛ السعة وقدرة المضخة مفترضتان. النقاط التي تبلغ عنها وحدة تحكم CDU عادة: المبادل الحراري اللوحي، ومضختان (إحداهما تعمل)، وسرعة المضخة، والصمام، وفرق ضغط المرشح، والتسرب، ومستوى الخزان؛ القيم مفترضة"],
    ["b_bs_cduS", "Coolant distribution unit, standby; it takes the load if the duty unit stops. The standby unit reports ready with its pumps stopped; values assumed", "وحدة توزيع سائل التبريد، احتياطية؛ تتولى الحمل إذا توقفت الوحدة العاملة. تبلغ الوحدة الاحتياطية أنها جاهزة ومضختاها متوقفتان؛ القيم مفترضة"],
    ["b_bs_rack", "The same architecture is described as scaling from 100 kW to over 1 MW a rack; 120 kW a rack assumed", "تُوصف البنية نفسها بأنها تتسع من 100 ك.و إلى أكثر من 1 م.و للخزانة؛ المفترض 120 ك.و للخزانة"],
    ["b_bs_dry", "Dry coolers with adiabatic assist; the assist runs in the hot hours, and when it is off the pod uses no water (assumed). Water meter on the assist supply: {l} L/h this hour", "مبردات جافة مع مساعد أديباتي؛ يعمل المساعد في الساعات الحارة، وحين يكون متوقفا لا تستهلك الوحدة مياه (مفترض). عداد المياه على إمداد المساعد: {l} ل/س هذه الساعة"],
    ["outOff", "Outdoor {t} °C: the fans alone hold {s} °C, the assist is off, no water this hour", "الهواء الخارجي {t} °م: المراوح وحدها تحافظ على {s} °م، والمساعد متوقف، ولا مياه هذه الساعة"],
    ["outOffS", "Outdoor {t} °C: fans alone hold {s} °C, no water", "الخارج {t} °م: المراوح وحدها تحافظ على {s} °م، بلا مياه"],
    ["outOn", "Outdoor {t} °C: the assist is on, {l} L/h this hour", "الهواء الخارجي {t} °م: المساعد يعمل، {l} ل/س هذه الساعة"],
    ["outOnS", "Outdoor {t} °C: assist on, {l} L/h", "الخارج {t} °م: المساعد يعمل، {l} ل/س"],
    ["b_cOut", "Outdoor air, this hour", "الهواء الخارجي، هذه الساعة"],
    ["b_cDesign", "Summer design point", "نقطة التصميم الصيفية"],
    ["b_cDesignV", "About {l} L/h (calculated)", "نحو {l} ل/س (محسوب)"],
    ["b_bs_design", "design water {l} L/h: calculated for {k} kW at the summer design point with the assist on", "مياه التصميم {l} ل/س: محسوبة لـ {k} ك.و عند نقطة التصميم الصيفية مع تشغيل المساعد"],
    ["b_bs_fwl", "Warm facility water so the dry coolers can reject the liquid heat with the adiabatic assist at a Gulf design point, with no chiller (assumed)", "مياه منشأة دافئة لتتمكن المبردات الجافة من طرد حرارة السائل بمساعدة المساعد الأديباتي عند نقطة تصميم خليجية، دون مبرد (مفترض)"],
    ["b_bs_man", "A row manifold with flow and temperature sensing per rack (assumed)", "مشعب صف مع استشعار التدفق والحرارة لكل خزانة (مفترض)"],
    ["u_lph", "L/h", "ل/س"],
    ["wk", "Walkthroughs", "جولات العرض"],
    ["wkMenu", "Walkthroughs, demo", "جولات العرض، تجريبي"],
    ["wkHeat", "Heat path", "مسار الحرارة"],
    ["wkPow", "Power path", "مسار الطاقة"],
    ["wkFault", "CDU fault playback", "تشغيل عطل CDU"],
    ["wkLeak", "Leak scenario", "سيناريو التسرب"],
    ["wkIrk", "Alternative design: in-rack CDUs (illustrative)", "تصميم بديل: وحدة CDU في كل خزانة (توضيحي)"],
    ["wk3d", "Needs the 3D view, which is not on screen here", "يحتاج إلى العرض ثلاثي الأبعاد، وهو غير ظاهر هنا"],
    ["vw3d", "3D view", "العرض ثلاثي الأبعاد"],
    ["vwDiag", "diagram", "المخطط"],
    ["vwHere", "this view", "هذا العرض"],
    ["wkBar", "Walkthrough: {n} · showing the {v}", "جولة: {n} · يُعرض {v}"],
    ["wkExit", "Exit walkthrough", "إنهاء الجولة"],
    ["wkInfoLeak", "Demo leak under the row manifold at RK-AI-05. No alarm is raised on the site and nothing is written; Exit walkthrough or Esc returns to the view you were on.", "تسرب تجريبي تحت مشعب الصف عند RK-AI-05. لا يُرفع أي إنذار في الموقع ولا يُكتب شيء؛ إنهاء الجولة أو Esc يعيدك إلى العرض الذي كنت فيه."],
    ["wkInfoFault", "Illustrative: the duty CDU stops and the standby takes over. No alarm is raised on the site and no site count changes.", "توضيحي: تتوقف وحدة CDU العاملة وتتولى الاحتياطية الحمل. لا يُرفع أي إنذار في الموقع ولا يتغير أي عدد فيه."],
    ["invBack", "Back to Liquid cooling", "العودة إلى التبريد السائل"],
    ["invT", "Investigation", "التحقيق"],
    ["invRaised", "Raised {t}, active {d}", "رُفع {t}، نشط منذ {d}"],
    ["reads", "What EKO reads", "ما يقرؤه EKO"],
    ["where", "Where", "الموقع"],
    ["check", "What to check", "ما الذي يجب فحصه"],
    ["act", "What the operator does", "ما يفعله المشغل"],
    ["wo", "Raise request (simulated)", "رفع الطلب (محاكاة)"],
    ["woDone", "Request drafted at {t}, simulated: not sent to CAFM", "صيغ الطلب عند {t}، محاكاة: لم يُرسل إلى CAFM"],
    ["invClr", "The alarm clears when its condition ends; EKO cannot clear it.", "يزول الإنذار عندما ينتهي شرطه؛ لا يستطيع EKO مسحه."],
    ["rd.fills", "Fill pump starts: {n} in 7 days; the rule raises above {x} times the commissioning rate of {b} a week.", "تشغيل مضخة التعبئة: {n} مرات في 7 أيام؛ ترفع القاعدة الإنذار فوق {x} أضعاف معدل التشغيل الأولي البالغ {b} في الأسبوع."],
    ["wh.fills", "{a} make-up tank and fill pump", "خزان التعويض ومضخة التعبئة في {a}"],
    ["ck.fills", "Look for coolant on the floor and in the drip trays along the row|Compare the tank level fall ({l} % in 7 days) with the top ups logged|Check the quick disconnects and the manifold joints at the last change", "ابحث عن سائل تبريد على الأرض وفي صواني التقطير على طول الصف|قارن انخفاض مستوى الخزان ({l} ٪ في 7 أيام) بمرات التعبئة المسجلة|افحص الوصلات السريعة ووصلات المشعب عند آخر تغيير"],
    ["rd.gen", "{c}: rule {id}, checked on the CDU points every {s} s.", "{c}: القاعدة {id}، تُفحص على نقاط CDU كل {s} ث."],
    ["wh.gen", "{a}", "{a}"],
    ["ck.gen", "Read the CDU controller's own alarm list for this condition|Check the related points on the loop view", "اقرأ قائمة إنذارات وحدة تحكم CDU لهذا الشرط|افحص النقاط ذات الصلة في عرض الحلقة"],
    ["rowOpen", "Open the investigation for {id}", "فتح التحقيق في {id}"],
    ["k_wiT", "What if {a} trips", "ماذا لو فُصلت {a}"],
    ["k_wiCard1", "{a} served {r} through {m}.", "{a} كانت تخدم {r} عبر {m}."],
    ["k_wiCard2", "{b} takes over the {k} kW to liquid; the secondary supply holds {s} °C (modelled).", "{b} تتولى {k} ك.و إلى السائل؛ ويبقى إمداد الحلقة الثانوية عند {s} °م (نموذج)."],
    ["k_wiCard3", "No alarm record is created and no site count changes.", "لا يُنشأ أي سجل إنذار ولا يتغير أي عدد في الموقع."],
    ["k_clear", "Clear", "مسح"],
    ["k_lkReset", "Reset", "إعادة الضبط"],
    ["k_lkT", "Leak under the row manifold at {r}", "تسرب تحت مشعب الصف عند {r}"],
    ["k_lkStep", "Step {i} of {n}", "الخطوة {i} من {n}"],
    ["k_lkInfo", "**What EKO reads:** the leak detector's state (OK, Warning or Critical) from the CDU controller, with its zone and the time it changed.\n**What EKO does not do:** no valve control and no command to the CDU or its pumps; EKO reads the plant and never writes to it. Acknowledged in EKO is recorded in EKO (who, role, when); nothing is sent to the plant.\n**This demo:** page state on the illustrative pod; no alarm record, no site count changed.", "**ما يقرؤه EKO:** حالة كاشف التسرب (طبيعي أو تحذير أو حرج) من وحدة تحكم CDU، مع منطقته ووقت تغيرها.\n**ما لا يفعله EKO:** لا تحكم في الصمامات ولا أي أمر إلى وحدة CDU أو مضخاتها؛ يقرأ EKO المنشأة ولا يكتب إليها أبدا. التسجيل في EKO يُحفظ في EKO (من، والدور، ومتى)؛ ولا يُرسل شيء إلى المنشأة.\n**هذا العرض:** حالة صفحة على الوحدة التوضيحية؛ لا سجل إنذار ولا يتغير أي عدد في الموقع."],
    ["k_critical", "Critical", "حرج"],
    ["k_lkBack", "Back", "رجوع"],
    ["k_lkNext", "Next", "التالي"],
    ["k_lkFinish", "Finish", "إنهاء"],
    ["k_s1T", "Leak detected", "اكتشاف تسرب"],
    ["k_s1a", "The leak rope under {m} at {r} reports Critical, zone {z}.", "حبل كشف التسرب تحت {m} عند {r} يبلغ عن حالة حرجة، المنطقة {z}."],
    ["k_s1b", "Read from {c} at {t} (demo clock).", "قُرئ من {c} عند {t} (ساعة العرض)."],
    ["k_s1c", "A leak detector reports one of three states: OK, Warning or Critical.", "يبلغ كاشف التسرب عن إحدى ثلاث حالات: طبيعي أو تحذير أو حرج."],
    ["k_s2T", "What it affects", "ما الذي يتأثر"],
    ["k_s2a", "{r}, and the racks beside it: the rope reports a zone, not a rack, so zone {z} covers {l} (zone layout assumed).", "{r} والخزائن المجاورة لها: يبلغ الحبل عن منطقة وليس عن خزانة، لذلك تغطي المنطقة {z} الخزائن {l} (تقسيم المناطق مفترض)."],
    ["k_s2b", "Secondary differential pressure {a} to {b} bar over the last minutes (assumed): coolant leaving the loop.", "فرق ضغط الحلقة الثانوية من {a} إلى {b} بار في الدقائق الأخيرة (مفترض): سائل التبريد يخرج من الحلقة."],
    ["k_s2c", "Reservoir level {a} to {b} % (assumed).", "مستوى الخزان من {a} إلى {b} ٪ (مفترض)."],
    ["k_s2t", "Last {n} min (assumed)", "آخر {n} دقيقة (مفترض)"],
    ["k_s2dp", "ΔP {v} bar", "ΔP {v} بار"],
    ["k_s2lv", "Level {v} %", "المستوى {v} ٪"],
    ["k_s3T", "What to check", "ما الذي يجب فحصه"],
    ["k_c1", "Isolation valves for {r}", "صمامات العزل للخزانة {r}"],
    ["k_c1v", "Not in the data", "غير موجودة في البيانات"],
    ["k_c1n", "No valve point for this rack in the demo data; with one, EKO shows its state from the CDU controller or the BMS.", "لا توجد نقطة صمام لهذه الخزانة في بيانات العرض؛ ومع وجودها يعرض EKO حالتها من وحدة تحكم CDU أو BMS."],
    ["k_c2", "Drip tray under {r}", "صينية التقطير تحت {r}"],
    ["k_c2v", "Check on site", "افحص في الموقع"],
    ["k_c2n", "No drip tray sensor in the demo data.", "لا يوجد مستشعر لصينية التقطير في بيانات العرض."],
    ["k_c3", "Standby {s}", "الوحدة الاحتياطية {s}"],
    ["k_c3n", "Ready to take the loop; level {l} %, from the CDU controller.", "جاهزة لتولي الحلقة؛ المستوى {l} ٪، من وحدة تحكم CDU."],
    ["k_c3nn", "Not ready; level {l} %, from the CDU controller.", "غير جاهزة؛ المستوى {l} ٪، من وحدة تحكم CDU."],
    ["k_s4T", "What the operator does", "ما يفعله المشغل"],
    ["k_o1", "Acknowledge it in EKO: EKO records who, role and when; nothing is sent to the CDU or the BMS.", "سجّله في EKO: يسجل EKO من سجّله ودوره ومتى؛ ولا يُرسل شيء إلى وحدة CDU أو BMS."],
    ["k_ack", "Acknowledge in EKO", "إقرار في EKO"],
    ["k_acked", "Acknowledged in EKO by {u} ({r}) at {t}", "سجّله {u} ({r}) في EKO عند {t}"],
    ["k_ackCf", "Note the leak in EKO? Nothing is sent to the CDU or the BMS.", "تسجيل التسرب في EKO؟ لا يُرسل شيء إلى وحدة CDU أو BMS."],
    ["k_o2", "Raise a work order request for {r}.", "رفع طلب أمر عمل للخزانة {r}."],
    ["k_o3", "The source system clears the alarm when the leak is dry: the detector returns to OK and EKO shows the clear. EKO cannot clear it.", "يمسح النظام المصدر الإنذار عندما يجف التسرب: يعود الكاشف إلى طبيعي ويعرض EKO المسح. لا يستطيع EKO مسحه."],
    ["k_you", "you", "أنت"],
    ["k_zoneL", "Rope zone {z} (assumed)", "منطقة الحبل {z} (مفترضة)"],
    ["k_lvlV", "Level {v} %", "المستوى {v} ٪"],
    ["k_dpDip", "From {v} bar (assumed)", "من {v} بار (مفترض)"],
    ["k_tookOver", "Took over", "تولت الحمل"],
    ["k_tripped", "Stopped", "متوقفة"]
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.cdu.' + k] = en; I.ar['dc.cdu.' + k] = ar; });

  const NB = String.fromCharCode(0xA0);
  /* a figure and its unit never part at a line end */
  const KEEP = /(\d) (?=(?:%|٪|°C|°م|K|ك|kW|ك\.و|L\/min|ل\/د|bar|بار|d|h|min|يوم|ساعة|دقيقة|s|ث)(?![A-Za-zء-ي]))/g;
  const w = (E, k, v) => U.t(E, 'dc.cdu.' + k, v).replace(KEEP, '$1' + NB);
  const u = (E, k) => w(E, 'u_' + k);
  /* the outdoor air this hour: the same sensor curve the Efficiency page draws */
  const outC = E => { const EF = window.EKO_DC_EF; return EF && EF.outdoor ? EF.outdoor(E, E.nowMs()) : null; };
  function outLine(E, short){
    const t = outC(E), X = cduOf(E); if(t == null || !X) return '';
    return X.dry.assist ? w(E, short ? 'outOnS' : 'outOn', { t: num(t, 1), l: num(X.dry.meter.lph) }) : w(E, short ? 'outOffS' : 'outOff', { t: num(t, 1), s: num(X.facility.supplyC) });
  }
  const cduOf = E => (E.data && E.data.dataCentre || {}).cdu;
  const at = (E, ms) => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return p(d.getHours()) + ':' + p(d.getMinutes()); };
  const hms = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); };
  const MON = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'] };
  const dayAt = (E, ms) => { const d = new Date(ms); return d.getDate() + ' ' + MON[E.lang === 'ar' ? 'ar' : 'en'][d.getMonth()] + ' ' + iso(E, at(E, ms)); };
  const dateAt = (E, ms) => { const d = new Date(ms); return d.getDate() + ' ' + MON[E.lang === 'ar' ? 'ar' : 'en'][d.getMonth()] + ' ' + d.getFullYear(); };
  function dur(E, ms){
    const m = Math.max(0, Math.round(ms / 60000)), dd = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60), mm = m % 60;
    return dd ? dd + ' ' + w(E, 'd') + ' ' + hh + ' ' + w(E, 'h') : hh ? hh + ' ' + w(E, 'h') + ' ' + mm + ' ' + w(E, 'min') : mm + ' ' + w(E, 'min');
  }

  const recsOf = E => E.state.dcCduRecs || { lab: [], base: [], log: [] };
  const localDate = ms => { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  const parseDate = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : NaN; };
  /* the lab result in use: the last one an engineer added, else the site's own */
  function labNow(E, X, now){
    const r = recsOf(E).lab, nextDueMs = now + X.lab.nextInD * 864e5;
    return r.length ? Object.assign({}, X.lab, r[r.length - 1], { dateMs: parseDate(r[r.length - 1].date), nextDueMs }) : Object.assign({}, X.lab, { dateMs: now - X.lab.agoD * 864e5, nextDueMs });
  }

  /* ---------- the walkthrough on this page: 'fault' (the duty CDU stops) or 'leak' (four steps) ---------- */
  const LK_N = 4;
  const wkOf = E => { const k = E.state && E.state.dcCduWk, X = cduOf(E); return k === 'fault' || (k === 'leak' && X && X.leakDemo) ? k : ''; };
  const lkOf = E => wkOf(E) === 'leak' ? Math.min(LK_N, Math.max(1, +E.state.dcCduLk || 1)) : 0;

  /* ---------- the point values P01 to P39 at the page clock ---------- */
  function V(E){
    const X = cduOf(E), sec = X.interval.s, now = E.nowMs(), H = 36e5, D = 864e5;
    const v = {
      now, P01: X.secondary.supplyC, P02: X.sensors.supplyC.slice(), P03: X.secondary.returnC, P04: X.pressures.supplyBar, P05: X.pressures.returnBar, P06: X.secondary.dpBar,
      P07: X.racks.reduce((s, r) => s + r.flowLpm, 0), P08: X.facility.supplyC, P09: X.facility.returnC, P11: X.facility.flowLpm, P12: X.valve.cmdPct, P13: X.valve.fbPct,
      pumps: X.pumps.map(p => Object.assign({}, p)), P19: X.filter.dpBar, P20: X.tank.levelPct, fills: X.fillsAgoH.map(h => now - h * H),
      zones: X.leak.zones.map(z => Object.assign({}, z)), P23: X.leak.tray, P24: X.room.airC, P25: X.room.rhPct, P26: X.room.dewPointC, P27: X.coolantOnline.ph, P28: X.coolantOnline.condUsCm,
      P30: Object.assign({}, X.feeds), ctl: Object.assign({}, X.control), codes: X.alarmCodes.slice(), comms: X.comms,
      cdus: X.cdus.map(c => ({ id: c.id, role: c.role, ready: c.ready, run: c.role === 'duty', comms: 'OK', rated: c.ratedKw })),
      it: X.racks.reduce((s, r) => s + r.kw, 0), racks: X.racks.length,
      last: Math.floor(now / (sec * 1000)) * sec * 1000 - X.interval.lastAgoS * 1000, weekAgo: X.tank.weekAgoPct,
      lastChangeover: now - X.changeover.agoH * H, lab: labNow(E, X, now)
    };
    /* a walkthrough changes the values on this page only: nothing is written to the site's data */
    const k = wkOf(E), LD = X.leakDemo;
    if(k === 'leak'){ const z = v.zones.find(q => q.id === LD.zone); if(z) z.state = LD.state; v.codes.push({ code: 'LEAK ' + LD.zone, rule: 'A01' });
      if(lkOf(E) >= 2){ v.P06 = LD.dpBar[LD.dpBar.length - 1]; v.P20 = LD.levelPct[LD.levelPct.length - 1]; } }
    if(k === 'fault'){ const d = v.cdus.find(q => q.role === 'duty'), sb = v.cdus.find(q => q.role === 'standby'); d.run = false; d.ready = false; sb.run = true;
      v.pumps.forEach(p => { if(p.cdu === d.id){ p.run = false; p.speedPct = 0; } if(p.cdu === sb.id && /A$/.test(p.id)){ p.run = true; p.speedPct = 70; } }); }
    return v;
  }

  /* ---------- the calculated values C01 to C18 ---------- */
  function calc(E, v){
    const X = cduOf(E), cool = X.coolant, B = X.baseline;
    const C01 = v.P01 - v.P08, C02 = v.P03 - v.P01, C03 = v.P07 / v.it, C04 = v.P07 / 60 * cool.densityKgL * cool.cpKjKgK * C02, C05 = C04 / v.it * 100;
    const cap = v.cdus.reduce((s, c) => s + c.rated, 0) - Math.max(...v.cdus.map(c => c.rated)), C06 = cap - C04;
    const T = v.P24, RH = v.P25, g = Math.log(RH / 100) + 17.62 * T / (243.12 + T), C07 = 243.12 * g / (17.62 - g), dew = v.P26 != null ? v.P26 : C07, C08 = v.P01 - dew;
    const runC = v.cdus.find(c => c.run) || v.cdus[0], pumpsOf = v.pumps.filter(p => p.cdu === runC.id), pa = pumpsOf.filter(p => !p.fault).length, pr = pumpsOf.filter(p => p.run).length;
    const red = n => n >= 1 ? 'held' : n === 0 ? 'none' : 'short';
    const ca = v.cdus.filter(c => (c.run || c.ready) && c.comms === 'OK').length, cr = v.cdus.filter(c => c.run).length;
    const C11 = (v.P19 - X.filter.cleanBar) / (X.filter.limitBar - X.filter.cleanBar) * 100, C12 = Math.abs(v.P12 - v.P13), C13 = v.P13 >= X.site.valveFullPct ? 'none' : 'ok', C14 = Math.max(...v.P02) - Math.min(...v.P02);
    const wk = v.fills.filter(t => t <= v.now && t > v.now - 7 * 864e5).length, dayN = v.fills.filter(t => t <= v.now && t > v.now - 864e5).length, loss = v.weekAgo - v.P20;
    const load = v.it / X.itDesignKw * 100, band = B.bands.find(b => load >= b.lo && load <= b.hi) || B.bands[B.bands.length - 1], runP = v.pumps.find(p => p.run) || { speedPct: 0 };
    const C16 = { app: C01 - band.approachK, speed: runP.speedPct - band.speedPct, dp: v.P06 - band.dpBar };
    const C17 = Math.floor((v.now - v.lastChangeover) / 864e5), C18 = Math.round((v.now - v.last) / 1000);
    return { C01, C02, C03, C04, C05, C06, cap, C07, dew, C08, C09: red(pa - pr), pa, pr, C10: red(ca - cr), ca, cr, C11, C12, C13, C14, C15: { wk, day: dayN, loss }, C16, band, load, C17, C18 };
  }

  /* ---------- the 26 alarm rules, checked on the values ---------- */
  const labOut = (X, lab) => X.labLimits.filter(L => { const x = +lab[L.k]; return !isFinite(x) || (L.lo != null && x < L.lo) || (L.hi != null && x > L.hi); }).map(L => L.k);
  function cond(E, v, c, r){
    const X = cduOf(E), st = X.site, ctl = v.ctl;
    switch(r.k){
      case 'leakCrit': return v.zones.some(z => z.state === 'Critical');
      case 'leakWarn': return v.zones.some(z => z.state === 'Warning');
      case 'tray': return v.P23 !== 'OK';
      case 'supHigh': return v.P01 > ctl.valveSpC + r.v;
      case 'supMax': return v.P01 > X.rackLimits.maxSupplyC;
      case 'supLow': return v.P01 < ctl.valveSpC - r.v;
      case 'flowLow': return v.P07 < X.rackLimits.minFlowLpm * v.racks;
      case 'dpLow': return v.P06 < st.dpLowBar;
      case 'pressHigh': return v.P04 > st.pressHighBar;
      case 'pressLow': return v.P05 < st.pressLowBar;
      case 'pumpFault': return v.pumps.some(p => p.fault);
      case 'redLost': return c.C09 !== 'held' || c.C10 !== 'held';
      case 'stbyNotReady': return v.cdus.some(q => q.role === 'standby' && !q.ready && !q.run);
      case 'valveDev': return c.C12 > st.valveDevPct;
      case 'facFull': return c.C13 === 'none';
      case 'facHigh': return v.P08 > st.facSupplyHighC;
      case 'filter': return v.P19 > X.filter.limitBar;
      case 'tank': return v.P20 < X.tank.lowPct;
      case 'fills': return c.C15.wk > st.fillsX * X.baseline.fillsWeek;
      case 'spread': return c.C14 > st.spreadK;
      case 'dew': return c.C08 < st.dewMarginK;
      case 'online': return v.P27 < st.online.phLo || v.P27 > st.online.phHi || v.P28 > st.online.condHi;
      case 'lab': return labOut(X, v.lab).length > 0;
      case 'feed': return Object.keys(v.P30).some(f => v.P30[f] !== 'OK');
      case 'stale': return v.comms !== 'OK' || c.C18 > X.interval.s * X.interval.staleN;
      case 'drift': return c.C16.app > st.approachDriftK;
    }
    return false;
  }
  /* one row per rule; the CDU controller's own codes and an EKO rule on the same condition show once */
  function alarms(E, v, c){
    const X = cduOf(E), out = [];
    X.rules.forEach(r => {
      const hit = cond(E, v, c, r), code = v.codes.find(q => q.rule === r.id);
      if(!hit && !code) return;
      const by = code && (hit && r.by === 'eko') ? 'both' : code ? (hit ? 'both' : 'cdu') : r.by;
      const t = r.k === 'fills' ? Math.max(...v.fills.filter(f => f <= v.now)) : v.now;
      const pri = r.k === 'tank' && v.P20 < X.tank.emptyPct ? 'critical' : r.k === 'pumpFault' && c.C09 === 'short' ? 'critical' : r.pri;
      out.push({ id: r.id, k: r.k, pri, by, at: t, rule: r });
    });
    const PR = { critical: 0, high: 1, medium: 2 };
    return out.sort((a, b) => PR[a.pri] - PR[b.pri] || b.at - a.at);
  }
  function ruleV(E, r){
    const X = cduOf(E), st = X.site;
    return { supHigh: r.v, supLow: r.v, supMax: X.rackLimits.maxSupplyC, flowLow: X.rackLimits.minFlowLpm * X.racks.length, dpLow: st.dpLowBar, pressHigh: st.pressHighBar, pressLow: st.pressLowBar,
      valveDev: st.valveDevPct, facFull: st.valveFullPct, facHigh: st.facSupplyHighC, filter: X.filter.limitBar, tank: X.tank.lowPct, spread: st.spreadK, dew: st.dewMarginK, drift: st.approachDriftK }[r.k];
  }
  const ruleText = (E, r) => { const x = ruleV(E, r); return w(E, 'r.' + r.k, { v: x == null ? '' : num(x, x % 1 ? 1 : 0) }); };
  const priTag = (E, p) => `<span class="dcCduPri" data-p="${p}"><span class="ekPriIc" data-sev="${p}" data-ack="0" aria-hidden="true"></span>${esc(w(E, 'p.' + p))}</span>`;

  /* ---------- zone A: the status strip, seven chips ---------- */
  const R3 = (E, k) => w(E, 'r' + { held: 'Held', none: 'None', short: 'Short' }[k]);
  function chips(E, v, c, A){
    const X = cduOf(E), has = ks => A.find(a => ks.includes(a.k)), st = (al, att) => al ? 'alarm' : att ? 'attention' : 'normal';
    const stale = c.C18 > X.interval.s * X.interval.staleN || v.comms !== 'OK', out = [];
    const add = (k, s, r, zone, a) => out.push({ k, s: stale ? 'nodata' : s, r: stale ? w(E, 'rData', { s: c.C18 }) : r, zone, pri: a ? a.pri : null });
    { const a = has(['supHigh', 'supMax', 'supLow', 'flowLow', 'dpLow']);
      add('cool', st(a), a && /^sup/.test(a.k) ? w(E, 'rCoolX', { s: num(v.P01, 1), p: num(v.ctl.valveSpC) }) : w(E, 'rCool', { s: num(v.P01, 1), f: num(c.C03, 2) }), 'B', a); }
    { const a = has(['redLost', 'stbyNotReady', 'pumpFault', 'feed']);
      add('red', st(a), a ? w(E, 'rRedX', { p: R3(E, c.C09), c: R3(E, c.C10) }) : w(E, 'rRed'), 'D', a); }
    { const a = has(['leakCrit', 'leakWarn', 'tray', 'tank', 'fills']), z = v.zones.find(q => q.state !== 'OK');
      add('leak', st(a), z ? w(E, 'rLeakX', { z: iso(E, z.id), st: z.state === 'Critical' ? w(E, 'p.critical') : z.state }) : a && a.k === 'fills' ? w(E, 'rLeakF', { n: c.C15.wk, b: X.baseline.fillsWeek })
        : a && a.k === 'tank' ? w(E, 'rLeakT', { l: num(v.P20), lo: X.tank.lowPct }) : w(E, 'rLeak', { l: num(v.P20) }), a && a.k === 'fills' ? 'E' : 'C', a); }
    { const a = has(['facFull', 'facHigh', 'valveDev']);
      add('fac', st(a), a && a.k === 'facFull' ? w(E, 'rFacX', { v: num(v.P13) }) : a && a.k === 'facHigh' ? w(E, 'rFacT', { s: num(v.P08, 1), l: X.site.facSupplyHighC })
        : w(E, 'rFac', { s: num(v.P08, 1), f: num(v.P11), v: num(v.P12) }), 'C', a); }
    { const a = has(['drift', 'filter', 'lab', 'online', 'spread']);
      add('loop', st(a), a && a.k === 'lab' ? w(E, 'rLoopL') : a && a.k === 'filter' ? w(E, 'rLoopF', { f: num(c.C11) }) : a ? w(E, 'rLoopX', { d: num(c.C16.app, 1) })
        : w(E, 'rLoop', { d: num(c.C16.app, 1), f: num(c.C11) }), 'E', a); }
    { const a = has(['dew']);
      add('dew', st(a, v.ctl.dewOverride), a ? w(E, 'rDewX', { m: num(c.C08, 1), s: X.site.dewMarginK }) : w(E, 'rDew', { m: num(c.C08, 1) }), 'E', a); }
    { const chg = c.C17 > X.changeover.everyD, smp = v.now > v.lab.nextDueMs;
      add('due', st(null, chg || smp || v.ctl.mode !== 'auto'), chg ? w(E, 'rDueX') : smp ? w(E, 'rDueS') : w(E, 'rDue', { n: Math.max(0, X.changeover.everyD - c.C17) }), 'E', null); }
    return out;
  }
  const CHN = { cool: 'cCool', red: 'cRed', leak: 'cLeak', fac: 'cFac', loop: 'cLoop', dew: 'cDew', due: 'cDue' }, STW = { normal: 'stN', attention: 'stA', alarm: 'stX', nodata: 'stD' };
  function strip(E, L){
    return `<section class="dcCduStrip" data-zone="A" aria-label="${esc(w(E, 'zA'))}">${L.map(x => {
      const s = w(E, STW[x.s]), n = w(E, CHN[x.k]);
      const mark = x.s === 'alarm' ? `<span class="ekPriIc" data-sev="${esc(x.pri)}" data-ack="0" aria-hidden="true"></span>` : `<span class="dcCduDot" data-s="${x.s}" aria-hidden="true"></span>`;
      return `<button type="button" class="dcCduChip" data-chip="${x.k}" data-st="${x.s}" data-act="dcCduChip" data-v="${x.k}" data-zone="${x.zone}" aria-label="${esc(w(E, 'chipAria', { c: n, s, r: x.r }))}">`
        + `<span class="dcCduCh">${mark}<b>${esc(n)}</b><span class="dcCduCs">${esc(s)}</span></span><span class="dcCduCr">${esc(x.r)}</span></button>`;
    }).join('')}</section>`;
  }

  /* ---------- zone B: the six tiles ---------- */
  const popLines = (E, v, calcd, pts, line) => [calcd ? w(E, 'srcCalc', { p: pts }) : w(E, 'srcCdu'), w(E, 'ivl', { s: cduOf(E).interval.s, n: cduOf(E).interval.staleN, t: iso(E, hms(v.last)) }), line];
  function tiles(E, v, c){
    const X = cduOf(E), cool = X.coolant, sp = v.ctl.valveSpC, a04 = X.rules.find(r => r.id === 'A04').v, b = c.band, minF = X.rackLimits.minFlowLpm * v.racks;
    const T = (k, label, val, unit, ref, lines, metric, calcd) => `<div class="dcTile dcCduTile" data-k="${k}"${U.tag('dc.cdu.' + k)}><div class="dcH"><span data-dashboard-kpi-label>${esc(label)}</span>${info(E, lines, 'dc-cdu-t-' + k)}</div>`
      + `<button type="button" class="dcCduTv" data-act="dcCduMetric" data-v="${metric}" aria-label="${esc(w(E, 'tileGo', { t: label }))}"><span class="dcGnV"><b>${esc(val)}</b><small>${esc(NB + unit)}</small></span></button>`
      + `<p class="dcGnSub">${calcd ? `<span class="dcCduCalc">${esc(w(E, 'calcd'))}</span> · ` : ''}${esc(ref)}</p></div>`;
    return `<div class="dcCduTiles" data-zone="B">${[
      T('sup', w(E, 'tSup'), num(v.P01, 1), u(E, 'c'), w(E, 'tSupR', { p: num(sp), a: num(sp + a04) }), popLines(E, v, false, '', w(E, 'fSup', { a: num(v.P02[0], 1), b: num(v.P02[1], 1), c: num(v.P02[2], 1), sp: num(c.C14, 1) })), 'dew'),
      T('ret', w(E, 'tRet'), num(v.P03, 1), u(E, 'c'), w(E, 'tRetR', { d: num(c.C02, 1) }), popLines(E, v, true, 'P01, P03', w(E, 'fRet', { r: num(v.P03, 1), s: num(v.P01, 1), d: num(c.C02, 1) })), 'app', true),
      T('flow', w(E, 'tFlow'), num(v.P07), u(E, 'lpm'), w(E, 'tFlowR', { k: num(c.C03, 2), m: num(minF) }), popLines(E, v, true, 'P07', w(E, 'fFlow', { f: num(v.P07), k: num(v.it), q: num(c.C03, 3), m: num(minF), r: X.rackLimits.minFlowLpm })), 'fkw', true),
      T('dp', w(E, 'tDp'), num(v.P06, v.P06 * 10 % 1 ? 2 : 1), u(E, 'bar'), lkOf(E) >= 2 ? w(E, 'k_dpDip', { v: num(X.leakDemo.dpBar[0], 1) }) : w(E, 'tDpR', { p: num(v.ctl.pumpSp, 1), a: num(X.site.dpLowBar, 1) }), popLines(E, v, false, '', w(E, 'fDp')), 'fil'),
      T('app', w(E, 'tApp'), num(c.C01, 1), u(E, 'k'), w(E, 'tAppR', { b: num(b.approachK, 1), lo: b.lo, hi: b.hi }), popLines(E, v, true, 'P01, P08', w(E, 'fApp', { s: num(v.P01, 1), f: num(v.P08, 1), a: num(c.C01, 1), d: (c.C16.app >= 0 ? '+' : '') + num(c.C16.app, 1) })), 'app', true),
      T('heat', w(E, 'tHeat'), num(c.C04), u(E, 'kw'), w(E, 'tHeatR', { p: num(c.C05), k: num(v.it), h: num(c.C06) }),
        popLines(E, v, true, 'P07, P01, P03', w(E, 'fHeat', { f: num(v.P07), r: num(cool.densityKgL, 3), c: num(cool.cpKjKgK, 2), d: num(c.C02, 1), q: num(c.C04, 1), p: num(c.C05, 1), k: num(v.it), cap: num(c.cap), h: num(c.C06) })), 'fkw', true)
    ].join('')}</div>`;
  }

  /* ---------- zone C: the loop drawn as boxes and pipes (1000 x 430, boxes in per cent, pipes in the same units) ---------- */
  const VW = 1000, VH = 430;
  /* the parts and how they connect: dry coolers, facility water, each CDU, the manifold, each rack; the standby CDU's links are marked */
  function links(E){
    const X = cduOf(E), out = [{ from: X.dry.id, to: X.facility.id }];
    X.cdus.forEach(c => { out.push({ from: X.facility.id, to: c.id }); out.push({ from: c.id, to: X.manifold, standby: c.role !== 'duty' }); });
    X.racks.forEach(r => out.push({ from: X.manifold, to: r.id }));
    return out;
  }
  const selOf = E => { const X = cduOf(E), id = E.state.dcCduSel; return id && partIds(X).includes(id) ? id : null; };
  const partIds = X => [X.dry.id, X.facility.id, X.manifold].concat(X.cdus.map(c => c.id), X.racks.map(r => r.id));
  /* a part of the drawing is a button: pressing it selects it, lights its links and opens its card in the right column */
  function box(E, o){
    const pc = (a, b) => (a / b * 100).toFixed(2) + '%', sel = selOf(E) === o.id;
    const lines = (o.lines || []).filter(Boolean).map(l => `<span class="dcCduBv">${esc(l)}</span>`).join('');
    const pri = `<span class="ekPriIc" data-sev="critical" data-ack="0" aria-hidden="true"></span>`;
    const crit = o.crit ? `<span class="dcCduBv dcCduLkl">${pri}${esc(o.crit)}</span>` : '';
    return `<button type="button" class="dcCduBox${o.cls ? ' ' + o.cls : ''}${sel ? ' dcCduOn' : ''}${o.path ? ' dcCduPathB' : ''}${o.dim ? ' dcCduDim' : ''}" data-box="${esc(o.id)}" data-act="dcCduSel" data-v="${esc(o.id)}" aria-pressed="${sel}" dir="${E.lang === 'ar' ? 'rtl' : 'ltr'}" style="left:${pc(o.x, VW)};top:${pc(o.y, VH)};width:${pc(o.w, VW)};height:${pc(o.h, VH)}">`
      + `<span class="dcCduBi">${o.icon ? pri + `<span class="dcCduSr">${esc(w(E, 'k_critical'))}, </span>` : ''}${esc(o.title)}</span>${lines}${crit}${o.state ? `<span class="dcCduBs${o.sb ? ' dcCduSb' : ''}${o.trip ? ' dcCduTrip' : ''}"><i></i>${esc(o.state)}</span>` : ''}</button>`;
  }
  function drawing(E, v, c){
    const X = cduOf(E), boxes = [], pipe = [], lab = [], sel = selOf(E), L = links(E), wk = wkOf(E), lk = lkOf(E), LD = X.leakDemo, Z = lk ? LD.zones.find(z => z.id === LD.zone) : null;
    const d0 = X.cdus.find(q => q.role === 'duty'), s0 = X.cdus.find(q => q.role === 'standby');
    /* a walkthrough lights its own path: the fault, the CDUs with the manifold and the racks; the leak, its reader, the manifold and the racks of its zone */
    const PATH = wk === 'fault' ? new Set([d0.id, s0.id, X.manifold].concat(X.racks.map(r => r.id))) : lk ? new Set([LD.reader, X.manifold].concat(Z.racks)) : null, isP = id => !!PATH && PATH.has(id);
    const lit = PATH || (sel ? new Set([sel].concat(L.filter(l => l.to === sel).map(l => l.from), L.filter(l => l.from === sel).map(l => l.to))) : null);
    const dim = id => !!lit && !lit.has(id);
    const dry = { x: 10, y: 20, w: 180, h: 90 }, fwl = { x: 10, y: 195, w: 180, h: 90 }, man = { x: 570, y: 40, w: 130, h: 350 };
    const rk = i => ({ x: 770, y: 40 + i * 44.4, w: 220, h: 40 });
    boxes.push(box(E, { id: X.dry.id, title: w(E, 'p_dry'), lines: [X.dry.id + ' · ' + w(E, 'p_dryV', { n: X.dry.units, a: w(E, X.dry.assist ? 'on' : 'off') })], cls: 'dcCduDry', dim: dim(X.dry.id), x: dry.x, y: dry.y, w: dry.w, h: dry.h }));
    boxes.push(box(E, { id: X.facility.id, title: w(E, 'p_fwl'), lines: [w(E, 'p_fwlV', { s: X.facility.supplyC, c: X.facility.cls })], cls: 'dcCduFwl', dim: dim(X.facility.id), x: fwl.x, y: fwl.y, w: fwl.w, h: fwl.h }));
    const cb = [{ x: 290, y: 30, w: 230, h: 165 }, { x: 290, y: 235, w: 230, h: 165 }];
    X.cdus.forEach((cd, i) => {
      const duty = cd.role === 'duty', trip = wk === 'fault' && duty, took = wk === 'fault' && !duty, act = trip ? false : duty || took, rd = !!lk && LD.reader === cd.id;
      const pumps = v.pumps.filter(p => p.cdu === cd.id), run = pumps.filter(p => p.run).length, sp = Math.max(0, ...pumps.map(p => p.speedPct));
      const leak = cd.leak === 'none' ? w(E, 'p_noneV') : cd.leak;
      boxes.push(box(E, { id: cd.id, title: cd.id, cls: 'dcCduCdu' + (rd ? ' dcCduLk' : ''), sb: !act, trip, path: isP(cd.id), dim: dim(cd.id),
        state: trip ? w(E, 'k_tripped') : took ? w(E, 'k_tookOver') : duty ? w(E, 'p_duty') : w(E, cd.ready ? 'p_standbyR' : 'p_standbyN'),
        lines: [duty ? w(E, 'p_hxL') : null, duty || took ? w(E, 'p_pumpsV', { r: run, n: pumps.length, s: sp }) : null, duty ? w(E, 'p_filtV', { v: num(cd.filterDpBar, 2) }) : null, rd ? null : w(E, 'p_leakV', { v: leak }),
          rd && lk >= 2 ? w(E, 'k_lvlV', { v: num(LD.levelPct[LD.levelPct.length - 1], 1) }) : null],
        crit: rd ? w(E, 'p_leakV', { v: w(E, 'k_critical') }) : null, x: cb[i].x, y: cb[i].y, w: cb[i].w, h: cb[i].h }));
    });
    boxes.push(box(E, { id: X.manifold, title: w(E, 'p_man'), cls: 'dcCduMan', path: isP(X.manifold), dim: dim(X.manifold), lines: [X.manifold, w(E, 'p_manV'), w(E, 'p_manF', { f: num(v.P07) })], x: man.x, y: man.y, w: man.w, h: man.h }));
    X.racks.forEach((r, i) => boxes.push(box(E, { id: r.id, title: r.id, cls: 'dcCduRk' + (lk && r.id === LD.rack ? ' dcCduLkr' : lk && Z.racks.includes(r.id) ? ' dcCduLkz' : ''), icon: !!(lk && Z.racks.includes(r.id)), path: isP(r.id), dim: dim(r.id), lines: [w(E, 'p_rackV', { k: num(r.kw), f: num(r.flowLpm) })], ...rk(i) })));
    /* a pipe belongs to the two parts it joins; with a part selected, the pipes that do not touch it drop back */
    const pp = (ends, cls, d, tri) => { const off = PATH ? !ends.every(e => PATH.has(e)) : !!sel && !ends.includes(sel);
      pipe.push(`<g class="dcCduPipe ${cls}${off ? ' dcCduDim' : PATH ? ' dcCduPath' : ''}" data-ends="${ends.join(' ')}"><path d="${d}" vector-effect="non-scaling-stroke"/>${tri || ''}</g>`); };
    const tri = (x, y, dir, s) => { s = s || 5; const P2 = dir === 'r' ? [[x + s, y], [x - s, y - s], [x - s, y + s]] : dir === 'l' ? [[x - s, y], [x + s, y - s], [x + s, y + s]] : dir === 'd' ? [[x, y + s], [x - s, y - s], [x + s, y - s]] : [[x, y - s], [x - s, y + s], [x + s, y + s]];
      return `<polygon points="${P2.map(p => p.join(',')).join(' ')}"/>`; };
    const txt = (x, y, t, a, dimmed) => lab.push(`<text class="dcCduPl${dimmed ? ' dcCduDim' : ''}" x="${x}" y="${y}" text-anchor="${a}">${esc(t)}</text>`);
    /* the facility loop: the dry coolers down to the loop (supply), back up (return) */
    const dEnds = [X.dry.id, X.facility.id];
    pp(dEnds, 'dcCduSup', `M${dry.x + 95 - 5} ${dry.y + dry.h}V${fwl.y}`, tri(dry.x + 90, (dry.y + dry.h + fwl.y) / 2, 'd'));
    pp(dEnds, 'dcCduRet', `M${dry.x + 95 + 5} ${fwl.y}V${dry.y + dry.h}`, tri(dry.x + 100, (dry.y + dry.h + fwl.y) / 2, 'u'));
    txt(dry.x + 82, (dry.y + dry.h + fwl.y) / 2 + 4, num(X.facility.supplyC) + ' ' + u(E, 'c'), 'end', !!sel && !dEnds.includes(sel)); txt(dry.x + 108, (dry.y + dry.h + fwl.y) / 2 + 4, num(X.facility.returnC) + ' ' + u(E, 'c'), 'start', !!sel && !dEnds.includes(sel));
    const fcy = fwl.y + fwl.h / 2;
    X.cdus.forEach((cd, i) => {
      const duty = cd.role === 'duty', act = wk === 'fault' ? !duty : duty, cy = cb[i].y + cb[i].h / 2, st = act ? '' : ' dcCduStby', xm = (fwl.x + fwl.w + cb[i].x) / 2 + (duty ? -6 : 6);
      const e1 = [X.facility.id, cd.id], e2 = [cd.id, X.manifold];
      pp(e1, 'dcCduSup' + st, `M${fwl.x + fwl.w} ${fcy - 5}H${xm - 5}V${cy - 5}H${cb[i].x}`, act ? tri(cb[i].x - 12, cy - 5, 'r') : '');
      pp(e1, 'dcCduRet' + st, `M${cb[i].x} ${cy + 5}H${xm + 5}V${fcy + 5}H${fwl.x + fwl.w}`, act ? tri(fwl.x + fwl.w + 12, fcy + 5, 'l') : '');
      const xa = cb[i].x + cb[i].w, xb = man.x, xc = (xa + xb) / 2;
      pp(e2, 'dcCduSup' + st, `M${xa} ${cy - 7}H${xb}`, act ? tri(xc, cy - 7, 'r') : '');
      pp(e2, 'dcCduRet' + st, `M${xb} ${cy + 7}H${xa}`, act ? tri(xc, cy + 7, 'l') : '');
      if(act){ const d2 = !!sel && !e2.includes(sel); txt(xc, cy - 14, num(v.P01, 1) + ' ' + u(E, 'c'), 'middle', d2); txt(xc, cy + 25, num(v.P03, 1) + ' ' + u(E, 'c'), 'middle', d2); }
    });
    X.racks.forEach((r, i) => { const b = rk(i), cy = b.y + b.h / 2, e = [X.manifold, r.id];
      pp(e, 'dcCduSup dcCduStub', `M${man.x + man.w} ${cy - 4}H${b.x}`, tri(b.x - 7, cy - 4, 'r', 3.5)); pp(e, 'dcCduRet dcCduStub', `M${b.x} ${cy + 4}H${man.x + man.w}`); });
    /* the leak's rope zone: a dashed outline round the racks it covers */
    let zone = '';
    if(Z){ const ix = Z.racks.map(id => X.racks.findIndex(r => r.id === id)).filter(i => i >= 0);
      if(ix.length){ const a = rk(Math.min(...ix)), b = rk(Math.max(...ix)); zone = `<rect class="dcCduZone" data-zone="${esc(Z.id)}" x="${a.x - 6}" y="${a.y - 3}" width="${a.w + 12}" height="${b.y + b.h + 3 - (a.y - 3)}"/>`; } }
    return `<div class="dcCduScroll"><div class="dcCduCv${sel ? ' dcCduSelOn' : ''}" dir="ltr"><svg class="dcCduLn" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="none" aria-hidden="true">${zone}${pipe.join('')}</svg>`
      + `<svg class="dcCduLb" viewBox="0 0 ${VW} ${VH}" aria-hidden="true">${lab.join('')}</svg>${boxes.join('')}</div></div>`;
  }

  /* the card of the pressed part: its own points, what it depends on, what it feeds, and the basis of the figures */
  function partCard(E, v, c){
    const id = selOf(E); if(!id) return '';
    const X = cduOf(E), L = links(E), kw = n => num(n) + ' ' + u(E, 'kw'), dc = n => num(n, 1) + ' ' + u(E, 'c');
    const cd = X.cdus.find(q => q.id === id), rk = X.racks.find(q => q.id === id);
    let title = id, name = '', rows = [], basis = '';
    if(cd){
      const pumps = v.pumps.filter(p => p.cdu === cd.id), duty = cd.role === 'duty';
      name = w(E, duty ? 'b_rDuty' : 'b_rStby'); basis = w(E, duty ? 'b_bs_cduD' : 'b_bs_cduS');
      rows = [[w(E, 'b_cHx'), w(E, 'b_cHxV')], [w(E, 'b_cPumps'), pumps.filter(p => p.run).length + ' / ' + pumps.length], [w(E, 'b_cSpeed'), Math.max(0, ...pumps.map(p => p.speedPct)) + ' %'], [w(E, 'b_cValve'), cd.valvePct + ' %'],
        [w(E, 'b_cFilt'), num(cd.filterDpBar, 2) + ' ' + u(E, 'bar')], [w(E, 'b_cLeak'), cd.leak === 'none' ? w(E, 'p_noneV') : cd.leak], [w(E, 'b_cLevel'), cd.levelPct + ' %'], [w(E, 'b_cReady'), w(E, cd.ready ? 'b_yes' : 'b_no')]];
      if(duty) rows = rows.concat([[w(E, 'b_cSup'), dc(v.P01) + ' / ' + dc(v.P03)], [w(E, 'b_cDp'), num(v.ctl.pumpSp, 1) + ' ' + u(E, 'bar')], [w(E, 'b_cFlow'), num(v.P07) + ' ' + u(E, 'lpm')], [w(E, 'b_cHeat'), kw(c.C04)]]);
    } else if(rk){
      basis = w(E, 'b_bs_rack');
      rows = [[w(E, 'b_cLoad'), kw(rk.kw)], [w(E, 'b_cHeat'), kw(rk.kw * c.C05 / 100)], [w(E, 'b_cFlow'), num(rk.flowLpm) + ' ' + u(E, 'lpm')], [w(E, 'b_cRackSup'), dc(v.P01) + ' / ' + dc(v.P03)]];
    } else if(id === X.dry.id){
      title = w(E, 'p_dry'); name = id; basis = w(E, 'b_bs_dry', { l: num(X.dry.meter.lph) }) + '; ' + w(E, 'b_bs_design', { l: num(X.dry.designLph), k: num(X.dry.designKw) });
      rows = [[w(E, 'b_cUnits'), Array.from({ length: X.dry.units }, (_, i) => X.dry.id + '-0' + (i + 1)).join(', ')], [w(E, 'b_cFans'), kw(X.dry.fansKw)], [w(E, 'b_cAssist'), w(E, X.dry.assist ? 'on' : 'off')], [w(E, 'b_cWater'), X.dry.meter.id + ': ' + num(X.dry.meter.lph) + ' ' + u(E, 'lph')]].concat(outC(E) != null ? [[w(E, 'b_cOut'), num(outC(E), 1) + ' ' + u(E, 'c')]] : [], [[w(E, 'b_cDesign'), w(E, 'b_cDesignV', { l: num(X.dry.designLph) })]]);
    } else if(id === X.facility.id){
      title = w(E, 'p_fwl'); name = id; basis = w(E, 'b_bs_fwl');
      rows = [[w(E, 'b_cFSup'), dc(X.facility.supplyC) + ' / ' + dc(X.facility.returnC)], [w(E, 'b_cClass'), w(E, 'b_cClassV', { c: X.facility.cls, v: X.facility.classLimitC })]];
    } else {
      title = w(E, 'p_man'); name = id; basis = w(E, 'b_bs_man');
      rows = [[w(E, 'b_cTotal'), num(v.P07) + ' ' + u(E, 'lpm')], [w(E, 'b_cFSup'), dc(v.P01) + ' / ' + dc(v.P03)], [w(E, 'b_cPer'), w(E, 'b_cPerV', { n: X.racks.length })]];
    }
    const stby = new Set(L.filter(l => l.standby).map(l => l.from));
    const names = (ids, standbyMark) => {
      if(!ids.length) return `<span class="dcCduNone">${esc(w(E, 'b_nothing'))}</span>`;
      const racks = ids.filter(i => /^RK-/.test(i)), rest = ids.filter(i => !/^RK-/.test(i));
      const b = i => `<button type="button" class="btnG btnSm" data-act="dcCduSel" data-v="${esc(i)}">${esc(i + (standbyMark && stby.has(i) ? ' (' + w(E, 'b_rStby') + ')' : ''))}</button>`;
      return rest.map(b).join('') + (racks.length > 2 ? `<span class="dcCduNone">${esc(w(E, 'b_racksR', { a: iso(E, racks[0]), b: iso(E, racks[racks.length - 1]), n: racks.length }))}</span>` : racks.map(b).join(''));
    };
    const up = [...new Set(L.filter(l => l.to === id).map(l => l.from))], down = [...new Set(L.filter(l => l.from === id).map(l => l.to))];
    return `<div class="alcard dcCard dcCduPart" data-part="${esc(id)}"><div class="dcH"><span class="alcardt">${esc(title)}</span><span class="dcMeta dcCduPn">${esc(name)}</span><span class="dcCduSp"></span><button type="button" class="iconbtn icon26 dcCduX" data-act="dcCduSel" data-v="" aria-label="${esc(w(E, 'b_close'))}" title="${esc(w(E, 'b_close'))}">×</button></div>`
      + `<dl class="dcCduKv">${rows.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(/^[\d(A-Z]/.test(String(x)) ? iso(E, x) : x)}</dd></div>`).join('')}</dl>`
      + `<div class="dcCduRel"><span class="dcMeta">${esc(w(E, 'b_dep'))}</span><div>${names(up, false)}</div></div><div class="dcCduRel"><span class="dcMeta">${esc(w(E, 'b_feeds'))}</span><div>${names(down, true)}</div></div>`
      + `${basis ? `<p class="dcMeta">${esc(w(E, 'b_basis', { b: basis }))}</p>` : ''}</div>`;
  }

  const NEED = [['supRet', 'S17 S18'], ['flow', 'S17 S18'], ['dp', 'S17 S18'], ['pumps', 'S16 S17'], ['filter', 'S17'], ['level', 'S17'], ['leak', 'S16 S17'], ['valve', 'S17 S18'], ['fac', 'S17'], ['ph', 'S16'], ['glycol', 'S10'], ['dew', 'S17'], ['ctl', 'S16 S17']];
  function loopInfo(E){
    return info(E, [w(E, 'srcInfo'), w(E, 'needT') + ': ' + w(E, 'needSum', { a: NEED.length, n: NEED.length })].concat(NEED.map(x => w(E, 'need.' + x[0]) + ': ' + w(E, 'shown'))), 'dc-cdu-src');
  }

  /* acknowledging in EKO takes two presses; the record says who, role and when, and nothing goes to the CDU or the BMS */
  function ackBox(E, id, cf, doneKey, label){
    const n = (E.state.dcCduNoted || {})[id];
    if(n) return `<p class="dcCduNoted" data-k="noted">${esc(w(E, doneKey, { u: n.who, r: n.role, t: iso(E, at(E, n.at)) }))}</p>`;
    if(E.state.dcCduArm === id) return `<div class="dcCduAsk" role="alert"><b>${esc(cf)}</b><span class="dcCduActs"><button type="button" class="btnP btnSm" data-act="dcCduAck" data-id="${id}" aria-pressed="true">${esc(label)}</button><button type="button" class="btnG btnSm" data-act="dcCduDisarm">${esc(w(E, 'cancel'))}</button></span></div>`;
    return `<button type="button" class="btnG btnSm" data-act="dcCduAck" data-id="${id}" aria-pressed="false">${esc(label)}</button>`;
  }

  /* ---------- zone D: the alarms of this pod and the control state ---------- */
  function zoneD(E, v, c, A){
    const X = cduOf(E), sep = E.lang === 'ar' ? '، ' : ', ';
    const rows = A.length ? `<ul class="dcCduAl">${A.map(a => `<li class="dcCduAr" data-al="${a.id}" data-p="${a.pri}"><button type="button" class="dcCduAt dcCduAtB" data-act="dcCduOv" data-v="inv:${a.id}" aria-label="${esc(ruleText(E, a.rule) + ': ' + w(E, 'rowOpen', { id: a.id }))}" title="${esc(w(E, 'rowOpen', { id: a.id }))}">${priTag(E, a.pri)}<span>${esc(ruleText(E, a.rule))}</span></button>`
      + `<p class="dcMeta">${esc([w(E, 'bySrc.' + a.by), dayAt(E, a.at) + sep + dur(E, v.now - a.at)].join(' · '))}</p>`
      + `<div class="dcCduAa">${ackBox(E, a.id, w(E, 'noteCf', { t: ruleText(E, a.rule) }), 'noted', w(E, 'note'))}<span class="dcMeta">${esc(w(E, a.by === 'eko' ? 'ackEko' : 'ackCdu'))}</span></div></li>`).join('')}</ul>` : `<p class="dcNone">${esc(w(E, 'none'))}</p>`;
    const ctl = v.ctl, d = v.cdus.find(q => q.role === 'duty'), s = v.cdus.find(q => q.role === 'standby'), lead = v.cdus.find(q => q.run) || d, other = v.cdus.find(q => !q.run) || s;
    const kv = [[w(E, 'ctlPump'), w(E, 'ctlPumpV', { m: w(E, { DP: 'mDP', flow: 'mFlow', temp: 'mTemp', speed: 'mSpeed' }[ctl.pumpMode] || 'mDP'), v: num(ctl.pumpSp, 1), u: u(E, ctl.pumpMode === 'DP' ? 'bar' : 'lpm') })],
      [w(E, 'ctlValve'), ctl.valveMode === 'supply' ? w(E, 'ctlValveV', { v: num(ctl.valveSpC) }) : w(E, 'ctlValveA', { v: num(ctl.valveSpK || 0, 1) })],
      [w(E, 'ctlDew'), w(E, ctl.dewOverride ? 'on' : 'off')],
      [w(E, 'ctlLead'), w(E, 'ctlLeadV', { a: iso(E, lead.id), b: iso(E, other.id), r: w(E, other.ready ? 'ready' : 'notReady') })],
      [w(E, 'ctlMode'), w(E, ctl.mode)],
      [w(E, 'ctlPr'), w(E, 'ctlPrV', { s: R3(E, c.C09), a: c.pa, n: c.pr })], [w(E, 'ctlCr'), w(E, 'ctlPrV', { s: R3(E, c.C10), a: c.ca, n: c.cr })],
      [w(E, 'ctlFeeds'), Object.keys(v.P30).every(f => v.P30[f] === 'OK') ? w(E, 'feedsOk') : w(E, 'feedsX', { f: Object.keys(v.P30).filter(f => v.P30[f] !== 'OK').join(', ') })],
      [w(E, 'ctlAge'), w(E, 'ctlAgeV', { s: X.interval.s, t: iso(E, hms(v.last)) })]];
    return `<div class="alcard dcCard dcCduD" data-zone="D"${U.tag('dc.cdu.w.pod')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'zD'))}</span>${info(E, [w(E, 'zDinfo')], 'dc-cdu-d')}<button type="button" class="btnG btnSm dcCduRulesB" data-act="dcCduOv" data-v="rules">${esc(w(E, 'rulesBtn', { n: X.rules.length }))}</button></div>${rows}`
      + `<div class="dcH dcCduH2"><span class="alcardt">${esc(w(E, 'ctl'))}</span>${info(E, [w(E, 'ctlInfo')], 'dc-cdu-ctl')}</div>`
      + `<dl class="dcCduKv">${kv.map(([k, x]) => `<div><dt>${esc(k)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl></div>`;
  }

  /* ---------- zone E: loop health, the trends ---------- */
  const METRIC = [['app', 'mApp'], ['fil', 'mFil'], ['fkw', 'mFkw'], ['fill', 'mFill'], ['dew', 'mDew']];
  const metricOf = E => METRIC.some(m => m[0] === E.state.dcCduMetric) ? E.state.dcCduMetric : 'app';
  const rangeOf = E => ['24', '7', '30'].includes(E.state.dcCduRange) ? E.state.dcCduRange : '24';
  const seg = (act, cur, opts, label) => `<span class="dcCduSeg" role="group" aria-label="${esc(label)}">${opts.map(([val, tx]) => `<button type="button" data-act="${act}" data-v="${val}" aria-pressed="${cur === val}">${esc(tx)}</button>`).join('')}</span>`;
  /* a modelled series: from the value 30 days ago to the value now with a daily swing, ending exactly on the value now */
  function series(E, v, c, m, r){
    const Tr = cduOf(E).trends, n = r === 24 ? 25 : r === 7 ? 29 : 31, stepH = r * (r === 24 ? 1 : 24) / (n - 1), out = [];
    const now = m === 'app' ? c.C01 : m === 'fil' ? v.P19 : m === 'fkw' ? c.C03 : c.dew, t0 = m === 'app' ? Tr.approach : m === 'fil' ? Tr.filter : m === 'fkw' ? Tr.flowKw : Tr.dew;
    for(let i = 0; i < n; i++){
      const hAgo = (n - 1 - i) * stepH, f = 1 - hAgo / 720, base = t0.d30 + (now - t0.d30) * f;
      out.push(base + (i === n - 1 ? 0 : t0.swing * Math.sin(2 * Math.PI * (24 - hAgo % 24) / 24) * (r === 30 ? 0.4 : 1)));
    }
    return out;
  }
  function fillBars(E, v, r){
    if(r === 30) return cduOf(E).trends.fillsPerWeek.slice();
    const n = r === 7 ? 7 : 24, unit = r === 7 ? 864e5 : 36e5;
    return Array.from({ length: n }, (_, i) => { const t1 = v.now - (n - 1 - i) * unit, t0 = t1 - unit; return v.fills.filter(t => t > t0 && t <= t1).length; });
  }
  const f1 = x => Math.round(x * 10) / 10;
  function chart(E, v, c){
    const X = cduOf(E), M = metricOf(E), R = +rangeOf(E), W = Math.max(320, +E.state.dcCduCw || 880), H = 170, m = { l: 44, r: 108, t: 12, b: 24 }, g = [];
    const tx = (x, y, t, a, cls) => `<text class="${cls || 'dcKpTx'}" x="${f1(x)}" y="${f1(y)}" text-anchor="${a}">${esc(t)}</text>`;
    const day = ms => { const d = new Date(ms); return d.getDate() + ' ' + MON[E.lang === 'ar' ? 'ar' : 'en'][d.getMonth()]; };
    const xl = R === 24 ? [w(E, 'r24'), iso(E, at(E, v.now))] : [w(E, R === 7 ? 'r7' : 'r30'), day(v.now)];
    const gx = (y, t) => g.push(`<line class="dcKpGrid" x1="${m.l}" x2="${W - m.r}" y1="${f1(y)}" y2="${f1(y)}"/>`, tx(m.l - 6, y + 4, t, 'end'));
    if(M === 'fill'){
      const b = fillBars(E, v, R), mx = Math.max(3, ...b), bw = (W - m.l - m.r) / b.length, Y = y => H - m.b - y / mx * (H - m.t - m.b);
      [0, mx].forEach(y => gx(Y(y), String(y)));
      b.forEach((y, i) => { const h = y / mx * (H - m.t - m.b); if(h > 0) g.push(`<rect class="dcCduBar" x="${f1(m.l + i * bw + bw * .2)}" y="${f1(H - m.b - h)}" width="${f1(bw * .6)}" height="${f1(h)}" rx="2"/>`); });
      g.push(tx(W - m.r + 8, m.t + 12, w(E, R === 30 ? 'perWeek' : 'perDay'), 'start'));
      if(R === 24 && !b.some(Boolean)) g.push(tx((W - m.r + m.l) / 2, H / 2, w(E, 'fillsNone'), 'middle'));
    } else {
      const s = series(E, v, c, M, R), ref = M === 'app' ? c.band.approachK : M === 'fil' ? X.filter.limitBar : M === 'fkw' ? 1.25 : v.P01, n = s.length;
      const all = s.concat([ref]), lo0 = Math.min(...all), hi0 = Math.max(...all), pad = (hi0 - lo0) * .15 || 1, lo = lo0 - pad, hi = hi0 + pad, dg = M === 'fil' || M === 'fkw' ? 2 : 1;
      const Xp = i => m.l + i / (n - 1) * (W - m.l - m.r), Yp = y => m.t + (1 - (y - lo) / (hi - lo)) * (H - m.t - m.b);
      [lo + pad, hi - pad].forEach(y => gx(Yp(y), num(y, dg)));
      g.push(`<line class="dcCduLim" x1="${m.l}" x2="${W - m.r}" y1="${f1(Yp(ref))}" y2="${f1(Yp(ref))}"/>`,
        tx(W - m.r + 8, Yp(ref) + 4, M === 'app' ? w(E, 'refBase', { v: num(ref, 1) }) : M === 'fil' ? w(E, 'refLim', { v: num(ref, 1) }) : M === 'fkw' ? w(E, 'refOcp', { v: '1.25' }) : w(E, 'refSup', { v: num(ref, 1) }), 'start'));
      g.push(`<path class="dcKpLine${M === 'dew' ? ' dcCduDew' : ''}" d="${s.map((y, i) => (i ? 'L' : 'M') + f1(Xp(i)) + ' ' + f1(Yp(y))).join('')}"/>`);
      g.push(tx(W - m.r + 8, Yp(s[n - 1]) + (Math.abs(Yp(s[n - 1]) - Yp(ref)) < 14 ? 16 : 4), (M === 'dew' ? w(E, 'refDew') + ' ' : '') + num(s[n - 1], dg), 'start', 'dcKpLb'));
    }
    g.push(tx(m.l, H - 6, xl[0], 'start'), tx(W - m.r, H - 6, xl[1], 'end'));
    return `<svg class="dcKpSvg dcCduSvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(w(E, METRIC.find(q => q[0] === M)[1]) + ', ' + w(E, 'modelled'))}">${g.join('')}</svg>`;
  }
  const TABS = [['trends', 'tabT'], ['coolant', 'tabC'], ['baseline', 'tabB'], ['maint', 'tabM']];
  const tabOf = E => TABS.some(x => x[0] === E.state.dcCduTab) ? E.state.dcCduTab : 'trends';
  const isEng = E => !E.role || E.role() === 'engineer' || E.role() === 'superuser';
  const addBtn = (E, k, label) => isEng(E) ? `<button type="button" class="btnG btnSm" data-act="dcCduOv" data-v="dr:${k}">${esc(label)}</button>` : `<button type="button" class="btnG btnSm" disabled title="${esc(w(E, 'engOnly'))}">${esc(label)}</button>`;
  const limText = (E, q) => q.lo != null && q.hi != null ? w(E, 'lim', { a: num(q.lo, q.lo % 1 ? 1 : 0), b: num(q.hi, q.hi % 1 ? 1 : 0) }) : q.lo != null ? w(E, 'limLo', { a: num(q.lo) }) : w(E, 'limHi', { b: num(q.hi) });
  function coolant(E, v){
    const X = cduOf(E), L = v.lab, bad = labOut(X, L);
    const rows = X.labLimits.map(q => `<tr data-k="${q.k}"${bad.includes(q.k) ? ' data-out="1"' : ''}><th scope="row">${esc(w(E, 'lp.' + q.k, { i: L.inhibitor || 'IAT' }))}</th><td>${esc(num(+L[q.k], String(L[q.k]).includes('.') ? 1 : 0) + (q.u ? NB + q.u : ''))}</td>`
      + `<td>${esc(limText(E, q) + (q.u ? NB + q.u : ''))}</td><td>${bad.includes(q.k) ? `<span class="dcCduPri" data-p="medium"><span class="ekPriIc" data-sev="medium" data-ack="0" aria-hidden="true"></span>${esc(w(E, 'outside'))}</span>` : esc(w(E, 'within'))}</td></tr>`).join('');
    return `<div class="dcCduSub"><div class="dcCduRow"><b>${esc(w(E, 'labT'))}</b><span class="dcMeta">${esc(w(E, 'labSub', { d: dateAt(E, L.dateMs), lab: L.lab === X.lab.lab ? w(E, 'labDemo') : L.lab, ref: iso(E, L.ref) }))}</span>${info(E, [w(E, 'labSrc', { b: X.labBasis })], 'dc-cdu-lab')}<span class="dcCduSp"></span>${addBtn(E, 'lab', w(E, 'addLab'))}</div>`
      + `<table class="dcCduTb"><thead><tr><th scope="col">${esc(w(E, 'colP'))}</th><th scope="col">${esc(w(E, 'colR'))}</th><th scope="col">${esc(w(E, 'colL'))}</th><th scope="col">${esc(w(E, 'colS'))}</th></tr></thead><tbody>${rows}</tbody></table>`
      + `<p class="dcMeta">${esc(w(E, 'labNext', { d: dateAt(E, L.nextDueMs) }))} · ${esc(w(E, 'labOnline', { p: num(v.P27, 1), c: num(v.P28) }))}</p></div>`;
  }
  function baseline(E, v, c){
    const X = cduOf(E), B = X.baseline, b = c.band, runP = v.pumps.find(p => p.run) || { speedPct: 0 };
    const R = (k, base, now, unit, d, dg) => `<tr><th scope="row">${esc(w(E, k))}</th><td>${esc(num(base, dg) + (unit ? NB + unit : ''))}</td><td>${esc(num(now, dg) + (unit ? NB + unit : ''))}</td><td>${d == null ? '' : esc((d > 0 ? '+' : '') + num(d, dg) + (unit ? NB + unit : ''))}</td></tr>`;
    const recs = recsOf(E).base.map(r => `<li>${esc(dayAt(E, r.at) + ' · ' + w(E, 'band', { lo: r.lo, hi: r.lo + 10, n: num(c.load) }) + ' · ' + w(E, 'saved', { u: r.who, r: r.role, t: iso(E, at(E, r.at)) }))}</li>`).join('');
    return `<div class="dcCduSub"><div class="dcCduRow"><b>${esc(w(E, 'baseT'))}</b>${info(E, [w(E, 'baseInfo')], 'dc-cdu-base')}<span class="dcMeta">${esc(w(E, 'baseSub', { d: dateAt(E, v.now - B.agoD * 864e5), ph: B.phase, ref: iso(E, B.ref) }))}</span><span class="dcCduSp"></span>${addBtn(E, 'base', w(E, 'addBase'))}</div>`
      + `<p class="dcMeta">${esc(w(E, 'band', { lo: b.lo, hi: b.hi, n: num(c.load) }))}</p>`
      + `<table class="dcCduTb"><thead><tr><th scope="col">${esc(w(E, 'colV'))}</th><th scope="col">${esc(w(E, 'colB'))}</th><th scope="col">${esc(w(E, 'colN'))}</th><th scope="col">${esc(w(E, 'colD'))}</th></tr></thead><tbody>`
      + `${R('bApp', b.approachK, c.C01, u(E, 'k'), c.C16.app, 1)}${R('bDt', b.dtK, c.C02, u(E, 'k'), null, 1)}${R('bFlow', b.flowLpm, v.P07, u(E, 'lpm'), null, 0)}${R('bSpeed', b.speedPct, runP.speedPct, u(E, 'pct'), c.C16.speed, 0)}`
      + `${R('bDp', b.dpBar, v.P06, u(E, 'bar'), c.C16.dp, 1)}${R('bFil', b.filterBar, v.P19, u(E, 'bar'), null, 2)}${R('bFills', B.fillsWeek, c.C15.wk, '', null, 0)}</tbody></table>`
      + `<p class="dcMeta">${esc(w(E, 'baseTests', { b: B.hydroBar, m: B.hydroMin, h: w(E, B.hydro), f: w(E, B.flush), n: B.tests.filter(t => t.r === 'pass').length, t: B.tests.length }))}</p>${recs ? `<ul class="dcCduLog">${recs}</ul>` : ''}</div>`;
  }
  function maint(E, v, c){
    const X = cduOf(E);
    const hrs = v.pumps.map(p => `<tr><th scope="row">${esc(iso(E, p.id))}</th><td>${esc(num(p.hours) + NB + w(E, 'h'))}</td><td>${esc(w(E, p.run ? 'mtRun' : 'mtStop'))}</td></tr>`).join('');
    const log = recsOf(E).log.map(r => ({ k: 'other', at: r.at, by: r.who + ' (' + r.role + ')', wo: r.wo, l: r.l, t: r.item }))
      .concat(X.log.map(r => ({ k: r.k, at: v.now - r.agoH * 36e5, by: r.by, wo: r.wo, l: r.l }))).sort((a, b) => b.at - a.at)
      .map(r => `<li><span class="dcMeta">${esc(dayAt(E, r.at))}</span><span>${esc(r.k === 'other' ? (r.t || '') + (r.l ? ' · ' + w(E, 'lg.topup', { l: r.l }) : '') : w(E, 'lg.' + r.k, { l: r.l }))}</span><span class="dcMeta">${esc(w(E, 'lgBy', { by: r.by, wo: iso(E, r.wo || '') }))}</span></li>`).join('');
    return `<div class="dcCduSub"><div class="dcCduRow"><b>${esc(w(E, 'mtHours'))}</b>${info(E, [w(E, 'mtInfo')], 'dc-cdu-mt')}<span class="dcCduSp"></span>${addBtn(E, 'log', w(E, 'logItem'))}<button type="button" class="btnG btnSm" disabled title="${esc(w(E, 'cmmsTip'))}">${esc(w(E, 'cmms'))}</button></div>`
      + `<table class="dcCduTb"><tbody>${hrs}</tbody></table>`
      + `<p class="dcMeta">${esc(w(E, 'mtChg', { d: dayAt(E, v.lastChangeover), n: c.C17 }))}</p><p class="dcMeta">${esc(w(E, 'mtFil', { d: dateAt(E, v.now - X.filter.cleanedAgoD * 864e5), p: num(c.C11) }))}</p><p class="dcMeta">${esc(w(E, 'mtNext', { d: dateAt(E, v.now + X.nextServiceInD * 864e5) }))}</p>`
      + `<div class="dcH dcCduH2"><span class="alcardt">${esc(w(E, 'mtLog'))}</span></div><ul class="dcCduLog">${log}</ul></div>`;
  }
  function trendsBody(E, v, c){
    return `<div class="dcCduRow">${seg('dcCduMetric', metricOf(E), METRIC.map(([k, t]) => [k, w(E, t)]), w(E, 'tabT'))}${seg('dcCduRange', rangeOf(E), [['24', w(E, 'r24')], ['7', w(E, 'r7')], ['30', w(E, 'r30')]], w(E, 'tabT'))}</div>${chart(E, v, c)}<p class="dcMeta">${esc(w(E, 'modelled'))}</p>`;
  }
  function zoneE(E, v, c){
    const tab = tabOf(E), body = tab === 'coolant' ? coolant(E, v) : tab === 'baseline' ? baseline(E, v, c) : tab === 'maint' ? maint(E, v, c) : trendsBody(E, v, c);
    return `<div class="alcard dcCard dcCduE" data-zone="E" data-tab="${tab}"${U.tag('dc.cdu.w.health')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'zE'))}</span>`
      + `<div class="pftabs dcTabs" role="tablist" aria-label="${esc(w(E, 'zE'))}">${TABS.map(([k, t]) => `<button type="button" class="pftab" role="tab" data-act="dcCduTab" data-v="${k}" aria-selected="${tab === k}">${esc(w(E, t))}</button>`).join('')}</div></div>${body}</div>`;
  }

  /* ---------- the right column's cards: the alarm rules, and the three drawers an engineer adds a record with ---------- */
  const ovOf = E => { const o = E.state.dcCduOv; return o === 'rules' || ['dr:lab', 'dr:base', 'dr:log'].includes(o) || /^inv:A\d\d$/.test(o || '') ? o : ''; };
  const xBtn = (E, label) => `<button type="button" class="iconbtn icon26 dcCduX" data-act="dcCduOv" data-v="" aria-label="${esc(label)}" title="${esc(label)}">×</button>`;
  const delayText = (E, sec) => !sec ? w(E, 'dImm') : sec % 60 ? w(E, 'dS', { n: sec }) : w(E, 'dM', { n: sec / 60 });
  function rulesCard(E){
    const X = cduOf(E), row = r => `<tr data-r="${r.id}" data-by="${r.by}" title="${esc(w(E, 'alTip', { id: r.id }))}"><th scope="row">${esc(ruleText(E, r))}<span class="dcMeta"> · ${esc(delayText(E, r.delayS))} · ${esc(w(E, 'srcDef', { s: iso(E, r.src) }))}</span></th><td>${priTag(E, r.pri)}</td></tr>`;
    const grp = (by, t) => `<div class="dcH dcCduH2"><span class="alcardt">${esc(w(E, t))}</span></div><table class="dcCduTb dcCduRt"><thead><tr><th scope="col">${esc(w(E, 'colCond'))}</th><th scope="col">${esc(w(E, 'colPri'))}</th></tr></thead><tbody>${X.rules.filter(r => r.by === by).map(row).join('')}</tbody></table>`;
    return `<div class="alcard dcCard dcCduOv" data-ov="rules"><div class="dcH"><span class="alcardt">${esc(w(E, 'rulesT'))}</span><span class="dcCduSp"></span>${xBtn(E, w(E, 'drClose'))}</div>${grp('cdu', 'gCdu')}${grp('eko', 'gEko')}<p class="dcMeta">${esc(w(E, 'states'))}</p></div>`;
  }
  const FORMS = { lab: [['date', 'fDate', 'date'], ['lab', 'fLab', 'text'], ['ref', 'fRef', 'text'], ['glycolPct', 'lp.glycolPct', 'num'], ['ph', 'lp.ph', 'num'], ['reserveMl', 'lp.reserveMl', 'num'], ['cuPpm', 'lp.cuPpm', 'num'], ['fePpm', 'lp.fePpm', 'num'], ['hardPpm', 'lp.hardPpm', 'num'], ['clPpm', 'lp.clPpm', 'num'], ['so4Ppm', 'lp.so4Ppm', 'num']],
    base: [['date', 'fDate', 'date'], ['lo', 'fBand', 'num'], ['approachK', 'fAppK', 'num'], ['dtK', 'fDtK', 'num'], ['flowLpm', 'fFlowL', 'num'], ['speedPct', 'fSpeed', 'num'], ['dpBar', 'fDpB', 'num']],
    log: [['date', 'fDate', 'date'], ['item', 'fItem', 'text'], ['wo', 'fWo', 'text'], ['l', 'fL', 'numOpt']] };
  /* what is typed so far lives here, not in the page state: a render must not lose it */
  const FORM = { kind: '', v: {}, dirty: false, ask: false, bad: [] };
  const formReset = kind => { FORM.kind = kind || ''; FORM.v = {}; FORM.dirty = false; FORM.ask = false; FORM.bad = []; };
  function drawer(E, kind){
    const F = FORMS[kind], title = { lab: 'drLab', base: 'drBase', log: 'drLog' }[kind]; if(!F) return '';
    if(FORM.kind !== kind) formReset(kind);
    const today = localDate(E.nowMs());
    return `<div class="alcard dcCard dcCduOv dcCduDr" data-ov="dr" data-kind="${kind}" role="dialog" aria-label="${esc(w(E, title))}"><div class="dcH"><span class="alcardt">${esc(w(E, title))}</span><span class="dcCduSp"></span>${xBtn(E, w(E, 'drClose'))}</div>`
      + `<div class="dcCduForm">${F.map(([k, lb, ty]) => `<label class="dcCduFl"${FORM.bad.includes(k) ? ' data-bad="1"' : ''}><span>${esc(w(E, lb, { i: 'IAT' }))}</span><input type="text" inputmode="${ty === 'text' ? 'text' : ty === 'date' ? 'numeric' : 'decimal'}" data-f="${k}" value="${esc(FORM.v[k] != null ? FORM.v[k] : ty === 'date' ? today : '')}" dir="ltr"></label>`).join('')}</div>`
      + `${FORM.bad.length ? `<p class="dcCduBad" role="alert">${esc(w(E, 'badF'))}</p>` : ''}${FORM.ask ? `<p class="dcCduBad" role="alert">${esc(w(E, 'dirtyQ'))}</p>` : ''}`
      + `<div class="dcCduActs"><button type="button" class="btnP btnSm" data-act="dcCduSave" data-v="${kind}">${esc(w(E, 'save'))}</button>${FORM.ask ? `<button type="button" class="btnG btnSm" data-act="dcCduDiscard">${esc(w(E, 'discard'))}</button>` : `<button type="button" class="btnG btnSm" data-act="dcCduCancel">${esc(w(E, 'cancel'))}</button>`}</div></div>`;
  }
  /* the investigation of one alarm: what EKO reads, where, what to check, what the operator does */
  function invCard(E, id){
    const v = V(E), c = calc(E, v), a = alarms(E, v, c).find(q => q.id === id), X = cduOf(E); if(!a) return '';
    const fl = a.k === 'fills', sep = E.lang === 'ar' ? '، ' : ', ', wo = (E.state.dcCduWo || {})[a.id], duty = (v.cdus.find(q => q.run) || v.cdus[0]).id;
    const lines = (fl ? w(E, 'ck.fills', { l: num(c.C15.loss, 1) }) : w(E, 'ck.gen')).split('|');
    const reads = fl ? w(E, 'rd.fills', { n: c.C15.wk, x: X.site.fillsX, b: X.baseline.fillsWeek }) : w(E, 'rd.gen', { c: ruleText(E, a.rule), id: a.id, s: X.interval.s });
    return `<div class="alcard dcCard dcCduOv dcCduInv" data-ov="inv" data-al="${a.id}" aria-live="polite"><button type="button" class="btnG btnSm dcCduBack" data-act="dcCduOv" data-v="">${esc((E.lang === 'ar' ? '› ' : '‹ ') + w(E, 'invBack'))}</button>`
      + `<div class="dcH"><span class="alcardt">${esc(w(E, 'invT'))}</span><span class="dcCduSp"></span>${xBtn(E, w(E, 'drClose'))}</div>`
      + `<h3 class="dcCduIt">${priTag(E, a.pri)} <span>${esc(ruleText(E, a.rule))}</span></h3>`
      + `<p class="dcMeta">${esc([w(E, 'bySrc.' + a.by), w(E, 'invRaised', { t: dayAt(E, a.at), d: dur(E, v.now - a.at) })].join(' · '))}</p>`
      + `<h4 class="dcCduH4">${esc(w(E, 'reads'))}</h4><p>${esc(reads)}</p>`
      + `<h4 class="dcCduH4">${esc(w(E, 'where'))}</h4><p>${esc(w(E, fl ? 'wh.fills' : 'wh.gen', { a: iso(E, duty) }))}</p>`
      + `<h4 class="dcCduH4">${esc(w(E, 'check'))}</h4><ul class="dcCduCk">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`
      + `<h4 class="dcCduH4">${esc(w(E, 'act'))}</h4><div class="dcCduAa">${ackBox(E, a.id, w(E, 'noteCf', { t: ruleText(E, a.rule) }), 'noted', w(E, 'note'))}`
      + `${wo ? `<p class="dcCduNoted" data-k="wo">${esc(w(E, 'woDone', { t: iso(E, at(E, wo)) }))}</p>` : `<button type="button" class="btnG btnSm" data-act="dcCduWo" data-id="${a.id}">${esc(w(E, 'wo'))}</button>`}</div>`
      + `<p class="dcMeta">${esc(w(E, a.by === 'eko' ? 'ackEko' : 'ackCdu'))}</p><p class="dcMeta">${esc(w(E, 'invClr'))}</p></div>`;
  }
  const overlay = E => { const o = ovOf(E); return o === 'rules' ? rulesCard(E) : /^inv:/.test(o) ? invCard(E, o.slice(4)) : o ? drawer(E, o.slice(3)) : ''; };
  const whoOf = E => { const u = E.data && E.data.user; return (u && (E.lang === 'ar' ? u.nameAr || u.name : u.name)) || w(E, 'k_you'); };
  const roleOf = E => { const r = E.role ? E.role() : 'engineer', k = { technician: 'roleTechnician', engineer: 'roleEngineer', executive: 'roleExecutive', manager: 'roleManager', security: 'roleSecurity', partner: 'rolePartner', superuser: 'roleSuperUser' }[r]; return k && E.t(k) !== k ? E.t(k) : r; };

  /* ---------- the Walkthroughs menu, its bar and the two cards (the three 3D ones are listed and not offered) ---------- */
  const WK = { heat: { t: 'wkHeat', v: '3d' }, pow: { t: 'wkPow', v: '3d' }, fault: { t: 'wkFault', v: '' }, leak: { t: 'wkLeak', v: 'diagram' }, irk: { t: 'wkIrk', v: '3d' } };
  const vwWord = (E, k) => w(E, k === '3d' ? 'vw3d' : k === 'diagram' ? 'vwDiag' : 'vwHere');
  function walkBtn(E){
    const open = !!E.state.dcCduMenu, it = k => { const dis = WK[k].v === '3d';
      return `<button type="button" class="dcCduWki" data-act="dcCduWalk" data-v="${k}"${dis ? ' disabled' : ''}${wkOf(E) === k ? ' aria-current="true"' : ''}><span>${esc(w(E, WK[k].t))}<span class="dcMeta"> · ${esc(vwWord(E, WK[k].v))}</span></span>${dis ? `<span class="dcMeta">${esc(w(E, 'wk3d'))}</span>` : ''}</button>`; };
    return `<span class="dcCduWkw"><button type="button" class="btnG btnSm dcCduWkB" data-act="dcCduMenu" aria-expanded="${open}"${open ? ' aria-controls="dcCduWkm"' : ''} aria-label="${esc(w(E, 'wkMenu'))}"><span>${esc(w(E, 'wk'))}</span><span class="dcCduChev" aria-hidden="true"></span></button>`
      + `${open ? `<div class="dcCduWkm" id="dcCduWkm" role="group" aria-label="${esc(w(E, 'wkMenu'))}">${['heat', 'pow', 'fault', 'leak', 'irk'].map(it).join('')}</div>` : ''}</span>`;
  }
  function walkBar(E){
    const k = wkOf(E); if(!k) return '';
    return `<div class="dcCduWk" data-wk="${k}" role="status"><span>${esc(w(E, 'wkBar', { n: w(E, WK[k].t), v: vwWord(E, WK[k].v || 'diagram') }))}</span>${info(E, [w(E, k === 'leak' ? 'wkInfoLeak' : 'wkInfoFault')], 'dc-cdu-wk-' + k)}`
      + `<button type="button" class="btnG btnSm dcCduWkX" data-act="dcCduWkX">${esc(w(E, 'wkExit'))}</button></div>`;
  }
  /* what if the duty CDU stops: what it served, who takes over, and that no alarm is raised on the site */
  function faultCard(E, v, c){
    const X = cduOf(E), a = X.cdus.find(q => q.role === 'duty'), b = X.cdus.find(q => q.role === 'standby'), rs = X.racks.map(r => r.id);
    return `<div class="alcard dcCard dcCduWi" data-k="fault" aria-live="polite"><div class="dcH"><span class="alcardt">${esc(w(E, 'k_wiT', { a: iso(E, a.id) }))}</span></div>`
      + `<p>${esc(w(E, 'k_wiCard1', { a: iso(E, a.id), m: iso(E, X.manifold), r: w(E, 'b_racksR', { a: iso(E, rs[0]), b: iso(E, rs[rs.length - 1]), n: rs.length }) }))}</p>`
      + `<p>${esc(w(E, 'k_wiCard2', { b: iso(E, b.id), k: num(c.C04), s: num(v.P01) }))}</p><p class="dcMeta">${esc(w(E, 'k_wiCard3'))}</p>`
      + `<button type="button" class="btnG btnSm dcCduWkX" data-act="dcCduWkX">${esc(w(E, 'k_clear'))}</button></div>`;
  }
  const spark = (a, cls, at) => { const n = a.length, lo = Math.min(...a), hi = Math.max(...a), sp = hi - lo || 1, X = i => (i / (n - 1) * 236 + 2).toFixed(1), Y = x => (22 - (x - lo) / sp * 18).toFixed(1);
    return `<svg class="dcCduLkSp ${cls}" viewBox="0 0 240 26" preserveAspectRatio="none" aria-hidden="true"><line class="dcCduLkAt" x1="${X(at)}" x2="${X(at)}" y1="0" y2="26"/><path d="${a.map((x, i) => (i ? 'L' : 'M') + X(i) + ' ' + Y(x)).join('')}"/></svg>`; };
  /* the leak scenario, one step at a time: what EKO reads, what it affects, what to check, what the operator does */
  function leakCard(E, v){
    const X = cduOf(E), L = X.leakDemo, Z = L.zones.find(z => z.id === L.zone), i = lkOf(E), sb = X.cdus.find(q => q.role === 'standby'), sep = E.lang === 'ar' ? '، ' : ', ', n = L.dpBar.length;
    const rk = iso(E, L.rack), zn = iso(E, L.zone), dp0 = L.dpBar[0], dp1 = L.dpBar[n - 1], lv0 = L.levelPct[0], lv1 = L.levelPct[n - 1], P = t => `<p>${esc(t)}</p>`;
    const wo = (E.state.dcCduWo || {}).leak, started = E.state.dcCduLkAt || v.now;
    let body = '';
    if(i === 1) body = P(w(E, 'k_s1a', { m: iso(E, X.manifold), r: rk, z: zn })) + P(w(E, 'k_s1b', { c: iso(E, L.reader), t: iso(E, at(E, started)) })) + `<p class="dcMeta">${esc(w(E, 'k_s1c'))}</p>`;
    else if(i === 2) body = P(w(E, 'k_s2a', { r: rk, z: zn, l: Z.racks.map(r => iso(E, r)).join(sep) })) + P(w(E, 'k_s2b', { a: num(dp0, 2), b: num(dp1, 2) })) + P(w(E, 'k_s2c', { a: num(lv0), b: num(lv1) }))
      + `<div class="dcCduLkTr"><span class="dcMeta">${esc(w(E, 'k_s2t', { n }))}</span><div class="dcCduLkRow"><span>${esc(w(E, 'k_s2dp', { v: num(dp1, 2) }))}</span>${spark(L.dpBar, 'dcCduLkDp', L.alarmAt)}</div>`
      + `<div class="dcCduLkRow"><span>${esc(w(E, 'k_s2lv', { v: num(lv1, 1) }))}</span>${spark(L.levelPct, 'dcCduLkLv', L.alarmAt)}</div></div>`;
    else if(i === 3){ const row = (k, t, val, nt, na) => `<li data-k="${k}"><span class="dcCduLkT">${esc(t)}</span><span class="dcCduLkV${na ? ' dcCduLkNa' : ''}">${esc(val)}</span><span class="dcMeta">${esc(nt)}</span></li>`;
      body = `<ul class="dcCduLkCk">${row('valve', w(E, 'k_c1', { r: rk }), w(E, 'k_c1v'), w(E, 'k_c1n'), true)}${row('tray', w(E, 'k_c2', { r: rk }), w(E, 'k_c2v'), w(E, 'k_c2n'), true)}`
        + `${row('standby', w(E, 'k_c3', { s: iso(E, sb.id) }), w(E, sb.ready ? 'p_standbyR' : 'p_standbyN'), w(E, sb.ready ? 'k_c3n' : 'k_c3nn', { l: num(sb.levelPct) }))}</ul>`; }
    else body = `<ol class="dcCduLkOp"><li><p>${esc(w(E, 'k_o1'))}</p>${ackBox(E, 'leak', w(E, 'k_ackCf'), 'k_acked', w(E, 'k_ack'))}</li>`
      + `<li><p>${esc(w(E, 'k_o2', { r: rk }))}</p>${wo ? `<p class="dcCduNoted" data-k="wo">${esc(w(E, 'woDone', { t: iso(E, at(E, wo)) }))}</p>` : `<button type="button" class="btnG btnSm" data-act="dcCduWo" data-id="leak">${esc(w(E, 'wo'))}</button>`}</li><li><p>${esc(w(E, 'k_o3'))}</p></li></ol>`;
    return `<div class="alcard dcCard dcCduLkCard" data-k="leak" data-step="${i}" aria-live="polite"><div class="dcH"><span class="alcardt">${esc(w(E, 'k_lkT', { r: rk }))}</span>${info(E, w(E, 'k_lkInfo').replace(/\*\*/g, '').split('\n'), 'dc-cdu-lk')}</div>`
      + `<p class="dcCduLkSt"><span>${esc(w(E, 'k_lkStep', { i, n: LK_N }))}</span><b>${esc(w(E, 'k_s' + i + 'T'))}</b></p><div class="dcCduLkB">${body}</div>`
      + `<div class="dcCduActs"><button type="button" class="btnG btnSm" data-act="dcCduLk" data-v="back"${i > 1 ? '' : ' disabled'}>${esc(w(E, 'k_lkBack'))}</button><button type="button" class="btnP btnSm dcCduLkNx" data-act="dcCduLk" data-v="${i < LK_N ? 'next' : 'reset'}">${esc(w(E, i < LK_N ? 'k_lkNext' : 'k_lkFinish'))}</button>`
      + `<span class="dcCduSp"></span><button type="button" class="btnG btnSm" data-act="dcCduLk" data-v="reset">${esc(w(E, 'k_lkReset'))}</button></div></div>`;
  }
  const walkCard = (E, v, c) => { const k = wkOf(E); return k === 'leak' ? leakCard(E, v) : k === 'fault' ? faultCard(E, v, c) : ''; };
  /* ending a walkthrough puts the page back as it was: the leak's own notes and request go with it */
  const endWalk = E => { if(!E.state.dcCduWk) return {};
    const n = Object.assign({}, E.state.dcCduNoted), o = Object.assign({}, E.state.dcCduWo); delete n.leak; delete o.leak;
    return { dcCduWk: null, dcCduLk: 0, dcCduLkAt: null, dcCduMenu: false, dcCduNoted: n, dcCduWo: o, dcCduArm: E.state.dcCduArm === 'leak' ? null : E.state.dcCduArm }; };

  P.WIDGETS.dcCdu = E => {
    if(!cduOf(E)) return `<div class="pwarea dcCdu" data-pg="dc-cdu"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const v = V(E), c = calc(E, v), A = alarms(E, v, c), L = chips(E, v, c, A);
    return `<div class="pwarea dcPower dcCdu" data-pg="dc-cdu"><div class="dcCduTop"><h2 class="dcCduTtl">${esc(w(E, 'p_title'))}</h2>${info(E, [w(E, 'p_illus'), w(E, 'p_info'), w(E, 'p_info2')], 'dc-cdu-info')}${walkBtn(E)}</div>`
      + `${walkBar(E)}${strip(E, L)}${tiles(E, v, c)}<div class="dcCduBody"><div class="dcCduMain"><div class="alcard dcCard dcCduLoop" data-zone="C"${U.tag('dc.cdu.w.loop')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'zC'))}</span>${lkOf(E) ? `<span class="dcCduZl"><i aria-hidden="true"></i>${esc(w(E, 'k_zoneL', { z: iso(E, cduOf(E).leakDemo.zone) }))}</span>` : ''}${loopInfo(E)}${outLine(E) ? `<span class="dcCduOut" title="${esc(outLine(E))}">${esc(outLine(E, true))}</span>` : ''}</div>${drawing(E, v, c)}</div>`
      + `${zoneE(E, v, c)}</div><aside class="dcCduSide">${overlay(E) || walkCard(E, v, c) || partCard(E, v, c) || zoneD(E, v, c, A)}</aside></div></div>`;
  };

  /* Esc closes the rules card or a drawer (an edited drawer asks first); what is typed in a drawer is kept as it is typed */
  if(typeof document !== 'undefined'){
    document.addEventListener('keydown', ev => {
      const E = window.EKO;
      if(ev.key !== 'Escape' || !E || !E.state || ev.defaultPrevented || !document.querySelector('.dcCdu') || document.querySelector('.ipop[aria-expanded="true"]') || !(ovOf(E) || E.state.dcCduSel || E.state.dcCduWk || E.state.dcCduMenu)) return;
      ev.preventDefault();
      if(E.state.dcCduMenu){ E.set({ dcCduMenu: false }); setTimeout(() => { const b = document.querySelector('.dcCduWkB'); if(b) b.focus(); }, 40); return; }
      if(!ovOf(E) && E.state.dcCduWk){ E.set(endWalk(E)); setTimeout(() => { const b = document.querySelector('.dcCduWkB'); if(b) b.focus(); }, 40); return; }
      if(!ovOf(E)){ const id = E.state.dcCduSel; E.set({ dcCduSel: null }); setTimeout(() => { const b = document.querySelector('.dcCduBox[data-box="' + id + '"]'); if(b) b.focus(); }, 40); return; }
      if(ovOf(E) !== 'rules' && FORM.dirty && !FORM.ask){ FORM.ask = true; E.set({}); return; }
      const was = ovOf(E); formReset(''); E.set({ dcCduOv: null });
      setTimeout(() => { const b = document.querySelector(/^inv:/.test(was) ? '.dcCduAtB[data-v="' + was + '"]' : '.dcCduRulesB'); if(b) b.focus(); }, 60);
    });
    document.addEventListener('click', ev => { const E = window.EKO; if(!E || !E.state || !E.state.dcCduMenu || (ev.target && ev.target.closest && ev.target.closest('.dcCduWkw'))) return; E.set({ dcCduMenu: false }); });
    document.addEventListener('input', ev => { const t = ev.target; if(t && t.dataset && t.dataset.f && FORM.kind && t.closest && t.closest('.dcCduDr')){ FORM.v[t.dataset.f] = t.value; FORM.dirty = true; } });
  }

  window.EKO_DC_CDU = { V, calc, alarms, chips, cduOf };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcCduMetric: el => { const E = window.EKO; E.set({ dcCduMetric: el.dataset.v });
      if(el.closest('.dcCduTile')) setTimeout(() => { const z = document.querySelector('.dcCduE'); if(z) z.scrollIntoView({ block: 'nearest' }); }, 40); },
    dcCduRange: el => window.EKO.set({ dcCduRange: el.dataset.v }),
    /* pressing a part selects it (its links light, the rest drops back, its card opens); pressing it again in the drawing, or the card's close, lets go */
    dcCduSel: el => { const E = window.EKO, v = el.dataset.v || null, was = E.state.dcCduSel, nx = v && v === was && el.closest && el.closest('.dcCduCv') ? null : v; formReset('');
      E.set(Object.assign({ dcCduSel: nx, dcCduOv: null }, endWalk(E)));
      setTimeout(() => { const t = document.querySelector('.dcCduBox[data-box="' + (nx || was) + '"]'); if(t) t.focus(); }, 40); },
    dcCduTab: el => window.EKO.set({ dcCduTab: el.dataset.v }),
    dcCduOv: el => { const E = window.EKO, v = el.dataset.v || null, was = ovOf(E); if(!v || !v.startsWith('dr:')) formReset(''); E.set(v ? Object.assign({ dcCduOv: v, dcCduSel: null }, endWalk(E)) : { dcCduOv: v });
      setTimeout(() => { const t = document.querySelector(v ? '.dcCduOv input, .dcCduOv .dcCduBack, .dcCduOv .dcCduX' : /^inv:/.test(was) ? '.dcCduAtB[data-v="' + was + '"]' : '.dcCduRulesB'); if(t) t.focus(); }, 60); },
    dcCduWo: el => { const E = window.EKO, id = el.dataset.id; if(id) E.set({ dcCduWo: Object.assign({}, E.state.dcCduWo, { [id]: E.nowMs() }) }); },
    dcCduMenu: () => { const E = window.EKO, open = !E.state.dcCduMenu; E.set({ dcCduMenu: open }); if(open) setTimeout(() => { const b = document.querySelector('.dcCduWkm button:not([disabled])'); if(b) b.focus(); }, 40); },
    /* a walkthrough replaces the open card and the selected part; it changes values on this page only */
    dcCduWalk: el => { const E = window.EKO, k = el.dataset.v; if(!WK[k] || WK[k].v === '3d') return; formReset('');
      E.set(Object.assign(endWalk(E), { dcCduWk: k, dcCduLk: k === 'leak' ? 1 : 0, dcCduLkAt: E.nowMs(), dcCduMenu: false, dcCduOv: null, dcCduSel: null }));
      setTimeout(() => { const b = document.querySelector('.dcCduWkX'); if(b) b.focus(); }, 60); },
    dcCduWkX: () => { const E = window.EKO; E.set(endWalk(E)); setTimeout(() => { const b = document.querySelector('.dcCduWkB'); if(b) b.focus(); }, 60); },
    dcCduLk: el => { const E = window.EKO, v = el.dataset.v, i = lkOf(E); if(!i) return;
      if(v === 'back') E.set({ dcCduLk: Math.max(1, i - 1) }); else if(v === 'next') E.set({ dcCduLk: Math.min(LK_N, i + 1) }); else { E.set(endWalk(E)); setTimeout(() => { const b = document.querySelector('.dcCduWkB'); if(b) b.focus(); }, 60); return; }
      setTimeout(() => { const b = document.querySelector('.dcCduLkNx'); if(b) b.focus(); }, 60); },
    /* acknowledging takes two presses: the record is in EKO and cannot be taken back; nothing goes to the CDU or the BMS */
    dcCduAck: el => { const E = window.EKO, id = el.dataset.id; if(!id) return;
      if(E.state.dcCduArm !== id){ E.set({ dcCduArm: id }); setTimeout(() => { if(window.EKO === E && E.state.dcCduArm === id) E.set({ dcCduArm: null }); }, 8000); return; }
      E.set({ dcCduArm: null, dcCduNoted: Object.assign({}, E.state.dcCduNoted, { [id]: { who: whoOf(E), role: roleOf(E), at: E.nowMs() } }) }); },
    dcCduDisarm: () => window.EKO.set({ dcCduArm: null }),
    dcCduSave: el => { const E = window.EKO, kind = el.dataset.v, F = FORMS[kind]; if(!F) return;
      if(typeof document !== 'undefined') document.querySelectorAll('.dcCduDr input[data-f]').forEach(i => { FORM.v[i.dataset.f] = i.value; });
      const today = localDate(E.nowMs()), val = k => String(FORM.v[k] == null ? (k === 'date' ? today : '') : FORM.v[k]).trim();
      const bad = F.filter(([k, , ty]) => { const x = val(k); if(ty === 'date') return !/^\d{4}-\d\d-\d\d$/.test(x) || isNaN(parseDate(x)); if(ty === 'num') return !/^-?\d+(\.\d+)?$/.test(x); if(ty === 'numOpt') return x !== '' && !/^\d+(\.\d+)?$/.test(x); return !x; }).map(f => f[0]);
      if(bad.length){ FORM.bad = bad; E.set({}); return; }
      const rec = { who: whoOf(E), role: roleOf(E), at: E.nowMs() };
      F.forEach(([k, , ty]) => { const x = val(k); rec[k] = ty === 'num' || (ty === 'numOpt' && x) ? parseFloat(x) : x; });
      const recs = recsOf(E); formReset('');
      E.set({ dcCduRecs: Object.assign({}, recs, { [kind]: recs[kind].concat([rec]) }), dcCduOv: null }); },
    dcCduCancel: () => { const E = window.EKO; if(FORM.dirty){ FORM.ask = true; E.set({}); return; } formReset(''); E.set({ dcCduOv: null }); },
    dcCduDiscard: () => { formReset(''); window.EKO.set({ dcCduOv: null }); },
    dcCduChip: el => { const E = window.EKO, z = el.dataset.zone; if(el.dataset.v === 'dew') E.set({ dcCduMetric: 'dew' });
      setTimeout(() => { const t = document.querySelector('.dcCdu [data-zone="' + z + '"]'); if(t) t.scrollIntoView({ block: 'nearest' }); }, 40); }
  });

  /* the demo draws the trend chart at the width of its box, so the figures keep their size; ours learns the width after the first paint and draws once more */
  const before = window.EKO_PLUGIN_AFTER;
  window.EKO_PLUGIN_AFTER = E => {
    if(before) before(E);
    const sv = window.document.querySelector('.dcCduSvg');
    const wd = sv ? Math.round(sv.getBoundingClientRect().width) : 0;
    if(wd > 320 && Math.abs(wd - (+E.state.dcCduCw || 880)) > 6) E.set({ dcCduCw: wd });
  };
})();
