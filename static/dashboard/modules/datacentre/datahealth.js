/* Data Centre plug-in: the Data health page. Can I trust what the other pages show: is every source reporting, which points are
   stale, and what changed in the records since my shift began? A status line, five tiles (points online, stale, offline,
   flatlined and out of range, never online) and five tabs: Integrations (state, last message, health and the last 24 h of each
   source), Sources (kind, last read, points or records, interval), Changes since the shift start, Integration slots and Sources
   per hall. Every count is worked out here from the racks, the stale sensors and the source settings in demo-data.js (`health`),
   so a second stale sensor moves the status line, the tile, the source health and the hall count together. Nothing is written
   to FIN or to any plant system from this page. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI;
  if(!I || !P || !U || P.WIDGETS.dcDh) return;
  const { esc, t, num, info, iso, hhmm, hhmmss, hallName } = U;

  const WORDS = [
    /* the status line */
    ['hl0', '{p} of points online; every source reporting', '{p} من النقاط متصلة؛ وكل المصادر تبلّغ'],
    ['hlOne', '{p} of points online; {n} source needs attention', '{p} من النقاط متصلة؛ ومصدر واحد يحتاج إلى انتباه'],
    ['hlMany', '{p} of points online; {n} sources need attention', '{p} من النقاط متصلة؛ و{n} مصدر تحتاج إلى انتباه'],
    ['prMedium', 'Medium', 'متوسطة'], ['prHigh', 'High', 'عالية'], ['prOk', 'Normal', 'عادي'],
    /* the tiles */
    ['online', 'POINTS ONLINE', 'النقاط المتصلة'], ['onlineCap', '{a} of {b} points', '{a} من {b} نقطة'],
    ['stale', 'STALE', 'متقادمة'], ['staleCap', 'no data within 3 times the interval', 'لا بيانات خلال 3 أضعاف الفاصل'],
    ['offline', 'OFFLINE', 'غير متصلة'], ['offlineCap', 'devices that do not answer', 'أجهزة لا تستجيب'],
    ['flat', 'FLATLINED · OUT OF RANGE', 'ثابتة · خارج النطاق'], ['flatCap', 'value unchanged for 24 h · outside its physical range', 'القيمة لم تتغير 24 ساعة · خارج نطاقها الفيزيائي'],
    ['never', 'NEVER ONLINE', 'لم تتصل قط'], ['neverCap', 'mapped, no value yet', 'مربوطة، بلا قيمة بعد'],
    ['tiOnline', 'A point counts as online only if data arrived within 3 times its expected interval. The share is shown with two decimals while a point is missing, never as 100.',
      'تُعد النقطة متصلة فقط إذا وصلت بياناتها خلال 3 أضعاف فاصلها المتوقع. تُعرض النسبة بمنزلتين عشريتين ما دامت نقطة ناقصة، ولا تظهر 100 أبدًا.'],
    ['tiStale', 'A point is stale when no new reading arrived within three of its own read intervals: 3 min for a 60 s point, 15 min for a 5 min BMS point. A stale value keeps its last reading in grey. It is a state, not an alarm.',
      'تكون النقطة متقادمة عندما لا تصل قراءة جديدة خلال ثلاثة من فواصل قراءتها: 3 دقائق لنقطة 60 ث، و15 دقيقة لنقطة BMS كل 5 دقائق. تحتفظ القيمة المتقادمة بآخر قراءة بالرمادي. وهي حالة وليست إنذارًا.'],
    ['tiOffline', 'A device is offline when its connector or device status is down, or no message came for 3 expected intervals.', 'يكون الجهاز غير متصل عندما تكون حالة موصله أو جهازه متوقفة، أو لا تصل رسالة خلال 3 فواصل متوقعة.'],
    ['tiFlat', 'Flatlined: the value did not change for 24 h (binary and set point classes left out). Out of range: the value is outside the physical range of its point class. Both are findings, not alarms. No rule for either is configured on this site yet, so both read 0.',
      'ثابتة: لم تتغير القيمة 24 ساعة (دون فئات النقاط الثنائية ونقاط الضبط). خارج النطاق: القيمة خارج النطاق الفيزيائي لفئة النقطة. كلاهما نتيجة وليس إنذارًا. لم تُضبط قاعدة لأي منهما في هذا الموقع بعد، لذا تُقرأ 0.'],
    ['tiNever', 'Never online: a point is mapped but no value has arrived 24 h after the mapping.', 'لم تتصل قط: نقطة مربوطة لكن لم تصل قيمة بعد 24 ساعة من الربط.'],
    ['srcCfg', 'Source: site configuration, not a reading', 'المصدر: إعدادات الموقع، وليست قراءة'],
    ['srcPts', 'Source: point status via FIN (BMS, EPMS, DCIM)', 'المصدر: حالة النقاط عبر FIN (BMS وEPMS وDCIM)'],
    ['rdPts', 'Read: {t}, every 60 s', 'القراءة: {t}، كل 60 ث'],
    /* the tabs */
    ['tInt', 'Integrations', 'التكاملات'], ['tSrc', 'Sources', 'المصادر'], ['tChg', 'Changes since {t}', 'التغييرات منذ {t}'],
    ['tSlots', 'Integration slots', 'منافذ التكامل'], ['tHall', 'Sources per hall', 'المصادر لكل قاعة'],
    /* integrations */
    ['intCap', 'state, last message, health band and the last 24 hours', 'الحالة وآخر رسالة ونطاق الصحة وآخر 24 ساعة'],
    ['cInt', 'Integration', 'التكامل'], ['cState', 'State', 'الحالة'], ['cLast', 'Last message', 'آخر رسالة'], ['cHealth', 'Health', 'الصحة'], ['cLog', 'Last 24 h', 'آخر 24 س'],
    ['stDeg', 'Degraded', 'متراجع'], ['stOff', 'Offline', 'غير متصل'], ['stDemo', 'Demo feed', 'تغذية تجريبية'],
    ['noPts', 'no points (work orders)', 'بلا نقاط (أوامر عمل)'],
    ['lastOf', '{a} of {b}', '{a} من {b}'], ['min', '{n} min', '{n} د'],
    ['h24', '24 h ago', 'قبل 24 س'], ['h12', '12 h ago', 'قبل 12 س'], ['now', 'now', 'الآن'],
    ['rule', 'A point counts as online only if data arrived within 3 times its expected interval. Bands: green 75% and over, amber 50 to 74%, red under 50%. A source in the Degraded state shows its health in amber, whatever its share. Each cell of the 24 h strip is one hour: a source that is degraded now marks its latest hour in amber, however few minutes it holds.',
      'تُعد النقطة متصلة فقط إذا وصلت بياناتها خلال 3 أضعاف فاصلها المتوقع. النطاقات: أخضر 75% فأكثر، كهرماني 50 إلى 74%، أحمر أقل من 50%. المصدر في حالة متراجعة تظهر صحته بالكهرماني، أيًا كانت نسبته. كل خلية في شريط 24 ساعة هي ساعة واحدة: المصدر المتراجع الآن يعلّم ساعته الأخيرة بالكهرماني مهما قلّت دقائقها.'],
    /* sources */
    ['cSrc', 'Source', 'المصدر'], ['cKind', 'Kind', 'النوع'], ['cSync', 'Last read or sync', 'آخر قراءة أو مزامنة'], ['cN', 'Points or records', 'النقاط أو السجلات'], ['cIv', 'Interval', 'الفترة'],
    ['kPts', 'Points', 'نقاط'], ['kRecs', 'Records', 'سجلات'], ['nRack', 'Rack sensors', 'مستشعرات الخزائن'],
    ['r1', "Points arrive by FIN at the device's own rate, with a stale flag.", 'تصل النقاط عبر FIN بمعدل الجهاز نفسه مع علامة قِدم.'],
    ['r2', 'Records arrive by scheduled sync, with a visible time and count.', 'تصل السجلات بمزامنة مجدولة مع وقت وعدد ظاهرين.'],
    ['r3', 'The model and the single line arrive by re import when the installation changes.', 'يصل النموذج والمخطط الأحادي بإعادة الاستيراد عند تغير التركيب.'],
    ['r4', 'Nothing is re keyed in EKO.', 'لا يعاد إدخال شيء في EKO.'],
    ['srcHealth', 'Source: source health records via BMS, EPMS, DCIM, CAFM', 'المصدر: سجلات صحة المصادر عبر BMS وEPMS وDCIM وCAFM'], ['recHealth', 'Record: data health, synced {t}', 'السجل: صحة البيانات، مزامنة {t}'],
    /* changes */
    ['chI', 'From the records: racks added or moved, renamed points, new assets, work orders opened or closed.', 'من السجلات: خزائن أضيفت أو نقلت، نقاط أعيدت تسميتها، أصول جديدة، أوامر عمل فتحت أو أغلقت.'],
    ['woOpen', '{w} opened on {a}', 'فتح {w} على {a}'], ['chNone', 'No changes since {t}', 'لا تغييرات منذ {t}'],
    ['srcChg', 'Source: change log via DCIM, CAFM', 'المصدر: سجل التغييرات عبر DCIM وCAFM'], ['recChg', 'Record: change log, synced {t}', 'السجل: سجل التغييرات، مزامنة {t}'],
    /* slots */
    ['slotsCap', "Where each source's data would come from; not connected in this demo", 'مصدر بيانات كل منفذ؛ غير متصل في هذا العرض'],
    ['cServes', 'Would supply', 'سيزوّد'], ['slotNc', 'Not connected in this demo', 'غير متصل في هذا العرض'],
    /* halls */
    ['cHall', 'Hall', 'القاعة'], ['cFin', 'Source', 'المصدر'], ['cExp', 'Points expected / reporting', 'النقاط المتوقعة / المبلِّغة'], ['fin01', 'FIN-01', 'FIN-01'],
    ['hallFoot', 'Halls 1 and 2 report through FIN-01. Expected points: racks × 6, as the Rack sensors line counts them.', 'تبلغ القاعتان 1 و 2 عبر FIN-01. النقاط المتوقعة: الخزائن × 6، كما يعدها سطر مستشعرات الخزائن.'],
    ['fed', 'In production each hall can have its own FIN instance; EKO shows them in one view. How instances are linked is to be confirmed with the FIN platform team at design.',
      'في التشغيل الفعلي يمكن أن يكون لكل قاعة مثيل FIN خاص بها؛ ويعرضها EKO في عرض واحد. طريقة ربط المثيلات تُؤكد مع فريق منصة FIN عند التصميم.'],
    ['srcHall', 'Source: Rack sensors (demo engine; DCIM in production), through FIN-01. Read: {t}, every {s} s.', 'المصدر: مستشعرات الخزائن (المحرك التجريبي؛ DCIM في التشغيل الفعلي)، عبر FIN-01. القراءة: {t}، كل {s} ث.']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.dh.' + k] = en; I.ar['dc.dh.' + k] = ar; });

  const MIN = 6e4, HOUR = 36e5;
  const dcOf = E => E.data.dataCentre;
  const H = E => dcOf(E).health;
  const w = (E, k, v) => t(E, 'dc.dh.' + k, v);
  const L = (E, o) => E.lang === 'ar' ? o.ar : o.en;
  const nowMin = E => Math.floor(E.nowMs() / MIN) * MIN;
  const SYNC = 15 * MIN;

  /* ---------- the racks: where each one is, and which ones have a silent sensor ---------- */
  function racks(E){
    const out = [];
    ((dcOf(E).thermal || {}).halls || []).forEach(h => (h.rows || []).forEach(r => (r.racks || []).forEach(k => out.push({ id: k.id, hall: h.hall, row: r.id, stale: !!k.stale }))));
    return out;
  }
  /* the counts every part of the page reads: one source of truth for the status line, the tiles, the rows and the halls */
  function figures(E){
    const h = H(E), rk = racks(E), per = h.perRack || 6, stale = rk.filter(r => r.stale), rackPts = rk.length * per;
    const src = h.sources.map(s => {
      const points = s.id === 'rack' ? rackPts : s.kind === 'points' ? s.points : 0;
      const st = s.id === 'rack' ? stale.length : 0, state = s.down ? 'off' : st ? 'deg' : 'demo';
      return Object.assign({}, s, { points, stale: st, state, pct: points ? (points - st) / points * 100 : null });
    });
    const total = src.reduce((a, s) => a + s.points, 0), nStale = stale.length, online = total - nStale;
    const bad = src.filter(s => s.state !== 'demo');
    const halls = ((dcOf(E).halls) || []).map(hl => { const mine = rk.filter(r => r.hall === hl.id); return { id: hl.id, exp: mine.length * per, rep: mine.length * per - mine.filter(r => r.stale).length, racks: mine.length }; }).filter(x => x.racks > 0);
    return { src, total, online, stale: stale, nStale, bad, halls, racks: rk.length, per, off: h.offline || 0, flat: h.flat || 0, oor: h.outOfRange || 0, never: h.never || 0, sev: src.some(s => s.state === 'off') ? 'high' : bad.length ? 'medium' : 'ok' };
  }
  /* a share under 100 is never drawn as 100: two decimals, at most 99.99 */
  const pct = (E, v) => v < 100 ? num(Math.min(99.99, Math.round(v * 100) / 100), 2) : num(100, 0);
  const band = v => v == null ? 'none' : v >= 75 ? 'green' : v >= 50 ? 'amber' : 'red';

  /* ---------- the shift: the latest start at or before the site clock; the changes that came after it ---------- */
  function shiftStart(E){
    const now = E.nowMs(), d = new Date(now), day0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const mins = H(E).shifts.map(s => +s.slice(0, 2) * 60 + +s.slice(3)), nm = (now - day0) / MIN, hit = mins.filter(m => m <= nm).pop();
    return hit != null ? day0 + hit * MIN : day0 - (1440 - mins[mins.length - 1]) * MIN;
  }
  function changes(E){
    const now = E.nowMs(), since = shiftStart(E), dc = dcOf(E), seen = new Set(), out = [];
    /* work orders opened: the open orders on the alarms and the planned window, each by its own opening time */
    (E.data.alarms || []).forEach(a => { if(a.wo && a.wo.id && !seen.has(a.wo.id)){ seen.add(a.wo.id); out.push({ at: Date.parse(a.wo.openedAt), src: 'CAFM', text: w(E, 'woOpen', { w: a.wo.id, a: a.asset || '' }) }); } });
    (dc.work || []).forEach(x => { if(x.wo && !seen.has(x.wo)){ seen.add(x.wo); out.push({ at: now - x.orderedAgo * MIN, src: 'CAFM', text: w(E, 'woOpen', { w: x.wo, a: x.asset || '' }) }); } });
    H(E).changes.forEach(c => out.push({ at: since + c.after * MIN, src: c.src, text: L(E, c) }));
    return { since, rows: out.filter(c => isFinite(c.at) && c.at >= since && c.at <= now).sort((a, b) => b.at - a.at) };
  }

  /* ---------- the parts of the page ---------- */
  const stateOf = (E, s) => s.state === 'deg' ? w(E, 'stDeg') : s.state === 'off' ? w(E, 'stOff') : w(E, 'stDemo');
  const stLink = (E, f) => f.stale.map(r => `<button type="button" class="dcDhGo" data-act="dcDhRack" data-v="${esc(r.id)}" data-hall="${esc(r.hall)}" data-row="${esc(r.row)}"><bdi dir="ltr">${esc(r.id)}</bdi><span aria-hidden="true">›</span></button>`).join('');

  function banner(E, f){
    const p = pct(E, f.online / f.total * 100) + '%', n = f.bad.length;
    if(!n) return `<div class="dcBanner dcDhBn" data-sev="ok"><b>${esc(w(E, 'hl0', { p: iso(E, p) }))}</b></div>`;
    const text = w(E, n === 1 ? 'hlOne' : 'hlMany', { p: iso(E, p), n: num(n) }), first = f.stale[0];
    const inner = `<span class="ekPriIc" data-sev="${f.sev}" data-ack="0" aria-hidden="true"></span><span class="dcDhPr">${esc(w(E, f.sev === 'high' ? 'prHigh' : 'prMedium'))}</span><b>${esc(text)}</b>`;
    return first ? `<button type="button" class="dcAction dcDhBn" data-sev="${f.sev}" data-act="dcDhRack" data-v="${esc(first.id)}" data-hall="${esc(first.hall)}" data-row="${esc(first.row)}">${inner}</button>`
      : `<div class="dcAction dcDhBn" data-sev="${f.sev}">${inner}</div>`;
  }
  function tile(E, key, value, cap, extra, lines){
    return `<div class="dcTile dcDhTile" data-k="${key}"${U.tag('dc.health.' + key)}><div class="dcH"><span data-dashboard-kpi-label>${esc(w(E, key))}</span>${info(E, lines, 'dc-dh-' + key)}</div><p class="dcGnV"><b>${esc(iso(E, value))}</b></p><p class="dcGnSub">${esc(iso(E, cap))}</p>${extra || ''}</div>`;
  }
  function tiles(E, f){
    const rd = [w(E, 'srcPts'), w(E, 'rdPts', { t: iso(E, hhmmss(E.nowMs())) })];
    return `<div class="dcDhTiles">${tile(E, 'online', pct(E, f.online / f.total * 100) + '%', w(E, 'onlineCap', { a: num(f.online), b: num(f.total) }), '', [w(E, 'tiOnline')].concat(rd))}
      ${tile(E, 'stale', num(f.nStale), w(E, 'staleCap'), `<p class="dcDhLinks">${stLink(E, f)}</p>`, [w(E, 'tiStale')].concat(rd))}
      ${tile(E, 'offline', num(f.off), w(E, 'offlineCap'), '', [w(E, 'tiOffline')].concat(rd))}
      ${tile(E, 'flat', num(f.flat) + ' · ' + num(f.oor), w(E, 'flatCap'), '', [w(E, 'tiFlat'), w(E, 'srcCfg')])}
      ${tile(E, 'never', num(f.never), w(E, 'neverCap'), '', [w(E, 'tiNever'), w(E, 'srcCfg')])}</div>`;
  }
  const card = (E, key, title, cap, lines, body) => `<div class="alcard dcCard dcDhCard" data-k="${key}"${U.tag('dc.health.w.detail')}><div class="dcH"><span class="alcardt">${esc(title)}</span>${info(E, lines, 'dc-dh-' + key)}</div>${cap ? `<p class="dcMeta">${esc(cap)}</p>` : ''}${body}</div>`;
  const head = cols => `<thead><tr>${cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead>`;
  const ago = (E, n) => w(E, 'min', { n: num(n) });
  const recSync = E => hhmm(Math.floor(E.nowMs() / SYNC) * SYNC);

  function tabInt(E, f){
    const rows = f.src.map(s => {
      const cells = Array.from({ length: 24 }, (_, k) => s.state === 'deg' && k === 23 ? 'amber' : s.pct != null && k === 23 ? band(s.pct) : 'green');
      const hb = s.state === 'deg' && band(s.pct) === 'green' ? 'amber' : band(s.pct);
      return `<tr data-src="${s.id}"><th scope="row">${esc(L(E, s))}${s.state !== 'demo' && s.id === 'rack' ? ' ' + stLink(E, f) : ''}</th>
        <td><span class="dcDhSt" data-st="${s.state}">${esc(stateOf(E, s))}</span></td>
        <td class="dcDhN">${esc(w(E, 'lastOf', { a: '\u2068' + ago(E, s.lastMin) + '\u2069', b: '\u2068' + (s.everyMin ? num(s.everyMin) : '') + '\u2069' }))}</td>
        <td><span class="dcDhBd" data-b="${hb}">${esc(iso(E, s.pct != null ? pct(E, s.pct) + '%' : w(E, 'noPts')))}</span></td>
        <td><span class="dcDhLog">${cells.map(b => `<i data-b="${b}"></i>`).join('')}</span></td></tr>`;
    }).join('');
    const scale = `<tr class="dcDhScale" aria-hidden="true"><td colspan="4"></td><td><span><b>${esc(w(E, 'h24'))}</b><b>${esc(w(E, 'h12'))}</b><b>${esc(w(E, 'now'))}</b></span></td></tr>`;
    return card(E, 'int', w(E, 'tInt'), w(E, 'intCap'), [w(E, 'rule'), w(E, 'srcCfg')],
      `<div class="mnttblwrap"><table class="mnttbl dcDhTb">${head(['cInt', 'cState', 'cLast', 'cHealth', 'cLog'].map(k => w(E, k)))}<tbody>${rows}${scale}</tbody></table></div>`);
  }
  function tabSrc(E, f){
    const h = H(E), by = id => f.src.find(s => s.id === id) || {}, row = (name, kind, last, n, iv) => `<tr><th scope="row">${esc(name)}</th><td>${esc(w(E, kind))}</td><td class="dcDhN">${esc(iso(E, last))}</td><td class="dcDhN">${esc(iso(E, n))}</td><td class="dcDhN">${esc(iso(E, iv))}</td></tr>`;
    const at = s => hhmm(nowMin(E) - s.lastMin * MIN);
    const rows = row('BMS', 'kPts', at(by('bms')), num(by('bms').points), ago(E, by('bms').everyMin)) + row('EPMS', 'kPts', at(by('epms')), num(by('epms').points), ago(E, by('epms').everyMin))
      + row(w(E, 'nRack'), 'kPts', at(by('rack')), num(by('rack').points), ago(E, by('rack').everyMin)) + row('DCIM', 'kRecs', recSync(E), num(f.racks), ago(E, h.dcimEveryMin))
      + row('CAFM', 'kRecs', at(by('cafm')), num(h.cafmRecords), ago(E, by('cafm').everyMin));
    return card(E, 'src', w(E, 'tSrc'), '', [w(E, 'r1'), w(E, 'r2'), w(E, 'r3'), w(E, 'r4'), w(E, 'srcHealth'), t(E, 'dc.dh.recHealth', { t: iso(E, recSync(E)) })],
      `<div class="mnttblwrap"><table class="mnttbl dcDhTb">${head(['cSrc', 'cKind', 'cSync', 'cN', 'cIv'].map(k => w(E, k)))}<tbody>${rows}</tbody></table></div>`);
  }
  function tabChg(E){
    const c = changes(E), when = iso(E, hhmm(c.since));
    const body = c.rows.length ? `<ul class="dcDhChg">${c.rows.map(r => `<li><time class="dcDhN">${esc(iso(E, hhmm(r.at)))}</time><span class="dcDhSrc">${esc(r.src)}</span><span>${esc(r.text)}</span></li>`).join('')}</ul>` : `<p class="dcMeta">${esc(w(E, 'chNone', { t: when }))}</p>`;
    return card(E, 'chg', w(E, 'tChg', { t: when }), '', [w(E, 'chI'), w(E, 'srcChg'), t(E, 'dc.dh.recChg', { t: iso(E, recSync(E)) })], body);
  }
  function tabSlots(E){
    const sep = E.lang === 'ar' ? '، ' : ', ';
    const rows = H(E).slots.map(s => `<tr><th scope="row">${esc(L(E, s))}</th><td>${esc((E.lang === 'ar' ? s.servesAr : s.servesEn).join(sep))}</td><td><span class="dcDhSt" data-st="slot">${esc(w(E, 'slotNc'))}</span></td></tr>`).join('');
    return card(E, 'slots', w(E, 'tSlots'), w(E, 'slotsCap'), [w(E, 'slotsCap'), w(E, 'srcCfg')],
      `<div class="mnttblwrap"><table class="mnttbl dcDhTb">${head(['cInt', 'cServes', 'cState'].map(k => w(E, k)))}<tbody>${rows}</tbody></table></div>`);
  }
  function tabHall(E, f){
    const rows = f.halls.map(h => `<tr data-hall="${esc(h.id)}"><th scope="row">${esc(hallName(E, h.id))}</th><td>${esc(w(E, 'fin01'))}</td><td class="dcDhN">${esc(num(h.exp))} / ${esc(num(h.rep))}</td></tr>`).join('');
    return card(E, 'hall', w(E, 'tHall'), '', [w(E, 'fed'), w(E, 'srcHall', { t: iso(E, hhmmss(E.nowMs())), s: 60 })],
      `<div class="mnttblwrap"><table class="mnttbl dcDhTb">${head(['cHall', 'cFin', 'cExp'].map(k => w(E, k)))}<tbody>${rows}${window.EKO_DC_AH ? window.EKO_DC_AH.dhRow(E) : ''}</tbody></table></div><p class="dcMeta">${esc(w(E, 'hallFoot'))}</p>`);
  }

  const TABS = [['int', 'tInt'], ['src', 'tSrc'], ['chg', 'tChg'], ['slots', 'tSlots'], ['hall', 'tHall']];
  P.WIDGETS.dcDh = E => {
    if(!dcOf(E) || !H(E)) return `<div class="pwarea dcDh" data-pg="dc-health"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const f = figures(E), tab = TABS.some(x => x[0] === E.state.dcDhTab) ? E.state.dcDhTab : 'int';
    const label = ([id, k]) => id === 'chg' ? w(E, k, { t: iso(E, hhmm(shiftStart(E))) }) : w(E, k);
    const tabs = `<div class="pftabs dcTabs" role="tablist">${TABS.map(x => `<button type="button" class="pftab" role="tab" aria-selected="${tab === x[0]}" data-act="dcDhTab" data-v="${x[0]}">${esc(label(x))}</button>`).join('')}</div>`;
    const body = tab === 'src' ? tabSrc(E, f) : tab === 'chg' ? tabChg(E) : tab === 'slots' ? tabSlots(E) : tab === 'hall' ? tabHall(E, f) : tabInt(E, f);
    return `<div class="pwarea dcPower dcDh" data-pg="dc-health" data-tab="${tab}">${banner(E, f)}${tiles(E, f)}${tabs}${body}</div>`;
  };

  window.EKO_DC_DH = { figures, changes, shiftStart };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcDhTab: el => window.EKO.set({ dcDhTab: TABS.some(x => x[0] === el.dataset.v) ? el.dataset.v : 'int' }),
    dcDhRack: el => { const E = window.EKO; Object.assign(E.state, { dcHall: el.dataset.hall, dcRow: el.dataset.row, dcRack: el.dataset.v, dcRoOpen: null, dcCfd: false, dcThFrom: 'health' }); E.go('dc-thermal', 'datacentre', 'thermal'); }
  });
})();
