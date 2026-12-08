/* ============================================================================
   REPORTING ENGINE — the data contract and the composition rules
   (D88 stage 1 · D89 stage 2 · D90 stage 3 · D91 stage 4).

   THE PRODUCT ARGUMENT: reports are generated inside the client's perimeter,
   from the SAME data layer the screens read, and every figure carries its
   basis. Two things never break: no number is produced by a language model
   (js/reports/narrate.js guards it), and no figure appears without its basis.

   CONTRACT
     ReportSpec  { templateId, siteKey, period:{kind, h?, n?}|null, params:{
                   alarmId?, assetId?, includeAlarms? } }
     ReportDoc   { id, version:1, lang, spec, templateId, titleKey, site,
                   period:{kind, from, to, labelKey, params}, generatedAt,
                   generatedAtLabel, generatedBy, basisVersions:{tariff,
                   emission, tariffProvisional, emissionProvisional},
                   provisional:[what], ekoVersion, sections:[Section],
                   dataQuality:[DQ], figures:{id:Figure}, narration:Narration|null }
     Section     { id, titleKey, status:'ok'|'missing'|'partial'|'locked',
                   missing?:{ reasonKey, params }, widgets:[RenderedWidget] }
     Figure      { id, value, unit, d, fmt, labelKey, basis:Basis,
                   sources:[srcId], flagged:bool }
     Basis       { from, to, windowKey, windowParams, sources:[srcId],
                   averagingKey?, tariff?:{id,version,rate,unit,provisional},
                   emission?:{id,factor,unit,provisional}, formulaKey? }
     DQ          { sourceId, state:'offline'|'stale'|'intermittent'|
                   'unconfirmed'|'degraded', from, to, noteKey, params }
     Narration   { status:'on'|'off'|'partial', adapter, reasonKey?,
                   summary?:Narrated, sections:{ sectionId:Narrated },
                   recommendations?:Narrated, rejections:[{sectionId, attempt,
                   numbers}] }
     Narrated    { text, sources:{ points:[srcId], windowKey, windowParams,
                   bases:[text] }, rejected?:bool }

   IMMUTABILITY (stage 3): a generated document is deep-frozen, stored under
   its id, and never edited; regenerating makes a new id. The audit trail
   records generation, export and narration rejections with user, time and
   parameters. GOVERNANCE: a section bound to a locked module or sub-module
   contributes nothing and says so.
   ============================================================================ */
