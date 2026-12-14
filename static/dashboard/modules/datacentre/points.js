/* Data Centre plug-in: the Points used page. Which points does EKO read on this site, from which system and how often, and is any
   point counted twice across use cases? The catalogue (points-catalogue.js: point groups per unit of equipment, the record kinds
   that are not points, the use cases and their features) is multiplied here by this site's own equipment, so every count follows
   the racks, chillers, fans, generators, UPS, PDUs and halls in the data. A point two use cases need is counted once, in the row
   nearer the top of the table. The illustrative liquid cooling pod is listed apart and is never in the site total. Derived values
   are not counted. Nothing on this page writes to the plant. */
(function(){
  'use strict';
  const I = window.EKO_I18N, P = window.EKO_P, U = window.EKO_DC_UI, CAT = window.EKO_DC_PTSCAT;
  if(!I || !P || !U || !CAT || P.WIDGETS.dcPt) return;
  const { esc, t, num, info, iso, hallName } = U;

  const WORDS = [
    ['title', 'Points used', 'النقاط المستخدمة'],
    ['note', 'Points already in the BMS or EPMS are read once, through FIN. EKO adds no sensors.', 'النقاط الموجودة في BMS أو EPMS تُقرأ مرة واحدة عبر FIN. لا يضيف EKO أي مستشعرات.'],
    ['info', 'EKO reads the points each use case needs. Where the BMS or EPMS already keeps a total (an energy register, a PDU total, the UPS runtime estimate), EKO reads that one point instead of adding up the points under it.', 'يقرأ EKO النقاط التي تحتاجها كل حالة استخدام. وحيث يحتفظ BMS أو EPMS بإجمالي (سجل طاقة، أو إجمالي PDU، أو تقدير زمن تشغيل UPS)، يقرأ EKO تلك النقطة الواحدة بدل جمع النقاط التي تحتها.'],
    ['info2', 'A point two use cases need is counted once, in the row nearer the top of the table. Alarm and status records, CAFM records and the DCIM rack register are records, not points.', 'النقطة التي تحتاجها حالتا استخدام تُحسب مرة واحدة، في الصف الأقرب إلى أعلى الجدول. سجلات الإنذار والحالة وسجلات CAFM وسجل الخزائن في DCIM سجلات، وليست نقاطا.'],
    ['info3', 'The counts follow this site\'s equipment: each group\'s points per unit times the units on this site. The point list comes from the Data Centre X traceability matrix (v2).', 'تتبع الأعداد معدات هذا الموقع: عدد نقاط كل مجموعة لكل وحدة مضروبا في وحدات هذا الموقع. قائمة النقاط مأخوذة من مصفوفة التتبع لمركز البيانات X (الإصدار 2).'],
    ['derOff', 'Derived values are not counted (licence decision open).', 'القيم المشتقة لا تُحسب (قرار الترخيص مفتوح).'],
    ['matrix', 'From the traceability matrix (v2). Counts per unit times this site\'s equipment.', 'من مصفوفة التتبع (الإصدار 2). العدد لكل وحدة مضروبا في معدات هذا الموقع.'],
    ['podL', 'AI pod (illustrative): {n} points, not in the site total', 'وحدة الذكاء الاصطناعي (توضيحية): {n} نقطة، ليست ضمن إجمالي الموقع'],
    ['podHere', 'Not in the site total', 'ليست ضمن إجمالي الموقع'],
    ['tTot', 'Points read by EKO', 'النقاط التي يقرؤها EKO'], ['tTotL', 'Shared points counted once', 'النقاط المشتركة تُحسب مرة واحدة'],
    ['tSrc', 'By source system', 'حسب نظام المصدر'], ['tKind', 'Raw or aggregate', 'خام أو إجمالي'],
    ['tRec', 'Read, not counted as points', 'تُقرأ، ولا تُحسب نقاطا'], ['tRecV', '{n} record kinds', '{n} أنواع سجلات'], ['tRecL', 'Alarms, CAFM, rack register', 'الإنذارات، CAFM، سجل الخزائن'],
    ['raw', 'Raw', 'خام'], ['agg', 'Aggregate', 'إجمالي'], ['finNone', 'FIN rules add no points', 'قواعد FIN لا تضيف نقاطا'], ['kindL', 'Aggregates: totals the BMS or EPMS keeps', 'الإجماليات: قيم يحتفظ بها BMS أو EPMS'],
    ['rawInfo', 'Raw: one reading from a device, such as a rack inlet sensor or a chiller state.', 'خام: قراءة واحدة من جهاز، مثل مستشعر مدخل الخزانة أو حالة المبرد.'],
    ['aggInfo', 'Aggregate: a value the BMS, EPMS or the device already totals or calculates (energy registers, a PDU total, the UPS runtime estimate, the condenser approach), read as one point.', 'إجمالي: قيمة يجمعها أو يحسبها BMS أو EPMS أو الجهاز نفسه (سجلات الطاقة، إجمالي PDU، تقدير زمن تشغيل UPS، اقتراب المكثف)، وتُقرأ نقطة واحدة.'],
    ['hallT', 'By hall', 'حسب القاعة'], ['plant', 'Shared plant', 'المنشأة المشتركة'],
    ['plantL', 'Utility, transfer switches, UPS, generators, chillers, roof fans', 'الشبكة العامة، مفاتيح التحويل، UPS، المولدات، المبردات، مراوح السطح'], ['pod', 'AI pod (illustrative)', 'وحدة الذكاء الاصطناعي (توضيحية)'],
    ['tblT', 'By use case', 'حسب حالة الاستخدام'], ['cUse', 'Use case', 'حالة الاستخدام'], ['cNeed', 'Points needed', 'النقاط اللازمة'], ['cHere', 'New points', 'نقاط جديدة'],
    ['cSrcKind', 'Source, raw or aggregate', 'المصدر، خام أو إجمالي'], ['cIv', 'Read interval', 'فترة القراءة'], ['cAlso', 'Also used by', 'تستخدمها أيضا'],
    ['total', 'Site total', 'إجمالي الموقع'], ['totalL', 'Shared points counted once', 'النقاط المشتركة تُحسب مرة واحدة'], ['recSrc', '+ {r} records', '+ سجلات {r}'],
    ['sharedL', '{n} points shared with a use case above, counted there', '{n} نقطة مشتركة مع حالة استخدام أعلى، وحُسبت هناك'],
    ['hereInfo', 'Points not already counted in a row above; each point is counted once.', 'نقاط لم تُحسب في صف أعلى؛ كل نقطة تُحسب مرة واحدة.'],
    ['none', 'None', 'لا شيء'], ['recPlus', '+ records: {r}', '+ سجلات: {r}'],
    ['open', 'Show the points of {u}', 'إظهار نقاط {u}'], ['close', 'Hide the points of {u}', 'إخفاء نقاط {u}'],
    ['gPoint', 'Point', 'النقطة'], ['gUnits', 'On', 'على'], ['gPts', 'Points', 'النقاط'], ['gSrc', 'Source', 'المصدر'], ['gKind', 'Kind', 'النوع'], ['gIv', 'Interval', 'الفترة'], ['gRefs', 'Matrix rows', 'صفوف المصفوفة'],
    ['gUnitN', '{n} × {u}', '{n} × {u}'], ['sep', ', ', '، '], ['illus', 'illustrative', 'توضيحية'],
    ['ivS', '{v} s', '{v} ث'], ['ivM', '{v} min', '{v} د'], ['ivFile', 'per run', 'لكل تشغيل'],
    ['u_rack', 'racks', 'خزائن'], ['u_chiller', 'chillers', 'مبردات'], ['u_fan', 'roof fans', 'مراوح سطح'], ['u_generator', 'generators', 'مولدات'], ['u_ups', 'UPS', 'UPS'], ['u_pdu', 'PDUs', 'PDU'],
    ['u_ats', 'transfer switches', 'مفاتيح تحويل'], ['u_util', 'incomer', 'المدخل'], ['u_sa', 'halls', 'قاعات'], ['u_chw', 'header', 'المجمع'], ['u_site', 'site', 'الموقع'],
    ['u_string', 'battery strings', 'سلاسل بطاريات'], ['u_mech', 'board feeders', 'مغذيات اللوحة'], ['u_row', 'rack rows', 'صفوف خزائن'], ['u_hall', 'rack rooms', 'غرف خزائن'],
    ['u_cdu', 'CDUs', 'وحدات CDU'], ['u_cduPump', 'CDU pumps', 'مضخات CDU'], ['u_aiRack', 'AI racks', 'خزائن ذكاء اصطناعي'], ['u_dry', 'dry coolers', 'مبردات جافة']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.pt.' + k] = en; I.ar['dc.pt.' + k] = ar; });

  const w = (E, k, v) => t(E, 'dc.pt.' + k, v);
  const L = (E, o) => E.lang === 'ar' ? o.ar : o.en;
  const dcOf = E => E.data.dataCentre;
  const SRC = ['DCIM', 'BMS', 'EPMS'];
  const srcName = (E, k) => { const s = CAT.sources[k]; return s ? L(E, s) : k; };

  /* ---------- the site's equipment: the units a point group sits on, each in a room ('plant' = shared, 'pod' = the illustrative pod) ---------- */
  function equip(E){
    const dc = dcOf(E), pts = dc.pts, nodes = (dc.power || {}).nodes || [], halls = ((dc.thermal || {}).halls || []);
    const racks = [], rows = new Map(), hs = new Map();
    halls.forEach(h => (h.rows || []).forEach(r => (r.racks || []).forEach(k => {
      racks.push({ id: k.id, room: h.hall });
      if(!rows.has(h.hall + '-' + r.id)) rows.set(h.hall + '-' + r.id, { id: 'ROW-' + h.hall + '-' + r.id, room: h.hall });
      if(!hs.has(h.hall)) hs.set(h.hall, { id: 'HALL-' + h.hall, room: h.hall });
    })));
    const plant = ids => ids.map(id => ({ id, room: 'plant' })), pod = (dc.schematic || {}).aipod || { cdus: [], racks: 0 };
    const chillers = ((dc.redundancy || []).find(x => x.id === 'chillers') || {}).assets || [];
    const fans = ((dc.schematic || {}).fans || {}).total || 0, gens = ((dc.power || {}).gens || {}).units || [];
    const ups = nodes.filter(n => n.type === 'ups');
    const n = (c, p) => Array.from({ length: c }, (_, k) => ({ id: p + (k + 1), room: 'plant' }));
    return {
      rack: racks, row: [...rows.values()], hall: [...hs.values()],
      chiller: plant(chillers), fan: n(fans, 'FAN-'), generator: plant(gens.map(g => g.id || String(g))), ups: plant(ups.map(x => x.id)),
      pdu: plant(nodes.filter(x => /^PDU-/.test(x.id)).map(x => x.id)), ats: plant(nodes.filter(x => x.type === 'ats').map(x => x.id)), util: plant(nodes.filter(x => x.type === 'util').map(x => x.id)),
      sa: halls.map(h => ({ id: 'SA-' + h.hall, room: h.hall })), chw: plant([(dc.schematic || {}).header || 'CHW']),
      string: ups.reduce((l, x) => l.concat(Array.from({ length: x.strings ? x.strings[1] : pts.stringsPerUps }, (_, k) => ({ id: x.id + '-S' + (k + 1), room: 'plant' }))), []),
      mech: plant(pts.mech), site: [{ id: 'SITE', room: 'plant' }], pod: [{ id: 'POD', room: 'pod' }],
      cdu: pod.cdus.map(c => ({ id: c.id, room: 'pod' })),
      cduPump: pod.cdus.reduce((l, c) => l.concat(Array.from({ length: pts.pumpsPerCdu }, (_, k) => ({ id: c.id + '-P' + (k + 1), room: 'pod' }))), []),
      aiRack: n(pod.racks, 'RK-AI-').map(x => ({ id: x.id, room: 'pod' })), dry: n(pts.dryCoolers, 'DRY-AI-').map(x => ({ id: x.id, room: 'pod' }))
    };
  }
  const unitsOf = (Q, g) => g.per === 'site' && g.illus ? Q.pod : (Q[g.per] || []);
  /* every point of a group as an instance, limited to the rooms of a scoped use case (the CFD study: Data Hall 2 East) */
  function inst(Q, g, scope){
    const out = [];
    unitsOf(Q, g).forEach(u => { if(scope && !scope.includes(u.room)) return; for(let k = 0; k < g.n; k++) out.push({ key: u.id + '|' + g.id + (g.n > 1 ? '#' + k : ''), g, room: u.room }); });
    return out;
  }

  /* ---------- the count ---------- */
  function count(E){
    const Q = equip(E), gid = new Map(CAT.groups.map(g => [g.id, g])), F = new Map(CAT.features.map(f => [f.fam + '|' + f.feature, f]));
    const seen = new Map(), pod = new Set();
    const uses = CAT.uses.map(u => {
      const pts = new Map(), groups = new Map(), recs = new Set();
      u.features.forEach(k => { const f = F.get(k); if(!f) return; f.groups.forEach(id => { if(!groups.has(id)) groups.set(id, gid.get(id)); }); f.records.forEach(r => recs.add(r)); });
      groups.forEach(g => inst(Q, g, u.scope).forEach(i => pts.set(i.key, i)));
      let here = 0, podN = 0, siteN = 0;
      pts.forEach((i, k) => { if(i.g.illus){ podN++; pod.add(k); return; } siteN++; if(!seen.has(k)){ seen.set(k, i); here++; } });
      return { u, pts, groups, recs, need: u.illus ? pts.size : siteN, here, shared: siteN - here, podN };
    });
    uses.forEach(x => { x.also = uses.filter(y => y !== x && [...x.pts.keys()].some(k => y.pts.has(k))).map(y => y.u.id); });
    const all = [...seen.values()], by = f => all.reduce((m, i) => { const k = f(i); m[k] = (m[k] || 0) + 1; return m; }, {});
    const recs = new Set(); uses.forEach(x => x.recs.forEach(r => recs.add(r)));
    return { Q, uses, total: all.length, bySrc: by(i => i.g.src), byKind: by(i => i.g.kind), byRoom: by(i => i.room), recs: [...recs], pod: pod.size };
  }

  /* ---------- parts of the page ---------- */
  const iv = (E, s) => !s ? w(E, 'ivFile') : s < 60 || s % 60 || s < 120 ? w(E, 'ivS', { v: num(s) }) : w(E, 'ivM', { v: num(s / 60) });
  const nb = s => s.split(' ').join(' ');
  const useName = (E, id) => { const u = CAT.uses.find(x => x.id === id); return u ? L(E, u) : id; };
  const roomName = (E, r) => r === 'plant' ? w(E, 'plant') : r === 'pod' ? w(E, 'pod') : hallName(E, r) || r;
  const recName = (E, id) => { const r = CAT.records.find(x => x.id === id); return r ? L(E, r) : id; };
  const chips = (E, key, order, m) => order.filter(k => m[k]).map(k => `<span class="dcPtChip" data-${key}="${k}">${esc(key === 'src' ? srcName(E, k) : w(E, k))} <b>${esc(iso(E, num(m[k])))}</b></span>`).join('');
  const line = (E, key, order, pts) => { const m = {}; pts.forEach(i => { const k = key === 'src' ? i.g.src : i.g.kind; m[k] = (m[k] || 0) + 1; }); return order.filter(k => m[k]).map(k => `<bdi>${esc(key === 'src' ? srcName(E, k) : w(E, k))} ${esc(num(m[k]))}</bdi>`).join(' · '); };
  const ivLine = (E, x) => { const s = new Set(); x.groups.forEach(g => s.add(g.ivS)); const parts = [...s].sort((a, b) => a - b).map(v => nb(iv(E, v))); return parts.length ? parts.join(w(E, 'sep')) : w(E, 'none'); };

  function tile(E, key, label, value, cap, lines){
    return `<div class="dcTile dcPtTile" data-k="${key}"${U.tag('dc.points.' + key)}><div class="dcH"><span data-dashboard-kpi-label>${esc(label)}</span>${lines ? info(E, lines, 'dc-pt-' + key) : ''}</div><div class="dcPtV">${value}</div><p class="dcGnSub">${esc(cap)}</p></div>`;
  }
  function tiles(E, R){
    return `<div class="dcPtTiles">
      ${tile(E, 'tot', w(E, 'tTot'), `<b class="dcGnV" data-n="total">${esc(iso(E, num(R.total)))}</b>`, w(E, 'tTotL'), [w(E, 'derOff')])}
      ${tile(E, 'src', w(E, 'tSrc'), `<span class="dcPtChips">${chips(E, 'src', SRC, R.bySrc)}</span>`, w(E, 'finNone'))}
      ${tile(E, 'kind', w(E, 'tKind'), `<span class="dcPtChips">${chips(E, 'kind', ['raw', 'agg'], R.byKind)}</span>`, w(E, 'kindL'), [w(E, 'rawInfo'), w(E, 'aggInfo')])}
      ${tile(E, 'rec', w(E, 'tRec'), `<b class="dcGnV dcPtRecV">${esc(w(E, 'tRecV', { n: iso(E, num(R.recs.length)) }))}</b>`, w(E, 'tRecL'), R.recs.map(id => { const r = CAT.records.find(x => x.id === id); return r ? recName(E, id) + ' (' + srcName(E, r.src) + ')' : id; }))}
    </div>`;
  }
  function halls(E, R){
    const hs = (dcOf(E).halls || []).map(h => h.id), rooms = hs.filter(r => R.byRoom[r]).concat(['plant'].filter(r => R.byRoom[r]));
    const max = Math.max(1, ...rooms.map(r => R.byRoom[r] || 0));
    const rows = rooms.map(r => `<li class="dcPtHr" data-room="${esc(r)}"><span class="dcPtHn">${esc(roomName(E, r))}</span><span class="dcPtHb"><i style="inline-size:${Math.max(2, Math.round((R.byRoom[r] || 0) / max * 100))}%"></i></span><span class="dcPtHv">${esc(iso(E, num(R.byRoom[r] || 0)))}</span></li>`).join('');
    return `<div class="alcard dcCard dcPtHalls"${U.tag('dc.points.w.halls')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'hallT'))}</span></div><ul class="dcPtHl">${rows}</ul><p class="dcMeta">${esc(w(E, 'plant'))}: ${esc(w(E, 'plantL'))}</p>${R.pod ? `<p class="dcPtPod" data-n="${R.pod}">${esc(w(E, 'podL', { n: iso(E, num(R.pod)) }))}</p>` : ''}</div>`;
  }
  function detail(E, R, x){
    const row = g => {
      const sc = x.u.scope, us = unitsOf(R.Q, g).filter(u => !sc || sc.includes(u.room)).length, n = inst(R.Q, g, sc).length;
      return `<tr data-g="${esc(g.id)}"><td>${esc(L(E, g))}${g.illus ? ` <span class="dcPtIl">${esc(w(E, 'illus'))}</span>` : ''}</td>
        <td>${esc(w(E, 'gUnitN', { n: iso(E, num(us)), u: w(E, 'u_' + g.per) }))}${g.n > 1 ? ' × ' + esc(iso(E, String(g.n))) : ''}</td><td class="dcPtNum">${esc(iso(E, num(n)))}</td>
        <td>${esc(srcName(E, g.src))}</td><td>${esc(w(E, g.kind))}</td><td>${esc(nb(iv(E, g.ivS)))}</td><td class="dcPtRefs">${esc(iso(E, g.refs.join(', ')))}</td></tr>`;
    };
    const cols = ['gPoint', 'gUnits', 'gPts', 'gSrc', 'gKind', 'gIv', 'gRefs'];
    return `<tr class="dcPtDet"><td colspan="6"><table class="dcPtGt"><thead><tr>${cols.map(c => `<th scope="col"${c === 'gPts' ? ' class="dcPtNum"' : ''}>${esc(w(E, c))}</th>`).join('')}</tr></thead>
      <tbody>${[...x.groups.values()].map(row).join('')}</tbody></table>${x.recs.size ? `<p class="dcMeta">${esc(w(E, 'recPlus', { r: [...x.recs].map(id => recName(E, id)).join('; ') }))}</p>` : ''}</td></tr>`;
  }
  function table(E, R, open){
    const rows = R.uses.map(x => {
      const on = open === x.u.id, nm = L(E, x.u), pts = [...x.pts.values()];
      const recSrc = [...new Set([...x.recs].map(id => (CAT.records.find(r => r.id === id) || {}).src).filter(Boolean))].map(k => srcName(E, k));
      return `<tr class="dcPtUr" data-use="${esc(x.u.id)}" data-open="${on ? 1 : 0}"><th scope="row"><button type="button" class="dcPtUb" data-act="dcPtOpen" data-v="${esc(x.u.id)}" aria-expanded="${on}" aria-label="${esc(w(E, on ? 'close' : 'open', { u: nm }))}"><span class="dcPtCar" aria-hidden="true"></span><span class="dcPtUn"><span>${esc(nm)}</span>${x.u.illus ? `<span class="dcPtIl">${esc(w(E, 'illus'))}</span>` : ''}${x.u.scope ? `<span class="dcPtIl">${esc(x.u.scope.map(r => roomName(E, r)).join(w(E, 'sep')))}</span>` : ''}</span></button></th>
        <td class="dcPtNum" data-c="need">${esc(iso(E, num(x.need)))}</td>${x.u.illus ? `<td class="dcPtNum dcPtPodC" data-c="here">${esc(w(E, 'podHere'))}</td>` : `<td class="dcPtNum" data-c="here" data-shared="${x.shared}"><b>${esc(iso(E, num(x.here)))}</b></td>`}
        <td class="dcPtSrc"><span>${line(E, 'src', SRC, pts)}</span><span>${line(E, 'kind', ['raw', 'agg'], pts)}</span>${recSrc.length ? `<span>${esc(w(E, 'recSrc', { r: recSrc.map(s => iso(E, s)).join(w(E, 'sep')) }))}</span>` : ''}</td>
        <td>${esc(ivLine(E, x))}</td><td>${esc(x.also.map(id => useName(E, id)).join(w(E, 'sep')) || w(E, 'none'))}</td></tr>${on ? detail(E, R, x) : ''}`;
    }).join('');
    const sumNeed = R.uses.filter(x => !x.u.illus).reduce((s, x) => s + x.need, 0), sumHere = R.uses.reduce((s, x) => s + x.here, 0);
    const th = (k, cls, extra) => `<th scope="col"${cls ? ` class="${cls}"` : ''}>${esc(w(E, k))}${extra || ''}</th>`;
    return `<div class="alcard dcCard dcPtCard"${U.tag('dc.points.w.table')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(w(E, 'tblT'))}</span></div><div class="dcPtScroll"><table class="dcPtT">
      <thead><tr>${th('cUse')}${th('cNeed', 'dcPtNum')}${th('cHere', 'dcPtNum', info(E, [w(E, 'hereInfo')], 'dc-pt-here'))}${th('cSrcKind', '', info(E, [w(E, 'rawInfo'), w(E, 'aggInfo')], 'dc-pt-kind2'))}${th('cIv')}${th('cAlso')}</tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr class="dcPtTot"><th scope="row">${esc(w(E, 'total'))}<span class="dcMeta">${esc(w(E, 'totalL'))}</span></th><td class="dcPtNum" data-c="need">${esc(iso(E, num(sumNeed)))}</td><td class="dcPtNum" data-c="here">${esc(iso(E, num(sumHere)))}</td><td colspan="3">${esc(w(E, 'sharedL', { n: iso(E, num(sumNeed - sumHere)) }))}</td></tr></tfoot></table></div></div>`;
  }

  P.WIDGETS.dcPt = E => {
    if(!dcOf(E) || !dcOf(E).pts) return `<div class="pwarea dcPt" data-pg="dc-points"><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const R = count(E), open = CAT.uses.some(u => u.id === E.state.dcPtOpen) ? E.state.dcPtOpen : null;
    return `<div class="pwarea dcPower dcPt" data-pg="dc-points"><div class="dcPtTop"><h2 class="dcPtTtl">${esc(w(E, 'title'))}</h2>${info(E, [w(E, 'info'), w(E, 'info2'), w(E, 'info3')], 'dc-pt-info')}<p class="dcPtNote">${esc(w(E, 'note'))}</p></div>
      ${tiles(E, R)}<div class="dcPtBody">${table(E, R, open)}<aside class="dcPtSide">${halls(E, R)}<p class="dcMeta dcPtFrom">${esc(w(E, 'matrix'))}</p></aside></div></div>`;
  };

  /* Escape closes an open point list and puts the focus back on its row; an open info popover takes the key first */
  if(typeof document !== 'undefined') document.addEventListener('keydown', ev => {
    const E = window.EKO;
    if(ev.key !== 'Escape' || !E || !E.state || ev.defaultPrevented || !document.querySelector('.dcPt') || document.querySelector('.ipop[aria-expanded="true"]')) return;
    const id = E.state.dcPtOpen; if(!id) return;
    E.set({ dcPtOpen: null });
    setTimeout(() => { const b = document.querySelector('.dcPtUb[data-v="' + id + '"]'); if(b) b.focus(); }, 40);
  });

  window.EKO_DC_PT = { count, equip };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcPtOpen: el => {
      const E = window.EKO, v = el.dataset.v || null;
      E.set({ dcPtOpen: E.state.dcPtOpen === v ? null : v });
      setTimeout(() => { const b = document.querySelector('.dcPtUb[data-v="' + v + '"]'); if(b){ b.focus(); if(E.state.dcPtOpen === v) b.scrollIntoView({ block: 'nearest' }); } }, 40);
    }
  });
})();
