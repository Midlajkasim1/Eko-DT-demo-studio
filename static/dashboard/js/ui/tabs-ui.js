/* EKO Ref 1.0, ticket A08 (WP-CORE-06C, CORE-06D): the contents of the equipment card's Alarm, Activity and Documents tabs (the frame
   is A06). Section titles use the card section title style (.apsec, A01). Plain rows and dividers; the only alarm box is on the Alarm tab.
   Data in (Developer B fills it from FIN, the fault catalogue, CAFM and the asset register; nothing here invents a value):
   alarmTab({ alarms, guide: { source: 'catalogue'|'template'|'generic', steps: [text], causes: [{ text, verdict: 'possible'|'notKnown'|'ruledOut', value }] },
              readings: [{ label, value, unit }], tech: { code, points: [text] }, lang, now, person })
   activityTab({ open: [{ id, type: 'cm'|'pm', state, raised }], nextPm: { task, due, src: 'cafm'|'interval' }, history: [{ date, id, title, type }],
                 spares: [{ part, qty }], events: [{ at, text, woId, alarm }], cafmLinked, lang, phone })
   docsTab({ asset: { tag, make, model, serial, installed, serves: [room], servesAssumed, svc, cafm }, docs: { om, data, wiring, asbuilt, comm, cert },
             warranty: { provider, end, cover, cert, claims: [text] }, lang, phone })   a document: { name, date, url, demo }
   Buttons send 'eko-ui' actions (doc.open, wo.view, cafm.all). Needs js/ui/alarm-ui.js. Loaded as window.EKO_TABSUI and by the tests. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_TABSUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  var WORDS = {
    en: { todo: 'What to do', causes: 'Possible causes and checks', readings: 'Readings', tech: 'Show technical detail', hideTech: 'Hide technical detail', generic: 'Generic guidance', gSteps: ['Check the reading shown for this alarm.', 'Look at the equipment in the model.', 'Acknowledge the alarm in EKO.', 'Raise a work order if it persists.'],
          tmpl: 'Template for this equipment and alarm, to be approved by the site FM lead', proc: 'Site procedure', esc: 'Escalation contact', tbp: 'To be provided by the site',
          possible: 'Possible', notKnown: 'Not known', ruledOut: 'Ruled out', notChecked: 'Not checked by EKO',
          wo: 'Open work orders', woNone: 'No open work orders', next: 'Next PM', nextNone: 'No PM scheduled in CAFM', fromCafm: 'from CAFM',
          fromIv: 'Estimated from the maintenance interval', hist: 'Service history', histNone: 'No closed work orders', histUnavailable: 'Service history unavailable', allCafm: 'All in CAFM',
          cafmNot: 'CAFM is not linked on this site', spares: 'Spares on site', sparesNone: 'No spares linked', events: 'Event log', thisAlarm: 'This alarm',
          cm: 'Corrective', pm: 'Planned', raised: 'Raised {d}', due: 'Due {d}',
          det: 'Asset details', aid: 'Asset ID', make: 'Make', model: 'Model', serial: 'Serial', installed: 'Installed', serves: 'Serves', assumed: '{r} (assumed)',
          svc: 'Service contractor', cafm: 'CAFM', nr: 'Not recorded', g1: 'Manuals and diagrams', g2: 'Drawings and certificates', g3: 'Warranty',
          d_om: 'O&M manual', d_data: 'Datasheet', d_wiring: 'Wiring or control diagram', d_asbuilt: 'As-built drawing', d_comm: 'Commissioning certificate',
          d_cert: 'Test certificate', d_wcert: 'Warranty certificate', wProv: 'Warranty provider', wEnd: 'Warranty end', wCover: 'Cover', claims: 'Claims',
          claimsNone: 'No warranty claims', missing: 'Not in the asset record', open: 'Open', openDemo: 'Demo placeholder, no file attached', showMissing: 'Show missing ({n})' },
    ar: { todo: 'ما العمل', causes: 'الأسباب المحتملة والفحوص', readings: 'القراءات', tech: 'إظهار التفاصيل التقنية', hideTech: 'إخفاء التفاصيل التقنية', generic: 'إرشاد عام',
          gSteps: ['تحقق من القراءة المعروضة لهذا الإنذار.', 'اطلع على المعدة في النموذج.', 'أقرّ بالإنذار في EKO.', 'أنشئ أمر عمل إذا استمر الإنذار.'],
          tmpl: 'قالب لهذه المعدة وهذا الإنذار، بانتظار اعتماد مسؤول إدارة المرافق في الموقع', proc: 'إجراء الموقع', esc: 'جهة التصعيد', tbp: 'يقدّمه الموقع',
          possible: 'محتمل', notKnown: 'غير معروف', ruledOut: 'مستبعد', notChecked: 'لم يفحصه EKO',
          wo: 'أوامر العمل المفتوحة', woNone: 'لا توجد أوامر عمل مفتوحة', next: 'الصيانة المخططة التالية', nextNone: 'لا توجد صيانة مخططة في نظام إدارة المرافق', fromCafm: 'من نظام إدارة المرافق',
          fromIv: 'تقدير من فترة الصيانة', hist: 'سجل الخدمة', histNone: 'لا توجد أوامر عمل مغلقة', histUnavailable: 'سجل الخدمة غير متاح', allCafm: 'الكل في نظام إدارة المرافق',
          cafmNot: 'نظام إدارة المرافق غير مرتبط في هذا الموقع', spares: 'قطع الغيار في الموقع', sparesNone: 'لا توجد قطع غيار مرتبطة', events: 'سجل الأحداث', thisAlarm: 'هذا الإنذار',
          cm: 'تصحيحي', pm: 'مخطط', raised: '{d}', due: '{d}',
          det: 'تفاصيل الأصل', aid: 'رقم الأصل', make: 'الصانع', model: 'الطراز', serial: 'الرقم التسلسلي', installed: 'تاريخ التركيب', serves: 'يخدم', assumed: '{r} (مفترض)',
          svc: 'مقاول الخدمة', cafm: 'CAFM', nr: 'غير مسجل', g1: 'الأدلة والمخططات', g2: 'الرسومات والشهادات', g3: 'الضمان',
          d_om: 'دليل التشغيل والصيانة', d_data: 'ورقة البيانات', d_wiring: 'مخطط الأسلاك أو التحكم', d_asbuilt: 'رسم كما نُفّذ', d_comm: 'شهادة التشغيل التجريبي',
          d_cert: 'شهادة الاختبار', d_wcert: 'شهادة الضمان', wProv: 'مزود الضمان', wEnd: 'نهاية الضمان', wCover: 'التغطية', claims: 'المطالبات',
          claimsNone: 'لا توجد مطالبات ضمان', missing: 'غير موجود في سجل الأصل', open: 'فتح', openDemo: 'عنصر تجريبي، لا يوجد ملف مرفق', showMissing: 'إظهار المفقود ({n})' }
  };

  function w(lang, key, vars) {
    var s = (WORDS[lang] || WORDS.en)[key];
    return vars ? s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? '' : vars[k]; }) : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function ui() { return root.EKO_ALUI; }
  function day(iso, lang) {
    var d = new Date(iso); if (!iso || isNaN(d)) return '';
    try { return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: /^\d{4}-\d{2}-\d{2}$/.test(iso) ? 'UTC' : undefined }).format(d); }
    catch (e) { return String(iso).slice(0, 10); }
  }
  function phone(o) { if (o && o.phone != null) return !!o.phone; try { return root.matchMedia('(max-width:767px)').matches; } catch (e) { return false; } }
  function count(n) { return ' <span class="ekCount">' + n + '</span>'; }
  function sec(lang, key, body, extra, n) { return '<section class="ekSec"' + (extra || '') + '><h3 class="apsec">' + esc(w(lang, key)) + (n ? count(n) : '') + '</h3>' + body + '</section>'; }
  function row(label, value, cls) { return '<div class="ekRow' + (cls ? ' ' + cls : '') + '"><span class="ekRowL">' + label + '</span><span class="ekRowV">' + value + '</span></div>'; }
  function empty(lang, key) { return '<p class="ekEmpty">' + esc(w(lang, key)) + '</p>'; }

  /* ---- CORE-06C: the Alarm tab ---- */
  function alarmTab(o) {
    var lang = o.lang || 'en', U = ui(), al = o.alarms || [], g = o.guide || {}, life = al.some(function (a) { return a.noShelve; });
    var foldKey = esc(al[0]?.id || '');
    /* no advice for this alarm (not life safety, which keeps its two rows): the generic guidance, marked as such */
    if (!life && !(g.steps && g.steps.length)) g = { steps: (WORDS[lang] || WORDS.en).gSteps, causes: g.causes, source: 'generic' };
    var boxes = al.map(function (a) {
      var p = U.priority(a.sev, lang);
      return '<div class="ekAlBox" data-sev="' + p.sev + '" data-ack="' + (a.ack ? 1 : 0) + '"><div class="ekAlBoxH"><span class="ekPriTx" data-sev="' + p.sev + '">' + esc(p.label) + '</span></div>' +
        '<div class="ekAlBoxT">' + esc((lang === 'ar' ? a.plainAr : null) || a.plainEn || '') + '</div><div class="ekAlBoxS">' + esc(U.stateLine(a, { lang: lang, now: o.now, person: o.person })) + '</div></div>';
    }).join('');
    // life safety: no written steps, two rows that say the site provides them
    var todo = life
      ? row(esc(w(lang, 'proc')), '<span class="ekPri">' + esc(w(lang, 'tbp')) + '</span>') + row(esc(w(lang, 'esc')), '<span class="ekPri">' + esc(w(lang, 'tbp')) + '</span>')
      : (g.steps && g.steps.length ? '<ol class="ekSteps">' + g.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' : '') +
        (g.source === 'template' ? '<p class="ekNote">' + esc(w(lang, 'tmpl')) + '</p>' : g.source === 'generic' ? '<p class="ekNote">' + esc(w(lang, 'generic')) + '</p>' : '');
    var causes = g.causes && g.causes.length && !life
      ? '<details class="ekFold ekSec ekCauseFold" data-alarm-fold="' + foldKey + ':causes"><summary class="apsec">' + esc(w(lang, 'causes')) + count(g.causes.length) + '</summary>' +
        '<ul class="ekCauses">' + g.causes.map(function (c) {
          var verdict = c.verdict || 'notKnown';
          return '<li class="ekCause" data-verdict="' + esc(verdict) + '"><span>' + esc(c.text) + '</span><span class="ekPri">' + esc(w(lang, verdict)) + '</span>' +
            (c.value != null ? '<span class="ekCauseValue">' + esc(c.value) + '</span>' : '') +
            (c.check ? '<span class="ekCauseValue">' + esc(c.check) + '</span>' : '') + '</li>';
        }).join('') + '</ul></details>' : '';
    var readings = al.length && o.readings && o.readings.length ? sec(lang, 'readings', o.readings.map(function (r) {
      var value = esc(r.value) + (r.unit ? ' ' + esc(r.unit) : '');
      return row(esc(r.label), r.value == null ? '<span class="ekMiss">' + esc(w(lang, 'nr')) + '</span>'
        : r.numeric === false ? value : '<bdi class="tMono" dir="ltr">' + value + '</bdi>');
    }).join('')) : '';
    var technical = o.tech ? [...new Set([o.tech.code].concat(o.tech.points || []).filter(Boolean))] : [];
    var tech = technical.length ? '<details class="ekFold ekTech" data-alarm-fold="' + foldKey + ':technical"><summary><span class="ekTechShow">' + esc(w(lang, 'tech')) +
      '</span><span class="ekTechHide">' + esc(w(lang, 'hideTech')) + '</span></summary><div class="tMono">' + technical.map(esc).join('<br>') + '</div></details>' : '';
    return '<div class="ekTab ekTabAlarm"><div class="ekBoxes">' + boxes + '</div>' + (todo ? sec(lang, 'todo', todo, '', g.steps?.length) : '') + causes + readings + tech + '</div>';
  }

  /* ---- CORE-06D: the Activity tab ---- */
  function activityTab(o) {
    var lang = o.lang || 'en', U = ui(), ph = phone(o), open = o.open || [], hist = (o.history || []).slice(0, 5), listed = {};
    open.forEach(function (x) { listed[x.id] = 1; }); hist.forEach(function (x) { listed[x.id] = 1; });
    var wo = o.workOrderNotice ? '<p class="ekNote">' + esc(o.workOrderNotice) + '</p>' : open.length ? open.map(function (x) {
      return '<button type="button" class="ekRow ekRow2" data-ektab="wo.view" data-v="' + esc(x.id) + '"><span class="ekRowL"><span class="tMono">' + esc(x.id) + '</span> · ' + esc(w(lang, x.type === 'pm' ? 'pm' : 'cm')) +
        '</span><span class="ekRowV">' + esc(x.state || '') + '</span><span class="ekRowS">' + esc(w(lang, 'raised', { d: day(x.raised, lang) })) + '</span></button>';
    }).join('') : empty(lang, 'woNone');
    var np = o.nextPm ? row(esc(o.nextPm.task), esc(w(lang, 'due', { d: day(o.nextPm.due, lang) })) + ' · ' + esc(w(lang, o.nextPm.src === 'cafm' ? 'fromCafm' : 'fromIv'))) : empty(lang, o.workOrderNotice ? 'nr' : 'nextNone');
    var cafmBtn = o.cafmLinked ? '<button type="button" class="btnG ekAll" data-ektab="cafm.all">' + esc(w(lang, 'allCafm')) + '</button>'
      : '<button type="button" class="btnG ekAll" disabled title="' + esc(w(lang, 'cafmNot')) + '">' + esc(w(lang, 'allCafm')) + '</button>';
    var hi = hist.length ? hist.map(function (x) {
      var says = x.title && new RegExp('\\b(' + w(lang, 'cm') + '|' + w(lang, 'pm') + ')\\b', 'i').test(x.title);
      return '<div class="ekRow ekRow2"><span class="ekRowL">' + esc(day(x.date, lang)) + ' · <span class="tMono">' + esc(x.id) + '</span></span>' +
        '<span class="ekRowS">' + esc(x.title || '') + (x.type && !says ? ' · ' + esc(w(lang, x.type === 'pm' ? 'pm' : 'cm')) : '') + '</span></div>';
    }).join('') + cafmBtn : empty(lang, o.historyAvailable === false ? 'histUnavailable' : 'histNone') + cafmBtn;
    var sp = (o.spares || []).length ? o.spares.map(function (s) { return row(esc(s.part), '<span class="tMono">' + esc(s.qty) + '</span>'); }).join('') : empty(lang, 'sparesNone');
    var ev = (o.events || []).filter(function (e) { return !(e.woId && listed[e.woId]); }).map(function (e) {   // work orders listed above are not repeated
      var text = e.alarm ? w(lang, 'thisAlarm') + ' · ' + U.priority(e.alarm.sev, lang).label : e.text;
      return row(esc(text), '<span class="tMono">' + esc(e.at || '') + '</span>');
    }).join('');
    return '<div class="ekTab ekTabActivity">' + sec(lang, 'wo', wo) + sec(lang, 'next', np) + sec(lang, 'hist', hi) +
      (ph ? '<details class="ekFold ekSec"><summary class="apsec">' + esc(w(lang, 'spares')) + '</summary>' + sp + '</details>' : sec(lang, 'spares', sp)) +
      (ph ? '<details class="ekFold ekSec"><summary class="apsec">' + esc(w(lang, 'events')) + '</summary>' + ev + '</details>' : sec(lang, 'events', ev)) + '</div>';
  }

  /* ---- CORE-06D: the Documents tab ---- */
  function docRow(lang, typeKey, d) {
    if (!d) return { missing: true, html: '<div class="ekRow ekDoc" data-missing="1"><span class="ekRowL">' + esc(w(lang, typeKey)) + '</span><span class="ekRowV ekMiss">' + esc(w(lang, 'missing')) + '</span></div>' };
    var btn = d.demo ? '<button type="button" class="btnG ekOpen" data-demo="1" disabled title="' + esc(w(lang, 'openDemo')) + '">' + esc(w(lang, 'open')) + '</button>'
      : d.url ? '<button type="button" class="btnG ekOpen" data-ektab="doc.open" data-v="' + esc(d.url) + '">' + esc(w(lang, 'open')) + '</button>' : '';
    return { missing: false, html: '<div class="ekRow ekDoc"><span class="ekRowL">' + esc(w(lang, typeKey)) + '</span><span class="ekRowV">' + esc([d.name, day(d.date, lang)].filter(Boolean).join(' · ')) + '</span>' + btn + '</div>' };
  }
  function docsTab(o) {
    var lang = o.lang || 'en', a = o.asset || {}, docs = o.docs || {}, wt = o.warranty || {}, ph = phone(o);
    var v = function (x) { return x == null || x === '' ? '<span class="ekMiss">' + esc(w(lang, 'nr')) + '</span>' : esc(x); };
    var serves = (a.serves || []).length ? a.serves.map(function (r, i) {   // one room per line, "(assumed)" once at the end
      return esc(i === a.serves.length - 1 && a.servesAssumed ? w(lang, 'assumed', { r: r }) : r);
    }).join('<br>') : null;
    var installed = /^\d{4}-\d{2}-\d{2}(?:$|T)/.test(a.installed || '') ? day(a.installed, lang) || a.installed : a.installed;
    var det = row(esc(w(lang, 'aid')), '<span class="ekTag">' + esc(a.tag || a.id || '') + '</span>') + row(esc(w(lang, 'make')), v(a.make)) + row(esc(w(lang, 'model')), v(a.model)) +
      row(esc(w(lang, 'serial')), v(a.serial)) + row(esc(w(lang, 'installed')), v(installed)) + (serves ? row(esc(w(lang, 'serves')), serves) : '') +
      row(esc(w(lang, 'svc')), v(a.svc)) + (a.cafm ? row(esc(w(lang, 'cafm')), '<span class="tMono">' + esc(a.cafm) + '</span>') : '');
    var group = function (keys) {
      var rows = keys.map(function (k) { return docRow(lang, 'd_' + k, docs[k]); });
      var have = rows.filter(function (r) { return !r.missing; }).map(function (r) { return r.html; }).join('');
      var miss = rows.filter(function (r) { return r.missing; });
      if (!miss.length) return have;
      // the phone hides the missing rows behind "Show missing (n)"
      return have + (ph ? '<details class="ekFold ekMissing"><summary>' + esc(w(lang, 'showMissing', { n: miss.length })) + '</summary>' + miss.map(function (r) { return r.html; }).join('') + '</details>'
        : miss.map(function (r) { return r.html; }).join(''));
    };
    var claims = (wt.claims || []).length ? wt.claims.map(esc).join('<br>') : esc(w(lang, 'claimsNone'));
    var war = row(esc(w(lang, 'wProv')), v(wt.provider)) + row(esc(w(lang, 'wEnd')), v(day(wt.end, lang) || null)) + row(esc(w(lang, 'wCover')), v(wt.cover)) +
      docRow(lang, 'd_wcert', wt.cert).html + row(esc(w(lang, 'claims')), claims);
    return '<div class="ekTab ekTabDocs">' + sec(lang, 'det', det, ' id="ekAssetDetails"') + sec(lang, 'g1', group(['om', 'data', 'wiring'])) + sec(lang, 'g2', group(['asbuilt', 'comm', 'cert'])) + sec(lang, 'g3', war) + '</div>';
  }

  if (root && root.document) {
    root.document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-ektab]'); if (!b || b.disabled) return;
      var panel = b.closest('#assetpanel'), head = panel && panel.querySelector('.ekCardHead');
      if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('eko-ui', { detail: {
        action: b.getAttribute('data-ektab'), value: b.getAttribute('data-v'), title: b.closest('.ekDoc')?.querySelector('.ekRowV')?.textContent,
        assetId: head && head.getAttribute('data-asset')
      } }));
    }, { signal: root.EKO_DASHBOARD_LIFETIME });
  }

  return { alarmTab: alarmTab, activityTab: activityTab, docsTab: docsTab, WORDS: WORDS };
});