window.EKO_R = (function(){
  'use strict';
  /* ADNOC lays each template's "adnoc" block over it (no gas, no IAQ, water-only utilities); every other project gets the template as written */
  const T = () => { const all = (window.EKO_REPORTS && window.EKO_REPORTS.templates) || {};
    if(!window.EKO_ADNOC) return all;
    const o = {}; Object.keys(all).forEach(k => { o[k] = all[k].adnoc ? Object.assign({}, all[k], all[k].adnoc) : all[k]; }); return o; };
  const pad = n => String(n).padStart(2, '0');
  const truncDec = (n, d) => {
    const x = Number(n); if (!isFinite(x)) return NaN;
    if (d <= 0) return Math.trunc(x + (x < 0 ? -1e-9 : 1e-9));
    const f = Math.pow(10, d);
    return Math.trunc(x * f + (x < 0 ? -1e-9 : 1e-9)) / f;
  };
  /* A reading is a finite number or it is MISSING: never "null", "NaN" or a
     silent 0. Zero and negatives are readings; null, NaN, ±Infinity, '' and
     non-numeric strings are not. */
  const MISSING = '—';
  const num = v => { const x = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); return Number.isFinite(x) ? x : null; };
  /* derived figures: any missing input makes the result missing (null × rate is not 0 AED) */
  const mul = (...xs) => { const n = xs.map(num); return n.includes(null) ? null : n.reduce((a, b) => a * b, 1); };
  const div = (a, b) => { const x = num(a), y = num(b); return x == null || !y ? null : x / y; };
  const fmt = (v, d) => {
    const x = num(v); if (x == null) return MISSING;
    const t = truncDec(x, d);
    return t.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  /* translator for document text: a missing parameter prints MISSING, not "null" */
  const clean = v => { if(!v) return v; const o = {}; for(const k in v){ const x = v[k]; o[k] = x == null || (typeof x === 'number' && !isFinite(x)) ? MISSING : x; } return o; };
  const tr = (E, lang) => (k, v) => E.t.call({ lang: lang || E.lang }, k, clean(v));
  const LS_STORE = 'eko-reports-v1', LS_AUDIT = 'eko-audit-v1', LS_REMOVED = 'eko-reports-removed-v1', STORE_CAP = 12, AUDIT_CAP = 300;

  /* The site's clock for printed times (the open project's timezone, named); the browser's in the prototype */
  const siteTimeOpts = () => { const tz = ((window.INJECTED_PROJECT_CONFIG || {}).site || {}).timezone; return tz ? { timeZone: tz, timeZoneName: 'short' } : {}; };
  /* Every Studio project writes into the same site object (EKO_DATA.marsa), so the library is kept per
     project id: one project's documents never list under another. The standalone prototype keeps the old key. */
  const projKey = () => { const id = (window.INJECTED_PROJECT_CONFIG || {}).projectId; return id ? ':' + id : ''; };
  /* a Studio project in real mode (static/js/data-map.js: realMode): figures are FIN readings only */
  const finMode = () => { const c = window.INJECTED_PROJECT_CONFIG; return !!(c && c.site) && c.demo !== true; };

  /* ---- sources: every id a figure can cite ------------------------------ */
  const SOURCES = {
    'meters.main': { labelKey:'rpSrc.mainMeters' },
    'bms':         { labelKey:'rpSrc.bms' },
    'pmu':         { labelKey:'rpSrc.pmu' },
    'alarms':      { labelKey:'rpSrc.alarms' },
    'assets':      { labelKey:'rpSrc.assets' },
    'cmms':        { labelKey:'rpSrc.cmms' },
    'meter.W-01':  { labelKey:'rpSrc.meterW01' },
    'meter.G-01':  { labelKey:'rpSrc.meterG01' },
    'meter.MW-03': { labelKey:'rpSrc.meterMW03' },
    'meter.KG-02': { labelKey:'rpSrc.meterKG02' },
    'model.opt':   { labelKey:'rpSrc.modelOpt' },
    'model.anom':  { labelKey:'rpSrc.modelAnom' },
    'bench':       { labelKey:'rpSrc.bench' },
    'model.fcst':  { labelKey:'rpSrc.modelFcst' }
  };

  /* ---- periods ---------------------------------------------------------- */
  const PERIODS = ['today', 'last6', 'last12', 'days3', 'week', 'month', 'prevMonth'];
  function period(E, p){
    const asOf = E.data.basis.asOf || '14:00';
    p = p || { kind:'today' };
    if(p.kind === 'today')     return { kind:'today', from:'00:00', to:asOf, labelKey:'rpWin.today', params:{ to:asOf } };
    if(p.kind === 'last')      return { kind:'last', h:p.h, from:null, to:asOf, labelKey:'rpWin.lastH', params:{ h:p.h, to:asOf } };
    if(p.kind === 'days')      return { kind:'days', n:p.n, from:null, to:asOf, labelKey:'rpWin.lastD', params:{ n:p.n } };
    if(p.kind === 'week')      return { kind:'week', from:null, to:asOf, labelKey:'rpWin.wtd', params:{ to:asOf } };
    if(p.kind === 'month')     return { kind:'month', from:E.data.basis.monthStart || '', to:asOf, labelKey:'rpWin.mtd', params:{ to:asOf } };
    if(p.kind === 'prevMonth') return { kind:'prevMonth', from:null, to:null, labelKey:'rpWin.prevMonth', params:{} };
    return { kind:'today', from:'00:00', to:asOf, labelKey:'rpWin.today', params:{ to:asOf } };
  }
  /* option id (panel form) ↔ period spec */
  const periodOf = id => ({ today:{ kind:'today' }, last6:{ kind:'last', h:6 }, last12:{ kind:'last', h:12 }, days3:{ kind:'days', n:3 }, week:{ kind:'week' }, month:{ kind:'month' }, prevMonth:{ kind:'prevMonth' } })[id] || { kind:'today' };
  const periodId = p => !p ? 'today' : p.kind === 'last' ? (p.h === 12 ? 'last12' : 'last6') : p.kind === 'days' ? 'days3' : p.kind;

  const basisFor = (E, o) => Object.assign({ from:'00:00', to:E.data.basis.asOf, windowKey:'rpWin.today', windowParams:{ to:E.data.basis.asOf } }, o || {});
  /* the project's currency (Dashboard Settings → FIN Config); the prototype's AED otherwise */
  const cur = E => (E.data.basis && E.data.basis.currency) || 'AED';
  const tariff = E => ({ id:E.data.basis.tariffId, version:E.data.basis.tariffVersion, rate:E.data.basis.aedPerKwh, unit:cur(E) + '/kWh', provisional:E.data.basis.tariffStatus === 'provisional' });
  const gasTariff = E => ({ id:E.data.basis.tariffId, version:E.data.basis.tariffVersion, rate:E.data.gas.tariffAedM3, unit:cur(E) + '/m³', provisional:E.data.basis.gasTariffStatus === 'provisional' });
  const emission = E => ({ id:E.data.basis.co2FactorId, factor:E.data.basis.co2KgPerKwh, unit:'kg CO₂/kWh', provisional:E.data.basis.co2FactorStatus === 'provisional' });
  const mtd = E => ({ from:E.data.basis.monthStart || '1', to:E.data.basis.asOf, windowKey:'rpWin.mtd', windowParams:{ to:E.data.basis.asOf } });
  const at = E => ({ from:E.data.basis.asOf, to:E.data.basis.asOf, windowKey:'rpWin.at', windowParams:{ t:E.data.basis.asOf } });

  /* ---- figure resolvers: id → figure. `win` says which report windows the
          figure is valid for: 'today' figures are period totals that only
          exist for today (no history feed yet, D31); 'fixed' figures state
          their own window and are valid in any report. ----------------------- */
  /* the Energy page's own sum (widgets.js powerPage sumArr): nothing reported, or only zeros, is no total */
  const sumOf = a => { const v = (a || []).map(num).filter(x => x != null); return !v.length || v.every(x => x === 0) ? null : v.reduce((s, x) => s + x, 0); };
  const pick = (a, b) => a != null ? a : b;
  /* The energy the Dashboard shows for the report window: today is the Site summary's figure (metrics);
     week, month and previous month are the Energy page's board totals (zoneWTD / zoneMTD / zonePrevMonth).
     The last-hours and last-days windows have no energy total, so those figures stay 'today' only. */
  function energyFor(E, per){
    const m = E.data.metrics || {}, pw = E.data.power || {}, el = E.data.energyLanding || {}, asOf = E.data.basis.asOf;
    if(per.kind === 'week') return { win:'fixed', kwh:sumOf(pw.zoneWTD), lbl:'wtd', basis:{ from:null, to:asOf, windowKey:'rpWin.wtd', windowParams:{ to:asOf } } };
    if(per.kind === 'month') return { win:'fixed', kwh:pick(sumOf(pw.zoneMTD), num(el.mtdKwh)), lbl:'mtd', basis:mtd(E) };
    if(per.kind === 'prevMonth') return { win:'fixed', kwh:pick(sumOf(pw.zonePrevMonth), num(pw.prevMonthKwh)), lbl:'prev', basis:{ from:null, to:null, windowKey:'rpWin.prevMonth', windowParams:{} } };
    const today = pick(num(m.energyTodayKwh), num(m.energyTodayMwh) == null ? null : num(m.energyTodayMwh) * 1000);
    /* ADNOC: no hourly energy or board history covers today on its FIN, so FIN's own daily kWh point (Data Mapping "Energy today") */
    return { win:'today', kwh:window.EKO_ADNOC ? pick(today, num(m.dailyEnergyKwh)) : today, lbl:'today', basis:{} };
  }
  const ENERGY_LBL = { today:['kEnergyToday', 'rpF.energyCostToday', 'rpF.co2Today'], wtd:['rpF.energyWtd', 'rpF.energyCostWtd', 'rpF.co2Wtd'],
    mtd:['pwMtd', 'rpF.energyCostMtd', 'pwCarbon'], prev:['pwPrevMonth', 'rpF.energyCostPrev', 'rpF.co2Prev'] };
  /* a small site's daily CO2 is kilograms: in tonnes at one decimal it would print 0.0 */
  const co2Of = (E, kwh) => { const kg = mul(kwh, E.data.basis.co2KgPerKwh);
    return kg != null && Math.abs(kg) < 1000 ? { value:kg, unit:'kg CO₂' } : { value:kg == null ? null : kg / 1000, unit:'t CO₂' }; };

  /* ADNOC: Energy Saving over the REPORT's window (never the dashboard's selected period): kwh = the four Energy Saving points'
     daily Saving (data-map.js energyLanding.savingDays); cost = the four Cost points' daily values (savingCostDays, the
     cost_impact_* mappings' FIN history), summed over the same days by the same rule. Cost is FIN's own value, never Saving × a
     rate. today / last hours = today; days N = the last N days; week = Monday to today; month = the 1st to today; prevMonth =
     that calendar month. No reading in the window: null (a dash), for each category and for the totals. */
  const SAVING_CATS = ['hvac', 'idle', 'imbalance', 'pf'];
  function savingFor(E, per){
    const el = E.data.energyLanding || {}, sd = el.savingDays, cd = el.savingCostDays, sv = window.EKO_SAVING, ref = sd || cd;
    if(!ref || !sv) return { kwh:null, cost:null, byPoint:{}, costByPoint:{} };
    const d = (y, m, day) => new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
    const y = +ref.today.slice(0, 4), m = +ref.today.slice(5, 7) - 1, day = +ref.today.slice(8, 10);
    const r = per.kind === 'month' ? sv.range('month1', ref.today)
      : per.kind === 'prevMonth' ? { from:d(y, m - 1, 1), to:d(y, m, 0) }
      : per.kind === 'week' ? sv.range('week', ref.today)
      : per.kind === 'days' ? { from:d(y, m, day - (per.n || 1) + 1), to:ref.today }
      : sv.range('day', ref.today);
    const s = sd ? sv.total(sd, r) : null, c = cd ? sv.total(cd, r) : null;
    return { kwh:s ? s.kwh : null, cost:c ? c.kwh : null, byPoint:s ? s.byPoint : {}, costByPoint:c ? c.byPoint : {}, range:r };
  }
  const SAVING_LBL = { today:'rpF.energyCostToday', days:'rpF.energyCostPeriod', week:'rpF.energyCostWtd', month:'rpF.energyCostMtd', prevMonth:'rpF.energyCostPrev' };
  const savingCostFig = (E, per, labelKey) => ({ win:'fixed', value:savingFor(E, per).cost, unit:cur(E), d:1, labelKey:labelKey || SAVING_LBL[per.kind] || 'rpF.energyCostToday',
    sources:['meters.main'], basis:basisFor(E, { sources:['meters.main'], windowKey:per.labelKey, windowParams:per.params || {} }) });

  const FIG = {
    'metrics.energyTodayMwh': (E, per) => { const en = energyFor(E, per);
      return { win:en.win, value:en.kwh, unit:'kWh', d:1, labelKey:ENERGY_LBL[en.lbl][0], sources:['meters.main'], basis:basisFor(E, Object.assign({ sources:['meters.main'] }, en.basis)) }; },
    'metrics.waterTodayM3':   E => ({ win:'today', value:E.data.metrics.waterTodayM3, unit:'m³', d:1, labelKey:'kWaterToday', sources:['meter.W-01'], basis:basisFor(E, { sources:['meter.W-01'] }) }),
    'metrics.gasTodayM3':     E => ({ win:'today', value:E.data.metrics.gasTodayM3, unit:'m³', d:1, labelKey:'kGasToday', sources:['meter.G-01'], basis:basisFor(E, { sources:['meter.G-01'] }) }),
    'metrics.comfortIndex':   E => ({ win:'today', value:E.data.metrics.comfortIndex, unit:'', d:1, labelKey:'kComfortIdx', sources:['bms'], basis:basisFor(E, { sources:['bms'], averagingKey:E.data.basis.averagingKey }) }),
    'metrics.iaq':            E => ({ win:'today', value:E.data.metrics.iaq, unit:'', d:1, labelKey:'kIaq', sources:['bms'], basis:basisFor(E, { sources:['bms'], averagingKey:E.data.basis.averagingKey }) }),
    /* in kW, as the Dashboard shows it: a 42 kW site in MW at one decimal would print 0.0 (the id keeps stored documents valid) */
    'metrics.loadNowMw':      E => ({ win:'fixed', value:pick(num(E.data.metrics.loadNowKw), num(E.data.metrics.loadNowMw) == null ? null : num(E.data.metrics.loadNowMw) * 1000), unit:'kW', d:1, labelKey:'kLoadNow', sources:['pmu'], basis:basisFor(E, Object.assign({ sources:['pmu'] }, at(E))) }),
    'metrics.peakTodayMw':    E => ({ win:'today', value:E.data.metrics.peakTodayKw != null ? E.data.metrics.peakTodayKw : (E.data.metrics.peakTodayMw != null ? E.data.metrics.peakTodayMw * 1000 : null), unit:'kW', d:1, labelKey:'pwPeak', sources:['pmu'], basis:basisFor(E, { sources:['pmu'], averagingKey:E.data.basis.averagingKey }) }),
    /* the latest reading of the Power factor mapping (data-map.js puts it on the Energy page's pf KPI), as FIN gives it; two decimals as that page shows */
    'metrics.pfNow':          E => ({ win:'fixed', value:pick(num(E.data.metrics.pfNow), num(((E.data.energyLanding.kpis || []).find(k => k.key === 'pf') || {}).gaugeVal)), unit:'', d:2, labelKey:'kPfNow', sources:['pmu'], basis:basisFor(E, Object.assign({ sources:['pmu'] }, at(E))) }),
    'energy.currentKw':       E => ({ win:'fixed', value:E.data.energyLanding.currentKw, unit:'kW', d:1, labelKey:'pwCurrentCons', sources:['pmu'], basis:basisFor(E, Object.assign({ sources:['pmu'] }, at(E))) }),
    'energy.baselineKw':      E => ({ win:'fixed', value:E.data.energyLanding.baselineKw, unit:'kW', d:1, labelKey:'rpF.baseline', sources:['model.opt'], basis:basisFor(E, { sources:['model.opt'], windowKey:'rpWin.baseline', windowParams:{} }) }),
    'energy.mtdKwh':          E => ({ win:'fixed', value:E.data.energyLanding.mtdKwh, unit:'kWh', d:1, labelKey:'pwMtd', sources:['meters.main'], basis:basisFor(E, Object.assign({ sources:['meters.main'] }, mtd(E))) }),
    /* the Energy page's own month cards (sum of the boards' zoneMTD / zonePrevMonth, as widgets.js powerPage), whatever the report window */
    'energy.monthToDateKwh':  E => { const en = energyFor(E, { kind:'month' });
      return { win:'fixed', value:en.kwh, unit:'kWh', d:1, labelKey:'pwHeroNow.monthly', sources:['meters.main'], basis:basisFor(E, Object.assign({ sources:['meters.main'] }, en.basis)) }; },
    'energy.prevMonthTotalKwh': E => { const en = energyFor(E, { kind:'prevMonth' });
      return { win:'fixed', value:en.kwh, unit:'kWh', d:1, labelKey:'pwHeroPrev.monthly', sources:['meters.main'], basis:basisFor(E, Object.assign({ sources:['meters.main'] }, en.basis)) }; },
    'power.prevMonthKwh':     E => ({ win:'fixed', value:E.data.power.prevMonthKwh, unit:'kWh', d:1, labelKey:'pwPrevMonth', sources:['meters.main'], basis:basisFor(E, { sources:['meters.main'], from:null, to:null, windowKey:'rpWin.prevMonth', windowParams:{} }) }),
    'energy.performancePct':  E => ({ win:'fixed', value:E.data.energyLanding.performancePct, unit:'%', d:1, labelKey:'rpF.performance', sources:['model.opt'], basis:basisFor(E, Object.assign({ sources:['model.opt'] }, mtd(E))) }),
    'power.contractedKw':     E => ({ win:'fixed', value:E.data.metrics.contractedKw, unit:'kW', d:0, labelKey:'rpF.contracted', sources:['meters.main'], basis:basisFor(E, { sources:['meters.main'], windowKey:'rpWin.contract', windowParams:{} }) }),
    /* derived: tariff */
    /* from the kWh, not energyTodayMwh: that one is truncated to 0.1 MWh and would drop up to 99 kWh from the cost */
    'derived.energyCostTodayAed': (E, per) => { if(window.EKO_ADNOC) return savingCostFig(E, per); const en = energyFor(E, per), v = mul(en.kwh, E.data.basis.aedPerKwh);
      return { win:en.win, value:v, unit:cur(E), d:1, labelKey:ENERGY_LBL[en.lbl][1], sources:['meters.main'], basis:basisFor(E, Object.assign({ sources:['meters.main'], tariff:tariff(E), formulaKey:'rpFx.kwhTimesTariff' }, en.basis)) }; },
    'derived.energyCostMtdAed':   E => { if(window.EKO_ADNOC) return savingCostFig(E, period(E, { kind:'month' }), 'rpF.energyCostMtd'); const v = mul(E.data.energyLanding.mtdKwh, E.data.basis.aedPerKwh);
      return { win:'fixed', value:v, unit:cur(E), d:1, labelKey:'rpF.energyCostMtd', sources:['meters.main'], basis:basisFor(E, Object.assign({ sources:['meters.main'], tariff:tariff(E), formulaKey:'rpFx.kwhTimesTariff' }, mtd(E))) }; },
    'derived.energyCostPrevMonthAed': E => { if(window.EKO_ADNOC) return savingCostFig(E, period(E, { kind:'prevMonth' }), 'rpF.energyCostPrev'); const v = mul(E.data.power.prevMonthKwh, E.data.basis.aedPerKwh);
      return { win:'fixed', value:v, unit:cur(E), d:1, labelKey:'rpF.energyCostPrev', sources:['meters.main'], basis:basisFor(E, { sources:['meters.main'], tariff:tariff(E), formulaKey:'rpFx.kwhTimesTariff', from:null, to:null, windowKey:'rpWin.prevMonth', windowParams:{} }) }; },
    'derived.avoidableAedMo':     E => { const v = mul(E.data.metrics.avoidableKwhMo, E.data.basis.aedPerKwh);
      return { win:'fixed', value:v, unit:cur(E), d:1, labelKey:'rpF.avoidableMo', sources:['model.opt'], basis:basisFor(E, Object.assign({ sources:['model.opt'], tariff:tariff(E), formulaKey:'rpFx.kwhTimesTariff' }, mtd(E))) }; },
    /* ADNOC's Energy Saving section (its templates' "adnoc" block): the report window's Saving and the Cost points' total */
    'derived.savingKwh':          (E, per) => ({ win:'fixed', value:savingFor(E, per).kwh, unit:'kWh', d:1, labelKey:'esTotal', sources:['meters.main'],
      basis:basisFor(E, { sources:['meters.main'], windowKey:per.labelKey, windowParams:per.params || {} }) }),
    'derived.savingCostAed':      (E, per) => savingCostFig(E, per, 'ewrTotalCost'),
    'derived.wasteAedMtd':        E => { const v = mul(E.data.energyLanding.wasteTotalKwh, E.data.basis.aedPerKwh);
      return { win:'fixed', value:v, unit:cur(E), d:1, labelKey:'rpF.wasteMtd', sources:['model.opt'], basis:basisFor(E, Object.assign({ sources:['model.opt'], tariff:tariff(E), formulaKey:'rpFx.kwhTimesTariff' }, mtd(E))) }; },
    /* derived: emission */
    'derived.co2TodayT':          (E, per) => {
      /* ADNOC, today: the Carbon point's own kg/h readings summed hour by hour (data-map.js co2TodayKg), not kWh × factor */
      if(window.EKO_ADNOC && per.kind === 'today'){ const kg = num(E.data.metrics.co2TodayKg);
        return { win:'today', value:kg != null && kg >= 1000 ? kg / 1000 : kg, unit:kg != null && kg >= 1000 ? 't CO₂' : 'kg CO₂', d:1, labelKey:'rpF.co2Today', sources:['meters.main'], basis:basisFor(E, { sources:['meters.main'] }) }; }
      const en = energyFor(E, per), c = co2Of(E, en.kwh);
      return { win:en.win, value:c.value, unit:c.unit, d:1, labelKey:ENERGY_LBL[en.lbl][2], sources:['meters.main'], basis:basisFor(E, Object.assign({ sources:['meters.main'], emission:emission(E), formulaKey:'rpFx.kwhTimesFactor' }, en.basis)) }; },
    /* ADNOC's Energy performance "Carbon emission" card: the CO₂ Today figure itself (the Carbon point's kg/h history summed
       over the window, data-map.js co2TodayKg), under the card's own label; never a second carbon calculation */
    'derived.co2WindowKg':        (E, per) => Object.assign({}, FIG['derived.co2TodayT'](E, per), { labelKey:'pwCarbon' }),
    'derived.co2MtdT':            E => { const v = mul(E.data.energyLanding.mtdKwh, E.data.basis.co2KgPerKwh, 0.001);
      return { win:'fixed', value:v, unit:'t CO₂', d:1, labelKey:'pwCarbon', sources:['meters.main'], basis:basisFor(E, Object.assign({ sources:['meters.main'], emission:emission(E), formulaKey:'rpFx.kwhTimesFactor' }, mtd(E))) }; },
    'derived.co2PrevMonthT':      E => { const v = mul(E.data.power.prevMonthKwh, E.data.basis.co2KgPerKwh, 0.001);
      return { win:'fixed', value:v, unit:'t CO₂', d:1, labelKey:'rpF.co2Prev', sources:['meters.main'], basis:basisFor(E, { sources:['meters.main'], emission:emission(E), formulaKey:'rpFx.kwhTimesFactor', from:null, to:null, windowKey:'rpWin.prevMonth', windowParams:{} }) }; },
    /* water / gas */
    /* the history total; else the live total_water reading the Site summary shows (metrics.waterTodayM3) */
    'water.todayM3':      E => ({ win:'today', value:pick(num(E.data.water.todayM3), num(E.data.metrics.waterTodayM3)), unit:'m³', d:1, labelKey:'kWaterToday', sources:['meter.W-01'], basis:basisFor(E, { sources:['meter.W-01'] }) }),
    'water.tankVolumeM3': E => ({ win:'fixed', value:E.data.water.tankVolumeM3, unit:'m³', d:1, labelKey:'rpF.tankVolume', sources:['bms'], basis:basisFor(E, Object.assign({ sources:['bms'] }, at(E))) }),
    /* the Days of autonomy point when it is mapped (water_autonomy_days); else tank volume over the average daily draw */
    'derived.waterAutonomyDays': E => { const w = E.data.water; const v = pick(num(w.autonomyDays), div(w.tankVolumeM3, w.avgDrawM3Day));   /* the data layer fills avgDrawM3Day (static/js/data-map.js) */
      return { win:'fixed', value:v, unit:'d', d:1, labelKey:'rpF.autonomy', sources:['bms','meter.W-01'], basis:basisFor(E, Object.assign({ sources:['bms','meter.W-01'], formulaKey:'rpFx.volumeOverDraw' }, at(E))) }; },
    'water.meterUptimePct': E => ({ win:'fixed', value:E.data.water.meter.uptimePct, unit:'%', d:1, labelKey:'rpF.meterUptime', sources:['meter.W-01'], basis:basisFor(E, { sources:['meter.W-01'], from:null, windowKey:'rpWin.lastD', windowParams:{ n:30 } }) }),
    'gas.todayM3':        E => ({ win:'today', value:E.data.gas.todayM3, unit:'m³', d:1, labelKey:'kGasToday', sources:['meter.G-01'], basis:basisFor(E, { sources:['meter.G-01'] }) }),
    'gas.mtdM3':          E => ({ win:'fixed', value:E.data.gas.mtdM3, unit:'m³', d:1, labelKey:'rpF.gasMtd', sources:['meter.G-01'], basis:basisFor(E, Object.assign({ sources:['meter.G-01'] }, mtd(E))) }),
    'gas.avg7M3':         E => ({ win:'fixed', value:E.data.gas.avg7M3, unit:'m³/d', d:1, labelKey:'rpF.gasAvg7', sources:['meter.G-01'], basis:basisFor(E, { sources:['meter.G-01'], from:null, windowKey:'rpWin.lastD', windowParams:{ n:7 } }) }),
    'derived.gasCostMtdAed': E => { const v = mul(E.data.gas.mtdM3, E.data.gas.tariffAedM3);
      return { win:'fixed', value:v, unit:cur(E), d:1, labelKey:'rpF.gasCostMtd', sources:['meter.G-01'], basis:basisFor(E, Object.assign({ sources:['meter.G-01'], tariff:gasTariff(E), formulaKey:'rpFx.m3TimesTariff' }, mtd(E))) }; },
    /* alarms (counts derive from the one list) */
    'alarms.open':     E => ({ win:'fixed', value:E.data.alarms.length, unit:'', d:0, labelKey:'rpF.alarmsOpen', sources:['alarms'], basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) }),
    'alarms.critical': E => ({ win:'fixed', value:E.data.alarms.filter(a => a.sev === 'critical').length, unit:'', d:0, labelKey:'rpSev.critical', sources:['alarms'], basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) }),
    'alarms.high':     E => ({ win:'fixed', value:E.data.alarms.filter(a => a.sev === 'high').length, unit:'', d:0, labelKey:'rpSev.high', sources:['alarms'], basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) }),
    'alarms.medium':   E => ({ win:'fixed', value:E.data.alarms.filter(a => a.sev === 'medium').length, unit:'', d:0, labelKey:'rpSev.medium', sources:['alarms'], basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) }),
    'alarms.acked':    E => ({ win:'fixed', value:E.data.alarms.filter(a => a.ack).length, unit:'', d:0, labelKey:'rpF.alarmsAcked', sources:['alarms'], basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) }),
    'derived.ackRatePct': E => { const n = E.data.alarms.length, k = E.data.alarms.filter(a => a.ack).length;
      return { win:'fixed', value:n ? k / n * 100 : null, unit:'%', d:1, labelKey:'rpF.ackRate', sources:['alarms'], basis:basisFor(E, Object.assign({ sources:['alarms'], formulaKey:'rpFx.ackedOverOpen' }, at(E))) }; },
    'alarms.oldestH':  E => ({ win:'fixed', value:E.data.alarms.length ? Math.max(...E.data.alarms.map(a => a.ageH)) : null, unit:'h', d:0, labelKey:'rpF.oldest', sources:['alarms'], basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) }),
    'alarms.inWindow': (E, per) => { const h = hoursOf(per); return { win:'fixed', value:E.data.alarms.filter(a => a.ageH <= h).length, unit:'', d:0, labelKey:'rpF.alarmsRaised', sources:['alarms'], basis:basisFor(E, { sources:['alarms'], from:null, windowKey:'rpWin.lastH', windowParams:{ h, to:E.data.basis.asOf } }) }; },
    /* assets / work orders */
    'assets.inAlarm':  E => ({ win:'fixed', value:E.alarmCounts().assets.length, unit:'', d:0, labelKey:'rpF.assetsInAlarm', sources:['assets'], basis:basisFor(E, Object.assign({ sources:['assets'] }, at(E))) }),
    'assets.stale':    E => ({ win:'fixed', value:E.data.assets.filter(a => a.st === 'stale').length, unit:'', d:0, labelKey:'rpF.assetsStale', sources:['assets'], basis:basisFor(E, Object.assign({ sources:['assets'] }, at(E))) }),
    'wo.open':         E => ({ win:'fixed', value:E.data.assets.reduce((s, a) => s + (a.wos || 0), 0), unit:'', d:0, labelKey:'rpF.woOpen', sources:['cmms'], basis:basisFor(E, Object.assign({ sources:['cmms'] }, at(E))) }),
    'wo.raisedToday':  E => ({ win:'fixed', value:E.data.assets.reduce((s, a) => s + (a.activity || []).filter(w => w[2] === 'today').length, 0), unit:'', d:0, labelKey:'rpF.woToday', sources:['cmms'], basis:basisFor(E, { sources:['cmms'] }) }),
    /* spaces */
    'spaces.comfortPct':  E => ({ win:'fixed', value:E.data.spaces.comfortPct, unit:'%', d:1, labelKey:'rpF.comfortPct', sources:['bms'], basis:basisFor(E, Object.assign({ sources:['bms'] }, at(E))) }),
    'spaces.occupiedPct': E => ({ win:'fixed', value:E.data.spaces.occupiedPct, unit:'%', d:0, labelKey:'rpF.occupiedPct', sources:['bms'], basis:basisFor(E, Object.assign({ sources:['bms'] }, at(E))) }),
    /* incident (needs params.alarmId) */
    'incident.impactAedMo': (E, per, params) => { const a = E.data.alarms.find(x => x.id === params.alarmId); if(!a || a.impactAedMo == null) return null;
      return { win:'fixed', value:a.impactAedMo, unit:cur(E), d:0, labelKey:'rpF.impactMo', sources:['model.opt'], basis:basisFor(E, { sources:['model.opt'], from:null, to:null, windowKey:'rpWin.monthlyEst', windowParams:{} }) }; },
    'incident.ageH': (E, per, params) => { const a = E.data.alarms.find(x => x.id === params.alarmId); if(!a) return null;
      return { win:'fixed', value:a.ageH, unit:'h', d:a.ageH < 1 ? 1 : 0, labelKey:'rpF.alarmAge', sources:['alarms'], basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) }; },
    /* forecast (sub-module locked on this site: the section says so) */
    'fcst.monthEndMwh': E => ({ win:'fixed', value:E.data.fcst.monthEndMwh == null ? null : E.data.fcst.monthEndMwh * 1000, unit:'kWh', d:0, labelKey:'rpF.monthEnd', sources:['model.fcst'], basis:basisFor(E, { sources:['model.fcst'], from:null, to:null, windowKey:'rpWin.monthEnd', windowParams:{} }) })
  };
  /* ---- why a Studio figure has no value: the FIN points that feed it (data-map.js keys; 'X*' = any
          key starting with X; [] = no FIN source in the Studio) and the project rate it needs ---------- */
  const EN = ['Hourly_E*', 'current_month'], HR = ['Hourly_E*'], WA = ['total_water', 'Total_Water_Consumption_his'], GA = ['total_gas', 'Total_Gas_Consumption_his'];
  const RATE = { tariff: E => E.data.basis.aedPerKwh, factor: E => E.data.basis.co2KgPerKwh, gasTariff: E => (E.data.gas || {}).tariffAedM3 };
  const WHY = {
    'metrics.energyTodayMwh': { fin:HR }, 'energy.mtdKwh': { fin:EN }, 'energy.monthToDateKwh': { fin:EN }, 'energy.prevMonthTotalKwh': { fin:EN }, 'power.prevMonthKwh': { fin:EN },
    'derived.energyCostTodayAed': { fin:HR, rate:'tariff' }, 'derived.energyCostMtdAed': { fin:EN, rate:'tariff' }, 'derived.energyCostPrevMonthAed': { fin:EN, rate:'tariff' },
    'derived.co2TodayT': { fin:HR, rate:'factor' }, 'derived.co2MtdT': { fin:EN, rate:'factor' }, 'derived.co2PrevMonthT': { fin:EN, rate:'factor' },
    'metrics.comfortIndex': { fin:['comfort_compliance'] }, 'spaces.comfortPct': { fin:['comfort_compliance'] }, 'metrics.iaq': { fin:['iaq_index'] },
    'metrics.loadNowMw': { fin:['hourly_energy', 'current_month'] }, 'energy.currentKw': { fin:['hourly_energy', 'current_month'] },
    'metrics.peakTodayMw': { fin:['peak_demand', 'Peak_Demand_his'] }, 'energy.performancePct': { fin:['energy_performance'] },
    'metrics.pfNow': { fin:['power_factor'] }, 'water.tankVolumeM3': { fin:['water_tank_fill', 'water_tank_capacity'] }, 'derived.waterAutonomyDays': { fin:['water_autonomy_days'] }, 'water.meterUptimePct': { fin:[] },
    'water.todayM3': { fin:WA }, 'metrics.waterTodayM3': { fin:WA },
    'gas.todayM3': { fin:GA }, 'gas.mtdM3': { fin:GA }, 'gas.avg7M3': { fin:GA }, 'metrics.gasTodayM3': { fin:GA }, 'derived.gasCostMtdAed': { fin:GA, rate:'gasTariff' }
  };
  function whyMissing(E, id){
    if(!finMode()) return null;
    const st = ((E.data.integrations || [])[0] || {}).st;
    if(st && st !== 'Live') return { key:'rpWhy.connection', params:{ st } };
    const w = WHY[id] || {};
    if(w.rate && num(RATE[w.rate](E)) == null) return { key:'rpWhy.rate', params:{ what:E.t('rpWhy.' + w.rate) } };
    if(w.fin && !w.fin.length) return { key:'rpWhy.noSource', params:{} };
    const p = (window.DashboardData || {}).power;
    if(w.fin && p){
      const keys = Object.keys(p).concat(Object.keys(p.power_history || {}));
      const mapped = w.fin.some(k => k.endsWith('*') ? keys.some(x => x.startsWith(k.slice(0, -1))) : keys.includes(k));
      /* boards fed by their own FIN point (Settings → Power boards) feed energy without a key in the poll */
      if(!mapped && !((w.fin === EN || w.fin === HR) && ((E.data.power || {}).zones || []).length)) return { key:'rpWhy.notMapped', params:{ keys:w.fin.join(', ').replace(/\*/g, '…') } };
    }
    return { key:'rpWhy.noReading', params:{} };
  }

  const hoursOf = per => per.kind === 'last' ? per.h : per.kind === 'days' ? per.n * 24 : per.kind === 'week' ? 24 * 7 : per.kind === 'month' || per.kind === 'prevMonth' ? 24 * 31 : 24;

  /* ---- source labels: registry ids, and any meter by id (D96) ------------ */
  /* The prototype cites its sample meters by id. A site that has no such meter (every Studio project
     in real mode) reads water and gas from its FIN mapping (total_water / total_gas), so it is cited
     as that, never as another site's meter. */
  const FIN_TOTALS = { 'meter.W-01':'rpSrc.waterFin', 'meter.MW-03':'rpSrc.waterFin', 'meter.G-01':'rpSrc.gasFin', 'meter.KG-02':'rpSrc.gasFin' };
  function sourceLabel(E, id, lang){
    const t = (k, v) => E.t.call({ lang: lang || E.lang }, k, v);
    if(FIN_TOTALS[id] && !(E.data.meters || []).some(x => 'meter.' + x.id === id)) return t(FIN_TOTALS[id]);
    if(/^meter\./.test(id)){ const mid = id.slice(6); const m = (E.data.meters || []).find(x => x.id === mid);
      return t('rpSrc.meter', { id: mid }) + (m ? ' · ' + ((lang || E.lang) === 'ar' ? (m.nameAr || m.nameEn) : m.nameEn) : ''); }
    return t((SOURCES[id] || {}).labelKey || id);
  }
  /* ---- data quality: every source that was not clean in the window.
          Meter states come from E.data.meters — the SAME array the Energy
          page's Meter status panel renders (D96): one source, no disagreement. */
  function dataQuality(E){
    const out = [], asOf = E.data.basis.asOf;
    if(E.state.offline) out.push({ sourceId:'bms', state:'offline', from:E.state.offlineSince || '', to:asOf, noteKey:'rpDQ.offline', params:{} });
    else if(E.state.degraded) out.push({ sourceId:'bms', state:'degraded', from:E.state.degradedSince || '', to:asOf, noteKey:'rpDQ.degraded', params:{ src:E.state.degradedSrc || '' } });
    (E.data.meters || []).forEach(m => {
      if(m.quality === 'ok') return;
      const since = E.lang === 'ar' ? (m.sinceAr || m.sinceEn || '') : (m.sinceEn || '');
      if(m.quality === 'intermittent') out.push({ sourceId:'meter.' + m.id, state:'intermittent', from:since || '00:00', to:asOf, noteKey:'rpDQ.intermittent', params:{ got:m.intervalsGot, total:m.intervalsTotal, up:m.uptimePct, target:m.targetPct } });
      else if(m.quality === 'offline'){ const age = (m.sinceAgeH || 0) < 48 ? E.t('ageH', { n:Math.round(m.sinceAgeH || 0) }) : E.fmtAge(m.sinceAgeH || 0);
        out.push({ sourceId:'meter.' + m.id, state:'offline', from:since, to:asOf, noteKey:'rpDQ.meterOffline', params:{ age } }); }
      else if(m.quality === 'unconfirmed') out.push({ sourceId:'meter.' + m.id, state:'unconfirmed', from:since, to:asOf, noteKey:'rpDQ.unconfirmed', params:{} });
    });
    const stale = (E.data.assets || []).filter(a => a.st === 'stale');
    if(stale.length) out.push({ sourceId:'assets', state:'stale', from:stale[0].staleH != null ? stale[0].staleH + ' h' : '', to:asOf, noteKey:'rpDQ.staleAssets', params:{ n:stale.length, ids:stale.map(a => a.id).join(', ') } });
    return out;
  }

  /* ---- governance: locked modules and sub-modules contribute nothing ----- */
  function lockedIds(E){
    const out = new Set();
    (E.nav.modules || []).forEach(m => { if(m.locked) out.add(m.id); (m.subs || []).forEach(s => { if(s.locked) out.add(s.id); }); });
    return out;
  }

  /* ---- ids: immutable per generation --------------------------------------- */
  let seq = 0;
  function newId(){ const d = new Date(); seq++;
    return 'RPT-' + d.getFullYear() + pad(d.getMonth()+1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '-' + String(seq).padStart(3,'0'); }

  const has = (E, path) => { try{ return path.split('.').reduce((o, k) => o == null ? o : o[k], E.data) != null; }catch(e){ return false; } };
  const L = (E, en, ar) => E.lang === 'ar' ? (ar || en) : en;

  /* ---- the shared alarms section (appended when the ask says "with alarms") */
  const ALARMS_SECTION = { id:'alarms', titleKey:'rpS.alarms', widgets:[{ type:'table.alarms' }] };

  /* TEMPORARY (ADNOC report debugging; remove once the live values are confirmed): every input of Energy Cost, Power
     Factor, Water and the tank figures, as the browser received it from FIN and as the report printed it. Key names and
     values only: no point ids, addresses or credentials. Open the browser console and generate the report. */
  function debugAdnoc(E, tpl, per, figures){
    const pw = (window.DashboardData || {}).power || {}, his = pw.power_history || {}, el = E.data.energyLanding || {}, w = E.data.water || {};
    const raw = k => k in pw ? { value:pw[k], type:pw[k] === null ? 'null' : typeof pw[k] } : 'not in the FIN response (not mapped, or not polled yet)';
    const shown = id => figures[id] ? figures[id].value : 'not in this report';
    const sd = el.savingDays, s = savingFor(E, per);
    const inRange = d => s.range && d >= s.range.from && d <= s.range.to;
    const daysOf = x => { const days = {};
      if(x) Object.keys(x.days).filter(inRange).sort().forEach(d => { days[d] = { total:x.days[d].kwh, points:x.days[d].n + '/' + x.points,
        readings:Object.keys(x.byPoint || {}).reduce((o, k) => { o[k.replace(/_his$/, '')] = (x.byPoint[k] || {})[d] || 'no reading'; return o; }, {}) }; });
      return days; };
    console.info('[EKO report] ' + tpl.id + ' · window ' + per.kind, {
      energyCost:{ savingHistoryKeys:Object.keys(his).filter(k => /^energy_saving_.*_his$/.test(k)), costHistoryKeys:Object.keys(his).filter(k => /^cost_impact_.*_his$/.test(k)),
        siteToday:sd ? sd.today : null, range:s.range || null, dailySaving:daysOf(sd), dailyCost:daysOf(el.savingCostDays), periodSavingKwh:s.kwh, periodCost:s.cost,
        printed:Object.keys(figures).filter(k => /Cost|saving/.test(k)).map(k => k + ' = ' + figures[k].value) },
      energyToday:{ hourlyEnergyHistory:'Hourly_Energy_Consumption_his' in his, fromHistory:E.data.metrics.energyTodayKwh, daily_energy:raw('daily_energy'), dailyEnergyKwh:E.data.metrics.dailyEnergyKwh,
        printed:shown('metrics.energyTodayMwh'), carbonTodayKg:E.data.metrics.co2TodayKg, carbonPrinted:shown('derived.co2WindowKg') },
      powerFactor:{ fin:raw('power_factor'), kpiGauge:((el.kpis || []).find(k => k.key === 'pf') || {}).gaugeVal, metricsPfNow:E.data.metrics.pfNow, printed:shown('metrics.pfNow') },
      water:{ total_water:raw('total_water'), historyKeys:Object.keys(his).filter(k => /water/i.test(k)), waterFromHourly:!!(window.INJECTED_PROJECT_CONFIG || {}).waterFromHourly,
        historyToday:w.todayM3, liveToday:E.data.metrics.waterTodayM3, printed:shown('water.todayM3'),
        hourly:(th => th ? { mappedAs:th.source === 'totalizer' ? 'Cumulative water meter (differenced)' : 'Water use per hour (values used as they are)', unit:th.unit || 'none from FIN', siteHour:th.now,
          todayReadings:th.readings, todayHours:Object.keys(th.hours).filter(k => k.startsWith(th.now.slice(0, 10))).reduce((o, k) => { o[k.slice(11) + 'h'] = th.hours[k]; return o; }, {}), dayTotal:th.dayTotal,
          hint:(r => { const v = Object.keys(r).sort().map(k => r[k]); const rises = v.length > 2 && v.every((x, i) => !i || x >= v[i - 1]);
            return th.source === 'totalizer' && v.length > 2 && !rises ? 'readings go up and down: this looks like hourly volumes, map it under "Water use per hour"'
              : th.source === 'hourly' && rises && v[0] > 10 * Math.max(0.001, v[v.length - 1] - v[0]) ? 'readings only rise and are large: this looks like a meter total, map it under "Cumulative water meter"' : 'consistent with the mapping'; })(th.readings) } : 'no hourly water history: map WATER_CONSUMPTION_HOURLY under History, then save and reconnect')(w.totalizerHours) },
      tank:{ water_tank_fill:raw('water_tank_fill'), water_tank_capacity:raw('water_tank_capacity'), water_autonomy_days:raw('water_autonomy_days'),
        volumePrinted:shown('water.tankVolumeM3'), autonomyPrinted:shown('derived.waterAutonomyDays') }
    });
  }

  /* The report window as site-clock hours 'YYYY-MM-DD HH', oldest first, ending at the hour of `nowKey` (the hourly water
     table). today = 00:00 to now; last N h; days N from midnight; week from Monday; month from the 1st; prevMonth whole. */
  function windowHours(nowKey, per){
    const y = +nowKey.slice(0, 4), m = +nowKey.slice(5, 7) - 1, d = +nowKey.slice(8, 10), h = +nowKey.slice(11, 13);
    const now = Date.UTC(y, m, d, h), dow = (new Date(Date.UTC(y, m, d)).getUTCDay() + 6) % 7;
    const start = per.kind === 'last' ? now - ((per.h || 1) - 1) * 36e5 : per.kind === 'days' ? Date.UTC(y, m, d - (per.n || 1) + 1)
      : per.kind === 'week' ? Date.UTC(y, m, d - dow) : per.kind === 'month' ? Date.UTC(y, m, 1) : per.kind === 'prevMonth' ? Date.UTC(y, m - 1, 1) : Date.UTC(y, m, d);
    const end = per.kind === 'prevMonth' ? Date.UTC(y, m, 1) - 36e5 : now, out = [];
    for(let t = start; t <= end; t += 36e5) out.push(new Date(t).toISOString().slice(0, 13).replace('T', ' '));
    return out;
  }

  /* ---- build ------------------------------------------------------------- */
  function build(E, spec){
    const tpl = T()[spec.templateId];
    if(!tpl) throw new Error('EKO_R: unknown template ' + spec.templateId);
    const params = spec.params || {};
    const per = period(E, spec.period || tpl.defaultPeriod);
    const dq = dataQuality(E);
    const flagged = new Set(dq.map(d => d.sourceId));
    const locked = lockedIds(E);
    const figures = {};
    const fig = id => {
      if(figures[id]) return figures[id];
      let r = null; try{ r = FIG[id] ? FIG[id](E, per, params) : null; }catch(e){ r = null; }   /* E15: a figure whose data the site does not have is left out, never a broken report; an empty value keeps its dash */
      if(!r) return null;
      const value = num(r.value);
      const f = Object.assign({ id }, r, { value, fmt: fmt(value, r.d) });
      f.flagged = (f.sources || []).some(s => flagged.has(s));
      if(value == null){ const why = whyMissing(E, id); if(why){ f.missingKey = why.key; f.missingParams = why.params; } }
      figures[id] = f; return f;
    };
    const alarmRows = (hours, filter) => E.data.alarms.filter(a => a.ageH <= hours && (!filter || filter(a)));
    const incident = params.alarmId ? E.data.alarms.find(a => a.id === params.alarmId) : null;
    const asset = incident ? E.data.assets.find(a => a.id === incident.asset) : (params.assetId ? E.data.assets.find(a => a.id === params.assetId) : null);

    const sectionDefs = tpl.sections.slice();
    if(params.includeAlarms && !sectionDefs.some(s => s.id === 'alarms')) sectionDefs.push(ALARMS_SECTION);

    const sections = sectionDefs.map(s => {
      const lockedBy = (s.module && locked.has(s.module)) ? s.module : (s.sub && locked.has(s.sub)) ? s.sub : null;
      if(lockedBy) return { id:s.id, titleKey:s.titleKey, status:'locked', missing:{ reasonKey:'rpMiss.locked', params:{ module:E.t(s.moduleLabelKey || ('mod' + lockedBy[0].toUpperCase() + lockedBy.slice(1))) } }, widgets:[] };
      const missing = (s.requires || []).filter(p => !has(E, p));
      if(missing.length) return { id:s.id, titleKey:s.titleKey, status:'missing', missing:{ reasonKey:s.missingKey || 'rpMiss.noData', params:{ what:missing.join(', ') } }, widgets:[] };
      if(s.needsIncident && !incident) return { id:s.id, titleKey:s.titleKey, status:'missing', missing:{ reasonKey:'rpMiss.noAlarm', params:{} }, widgets:[] };
      const unavailable = [];
      const widgets = s.widgets.map(w => {
        if(w.type === 'figures'){
          const items = w.items.map(fig).filter(Boolean);
          const ok = items.filter(f => f.win === 'fixed' || per.kind === 'today');
          items.filter(f => !ok.includes(f)).forEach(f => unavailable.push(E.t(f.labelKey)));
          return Object.assign({}, w, { figures: ok });
        }
        if(w.type === 'chart.line'){
          /* a Studio project has no sample load24hMw: the viewer timeline's hourly load (kW, last 25 h) is the same FIN data */
          const tl = w.series === 'load24hMw' && !E.data[w.series] && E.data.timeline24 && (E.data.timeline24.kw || []).some(v => num(v) != null);
          const series = tl ? E.data.timeline24.kw : E.data[w.series];
          return Object.assign({}, w, tl ? { unit:'kW' } : {}, { values: series || null, sources:w.sources || ['pmu'], basis: basisFor(E, { sources:w.sources || ['pmu'], averagingKey:E.data.basis.averagingKey }) }); }
        if(w.type === 'table.alarms'){ const hours = w.hours || hoursOf(per);
          const filter = w.scope === 'asset' && asset ? (a => a.asset === asset.id && (!incident || a.id !== incident.id)) : w.scope === 'unacked' ? (a => !a.ack) : w.scope === 'acked' ? (a => !!a.ack) : null;
          return Object.assign({}, w, { rows: alarmRows(hours, filter), hours }); }
        if(w.type === 'table.boards') return Object.assign({}, w, { rows: E.data.power.boards, basis: basisFor(E, Object.assign({ sources:['pmu'] }, at(E))) });
        if(w.type === 'table.waste') return Object.assign({}, w, { rows: E.data.energyLanding.kpis, tariff: tariff(E), basis: basisFor(E, Object.assign({ sources:['model.opt'], tariff:tariff(E), formulaKey:'rpFx.kwhTimesTariff' }, mtd(E))) });
        /* ADNOC: Energy Saving by category over the report window: each category's Saving (kWh) and its Cost point (currency), then
           the totals; a category with no reading in the window is a dash, never 0 and never another point's value */
        if(w.type === 'table.saving'){
          const s = savingFor(E, per), v = (o, k) => o[k] ? o[k].kwh : null;
          const rows = SAVING_CATS.map(c => [E.t('rpCat.' + c), v(s.byPoint, 'energy_saving_' + c), v(s.costByPoint, 'cost_impact_' + c)]);
          rows.push([E.t('rpRow.total'), s.kwh, s.cost]);
          return { type:'table', labelKey:w.labelKey, head:[E.t('rpCol.category'), 'kWh', cur(E)], rows, dp:1,
            basis:basisFor(E, { sources:['meters.main'], windowKey:per.labelKey, windowParams:per.params || {} }) };
        }
        if(w.type === 'table.anom') return Object.assign({}, w, { rows: (E.data.anom || {}).items || [], tariff: tariff(E), basis: basisFor(E, Object.assign({ sources:['model.anom'], tariff:tariff(E), formulaKey:'rpFx.kwhTimesTariff' }, mtd(E))) });
        if(w.type === 'table.bench') return Object.assign({}, w, { rows: benchRows(E), basis: basisFor(E, Object.assign({ sources:['bench'] }, mtd(E))) });
        if(w.type === 'status.leak'){ const l = E.data.water.leak; return Object.assign({}, w, { ready: num(l.nightsCollected) != null && num(l.nightsNeeded) != null && l.nightsCollected >= l.nightsNeeded, params:{ got:l.nightsCollected, need:l.nightsNeeded } }); }
        if(w.type === 'period.energy'){
          return Object.assign({}, w, { available: per.kind === 'today', figures: per.kind === 'today' ? [fig('metrics.energyTodayMwh'), fig('derived.energyCostTodayAed'), fig('derived.co2TodayT')].filter(Boolean) : [] });
        }
        /* generic tables: rows are localised at build time — the document is
           a fixed artefact in one language */
        if(w.type === 'table.alarmsBySys'){
          const sys = {}; E.data.alarms.forEach(a => { const k = a.sys; sys[k] = sys[k] || { n:0, crit:0, high:0, med:0, ack:0 }; sys[k].n++; sys[k][a.sev === 'critical' ? 'crit' : a.sev === 'high' ? 'high' : 'med']++; if(a.ack) sys[k].ack++; });
          return { type:'table', labelKey:w.labelKey, head:[E.t('rpCol.system'), E.t('rpF.alarmsOpen'), E.t('rpSev.critical'), E.t('rpSev.high'), E.t('rpSev.medium'), E.t('rpF.alarmsAcked')],
            rows:Object.keys(sys).map(k => [k, sys[k].n, sys[k].crit, sys[k].high, sys[k].med, sys[k].ack]), basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) };
        }
        if(w.type === 'table.wo'){
          const rows = []; E.data.assets.forEach(a => (a.activity || []).forEach(x => { if(!w.scope || (w.scope === 'asset' && asset && a.id === asset.id) || (w.scope === 'today' && x[2] === 'today') || (w.scope === 'alarmAssets' && a.st === 'alarm')) rows.push([x[0], a.id, x[1], x[2], E.t('rpWost.' +x[3])]); }));
          return { type:'table', labelKey:w.labelKey, head:[E.t('rpCol.wo'), E.t('colAssetId'), E.t('rpCol.what'), E.t('rpCol.when'), E.t('rpCol.state')], rows, emptyKey:'rpEmpty.wo', basis:basisFor(E, Object.assign({ sources:['cmms'] }, at(E))) };
        }
        /* ADNOC: water per hour from the totalizer (data-map.js water.totalizerHours); an hour with no reading, after a gap or a
           reset is a dash; the total only when every hour of the window has a value */
        if(w.type === 'table.waterHourly'){
          const th = E.data.water && E.data.water.totalizerHours, keys = th ? windowHours(th.now, per) : [];
          const unit = (th && th.unit) || MISSING, vals = keys.map(k => typeof th.hours[k] === 'number' ? th.hours[k] : null);
          const days = new Set(keys.map(k => k.slice(0, 10))).size > 1, hh = n => pad(n % 24) + ':00';
          const rows = keys.map((k, i) => [(days ? k.slice(0, 10) + ' ' : '') + hh(+k.slice(11)) + '–' + hh(+k.slice(11) + 1), vals[i] == null ? MISSING : vals[i], unit]);
          if(rows.length) rows.push([E.t('rpRow.total'), vals.every(v => v != null) ? Math.round(vals.reduce((s, v) => s + v, 0) * 1000) / 1000 : MISSING, unit]);
          return { type:'table', labelKey:w.labelKey, head:[E.t('rpCol.hour'), E.t('rpCol.waterCons'), E.t('rpXl.unit')], rows, dp:2, emptyKey:'rpEmpty.waterHourly',
            basis:basisFor(E, { sources:['meter.W-01'], windowKey:per.labelKey, windowParams:per.params || {} }) };
        }
        if(w.type === 'table.utilAlarms'){
          const src = w.kind === 'gas' ? E.data.gas : E.data.water;
          return { type:'table', labelKey:w.labelKey, head:[E.t('rpCol.sev'), E.t('rpCol.what'), E.t('rpCol.where'), E.t('rpCol.age'), E.t('rpCol.note')],
            rows:(src.alarms || []).map(a => [E.t('rpSev.' +a.sev), L(E, a.tEn, a.tAr), L(E, a.locEn, a.locAr), a.age, L(E, a.noteEn, a.noteAr)]), basis:basisFor(E, { sources:[w.kind === 'gas' ? 'meter.G-01' : 'meter.W-01'] }) };
        }
        if(w.type === 'table.service'){
          const rows = E.data.assets.filter(a => a.st === 'alarm' || a.wos).map(a => [a.id, L(E, a.typeEn, a.typeAr), L(E, a.zone, a.zoneAr), a.svc || '–', a.wos || 0, a.wost ? E.t('rpWost.' +a.wost) : '–']);
          return { type:'table', labelKey:w.labelKey, head:[E.t('colAssetId'), E.t('rpCol.type'), E.t('rpCol.where'), E.t('rpCol.lastService'), E.t('rpCol.woOpen'), E.t('rpCol.state')], rows, basis:basisFor(E, Object.assign({ sources:['assets','cmms'] }, at(E))) };
        }
        if(w.type === 'table.stale'){
          const rows = E.data.assets.filter(a => a.st === 'stale').map(a => [a.id, L(E, a.typeEn, a.typeAr), L(E, a.zone, a.zoneAr), E.fmtAge(a.staleH)]);
          return { type:'table', labelKey:w.labelKey, head:[E.t('colAssetId'), E.t('rpCol.type'), E.t('rpCol.where'), E.t('rpCol.silentFor')], rows, emptyKey:'rpEmpty.stale', basis:basisFor(E, Object.assign({ sources:['assets'] }, at(E))) };
        }
        if(w.type === 'kv.alarm' && incident){
          const a = incident;
          return { type:'kv', labelKey:w.labelKey, rows:[[E.t('rpCol.alarm'), a.id], [E.t('colAssetId'), a.asset], [E.t('rpCol.sev'), E.t('rpSev.' +a.sev)], [E.t('rpCol.where'), E.loc(a)], [E.t('rpCol.what'), L(E, a.techEn, a.techAr)], [E.t('rpCol.plain'), E.loc(a, 'plain')], [E.t('rpCol.raised'), a.raised], [E.t('rpCol.age'), E.fmtAge(a.ageH)], [E.t('rpCol.ack'), a.ack ? E.t('ackShort', { time:a.ack.time, who:a.ack.who }) : E.t('rpVal.notAcked')], [E.t('rpCol.system'), a.sys]],
            basis:basisFor(E, Object.assign({ sources:['alarms'] }, at(E))) };
        }
        if(w.type === 'kv.asset' && asset){
          const a = asset;
          return { type:'kv', labelKey:w.labelKey, rows:[[E.t('colAssetId'), a.id], [E.t('rpCol.type'), L(E, a.typeEn, a.typeAr)], [E.t('rpCol.where'), L(E, a.level, a.levelAr) + ' · ' + L(E, a.zone, a.zoneAr)], [E.t('rpCol.make'), a.make || '–'], [E.t('rpCol.serial'), a.serial || '–'], [E.t('rpCol.lastService'), a.svc || '–'], [E.t('rpCol.cafm'), a.cafm || '–'], [E.t('rpCol.woOpen'), String(a.wos || 0)]]
              .concat((a.params || []).map(p => [p[0] + ' (' + p[1] + ')', p[2]])),
            basis:basisFor(E, Object.assign({ sources:['assets','bms'] }, at(E))) };
        }
        if(w.type === 'table.lifecycle' && incident){
          return { type:'table', labelKey:w.labelKey, head:[E.t('rpCol.step'), E.t('rpCol.when'), E.t('rpCol.state')], rows:incident.lifecycle.map(l => [E.t('rpLc.' +l[0].toLowerCase().replace(/\s+/g, '')), l[1], E.t(l[2] ? 'rpVal.done' : 'rpVal.pending')]), basis:basisFor(E, Object.assign({ sources:['alarms','cmms'] }, at(E))) };
        }
        /* E15: a handover's PDF: the notes are the handover itself (js/handover.js) */
        if(w.type === 'text.notes' && params.handoverId && window.EKO_HO){ const lines = window.EKO_HO.notesFor(E, params.handoverId); if(lines) return { type:'text', labelKey:w.labelKey, lines }; }
        if(w.type === 'text.notes') return { type:'text', labelKey:w.labelKey, textKey:'rpEmpty.notes' };
        return Object.assign({}, w);
      }).filter(Boolean);
      const partial = widgets.some(w => w.type === 'period.energy' && !w.available) || unavailable.length > 0;
      const missingP = unavailable.length ? { reasonKey:'rpMiss.notForWindow', params:{ what:unavailable.join(', '), window:E.t(per.labelKey, per.params) } }
        : partial ? { reasonKey:'rpMiss.noHistory', params:{ n: per.n || 0 } } : null;
      return { id:s.id, titleKey:s.titleKey, status: partial ? 'partial' : 'ok', missing: missingP, widgets };
    });
    /* only figures that actually appear in the document stay in the map —
       the narration context and the XLSX read from it */
    const shown = new Set();
    sections.forEach(s => s.widgets.forEach(w => (w.figures || []).forEach(f => shown.add(f.id))));
    Object.keys(figures).forEach(id => { if(!shown.has(id)) delete figures[id]; });
    if(window.EKO_ADNOC && typeof console !== 'undefined') debugAdnoc(E, tpl, per, figures);
    const now = new Date();
    const b = E.data.basis;
    const provisional = [];
    if(b.tariffStatus === 'provisional') provisional.push('tariff');
    if(b.co2FactorStatus === 'provisional') provisional.push('emission');
    if(b.gasTariffStatus === 'provisional') provisional.push('gasTariff');
    const titleParams = incident ? { asset: incident.asset } : {};
    return {
      id: newId(), version: 1, lang: E.lang, spec: JSON.parse(JSON.stringify(spec)), templateId: tpl.id, titleKey: tpl.titleKey, titleParams,
      site: { key: E.data.key, nameEn: E.data.nameEn, nameAr: E.data.nameAr },
      period: per, generatedAt: now.toISOString(), generatedAtLabel: now.toLocaleString(E.lang === 'ar' ? 'ar-AE' : 'en-GB', siteTimeOpts()),
      generatedBy: (E.data.user && (E.lang === 'ar' ? E.data.user.nameAr : E.data.user.name)) || '',
      basisVersions: { tariff: [b.tariffId, b.tariffVersion].filter(x => x != null && x !== '').join(' ') || null, emission: b.co2FactorId != null && b.co2FactorId !== '' ? b.co2FactorId : null, tariffProvisional: b.tariffStatus === 'provisional', emissionProvisional: b.co2FactorStatus === 'provisional' },
      provisional, ekoVersion: window.EKO_VERSION || '', sources: tpl.sources, sections, dataQuality: dq, figures, narration: null,
      plain: !!window.EKO_ADNOC,   /* ADNOC: value or an em dash, no basis lines or missing-data explanations (render.js, export.js) */
      demoData: window.INJECTED_PROJECT_CONFIG?.dashboard?.mode === 'hybrid'   /* Live + Demo: the report says some figures are demo */
    };
  }

  /* basis line text for a figure/widget (the one honest sentence). A
     provisional tariff or factor is SAID to be provisional, every time. */
  /* a rate that is not configured reads "—", not "— AED/kWh" */
  const tariffText = (t, x) => t('rpB.tariff', { id:x.id, v:x.version || '', rate:fmt(x.rate, 2), unit:num(x.rate) == null ? '' : x.unit }).trim() + (x.provisional ? ' ' + t('rpB.prov') : '');
  const emissionText = (t, x) => t('rpB.emission', { id:x.id, f:fmt(x.factor, 2), unit:num(x.factor) == null ? '' : x.unit }).trim() + (x.provisional ? ' ' + t('rpB.prov') : '');
  function basisText(E, b, flagged, lang){
    const t = tr(E, lang), parts = [];
    if(b.windowKey) parts.push(t(b.windowKey, b.windowParams || {}));
    if(b.sources && b.sources.length) parts.push([...new Set(b.sources.map(s => sourceLabel(E, s, lang)))].join(' + '));
    if(b.averagingKey) parts.push(t(b.averagingKey));
    if(b.tariff) parts.push(tariffText(t, b.tariff));
    if(b.emission) parts.push(emissionText(t, b.emission));
    if(b.formulaKey) parts.push(t(b.formulaKey));
    if(flagged) parts.push(t('rpB.flagged'));
    return parts.join(' · ');
  }

  /* ---- immutability: deep freeze + store --------------------------------- */
  function deepFreeze(o){ if(o && typeof o === 'object' && !Object.isFrozen(o)){ Object.freeze(o); Object.keys(o).forEach(k => deepFreeze(o[k])); } return o; }
  let docs = null, docsKey = null;
  function loadStore(){ if(docs && docsKey === projKey()) return docs; docsKey = projKey(); try{ docs = JSON.parse(localStorage.getItem(LS_STORE + docsKey) || '[]'); }catch(e){ docs = []; }
    /* E15: the "morning-brief" template became the Morning report ("brief" now names the Brief); a document kept before keeps its content and takes the new name */
    docs.forEach(d => { if(d.templateId === 'morning-brief'){ d.templateId = 'morning-report'; d.titleKey = 'rpT.morningReport'; } });
    docs.forEach(deepFreeze); return docs; }
  function saveStore(){ try{ localStorage.setItem(LS_STORE + docsKey, JSON.stringify(docs)); }catch(e){} }
  /* Removal is SOFT (D92): a document is immutable and its id stays unique
     and citable; "remove" hides it from the library, is audited, and can be
     restored. Hard deletion is a server-side retention decision. */
  let removed = null, removedKey = null;
  function loadRemoved(){ if(removed && removedKey === projKey()) return removed; removedKey = projKey(); try{ removed = new Set(JSON.parse(localStorage.getItem(LS_REMOVED + removedKey) || '[]')); }catch(e){ removed = new Set(); } return removed; }
  function saveRemoved(){ try{ localStorage.setItem(LS_REMOVED + removedKey, JSON.stringify([...removed])); }catch(e){} }
  const store = {
    put(doc){ loadStore(); deepFreeze(doc); docs.unshift(doc); if(docs.length > STORE_CAP) docs.length = STORE_CAP; saveStore(); return doc; },
    get(id){ return loadStore().find(d => d.id === id) || null; },
    list(opts){ const r = loadRemoved(); return loadStore().filter(d => (opts && opts.removed) ? true : !r.has(d.id)); },
    isRemoved(id){ return loadRemoved().has(id); },
    remove(E, id){ loadRemoved().add(id); saveRemoved(); audit(E, 'report.remove', id, {}); },
    restore(E, id){ loadRemoved().delete(id); saveRemoved(); audit(E, 'report.restore', id, {}); },
    clear(){ loadStore(); docs = []; saveStore(); }
  };
  /* ---- audit ------------------------------------------------------------- */
  let auditLog = null;
  function loadAudit(){ if(auditLog) return auditLog; try{ auditLog = JSON.parse(localStorage.getItem(LS_AUDIT) || '[]'); }catch(e){ auditLog = []; } return auditLog; }
  function audit(E, action, reportId, params){
    loadAudit();
    const e = { t:new Date().toISOString(), user:(E.data.user && E.data.user.name) || '', action, reportId:reportId || null, params:params || {} };
    auditLog.unshift(e); if(auditLog.length > AUDIT_CAP) auditLog.length = AUDIT_CAP;
    try{ localStorage.setItem(LS_AUDIT, JSON.stringify(auditLog)); }catch(err){}
    return e;
  }
  const auditFor = id => loadAudit().filter(e => e.reportId === id);

  /* ---- title of a document ------------------------------------------------ */
  const title = (E, doc, lang) => E.t.call({ lang: lang || doc.lang }, doc.titleKey, doc.titleParams || {});

  /* ---- generate: build → narrate → freeze → store → audit → notify -------- */
  async function generate(E, spec){
    const doc = build(E, spec);
    if(window.EKO_RN) await window.EKO_RN.narrate(E, doc);
    store.put(doc);
    audit(E, 'report.generate', doc.id, { templateId:doc.templateId, period:doc.period.kind, params:spec.params || {}, narration:doc.narration ? doc.narration.status : 'off', lang:doc.lang });
    if(window.EKO_NOTIF){
      window.EKO_NOTIF.add({ type:'report.ready', params:{ report: title(E, doc) + ' · ' + doc.id, id: doc.id }, source:{ kind:'report', id:doc.id }, actorId:(E.data.user && E.data.user.name) || 'system' });
    }
    return doc;
  }

  /* E15: a site benchmarked against its design (bench.design) has no ready rows; they are made here from the same
     systems, as Wh per m² against the design band, so the executive report renders on every site */
  function benchRows(E){
    const b = E.data.bench || {}; if(Array.isArray(b.rows)) return b.rows;
    const d = b.design, area = (E.data.energyModel || {}).floorAreaM2; if(!d || !Array.isArray(d.systems) || !area) return [];
    const tol = (d.tolPct || 5) / 100, wh = mwh => Math.round(mwh * 1e6 / area);
    return d.systems.map(x => { const p = x.designMwh ? (x.actualMwh / x.designMwh - 1) * 100 : 0, n = E.t('rpB.vsDesign', { p: (p > 0 ? '+' : '') + Math.round(p) });
      return { sysEn: x.sysEn, sysAr: x.sysAr, whm2: wh(x.actualMwh), bandLo: wh(x.designMwh * (1 - tol)), bandHi: wh(x.designMwh * (1 + tol)), noteEn: n, noteAr: n }; });
  }

  /* E15: THE delivery path: audit, then the notification with its deep link (a handover, the scheduled Brief) */
  function deliver(E, notif, action, id){
    if(action) audit(E, action, id || notif.type, notif.params || {});
    if(window.EKO_NOTIF) return window.EKO_NOTIF.add(notif);
    return null;
  }

  return { siteTimeOpts, build, generate, deliver, period, periodOf, periodId, PERIODS, dataQuality, basisText, sourceLabel, fmt, num, mul, div, tr, MISSING, tariffText, emissionText, SOURCES, FIG, templates: T, store, audit, auditFor, title, lockedIds, hoursOf };
})();
