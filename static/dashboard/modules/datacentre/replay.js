/* Data Centre plug-in: the replay of the last power event on the Power chain page. The one line (the Power chain drawing or the Single
   line) is played through the ten steps of the event's ladder: the utility lost, the UPS on battery, the engine start, the transfer
   to the generators, the utility back and the retransfer. Each step shows where power flows (the utility, the generators or the
   batteries, in three tones, as moving dashes) and which nodes have no source. Play moves one step every two seconds; the bar has
   Pause, Previous, Next, Restart, the ten step chips and Exit. It reads the event in the site data (demo-data.js, `power.events`)
   and changes nothing: the page state `dcRp` is all it keeps. The 3D model is not involved. */
(function(){
  'use strict';
  const I = window.EKO_I18N, U = window.EKO_DC_UI;
  if(!I || !U || window.EKO_DC_RP) return;
  const { esc, word, hhmmss } = U;

  const WORDS = [
    ['btn', 'Replay', 'إعادة العرض'],
    ['btnT', 'Replay {t}', 'إعادة {t}'],
    ['on', 'Replay of the device logs', 'إعادة عرض سجلات الأجهزة'],
    ['step', 'Step {n} of {m}: {s}', 'الخطوة {n} من {m}: {s}'],
    ['pre', 'Before the loss: the site on the utility', 'قبل الفقدان: الموقع على الشبكة العامة'],
    ['paused', 'paused', 'متوقف مؤقتا'],
    ['stepA', 'Step {n}, {t}, {s}', 'الخطوة {n}، {t}، {s}'],
    ['n', 'Step {n} of {m}', 'الخطوة {n} من {m}'],
    ['pause', 'Pause', 'إيقاف مؤقت'],
    ['play', 'Play', 'تشغيل'],
    ['prev', 'Previous step', 'الخطوة السابقة'],
    ['next', 'Next step', 'الخطوة التالية'],
    ['restart', 'Restart', 'إعادة'],
    ['exit', 'Exit replay', 'إنهاء الإعادة'],
    ['min', 'Collapse', 'طيّ'],
    ['open', 'Expand', 'توسيع'],
    ['keys', 'Space pauses, arrows step', 'المسافة للإيقاف المؤقت، والأسهم للتنقل'],
    ['mode', 'Replay {t}, step {n} of {m}', 'إعادة {t}، الخطوة {n} من {m}'],
    ['now', 'Now {t}', 'الآن {t}'],
    ['not', 'state at {t}, not replay time', 'الحالة عند {t}، لا وقت الإعادة'],
    ['legU', 'Utility', 'الشبكة العامة'],
    ['legG', 'Generator', 'المولدات'],
    ['legB', 'Battery', 'البطارية'],
    ['legOff', 'Grey: de energised', 'رمادي: غير مكهرب'],
    ['view', 'Drawing', 'الرسم'],
    ['utilLost', 'lost (undervoltage)', 'مفقودة (انخفاض الجهد)'],
    ['utilBack', 'back, not carrying (retransfer timer)', 'عادت، دون حمل (مؤقت إعادة التحويل)'],
    ['genStart', 'start signal', 'إشارة البدء'],
    ['genRun', '{n} running', '{n} تعمل'],
    ['genCarry', '{n} carrying the site', '{n} تحمل الموقع'],
    ['genCool', 'cool down', 'تبريد'],
    ['atsUtil', 'on the utility', 'على الشبكة'],
    ['atsGen', 'on the generators', 'على المولدات'],
    ['atsNone', 'no source', 'بلا مصدر'],
    ['upsBatt', 'on battery · {m} min left', 'على البطارية · {m} د متبقية'],
    ['mechNone', 'no supply | until the transfer', 'بلا تغذية | حتى التحويل']
  ];
  WORDS.forEach(([k, en, ar]) => { I.en['dc.rp.' + k] = en; I.ar['dc.rp.' + k] = ar; });
  const w = (E, k, v) => U.t(E, 'dc.rp.' + k, v);

  /* ---------------------------------------------------------------- the event and the position */
  const eventOf = E => { const dc = E.data && E.data.dataCentre; return dc && dc.power && (dc.power.events || [])[0] || null; };
  const STEP_MS = 2000;
  /* RP: the position n (steps reached, 0 to the last), whether it plays, the view on the events tab, and the timer */
  let RP = null;
  const on = E => !!(RP && E && E.state && E.state.dcRp);
  const total = E => (eventOf(E) || { steps: [] }).steps.length;
  const stepAt = (E, ev, i) => U.evBase(E, ev) + ev.steps[i].at * 1000;
  /* the clock of a position: two seconds before the first step, then each step's own second */
  const clockOf = (E, n) => { const ev = eventOf(E); if(!ev) return 0; return n < 1 ? stepAt(E, ev, 0) - 2000 : stepAt(E, ev, n - 1); };

  /* what the power is doing at a position, from the steps reached (a step's own key says what it did) */
  function state(E){
    if(!on(E)) return null;
    const ev = eventOf(E); if(!ev) return null;
    const n = RP.n, got = new Set(ev.steps.slice(0, n).map(s => s.key)), T = clockOf(E, n);
    const utilOut = got.has('lost') && !got.has('utilBack');
    const S = { n, T,
      util: utilOut ? 'lost' : got.has('utilBack') && !got.has('retransfer') ? 'back' : 'on',
      gen: !got.has('startSignal') ? 'standby' : !got.has('genReady') ? 'start' : !got.has('transfer') ? 'run' : !got.has('retransfer') ? 'carry' : !got.has('stopped') ? 'cool' : 'standby',
      ats: !got.has('lost') ? 'util' : !got.has('transfer') ? 'none' : !got.has('retransfer') ? 'gen' : 'util',
      ups: got.has('onBattery') && !got.has('upsMains') ? 'batt' : 'mains' };
    const ob = ev.steps.find(s => s.key === 'onBattery');
    S.battMin = ob && S.ups === 'batt' ? Math.max(0, (T - (U.evBase(E, ev) + ob.at * 1000)) / 60000) : 0;
    return S;
  }

  /* ---------------------------------------------------------------- what the drawings show */
  /* where a line gets its power at this position: 'util', 'gen', 'batt', or '' for a dead line.
     key is the line's from>to (a chain link or a single line segment); kind names a line that has no key */
  function flow(S, key, kind){
    const up = S.ats === 'gen' ? 'gen' : 'util';
    if(kind === 'mv') return S.util === 'lost' ? '' : 'util';
    if(kind === 'gen') return S.gen === 'run' || S.gen === 'carry' ? 'gen' : '';
    const a = String(key || kind || '').split('>')[0];
    if(/^UTIL-/.test(a)) return S.ats === 'util' ? 'util' : '';
    if(a === 'GEN') return S.ats === 'gen' ? 'gen' : '';
    if(/^ATS-/.test(a)) return S.ats === 'none' ? '' : up;
    if(/^(UPS|PDU)-/.test(a)) return S.ups === 'batt' ? 'batt' : up;
    return '';
  }
  /* the attributes a line carries in the replay */
  const flowAttr = (S, key, kind, dead) => { const f = dead ? '' : flow(S, key, kind); return ` data-live="${f ? 1 : 0}" data-src="${f}"`; };
  /* a node with no source, or a UPS on its battery */
  function nodeState(S, n){
    if(!S) return '';
    if(n.type === 'util' && S.util === 'lost') return 'lost';
    if((n.type === 'ats' || n.kind === 'board') && S.ats === 'none') return 'lost';
    if(n.type === 'ups' && S.ups === 'batt') return 'win';
    return '';
  }
  /* a node's lines at this position, or null to keep its usual ones */
  function lines(E, n, S){
    const dc = E.data.dataCentre, g = dc.power.gens;
    if(n.type === 'util'){ const s = S.util === 'lost' ? w(E, 'utilLost') : S.util === 'back' ? w(E, 'utilBack') : null; return s ? [n.id, s] : null; }
    if(n.kind === 'gens'){
      const k = S.gen === 'start' ? w(E, 'genStart') : S.gen === 'run' ? w(E, 'genRun', { n: g.total }) : S.gen === 'carry' ? w(E, 'genCarry', { n: g.total }) : S.gen === 'cool' ? w(E, 'genCool') : null;
      return k ? [U.t(E, 'dc.pc.gens', { r: g.ready, n: g.total }), k] : null;
    }
    if(n.type === 'ats') return [n.id, S.ats === 'none' ? w(E, 'atsNone') : S.ats === 'gen' ? w(E, 'atsGen') : w(E, 'atsUtil')];
    if(n.kind === 'board') return S.ats === 'none' ? [E.t('dc.pc.board')].concat(w(E, 'mechNone').split('|').map(s => s.trim())) : null;
    if(n.type === 'ups' && S.ups === 'batt'){
      const m = Math.max(0, (n.batteryMin == null ? 0 : n.batteryMin) - S.battMin).toFixed(1);
      return [n.id].concat(w(E, 'upsBatt', { m }).split(' · ').map((s, i, a) => (i < a.length - 1 ? s + ' ·' : s)));
    }
    return null;
  }
  /* the generator squares fill while the sets run */
  const genState = S => S && (S.gen === 'run' || S.gen === 'carry') ? 'run' : '';

  /* ---------------------------------------------------------------- the bar, the mode chip, the buttons */
  const btn = (E, v, label, cls, dis) => `<button type="button" class="${cls || 'btnG'} btnSm dcRpB" data-act="dcRp" data-v="${v}"${dis ? ' disabled' : ''}>${esc(label)}</button>`;
  function bar(E){
    const ev = eventOf(E), S = state(E); if(!ev || !S) return '';
    const N = ev.steps.length, n = S.n, cur = n > 0 ? ev.steps[n - 1] : null, pz = !!RP.paused;
    const text = cur ? w(E, 'step', { n, m: N, s: word(E, cur) }) : w(E, 'pre');
    const chips = ev.steps.map((s, i) => `<li data-on="${i < n ? 1 : 0}" data-cur="${i === n - 1 ? 1 : 0}"><button type="button" class="dcRpStp" data-act="dcRp" data-v="s${i + 1}"
      aria-label="${esc(w(E, 'stepA', { n: i + 1, t: hhmmss(stepAt(E, ev, i)), s: word(E, s) }))}" title="${esc((i + 1) + ' · ' + hhmmss(stepAt(E, ev, i)) + ' · ' + word(E, s))}">${i + 1}</button></li>`).join('');
    return `<div class="dcRp" role="group" aria-label="${esc(w(E, 'on'))}" data-paused="${pz ? 1 : 0}" data-min="${RP.min ? 1 : 0}"><b class="dcRpClk" role="timer" aria-live="off" dir="ltr">${esc(hhmmss(S.T))}</b>
      <span class="dcRpN">${esc(w(E, 'n', { n, m: N }))}</span><span class="dcRpS" role="status">${esc(text + (pz ? ' · ' + w(E, 'paused') : ''))}</span>
      <ol class="dcRpProg" aria-label="${esc(E.t('dc.ev.t'))}">${chips}</ol>
      <span class="dcRpC">${btn(E, pz ? 'resume' : 'pause', w(E, pz ? 'play' : 'pause'), 'btnP')}${btn(E, 'prev', w(E, 'prev'), 'btnG', n < 1)}${btn(E, 'next', w(E, 'next'), 'btnG', n >= N)}${btn(E, 'restart', w(E, 'restart'))}${btn(E, 'back', w(E, 'exit'))}
      <button type="button" class="btnG btnSm dcRpB" data-act="dcRpMin" aria-expanded="${!RP.min}">${esc(w(E, RP.min ? 'open' : 'min'))}</button></span><span class="dcRpKeys">${esc(w(E, 'keys'))}</span></div>`;
  }
  /* the chip in the Single line header while the replay runs */
  function mode(E){
    const S = state(E), ev = eventOf(E); if(!S || !ev) return '';
    return `<span class="dcRpMode"><b>${esc(w(E, 'mode', { t: hhmmss(S.T), n: S.n, m: ev.steps.length }))}</b>${btn(E, 'back', w(E, 'exit'))}</span>`;
  }
  /* the button that starts it (the Single line header, the Power events row) */
  function start(E, where){
    const ev = eventOf(E); if(!ev) return '';
    return where === 'sl' ? `<button type="button" class="btnG btnSm dcRpGo" data-act="dcRpStart" data-v="sl">${esc(w(E, 'btnT', { t: U.hhmm(stepAt(E, ev, 0)) }))}</button>`
      : `<button type="button" class="btnP btnSm dcRpGo" data-act="dcRpStart" data-v="events">${esc(w(E, 'btn'))}</button>`;
  }
  /* the banner and tiles stay on the present state while the replay runs, and say so */
  const now = E => `<span class="dcRpNow">${esc(w(E, 'now', { t: U.hhmm(E.nowMs()) }))}</span>`;
  const note = E => `<p class="dcRpNot">${esc(w(E, 'not', { t: U.hhmm(E.nowMs()) }))}</p>`;
  const legend = E => `<div class="dcLegend dcRpLeg"><span data-src="util">${esc(w(E, 'legU'))}</span><span data-src="gen">${esc(w(E, 'legG'))}</span><span data-src="batt">${esc(w(E, 'legB'))}</span><span data-src="off">${esc(w(E, 'legOff'))}</span></div>`;
  /* the view switch above the drawing on the Power events tab */
  const views = E => `<span class="dcRpViews" role="group" aria-label="${esc(w(E, 'view'))}">${['chain', 'single'].map(v =>
    `<button type="button" class="btnG btnSm" data-act="dcRpView" data-v="${v}" aria-pressed="${(RP.view || 'chain') === v}">${esc(E.t('dc.pc.tab.' + v))}</button>`).join('')}</span>`;
  /* a row of the ladder: the step the replay is on, the steps done, the steps to come */
  const rowAttr = (E, i) => { if(!on(E)) return ''; const n = RP.n; return ` data-rp="${i === n - 1 ? 'cur' : i < n ? 'done' : 'next'}"`; };
  const view = E => on(E) ? RP.view || 'chain' : null;

  /* ---------------------------------------------------------------- running it */
  function clear(){ if(RP && RP.iv){ clearInterval(RP.iv); RP.iv = null; } }
  function run(E){ clear(); if(!RP) return; RP.iv = setInterval(() => tick(window.EKO), STEP_MS); }
  function tick(E){
    if(!RP || !E || E.state.pageId !== 'dc-power'){ stop(E, true); return; }
    const N = total(E);
    if(RP.n < N) RP.n += 1;
    if(RP.n >= N){ RP.paused = true; clear(); }
    E.set({});
  }
  function begin(E, view){
    clear();
    RP = { n: 0, paused: false, min: false, view: view || 'chain', iv: null };
    run(E);
    E.set({ dcRp: 1, dcZoom: 1, dcWi: null, dcNd: null, dcHc: null, dcTrace: null, dcPcTab: view === 'sl' ? 'single' : 'events' });
  }
  function stop(E, quiet){
    clear(); RP = null;
    if(E && E.state) E.state.dcRp = null;
    if(!quiet && E) E.set({});
  }
  function seek(E, n, play){
    if(!RP) return;
    RP.n = Math.max(0, Math.min(total(E), n)); RP.paused = !play;
    if(play) run(E); else clear();
    E.set({});
  }
  function press(E, v){
    if(!RP) return;
    const N = total(E);
    if(v === 'pause'){ RP.paused = true; clear(); E.set({}); }
    else if(v === 'resume'){ if(RP.n >= N){ seek(E, 0, true); return; } RP.paused = false; run(E); E.set({}); }
    else if(v === 'prev') seek(E, RP.n - 1, false);
    else if(v === 'next') seek(E, RP.n + 1, false);
    else if(v === 'restart') seek(E, 0, true);
    else if(v === 'back') stop(E);
    else if(/^s\d+$/.test(v)) seek(E, +v.slice(1), false);
  }

  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcRpStart: el => begin(window.EKO, el.dataset.v === 'sl' ? 'sl' : 'chain'),
    dcRp: el => press(window.EKO, el.dataset.v),
    dcRpMin: () => { const E = window.EKO; if(!RP) return; RP.min = !RP.min; E.set({}); },
    dcRpView: el => { const E = window.EKO; if(!RP) return; RP.view = el.dataset.v === 'single' ? 'single' : 'chain'; E.set({}); }
  });

  /* Space pauses and plays, the arrows step, Esc leaves; only on this page and not while typing or in a dialog */
  if(typeof document !== 'undefined' && document.addEventListener){
    document.addEventListener('keydown', ev => {
      const E = window.EKO;
      if(!RP || !E || !E.state || E.state.pageId !== 'dc-power' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const a = document.activeElement;
      if(a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return;
      if(document.querySelector('[role="dialog"]:not(#assetpanel):not([hidden])') || document.querySelector('.ipop[aria-expanded="true"]')) return;
      if(ev.key === 'Escape'){ ev.preventDefault(); ev.stopImmediatePropagation(); stop(E); }
      else if(ev.key === ' ' || ev.code === 'Space'){ if(a && a.tagName === 'BUTTON' && !a.closest('.dcRp')) return; ev.preventDefault(); press(E, RP.paused ? 'resume' : 'pause'); }
      else if(ev.key === 'ArrowRight' || ev.key === 'ArrowLeft'){ ev.preventDefault(); press(E, ev.key === 'ArrowRight' ? 'next' : 'prev'); }
    }, { capture: true, signal: window.EKO_DASHBOARD_LIFETIME || undefined });
  }
  /* leaving the page, or the two tabs the replay runs on, ends it */
  const before = window.EKO_PLUGIN_AFTER;
  window.EKO_PLUGIN_AFTER = E => {
    if(before) before(E);
    if(RP && (E.state.pageId !== 'dc-power' || (E.state.dcPcTab !== 'events' && E.state.dcPcTab !== 'single'))) stop(E, true);
  };
  if(window.EKO_DASHBOARD_LIFETIME) window.EKO_DASHBOARD_LIFETIME.addEventListener('abort', () => { clear(); RP = null; }, { once: true });

  window.EKO_DC_RP = { halt: E => stop(E, true), on, state, flow, flowAttr, nodeState, lines, genState, bar, mode, start, now, note, legend, views, rowAttr, view };
})();
