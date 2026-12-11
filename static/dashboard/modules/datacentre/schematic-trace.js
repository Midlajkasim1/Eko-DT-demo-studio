/* Data Centre plug-in: the Schematic's trace. What depends on a chosen item, or what it depends on, walked over the
   dependency map one system at a time, the banner that says so, and what to check along the way. Loaded after
   schematic-panel.js, which holds the map. */
(function(){
  'use strict';
  const I = window.EKO_I18N, SC = window.EKO_DC_SC, U = window.EKO_DC_UI;
  if(!I || !SC || !SC.map || !U || SC.trace) return;
  const { esc, hallName } = U;
  const { w, mark } = SC;
  const { nameOf, rowOf, hallOf, idsOf, links, offOf } = SC.map;

  const WORDS = [
    ['trBanD', '{a}: what depends on it', '{a}: ما يعتمد على هذا'],
    ['trBanU', '{a}: what it depends on', '{a}: ما يعتمد عليه هذا'],
    ['trSys.power', 'power', 'الكهرباء'],
    ['trSys.cool', 'cooling', 'التبريد'],
    ['trSys.both', 'power and cooling', 'الكهرباء والتبريد'],
    ['trN', '{n} items', '{n} عناصر'],
    ['trN1', '1 item', 'عنصر واحد'],
    ['trAss', '{n} assumed', '{n} مفترضة'],
    ['trOff', '{n} off now', '{n} متوقفة الآن'],
    ['clear', 'Clear trace', 'مسح التتبع'],
    ['check', 'What to check', 'ما يجب فحصه'],
    ['chkNone', 'Nothing upstream or downstream is in alarm now.', 'لا شيء في الأعلى أو الأسفل عليه إنذار الآن.'],
    ['chkUp', 'Upstream, {s}:', 'في الأعلى، {s}:'],
    ['chkDown', 'Downstream in alarm, {s}:', 'في الأسفل وعليه إنذار، {s}:'],
    ['chain', 'Possible chain', 'سلسلة محتملة'],
    ['chainNote', 'A sequence from the dependency map and the event times, not a finding of cause.', 'تسلسل من خريطة الاعتماد وأوقات الأحداث، وليس نتيجة عن السبب.']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.sc.' + k] = en; I.ar['dc.sc.' + k] = ar; });

  const SYSTEMS = ['power', 'cool'];
  const hallOfSa = (F, id) => Object.keys(F.sc.supply).find(h => F.sc.supply[h] === id) || '';
  /* the links a walk takes. A supply air point is reached through its hall, not by a link of its own */
  const walkLinks = F => links(F).filter(l => !l.upOnly);

  function inMap(F, id){
    if(!id) return false;
    if(rowOf(F, id) || hallOf(id) || hallOfSa(F, id)) return true;
    return walkLinks(F).some(l => l.from === id || l.to === id);
  }
  /* a walk never changes system on the way. A hall or a row takes both; a supply air point is cooling; anything else
     takes the systems of the links that leave it in that direction */
  function systemsOf(F, id, dir){
    if(rowOf(F, id)) return dir === 'down' ? [] : SYSTEMS;
    if(hallOf(id)) return SYSTEMS;
    if(hallOfSa(F, id)) return ['cool'];
    const own = walkLinks(F).filter(l => (dir === 'down' ? l.from : l.to) === id);
    return SYSTEMS.filter(s => own.some(l => l.dom === s));
  }
  /* what depends on an item (down), or what it depends on (up): the marks and links on the way. Each mark is reached
     once, by its first link */
  function trace(F, id, dir){
    if(!inMap(F, id)) return null;
    const L = walkLinks(F), row = rowOf(F, id), base = row ? 'hall:' + row.hall : id, sa = hallOfSa(F, id);
    const start = sa ? 'hall:' + sa : base;
    const nodes = new Set([base, id]), edges = new Set(), taken = [], cooled = new Set(), walks = {};
    const systems = systemsOf(F, id, dir);
    systems.forEach(sys => {
      const seen = new Set(), halls = new Set(hallOf(start) ? [hallOf(start)] : []), queue = [start];
      if(dir === 'up' && sa) seen.add(start);
      while(queue.length){
        const at = queue.shift();
        L.forEach(l => {
          if(l.dom !== sys || (dir === 'down' ? l.from : l.to) !== at) return;
          const next = dir === 'down' ? l.to : l.from;
          if(seen.has(next)) return;
          seen.add(next); queue.push(next);
          if(!edges.has(l.from + '>' + l.to)){ edges.add(l.from + '>' + l.to); taken.push(l); }
          if(hallOf(next)) halls.add(hallOf(next));
        });
      }
      seen.forEach(n => nodes.add(n));
      /* the supply air point of each hall on the way is on the racks' cooling path */
      if(sys === 'cool') halls.forEach(h => { cooled.add(h); nodes.add(F.sc.supply[h]); });
      walks[sys] = { nodes: seen, halls };
    });
    return { id, dir, systems, nodes, edges, cooled, walks,
      items: [...nodes].filter(n => n !== id && n !== base),
      assumed: taken.filter(l => l.asm).length, off: taken.filter(l => offOf(F, l)).length };
  }

  /* ------------------------------------------------------------ what to check */
  /* the system an alarm belongs to; a rack that stopped reporting belongs to neither */
  const systemOfAlarm = (F, a) => a.fam === 'power' || a.fam === 'cool' ? a.fam : a.inletLimitC ? 'cool' : (F.sc.marks[a.asset] || {}).stripPct ? 'power' : '';
  /* the alarms upstream and downstream of an item, by system, whichever way the trace on screen runs. The item's own
     alarms are left out; the racks of one row count once */
  function checks(F, id){
    const own = new Set(idsOf(F, id).concat(id)), out = [];
    ['up', 'down'].forEach(dir => {
      const T = trace(F, id, dir);
      if(!T) return;
      T.systems.forEach(sys => {
        const walk = T.walks[sys], ids = new Set();
        walk.nodes.forEach(n => { if(!hallOf(n)) idsOf(F, n).forEach(q => ids.add(q)); });
        walk.halls.forEach(h => (dir === 'down' ? idsOf(F, 'hall:' + h) : sys === 'cool' ? [F.sc.supply[h]] : []).forEach(q => ids.add(q)));
        const keys = new Set(), list = [];
        F.of([...ids].filter(q => !own.has(q))).filter(a => a.sev && systemOfAlarm(F, a) === sys).forEach(a => {
          const row = F.rowOfRack(a.asset), key = row ? row.key : a.asset;
          if(keys.has(key)) return;
          keys.add(key); list.push({ key, sev: a.sev });
        });
        if(list.length) out.push({ dir, sys, list });
      });
    });
    return out;
  }
  function checkList(E, F, id){
    const groups = checks(F, id), head = `<h4>${esc(w(E, 'check'))}</h4>`;
    if(!groups.length) return head + `<p class="dcNone">${esc(w(E, 'chkNone'))}</p>`;
    const chip = q => `<button type="button" class="dcScChk" data-act="dcScSel" data-v="${esc(q.key)}"><span class="dcScPill" data-p="${q.sev}"><svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">${mark(q.sev, 0, 0)}</svg>${esc(w(E, 'p.' + q.sev))}</span><bdi${rowOf(F, q.key) ? '' : ' class="dcMono"'}>${esc(nameOf(E, F, q.key))}</bdi></button>`;
    const group = g => `<p class="dcScChkL">${esc(w(E, g.dir === 'up' ? 'chkUp' : 'chkDown', { s: w(E, 'trSys.' + g.sys) }))}</p><div class="dcScChks" data-g="${g.dir}-${g.sys}">${g.list.map(chip).join('')}</div>`;
    const up = groups.filter(g => g.dir === 'up'), down = groups.filter(g => g.dir === 'down');
    return head + (up.length ? `<p class="dcScPc">${esc(w(E, 'chain'))}</p><p class="dcScPcN">${esc(w(E, 'chainNote'))}</p>${up.map(group).join('')}` : '') + down.map(group).join('');
  }

  /* --------------------------------------------------------------- the banner */
  /* a row's name with its hall said short, so the line stays whole */
  const shortHall = (E, h) => hallName(E, h).replace(/^Data /, '').replace('قاعة البيانات', 'القاعة');
  function banner(E, F, T){
    const row = rowOf(F, T.id), sep = E.lang === 'ar' ? '، ' : ', ';
    const who = row ? w(E, 'rowHall', { r: row.row, h: shortHall(E, row.hall) }) : nameOf(E, F, T.id);
    const sys = T.systems.length > 1 ? 'both' : T.systems[0] || 'power';
    const parts = [w(E, 'trSys.' + sys), T.items.length === 1 ? w(E, 'trN1') : w(E, 'trN', { n: T.items.length })];
    if(T.assumed) parts.push(w(E, 'trAss', { n: T.assumed }));
    if(T.off) parts.push(w(E, 'trOff', { n: T.off }));
    const head = w(E, T.dir === 'down' ? 'trBanD' : 'trBanU', { a: '⁨' + who + '⁩' }), rest = sep + parts.join(sep);
    return `<div class="dcScBan" role="status" aria-live="polite" title="${esc(head + rest)}"><b>${esc(head)}</b><span>${esc(rest)}</span><button type="button" class="btnG btnSm" data-act="dcScTr" data-v="">${esc(w(E, 'clear'))}</button></div>`;
  }

  Object.assign(SC, { trace, inMap, checks, checkList, banner,
    /* whether the drawing holds an item, for the other pages' way in */
    drawn: (E, id) => { const dc = E.data.dataCentre; return !!(dc && dc.schematic && dc.power && dc.thermal) && ((F) => inMap(F, id) || id.startsWith(F.sc.fans.prefix))(SC.facts(E)); },
    traceOn: (E, F) => E.state.dcScSel && E.state.dcScTr ? trace(F, E.state.dcScSel, E.state.dcScTr) : null });
})();
