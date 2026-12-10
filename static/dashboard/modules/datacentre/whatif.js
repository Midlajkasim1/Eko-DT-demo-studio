/* Data Centre plug-in: "What if a node is out" on the Power chain page. Take one node out of the power chain (a utility incomer, a
   transfer switch, a UPS, a PDU or a generator set) and work out, from the chain's own links, which halls lose a feed or all supply,
   what the UPS that carries a hall alone is then loaded to, its battery minutes from the discharge table, and the generator margin.
   Every figure is advisory ("Scenario result"): it is shown with neutral marks, never an alarm colour, nothing is written to the
   plant or to E.data, and the page state `dcWi` (the node) is all that is kept. The chain, the ratings and the table are in the
   site data (demo-data.js, `power`); the limits are never in this code. */
(function(){
  'use strict';
  const I = window.EKO_I18N, U = window.EKO_DC_UI;
  if(!I || !U || window.EKO_DC_WI) return;
  const { esc, num, info, iso, word, hhmm } = U;

  const WORDS = [
    ['bar', 'What if {id} is out', 'ماذا لو خرجت {id} من الخدمة'],
    ['exit', 'Exit what if', 'إنهاء ماذا لو'],
    ['close', 'Close the what if', 'إغلاق ماذا لو'],
    ['result', 'Scenario result', 'نتيجة السيناريو'],
    ['head', 'Scenario result · {id} out (assumed), at the present loads · calculated {t}', 'نتيجة السيناريو · خروج {id} (مفترض)، عند الأحمال الحالية · حُسب عند {t}'],
    ['adv', 'Advisory: the engine\'s view of the present load. Nothing is written to the plant.', 'استشاري: رؤية المحرك للحمل الحالي. لا يُكتب شيء إلى المعدات.'],
    ['likely', 'What this calculation gives if these inputs hold. No likelihood is attached.', 'ما تعطيه هذه الحسابات إذا صحت هذه المدخلات. لا يُنسب إليها أي احتمال.'],
    ['lost', 'Loses its supply: {h}', 'تفقد تغذيتها: {h}'],
    ['single', 'Loses redundancy, one feed left: {h}', 'تفقد احتياطيتها، تبقى تغذية واحدة: {h}'],
    ['already', 'Already on one feed now (maintenance window): {h}', 'على تغذية واحدة الآن (نافذة صيانة): {h}'],
    ['none', 'Every hall keeps A and B', 'تحتفظ كل القاعات بالتغذيتين A و B'],
    ['noneMore', 'No hall loses a feed it has now', 'لا تفقد أي قاعة تغذية لديها الآن'],
    ['gen', 'Generators: {s}, {h} kW above the present facility load', 'المولدات: {s}، {h} ك.و فوق حمل المنشأة الحالي'],
    ['util', 'Utility lost: {n} sets start and pick up in about {s} s; UPS ride through on battery, shortest {u} at {m} min; the mechanical board ({k} kW) waits for the generators',
      'فقد الشبكة: تبدأ {n} مجموعة وتتسلم خلال نحو {s} ثانية؛ تعبر UPS على البطارية، الأقصر {u} عند {m} دقيقة؛ تنتظر اللوحة الميكانيكية ({k} ك.و) المولدات'],
    ['ats', '{u} ride through on battery, then lose feed {f}; the {n} sets cannot reach them through this switch', '{u} تعبر على البطارية ثم تفقد التغذية {f}؛ لا تصل إليها {n} مجموعة عبر هذا المفتاح'],
    ['atsM', 'The mechanical board loses its supply: {k} kW of chillers, pumps and fans; the halls keep their feeds, the cooling stops (assumed)',
      'تفقد لوحة الميكانيك تغذيتها: {k} ك.و من المبردات والمضخات والمراوح؛ تبقى تغذية القاعات ويتوقف التبريد (مفترض)'],
    ['pair', '{u} carries {h} alone: {l} of {c} kW ({p}%), battery est. {m} min (calculated from the maker\'s discharge table)',
      '{u} يحمل {h} وحده: {l} من {c} ك.و ({p}٪)، البطارية التقديرية {m} د (محسوبة من جدول تفريغ الصانع)'],
    ['pair3', '{u} carries {h} alone ({x} has no feed): {l} of {c} kW ({p}%), battery est. {m} min (calculated from the maker\'s discharge table)',
      '{u} يحمل {h} وحده ({x} بلا تغذية): {l} من {c} ك.و ({p}٪)، البطارية التقديرية {m} د (محسوبة من جدول تفريغ الصانع)'],
    ['pairNo', '{u} carries {h} alone: {l} of {c} kW ({p}%)', '{u} يحمل {h} وحده: {l} من {c} ك.و ({p}٪)'],
    ['hall', 'Hall', 'القاعة'],
    ['feeds', 'Feeds', 'التغذيات'],
    ['head2', 'Power headroom', 'هامش الطاقة'],
    ['dual', 'A and B feeds', 'التغذيتان A و B'],
    ['one', 'On feed {f}', 'على التغذية {f}'],
    ['noFeed', 'No feed', 'بلا تغذية'],
    ['noSupply', 'no supply', 'بلا تغذية'],
    ['and', ' and ', ' و'],
    ['tGen', '{s} with {r} of {t} sets ready', '{s} مع {r} من {t} مجموعة جاهزة'],
    ['tUps', 'A and B feeds available', 'التغذيتان A و B متاحتان'],
    ['tUpsLost', 'Feed {f} lost: {u}', 'فُقدت التغذية {f}: {u}'],
    ['tUpsOut', '{u} out; {p} carries its halls alone', '{u} خارج الخدمة؛ {p} يحمل قاعاته وحده'],
    ['tHalls', 'Every hall on A and B', 'كل القاعات على التغذيتين A و B'],
    ['tHallOne', '{h} on feed {f}', '{h} على التغذية {f}'],
    ['tHallLost', '{h}: no supply', '{h}: بلا تغذية'],
    ['go', 'What if {id} is out', 'ماذا لو خرجت {id} من الخدمة'],
    ['goCap', 'What if racks are added: Capacity', 'ماذا لو أضيفت خزائن: السعة'],
    ['in', 'in what if', 'ضمن ماذا لو'],
    ['link', 'What if', 'ماذا لو'],
    ['linkCap', 'Capacity what if', 'ماذا لو للسعة']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.wi.' + k] = en; I.ar['dc.wi.' + k] = ar; });
  const w = (E, k, v) => U.t(E, 'dc.wi.' + k, v);

  const dcOf = E => E.data && E.data.dataCentre;
  const nodeOf = (E, id) => ((dcOf(E) || {}).power || { nodes: [] }).nodes.find(n => n.id === id);
  const genOf = (E, id) => ((dcOf(E) || {}).power || { gens: { units: [] } }).gens.units.find(u => u.id === id);
  const known = (E, id) => !!(id && (nodeOf(E, id) || genOf(E, id)) && (nodeOf(E, id) || {}).kind !== 'hall');
  const outOf = E => { const id = E.state && E.state.dcWi; return known(E, id) ? id : null; };
  const on = E => !!outOf(E);

  /* which nodes carry power with `out` taken away: from the utility through the links that are not off; with the utility out, from the
     generators through the standby links too. A link that is off (a window) never carries. */
  function live(E, out){
    const P0 = dcOf(E).power, util = out !== 'UTIL-01', seen = new Set(), stack = [];
    const add = id => { if(id !== out && !seen.has(id)){ seen.add(id); stack.push(id); } };
    add(util ? 'UTIL-01' : 'GEN');
    while(stack.length){ const a = stack.pop(); P0.links.forEach(([f, t, s]) => { if(f === a && s !== 'off' && (s !== 'standby' || !util)) add(t); }); }
    return seen;
  }
  /* each hall's feeds: the letters whose PDU carries power and joins the hall */
  function hallsOf(E, seen){
    const dc = dcOf(E), P0 = dc.power;
    return dc.halls.map(h => {
      const feeds = ['A', 'B'].filter(f => P0.nodes.some(n => n.type === 'pdu' && n.hall === h.id && n.feed === f && seen.has(n.id)) && seen.has('hall:' + h.id));
      return { id: h.id, h, feeds, lost: !feeds.length, dual: feeds.length > 1 };
    });
  }
  const hallName = (E, h) => word(E, h);
  const join = (E, list) => list.join(E.lang === 'ar' ? '، ' : ', ');
  const andJoin = (E, list) => list.length > 1 ? join(E, list.slice(0, -1)) + w(E, 'and') + list[list.length - 1] : list[0] || '';
  const feedText = (E, r) => r.lost ? w(E, 'noFeed') : r.dual ? w(E, 'dual') : w(E, 'one', { f: r.feeds.join('') });

  /* the battery minutes at a load per string, between the table's two nearest rows, times the test health */
  function minutes(B, kwPerString){
    const T = B.table; let m;
    if(kwPerString <= T[0][0]) m = T[0][1];
    else if(kwPerString >= T[T.length - 1][0]) m = T[T.length - 1][1];
    else { const i = T.findIndex(r => r[0] >= kwPerString), a = T[i - 1], b = T[i]; m = a[1] + (b[1] - a[1]) * (kwPerString - a[0]) / (b[0] - a[0]); }
    return m * B.health;
  }
  /* the PDUs' load of a hall: what the hall draws from the chain */
  const hallKw = (P0, id) => P0.nodes.filter(n => n.type === 'pdu' && n.hall === id).reduce((s, n) => s + (n.kw || 0), 0);

  function gensOf(E, out){
    const g = dcOf(E).power.gens, ready = g.ready - (genOf(E, out) ? 1 : 0), need = Math.ceil(g.designKw / g.ratingKw);
    return { ready, total: g.total, extra: ready - need, headKw: ready * g.ratingKw - g.loadKw };
  }
  const nPlus = (E, g) => g.extra >= 0 ? 'N+' + g.extra : 'N-' + (-g.extra);

  /* the scenario for one node: everything the card, the tiles and the drawing show */
  function scenario(E, out){
    const dc = dcOf(E), P0 = dc.power, seen = live(E, out), now = live(E, null);
    const R = hallsOf(E, seen), R0 = hallsOf(E, now), gn = gensOf(E, out), lines = [];
    const lost = R.filter(h => h.lost), single = R.filter(h => !h.lost && !h.dual);
    const was = h => { const r = R0.find(q => q.id === h.id); return r && !r.dual; };
    const newly = single.filter(h => !was(h)), already = single.filter(was);
    const hn = h => hallName(E, h.h), withF = h => hn(h) + ' (' + h.feeds.join('') + ')';
    if(lost.length) lines.push(w(E, 'lost', { h: join(E, lost.map(hn)) }));
    if(newly.length) lines.push(w(E, 'single', { h: join(E, newly.map(withF)) }));
    if(already.length) lines.push(w(E, 'already', { h: join(E, already.map(withF)) }));
    if(!lost.length && !newly.length) lines.push(w(E, already.length ? 'noneMore' : 'none'));
    const mech = P0.nodes.find(n => n.kind === 'board'), mechKw = mech ? mech.kw : 0;
    const upsNodes = P0.nodes.filter(n => n.type === 'ups');
    if(out === 'UTIL-01'){
      const ev = (P0.events || [])[0], st = ev && ev.steps, a = st && st.find(s => s.key === 'lost'), b = st && st.find(s => s.key === 'transfer');
      const short = upsNodes.filter(n => seen.has(n.id) && n.batteryMin != null).slice().sort((x, y) => x.batteryMin - y.batteryMin)[0];
      if(short) lines.push(w(E, 'util', { n: gn.ready, s: a && b ? b.at - a.at : '', u: short.id, m: num(short.batteryMin), k: num(mechKw) }));
    }
    if(/^ATS-[AB]$/.test(out)){
      const f = out.slice(-1), U2 = upsNodes.filter(n => n.feed === f);
      if(U2.length) lines.push(w(E, 'ats', { u: U2.map(n => n.id).join(w(E, 'and')), f, n: gn.ready }));
    }
    if(out === 'ATS-M') lines.push(w(E, 'atsM', { k: num(mechKw) }));
    if(genOf(E, out)) lines.push(w(E, 'gen', { s: nPlus(E, gn), h: num(gn.headKw) }));
    /* a UPS out: its pair on the other feed carries the halls alone */
    const uo = upsNodes.find(n => n.id === out);
    if(uo){
      const B = P0.battery, cap = P0.upsCapKw;
      upsNodes.filter(n => n.id !== out && n.id[4] === uo.id[4] && seen.has(n.id)).forEach(n => {
        const rooms = R.filter(h => h.id[1] === n.id[4]), carried = rooms.filter(h => !h.lost), none = rooms.filter(h => h.lost);
        const kw = carried.reduce((s, h) => s + hallKw(P0, h.id), 0), pct = Math.round(kw / cap * 100), inS = n.strings ? n.strings[0] : B.strings;
        const m = B ? Math.floor(minutes(B, kw / inS)) : null;   /* whole minutes, rounded down: never more battery than the table gives */
        const v = { u: n.id, h: andJoin(E, carried.map(hn)), x: andJoin(E, none.map(hn)), l: num(kw), c: num(cap), p: pct, m: m == null ? '' : num(m) };
        lines.push(w(E, m == null ? 'pairNo' : none.length ? 'pair3' : 'pair', v));
      });
    }
    const rows = R.map(r => ({ id: r.id, name: hn(r), feeds: feedText(E, r), head: r.lost ? w(E, 'noFeed') : num(r.h.powerHeadKw) + ' ' + E.t('dc.u.kW'), lost: r.lost }));
    const dead = new Set(), marks = {};
    P0.nodes.forEach(n => { if(n.id === out) marks[n.id] = 'out'; else if(now.has(n.id) && !seen.has(n.id)) marks[n.id] = 'lost'; });
    R.forEach(r => { if(r.lost) marks['hall:' + r.id] = 'lost'; else if(!r.dual && !was(r)) marks['hall:' + r.id] = 'single'; });
    P0.links.forEach(([f, t]) => { if(marks[f] === 'out' || marks[f] === 'lost' || marks[t] === 'out' || marks[t] === 'lost') dead.add(f + '>' + t); });
    return { out, lines, rows, marks, dead, halls: R, gn, seen, R0 };
  }

  /* one line under a tile in the what if: the group's state after the loss, in words */
  function tileText(E, key){
    const S = scenario(E, outOf(E)); if(!S) return null;
    if(key === 'generators') return w(E, 'tGen', { s: nPlus(E, S.gn), r: S.gn.ready, t: S.gn.total });
    if(key === 'ups'){
      const P0 = dcOf(E).power, ups = P0.nodes.filter(n => n.type === 'ups'), outU = ups.find(n => n.id === S.out);
      const gone = ups.filter(n => !S.seen.has(n.id));
      if(outU) return w(E, 'tUpsOut', { u: outU.id, p: ups.filter(n => n.id !== outU.id && n.id[4] === outU.id[4] && S.seen.has(n.id)).map(n => n.id).join(w(E, 'and')) });
      if(gone.length) return w(E, 'tUpsLost', { f: [...new Set(gone.map(n => n.feed))].join(''), u: gone.map(n => n.id).join(', ') });
      return w(E, 'tUps');
    }
    if(key === 'halls'){
      const bad = S.halls.filter(h => h.lost || !h.dual); if(!bad.length) return w(E, 'tHalls');
      return join(E, bad.map(h => h.lost ? w(E, 'tHallLost', { h: hallName(E, h.h) }) : w(E, 'tHallOne', { h: hallName(E, h.h), f: h.feeds.join('') })));
    }
    return null;
  }
  /* the node a tile offers a what if on: a generator set, the UPS with the least battery, the PDU of a hall on one feed */
  function target(E, key){
    const P0 = dcOf(E).power;
    if(key === 'generators') return (P0.gens.units[0] || {}).id;
    if(key === 'ups'){ const u = P0.nodes.filter(n => n.type === 'ups' && n.batteryMin != null).sort((a, b) => a.batteryMin - b.batteryMin)[0]; return u && u.id; }
    if(key === 'halls'){ const R = hallsOf(E, live(E, null)), h = R.find(r => !r.lost && !r.dual) || R[0], p = h && P0.nodes.find(n => n.type === 'pdu' && n.hall === h.id && n.feed === (h.feeds[0] || 'A')); return p && p.id; }
    return null;
  }
  const tileGo = (E, key) => {
    /* a short link in the tile's header, as the demo has it; the full sentence stays as its name and tip */
    if(key === 'chillers') return U.subOn('capacity') ? `<button type="button" class="dcTileGo dcWiGo" data-act="dcWiCap" title="${esc(w(E, 'goCap'))}" aria-label="${esc(w(E, 'goCap'))}">${esc(w(E, 'linkCap'))}</button>` : '';
    const id = target(E, key);
    return id ? `<button type="button" class="dcTileGo dcWiGo" data-act="dcWi" data-v="${esc(id)}" title="${esc(w(E, 'go', { id }))}" aria-label="${esc(w(E, 'go', { id }))}">${esc(w(E, 'link'))}</button>` : '';
  };

  /* the mode bar and the card */
  const bar = E => `<div class="dcWiBar" role="status" data-wi="on"><span>${esc(w(E, 'bar', { id: iso(E, outOf(E)) }))}</span>${info(E, [w(E, 'adv'), w(E, 'likely')], 'dc-wi-bar')}`
    + `<button type="button" class="btnG btnSm dcWiX" data-act="dcWiX">${esc(w(E, 'exit'))}</button></div>`;
  function card(E){
    const out = outOf(E); if(!out) return '';
    const dc = dcOf(E), P0 = dc.power, S = scenario(E, out), n = nodeOf(E, out), type = n ? n.type : 'gen';
    const about = (P0.about || {})[type], hall = n && n.hall ? dc.halls.find(h => h.id === n.hall) : null;
    const what = about ? word(E, about).replace('{f}', (n && n.feed) || '').replace('{hall}', hall ? hallName(E, hall) : '') : '';
    return `<aside class="dcNc alcard dcWiCard" data-card="wi" aria-label="${esc(w(E, 'result'))}"><div class="dcNcH"><span class="alcardt">${esc(w(E, 'result'))}</span>${info(E, [w(E, 'likely')], 'dc-wi-card')}`
      + `<button type="button" class="dcNcX" data-act="dcWiX" aria-label="${esc(w(E, 'close'))}">×</button></div>`
      + `<p class="dcNcWho"><b class="dcMono" dir="ltr">${esc(out)}</b> <span>${esc(what)}</span></p><p class="dcMeta">${esc(w(E, 'head', { id: iso(E, out), t: iso(E, hhmm(E.nowMs())) }))}</p>`
      + S.lines.map(l => `<p class="dcNcLine dcWiL"><span class="dcWiDot" aria-hidden="true"></span><span>${esc(l)}</span></p>`).join('')
      + `<div class="dcCpWrap"><table class="dcCpT"><thead><tr><th scope="col">${esc(w(E, 'hall'))}</th><th scope="col">${esc(w(E, 'feeds'))}</th><th scope="col">${esc(w(E, 'head2'))}</th></tr></thead><tbody>`
      + S.rows.map(r => `<tr data-hall="${esc(r.id)}"><th scope="row">${esc(r.name)}</th><td>${esc(r.feeds)}</td><td>${esc(r.head)}</td></tr>`).join('') + `</tbody></table></div>`
      + `<p class="dcMeta">${esc(w(E, 'adv'))}</p></aside>`;
  }
  /* what the drawing marks: the node out, what loses power behind it, a hall with no or one feed */
  const marks = E => { const o = outOf(E); if(!o) return null; const S = scenario(E, o); return { node: S.marks, dead: S.dead }; };
  const hallLost = (E, hallId) => { const o = outOf(E); if(!o) return false; const r = scenario(E, o).halls.find(h => h.id === hallId); return !!(r && r.lost); };

  if(typeof document !== 'undefined'){
    document.addEventListener('keydown', ev => {
      const E = window.EKO;
      if(ev.key !== 'Escape' || !E || !E.state || !E.state.dcWi || ev.defaultPrevented || !document.querySelector('.dcPower') || document.querySelector('.ipop[aria-expanded="true"]')) return;
      ev.preventDefault(); E.set({ dcWi: null });
    });
  }

  window.EKO_DC_WI = { on, outOf, scenario, tileText, tileGo, target, bar, card, marks, hallLost, minutes, known };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    /* the node card's button and a tile's link: the power chain tab shows it; a node card or a hall card gives way */
    dcWi: el => { const E = window.EKO; if(!known(E, el.dataset.v)) return; E.set({ dcWi: el.dataset.v, dcNd: null, dcHc: null, dcPcTab: E.state.dcPcTab === 'events' ? 'chain' : E.state.dcPcTab });
      setTimeout(() => { const b = document.querySelector('.dcWiX'); if(b) b.focus(); }, 60); },
    dcWiX: () => { const E = window.EKO; E.set({ dcWi: null }); setTimeout(() => { const b = document.querySelector('.dcWiGo'); if(b) b.focus(); }, 60); },
    dcWiCap: () => { const E = window.EKO; E.set({ dcCpTab: 'wi', dcCpMax: false }); E.go('dc-capacity', 'datacentre', 'capacity'); }
  });
})();
