/* Alarm guidance by equipment type and alarm text; template wording waits for the site FM lead's approval. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_GUIDANCE = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  function cause(en, ar, checkEn, checkAr, stepEn, stepAr) {
    return { en: en, ar: ar, checkEn: checkEn, checkAr: checkAr, stepEn: stepEn, stepAr: stepAr };
  }
  var TEMPLATES = [
    { id: 'G01', type: /chiller/i, alarm: /trip/i, causes: [
      cause('High discharge pressure: condenser fans or coil not rejecting heat', 'ضغط تصريف مرتفع: مراوح المكثف أو ملفه لا تطرد الحرارة',
        'Check: condenser fan state and discharge pressure', 'الفحص: حالة مراوح المكثف وضغط التصريف',
        'Confirm the standby chiller started and the chilled water supply holds', 'تأكد من تشغيل المبرد الاحتياطي وثبات إمداد المياه المبردة'),
      cause('Refrigerant charge low or a leak', 'شحنة غاز التبريد منخفضة أو يوجد تسرب',
        'Check: suction pressure and the controller fault record', 'الفحص: ضغط السحب وسجل أعطال وحدة التحكم',
        'Read the fault record on the chiller controller before any reset', 'اقرأ سجل الأعطال في وحدة تحكم المبرد قبل أي إعادة ضبط'),
      cause('Electrical fault on the compressor circuit', 'عطل كهربائي في دائرة الضاغط',
        'Check: compressor current and the supply breaker state', 'الفحص: تيار الضاغط وحالة قاطع التغذية',
        'Raise a work order for the chiller technician', 'أنشئ أمر عمل لفني المبرد')] },
    { id: 'G02', type: /chiller/i, alarm: /condenser|approach|heat|harder/i, causes: [
      cause('Condenser coil fouled', 'ملف المكثف متسخ', 'Check: condenser approach against its trend', 'الفحص: فرق حرارة المكثف مقابل اتجاهه',
        'Compare the condenser approach with last week in Analytics', 'قارن فرق حرارة المكثف بالأسبوع الماضي في التحليلات'),
      cause('A condenser fan stopped or running slow', 'مروحة مكثف متوقفة أو بطيئة', 'Check: condenser fan states', 'الفحص: حالات مراوح المكثف',
        'Plan a coil clean with the next planned visit or raise a work order', 'خطط لتنظيف الملف مع الزيارة المخططة التالية أو أنشئ أمر عمل')] },
    { id: 'G03', alarm: /supply air/i, causes: [
      cause('Cooling capacity lost upstream (a chiller or a unit stopped)', 'فقدان قدرة التبريد في المنبع (توقف مبرد أو وحدة)',
        'Check: chilled water supply temperature and the running units', 'الفحص: حرارة إمداد المياه المبردة والوحدات العاملة',
        'Check which cooling units serve this area and whether they run', 'تحقق من وحدات التبريد التي تخدم هذه المنطقة وهل تعمل'),
      cause('Valve or damper not opening', 'صمام أو مخمد لا يفتح', 'Check: valve command against its position', 'الفحص: أمر الصمام مقابل موضعه',
        'Raise a work order if the valve does not follow its command', 'أنشئ أمر عمل إذا لم يتبع الصمام أمره')] },
    { id: 'G04', type: /rack/i, alarm: /inlet/i, causes: [
      cause('Cooling lost in the hall (chiller trip or unit stopped)', 'فقدان التبريد في القاعة (فصل مبرد أو توقف وحدة)',
        'Check: the hall supply air and the cooling plant state', 'الفحص: هواء إمداد القاعة وحالة محطة التبريد',
        'Check whether the other racks in the row read high too', 'تحقق هل تقرأ الخزانات الأخرى في الصف مرتفعة أيضًا'),
      cause('Local airflow: blanking panels missing or a tile moved', 'تدفق هواء موضعي: ألواح سد مفقودة أو بلاطة منقولة',
        'Check: inlet against the neighbouring racks', 'الفحص: المدخل مقابل الخزانات المجاورة',
        'Raise a work order for a walk of the row if only this rack reads high', 'أنشئ أمر عمل لجولة على الصف إذا كانت هذه الخزانة وحدها مرتفعة')] },
    { id: 'G05', type: /fan|fcu/i, alarm: /stopped|overload|no run/i, causes: [
      cause('Motor overload tripped', 'فصل حماية الحمل الزائد للمحرك', 'Check: run status against the command', 'الفحص: حالة التشغيل مقابل الأمر',
        'Check the local panel for a tripped overload before a reset', 'افحص اللوحة المحلية بحثًا عن حماية مفصولة قبل إعادة الضبط'),
      cause('Belt, bearing or motor fault', 'عطل في السير أو المحمل أو المحرك', 'Check: motor current if the point exists', 'الفحص: تيار المحرك إن وُجدت النقطة',
        'Raise a work order if the fan does not restart', 'أنشئ أمر عمل إذا لم تعد المروحة للعمل')] },
    { id: 'G06', type: /ups/i, alarm: /battery/i, causes: [
      cause('High internal resistance on a battery block', 'مقاومة داخلية مرتفعة في كتلة بطارية', 'Check: string resistance and autonomy', 'الفحص: مقاومة السلسلة ومدة التشغيل الاحتياطي',
        'Check the remaining autonomy against the site minimum', 'تحقق من مدة التشغيل الاحتياطي المتبقية مقابل حد الموقع'),
      cause('Battery room too warm', 'غرفة البطاريات دافئة جدًا', 'Check: battery room temperature', 'الفحص: حرارة غرفة البطاريات',
        'Raise a work order to replace the failed blocks', 'أنشئ أمر عمل لاستبدال الكتل التالفة')] },
    { id: 'G07', alarm: /ups room|room warmer/i, causes: [
      cause('Room cooling unit stopped or not reaching its set point', 'وحدة تبريد الغرفة متوقفة أو لا تصل إلى نقطة الضبط',
        'Check: room cooling unit state and supply air', 'الفحص: حالة وحدة تبريد الغرفة وهواء الإمداد',
        'Check the room cooling unit runs and its supply air is cold', 'تحقق من أن وحدة تبريد الغرفة تعمل وأن هواء إمدادها بارد'),
      cause('Door left open or a heat load added', 'باب مفتوح أو حمل حراري مضاف', 'Check: room temperature trend', 'الفحص: اتجاه حرارة الغرفة',
        'Raise a work order if the room stays above its limit', 'أنشئ أمر عمل إذا بقيت الغرفة فوق حدها')] },
    { id: 'G08', alarm: /strip|imbalance/i, causes: [
      cause('Equipment plugged on one strip only', 'معدات موصولة بشريط واحد فقط', 'Check: load per strip', 'الفحص: الحمل لكل شريط',
        'Check the load on both strips against the rack record', 'تحقق من الحمل على الشريطين مقابل سجل الخزانة'),
      cause('A power supply failed in a dual corded server', 'تعطل مزود طاقة في خادم مزدوج التغذية', 'Check: the rack changes record', 'الفحص: سجل تغييرات الخزانة',
        'Raise a work order for the IT team to balance the load', 'أنشئ أمر عمل لفريق تقنية المعلومات لموازنة الحمل')] },
    { id: 'G09', type: /fridge|refrigerator/i, causes: [
      cause('Door left open or stock loaded warm', 'باب مفتوح أو مخزون مُحمّل دافئًا', 'Check: fridge temperature trend', 'الفحص: اتجاه حرارة الثلاجة',
        'Check the door is closed and the stock is safe by the site rule', 'تحقق من إغلاق الباب وسلامة المخزون حسب قاعدة الموقع'),
      cause('Fridge compressor or controller fault', 'عطل في ضاغط الثلاجة أو وحدة التحكم', 'Check: whether the temperature falls after the door closes', 'الفحص: هل تنخفض الحرارة بعد إغلاق الباب',
        'Raise a work order if the temperature does not fall', 'أنشئ أمر عمل إذا لم تنخفض الحرارة')] },
    { id: 'G10', alarm: /humidity/i, causes: [
      cause('Cooling coil not dehumidifying (supply air too warm)', 'ملف التبريد لا يزيل الرطوبة (هواء الإمداد دافئ)',
        'Check: supply air temperature of the serving unit', 'الفحص: حرارة هواء الإمداد للوحدة الخادمة',
        'Check the unit serving the room and its supply air', 'تحقق من الوحدة التي تخدم الغرفة وهواء إمدادها'),
      cause('Outside air damper open too far', 'مخمد الهواء الخارجي مفتوح أكثر من اللازم', 'Check: outside air damper position', 'الفحص: موضع مخمد الهواء الخارجي',
        'Raise a work order if humidity stays above the band', 'أنشئ أمر عمل إذا بقيت الرطوبة فوق النطاق')] },
    { id: 'G11', alarm: /filter/i, causes: [
      cause('Filter loaded with dust, due for change', 'المرشح محمّل بالغبار ويحين تغييره', 'Check: filter pressure drop trend', 'الفحص: اتجاه فرق ضغط المرشح',
        'Plan the filter change before it reaches its limit', 'خطط لتغيير المرشح قبل أن يبلغ حده')] },
    { id: 'G12', alarm: /start.*stop|cycling|too often/i, causes: [
      cause('Load lower than the unit\'s minimum output', 'الحمل أقل من الحد الأدنى لإنتاج الوحدة', 'Check: starts per hour and the load', 'الفحص: مرات التشغيل في الساعة والحمل',
        'Check the starts per hour in Analytics', 'تحقق من مرات التشغيل في الساعة في التحليلات'),
      cause('Control band set too narrow', 'نطاق التحكم ضيق جدًا', 'Check: set point and its band', 'الفحص: نقطة الضبط ونطاقها',
        'Raise a work order for a controls check', 'أنشئ أمر عمل لفحص التحكم')] },
    { id: 'G13', type: /door|card reader|access/i, alarm: /door|held/i, causes: [
      cause('Door propped open or not closing on its own', 'الباب مسنود مفتوحًا أو لا يغلق ذاتيًا',
        'Check: the door contact and the camera view if there is one', 'الفحص: حساس الباب ومنظر الكاميرا إن وُجدت',
        'Ask the nearest staff member or security to check the door', 'اطلب من أقرب موظف أو من الأمن فحص الباب'),
      cause('Door closer or lock fault', 'عطل في مغلق الباب أو القفل', 'Check: whether the alarm returns after the door closes', 'الفحص: هل يعود الإنذار بعد إغلاق الباب',
        'Raise a work order if the door does not close', 'أنشئ أمر عمل إذا لم يغلق الباب')] },
    { id: 'G14', alarm: /not reporting|offline|no data|comms/i, causes: [
      cause('Network or controller link lost', 'انقطاع الشبكة أو الاتصال بوحدة التحكم', 'Check: other points on the same controller', 'الفحص: النقاط الأخرى على وحدة التحكم نفسها',
        'Check whether other points on the same controller report', 'تحقق هل تبلغ النقاط الأخرى على وحدة التحكم نفسها'),
      cause('Sensor failed', 'تعطل الحساس', 'Check: last value and its time', 'الفحص: آخر قيمة ووقتها',
        'Raise a work order if only this sensor is silent', 'أنشئ أمر عمل إذا كان هذا الحساس وحده صامتًا')] }
  ];
  var GENERIC = {
    en: ['Check the reading against its limit in Readings and in Analytics.',
      'Check the equipment state: running, stopped or in alarm, and any local indication.',
      'Raise a work order if the reading or the state does not return to normal.'],
    ar: ['افحص القراءة مقابل حدها في القراءات وفي التحليلات.',
      'افحص حالة المعدة: تعمل أو متوقفة أو في إنذار، وأي مؤشر محلي.',
      'أنشئ أمر عمل إذا لم تعد القراءة أو الحالة إلى الطبيعي.']
  };
  var LIFE_TYPE = /smoke|fire|oxygen|medical gas|gas line|sprinkler/i;
  var LIFE_ALARM = /smoke|fire|oxygen|medical gas/i;

  function lifeSafety(type, text) {
    return LIFE_TYPE.test(String(type || '')) || LIFE_ALARM.test(String(text || ''));
  }
  function template(type, text) {
    for (var i = 0; i < TEMPLATES.length; i++) {
      var t = TEMPLATES[i];
      if ((!t.type || t.type.test(String(type || ''))) && (!t.alarm || t.alarm.test(String(text || '')))) return t;
    }
    return null;
  }
  // Life safety, then the site's own advice (FIN's rule text), then a template, then the generic steps.
  function resolve(o) {
    var ar = o.lang === 'ar', pick = function (en, arText) { return ar ? arText || en : en; };
    if (lifeSafety(o.type, o.text)) return { source: 'life', steps: [], causes: [] };
    var own = o.advice || {}, t = template(o.type, o.text);
    var causes = own.causes && own.causes.length
      ? own.causes.map(function (text) { return { text: text, verdict: 'notKnown' }; })
      : t ? t.causes.map(function (c) { return { text: pick(c.en, c.ar), verdict: 'notChecked', check: pick(c.checkEn, c.checkAr) }; }) : [];
    if (own.steps && own.steps.length) return { source: 'catalogue', steps: own.steps, causes: causes };
    if (t) return { source: 'template', template: t.id, steps: t.causes.map(function (c) { return pick(c.stepEn, c.stepAr); }), causes: causes };
    return { source: 'generic', steps: GENERIC[ar ? 'ar' : 'en'].slice(), causes: causes };
  }

  return { resolve: resolve, template: template, lifeSafety: lifeSafety, TEMPLATES: TEMPLATES };
});
