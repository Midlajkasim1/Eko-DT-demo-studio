/* ============================================================================
   ASK EKO (D132) — the one AI surface: a docked conversation panel, opened
   from the Ask EKO bar and from every sparkle in the product.
   THE LAW (shared with reports, narrate.js): the platform computes every
   figure and passes them as structured context; the model narrates. A
   number the platform did not supply rejects the turn; one regeneration,
   then the computed figures with a note, and the rejection is logged.
   One panel, many doors: a sparkle sets the CONTEXT CHIP (the widget's
   metric, timeframe, filters) and its suggestions; removing the chip widens
   the scope back to the site. The thread survives navigation and closing.
   Persistence (prototype): localStorage `eko-ai-conv-v1` (conversations)
   and `eko-ai-feedback-v1` (thumbs + notes); production sends both to a
   store (handoff/ask-eko.md).
   ============================================================================ */
window.EKO_AI = (function(){
  'use strict';
  let E = null;
  const LS = 'eko-ai-conv-v1', LSF = 'eko-ai-feedback-v1', MAX_CONV = 10;
  const C = () => window.EKO_C, R = () => window.EKO_R, RN = () => window.EKO_RN, LLM = () => window.EKO_LLM, RX = () => window.EKO_RX, CHAT = () => window.EKO_CHAT;
  const esc = s => C().esc(s);
  const icon = (n, s) => C().icon(n, s);
  const t = (k, v) => E.t(k, v);
  const tOr = (k, fb, v) => { const s = E.t(k, v); return s !== k ? s : fb; };   /* a translation, or fb when the key does not exist */
  const hhmm = d => { d = d instanceof Date ? d : new Date(d); return isNaN(d) ? '' : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const dateLbl = iso => { try{ return new Date(iso).toLocaleDateString(E.lang === 'ar' ? 'ar-AE' : 'en-GB', { day:'numeric', month:'short' }); }catch(e){ return ''; } };
  const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* --------------------------------- state --------------------------------- */
  const S = { open:false, ctx:null, ctxFresh:false, hist:false, menu:false, streaming:null, fbOpen:null, lastCopy:null, lastExport:null, log:[], unread:false, route:null,
    draft:'',          /* the question being typed: the panel is rebuilt by every render, so the input's text lives here */
    caret:null,        /* the input's selection when a render found it focused, put back by after() */
    stick:true, top:0  /* the message list: following the newest turn, or the position the reader left it at */ };
  const nearBottom = box => box.scrollHeight - box.scrollTop - box.clientHeight <= 24;
  let store = null;
  function load(){ if(store) return store; try{ store = JSON.parse(localStorage.getItem(LS) || 'null'); }catch(e){ store = null; } if(!store || !Array.isArray(store.convs)) store = { convs:[], cur:null }; return store; }
  function save(){ try{ localStorage.setItem(LS, JSON.stringify(store)); }catch(e){} }
  function convs(){ return load().convs; }
  function cur(){ const s = load(); return s.convs.find(c => c.id === s.cur) || null; }
  function ensureConv(){ let c = cur(); if(!c){ c = { id: uid(), title:'', at: new Date().toISOString(), updated: new Date().toISOString(), turns:[] }; load().convs.unshift(c); load().cur = c.id; trim(); save(); } return c; }
  function trim(){ const s = load(); if(s.convs.length > MAX_CONV) s.convs.length = MAX_CONV; }
  function feedbackStore(){ try{ return JSON.parse(localStorage.getItem(LSF) || '[]') || []; }catch(e){ return []; } }

  /* ------------------------------- the engine ------------------------------ */
  /* topics: what a question is about → which computed metrics answer it */
  const TOPICS = [
    { id:'alarms',  re:/alarm|fault|equipment|in alarm|what is wrong|تنبيه|عطل|أعطال|معدات/i, metrics:['alarms.open','alarms.critical','alarms.high','alarms.medium','alarms.acked','alarms.oldestH'], evidence:'alarms', actions:'alarm' },
    { id:'stale',   re:/not reporting|stale|units|reporting|لا تُبلّغ|قديم|وحدات/i, metrics:['assets.stale','assets.inAlarm','alarms.open'], evidence:'alarms', actions:'stale' },
    { id:'waste',   re:/wast|avoidable|saving|هدر|توفير|تبذير/i, metrics:['derived.wasteAedMtd','derived.avoidableAedMo','energy.mtdKwh','derived.energyCostMtdAed'], evidence:'load' },
    { id:'water',   re:/water|autonomy|مياه|ماء|استقلالية/i, metrics:['metrics.waterTodayM3','derived.waterAutonomyDays','water.meterUptimePct'] },
    { id:'gas',     re:/\bgas\b|غاز/i, metrics:['metrics.gasTodayM3','derived.gasCostMtdAed'] },
    { id:'peak',    re:/peak|demand|contract|power factor|ذروة|طلب|معامل القدرة/i, metrics:['metrics.peakTodayMw','power.contractedKw','metrics.loadNowMw','metrics.pfNow'], evidence:'load' },
    { id:'compare', re:/compare|last week|previous|last month|versus|مقارنة|الأسبوع الماضي|الشهر الماضي/i, metrics:['energy.mtdKwh','power.prevMonthKwh','derived.energyCostMtdAed','derived.energyCostPrevMonthAed'], evidence:'load' },
    { id:'comfort', re:/comfort|iaq|air quality|راحة|جودة الهواء/i, metrics:['metrics.comfortIndex','metrics.iaq'] },
    { id:'energy',  re:/energy|spike|load|consumption|kwh|afternoon|baseline|cost|طاقة|حمل|استهلاك|تكلفة|خط الأساس|الظهيرة/i, metrics:['metrics.energyTodayMwh','energy.currentKw','energy.baselineKw','energy.performancePct','derived.energyCostTodayAed'], evidence:'load' }
  ];
  const GENERIC = { id:'generic', metrics:['metrics.energyTodayMwh','alarms.open','wo.open','derived.energyCostTodayAed'] };
  function topicOf(q, ctx){
    if(ctx && ctx.topic) return TOPICS.find(x => x.id === ctx.topic) || GENERIC;
    return TOPICS.find(x => x.re.test(q)) || GENERIC;
  }
  /* card titles are upper-case labels; an answer speaks in sentences */
  const LABELS = { 'metrics.energyTodayMwh':'ai.lbl.energyToday', 'metrics.waterTodayM3':'ai.lbl.waterToday', 'metrics.gasTodayM3':'ai.lbl.gasToday', 'metrics.comfortIndex':'ai.lbl.comfortIdx', 'metrics.iaq':'ai.lbl.iaq', 'metrics.peakTodayMw':'ai.lbl.peakToday', 'energy.currentKw':'ai.lbl.currentKw', 'energy.mtdKwh':'ai.lbl.mtdKwh', 'power.prevMonthKwh':'ai.lbl.prevMonthKwh' };
  /* a figure the platform computed, in the report engine's shape */
  function figure(id){
    const FIG = R().FIG; if(!FIG || !FIG[id]) return null;
    let per = null; try{ per = R().period(E, 'today'); }catch(e){ per = { kind:'today' }; }
    let r = null; try{ r = FIG[id](E, per, {}); }catch(e){ return null; }
    if(!r || r.value == null || isNaN(r.value)) return null;
    const dq = R().dataQuality(E), flagged = (r.sources || []).some(s => dq.some(d => d.sourceId === s));
    return Object.assign({ id, fmt: R().fmt(r.value, r.d), flagged, label: t(LABELS[id] || r.labelKey) }, r);
  }
  function figuresFor(topic, ctx){
    const ids = (ctx && ctx.metrics && ctx.metrics.length ? ctx.metrics : topic.metrics);
    return ids.map(figure).filter(Boolean);
  }
  /* the mandatory sources line: points · window · bases (+ data-as-of when stale) */
  function sourcesOf(figs){
    const lang = E.lang;
    const points = [...new Set(figs.flatMap(f => f.sources || []))].map(s => R().sourceLabel(E, s, lang));
    const wins = [...new Set(figs.map(f => (f.basis && f.basis.windowKey) ? t(f.basis.windowKey, f.basis.windowParams || {}) : ''))].filter(Boolean);
    const bases = [];
    figs.forEach(f => { const b = f.basis || {};
      if(b.averagingKey) bases.push(t(b.averagingKey));
      if(b.tariff) bases.push(t('rpB.tariff', { id:b.tariff.id, v:b.tariff.version || '', rate:R().fmt(b.tariff.rate, 2), unit:b.tariff.unit }) + (b.tariff.provisional ? ' ' + t('rpB.prov') : '') + ' ' + t('ai.setInAdmin'));
      if(b.emission) bases.push(t('rpB.emission', { id:b.emission.id, f:R().fmt(b.emission.factor, 2), unit:b.emission.unit }) + (b.emission.provisional ? ' ' + t('rpB.prov') : ''));
      if(b.formulaKey) bases.push(t(b.formulaKey)); });
    const parts = points.concat(wins, [...new Set(bases)]);
    const F = window.EKO_PWA && window.EKO_PWA.feed ? window.EKO_PWA.feed() : null;
    if(E.state.stale) parts.push(t('ai.staleNote', { t: E.state.offlineSince || E.state.degradedSince || (F && F.ts ? hhmm(F.ts) : '') }));
    if(figs.some(f => f.flagged)) parts.push(t('rpB.flagged'));
    return { text: t('ai.sources', { list: parts.join(' · ') }), window: wins[0] || '', stale: !!E.state.stale };
  }
  function alarmRows(){ return E.data.alarms.slice().sort((a, b) => ({ critical:0, high:1, medium:2 }[a.sev] - { critical:0, high:1, medium:2 }[b.sev])).slice(0, 4).map(a => ({ id:a.id, asset:a.asset, sev:a.sev, what:E.alarmLines(a, false).main, tech:E.alarmLines(a, false).sub, age:E.hhmmAgo ? E.hhmmAgo(a.ageH) : '' })); }
  function evidenceOf(topic){
    if(topic.evidence === 'alarms') return { kind:'alarms', rows: alarmRows() };
    if(topic.evidence === 'load'){ const b = (((E.data.power || {}).bva || {}).ranges || {}).today; if(b && b.actual) return { kind:'load', actual:b.actual.slice(), baseline:(b.baseline || []).slice(), labels:(b.labels || []).slice(), unit:b.unit || 'kWh' }; }
    return null;
  }
  function actionsOf(topic, ev){
    if(topic.actions !== 'alarm' && topic.actions !== 'stale') return [];
    const worst = ev && ev.rows && ev.rows[0]; if(!worst) return [];
    return [{ act:'locate', asset:worst.asset, key:'locate3d' }, { act:'openAsset', asset:worst.asset, key:'details' }, { act:'cwo', asset:worst.asset, key:'cwo' }];
  }
  function computedText(figs){ return figs.map(f => t('ai.figSent', { label:f.label, value:f.fmt, unit:f.unit ? ' ' + f.unit : '' })).join(' '); }
  function prompt(ctx, attempt){ return [t('rpPrompt.role'), t('rpPrompt.rule'), attempt > 1 ? t('rpPrompt.retry') : '', t('rpPrompt.lang'), 'CONTEXT: ' + JSON.stringify(ctx)].filter(Boolean).join('\n'); }

  /* answer one question: figures → context → narration (guardrail, one retry) → turn */
  async function answer(question, ctxChip, turn){
    const topic = topicOf(question, ctxChip);
    const figs = figuresFor(topic, ctxChip);
    const src = sourcesOf(figs);
    const ev = evidenceOf(topic);
    const site = E.lang === 'ar' ? E.data.nameAr : E.data.nameEn;
    const ctx = { kind:'ask', question, topic:topic.id, site, window:src.window, scope: ctxChip ? ctxChip.label : site,
      figures: figs.map(f => ({ id:f.id, label:f.label, fmt:f.fmt, unit:f.unit, basis:R().basisText(E, f.basis || {}, f.flagged, E.lang) })),
      alarms: ev && ev.kind === 'alarms' ? ev.rows.map(r => ({ asset:r.asset, sev:t('rpSev.' + r.sev), what:r.what, tech:r.tech })) : [] };
    Object.assign(turn.a, { figures: figs.map(f => ({ id:f.id, label:f.label, fmt:f.fmt, unit:f.unit, flagged:f.flagged })), sources: src.text, window: src.window, evidence: ev, actions: actionsOf(topic, ev), topic: topic.id, stale: src.stale });
    const L = LLM();
    if(!L || L.kind === 'none' || !L.adapter){ turn.a.text = computedText(figs); turn.a.status = 'unreachable'; return; }
    let avail = false; try{ avail = await L.available(); }catch(e){ avail = false; }
    if(!avail){ turn.a.text = computedText(figs); turn.a.status = 'unreachable'; return; }
    for(let attempt = 1; attempt <= 2; attempt++){
      let r;
      try{ r = await L.generate(prompt(ctx, attempt), ctx, { lang:E.lang, attempt }); }
      catch(e){ turn.a.status = 'error'; turn.a.error = String(e && e.message || e); return; }
      const bad = RN() ? RN().offending(r.text, ctx) : [];
      if(!bad.length){ turn.a.text = r.text; turn.a.status = attempt > 1 ? 'regenerated' : 'ok'; turn.a.model = r.model; turn.a.rejected = attempt - 1; return; }
      const entry = { t:new Date().toISOString(), conv: load().cur, question, attempt, numbers:bad, model:r.model };
      S.log.push(entry); console.warn('[ask eko] narration rejected (attempt ' + attempt + '): numbers not in context: ' + bad.join(', '));
      try{ R().audit(E, 'ask.narration.rejected', load().cur, { attempt, numbers:bad, model:r.model }); }catch(e){}
    }
    turn.a.text = computedText(figs); turn.a.status = 'fallback'; turn.a.rejected = 2;
    try{ R().audit(E, 'ask.narration.fallback', load().cur, {}); }catch(e){}
  }

  /* ------------------------------- streaming ------------------------------- */
  /* progressive rendering of a finished answer (the mock adapter does not
     stream; a streaming adapter feeds the same reveal); Stop keeps what is on
     screen and says so */
  function stream(turn){
    const full = turn.a.text || ''; const words = full.split(/(\s+)/);
    let i = 0; turn.a.shown = '';
    S.streaming = { turn, timer: setInterval(() => {
      if(!S.streaming || S.streaming.turn !== turn) return;
      i = Math.min(words.length, i + 2); turn.a.shown = words.slice(0, i).join('');   /* a word (plus its space) per tick */
      patchMsgs();
      if(i >= words.length){ clearInterval(S.streaming.timer); S.streaming = null; delete turn.a.shown; if(!S.open) S.unread = true; save(); E.set({}); }   /* D133: finished while closed → the launcher's dot */
    }, 30) };
    E.set({});   /* the input row shows Stop while the answer streams */
  }
  function stop(){
    if(!S.streaming) return; const turn = S.streaming.turn, req = S.streaming.req, timer = S.streaming.timer;
    S.streaming = null;
    if(req) req.abort(); else clearInterval(timer);
    turn.a.text = turn.a.shown || ''; turn.a.stopped = true; delete turn.a.shown;
    if(turn.a.status === 'pending' || turn.a.status === 'streaming'){ turn.a.status = 'ok'; turn.a.at = new Date().toISOString(); }
    save(); E.set({});
  }

  /* ---------------------------- Eko-Chat backend ---------------------------- */
  /* features.ask = "eko-chat" (D-Phase 3): the question goes to POST /api/chat
     (llm/eko-chat.js) and the answer streams back. The backend runs the tools,
     checks every number in the answer and builds the card from the tool
     result; this file only renders what arrives. Every callback first checks
     that its turn is still the streaming one, so a replaced request can never
     write into a newer answer. */
  const useBackend = () => !!(E && E.data && (E.data.features || {}).ask === 'eko-chat' && CHAT());
  let chat = null;
  function askBackend(q, turn){
    if(!chat) chat = CHAT().session();
    Object.assign(turn.a, { backend:true, tools:[], card:null, parts:null, project:'', figures:[], evidence:null, actions:[], sources:'', window:'' });
    turn.a.shown = '';
    const live = () => !!S.streaming && S.streaming.turn === turn;
    const req = chat.send(q, {
      start(d){ if(live()) turn.a.model = d.model || ''; },
      tool(d){
        if(!live()) return;
        const run = d.status !== 'running' && turn.a.tools.find(x => x.tool === d.tool && x.status === 'running');
        if(run) Object.assign(run, d); else turn.a.tools.push(Object.assign({}, d));
        patchMsgs();
      },
      token(d){ if(!live()) return; turn.a.shown += d.text; turn.a.status = 'streaming'; patchMsgs(); },
      done(d){
        if(!live()) return;
        turn.a.text = String(d.answer || ''); turn.a.status = d.grounded === false ? 'ungrounded' : 'ok';
        turn.a.partial = d.partial === true;     /* the backend's deadline passed: what had been read, and nothing more */
        turn.a.card = d.card || null; turn.a.model = d.model || turn.a.model || '';
        turn.a.parts = Array.isArray(d.parts) && d.parts.length ? d.parts : null;     /* several questions: one section each, in the order asked */
        turn.a.project = (d.project && d.project.name) || '';
        turn.a.route = d.route || '';
        turn.a.sources = d.card ? t('ai.srcLive', { project: d.card.project || (d.project && d.project.name) || '', t: hhmm(d.card.as_of) }) : '';
      },
      error(d){ if(!live()) return; turn.a.status = 'error'; turn.a.errCode = d.code || 'error'; }
    });
    S.streaming = { turn, req };
    E.set({});   /* the input row shows Stop */
    req.promise.then(r => {
      if(!live()) return;
      S.streaming = null; delete turn.a.shown; turn.a.at = new Date().toISOString();
      if(r.status !== 'done' && turn.a.status !== 'error'){ turn.a.status = 'error'; turn.a.errCode = r.code || 'stream_interrupted'; }
      if(!S.open) S.unread = true;
      save(); E.set({});
    });
  }

  /* ---------------------------------- ask ---------------------------------- */
  async function ask(question, opts){
    opts = opts || {};
    const q = String(question || '').trim(); if(!q) return;
    S.stick = true;   /* sending is the reader asking to see the answer */
    if(opts.regenerateOf == null && S.route && S.route(q)) return;   /* D133: a report ask is the report engine's */
    S.ctxFresh = false;
    if(S.streaming) stop();
    const c = ensureConv();
    if(!c.title) c.title = q.slice(0, 80);
    const turn = { q:{ text:q, at:new Date().toISOString() }, a:{ text:'', at:null, status:'pending' } };
    if(opts.regenerateOf != null) c.turns.splice(opts.regenerateOf, 1, turn); else c.turns.push(turn);
    c.updated = new Date().toISOString();
    open(); save(); E.set({});
    if(useBackend()){ askBackend(q, turn); return; }
    await answer(q, S.ctx, turn);
    turn.a.at = new Date().toISOString();
    if(turn.a.status === 'error'){ if(!S.open) S.unread = true; save(); E.set({}); return; }
    stream(turn);
  }

  /* ------------------------------- open / close ---------------------------- */
  function open(ctx){
    if(ctx !== undefined){ S.ctx = ctx; S.ctxFresh = !!ctx; }
    S.unread = false;
    if(!S.open){ S.open = true; S.opening = true; S.stick = true; }   /* D132c: a floating pop-up over the page — the page and its panels stay as they are */
    S.hist = false; S.menu = false;
  }
  function close(){ if(!S.open) return; S.open = false; S.hist = false; S.menu = false; S.fbOpen = null; if(S.streaming) stop(); }
  const isOpen = () => S.open;

  /* -------------------------------- context -------------------------------- */
  /* a sparkle's context: what the card measures → topic, metrics, timeframe, filters */
  const CTX_TOPIC = [[/alarm|تنبيه/i, 'alarms'], [/water|مياه/i, 'water'], [/gas|غاز/i, 'gas'], [/waste|opportunit|هدر|فرص/i, 'waste'], [/peak|demand|power factor|ذروة|طلب/i, 'peak'], [/comfort|iaq|راحة|جودة/i, 'comfort'], [/not reporting|stale|لا تُبلّغ/i, 'stale'], [/energy|consumption|load|kwh|طاقة|استهلاك|حمل/i, 'energy']];
  const nice = s => (s && /\s/.test(s) && !/[a-z]/.test(s) && /[A-Z]/.test(s)) ? s.charAt(0) + s.slice(1).toLowerCase() : s;   /* "ENERGY TODAY" → "Energy today"; a code like CH-2 keeps its case */
  function contextFrom(el){
    const raw = el.dataset.aiLabel || '', cap = el.dataset.aiCap || '', label = nice(raw);
    const topic = el.dataset.aiTopic || (CTX_TOPIC.find(([re]) => re.test(raw + ' ' + cap)) || [null, null])[1];
    /* the card's own timeframe and filters, read at the moment of the click */
    const card = el.closest('.pwwidget, .pwtile, .ovk, #modpanel, #assetpanel, .wmaxbox');
    const seg = card ? [...card.querySelectorAll('.seg[data-on="true"]')].map(x => x.textContent.trim()).filter(Boolean) : [];
    const fch = card ? [...card.querySelectorAll('.fchip[data-on="true"], .fchip[aria-pressed="true"]')].map(x => x.textContent.trim()).filter(Boolean) : [];
    const tf = el.dataset.aiWindow || seg[0] || '';
    return { label, cap, topic, window: tf, filters: el.dataset.aiFilters || fch.join(', '), metrics: topic ? (TOPICS.find(x => x.id === topic) || GENERIC).metrics : null };
  }
  function suggestions(){
    if(S.ctx && S.ctx.topic) return [1, 2, 3].map(i => 'ai.sug.' + S.ctx.topic + '.' + i).filter(k => E.t(k) !== k);
    const page = (window.EKO_LAYOUTS[E.state.pageId] || {}).askChips || [];
    const keys = page.map(k => k.startsWith('!') ? k.slice(1) : k);
    return keys.length ? keys : ['chipWaste', 'chipFaults', 'chipSpike'];
  }

  /* ------------------------------- clipboard ------------------------------- */
  function copyText(text){ S.lastCopy = text; try{ if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(() => {}); }catch(e){} }
  function turnText(turn, withSources){ return turn.a.text + (turn.a.card ? '\n' + cardHeadline(turn.a.card) : '') + (withSources && turn.a.sources ? '\n' + turn.a.sources : ''); }
  function cardMd(c){
    if(!c || !c.headline) return [];
    const cols = c.columns || [], cell = (v, k) => cardCell(v, k).replace(/\|/g, '\\|');
    const out = ['**' + cardHeadline(c) + '**', ''];
    if((c.rows || []).length) out.push('| ' + cols.map(k => tOr('ai.card.c.' + k, k)).join(' | ') + ' |', '|' + cols.map(() => '---').join('|') + '|', ...c.rows.map(r => '| ' + cols.map((k, j) => cell(r[j], k)).join(' | ') + ' |'), '');
    if(c.interpreted_as) out.push('_' + cardInterpreted(c) + '_', '');
    return out;
  }
  function convText(c){ return c.turns.map(tr => t('ai.youLbl') + ': ' + tr.q.text + '\n' + t('ai.ekoLbl') + ': ' + tr.a.text + (tr.a.sources ? '\n' + tr.a.sources : '') + '\n' + hhmm(tr.a.at || tr.q.at)).join('\n\n'); }

  /* -------------------------------- export --------------------------------- */
  function footerRows(){
    const b = E.data.basis || {}, prov = t('rpB.prov');
    const site = E.lang === 'ar' ? E.data.nameAr : E.data.nameEn;
    return [[t('rpFt.site'), site], [t('rpFt.generated'), new Date().toLocaleString(E.lang === 'ar' ? 'ar-AE' : 'en-GB', window.EKO_R && window.EKO_R.siteTimeOpts ? window.EKO_R.siteTimeOpts() : {})], [t('rpFt.by'), (E.data.user && (E.lang === 'ar' ? E.data.user.nameAr : E.data.user.name)) || ''],
      [t('rpFt.tariff'), (b.tariffId || '') + ' ' + (b.tariffVersion || '') + (b.tariffStatus === 'provisional' ? ' ' + prov : '')], [t('rpFt.emission'), (b.co2FactorId || '') + (b.co2FactorStatus === 'provisional' ? ' ' + prov : '')], [t('rpFt.eko'), window.EKO_VERSION || '']];
  }
  function exportMd(c){
    const lines = ['# ' + t('ai.exportTitle'), '', t('ai.convLine', { n:c.turns.length, d:dateLbl(c.at) }), ''];
    c.turns.forEach(tr => { lines.push('## ' + t('ai.youLbl') + ' · ' + hhmm(tr.q.at)); lines.push(tr.q.text, ''); lines.push('**' + t('ai.ekoLbl') + '** · ' + hhmm(tr.a.at || tr.q.at) + (tr.a.window ? ' · ' + tr.a.window : '')); lines.push(tr.a.text || '', '');
      lines.push(...cardMd(tr.a.card));
      if(tr.a.figures && tr.a.figures.length){ lines.push('| ' + t('ai.colFig') + ' | ' + t('ai.colVal') + ' |', '|---|---|'); tr.a.figures.forEach(f => lines.push('| ' + f.label + ' | ' + f.fmt + (f.unit ? ' ' + f.unit : '') + ' |')); lines.push(''); }
      if(tr.a.sources) lines.push('_' + tr.a.sources + '_', ''); });
    lines.push('---', '**' + t('rpFt.label') + '**'); footerRows().forEach(([k, v]) => lines.push('- ' + k + ': ' + v));
    const md = lines.join('\n'); S.lastExport = { kind:'md', text:md, name:'ask-eko-' + c.id + '.md' };
    if(RX() && RX().download) RX().download(new Blob([md], { type:'text/markdown' }), S.lastExport.name);
    try{ R().audit(E, 'ask.export', c.id, { format:'md' }); }catch(e){}
  }
  function exportPdf(c){
    const body = `<div class="aiprint"><h1>${esc(t('ai.exportTitle'))}</h1><p class="tCap">${esc(t('ai.convLine', { n:c.turns.length, d:dateLbl(c.at) }))}</p>
      ${c.turns.map(tr => `<section class="aiprintturn"><h3>${esc(t('ai.youLbl'))} · ${esc(hhmm(tr.q.at))}</h3><p>${esc(tr.q.text)}</p>
        <h3>${esc(t('ai.ekoLbl'))} · ${esc(hhmm(tr.a.at || tr.q.at))}${tr.a.window ? ' · ' + esc(tr.a.window) : ''}</h3>${(tr.a.text || '').split(/\n+/).map(p => `<p>${esc(p)}</p>`).join('')}
        ${cardHtml(tr.a.card)}
        ${tr.a.figures && tr.a.figures.length ? `<table class="rpt"><thead><tr><th>${esc(t('ai.colFig'))}</th><th>${esc(t('ai.colVal'))}</th></tr></thead><tbody>${tr.a.figures.map(f => `<tr><td>${esc(f.label)}</td><td class="tMonoS">${esc(f.fmt)}${f.unit ? ' ' + esc(f.unit) : ''}</td></tr>`).join('')}</tbody></table>` : ''}
        ${tr.a.sources ? `<p class="tCap">${esc(tr.a.sources)}</p>` : ''}</section>`).join('')}
      <div class="rpfootblock"><b>${esc(t('rpFt.label'))}</b>${footerRows().map(([k, v]) => `<div class="rpfootrow"><span>${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div></div>`;
    S.lastExport = { kind:'pdf', html:body, name:'ask-eko-' + c.id };
    if(RX() && RX().printHtml) RX().printHtml(E, { id:'ask-eko-' + c.id, lang:E.lang, title:t('ai.exportTitle'), html:body });
    try{ R().audit(E, 'ask.export', c.id, { format:'pdf' }); }catch(e){}
  }

  /* --------------------------------- views --------------------------------- */
  function evidenceHtml(ev){
    if(!ev) return '';
    if(ev.kind === 'load' && ev.actual && ev.actual.length > 1){
      const W = 160, H = 36, act = C().sparkPath(ev.actual, W, H), base = ev.baseline && ev.baseline.filter(x => x != null).length > 1 ? C().sparkPath(ev.baseline.map((v, i) => v == null ? ev.actual[i] : v), W, H) : null;
      return `<div class="aievid" aria-label="${esc(t('ai.evidLoad'))}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${base ? `<path d="${base}" fill="none" stroke="var(--t3)" stroke-width="1" stroke-dasharray="3 2"/>` : ''}<path d="${act}" fill="none" stroke="var(--ai-accent)" stroke-width="1.5"/></svg><span class="tCap">${esc(t('ai.evidLoad'))} · ${esc((ev.labels[0] || '') + '–' + (ev.labels[ev.labels.length - 1] || ''))} · ${esc(ev.unit)}</span></div>`;
    }
    if(ev.kind === 'alarms' && ev.rows && ev.rows.length){
      return `<table class="aitbl"><tbody>${ev.rows.map(r => `<tr><td class="tMonoS">${esc(r.asset)}</td><td><span class="statchip" data-sev="${esc(r.sev)}">${esc(t('rpSev.' + r.sev))}</span></td><td>${esc(r.what)}</td></tr>`).join('')}</tbody></table>`;
    }
    return '';
  }
  function figsHtml(figs){
    if(!figs || !figs.length) return '';
    return `<table class="aifigs"><tbody>${figs.map(f => `<tr><td>${esc(f.label)}</td><td class="tMonoS">${esc(f.fmt)}${f.unit ? ` <span class="tCap">${esc(f.unit)}</span>` : ''}${f.flagged ? ` <span class="aiflag tipU" data-tip="${esc(t('rpB.flagged'))}" role="img" aria-label="${esc(t('rpB.flagged'))}">${icon('warn', 12)}</span>` : ''}</td></tr>`).join('')}</tbody></table>`;
  }
  /* Eko-Chat answers: the card the backend built from the tool result, rendered as given */
  function cardText(o, kind, extra){ if(!o) return ''; return tOr('ai.card.' + kind + '.' + o.key, o.text || '', Object.assign({}, o.params || {}, extra || {})); }
  function filtersText(list){
    return (list || []).map(f => ' · ' + tOr('ai.card.f.' + f.name, f.name) + ': ' + (typeof f.value === 'boolean' ? t(f.value ? 'ai.card.yes' : 'ai.card.no') : f.value)).join('');
  }
  function cardCell(v, col){
    if(v == null || v === '') return '—';
    if(typeof v === 'boolean') return t(v ? 'ai.card.yes' : 'ai.card.no');
    if(col === 'metric') return tOr('ai.card.m.' + v, String(v));
    if(col === 'severity') return tOr('ai.card.sev.' + v, String(v));
    if(col === 'status' || col === 'data') return tOr('ai.card.cap.' + v, String(v));   /* a capability's status and data kind; any other value stays as sent */
    return String(v);
  }
  function cardHeadline(c){ return c && c.headline ? cardText(c.headline, 'h') : ''; }
  function cardInterpreted(c){ return c && c.interpreted_as ? t('ai.interpreted', { text: cardText(c.interpreted_as, 'i', { f: filtersText(c.filters) }) }) : ''; }
  /* ---- Eko-Chat cards: one renderer per kind of result, from the card the backend built (nothing here reads or computes building data) ----
     Alarms: counts, then a table (Equipment | Severity | Alarm message | Status). Energy: a summary of the period, then its table when there are several
     entries. Readings: one tile each. Equipment: a compact card each. Anything else: the plain table. Every value is escaped; the only attribute values that
     come from data (a severity) are checked against a fixed list first. */
  const SEV_KEYS = ['critical', 'warning', 'info'];
  const sevOf = s => SEV_KEYS.includes(s) ? s : 'info';
  const num = n => typeof n === 'number' ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(n);
  const sevBadge = s => `<span class="aisev" data-sev="${sevOf(s)}">${esc(tOr('ai.card.sev.' + sevOf(s), String(s)))}</span>`;
  const tile = (label, value, sub) => `<div class="aitile"><span class="aitilel">${esc(label)}</span><b class="aitilev">${value}</b>${sub ? `<span class="aitilesub">${esc(sub)}</span>` : ''}</div>`;
  function plainTable(cols, rows){
    if(!rows.length) return '';
    return `<div class="aiscroll"><table class="aitbl"><thead><tr>${cols.map(k => `<th class="tCap">${esc(tOr('ai.card.c.' + k, k))}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${cols.map((k, j) => `<td>${esc(cardCell(r[j], k))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function alarmCardHtml(c, cols, rows){
    const p = (c.headline && c.headline.params) || {}, at = k => cols.indexOf(k);
    const chips = [['total', p.total, '']].concat(SEV_KEYS.map(k => [k, p[k], k])).filter(x => x[1] != null)
      .map(([k, n, sev]) => `<span class="aichip"${sev ? ` data-sev="${sev}"` : ''}><b>${esc(num(n))}</b> ${esc(k === 'total' ? t('ai.alarmTbl.total') : tOr('ai.card.sev.' + k, k))}</span>`).join('');
    const status = r => at('open') >= 0 && r[at('open')] != null ? (r[at('open')] ? 'open' : 'cleared') : String(r[at('state')] == null ? '' : r[at('state')]);
    const body = rows.map(r => `<tr><td class="aieqn">${esc(cardCell(r[at('source')], 'source'))}</td><td>${sevBadge(r[at('severity')])}</td>
      <td>${esc(cardCell(r[at('message')], 'message'))}</td><td>${esc(status(r) ? tOr('ai.card.st.' + status(r).toLowerCase(), status(r)) : '—')}</td></tr>`).join('');
    return `<div class="aichips">${chips}</div>${rows.length ? `<div class="aiscroll"><table class="aitbl aialarms"><thead><tr><th class="tCap">${esc(t('ai.alarmTbl.equipment'))}</th><th class="tCap">${esc(t('ai.alarmTbl.severity'))}</th><th class="tCap">${esc(t('ai.alarmTbl.message'))}</th><th class="tCap">${esc(t('ai.alarmTbl.status'))}</th></tr></thead><tbody>${body}</tbody></table></div>` : ''}`;
  }
  function energyCardHtml(c, cols, rows){
    const s = c.summary;
    const when = s.from_hour ? `${s.from_hour}–${s.to_hour}` : tOr('ai.card.p.' + s.period, String(s.period));
    const tiles = [tile(t('ai.energy.period'), esc(s.from_hour ? `${tOr('ai.card.p.' + s.period, String(s.period))}, ${when}` : when)),
      tile(t('ai.energy.total'), `${esc(num(s.total))} <small>${esc(s.unit || '')}</small>`)];
    if(s.average != null) tiles.push(tile(t('ai.energy.average'), `${esc(num(s.average))} <small>${esc(s.unit || '')}</small>`, tOr('ai.card.per.' + s.average_per, '')));
    if(s.readings != null && s.expected != null) tiles.push(tile(t('ai.energy.readings'), esc(t('ai.energy.readingsOf', { n: s.readings, total: s.expected }))));
    return `<div class="aitiles">${tiles.join('')}</div>${rows.length > 1 ? plainTable(cols, rows) : ''}`;
  }
  function readingCardHtml(rows){
    return `<div class="aitiles">${rows.map(r => tile(tOr('ai.card.m.' + r[0], String(r[0])), `${esc(r[1] == null ? '—' : num(r[1]))}${r[2] ? ` <small>${esc(r[2])}</small>` : ''}`)).join('')}</div>`;
  }
  /* equipment: only what the result holds. HVAC online/offline is "at least one point reporting and none faulted": run/stop is not read, so it is not claimed */
  function equipmentCardsHtml(c, cols, rows){
    const at = k => cols.indexOf(k);
    return `<div class="aieqs">${rows.map(r => {
      const name = r[at('name')], alarms = at('open_alarms') >= 0 ? r[at('open_alarms')] : null, state = at('status') >= 0 ? r[at('status')] : null;
      const sub = [at('floor') >= 0 ? r[at('floor')] : '', at('type') >= 0 ? r[at('type')] : ''].filter(x => x != null && x !== '' && x !== 'other').map(String).join(' · ');
      const st = state === 'online' || state === 'offline' ? `<span class="aistate" data-st="${state}">${esc(t('ai.state.' + state))}</span>` : '';
      const al = alarms == null ? '' : alarms > 0 ? `<span class="aisev" data-sev="critical">${esc(t('ai.eq.alarmsN', { n: alarms }))}</span>` : `<span class="aistate" data-st="none">${esc(t('ai.eq.noAlarms'))}</span>`;
      return `<div class="aieq"><div class="aieqh"><b class="aieqn">${esc(name)}</b>${st}${al}</div>${sub ? `<span class="aieqs2 tCap">${esc(sub)}</span>` : ''}</div>`;
    }).join('')}</div>`;
  }
  /* history: one period's peak or total, and two periods side by side with the change. The figures are the card's own (the backend computed them). */
  function historyCardHtml(c, cols, rows){
    const h = c.history, peak = h.metric === 'peak', u = h.unit || '';
    const tiles = [tile(t('ai.hist.period'), esc(h.period)),
      tile(t(peak ? 'ai.hist.peak' : 'ai.energy.total'), `${esc(num(h.value))} <small>${esc(u)}</small>`)];
    if(peak && h.at_time) tiles.push(tile(t('ai.hist.peakAt'), esc(`${h.at_date} ${h.at_time}`)));
    if(!peak && h.average_hourly != null) tiles.push(tile(t('ai.energy.average'), `${esc(num(h.average_hourly))} <small>${esc(u)}</small>`, t('ai.card.per.hour')));
    if(h.readings != null && h.expected != null) tiles.push(tile(t('ai.energy.readings'), esc(t('ai.energy.readingsOf', { n: h.readings, total: h.expected })), h.complete ? '' : t('ai.hist.incomplete')));
    return `<div class="aitiles">${tiles.join('')}</div>${rows.length > 1 ? plainTable(cols, rows) : ''}`;
  }
  function comparisonCardHtml(c){
    const k = c.comparison, u = k.unit || '', peak = k.metric === 'peak', a = k.current, b = k.previous;
    const top = Math.max(Math.abs(a.value), Math.abs(b.value)) || 1;
    const side = (label, p, cls) => `<div class="aicmp ${cls}"><span class="aitilel">${esc(label)}</span><b class="aitilev">${esc(num(p.value))} <small>${esc(u)}</small></b>
      <span class="aitilesub">${esc(p.label)}${peak && p.at_time ? ` · ${esc(p.at_date)} ${esc(p.at_time)}` : ''}</span>
      <span class="aibar"><i style="width:${Math.max(2, Math.round(Math.abs(p.value) / top * 100))}%"></i></span></div>`;
    const dir = k.direction === 'higher' ? 'up' : k.direction === 'lower' ? 'down' : 'same';
    const sign = dir === 'up' ? '+' : dir === 'down' ? '−' : '';
    const change = `<div class="aicmp aichange" data-dir="${dir}"><span class="aitilel">${esc(t('ai.hist.change'))}</span>
      <b class="aitilev">${dir === 'same' ? esc(t('ai.hist.same')) : `${sign}${esc(num(Math.abs(k.difference)))} <small>${esc(u)}</small>`}</b>
      <span class="aitilesub">${k.percent_change == null ? '' : `${sign}${esc(num(Math.abs(k.percent_change)))}%`}</span></div>`;
    const notes = (k.notes || []).map(n => `<p class="tCap aihistnote">${esc(n)}</p>`).join('');
    return `<div class="aicmps">${side(t('ai.hist.current'), a, 'cur')}${side(t('ai.hist.previous'), b, 'prev')}${change}</div>${notes}`;
  }
  /* documents: the passages the answer rests on, each with its document, page and section; the extract is quoted as written. The link is only ever this
     server's own file route, and the page is checked to be a whole number before it is put in the address. */
  function documentsCardHtml(c){
    const list = (c.documents && c.documents.passages) || [];
    const items = list.map((p, i) => {
      const page = Number.isInteger(p.page) ? p.page : null;
      const link = page && typeof p.url === 'string' && p.url.indexOf('/api/fin/file?ref=') === 0
        ? `<a class="aidoclink" href="${esc((window.EKO_PROJECT_BASE || '') + p.url)}#page=${page}" target="_blank" rel="noopener">${esc(t('ai.docs.open'))}</a>` : '';
      const kind = p.kind === 'warranty' || p.kind === 'om' ? `<span class="aichip">${esc(t('ai.docs.kind.' + p.kind))}</span>` : '';
      return `<details class="aidoc"${i === 0 ? ' open' : ''}><summary><b class="aidocn">${esc(p.doc)}</b>${kind}${page ? `<span class="aichip">${esc(t('ai.docs.page', { n: page }))}</span>` : ''}${p.section ? `<span class="aichip">${esc(p.section)}</span>` : ''}${link}</summary>
        <blockquote dir="auto">${esc(p.text)}</blockquote></details>`;
    }).join('');
    return `<div class="aidocs"><span class="aitilel">${esc(t('ai.docs.sources'))}</span>${items}</div>`;
  }
  function cardHtml(c){
    if(!c || !c.headline) return '';
    const cols = c.columns || [], rows = c.rows || [], key = cols.join();
    let body;
    if(c.documents) body = documentsCardHtml(c);
    else if(c.comparison) body = comparisonCardHtml(c);
    else if(c.history) body = historyCardHtml(c, cols, rows);
    else if(c.tool === 'get_alarms') body = alarmCardHtml(c, cols, rows);
    else if(c.tool === 'get_energy' && c.summary) body = energyCardHtml(c, cols, rows);
    else if(key === 'metric,value,unit' && rows.length && rows.length <= 12) body = readingCardHtml(rows);
    else if((c.tool === 'find_equipment' || c.tool === 'get_hvac_status') && rows.length && rows.length <= 8) body = equipmentCardsHtml(c, cols, rows);
    else body = `<p class="aicardh"><b>${esc(cardHeadline(c))}</b></p>${plainTable(cols, rows)}`;
    const more = c.truncated ? `<p class="tCap">${esc(t('ai.card.more', { n: rows.length, total: c.total }))}</p>` : '';
    /* how the question was read is a detail: a tooltip, not a line of text under every answer */
    return `<div class="aicard" data-tool="${esc(c.tool || '')}"${c.interpreted_as ? ` title="${esc(cardInterpreted(c))}"` : ''}>${body}${more}</div>`;
  }
  /* " · not mapped: Live Points: avg_zone_temp, avg_zone_temp_sp": the Data Mapping names a failed read needs (names only, grouped by block) */
  function missingText(list){
    if(!Array.isArray(list) || !list.length) return '';
    const groups = [];
    list.forEach(m => {
      if(!m || typeof m.mapping !== 'string') return;
      let g = groups.find(x => x.mapping === m.mapping);
      if(!g) groups.push(g = { mapping: m.mapping, keys: [] });
      if(typeof m.key === 'string' && m.key) g.keys.push(m.key);
    });
    if(!groups.length) return '';
    return ' · ' + t('ai.tool.notMapped', { list: groups.map(g => tOr('ai.mapping.' + g.mapping, g.mapping) + (g.keys.length ? ': ' + g.keys.join(', ') : '')).join('; ') });
  }
  function toolText(x){
    if(x.tool === 'unknown') return t('ai.tool.unknown');
    const name = tOr('ai.toolName.' + x.tool, x.tool);
    if(x.status === 'failed') return t('ai.tool.failed', { name, reason: tOr('ai.reason.' + x.reason, x.reason || '') }) + missingText(x.missing);
    return t(x.status === 'completed' ? 'ai.tool.completed' : 'ai.tool.running', { name });
  }
  /* a read that worked is not a thing to show (no tool log in an answer); one that is running, or failed and says what is not mapped, is */
  function toolsHtml(a){ const shown = (a.tools || []).filter(x => x.status !== 'completed'); return shown.length ? `<div class="aitools tCap">${shown.map(x => `<div data-status="${esc(x.status)}">${esc(toolText(x))}</div>`).join('')}</div>` : ''; }
  function errText(a){ return a.errCode ? tOr('ai.err.' + a.errCode, t('ai.error')) : t('ai.error'); }
  /* ---- safe Markdown (Eko-Chat answers) ----
     The model's text is DATA. It is HTML-escaped first, whole, with the dashboard's own esc(); only then are the few Markdown shapes below turned into a
     FIXED set of tags (p, h4-h6, ul, ol, li, table, thead, tbody, tr, th, td, pre, code, strong, em), whose only attributes are dir="auto" (each line or
     cell takes its own direction, so Arabic and English mix) and a class of ours. No raw HTML survives, a [text](url) or ![](url) stays text (no link,
     no image, no javascript: URL), and nothing from the text becomes an attribute or a style. */
  function mdInline(s){
    const codes = [];
    s = s.replace(/`([^`\n]+)`/g, (m, c) => { codes.push(c); return '\u0001' + (codes.length - 1) + '\u0001'; });
    s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^\w])_([^_\s][^_\n]*?)_(?!\w)/g, '$1<em>$2</em>');      /* only at word edges: avg_zone_temp stays as written */
    return s.replace(/\u0001(\d+)\u0001/g, (m, i) => '<code>' + String(codes[+i] == null ? '' : codes[+i]) + '</code>');
  }
  function mdHtml(text){
    const lines = esc(String(text == null ? '' : text).replace(/[\u0000\u0001]/g, '')).replace(/\r\n?/g, '\n').split('\n');
    const cellsOf = row => row.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
    const isSep = ln => ln.includes('|') && ln.includes('-') && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(ln);
    const out = [];
    let i = 0, m;
    while(i < lines.length){
      const ln = lines[i];
      if(!ln.trim()){ i++; continue; }
      if(/^\s*```/.test(ln)){                                       /* a code block: its text is shown as written (already escaped) */
        const body = [];
        i++;
        while(i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]);
        i++;
        out.push('<pre dir="ltr" class="aimdcode"><code>' + body.join('\n') + '</code></pre>');
        continue;
      }
      if((m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(ln))){
        const lvl = m[1].length <= 2 ? 4 : m[1].length === 3 ? 5 : 6;
        out.push('<h' + lvl + ' dir="auto" class="aimdh">' + mdInline(m[2]) + '</h' + lvl + '>');
        i++;
        continue;
      }
      if(ln.includes('|') && i + 1 < lines.length && isSep(lines[i + 1])){
        const head = cellsOf(ln);
        i += 2;
        const body = [];
        while(i < lines.length && lines[i].trim() && lines[i].includes('|')) body.push(cellsOf(lines[i++]));
        out.push('<table class="aimdtbl"><thead><tr>' + head.map(c => '<th dir="auto">' + mdInline(c) + '</th>').join('') + '</tr></thead><tbody>'
          + body.map(r => '<tr>' + r.map(c => '<td dir="auto">' + mdInline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>');
        continue;
      }
      if(/^\s*[-*+]\s+/.test(ln)){
        const items = [];
        while(i < lines.length && (m = /^\s*[-*+]\s+(.*)$/.exec(lines[i]))){ items.push(m[1]); i++; }
        out.push('<ul class="aimdl">' + items.map(x => '<li dir="auto">' + mdInline(x) + '</li>').join('') + '</ul>');
        continue;
      }
      if(/^\s*\d{1,3}[.)]\s+/.test(ln)){
        const items = [];
        while(i < lines.length && (m = /^\s*\d{1,3}[.)]\s+(.*)$/.exec(lines[i]))){ items.push(m[1]); i++; }
        out.push('<ol class="aimdl">' + items.map(x => '<li dir="auto">' + mdInline(x) + '</li>').join('') + '</ol>');
        continue;
      }
      out.push('<p dir="auto">' + mdInline(ln.trim()) + '</p>');
      i++;
    }
    return out.join('');
  }
  /* ---- end safe Markdown ---- */
  /* ---- multi-question parts (Eko-Chat) ----
     A message of several questions comes back as parts, in the order asked: { question, status, answer, card?, as_of? }. Each part is a section
     with its question as the heading, its own answer through the same safe Markdown as every answer, its own card, and, unless it was answered,
     a status label. Every piece of text is escaped first; the status is checked against a fixed list before it is used as an attribute. */
  const PART_STATUS = ['answered', 'unavailable', 'unsupported', 'failed'];
  function partsHtml(parts, project){
    if(!Array.isArray(parts) || !parts.length) return '';
    return `<div class="aiparts">${parts.map((p, n) => {
      if(!p || typeof p !== 'object') return '';
      const st = PART_STATUS.includes(p.status) ? p.status : 'failed';
      const label = st === 'answered' ? '' : `<span class="aipartst" data-status="${st}">${esc(t('ai.part.' + st))}</span>`;
      return `<section class="aipart" data-status="${st}"><h5 class="aiparth" dir="auto"><span class="aipartn">${n + 1}</span><span class="aipartq">${esc(String(p.question == null ? '' : p.question))}</span>${label}</h5>
        <div class="aipartbody aitext">${mdHtml(p.answer)}</div>${st === 'answered' ? cardHtml(p.card) : ''}</section>`;
    }).join('')}</div>`;
  }
  /* ---- end multi-question parts ---- */
  function turnHtml(tr, i){
    const a = tr.a, streaming = S.streaming && S.streaming.turn === tr, text = streaming ? (a.shown || '') : (a.text || '');
    const paras = mdHtml(text);
    const note = a.status === 'unreachable' ? t('ai.unreachable') : a.status === 'fallback' ? t('ai.fallback') : a.status === 'ungrounded' ? t('ai.notSupported') : a.stopped ? t('ai.stopped') : a.status === 'regenerated' ? t('ai.regenerated') : a.partial ? t('ai.partial') : '';
    const fb = a.feedback || null;
    const fbForm = S.fbOpen === i ? `<div class="aifb"><input class="aifbin" data-chg="aiFbNote" data-i="${i}" value="${esc((fb && fb.note) || '')}" placeholder="${esc(t('ai.fbNotePh'))}" maxlength="140"><button class="btnG btnSm" data-act="aiFbSave" data-i="${i}">${esc(t('saveW'))}</button></div>` : '';
    return `<div class="aiturn aiq"><div class="aibubble">${esc(tr.q.text)}</div><span class="aitime tMonoS">${esc(hhmm(tr.q.at))}</span></div>
      <div class="aiturn aia" data-status="${esc(a.status || '')}" data-i="${i}">
        <div class="aibubble">
          ${a.status === 'pending' ? `<div class="aityping" aria-label="${esc(t('ai.typing'))}"><span></span><span></span><span></span></div>` : ''}
          ${toolsHtml(a)}
          ${a.status === 'error' ? `<p class="aierr">${esc(errText(a))}</p><button class="btnG btnSm" data-act="aiRetry" data-i="${i}">${esc(t('ai.retry'))}</button>` : `${a.route === 'general' && !streaming ? `<span class="aigeneral">${esc(t('ai.generalNote'))}</span>` : ''}<div class="aitext">${a.parts && !streaming ? partsHtml(a.parts, a.project) : paras}${streaming ? '<span class="aicaret"></span>' : ''}</div>`}
          ${!streaming && a.status !== 'pending' && a.status !== 'error' ? `${cardHtml(a.card)}${evidenceHtml(a.evidence)}${figsHtml(a.figures)}
            ${a.actions && a.actions.length ? `<div class="aiacts2">${a.actions.map(x => `<button class="btnG btnSm" data-act="${esc(x.act)}" data-asset="${esc(x.asset)}">${esc(t(x.key))}</button>`).join('')}</div>` : ''}
            <div class="aimeta tCap"${a.sources ? ` title="${esc(a.sources)}"` : ''}><span class="tMonoS">${esc(hhmm(a.at || tr.q.at))}</span>${a.window ? ` · ${esc(a.window)}` : ''}${note ? ` · <span class="ainote">${esc(note)}</span>` : ''}</div>` : ''}
        </div>
        ${!streaming && a.status !== 'pending' && a.status !== 'error' ? `<div class="aiturnacts hst" role="group" aria-label="${esc(t('ai.turnActs'))}">
          <button class="wcb tipU" data-act="aiCopy" data-i="${i}" data-tip="${esc(t('ai.copy'))}" aria-label="${esc(t('ai.copy'))}">${icon('copy', 13)}</button>
          <button class="wcb tipU" data-act="aiRegen" data-i="${i}" data-tip="${esc(t('ai.regen'))}" aria-label="${esc(t('ai.regen'))}">${icon('reset', 13)}</button>
          <button class="wcb tipU" data-act="aiFb" data-i="${i}" data-v="up" data-on="${fb && fb.v === 'up'}" data-tip="${esc(t('ai.up'))}" aria-label="${esc(t('ai.up'))}" aria-pressed="${fb && fb.v === 'up'}">${icon('thumbUp', 13)}</button>
          <button class="wcb tipU" data-act="aiFb" data-i="${i}" data-v="down" data-on="${fb && fb.v === 'down'}" data-tip="${esc(t('ai.down'))}" aria-label="${esc(t('ai.down'))}" aria-pressed="${fb && fb.v === 'down'}">${icon('thumbDown', 13)}</button>
        </div>${fbForm}` : ''}
      </div>`;
  }
  function msgsHtml(){
    const c = cur();
    if(!c || !c.turns.length) return `<div class="aiempty"><span class="aiglyph">${icon('spark', 20)}</span><p>${esc(t('ai.empty'))}</p><p class="tCap">${esc(t('ai.onprem'))}</p></div>`;
    return c.turns.map(turnHtml).join('');
  }
  /* an answer streaming in follows the newest turn only while the reader is at the bottom; scrolled up, they stay where they are */
  function patchMsgs(){
    const box = document.querySelector('#aipanel .aimsgs'); if(!box) return;
    const top = box.scrollTop, stick = nearBottom(box);
    box.innerHTML = msgsHtml();
    S.stick = stick; box.scrollTop = stick ? box.scrollHeight : top;
  }
  function histHtml(){
    const list = convs();
    return `<div class="aihist"><div class="aihisth"><b>${esc(t('ai.history'))}</b><span class="grow"></span>${list.length ? `<button class="btnG btnSm" data-act="aiClear">${esc(t('ai.clearAll'))}</button>` : ''}<button class="iconbtn icon26" data-act="aiHist" aria-label="${esc(t('close'))}">${icon('x', 12)}</button></div>
      ${list.length ? list.map(c => `<button class="aihrow" data-act="aiHistOpen" data-id="${esc(c.id)}" data-on="${c.id === load().cur}"><span class="grow taS">${esc(c.title || t('ai.convTitleNew'))}</span><span class="tCap">${esc(dateLbl(c.at))} · ${esc(t('ai.turnsN', { n:c.turns.length }))}</span></button>`).join('') : `<p class="tCap aihempty">${esc(t('ai.histEmpty'))}</p>`}</div>`;
  }
  function panel(app){
    E = E || app;
    (window.DASHBOARD_ROOT||document.documentElement).toggleAttribute('data-ai-open', S.open);
    if(!S.open) return '';
    const live = document.activeElement;   /* still the old input: the render below replaces it */
    if(live && live.id === 'aiin'){ S.draft = live.value; S.caret = [live.selectionStart, live.selectionEnd]; } else S.caret = null;
    const c = cur(), chips = suggestions();
    return `<div class="aiscrim" aria-hidden="true"></div><aside id="aipanel" class="aipanel" role="dialog" aria-label="${esc(t('ai.title'))}" data-stale="${E.state.stale ? 1 : 0}" data-born="${E.state.born === 'ai' ? 1 : 0}">
      <div class="draghandle"></div>
      <div class="aihead"><span class="aiglyph aiavatar" aria-hidden="true">${icon('spark', 16)}</span><b>${esc(t('ai.title'))}</b>
        ${S.ctx ? `<span class="aictx" data-tip="${esc([S.ctx.label, S.ctx.window, S.ctx.filters, S.ctx.cap].filter(Boolean).join(' · ') + ' — ' + t('ai.ctxTip'))}"><span class="taS">${esc(S.ctx.label)}${S.ctx.window ? ` · ${esc(S.ctx.window)}` : ''}${S.ctx.filters ? ` · ${esc(S.ctx.filters)}` : ''}</span><button class="aictxx" data-act="aiCtxRemove" aria-label="${esc(t('ai.ctxRemove'))}" data-tip="${esc(t('ai.ctxRemove'))}">${icon('x', 10)}</button></span>` : ''}
        <span class="grow"></span>
        <button class="iconbtn icon26 tipU" data-act="aiHist" data-tip="${esc(t('ai.history'))}" aria-label="${esc(t('ai.history'))}" aria-expanded="${!!S.hist}">${icon('clock', 14)}</button>
        <button class="iconbtn icon26 tipU" data-act="aiNew" data-tip="${esc(t('ai.new'))}" aria-label="${esc(t('ai.new'))}">${icon('plus', 14)}</button>
        <button class="iconbtn icon26 tipU" data-act="aiMenu" data-tip="${esc(t('ai.more'))}" aria-label="${esc(t('ai.more'))}" aria-haspopup="menu" aria-expanded="${!!S.menu}">${icon('dots', 14)}</button>
        <button class="iconbtn icon26" data-act="aiClose" aria-label="${esc(t('close'))}">${icon('x', 13)}</button></div>
      ${S.menu ? `<div class="aimenu" role="menu"><button role="menuitem" data-act="aiExport" data-v="md" ${c && c.turns.length ? '' : 'disabled'}>${icon('download', 13)} ${esc(t('ai.exportMd'))}</button><button role="menuitem" data-act="aiExport" data-v="pdf" ${c && c.turns.length ? '' : 'disabled'}>${icon('doc', 13)} ${esc(t('ai.exportPdf'))}</button><button role="menuitem" data-act="aiCopyConv" ${c && c.turns.length ? '' : 'disabled'}>${icon('copy', 13)} ${esc(t('ai.copyConv'))}</button></div>` : ''}
      ${S.hist ? histHtml() : ''}
      <div class="aimsgs" aria-live="polite">${msgsHtml()}</div>
      <div class="aiinput" data-hint="${esc(E.state.askHint || '')}"><input id="aiin" autocomplete="off" value="${esc(S.draft)}" placeholder="${esc(t(E.state.askHint === 'report' ? 'rpAskPh' : 'askPh'))}" aria-label="${esc(t('ai.title'))}">${S.streaming ? `<button class="btnG btnSm aistop" data-act="aiStop">${icon('x', 12)} ${esc(t('ai.stop'))}</button>` : `<button class="aisend" data-act="aiSend" aria-label="${esc(t('ai.send'))}">${icon('chevR', 16)}</button>`}</div>
      ${(!(c && c.turns.length) || S.ctxFresh) ? `<div class="aichips">${chips.map(k => `<button class="chip" data-act="aiChip" data-k="${esc(k)}">${esc(t(k))}</button>`).join('')}</div>` : ''}
    </aside>`;
  }
  /* D133: the launcher — a persistent pill (a FAB on the phone) at the canvas's bottom-end corner; hidden while the conversation is open, absent on the wall */
  function launcher(app){
    E = E || app;
    if(S.open || E.state.wall || E.state.signedOut) return '';
    return `<button id="ailaunch" class="ailaunch tipU" data-act="aiOpen" data-ai="bar" data-unread="${S.unread ? 1 : 0}" data-tip="${esc(t('ai.launchTip'))}" aria-label="${esc(t('ai.launchTip'))}" aria-keyshortcuts="Control+/"><span class="aiglyph" aria-hidden="true">${icon('spark', 18)}</span><span class="ailbl">${esc(t('ai.title'))}</span>${S.unread ? `<span class="aidot" role="status" aria-label="${esc(t('ai.unread'))}"></span>` : ''}</button>`;
  }
  function setRoute(fn){ S.route = fn; }
  /* after each render: the panel's geometry (below the top bar; above the phone tabs when stacked), the newest turn in view */
  function after(){
    const p = document.getElementById('aipanel'); if(!p) return;
    const sm = document.getElementById('shellmain');
    if(sm){ const r = sm.getBoundingClientRect(); p.style.setProperty('--aiTop', Math.round(r.top) + 'px'); }
    const foot = [document.getElementById('mobtabs')].find(x => x && x.getBoundingClientRect().height > 0);   /* the phone tabs when stacked */
    p.style.setProperty('--aiBottom', (foot ? Math.round(Math.max(0, window.innerHeight - foot.getBoundingClientRect().top)) : 0) + 'px');
    const box = p.querySelector('.aimsgs'); if(box) box.scrollTop = S.stick ? box.scrollHeight : S.top;
    const inp = p.querySelector('#aiin');
    if(S.opening){ S.opening = false;
      if(window.innerWidth < 768){ if(inp && document.activeElement === inp) inp.blur(); }   /* the phone sheet opens at half, keyboard down */
      else if(inp) inp.focus({ preventScroll:true }); }
    else if(S.caret && inp){   /* the render replaced the input the reader was typing in: same text, same caret */
      inp.focus({ preventScroll:true }); try{ inp.setSelectionRange(S.caret[0], S.caret[1]); }catch(e){} }
    S.caret = null;
  }

  /* -------------------------------- actions -------------------------------- */
  const ACTS = {
    aiOpen(el){ const ctx = el && el.dataset.aiLabel ? contextFrom(el) : null; open(ctx || (el && el.dataset.ai === 'bar' ? S.ctx : null)); if(window.EKO_SURF) window.EKO_SURF.noteOpener({ act:'aiOpen', v:'' }); E.set({ born:'ai' }); },
    aiClose(){ close(); E.set({}); },
    aiSend(){ const inp = document.getElementById('aiin'); if(!inp || !inp.value.trim()) return; const q = inp.value.trim(); inp.value = ''; S.draft = ''; ask(q); },
    aiChip(el){ ask(t(el.dataset.k)); },
    aiStop(){ stop(); },
    aiRetry(el){ const c = cur(); const tr = c && c.turns[+el.dataset.i]; if(tr) ask(tr.q.text, { regenerateOf:+el.dataset.i }); },
    aiRegen(el){ const c = cur(); const tr = c && c.turns[+el.dataset.i]; if(tr) ask(tr.q.text, { regenerateOf:+el.dataset.i }); },
    aiCopy(el){ const c = cur(); const tr = c && c.turns[+el.dataset.i]; if(tr){ copyText(turnText(tr, true)); if(window.EKO_FB) window.EKO_FB.toast({ text:t('ai.copied'), tone:'ok' }); } },   /* D132b: one Copy — the answer with its sources line (the sources are part of the answer) */
    aiFb(el){ const c = cur(); const i = +el.dataset.i; const tr = c && c.turns[i]; if(!tr) return; tr.a.feedback = Object.assign({}, tr.a.feedback || {}, { v:el.dataset.v, at:new Date().toISOString() }); S.fbOpen = i; save(); persistFeedback(c, i); E.set({}); },
    aiFbNote(el){ const c = cur(); const tr = c && c.turns[+el.dataset.i]; if(tr){ tr.a.feedback = Object.assign({}, tr.a.feedback || {}, { note:el.value }); } },
    aiFbSave(el){ const c = cur(); const i = +el.dataset.i; if(c && c.turns[i]){ save(); persistFeedback(c, i); } S.fbOpen = null; if(window.EKO_FB) window.EKO_FB.toast({ text:t('ai.fbSaved'), tone:'ok' }); E.set({}); },
    aiNew(){ S.stick = true; if(S.streaming) stop(); const c = cur(); if(c && !c.turns.length){ E.set({}); return; } load().cur = null; S.ctx = null; S.hist = false; ensureConv(); E.set({}); },
    aiHist(){ S.hist = !S.hist; S.menu = false; E.set({}); },
    aiHistOpen(el){ S.stick = true; load().cur = el.dataset.id; S.hist = false; save(); E.set({}); },
    aiClear(){ const s = load(); s.convs = []; s.cur = null; save(); S.hist = false; E.set({}); },
    aiMenu(){ S.menu = !S.menu; S.hist = false; E.set({}); },
    aiExport(el){ const c = cur(); S.menu = false; if(!c || !c.turns.length){ E.set({}); return; } if(el.dataset.v === 'pdf') exportPdf(c); else exportMd(c); E.set({}); },
    aiCopyConv(){ const c = cur(); S.menu = false; if(c && c.turns.length){ copyText(convText(c)); if(window.EKO_FB) window.EKO_FB.toast({ text:t('ai.copiedConv'), tone:'ok' }); } E.set({}); },
    aiCtxRemove(){ S.ctx = null; E.set({}); }
  };
  function persistFeedback(c, i){
    const tr = c.turns[i]; const list = feedbackStore().filter(f => !(f.conv === c.id && f.turn === i));
    list.push({ conv:c.id, turn:i, question:tr.q.text, answer:tr.a.text, sources:tr.a.sources || '', v:tr.a.feedback.v, note:tr.a.feedback.note || '', at:tr.a.feedback.at, model:tr.a.model || '' });
    try{ localStorage.setItem(LSF, JSON.stringify(list)); }catch(e){}
  }
  /* keyboard in the input, press-and-hold on a turn (touch) */
  function wire(app){
    E = app;
    if(S.wired) return; S.wired = true;   /* one set of listeners, however often this is called */
    document.addEventListener('keydown', ev => {
      if(ev.key === 'Enter' && !ev.isComposing && ev.target && ev.target.id === 'aiin' && ev.target.value.trim()){ ev.preventDefault(); ACTS.aiSend(); }
    });
    document.addEventListener('input', ev => { if(ev.target && ev.target.id === 'aiin') S.draft = ev.target.value; });
    /* scroll does not bubble: the capture phase hears the message list, wherever it is rebuilt */
    document.addEventListener('scroll', ev => { const b = ev.target; if(b && b.classList && b.classList.contains('aimsgs')){ S.top = b.scrollTop; S.stick = nearBottom(b); } }, { capture:true, passive:true });
    /* the phone sheet: full while typing (the input sits above the keyboard), back to half when the user leaves the input —
       not when a re-render replaced it (the answer arriving must not shrink the sheet under the reader) */
    document.addEventListener('focusin', ev => { if(S.opening) return; if(ev.target && ev.target.id === 'aiin' && window.innerWidth < 768 && window.EKO_SHEET){ window.EKO_SHEET.heights.ai = 92; window.EKO_SHEET.sync(); } });
    document.addEventListener('focusout', ev => { const el = ev.target; if(!(el && el.id === 'aiin' && window.innerWidth < 768 && window.EKO_SHEET)) return;
      setTimeout(() => { if(!document.contains(el)) return; window.EKO_SHEET.heights.ai = window.EKO_SHEET.SNAPS[1]; window.EKO_SHEET.sync(); }, 0); });
    let hold = null;
    document.addEventListener('pointerdown', ev => {
      const turn = ev.target.closest && ev.target.closest('.aiturn.aia'); if(!turn || ev.pointerType === 'mouse') return;
      hold = setTimeout(() => { turn.toggleAttribute('data-acts', true); if(window.EKO_PWA) window.EKO_PWA.haptic('snap'); }, 450);
    }, true);
    ['pointerup', 'pointercancel', 'pointermove'].forEach(k => document.addEventListener(k, () => { if(hold){ clearTimeout(hold); hold = null; } }, true));
  }

  return { md: mdHtml, ACTS, ask, open, close, isOpen, panel, launcher, setRoute, after, wire, stop, state:S, convs, cur, feedback:feedbackStore, log:() => S.log.slice(), contextFrom, suggestions, exportMd, exportPdf, get ctx(){ return S.ctx; } };
})();
