/* Data Centre plug-in: the Rack changes (DCIM) page. What changed in the racks according to the DCIM, and what the checks after a
   change say, cooling first, then power, then space. Three columns: the change list, the rack's 42 U elevation with the change
   drawn in, and the checks with the flag rule. The DCIM feed and the flag rule example are in demo-data.js (`dcim`); a rack's
   contents before a change are the table every rack uses (`rackContents`). Loaded after capacity.js (the row cooling share
   follows its rules). No result is green and nothing says "Fits": a check that finds something leads the verdict with review
   before adding load. Nothing here writes to the DCIM or the plant. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI, CP = window.EKO_DC_CP;
  if(!I || !P || !U || !CP || !CP.calc || P.WIDGETS.dcRc) return;
  const { esc, t, num, info, iso, hhmmss, hhmm } = U;
  const WORDS = [
    ["title", "Rack changes (DCIM)", "تغييرات الخزائن (DCIM)"],
    ["info", "In production, EKO reads the DCIM's rack list (rack, first U, height) through its API on a schedule and rebuilds the rack that changed, not the others. Which DCIM and which API is per project.", "في التشغيل الفعلي، يقرأ EKO قائمة الخزائن في DCIM (الخزانة، أول موقع U، الارتفاع) عبر واجهته البرمجية وفق جدول زمني، ويعيد بناء الخزانة التي تغيّرت دون غيرها. نظام DCIM وواجهته البرمجية يحددان لكل مشروع."],
    ["info2", "In this demo the three changes are a written feed. A rack's contents before a change are the table every rack uses today (illustrative); the elevation is drawn from that table plus the change, with generic parts by height.", "في هذا العرض التجريبي، التغييرات الثلاثة تغذية مكتوبة. محتويات الخزانة قبل التغيير هي الجدول الذي تستخدمه كل خزانة اليوم (توضيحي)؛ ويُرسم المسقط من ذلك الجدول مع التغيير، بقطع عامة حسب الارتفاع."],
    ["listT", "Changes from the DCIM", "التغييرات من DCIM"],
    ["cTime", "Time", "الوقت"],
    ["cRack", "Rack", "الخزانة"],
    ["cWhat", "What changed", "ما تغيّر"],
    ["cPos", "Positions", "المواقع"],
    ["cKw", "Nameplate", "القدرة الاسمية"],
    ["cSrc", "Source", "المصدر"],
    ["op.add", "Added a {h}U {k}", "أضيف {k} بارتفاع {h}U"],
    ["op.remove", "Removed a {h}U {k}", "أزيل {k} بارتفاع {h}U"],
    ["op.move", "Moved a {h}U {k}", "نُقل {k} بارتفاع {h}U"],
    ["pos", "U{a} to U{b}", "U{a} إلى U{b}"],
    ["posMove", "U{a} to U{b}, now U{c} to U{d}", "U{a} إلى U{b}، الآن U{c} إلى U{d}"],
    ["kw", "{v} kW", "{v} ك.و"],
    ["by", "DCIM role: {r}", "دور في DCIM: {r}"],
    ["role.itAdmin", "IT asset admin", "مسؤول أصول تقنية المعلومات"],
    ["dayT", "{d} {t}", "{d} {t}"],
    ["show", "Show {r} after this change", "إظهار {r} بعد هذا التغيير"],
    ["elevT", "Rack elevation, front, 42 U", "مسقط الخزانة، الواجهة، 42 U"],
    ["rowW", "row {w}", "الصف {w}"],
    ["elevCap", "Built from the rack table plus the change; generic parts by height, no model file.", "مبني من جدول الخزانة مع التغيير؛ قطع عامة حسب الارتفاع، دون ملف نموذج."],
    ["newTag", "New from the DCIM", "جديد من DCIM"],
    ["removed", "Removed", "أزيل"],
    ["movedFrom", "Moved to U{a} to U{b}", "نُقل إلى U{a} إلى U{b}"],
    ["movedTo", "Moved here from U{a} to U{b}", "نُقل إلى هنا من U{a} إلى U{b}"],
    ["free", "Free", "فارغ"],
    ["legT", "Key", "المفتاح"],
    ["legNew", "New from the DCIM", "جديد من DCIM"],
    ["legEmpty", "Empty position", "موقع فارغ"],
    ["checksT", "Checks after the change", "الفحوص بعد التغيير"],
    ["freeT", "Free positions", "المواقع الفارغة"],
    ["freeV", "{a} before, {b} after", "{a} قبل، {b} بعد"],
    ["freeL", "Free after the change: {r}.", "الفارغ بعد التغيير: {r}."],
    ["freeNone", "none", "لا شيء"],
    ["freeClash", "U{a} to U{b} are not free in the rack table: the DCIM record and the rack disagree.", "U{a} إلى U{b} غير فارغة في جدول الخزانة: سجل DCIM والخزانة مختلفان."],
    ["powT", "Rack power, at nameplate", "قدرة الخزانة، بالقدرة الاسمية"],
    ["powV", "{a} kW, then {b} kW", "{a} ك.و، ثم {b} ك.و"],
    ["powL", "The strips read {a} kW now; {s} {k} kW of nameplate gives {b} kW. One strip is rated {r} kVA and carries the whole rack if the other feed is lost: {p} percent of one strip.", "تقرأ الأشرطة {a} ك.و الآن؛ و{s} {k} ك.و من القدرة الاسمية يعطي {b} ك.و. الشريط الواحد مقنن بـ {r} ك.ف.أ ويحمل الخزانة كلها إذا فُقدت التغذية الأخرى: {p} بالمئة من شريط واحد."],
    ["powMove", "Moved inside the rack: the rack's power stays {a} kW, {p} percent of one strip.", "نُقل داخل الخزانة: تبقى قدرة الخزانة {a} ك.و، أي {p} بالمئة من شريط واحد."],
    ["powNote", "Nameplate is the upper figure; the strips show the real draw once the server runs.", "القدرة الاسمية هي الحد الأعلى؛ وتُظهر الأشرطة السحب الفعلي حين يعمل الخادم."],
    ["coolT", "Row cooling headroom", "هامش تبريد الصف"],
    ["coolV", "{a} kW of {c} kW design", "{a} ك.و من {c} ك.و تصميمية"],
    ["coolL", "Row {w} gives off {n} kW of heat now and {a} kW after the change (IT plus in hall fans), against {c} kW, its share of the room's cooling design.", "يطلق الصف {w} الآن {n} ك.و من الحرارة، و {a} ك.و بعد التغيير (تقنية المعلومات مع مراوح القاعة)، مقابل {c} ك.و، حصته من تصميم تبريد الغرفة."],
    ["coolAl", "{h} is in thermal alarm (supply air above its limit), so no cooling headroom is counted until it clears, the rule the Capacity page uses. Review before adding load.", "{h} في إنذار حراري (هواء الإمداد فوق حده)، فلا يُحتسب أي هامش تبريد حتى يزول، وهي القاعدة التي تستخدمها صفحة السعة. راجع قبل إضافة الحمل."],
    ["coolOk", "Headroom after the change: {h} kW.", "الهامش بعد التغيير: {h} ك.و."],
    ["coolSame", "Moved inside the rack: the row's heat does not change.", "نُقل داخل الخزانة: لا تتغير حرارة الصف."],
    ["sAdd", "adding", "بإضافة"],
    ["sRem", "removing", "بإزالة"],
    ["res.same", "No change", "دون تغيير"],
    ["res.over", "Over one strip", "فوق شريط واحد"],
    ["res.cool.hall", "Hall in thermal alarm", "القاعة في إنذار حراري"],
    ["res.cool.rack", "Rack inlet alarm", "إنذار مدخل الخزانة"],
    ["res.cool.none", "No headroom left", "لا هامش متبقٍ"],
    ["res.cool.ok", "Headroom available", "هامش متاح"],
    ["res.cool.down", "Heat goes down", "حرارة أقل"],
    ["res.pow.ok", "Within one strip", "ضمن شريط واحد"],
    ["res.free.ok", "Positions free", "مواقع فارغة"],
    ["res.free.freed", "Positions freed", "مواقع محررة"],
    ["res.free.clash", "Positions taken", "مواقع مشغولة"],
    ["vdT", "Verdict", "الحكم"],
    ["vdAvail3", "Cooling, power and space available.", "متاح: التبريد والقدرة والمساحة."],
    ["vdAvail", "{l} available.", "متاح: {l}."],
    ["vdPow", "power", "القدرة"],
    ["vdSpace", "space", "المساحة"],
    ["vdCool", "cooling", "التبريد"],
    ["vdAnd", " and ", " و"],
    ["vdCoolR", "Cooling: {r}, review before adding load.", "التبريد: {r}، راجع قبل إضافة الحمل."],
    ["rRack", "{k} in rack inlet alarm", "{k} في إنذار مدخل الخزانة"],
    ["rHall", "{h} in thermal alarm", "{h} في إنذار حراري"],
    ["rNone", "no row headroom left", "لا هامش متبقٍ في الصف"],
    ["vdPowR", "Power: {p} percent of one strip, review before adding load.", "القدرة: {p} بالمئة من شريط واحد، راجع قبل إضافة الحمل."],
    ["vdSpaceR", "Space: U{a} to U{b} taken in the rack table, review the DCIM record.", "المساحة: U{a} إلى U{b} مشغولة في جدول الخزانة، راجع سجل DCIM."],
    ["vdRem", "Removal: {k} kW less on the rack and the row; positions freed.", "إزالة: {k} ك.و أقل على الخزانة والصف؛ تحررت مواقع."],
    ["vdMove", "Moved inside the rack: power and heat unchanged.", "نُقل داخل الخزانة: القدرة والحرارة دون تغيير."],
    ["ruleT", "Flag rule", "قاعدة التنبيه"],
    ["ruleEx", "Designed, shown as an example", "مصممة، تُعرض مثالا"],
    ["ruleTxt", "Strip power rose {k} kW at {r} with no DCIM change", "ارتفعت قدرة الأشرطة {k} ك.و في {r} دون تغيير في DCIM"],
    ["ruleSug", "Suggestion: check the DCIM record", "اقتراح: راجع سجل DCIM"],
    ["ruleHow", "The rule: a rack's strips A and B rise more than {t} kW over their {d} day level while the DCIM shows no change on that rack. Not raised on this site in the demo.", "القاعدة: يرتفع شريطا الخزانة A و B بأكثر من {t} ك.و عن مستواهما خلال {d} أيام بينما لا يُظهر DCIM أي تغيير على تلك الخزانة. لم تُرفع على هذا الموقع في العرض التجريبي."],
    ["days", "Sun Mon Tue Wed Thu Fri Sat", "الأحد الاثنين الثلاثاء الأربعاء الخميس الجمعة السبت"],
    ["months", "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec", "يناير فبراير مارس أبريل مايو يونيو يوليو أغسطس سبتمبر أكتوبر نوفمبر ديسمبر"],
    ["dateF", "{w} {d} {m}", "{w} {d} {m}"],
    ['kind.server', 'Server', 'خادم'], ['kind.switch', 'Switch', 'مبدّل شبكة'], ['kind.patch', 'Patch panel', 'لوحة توصيل'], ['kind.blank', 'Blanking panel', 'لوح تغطية'], ['kind.cable', 'Cable manager', 'منظم كابلات'],
    ['pk.server', 'server', 'خادم'], ['pk.switch', 'switch', 'مبدّل شبكة'], ['pk.patch', 'patch panel', 'لوحة توصيل'], ['pk.blank', 'blanking panel', 'لوح تغطية'], ['pk.cable', 'cable manager', 'منظم كابلات'],
    ['srcRec', 'Source: rack records via DCIM', 'المصدر: rack records عبر DCIM'], ['rec', 'Record: RK-DC-*, synced {t}', 'السجل: RK-DC-*، مزامنة {t}'],
    ['srcStrip', 'Source: RK-DC-*-STRIP-A, B via DCIM', 'المصدر: RK-DC-*-STRIP-A, B عبر DCIM'], ['read', 'Read: {t}, every 60 s', 'القراءة: {t}، كل 60 ث'],
    ['srcCfg', 'Source: site configuration, not a reading', 'المصدر: إعدادات الموقع، وليست قراءة']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.rc.' + k] = en; I.ar['dc.rc.' + k] = ar; });

  const U_ = 42;
  const dcOf = E => E.data.dataCentre;
  const D = E => dcOf(E).dcim;
  const w = (E, k, p) => p ? t(E, 'dc.rc.' + k, p) : E.t('dc.rc.' + k);
  const kindName = (E, k) => E.t('dc.rc.kind.' + k);
  const kindLow = (E, k) => E.t('dc.rc.pk.' + k);
  const posTxt = (E, a, h) => w(E, 'pos', { a, b: a + h - 1 });
  const tag = id => `<span class="dcRcTag" dir="ltr">${esc(id)}</span>`;
  const sel = E => { const c = D(E).changes; return c.some(x => x.id === E.state.dcRcSel) ? E.state.dcRcSel : c[0].id; };

  /* ---------- the elevation: the rack table plus the change ---------- */
  /* slots [{ u, h, kind, state }] from U1 to U42; state table, new, removed, movedFrom, movedTo; kind 'empty' for a position left empty */
  function elevation(E, ch){
    const T = dcOf(E).rackContents.map(([u, h, kind]) => ({ u, h, kind, state: 'table' })), clash = [];
    const take = (u, h) => { for(let p = u; p < u + h; p++){ const i = T.findIndex(s => p >= s.u && p < s.u + s.h); if(i < 0) continue; const s = T[i]; if(s.kind !== 'blank' || s.state !== 'table') clash.push(p); T.splice(i, 1); } };
    const vacate = u => { const i = T.findIndex(s => s.u === u && s.state === 'table'); if(i < 0) return null; const s = T[i]; T.splice(i, 1); return s; };
    if(ch.op === 'add'){ take(ch.u, ch.h); T.push({ u: ch.u, h: ch.h, kind: ch.kind, state: 'new' }); }
    else if(ch.op === 'remove'){ const s = vacate(ch.u); T.push({ u: ch.u, h: s ? s.h : ch.h, kind: 'empty', state: 'removed', was: s ? s.kind : ch.kind }); }
    else if(ch.op === 'move'){ const s = vacate(ch.u); T.push({ u: ch.u, h: ch.h, kind: 'empty', state: 'movedFrom', was: s ? s.kind : ch.kind }); take(ch.to, ch.h); T.push({ u: ch.to, h: ch.h, kind: ch.kind, state: 'movedTo' }); }
    T.sort((a, b) => a.u - b.u);
    return { slots: T, clash: [...new Set(clash)] };
  }
  const freeOf = slots => slots.filter(s => s.kind === 'blank' || s.kind === 'empty').reduce((n, s) => n + s.h, 0);
  /* the free positions as ranges: "U1 to U2, U37 to U39" */
  function freeRanges(E, slots){
    const pos = [];
    slots.filter(s => s.kind === 'blank' || s.kind === 'empty').forEach(s => { for(let p = s.u; p < s.u + s.h; p++) pos.push(p); });
    pos.sort((a, b) => a - b);
    const r = [];
    pos.forEach(p => { const l = r[r.length - 1]; if(l && l[1] + 1 === p) l[1] = p; else r.push([p, p]); });
    return r.length ? r.map(([a, b]) => a === b ? 'U' + a : posTxt(E, a, b - a + 1)).join(E.lang === 'ar' ? '، ' : ', ') : w(E, 'freeNone');
  }

  /* ---------- the checks: free positions, the rack's power, the row's cooling headroom ---------- */
  function rackOf(E, id){
    for(const r of CP.calc(E) || []){ const k = r.racks.find(x => x.id === id); if(k) return { r, k }; }
    return null;
  }
  function checks(E, ch){
    const C = dcOf(E).capacity, f = rackOf(E, ch.rack), before = elevation(E, { op: 'none' }), after = elevation(E, ch);
    const rated = C.stripRatedKw || 22.2, now = f ? f.k.kw : 0, sign = ch.op === 'add' ? 1 : ch.op === 'remove' ? -1 : 0, kwAfter = Math.max(0, now + sign * ch.kw), pct = kwAfter / rated * 100;
    let heatNow = null, heatAfter = null, design = null, head = null, row = null, room = null, thermAl = false;
    if(f){
      room = f.r.id; row = f.k.row; thermAl = !!f.r.al;
      const rk = f.r.racks.filter(k => k.row === row), share = rk.length / f.r.racks.length;
      heatNow = rk.reduce((a, k) => a + k.kw, 0) * (1 + C.fanShare); heatAfter = heatNow + sign * ch.kw * (1 + C.fanShare); design = f.r.coolCap * share;
      head = thermAl ? 0 : Math.max(0, design - heatAfter);
    }
    const rackAl = U.active(E).some(a => a.asset === ch.rack && a.kind === 'condition');
    return { rack: ch.rack, room, row, freeBefore: freeOf(before.slots), freeAfter: freeOf(after.slots), clash: after.clash, slots: after.slots, kwNow: now, kwAfter, rated, pct, sign, heatNow, heatAfter, design, head, thermAl, rackAl,
      res: { free: after.clash.length ? 'check' : ch.op === 'move' ? 'same' : 'fits', pow: sign === 0 ? 'same' : kwAfter > rated ? 'over' : 'fits',
        cool: sign === 0 ? 'same' : sign < 0 ? 'fits' : thermAl || rackAl || (head != null && head <= 0) ? 'check' : 'fits' } };
  }

  /* ---------- the parts of the page ---------- */
  const MONTHS = E => w(E, 'months').split(' '), DAYS = E => w(E, 'days').split(' ');
  function when(E, ch){
    const n = new Date(E.nowMs()), d = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ch.agoD, +ch.at.slice(0, 2), +ch.at.slice(3, 5));
    return w(E, 'dateF', { w: DAYS(E)[d.getDay()], d: d.getDate(), m: MONTHS(E)[d.getMonth()] }) + ' ' + iso(E, ch.at);
  }
  const what = (E, ch) => w(E, 'op.' + ch.op, { h: ch.h, k: kindLow(E, ch.kind) });
  const where = (E, ch) => ch.op === 'move' ? w(E, 'posMove', { a: ch.u, b: ch.u + ch.h - 1, c: ch.to, d: ch.to + ch.h - 1 }) : posTxt(E, ch.u, ch.h);
  const hallOf = (E, id) => U.hallName(E, id);

  function list(E){
    const d = D(E), src = E.lang === 'ar' ? d.source[1] : d.source[0], cur = sel(E);
    const rows = d.changes.map(ch => `<li class="dcRcCh" data-on="${cur === ch.id ? 1 : 0}" data-op="${ch.op}"><button type="button" class="dcRcCb" data-act="dcRcSel" data-v="${esc(ch.id)}" aria-pressed="${cur === ch.id}" aria-label="${esc(w(E, 'show', { r: ch.rack }) + ': ' + what(E, ch))}">
      <span class="dcRcT">${esc(when(E, ch))}</span><span class="dcRcR">${tag(ch.rack)}</span><span class="dcRcW">${esc(what(E, ch))}</span>
      <span class="dcRcP"><bdi>${esc(iso(E, where(E, ch)))}</bdi> · <bdi>${esc(w(E, 'kw', { v: num(ch.kw, 1) }))}</bdi></span>
      <span class="dcRcS">${esc(src)} · ${esc(w(E, 'by', { r: w(E, 'role.' + ch.role) }))}</span></button></li>`).join('');
    return `<section class="alcard dcCard dcRcPan dcRcList"${U.tag('dc.rc.w.list')}><h3 data-dashboard-kpi-label>${esc(w(E, 'listT'))}</h3><ul class="dcRcL">${rows}</ul></section>`;
  }
  function elevBox(E, ch, K){
    const hall = hallOf(E, K.room), gr = s => `grid-row:${U_ - (s.u + s.h - 1) + 1} / span ${s.h}`;
    const label = s => s.state === 'new' ? w(E, 'newTag') : s.state === 'removed' ? w(E, 'removed') : s.state === 'movedFrom' ? w(E, 'movedFrom', { a: ch.to, b: ch.to + ch.h - 1 }) : s.state === 'movedTo' ? w(E, 'movedTo', { a: ch.u, b: ch.u + ch.h - 1 }) : '';
    const slot = s => `<div class="dcRcSl" data-u="${s.u}" data-h="${s.h}" data-kind="${s.kind}" data-state="${s.state}"${s.was ? ` data-was="${s.was}"` : ''} style="${gr(s)}" title="${esc(posTxt(E, s.u, s.h) + ' · ' + (s.kind === 'empty' ? label(s) : kindName(E, s.kind)))}">${s.h >= 2 && s.kind !== 'empty' ? `<span>${esc(kindName(E, s.kind))}</span>` : ''}</div>`;
    const call = s => s.state === 'table' ? '' : `<div class="dcRcCo" data-state="${s.state}" style="${gr(s)}"><span class="dcRcCl">${esc(label(s))}</span><span class="dcRcCp">${esc(iso(E, posTxt(E, s.u, s.h)))}${s.kind !== 'empty' ? ' · ' + esc(kindName(E, s.kind)) : ''}${s.state === 'new' ? ' · ' + esc(w(E, 'kw', { v: num(ch.kw, 1) })) : ''}</span></div>`;
    const ruler = [1, 5, 10, 15, 20, 25, 30, 35, 40, 42].map(u => `<span class="dcRcU" style="grid-row:${U_ - u + 1}">${u}</span>`).join('');
    const key = (k, c, txt) => `<span class="dcRcK" data-kind="${k}"${c ? ` data-state="${c}"` : ''}><i></i>${esc(txt)}</span>`;
    const legend = `<div class="dcRcLeg">${key('server', '', kindName(E, 'server'))}${key('blank', '', kindName(E, 'blank'))}${key('net', '', [kindName(E, 'switch'), kindName(E, 'patch'), kindName(E, 'cable')].join(', '))}${key('new', 'new', w(E, 'legNew'))}${key('empty', '', w(E, 'legEmpty'))}</div>`;
    const aria = w(E, 'elevT') + ', ' + ch.rack + ': ' + K.slots.filter(s => s.state !== 'table').map(s => label(s) + ' ' + posTxt(E, s.u, s.h)).join(', ');
    return `<section class="alcard dcCard dcRcPan dcRcElev"${U.tag('dc.rc.w.elev')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'elevT'))}</span>${info(E, [w(E, 'elevCap'), w(E, 'srcRec'), t(E, 'dc.rc.rec', { t: iso(E, hhmm(Math.floor(E.nowMs() / 9e5) * 9e5)) })], 'dc-rc-elev')}</div>
      <p class="dcRcSub">${tag(ch.rack)} · ${esc(hall)} · ${esc(w(E, 'rowW', { w: K.row }))}</p>
      <div class="dcRcGrid" dir="ltr" data-rack="${esc(ch.rack)}"><div class="dcRcRuler" aria-hidden="true">${ruler}</div><div class="dcRcRack" role="img" aria-label="${esc(aria)}">${K.slots.map(slot).join('')}</div><div class="dcRcCall">${K.slots.map(call).join('')}</div></div>${legend}</section>`;
  }

  /* the fact word of a check: never "Fits", never green */
  function resWord(E, k, K, ch){
    const r = K.res[k];
    if(r === 'same') return w(E, 'res.same');
    if(k === 'cool') return r === 'check' ? w(E, K.thermAl ? 'res.cool.hall' : K.rackAl ? 'res.cool.rack' : 'res.cool.none') : w(E, K.sign < 0 ? 'res.cool.down' : 'res.cool.ok');
    if(k === 'pow') return r === 'over' ? w(E, 'res.over') : w(E, 'res.pow.ok');
    return r === 'check' ? w(E, 'res.free.clash') : w(E, ch.op === 'remove' ? 'res.free.freed' : 'res.free.ok');
  }
  /* the verdict line: what is available, then each check that needs a review, cooling first */
  function verdict(E, ch, K){
    const hall = hallOf(E, K.room), out = [], coolBad = K.res.cool === 'check', powBad = K.res.pow === 'over', spBad = K.res.free === 'check';
    if(ch.op === 'remove') out.push(w(E, 'vdRem', { k: num(ch.kw, 1) }));
    else if(ch.op === 'move') out.push(w(E, 'vdMove'));
    else {
      const av = [!coolBad && w(E, 'vdCool'), !powBad && w(E, 'vdPow'), !spBad && w(E, 'vdSpace')].filter(Boolean);
      if(av.length === 3) out.push(w(E, 'vdAvail3'));
      else if(av.length){ const l = av.join(w(E, 'vdAnd')); out.push(w(E, 'vdAvail', { l: l.charAt(0).toUpperCase() + l.slice(1) })); }
      if(coolBad){ const rs = [K.rackAl && w(E, 'rRack', { k: iso(E, ch.rack) }), K.thermAl && w(E, 'rHall', { h: hall }), !K.rackAl && !K.thermAl && w(E, 'rNone')].filter(Boolean); out.push(w(E, 'vdCoolR', { r: rs.join(w(E, 'vdAnd')) })); }
      if(powBad) out.push(w(E, 'vdPowR', { p: num(K.pct) }));
    }
    if(spBad) out.push(w(E, 'vdSpaceR', { a: Math.min(...K.clash), b: Math.max(...K.clash) }));
    const review = coolBad || powBad || spBad;
    return `<p class="dcRcVd" data-v="${review ? 'review' : ch.op === 'move' ? 'same' : 'facts'}"><span class="dcRcVdK">${review ? '<i aria-hidden="true"></i>' : ''}${esc(w(E, 'vdT'))}</span><span class="dcRcVdT">${esc(out.join(' '))}</span></p>`;
  }
  function checkBox(E, ch, K){
    const hall = hallOf(E, K.room), strips = [w(E, 'srcStrip'), t(E, 'dc.rc.read', { t: iso(E, hhmmss(E.nowMs())) })];
    const item = (k, ti, v, l, res, inf) => `<div class="dcRcCk" data-k="${k}" data-res="${res}"><div class="dcRcCkh"><b>${esc(ti)}</b><span class="dcRcRes" data-res="${res}"><i aria-hidden="true"></i>${esc(resWord(E, k, K, ch))}</span></div><span class="dcRcCkv">${v}${inf || ''}</span><p>${l}</p></div>`;
    const free = item('free', w(E, 'freeT'), esc(w(E, 'freeV', { a: K.freeBefore, b: K.freeAfter })), esc(K.clash.length ? w(E, 'freeClash', { a: Math.min(...K.clash), b: Math.max(...K.clash) }) : w(E, 'freeL', { r: freeRanges(E, K.slots) })), K.res.free);
    const pow = item('pow', w(E, 'powT'), esc(K.sign ? w(E, 'powV', { a: num(K.kwNow, 1), b: num(K.kwAfter, 1) }) : w(E, 'kw', { v: num(K.kwNow, 1) })),
      esc(K.sign ? w(E, 'powL', { a: num(K.kwNow, 1), s: w(E, K.sign > 0 ? 'sAdd' : 'sRem'), k: num(ch.kw, 1), b: num(K.kwAfter, 1), r: num(K.rated, 1), p: num(K.pct) }) : w(E, 'powMove', { a: num(K.kwNow, 1), p: num(K.pct) })), K.res.pow, K.sign ? info(E, [w(E, 'powNote')].concat(strips), 'dc-rc-pow') : '');
    const cool = K.design == null ? '' : item('cool', w(E, 'coolT'), esc(w(E, 'coolV', { a: num(K.head), c: num(K.design) })),
      esc(K.sign ? w(E, 'coolL', { w: K.row, n: num(K.heatNow, 1), a: num(K.heatAfter, 1), c: num(K.design) }) + ' ' + (K.thermAl ? w(E, 'coolAl', { h: hall }) : w(E, 'coolOk', { h: num(K.head, 1) })) : w(E, 'coolSame')), K.res.cool);
    return `<section class="alcard dcCard dcRcPan dcRcChecks"${U.tag('dc.rc.w.checks')}><h3 data-dashboard-kpi-label>${esc(w(E, 'checksT'))}</h3>${verdict(E, ch, K)}${cool}${pow}${free}</section>`;
  }
  function ruleBox(E){
    const R = D(E).rule;
    return `<section class="alcard dcCard dcRcPan dcRcRule" data-example="1"${U.tag('dc.rc.w.rule')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'ruleT'))}</span><span class="dcRcEx">${esc(w(E, 'ruleEx'))}</span>${info(E, [w(E, 'ruleHow', { t: num(R.thresholdKw, 1), d: R.windowD }), w(E, 'srcCfg')], 'dc-rc-rule')}</div>
      <p class="dcRcRt">${esc(w(E, 'ruleTxt', { k: num(R.riseKw, 1), r: iso(E, R.rack) }))}</p><p class="dcRcSug">${esc(w(E, 'ruleSug'))}</p></section>`;
  }

  P.WIDGETS.dcRc = E => {
    if(!dcOf(E) || !D(E) || !dcOf(E).rackContents) return `<div class="pwarea dcRc" data-pg="dc-rc"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const ch = D(E).changes.find(c => c.id === sel(E)), K = checks(E, ch);
    return `<div class="pwarea dcPower dcRc" data-pg="dc-rc" data-sel="${esc(ch.id)}"><div class="dcRcTop"><h2 class="dcRcTtl">${esc(w(E, 'title'))}</h2>${info(E, [w(E, 'info'), w(E, 'info2'), w(E, 'srcRec'), t(E, 'dc.rc.rec', { t: iso(E, hhmm(Math.floor(E.nowMs() / 9e5) * 9e5)) })], 'dc-rc-info')}</div>
      <div class="dcRcBody">${list(E)}${elevBox(E, ch, K)}<div class="dcRcSide">${checkBox(E, ch, K)}${ruleBox(E)}</div></div></div>`;
  };

  window.EKO_DC_RC = { elevation, checks, freeOf };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcRcSel: el => { if(el.dataset.v) window.EKO.set({ dcRcSel: el.dataset.v }); }
  });
})();
