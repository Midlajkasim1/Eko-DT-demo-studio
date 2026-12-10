(function () {
  'use strict';
  if (!window.DASHBOARD_OVERLAY) return;

  /* Keep reads from a closed dashboard out of the next project's data. */
  var instance = window.__ekoDataMapInstance = (window.__ekoDataMapInstance || 0) + 1;
  var lifetime = window.EKO_DASHBOARD_LIFETIME;
  function current() { return !lifetime?.aborted && instance === window.__ekoDataMapInstance; }
  function revision() { return window.INJECTED_PROJECT_CONFIG?.revision || 0; }
  var historyRevision = revision();

  /* Energy Saving by period (widgets.js energyModPanel). `days` is energyLanding.savingDays:
     'YYYY-MM-DD' (site calendar) → { kwh: the Energy Saving points' daily Saving summed, n: how many points reported that day,
     pts: each point's own Saving that day }; `metrics` lists the points with history.
     Day = today; Week = Monday to today (report-api.js uses this too); 1 Month = the 1st of this month to today; 6 Months =
     the 1st of the month five months back to today (six calendar months, the reach of the backend's history query);
     Custom = both dates, inclusive. */
  window.EKO_SAVING = {
    RATE: 0.3,   /* client-confirmed: Energy Cost = Saving kWh × 0.3 */
    range: function (period, today, from, to) {
      var y = +today.slice(0, 4), m = +today.slice(5, 7) - 1;
      var first = function (back) { return new Date(Date.UTC(y, m - back, 1)).toISOString().slice(0, 10); };
      if (period === 'week') {
        var d = +today.slice(8, 10), dow = (new Date(Date.UTC(y, m, d)).getUTCDay() + 6) % 7;   /* Monday = 0 */
        return { from: new Date(Date.UTC(y, m, d - dow)).toISOString().slice(0, 10), to: today };
      }
      if (period === 'month1') return { from: first(0), to: today };
      if (period === 'month6') return { from: first(5), to: today };
      if (period === 'custom') return /^\d{4}-\d{2}-\d{2}$/.test(from || '') && /^\d{4}-\d{2}-\d{2}$/.test(to || '') && from <= to ? { from: from, to: to } : null;
      return { from: today, to: today };
    },
    /* kwh/cost are null when no day in the range has a reading (never 0); `complete` counts days every point reported.
       `byPoint`: the same range for each point in sd.metrics, by the same rules (null when that point has no reading).
       Full precision: only the display rounds (widgets.js). The 1e6 step drops float noise (7.05 × 0.3 = 2.1149999…), nothing more. */
    total: function (sd, r) {
      var to = r.to > sd.today ? sd.today : r.to;   /* days after today have no reading yet */
      var days = to < r.from ? 0 : Math.round((Date.parse(to) - Date.parse(r.from)) / 864e5) + 1;
      var kwh = 0, withData = 0, complete = 0, pt = {}, rate = this.RATE;
      var exact = function (x) { return Math.round(x * 1e6) / 1e6; };
      var close = function (sum, n) { return n ? { kwh: exact(sum), cost: exact(sum * rate), withData: n } : { kwh: null, cost: null, withData: 0 }; };
      (sd.metrics || []).forEach(function (k) { pt[k] = { sum: 0, n: 0 }; });
      Object.keys(sd.days).forEach(function (d) {
        if (d < r.from || d > to) return;
        kwh += sd.days[d].kwh; withData++;
        if (sd.days[d].n === sd.points) complete++;
        Object.keys(sd.days[d].pts || {}).forEach(function (k) { if (pt[k]) { pt[k].sum += sd.days[d].pts[k]; pt[k].n++; } });
      });
      var byPoint = {};
      Object.keys(pt).forEach(function (k) { byPoint[k] = close(pt[k].sum, pt[k].n); });
      var all = close(kwh, withData);
      return { kwh: all.kwh, cost: all.cost, days: days, withData: withData, complete: complete, byPoint: byPoint };
    }
  };

  /* The open project's site (DashboardOverlay.tsx injects it from the saved settings) */
  function siteInfo() {
    return (window.INJECTED_PROJECT_CONFIG && window.INJECTED_PROJECT_CONFIG.site) || null;
  }
  function siteTimezone() {
    var info = siteInfo();
    return (info && info.timezone) || 'Asia/Dubai';
  }

  /* The site data is the prototype's Marsa Al Arab fixture: the structure every page renders, and
     sample figures. In the Studio (a project injected) the dashboard is in REAL mode unless the
     project turns Demo figures on: it shows only FIN readings and the project's own settings.
     Without an injected project (the standalone prototype) everything stays as it was. */
  var injected = window.INJECTED_PROJECT_CONFIG || null;
  var dashboard = injected && injected.dashboard;
  var realMode = !!(injected && injected.site) && (dashboard
    ? dashboard.mode !== 'demo' || dashboard.template === 'neutral'
    : injected.demo !== true);
  // a sample data set with demo figures off: FIN where it reports, the sample everywhere else
  // Dashboard Setup's "Live + Demo" is the same rule
  var sampleFill = realMode && (dashboard ? dashboard.mode === 'hybrid' : !!injected.sampleData);
  /* Set only by a project's own saved setting (DashboardOverlay injects it); absent is off */
  var hospitalHvac = !!(injected && injected.hospitalHvac === true);
  var fixtureSite = (function () {
    var site = window.EKO_DATA && window.EKO_DATA.marsa, info = siteInfo();
    return !info || (!!info.finProject && !!site && info.finProject === site.finProject);
  })();

  (function applySiteIdentity() {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    var info = siteInfo();
    if (!site || !info) return;
    var name = info.displayName || (fixtureSite ? '' : info.name);
    if (name) {
      site.nameEn = name; site.nameAr = name;
      // the top bar names the site from its portfolio row
      var row = (window.EKO_DATA.portfolio || []).find(function (p) { return p.key === site.key; });
      if (row) { row.nameEn = name; row.nameAr = name; }
    }
    if (realMode && !sampleFill) clearFixtureFigures(site);
    if (realMode) applyReportingBasis(site, injected.basis || {});
    if (realMode) clearFixtureServices(site);
  })();

  /* REAL mode: the prototype's people, systems and estate are not this project's.
     - user: the Studio has no dashboard sign-in, so no name (reports say "—"); not "Arman Y."
     - integrations: the actual FIN connection (state, points, last data), not a sample BMS row
     - CMMS and AI narration: none connected, so nothing is raised or written by a simulator
     - sites: only this project; the sample estate (other sites' figures) is empty */
  function clearFixtureServices(site) {
    site.user = Object.assign({}, site.user, { name: '', nameAr: '' });
    site.integrations = [{ name: 'EKO' + (siteInfo().finProject ? ' · ' + siteInfo().finProject : ''), proto: '', st: 'Connecting', hb: '', pts: '' }];
    var D = window.EKO_DATA || {};
    // the top bar reads the 'marsa' row, which a sample data set's site takes over
    if (Array.isArray(D.portfolio)) D.portfolio = D.portfolio.filter(function (p) { return p.key === site.key || p.key === 'marsa'; });
    if (D.estate && Array.isArray(D.estate.sites)) D.estate.sites = [];
    if (sampleFill) {
      site.features = Object.assign({}, site.features, { control: 'off' });
      return;
    }
    site.features = Object.assign({}, site.features, { cmms: 'none', llm: 'none', control: 'off' });
    // adapters are chosen when the app starts, which may already have happened
    if (window.EKO && window.EKO_CMMS) window.EKO_CMMS.init(window.EKO);
    if (window.EKO_LLM && window.EKO_LLM.use) window.EKO_LLM.use('none');
  }

  /* The FIN integration row: what the backend actually reports */
  function finIntegration(patch) {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!realMode || !site || !site.integrations || !site.integrations[0]) return;
    Object.assign(site.integrations[0], patch);
    paint();
  }
  function hhmm() { var n = siteNow(); return String(n.h).padStart(2, '0') + ':' + String(n.min).padStart(2, '0'); }

  /* REAL mode: every sample figure FIN does not replace is cleared, for every project (Marsa's too,
     whose fixture figures are not FIN readings either). Lists start empty and fill from FIN;
     modules with no FIN source at all (forecast, benchmark) are hidden. */
  function clearFixtureFigures(site) {
    if (site.metrics) { site.metrics.contractedKw = null; site.metrics.baselineKw = null; }
    site.load24hMw = null;
    site.alarms = [];
    site.assets = [];
    site.meters = [];   // the prototype's meter register and its data-quality states (no FIN source)
    if (site.power) {
      var pw = site.power;
      pw.prevMonthKwh = null; pw.contractedMw = null; pw.peakAvgKw = null;
      pw.subview = null; pw.bva = null; pw.pmuChips = [];
      pw.heroCharts = { current: null, peak: null, month: null };
      pw.boards = []; pw.zones = []; pw.zonesAr = []; pw.zoneHues = [];
      pw.zoneHourly = []; pw.pmus = []; pw.peakSeries = [];
      pw.peakLast24 = []; pw.peakWeekly = []; pw.peakMonthly = [];
    }
    if (site.anom) { site.anom.items = []; site.anom.flaggedKwhToday = null; }
    if (site.fcst) { site.fcst.monthEndMwh = null; site.fcst.peakMwh = null; site.fcst.peakPct = null; }
    if (site.bench) { site.bench.rows = []; site.bench.siteWhm2 = null; }
    site.entitlements = site.entitlements || {};
    site.entitlements.modules = Object.assign({}, site.entitlements.modules,
      { 'energy.fcst': 'hidden', 'energy.bench': 'hidden' });
  }

  /* REAL mode: costs and CO2 use only the rates saved for this project (Dashboard Settings → FIN
     Config); a rate it did not set is null, so every figure that needs it reads "—". The report
     window is the site clock now, not the prototype's fixed "14:00" and "1 Sep". */
  function applyReportingBasis(site, b) {
    var basis = site.basis = site.basis || {};
    var rate = b.energyTariff == null ? null : b.energyTariff;
    var factor = b.co2Factor == null ? null : b.co2Factor;
    basis.currency = b.currency || 'AED';
    // with sampleFill, a rate the project did not set keeps the sample's
    if (rate != null || !sampleFill) {
      basis.aedPerKwh = rate;
      basis.tariffId = rate == null ? null : (b.tariffName || 'Project tariff');
      basis.tariffVersion = '';
      basis.tariffStatus = rate == null ? 'missing' : 'configured';
    }
    if (factor != null || !sampleFill) {
      basis.co2KgPerKwh = factor;
      basis.co2FactorId = factor == null ? null : (b.co2FactorName || 'Project factor');
      basis.co2FactorStatus = factor == null ? 'missing' : 'configured';
    }
    if (b.gasTariff != null || !sampleFill) {
      basis.gasTariffStatus = b.gasTariff == null ? 'missing' : 'configured';
      if (site.gas) site.gas.tariffAedM3 = b.gasTariff == null ? null : b.gasTariff;
    }
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    Object.defineProperty(basis, 'asOf', { enumerable: true, configurable: true, get: function () {
      var n = siteNow(); return String(n.h).padStart(2, '0') + ':' + String(n.min).padStart(2, '0'); } });
    Object.defineProperty(basis, 'monthStart', { enumerable: true, configurable: true, get: function () {
      return '1 ' + MON[siteNow().m]; } });
  }

  /* The site clock: year, month (0-11), day, hour, minute in the site timezone */
  function siteNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', { timeZone: siteTimezone(), year: 'numeric', month: 'numeric',
        day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
      var g = function (t) { var x = parts.find(function (p) { return p.type === t; }); return x ? parseInt(x.value, 10) : NaN; };
      var h = g('hour');
      return { y: g('year'), m: g('month') - 1, d: g('day'), h: h === 24 ? 0 : h, min: g('minute') };
    } catch (e) {
      var d = new Date();
      return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), h: d.getHours(), min: d.getMinutes() };
    }
  }

  function sev(s) {
    s = String(s || '').toLowerCase();
    if (s === 'critical') return 'critical';
    if (s === 'warning' || s === 'high') return 'high';
    return 'medium';
  }

  function parseWhen(occurred) {
    if (!occurred) return null;
    var d = new Date(String(occurred).replace(/ [A-Za-z_\/]+$/, ''));
    return isNaN(d.getTime()) ? null : d;
  }

  function ageH(occurred) {
    var d = parseWhen(occurred);
    if (!d) return 0;
    return Math.max(0, (Date.now() - d.getTime()) / 36e5);
  }

  function raised(occurred) {
    var d = parseWhen(occurred);
    if (!d) return '';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function assetId(source) {
    var s = String(source || '').trim();
    var m = s.match(/\b([A-Z]{2,}[-_A-Z0-9.]+)\b/);
    return m ? m[1] : (s.slice(0, 40) || 'EKO');
  }

  /* Systems overlay groups key on these labels: HVAC, Electrical, Life safety, Security. */
  var FIN_SYS = { mechanical: 'Mechanical', electrical: 'Electrical', ems: 'EMS', utility: 'Utilities', utilities: 'Utilities' };

  function sysFromFin(eq) {
    var fin = String((eq && eq.system) || '').toLowerCase().trim();
    if (FIN_SYS[fin]) return FIN_SYS[fin];
    return classifySys(((eq && eq.name) || '') + ' ' + ((eq && eq.type) || ''), null);
  }

  function classifySys(text, asset) {
    if (asset && asset.sys && FIN_SYS[String(asset.sys).toLowerCase()]) return FIN_SYS[String(asset.sys).toLowerCase()];
    if (asset && ['Mechanical', 'Electrical', 'EMS', 'Utilities', 'Life safety', 'Security'].indexOf(asset.sys) >= 0) return asset.sys;
    if (asset && asset.sys) {
      if (asset.sys === 'elec') return 'Electrical';
      if (asset.sys === 'ems') return 'EMS';
      if (asset.sys === 'util') return 'Utilities';
      if (asset.sys === 'fire') return 'Life safety';
      if (asset.sys === 'sec') return 'Security';
      if (asset.sys === 'hvac' || asset.sys === 'vent' || asset.sys === 'pumps') return 'Mechanical';
    }
    var s = String(text || (asset && (asset.id + ' ' + (asset.typeEn || ''))) || '').toLowerCase();
    function hit(words) {
      return words.some(function (w) {
        return new RegExp('(?:^|[^a-z0-9])' + w + '(?:[^a-z0-9]|\\d|$)').test(s);
      });
    }
    if (hit(['water', 'gas', 'plumbing'])) return 'Utilities';
    if (hit(['pmu'])) return 'EMS';
    if (hit(['mcc', 'smdb', 'lvfp', 'ats', 'edb', 'ups', 'elec', 'emcc', 'lighting']) || /(?:^|[^a-z0-9])db[-_]/.test(s)) return 'Electrical';
    if (hit(['facp', 'fm200', 'fire', 'smoke', 'sprinkler', 'detector']) || /(?:^|[^a-z0-9])fd[-_]/.test(s)) return 'Life safety';
    if (hit(['cctv', 'camera']) || /(?:^|[^a-z0-9])cam[-_]/.test(s)) return 'Security';
    return 'Mechanical';
  }

  /* a readable, stable id part (mapAlarm's alarm ids) */
  function slugId(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  function mapAlarm(a) {
    var src = a.source || '';
    var msg = a.message || src;
    var detail = String(a.detail || '').trim();
    if (detail.toLowerCase() === String(msg).trim().toLowerCase()) detail = '';
    var asset = assetId(src);
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    var matchedAsset = (site && site.assets || []).find(function(as) {
      return namesMatch(as.id, asset) || namesMatch(as.id, src);
    });
    if (window.EKO?.medicalLiveUi && a.source_id) {
      matchedAsset = (site?.assets || []).find(as => as.finId && sameFinRecord(as.finId, a.source_id)) || matchedAsset;
    }
    var linked = window.EKO?.medicalLiveUi && window.EKO_HOST_ENGINE?.linkedEquipment?.(src, a.source_id);
    var alarm = {
      // FIN's record id, else what the alarm is: never its place in the list, which moves when FIN
      // adds or drops a record and made the same alarm look new (and lose its acknowledgement)
      id: 'fin-' + slugId(a.id || [src, msg, a.occurred].join(' ')),
      fam: 'sys',
      asset: matchedAsset?.id || linked?.id || asset,
      bimId: matchedAsset?.bimId || linked?.guid || null,
      sourceId: a.source_id || null,   // FIN's id of the equipment the alarm is on: the Live Twin matches alarms by it, never by name
      state: a.state == null ? null : String(a.state),   // FIN's alarm state (names the rule point), for the Live Twin's alarm-point link
      sev: sev(a.severity),
      finSeverity: a.severity ? String(a.severity) : null,   // FIN's own severity word and priority, shown as sent by the Live Twin
      priority: typeof a.priority === 'number' ? a.priority : null,
      cat: a.diagnosed ? 'fdd' : 'sys',
      sys: classifySys(src + ' ' + msg, matchedAsset),
      ack: null,
      canAcknowledge: a.canAcknowledge !== false && a.can_acknowledge !== false,
      ageH: ageH(a.occurred),
      locEn: src,
      locAr: src,
      plainEn: msg,
      plainAr: msg,
      techEn: detail,
      techAr: detail,
      impactAedMo: null,
      raised: raised(a.occurred),
      raisedAt: (function () { var d = parseWhen(a.occurred); return d ? d.getTime() : null; })(),   /* the one stored time; labels derive from it */
      lifecycle: []
    };
    /* optional: the backend sends these only for a validated FD&D mapping (backend/fdd_recommendations.py) */
    if (a.recommendation) {
      alarm.recEn = alarm.recAr = a.recommendation;
      alarm.basisEn = alarm.basisAr = a.basis || '';
    }
    /* optional: FIN's other records on this alarm's source (backend/main.py _alarm_history); no field = the backend sent none */
    if (Array.isArray(a.history)) {
      alarm.hist = a.history.map(function (h) {
        var d = parseWhen(h.occurred);
        return { id: h.id || null, msg: h.message || '', tech: String(h.detail || '').trim(), sev: sev(h.severity), open: h.open === true,
          at: d ? d.getTime() : null, state: h.state == null ? null : String(h.state) };
      });
    }
    return alarm;
  }

  function isOnVal(v) {
    var u = String(v == null ? '' : v).trim().toUpperCase();
    return u === 'T' || u === 'TRUE' || u === 'ON';
  }
  function isOffVal(v) {
    var u = String(v == null ? '' : v).trim().toUpperCase();
    return u === 'F' || u === 'FALSE' || u === 'OFF';
  }
  function fddLooksNormal(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || isOffVal(s)) return true;
    if (isOnVal(s)) return false;
    // " - Normal" or " : Normal"
    return /[-–:]\s*normal\s*$/i.test(s) || /^normal$/i.test(s);
  }
  function fddLooksFault(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || fddLooksNormal(s)) return false;
    if (isOnVal(s)) return true;
    return /possible\s+fault|not\s+maintaining|no\s+response|not\s+working|\bfault\b|\balarm\b|energy\s+waste/i.test(s);
  }
  function looksHealthy(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || s === '—' || s === '--' || isOffVal(s)) return true;
    if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s) === 0;
    return /^(normal|ok|healthy|clean|closed?|inactive|none|no\s+(alarm|fault|trip))\b/i.test(s) || /[-–:]\s*normal\s*$/i.test(s);
  }
  /* A flag is in alarm unless its word is healthy; free text only when it reads as a fault */
  function readingInAlarm(v, isFlag) {
    return isFlag ? !looksHealthy(v) : fddLooksFault(v);
  }
  function fddGroup(name) {
    var u = String(name || '').toUpperCase();
    var m = u.match(/^(FD&D[_-]?\d+|FDD[_-]?\d+|RULE[_-][A-Z0-9]+)/);
    return m ? m[1].replace(/-/g, '_') : u;
  }
  /* In alarm only while FIN lists an alarm on it or flags it inAlarm */
  function sameFinRecord(a, b) {
    var ref = value => String(value || '').trim().split(/\s+/)[0].replace(/^@/, '');
    return !!ref(a) && ref(a) === ref(b);
  }
  function linkAlarms(site) {
    if (!site || !Array.isArray(site.assets)) return;
    if (window.EKO?.medicalLiveUi) {
      (site.alarms || []).forEach(a => {
        const linked = a.sourceId && site.assets.find(eq => sameFinRecord(a.sourceId, eq.finId));
        if (linked) { a.asset = linked.id; a.bimId = linked.bimId; }
      });
    }
    site.assets.forEach(function (asset) {
      asset.alarms = (site.alarms || []).filter(function (a) {
        return namesMatch(a.asset, asset.id) || (asset.bimId && a.bimId === asset.bimId);
      }).map(function (a) { return a.id; });
      if (asset.st !== 'stale') asset.st = asset.alarms.length || asset.inAlarm ? 'alarm' : 'ok';
    });
  }

  function applyAlarms(payload) {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!site || !payload || !Array.isArray(payload.alarms)) return;
    var acked = {};   // an acknowledgement made here lives on the alarm object: keep it across polls
    (site.alarms || []).forEach(function (a) { if (a && a.ack) acked[a.id] = a.ack; });
    site.alarms = payload.alarms.map(mapAlarm);
    site.alarmFeedAt = payload.timestamp || Date.now();
    site.alarms.forEach(function (a) { if (acked[a.id]) a.ack = acked[a.id]; });
    linkAlarms(site);
    if (window.EKO && typeof window.EKO.noteAlarms === 'function') window.EKO.noteAlarms(site.alarms);
    if (window.EKO_HOST_ENGINE && typeof window.EKO_HOST_ENGINE.resolveAllAssetPositions === 'function') {
      window.EKO_HOST_ENGINE.resolveAllAssetPositions();
    }
    paint();
  }

  function asNum(v) {
    if (typeof v === 'number' && isFinite(v)) return v;
    if (typeof v === 'string' && v.trim() !== '') {
      var n = Number(v.replace(/\u2212/g, '-'));
      if (isFinite(n)) return n;
    }
    return null;
  }

  function trunc1(v) {
    if (v == null || !isFinite(v)) return v;
    return Math.trunc(v * 10 + (v < 0 ? -1e-9 : 1e-9)) / 10;
  }

  function kpiStatus(v) {
    if (v == null || v === '') return { en: null, ar: null, tone: 'ok' };
    if (typeof v === 'number' && isFinite(v)) {
      var pct = Math.abs(v) <= 1 ? v * 100 : v;
      if (pct >= 80) return { en: 'Excellent', ar: 'ممتاز', tone: 'ok' };
      if (pct >= 50) return { en: 'Fair', ar: 'مقبول', tone: 'warn' };
      return { en: 'Poor', ar: 'ضعيف', tone: 'warn' };
    }
    var s = String(v).replace(/^s:/, '').replace(/^"|"$/g, '').trim();
    if (!s) return { en: null, ar: null, tone: 'ok' };
    var low = s.toLowerCase();
    var tone = /unhealthy|unacceptable|poor|crit|bad|alarm|fail|deviat/.test(low) ? 'warn' : /warn|fair|caution/.test(low) ? 'warn' : 'ok';
    return { en: s, ar: s, tone: tone };
  }

  function pointUnit(p, key) {
    var u = p && p.units && p.units[key];
    return String(u || '').replace(/\s+/g, '').toLowerCase();
  }

  function readingKwh(p, key) {
    var value = asNum(p[key]);
    if (value == null) return null;
    var unit = pointUnit(p, key);
    if (unit === 'mwh') return value * 1000;
    if (unit === 'wh') return value / 1000;
    if (unit === 'milliwatthour') return value / 1000000;
    return value;
  }

  /* Distribution boards: Eko-DT's board keys, as listed in Data Mapping (a live key and an hourly
     history endpoint each). A board is shown only when the project maps one of its keys, so a
     project that maps none has no boards, never Marsa's. `pmu` is the meter that feeds the board
     on Marsa Al Arab only (fixtureSite): another site's PMU numbers mean nothing here. */
  var BOARDS = [
    { name: "MCC 1",        live: "mcc1",      his: "Hourly_EC_MCC1_his",     pmu: "PMU09", hue: "#4EA3E8" },
    { name: "MCC 2",        live: "mcc2",      his: "Hourly_EC_MCC2_his",     pmu: "PMU04", hue: "#F0A93B" },
    { name: "Kitchen SMDB", live: "smdb_kit",  his: "Hourly_EC_SMDB_KIT_his", pmu: "PMU05", hue: "#45C79A" },
    { name: "LVFP",         live: "lvfp",      his: "Hourly_EC_LVFP_his",     pmu: "PMU06", hue: "#E48FC4" },
    { name: "ATS",          live: "ats",       his: "Hourly_EC_ATS_his",      pmu: "PMU07", hue: "#A78BFA" },
    { name: "Sump pump",    live: "sump_pump", his: "Hourly_EC_SP_his",       pmu: "PMU08", hue: "#E06C75" }
  ];
  /* The project's own boards (Dashboard Settings → Data Mapping → Power Boards), each naming Data
     Mapping keys. Always listed, so a board with no reading shows "--" rather than disappearing. */
  var HUES = ["#4EA3E8", "#F0A93B", "#45C79A", "#E48FC4", "#A78BFA", "#E06C75", "#5FC4C9", "#C9A65F", "#8FA3E4", "#E4A38F"];
  var CONFIGURED_BOARDS = (function () {
    var list = injected && Array.isArray(injected.powerBoards) ? injected.powerBoards : null;
    if (!list || !list.length) return null;
    return list.filter(function (b) { return b && b.name && b.liveKey; }).map(function (b, i) {
      return { name: String(b.name), live: String(b.liveKey), his: b.historyKey ? String(b.historyKey) : null,
        point: b.point ? String(b.point) : '',
        base: b.baselineKey ? String(b.baselineKey) : '',
        pmu: b.meter ? String(b.meter) : null, hue: HUES[i % HUES.length] };
    });
  })();
  /* The project's own meters, read when they are applied: a settings save reloads this file, and the
     list must be the one just injected, not a copy taken before the project settings existed */
  function configuredMeters() {
    var cfg = window.INJECTED_PROJECT_CONFIG;
    var list = cfg && Array.isArray(cfg.meters) ? cfg.meters : null;
    if (!list || !list.length) return null;
    return list.filter(function (m) { return m && m.name; }).map(function (m) {
      return { name: String(m.name), equip: String(m.equip || ""), his: m.his ? String(m.his) : null,
        point: m.point ? String(m.point) : '', base: m.baselineKey ? String(m.baselineKey) : '', main: m.main === true };
    });
  }
  /* Whose board ↔ meter links to trust: the project's configured ones, else Marsa Al Arab's own */
  var boardMeterLinks = !!CONFIGURED_BOARDS || fixtureSite;
  /* Configured boards are listed from the start, readings unknown ("--") until FIN answers for this
     project: never "not configured", and never the sample boards and their series */
  (function seedConfiguredBoards() {
    var pw = window.EKO_DATA && window.EKO_DATA.marsa && window.EKO_DATA.marsa.power;
    if (!CONFIGURED_BOARDS || !pw) return;
    pw.boards = CONFIGURED_BOARDS.map(function (b) { return [b.name, null]; });
    pw.zones = CONFIGURED_BOARDS.map(function (b) { return b.name; });
    pw.zonesAr = pw.zones.slice();
    pw.zoneHues = CONFIGURED_BOARDS.map(function (b) { return b.hue; });
    ["zoneHourly", "zoneLast24", "zoneWeekly", "zoneMonthly", "zoneWTD", "zoneMTD", "zoneYesterday", "zonePrevWeek", "zonePrevMonth"]
      .forEach(function (k) { pw[k] = []; });
    pw.pmuFlats = {};
  })();
  (function seedConfiguredMeters() {
    var meters = configuredMeters();
    var pw = window.EKO_DATA && window.EKO_DATA.marsa && window.EKO_DATA.marsa.power;
    if (!meters || !pw) return;
    pw.pmus = meters.map(function (m) {
      return { id: m.name, db: m.equip || m.name, kw: null, a: null, hz: null, kwh: null, v: null, pf: null, fin: false, main: m.main, boardMeter: null };
    });
    pw.anomIds = meters.map(function (m) { return m.name; });
  })();
  /* The boards to show: the configured ones; else the built-in ones this project maps (its live
     key is served, or its history endpoint is) */
  function mappedBoards(p) {
    if (CONFIGURED_BOARDS) return CONFIGURED_BOARDS;
    var hist = (p && p.power_history) || {};
    return BOARDS.filter(function (b) { return (p && b.live in p) || b.his in hist; });
  }
  var liveBoardKwh = {};
  var liveMeters = {};

  function summaryRow(site, key) {
    return (site.summary || []).find(function (r) { return r && r.key === key; });
  }

  /* The backend sends only the keys this project maps, so a key present is a FIN reading, null or not */
  function mapsKey(obj, key) {
    return !!obj && Object.prototype.hasOwnProperty.call(obj, key);
  }
  function historyHas(p, key) {
    return mapsKey(p.power_history, key);
  }

  var HOURLY_WATER_HISTORY = 'Hourly_Water_Consumption_his';
  var CUMULATIVE_WATER_HISTORY = 'Total_Water_Consumption_his';

  function waterHistoryKey(p) {
    if ((injected && injected.waterFromHourly) || historyHas(p, HOURLY_WATER_HISTORY)) return HOURLY_WATER_HISTORY;
    return historyHas(p, CUMULATIVE_WATER_HISTORY) ? CUMULATIVE_WATER_HISTORY : null;
  }

  function waterLeakStatus(value) {
    var text = String(value == null ? '' : value).trim().toLowerCase();
    var zincFlag = /^([tf])(?:\s+"[^"]*")?$/.exec(text);
    if (zincFlag) return zincFlag[1] === 't';
    if (/^(1|true|leak|leakage|leak detected)$/.test(text)) return true;
    if (/^(0|false|normal|no leak|no leakage)$/.test(text)) return false;
    return null;
  }

  function waterLeakEventCount(history) {
    if (!history || !Number.isFinite(history.lastSampleAt) || !Array.isArray(history.eventStarts)) return null;
    var now = Date.now();
    var start = now - 30 * 864e5;
    if (history.lastSampleAt < start || history.lastSampleAt > now) return null;
    return history.eventStarts.filter(function (at) { return at >= start && at <= now; }).length;
  }

  /* sampleFill: a reading the project does not map keeps its sample value; a mapped one shows FIN's, or "--" when empty.
     Returns the step that puts this back after applyPower has written. */
  function holdSample(site, p) {
    var pw = site.power || {}, el = site.energyLanding;
    var boardsLive = mappedBoards(p).length > 0;
    var hourlyChart = !!((historyHas(p, 'Hourly_Energy_Consumption_his') || mapsKey(p, 'current_month')) && (!injected || injected.energyFromHourly !== false));
    var todayLive = boardsLive || historyHas(p, 'Hourly_Energy_Consumption_his');
    var waterLive = !!waterHistoryKey(p);
    var metersLive = (configuredMeters() || []).some(function (m) { return m.his && historyHas(p, m.his); });
    var held = [], blank = [];
    function hold(obj, keys, live) {
      if (!obj || live) return;
      keys.forEach(function (k) { held.push([obj, k, Object.prototype.hasOwnProperty.call(obj, k), obj[k]]); });
    }
    // fields applyPower writes only when FIN has a value
    function own(src, obj, keys) {
      if (!obj) return;
      var live = src.filter(function (k) { return mapsKey(p, k); });
      if (!live.length) return hold(obj, keys, false);
      if (live.every(function (k) { return asNum(p[k]) == null; })) keys.forEach(function (k) { blank.push([obj, k, obj[k]]); });
    }
    own(['hourly_energy'], site.metrics, ['loadNowMw']);
    own(['hourly_energy', 'current_month'], site.metrics, ['loadNowKw']);
    own(['hourly_energy', 'current_month'], el, ['currentKw']);
    own(['peak_demand'], site.metrics, ['peakTodayKw', 'peakTodayMw']);
    own(['peak_demand'], pw.subview, ['peakKw']);
    own(['carbon'], el, ['carbonKgH']);
    own(['iaq_index'], site.metrics, ['iaq']);
    own(['iaq_index'], site.spaces, ['ieq']);
    own(['comfort_compliance'], site.metrics, ['comfortIndex']);
    own(['comfort_compliance'], site.spaces, ['comfortPct']);
    if (!waterLive) own(['total_water'], site.metrics, ['waterTodayM3']);
    own(['total_gas'], site.metrics, ['gasTodayM3']);
    own(['current_month'], el, ['mtdKwh']);
    own(['energy_performance'], el, ['performancePct']);
    own(['after_hours_deviation'], el, ['overnightDeviationPct']);
    own(['kpi_after_hours_ratio'], el, ['overnightWordEn', 'overnightWordAr']);
    hold(el, ['overnightTone'], mapsKey(p, 'kpi_after_hours_ratio'));
    hold(site.metrics, ['energyTodayKwh', 'energyTodayMwh'], todayLive);
    hold(summaryRow(site, 'energy'), ['spark', 'sparkCompare', 'deltaEn', 'deltaAr'], todayLive);
    hold(pw.bva && pw.bva.ranges, ['today'], todayLive);
    hold(pw, ['boards', 'zones', 'zonesAr', 'zoneHues', 'zoneHourly', 'zoneLast24', 'zoneWeekly', 'zoneMonthly', 'zoneWTD',
      'zoneMTD', 'zoneYesterday', 'zonePrevWeek', 'zonePrevMonth', 'pmuFlats', 'weekRange', 'trendX'], boardsLive || hourlyChart || metersLive);
    hold(site, ['timeline24'], boardsLive);
    hold(pw, ['peakLast24', 'peakWeekly', 'peakMonthly', 'peakSeries', 'peakAvgKw'], historyHas(p, 'Peak_Demand_his'));
    hold(site.water, ['todayM3', 'avgDrawM3Day', 'sparkToday', 'hourly', 'todayH', 'weekly', 'monthly', 'trendX', 'weekRange', 'historyHourly', 'latestReadingHour'], waterLive);
    hold(summaryRow(site, 'water'), ['spark', 'deltaEn', 'deltaAr'], waterLive);
    hold(summaryRow(site, 'gas'), ['spark', 'deltaEn', 'deltaAr'], historyHas(p, 'Total_Gas_Consumption_his'));
    return function restore() {
      held.forEach(function (h) { if (h[2]) h[0][h[1]] = h[3]; else delete h[0][h[1]]; });
      // still the sample's value: FIN wrote nothing for it
      blank.forEach(function (b) { if (b[0][b[1]] === b[2]) b[0][b[1]] = null; });
    };
  }

  function showConfiguredMeters() {
    var meters = configuredMeters();
    var pw = window.EKO_DATA && window.EKO_DATA.marsa && window.EKO_DATA.marsa.power;
    if (!meters || !pw) return;
    pw.pmus = meters.map(function (m) {
      var prev = (pw.pmus || []).find(function (u) { return u && u.id === m.name; });
      return prev || { id: m.name, db: m.equip || m.name, kw: null, a: null, hz: null, kwh: null, v: null, pf: null, fin: false, main: m.main, boardMeter: null };
    });
    pw.anomIds = meters.map(function (m) { return m.name; });
  }

  /* Dashboard Setup "Live + Demo": every FIN update is applied over the demo values, never over the last update.
     The client's rule: a point FIN has (mapped) shows FIN's reading, and "--" where that reading is empty; only a
     figure with no FIN point at all shows the demo value. */
  var liveOverDemo = !!dashboard && dashboard.mode === 'hybrid';
  var demoUndo = [];
  var NO_READING = { '': 1, '--': 1, unmapped: 1, unavailable: 1 };
  var ZONE_KEYS = ['boards', 'zones', 'zonesAr', 'zoneHues', 'zoneHourly', 'zoneLast24', 'zoneWeekly', 'zoneMonthly',
    'zoneWTD', 'zoneMTD', 'zoneYesterday', 'zonePrevWeek', 'zonePrevMonth', 'pmuFlats', 'trendX', 'weekRange'];

  function noReading(v) {
    if (v == null || v !== v) return true;
    if (typeof v === 'string') return NO_READING[v] === 1;
    if (Array.isArray(v)) return v.every(noReading);
    if (typeof v === 'object') return Object.keys(v).every(function (k) { return noReading(v[k]); });
    return false;
  }

  /* lists and records that carry names or times beside their readings */
  function noReadingAt(key, v) {
    if (v && key === 'boards') return v.every(function (b) { return noReading(b && b[1]); });
    if (v && key === 'pmus') return v.every(function (u) { return noReading([u.kw, u.a, u.hz, u.kwh, u.v, u.pf]); });
    if (v && key === 'timeline24') return noReading(v.kw);
    return noReading(v);
  }

  /* every object the update may write into, with its values before it */
  function holdValues(obj, out, seen) {
    if (!obj || typeof obj !== 'object' || seen.has(obj)) return;
    seen.add(obj);
    var values = Array.isArray(obj) ? obj.slice() : Object.assign({}, obj);
    out.push([obj, values]);
    Object.keys(values).forEach(function (k) { holdValues(values[k], out, seen); });
  }

  /* each Energy waste card's points: reading, status, energy, cost (energyKpis.ts) */
  var KPI_POINTS = {
    chiller: ['chiller_efficiency_loss', 'kpi_chiller_efficiency', 'energy_loss_chiller', 'cost_impact_chiller'],
    filter: ['ahu1_filter_dp', 'kpi_ahu1_filter', 'energy_loss_ahu1_filter', 'cost_impact_ahu1_filter'],
    overnight: ['after_hours_deviation', 'kpi_after_hours_ratio', 'energy_loss_idle', 'cost_impact_idle'],
    epr: ['hvac_epr', 'kpi_hvac_epr', 'energy_loss_hvac', 'cost_impact_hvac'],
    pf: ['power_factor', 'kpi_power_factor', 'energy_loss_pf', 'cost_impact_pf'],
    imbalance: ['load_imbalance', 'kpi_load_imbalance', 'energy_loss_imbalance', 'cost_impact_imbalance']
  };
  /* the Systems cards writePower fills: reading, status */
  var SYSTEM_POINTS = {
    'TEMPERATURE DEVIATION INDEX': ['temp_deviation', 'kpi_temp_deviation'], 'ENERGY PERFORMANCE': ['energy_performance', 'kpi_energy_performance'],
    'COMFORT ENERGY INDEX': ['comfort_compliance', 'kpi_comfort_compliance'], 'ENERGY DEVIATION': ['energy_deviation', 'kpi_energy_deviation'],
    'LOAD FACTOR': ['load_factor', 'kpi_load_factor'], 'LOAD IMBALANCE INDEX': ['load_imbalance', 'kpi_load_imbalance'],
    'PEAK DEMAND': ['peak_demand', 'kpi_peak_demand']
  };
  var GAS_HISTORY = 'Total_Gas_Consumption_his';

  /* mapped: the poll carries the point, or Data Mapping names it */
  function finMapped(p, key) {
    var fin = (window.INJECTED_PROJECT_CONFIG || {}).fin || {};
    return mapsKey(p, key) || historyHas(p, key) || !!(fin.livePoints && fin.livePoints[key]) || !!(fin.endpoints && fin.endpoints[key]);
  }

  function energyHistories(p) {
    return ['Hourly_Energy_Consumption_his'].concat(mappedBoards(p).map(function (b) { return b.his; }).filter(Boolean));
  }

  /* The fields FIN answers for under this mapping. owned: never given the demo value back. clear: emptied when the
     update left the demo value in place ('stale'), or whatever it wrote ('always'). */
  function finFields(site, p) {
    var owned = new Map(), clear = [];
    var mapped = function (points) { return points.some(function (k) { return finMapped(p, k); }); };
    var own = function (obj, keys, points) {
      if (!obj || !mapped(points)) return;
      var set = owned.get(obj) || owned.set(obj, new Set()).get(obj);
      keys.forEach(function (k) { set.add(k); });
    };
    var empty = function (obj, keys, how) { keys.forEach(function (k) { if (k in obj) clear.push({ obj: obj, key: k, always: how === 'always' }); }); };
    var drop = function (obj, keys, points) {
      if (!obj || !mapped(points)) return;
      own(obj, keys, points);
      empty(obj, keys);
    };
    var value = function (obj, keys, points, how) {
      if (!obj || !mapped(points)) return;
      own(obj, keys, points);
      if (!points.some(function (k) { return asNum(p[k]) != null; })) empty(obj, keys, how);
    };

    var m = site.metrics, el = site.energyLanding, pw = site.power, w = site.water, gas = site.gas, sp = site.spaces;
    var energy = energyHistories(p);
    var boardPoints = mappedBoards(p).map(function (b) { return b.live; }).filter(Boolean);
    var waterHis = [HOURLY_WATER_HISTORY, CUMULATIVE_WATER_HISTORY];
    var water = ['total_water'].concat(waterHis);
    var gasPoints = ['total_gas', GAS_HISTORY];

    value(m, ['loadNowKw', 'loadNowMw'], ['hourly_energy', 'current_month']);
    value(el, ['currentKw'], ['hourly_energy', 'current_month']);
    value(m, ['peakTodayKw', 'peakTodayMw'], ['peak_demand']);
    value(pw && pw.subview, ['peakKw'], ['peak_demand']);
    value(m, ['iaq'], ['iaq_index']);
    value(sp, ['ieq'], ['iaq_index']);
    value(m, ['comfortIndex'], ['comfort_compliance']);
    value(sp, ['comfortPct'], ['comfort_compliance']);
    value(m, ['waterTodayM3'], water);
    value(w, ['todayM3'], water);
    value(m, ['gasTodayM3'], gasPoints);
    value(gas, ['todayM3'], gasPoints);
    value(el, ['carbonKgH'], ['carbon']);
    value(m, ['energyTodayKwh', 'energyTodayMwh'], energy);
    value(el, ['mtdKwh'], ['current_month', 'Hourly_Energy_Consumption_his']);

    value(el, ['performancePct'], ['energy_performance']);
    drop(el, ['perfSpark', 'perfDeltaEn', 'perfDeltaAr'], ['energy_performance']);
    own(el, ['perfState', 'perfStatus', 'perfCmp', 'perfWordEn', 'perfWordAr'], ['energy_performance']);
    value(el, ['overnightDeviationPct'], ['after_hours_deviation']);
    own(el, ['overnightWordEn', 'overnightWordAr', 'overnightTone'], ['kpi_after_hours_ratio']);
    ((el && el.sumGauges) || []).forEach(function (g) {
      var point = g.key === 'enDev' ? 'energy_deviation' : g.key === 'loadFactor' || g.labelEn === 'LOAD FACTOR' ? 'load_factor' : null;
      if (!point) return;
      value(g, ['val'], [point]);
      own(g, ['wordEn', 'wordAr', 'tone'], ['kpi_' + point]);
    });
    ((el && el.kpis) || []).forEach(function (k) {
      var src = KPI_POINTS[k.key];
      if (!src) return;
      value(k, ['gaugeVal'], [src[0]]);
      own(k, ['stateEn', 'stateAr', 'tone'], [src[1]]);
      value(k, ['wasteKwh'], [src[2]]);
      value(k, ['costAed'], [src[3]]);
    });
    // writePower sums the cards where the total's own point is empty: that sum would be demo figures
    value(el, ['wasteTotalKwh'], ['total_waste_energy'], 'always');
    value(el, ['wasteTotalAed'], ['total_waste_cost'], 'always');

    own(pw, ZONE_KEYS.concat(['energyFromFin', 'prevMonthKwh']), energy.concat(boardPoints));
    drop(pw, ['zoneHourly', 'zoneLast24', 'zoneWeekly', 'zoneMonthly'], energy);
    drop(pw, ['peakSeries', 'peakLast24', 'peakWeekly', 'peakMonthly', 'peakAvgKw'], ['Peak_Demand_his']);
    own(pw, ['peakFromFin'], ['Peak_Demand_his', 'peak_demand']);
    own(pw, ['peakStatus'], ['kpi_peak_demand']);

    drop(summaryRow(site, 'energy'), ['spark', 'sparkCompare', 'deltaEn', 'deltaAr'], energy);
    [['water', water], ['gas', gasPoints]].forEach(function (u) {
      var row = summaryRow(site, u[0]);
      drop(row, ['spark', 'deltaEn', 'deltaAr'], u[1]);
      own(row, ['capEn', 'capAr', 'notConfigured'], u[1]);
      own(site.landing && site.landing[u[0]], ['headEn', 'headAr'], u[1]);
    });

    value(w, ['tankFillPct'], ['water_tank_fill']);
    value(w, ['tankCapacityM3'], ['water_tank_capacity']);
    value(w, ['tankVolumeM3'], ['water_tank_fill', 'water_tank_capacity']);
    value(w, ['autonomyDays'], ['water_autonomy_days']);
    value(w, ['refillFrequency'], ['water_refill_frequency']);
    own(w, ['refillFrequencyUnit'], ['water_refill_frequency']);
    own(w && w.leak, ['active'], ['water_leak_status']);
    drop(w && w.leak, ['events30Days'], ['Water_Leakage_his']);
    drop(w, ['avgDrawM3Day', 'latestReadingHour', 'sparkToday', 'hourly', 'todayH', 'weekly', 'monthly', 'trendX', 'weekRange'], waterHis);
    own(w, ['historyHourly'], waterHis);
    drop(gas, ['avg7M3', 'mtdM3', 'daily14', 'hourly', 'todayH', 'weekly', 'monthly', 'trendX', 'weekRange'], [GAS_HISTORY]);

    ((site.systems && site.systems.groups) || []).forEach(function (g) {
      (g.cards || []).forEach(function (c) {
        var src = SYSTEM_POINTS[c.labelEn];
        if (!src) return;
        value(c, ['v'], [src[0]]);
        own(c, ['capEn', 'capAr', 'tone', 'u', 'statusDot'], src);
      });
    });
    return { owned: owned, clear: clear };
  }

  function overDemo(write) {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!site) return;
    demoUndo.forEach(function (c) {
      if (c.obj[c.key] !== c.written) return;   // something else has written it since
      if (c.had) c.obj[c.key] = c.before; else delete c.obj[c.key];
    });
    var held = [[site, Object.assign({}, site)]], seen = new Set([site]);
    ['metrics', 'energyLanding', 'power', 'water', 'gas', 'spaces', 'summary', 'systems', 'landing'].forEach(function (k) {
      holdValues(site[k], held, seen);
    });
    paintHeld++;
    try {
      write();
      var fin = lastPower ? finFields(site, lastPower) : null;
      var before = new Map(held);
      if (fin) fin.clear.forEach(function (c) {
        var was = before.get(c.obj);
        if (c.always || (was && c.obj[c.key] === was[c.key])) c.obj[c.key] = Array.isArray(c.obj[c.key]) ? [] : null;
      });
      var changes = [];
      held.forEach(function (h) {
        var obj = h[0], values = h[1];
        Object.keys(obj).forEach(function (key) {
          var had = Object.prototype.hasOwnProperty.call(values, key);
          if (had && obj[key] === values[key]) return;
          changes.push({ obj: obj, key: key, had: had, before: values[key], written: obj[key] });
        });
      });
      var live = changes.filter(function (c) { return !noReadingAt(c.key, c.written); });
      var isLive = function (obj, keys) {
        return live.some(function (c) { return c.obj === obj && keys.indexOf(c.key) >= 0; });
      };
      var pw = site.power || {}, el = site.energyLanding || {}, m = site.metrics || {};
      var boardsLive = isLive(pw, ['boards', 'zoneHourly', 'zoneLast24', 'zoneWeekly', 'zoneMonthly']);
      var energyLive = boardsLive || isLive(el, ['mtdKwh', 'currentKw']);
      var peakLive = isLive(pw, ['peakSeries']) || isLive(m, ['peakTodayKw']);
      var kept = changes.filter(function (c) {
        var ofFin = fin && fin.owned.get(c.obj);
        if (ofFin && ofFin.has(c.key)) return true;   // FIN's field: its reading, or the blank
        var back = false;
        if (c.obj === pw && !boardsLive && ZONE_KEYS.indexOf(c.key) >= 0) back = true;
        else if (c.obj === pw && c.key === 'energyFromFin') back = !energyLive;
        else if (c.obj === pw && c.key === 'peakFromFin') back = !peakLive;
        else if (noReadingAt(c.key, c.written)) {
          // a live value takes no demo status word or comparison beside it
          var caption = /^(word|cap|state|delta|tip|overnightWord)(En|Ar)$/.test(c.key);
          back = !(caption && isLive(c.obj, ['val', 'v', 'gaugeVal', 'spark', 'overnightDeviationPct'])) &&
            (!c.had || !noReadingAt(c.key, c.before));
        } else if (c.key === 'notConfigured') back = m[c.obj.metric] == null;
        if (!back) return true;
        if (c.had) c.obj[c.key] = c.before; else delete c.obj[c.key];
        return false;
      });
      demoUndo = kept;
      site.liveCards = cardSources(site, lastPower || {});
    } finally {
      paintHeld--;
      if (!paintHeld && paintAsked) { paintAsked = false; paint(); }
    }
  }

  /* Which cards show FIN's own figure (or its blank), for the "Demo" tag (widgets.js): 'live', or 'mixed' where some of
     the card's figures are still demo. A card not listed shows demo figures. */
  function cardSources(site, p) {
    var out = {}, el = site.energyLanding || {};
    var has = function () { return Array.prototype.some.call(arguments, function (k) { return finMapped(p, k); }); };
    var mark = function (id, yes) { if (yes) out[id] = 'live'; };
    var energy = energyHistories(p).some(function (k) { return finMapped(p, k); });
    var load = has('hourly_energy', 'current_month');
    var water = has('total_water', HOURLY_WATER_HISTORY, CUMULATIVE_WATER_HISTORY);
    var waterHis = has(HOURLY_WATER_HISTORY, CUMULATIVE_WATER_HISTORY);
    mark('overview.facility', load);
    mark('overview.energy', energy);
    mark('overview.water', water);
    mark('overview.gas', has('total_gas', GAS_HISTORY));
    mark('overview.iaq', has('iaq_index'));
    mark('overview.comfort', has('comfort_compliance'));
    mark('energy.performance', has('energy_performance'));
    mark('energy.overnight', has('after_hours_deviation'));
    mark('energy.enDev', has('energy_deviation'));
    mark('energy.loadFactor', has('load_factor'));
    mark('pwCurrentCons', load);
    mark('pwMtd', energy || has('current_month'));
    mark('pwPrevMonth', energy);
    mark('pwCarbon', has('carbon'));
    mark('pwPeak', has('peak_demand', 'Peak_Demand_his'));
    mark('wtToday', water);
    mark('wtAvg', waterHis);
    mark('wtTank', has('water_tank_fill'));
    mark('wtAutonomy', has('water_autonomy_days'));
    mark('wtCap', has('water_tank_capacity'));
    mark('wtVol', has('water_tank_fill', 'water_tank_capacity'));
    mark('wtRefillFrequency', has('water_refill_frequency'));
    mark('wtLeakStatus', has('water_leak_status'));
    mark('wtLeakEvents', has('Water_Leakage_his'));
    mark('kGasToday', has('total_gas', GAS_HISTORY));
    mark('gasAvg7', has(GAS_HISTORY));
    mark('gasMtd', has(GAS_HISTORY));
    var anyWaste = false;
    (el.kpis || []).forEach(function (k) {
      var src = KPI_POINTS[k.key];
      if (!src) return;
      var value = has(src[0]), waste = has(src[2]);
      anyWaste = anyWaste || waste;
      // a card only the live layout has holds no demo figure: its blanks are blanks
      var liveOnly = k.key === 'overnight' || k.key === 'epr' || k.key === 'imbalance';
      if (value && (waste || liveOnly)) out['waste.' + k.key] = 'live';
      else if (value || waste) out['waste.' + k.key] = 'mixed';
    });
    [['waste.totalEnergy', 'total_waste_energy'], ['waste.totalCost', 'total_waste_cost']].forEach(function (t) {
      if (has(t[1])) out[t[0]] = 'live';
      else if (anyWaste) out[t[0]] = 'mixed';
    });
    return out;
  }

  /* The Energy cards only the live layout has (app.js keeps them in liveEnergyLanding): each joins the demo
     cards once its FIN point is mapped, so none of them is ever shown without a source. */
  function addLiveEnergyCards(site, p) {
    var el = site.energyLanding, from = site.liveEnergyLanding;
    if (!el || !from) return;
    var join = function (list, extra, point) {
      var own = el[list] || [];
      var add = (from[list] || []).filter(function (card) {
        return card.key === extra && finMapped(p, point) && !own.some(function (c) { return c.key === extra; });
      });
      if (add.length) el[list] = own.concat(add.map(function (card) { return Object.assign({}, card); }));
    };
    join('sumGauges', 'enDev', 'energy_deviation');
    join('kpis', 'overnight', 'after_hours_deviation');
    join('kpis', 'epr', 'hvac_epr');
    join('kpis', 'imbalance', 'load_imbalance');
  }

  /* Power and meter readings share cards (the meter list), so Live + Demo applies both in one pass */
  function refreshLive() {
    overDemo(function () {
      if (lastPower) writePower(lastPower);
      writeMeters(liveMeters);
    });
  }

  /* Live + Demo: a FIN number (or its blank) whose status point is not mapped does not keep the demo's words about the demo number */
  function dropDemoWords(site, p) {
    var el = site.energyLanding;
    if (!el) return;
    var unjudged = function (value, status) { return finMapped(p, value) && !finMapped(p, status); };
    if (unjudged('after_hours_deviation', 'kpi_after_hours_ratio')) {
      Object.assign(el, { overnightWordEn: null, overnightWordAr: null, overnightTone: 'ok' });
    }
    (el.sumGauges || []).forEach(function (g) {
      if (g.labelEn === 'LOAD FACTOR' && unjudged('load_factor', 'kpi_load_factor')) {
        Object.assign(g, { wordEn: null, wordAr: null, tone: 'ok' });
      }
    });
    (el.kpis || []).forEach(function (k) {
      if (KPI_POINTS[k.key] && unjudged(KPI_POINTS[k.key][0], KPI_POINTS[k.key][1])) {
        Object.assign(k, { stateEn: null, stateAr: null, tipEn: null, tipAr: null, tone: 'ok' });
      }
    });
  }

  function applyPower(p) {
    if (!liveOverDemo) return writePower(p);
    if (!p) return;
    lastPower = p;
    refreshLive();
  }

  function writePower(p) {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!site || !p || !site.metrics) return;
    if (liveOverDemo) addLiveEnergyCards(site, p);
    lastPower = p;
    showConfiguredMeters();
    var m = site.metrics;
    var el = site.energyLanding;
    var optionalWasteKpis = window.INJECTED_PROJECT_CONFIG?.dashboard?.liveEnergyWasteKpis || [];
    var riskMonthKwh = readingKwh(p, 'waste_risk_month_energy') ?? readingKwh(p, 'current_month');
    var changed = false;
    var restoreSample = sampleFill ? holdSample(site, p) : null;
    function set(obj, key, val) {
      if (!obj || val == null) return;
      if (obj[key] === val) return;
      obj[key] = val;
      changed = true;
    }
    function replaceReading(obj, key, val) {
      if (!obj || obj[key] === val) return;
      obj[key] = val;
      changed = true;
    }
    function liveStatus(key, fallback) {
      if (!mapsKey(p, key)) return fallback;
      var status = kpiStatus(p[key]);
      return status.en ? { key: 'fin', en: status.en, ar: status.ar, tone: status.tone,
        dot: status.tone === 'ok' ? 'ok' : 'warn' } : null;
    }
    if (mapsKey(p, 'current_month')) {
      if (site.power) { site.power.energyFromFin = true; site.power.prevMonthKwh = null; }
      if (el) el.mtdKwh = null;
      if (!mapsKey(p, 'hourly_energy')) {
        var energyNow = asNum(p.current_month);
        if (energyNow != null) {
          if (pointUnit(p, 'current_month') === 'mwh') energyNow = energyNow * 1000;
          set(el, 'currentKw', trunc1(energyNow));
          set(el, 'loadUnit', 'kW');
          set(m, 'loadNowKw', trunc1(energyNow));
        }
      }
    }
    var load = mapsKey(p, 'hourly_energy') ? asNum(p.hourly_energy) : null;
    if (load != null) {
      var loadMw = pointUnit(p, 'hourly_energy') === 'mw';
      var loadKw = loadMw ? load * 1000 : load;
      set(m, 'loadNowMw', trunc1(loadMw ? load : load / 1000));
      set(m, 'loadNowKw', trunc1(loadKw));
      set(el, 'currentKw', trunc1(loadKw));
      set(el, 'loadUnit', loadMw ? 'MW' : 'kW');
      var fac = summaryRow(site, 'facility');
      if (fac) { fac.d = 1; fac.u = loadMw ? 'MW' : 'kW'; fac.metric = loadMw ? 'loadNowMw' : 'loadNowKw'; }
    }
    var peak = asNum(p.peak_demand);
    var peakMw = pointUnit(p, 'peak_demand') === 'mw';
    var livePeakKw = peak != null ? (peakMw ? peak * 1000 : peak) : null;
    var livePeak = { peakTodayKw: trunc1(livePeakKw), peakTodayMw: livePeakKw == null ? null : livePeakKw / 1000 };
    Object.keys(livePeak).forEach(function (key) {
      if (m[key] !== livePeak[key]) { m[key] = livePeak[key]; changed = true; }
    });
    replaceReading(site.power, 'peakStatus', livePeakKw == null ? null : liveStatus('kpi_peak_demand', null));
    set(el, 'peakUnit', peakMw ? 'MW' : 'kW');
    var carbonKgH = asNum(p.carbon);
    if (carbonKgH != null) set(el, "carbonKgH", trunc1(carbonKgH));
    /* Data Mapping "Energy today" (daily_energy): FIN's own running kWh for today, in kWh whatever FIN's unit (MWh × 1000).
       ADNOC's reports fall back to it when no hourly energy or board history covers today (report-api.js energyFor). */
    var dailyE = mapsKey(p, 'daily_energy') ? asNum(p.daily_energy) : null;
    replaceReading(site.metrics, 'dailyEnergyKwh', dailyE == null || dailyE < 0 ? null : trunc1(pointUnit(p, 'daily_energy') === 'mwh' ? dailyE * 1000 : dailyE));
    var iaq = asNum(p.iaq_index);
    if (iaq != null) {
      set(m, "iaq", trunc1(iaq));
      if (site.spaces) {
        set(site.spaces, "ieq", iaq);
        var q = iaq >= 80 ? "good" : iaq >= 60 ? "moderate" : "poor";
        set(site.spaces, "ieqCapEn", q + " · CO\u2082 within limits");
        set(site.spaces, "ieqCapAr", "جيد · CO\u2082 ضمن الحدود");
      }
    }
    var comfort = asNum(p.comfort_compliance);
    if (comfort != null) {
      set(m, "comfortIndex", trunc1(comfort));
      if (site.spaces) {
        set(site.spaces, "comfortPct", trunc1(comfort));
        set(site.spaces, "spComfortCap", "within target band");
      }
    }
    var waterHistory = waterHistoryKey(p);
    var waterHourly = waterHistory === HOURLY_WATER_HISTORY;
    var waterToday = waterHourly ? null : trunc1(asNum(p.total_water));
    if (waterHourly && !p.power_history) {
      replaceReading(site.water, 'historyHourly', true);
      replaceReading(site.water, 'todayM3', null);
    }
    var tankFill = asNum(p.water_tank_fill);
    if (tankFill > 100) tankFill = null;
    var tankCapacity = asNum(p.water_tank_capacity);
    var refillFrequency = asNum(p.water_refill_frequency);
    replaceReading(site.water, 'tankFillPct', tankFill);
    replaceReading(site.water, 'tankCapacityM3', tankCapacity);
    replaceReading(site.water, 'tankVolumeM3', tankFill != null && tankCapacity != null ? tankCapacity * tankFill / 100 : null);
    replaceReading(site.water, 'autonomyDays', asNum(p.water_autonomy_days));
    replaceReading(site.water, 'refillFrequency', refillFrequency);
    replaceReading(site.water, 'refillFrequencyUnit', refillFrequency != null && p.units ? String(p.units.water_refill_frequency || '') : '');
    replaceReading(site.water && site.water.leak, 'active', waterLeakStatus(p.water_leak_status));
    replaceReading(site.water && site.water.leak, 'events30Days', waterLeakEventCount(p.power_history && p.power_history.Water_Leakage_his));
    var gas = asNum(p.total_gas);
    if (gas != null) {
      set(m, "gasTodayM3", trunc1(gas));
      if (site.landing && site.landing.gas) {
        set(site.landing.gas, "headEn", trunc1(gas) + " m³ today");
        set(site.landing.gas, "headAr", trunc1(gas) + " م³ اليوم");
      }
    }
    if (mapsKey(p, 'current_month') && site.power) site.power.energyFromFin = true;
    var perf = asNum(p.energy_performance);
    if (perf != null && perf >= 0 && perf <= 500) {
      set(el, "performancePct", trunc1(perf));
    } else if (el) {
      el.performancePct = null;
    }
    /* A mapped FIN KPI status takes priority; an unavailable mapped status stays empty. */
    var perfStatus = null;
    if (el && el.performancePct != null) {
      var statusKey = 'kpi_energy_performance';
      var manualStatus = finMapped(p, statusKey) ? null : window.EKO_ENERGY_PERF?.status(perf, injected?.energyPerformanceBands);
      perfStatus = liveStatus(statusKey, manualStatus ?? null);
    }
    if (el) {
      var perfState = !mapsKey(p, 'energy_performance') ? 'unmapped' : el.performancePct == null ? 'unavailable' : 'ok';
      if (el.perfState !== perfState || el.perfWordEn !== (perfStatus ? perfStatus.en : null)
        || (el.perfStatus && el.perfStatus.tone) !== (perfStatus && perfStatus.tone)) changed = true;
      el.perfState = perfState;
      el.perfWordEn = perfStatus ? perfStatus.en : null;
      el.perfWordAr = perfStatus ? perfStatus.ar : null;
      el.perfStatus = perfStatus;
    }

    // Wire live endpoints to Energy Landing summary cards
    if (el) {
      // only its own point: Energy Performance is a different KPI and must not stand in for it
      var rawOvernight = asNum(p.after_hours_deviation);
      var overnight = rawOvernight;
      var enDev = asNum(p.energy_deviation);
      var nightSt = kpiStatus(p.kpi_after_hours_ratio);

      if (overnight != null) set(el, "overnightDeviationPct", trunc1(overnight));
      else el.overnightDeviationPct = null;
      replaceReading(el, 'overnightWordEn', nightSt.en);
      replaceReading(el, 'overnightWordAr', nightSt.ar);
      replaceReading(el, 'overnightTone', nightSt.tone);

      if (el.sumGauges) {
        el.sumGauges.forEach(function(g) {
          if (g.key === 'enDev') {
            if ((!realMode || sampleFill) && !mapsKey(p, 'energy_deviation') && !mapsKey(p, 'kpi_energy_deviation')) return;
            var devStatus = enDev == null ? null : liveStatus('kpi_energy_deviation',
              { en: Math.abs(enDev) <= 5 ? 'Healthy' : 'Deviation', ar: Math.abs(enDev) <= 5 ? 'سليم' : 'انحراف',
                tone: Math.abs(enDev) <= 5 ? 'ok' : 'warn' });
            replaceReading(g, 'val', trunc1(enDev));
            replaceReading(g, 'wordEn', devStatus ? devStatus.en : null);
            replaceReading(g, 'wordAr', devStatus ? devStatus.ar : null);
            replaceReading(g, 'tone', devStatus ? devStatus.tone : 'ok');
          }
          if (g.key === 'loadFactor' || (dashboard && g.labelEn === 'LOAD FACTOR')) {
            if ((realMode && !sampleFill) || mapsKey(p, 'load_factor')) {
              var lf = trunc1(asNum(p.load_factor));
              if (g.val !== lf) { g.val = lf; changed = true; }
            }
            if ((realMode && !sampleFill) || mapsKey(p, 'kpi_load_factor')) {
              var lfStatus = kpiStatus(p.kpi_load_factor);
              if (g.wordEn !== lfStatus.en || g.wordAr !== lfStatus.ar || g.tone !== lfStatus.tone) {
                g.wordEn = lfStatus.en;
                g.wordAr = lfStatus.ar;
                g.tone = lfStatus.tone;
                changed = true;
              }
            }
          }
        });
      }

      if (el.kpis) {
        var kpiSources = {
          overnight: ['after_hours_deviation', 'kpi_after_hours_ratio', 'energy_loss_idle', 'cost_impact_idle'],
          epr: ['hvac_epr', 'kpi_hvac_epr', 'energy_loss_hvac', 'cost_impact_hvac'],
          pf: ['power_factor', 'kpi_power_factor', 'energy_loss_pf', 'cost_impact_pf'],
          imbalance: ['load_imbalance', 'kpi_load_imbalance', 'energy_loss_imbalance', 'cost_impact_imbalance']
        };
        if (liveOverDemo) {   // the demo's own Chiller and AHU filter cards take their FIN readings (energyKpis.ts)
          kpiSources.chiller = ['chiller_efficiency_loss', 'kpi_chiller_efficiency', 'energy_loss_chiller', 'cost_impact_chiller'];
          kpiSources.filter = ['ahu1_filter_dp', 'kpi_ahu1_filter', 'energy_loss_ahu1_filter', 'cost_impact_ahu1_filter'];
        }
        var optionalReadings = el.liveWasteReadings || (el.liveWasteReadings = {});
        Object.keys(optionalReadings).forEach(function (key) {
          if (!optionalWasteKpis.some(function (card) { return card.key === key; })) delete optionalReadings[key];
        });
        optionalWasteKpis.forEach(function (card) {
          kpiSources[card.key] = card.points;
          if (!optionalReadings[card.key]) optionalReadings[card.key] = { key: card.key, unit: card.unit };
        });
        function replaceKpi(obj, key, value) {
          if (obj[key] === value) return;
          obj[key] = value;
          changed = true;
        }
        function liveKpi(source, obj, key, value) {
          // Unmapped sample fields stay in demo mode; a real project's missing reading clears.
          if ((!realMode || sampleFill) && !mapsKey(p, source)) return;
          replaceKpi(obj, key, value);
        }
        el.kpis.concat(Object.values(optionalReadings)).forEach(function (k) {
          var src = kpiSources[k.key];
          if (!src) return;
          var value = asNum(p[src[0]]), status = kpiStatus(p[src[1]]);
          liveKpi(src[0], k, 'gaugeVal', k.key === 'pf' ? value : trunc1(value));
          if (k.unit) liveKpi(src[0], k, 'liveUnit', p.units?.[src[0]] || null);
          liveKpi(src[1], k, 'stateEn', status.en);
          liveKpi(src[1], k, 'stateAr', status.ar);
          liveKpi(src[1], k, 'tone', status.tone);
          liveKpi(src[2], k, 'wasteKwh', readingKwh(p, src[2]));
          liveKpi(src[3], k, 'costAed', asNum(p[src[3]]));
        });
        var wasteSum = 0, wasteN = 0;
        el.kpis.forEach(function (k) {
          if (k.wasteKwh != null && isFinite(k.wasteKwh)) { wasteSum += k.wasteKwh; wasteN++; }
        });
        var mappedTotal = readingKwh(p, 'total_waste_energy');
        replaceKpi(el, 'wasteMappedTotalKwh', mappedTotal);
        replaceKpi(el, 'wasteTotalKwh', mappedTotal ?? (wasteN ? wasteSum : null));
        liveKpi('total_waste_cost', el, 'wasteTotalAed', asNum(p.total_waste_cost));
      }
    }

    // Wire live endpoints to the Systems HVAC & Mechanical stat cards
    if (site.systems && site.systems.groups) {
      var hvacGrp = site.systems.groups.find(function(g) { return g.id === "mechanical" || g.id === "hvac"; });
      if (hvacGrp && hvacGrp.cards) {
        var tempDev = asNum(p.temp_deviation);
        var rawComfIdx  = asNum(p.comfort_compliance);
        // Energy Performance is the same percentage KPI shown in Energy Summary, not HVAC/EPR.
        var enPerf = el ? el.performancePct : null;
        var comfIdx  = (rawComfIdx != null && rawComfIdx <= 100) ? rawComfIdx : null;
        hvacGrp.cards.forEach(function(c) {
          if (c.labelEn === "TEMPERATURE DEVIATION INDEX") {
            if ((!realMode || sampleFill) && !mapsKey(p, 'temp_deviation') && !mapsKey(p, 'kpi_temp_deviation')) return;
            var tempWarn = Math.abs(tempDev) > 2;
            var tempStatus = liveStatus('kpi_temp_deviation', tempDev == null ? null :
              { en: tempWarn ? 'Warning' : 'Normal', ar: tempWarn ? 'تحذير' : 'طبيعي', tone: tempWarn ? 'warn' : 'ok' });
            replaceReading(c, 'v', trunc1(tempDev));
            replaceReading(c, 'capEn', tempStatus ? tempStatus.en : null);
            replaceReading(c, 'capAr', tempStatus ? tempStatus.ar : null);
            replaceReading(c, 'tone', tempStatus ? tempStatus.tone : 'ok');
          }
          if (c.labelEn === "ENERGY PERFORMANCE") {
            if ((!realMode || sampleFill) && !mapsKey(p, 'energy_performance')) return;
            var performanceCard = { v: enPerf, u: '%', capEn: perfStatus ? perfStatus.en : null,
              capAr: perfStatus ? perfStatus.ar : null, tone: perfStatus ? perfStatus.tone : 'ok',
              statusDot: perfStatus ? perfStatus.dot : 'mute' };
            Object.keys(performanceCard).forEach(function (key) {
              if (c[key] !== performanceCard[key]) { c[key] = performanceCard[key]; changed = true; }
            });
          }
          if (c.labelEn === "COMFORT ENERGY INDEX") {
            if ((!realMode || sampleFill) && !mapsKey(p, 'comfort_compliance') && !mapsKey(p, 'kpi_comfort_compliance')) return;
            var comfortStatus = comfIdx == null ? null : liveStatus('kpi_comfort_compliance',
              { en: comfIdx >= 60 ? 'Good' : comfIdx >= 40 ? 'Fair' : 'Poor', ar: comfIdx >= 60 ? 'جيد' : comfIdx >= 40 ? 'مقبول' : 'ضعيف',
                tone: comfIdx >= 60 ? 'ok' : 'warn' });
            replaceReading(c, 'v', trunc1(comfIdx));
            replaceReading(c, 'capEn', comfortStatus ? comfortStatus.en : null);
            replaceReading(c, 'capAr', comfortStatus ? comfortStatus.ar : null);
            replaceReading(c, 'tone', comfortStatus ? comfortStatus.tone : 'ok');
          }
        });
      }
    }

    // Wire live endpoints to the Systems Electrical stat cards
    if (site.systems && site.systems.groups) {
      var elecGrp = site.systems.groups.find(function(g) { return g.id === "electrical"; });
      if (elecGrp && elecGrp.cards) {
        var enDev = asNum(p.energy_deviation);
        var electricalSources = {
          'LOAD FACTOR': ['load_factor', 'kpi_load_factor'],
          'LOAD IMBALANCE INDEX': ['load_imbalance', 'kpi_load_imbalance']
        };
        function setElectrical(card, key, value) {
          if (card[key] === value) return;
          card[key] = value;
          changed = true;
        }

        elecGrp.cards.forEach(function(c) {
          if (c.labelEn === 'ENERGY DEVIATION') {
            if ((!realMode || sampleFill) && !mapsKey(p, 'energy_deviation') && !mapsKey(p, 'kpi_energy_deviation')) return;
            var electricalDevStatus = enDev == null ? null : liveStatus('kpi_energy_deviation',
              { en: Math.abs(enDev) <= 5 ? 'Healthy' : 'Deviation', ar: Math.abs(enDev) <= 5 ? 'سليم' : 'انحراف', tone: Math.abs(enDev) <= 5 ? 'ok' : 'warn' });
            setElectrical(c, 'v', trunc1(enDev));
            setElectrical(c, 'capEn', electricalDevStatus ? electricalDevStatus.en : null);
            setElectrical(c, 'capAr', electricalDevStatus ? electricalDevStatus.ar : null);
            setElectrical(c, 'tone', electricalDevStatus ? electricalDevStatus.tone : 'ok');
          }
          var src = electricalSources[c.labelEn];
          if (src) {
            if ((realMode && !sampleFill) || mapsKey(p, src[0])) {
              setElectrical(c, 'v', trunc1(asNum(p[src[0]])));
            }
            if ((realMode && !sampleFill) || mapsKey(p, src[1])) {
              var status = kpiStatus(p[src[1]]);
              setElectrical(c, 'capEn', status.en);
              setElectrical(c, 'capAr', status.ar);
              setElectrical(c, 'tone', status.tone);
            }
          }
          if (c.labelEn === 'PEAK DEMAND') {
            if ((realMode && !sampleFill) || mapsKey(p, 'peak_demand')) {
              setElectrical(c, 'v', m.peakTodayKw);
              setElectrical(c, 'u', 'kW');
              setElectrical(c, 'tone', 'ok');
            }
            var peakStatus = m.peakTodayKw == null ? null : liveStatus('kpi_peak_demand', null);
            setElectrical(c, 'capEn', peakStatus ? peakStatus.en : null);
            setElectrical(c, 'capAr', peakStatus ? peakStatus.ar : null);
            if (peakStatus) setElectrical(c, 'tone', peakStatus.tone);
          }
        });
      }
    }

    if (p.power_history) {
      function extractDaily(histId) {
        var hist = p.power_history[histId];
        if (!hist) return [];
        var dArr = [];
        for (var year in hist) {
          for (var month in hist[year]) {
            for (var day in hist[year][month]) {
              var hData = hist[year][month][day];
              var sum = 0, count = 0;
              for (var hr in hData) {
                if (hData[hr] != null) { sum += parseFloat(hData[hr]); count++; }
              }
              if (count > 0) dArr.push(Math.trunc((sum / count) * 100) / 100);
            }
          }
        }
        return dArr.slice(-7);
      }

      function applySparkAndDelta(summaryObj, sparkArr) {
        if (!summaryObj) return;
        summaryObj.spark = sparkArr;
        if (sparkArr.length >= 2) {
          var last = sparkArr[sparkArr.length - 1];
          var prevSum = 0;
          for (var i = 0; i < sparkArr.length - 1; i++) prevSum += sparkArr[i];
          var typical = prevSum / (sparkArr.length - 1);
          if (typical !== 0) {
            var pct = Math.round(((last - typical) / Math.abs(typical)) * 100);
            var sign = pct > 0 ? "+" : "";
            summaryObj.deltaEn = sign + pct + "% vs typical";
            summaryObj.deltaAr = sign + pct + "% مقارنة بالمعتاد";
          } else {
            summaryObj.deltaEn = null; summaryObj.deltaAr = null;
          }
        } else {
          summaryObj.deltaEn = null; summaryObj.deltaAr = null;
        }
      }

      var gsSpark = extractDaily("Total_Gas_Consumption_his");
      if (site.summary) { applySparkAndDelta(summaryRow(site, "gas"), gsSpark); changed = true; }

      var MONTH_I = {
        january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
        july: 6, august: 7, september: 8, october: 9, november: 10, december: 11
      };
      var HOUR_I = {};
      (function () {
        var h, h12, ap, AP;
        for (h = 0; h < 24; h++) {
          h12 = h % 12 === 0 ? 12 : h % 12;
          ap = h < 12 ? "am" : "pm";
          AP = h < 12 ? "AM" : "PM";
          HOUR_I[h12 + " " + ap] = h;
          HOUR_I[String(h12).padStart(2, "0") + " " + ap] = h;
          HOUR_I[h12 + ":00 " + AP] = h;
          HOUR_I[h12 + ":00 " + ap] = h;
          HOUR_I[String(h12).padStart(2, "0") + ":00 " + AP] = h;
          HOUR_I[String(h12).padStart(2, "0") + ":00 " + ap] = h;
          HOUR_I[String(h)] = h;
        }
      })();
      var MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

      /* Energy Performance: the previous 7 days from its own FIN history point (Energy_Performance_his), compared with the live reading
         (EKO_ENERGY_PERF.compare falls back from 7 days to the previous day to the latest reading).
         Never the energy-consumption history, and nothing is filled in: a project that maps no history gets no comparison. */
      if (el && window.EKO_ENERGY_PERF) {
        var EP = window.EKO_ENERGY_PERF;
        var epNow = EP.localNow(siteTimezone());
        var epMapped = historyHas(p, 'Energy_Performance_his');
        var epH = EP.history(flattenHist(p.power_history.Energy_Performance_his).map(function (r) {
          return { t: Date.UTC(r.y, r.m, r.d, r.h), v: r.val };
        }), epNow);
        var epCmp = EP.compare(el.performancePct, epH);
        var epSig = [epMapped, epH.points.length, epH.points.length ? epH.points[epH.points.length - 1].t : '', epCmp && epCmp.mode, epCmp && epCmp.base, el.performancePct].join("|");
        if (el.perfSig !== epSig) changed = true;
        el.perfSig = epSig;
        el.perfCmp = epMapped ? epCmp : null;
        /* the card's mini line: the Energy Performance readings of the window, then the current one (it used to plot energy consumption) */
        el.perfSpark = epMapped && epH.points.length && el.performancePct != null ? epH.points.map(function (q) { return q.v; }).concat(el.performancePct) : [];
      }

      function flattenHist(hist) {
        var out = [];
        if (!hist) return out;
        Object.keys(hist).forEach(function (year) {
          var y = parseInt(year, 10);
          if (!isFinite(y)) return;
          Object.keys(hist[year] || {}).forEach(function (month) {
            var mo = MONTH_I[String(month).toLowerCase()];
            if (mo == null) {
              var mn = parseInt(month, 10);
              mo = isFinite(mn) ? mn - 1 : null;
            }
            if (mo == null) return;
            Object.keys(hist[year][month] || {}).forEach(function (day) {
              var da = parseInt(String(day).split(" ").pop(), 10);
              if (!isFinite(da)) return;
              var hData = hist[year][month][day];
              Object.keys(hData || {}).forEach(function (hr) {
                if (hData[hr] == null || hData[hr] === "") return;
                var v = parseFloat(hData[hr]);
                if (!isFinite(v)) return;
                var hi = HOUR_I[String(hr).toLowerCase()];
                if (hi == null) hi = HOUR_I[hr];
                if (hi == null) {
                  var hn = parseInt(hr, 10);
                  hi = isFinite(hn) ? hn : null;
                }
                if (hi == null) return;
                out.push({ y: y, m: mo, d: da, h: hi, val: v });
              });
            });
          });
        });
        out.sort(function (a, b) { return a.y - b.y || a.m - b.m || a.d - b.d || a.h - b.h; });
        return out;
      }

      function nowParts() {
        try {
          var parts = new Intl.DateTimeFormat("en-GB", {
            timeZone: siteTimezone(),
            year: "numeric",
            month: "numeric",
            day: "numeric",
            hour: "numeric",
            minute: "numeric",
            hourCycle: "h23"
          }).formatToParts(new Date());
          var get = function (t) {
            var x = parts.find(function (p) { return p.type === t; });
            return x ? parseInt(x.value, 10) : NaN;
          };
          var h = get("hour");
          if (h === 24) h = 0;
          return { y: get("year"), m: get("month") - 1, d: get("day"), h: h, mi: get("minute") };
        } catch (e) {
          var n = new Date();
          return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate(), h: n.getHours(), mi: n.getMinutes() };
        }
      }

      function shiftDay(y, m, d, delta) {
        var dt = new Date(Date.UTC(y, m, d));
        dt.setUTCDate(dt.getUTCDate() + delta);
        return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate() };
      }

      function hoursThrough(flat, y, m, d, maxH) {
        var hours = [], i;
        for (i = 0; i <= maxH; i++) hours.push(null);
        (flat || []).forEach(function (pt) {
          if (pt.y === y && pt.m === m && pt.d === d && pt.h >= 0 && pt.h <= maxH) hours[pt.h] = pt.val;
        });
        return hours;
      }

      function sumKnown(arr) {
        var s = 0, n = 0;
        (arr || []).forEach(function (v) {
          if (v != null && isFinite(v)) { s += v; n++; }
        });
        return n ? s : null;
      }

      /* FIN nav name is Hourly_Energy_Consumption. Each sample is that hour's
         kWh. Energy today is midnight through the current hour, Dubai time.
         Yesterday uses the same hours so the percent and the spark match. */
      var hourlyFlat = flattenHist(p.power_history.Hourly_Energy_Consumption_his);
      var nowP = nowParts();
      var yestP = shiftDay(nowP.y, nowP.m, nowP.d, -1);
      var todayHours = hoursThrough(hourlyFlat, nowP.y, nowP.m, nowP.d, nowP.h);
      var yestHours = hoursThrough(hourlyFlat, yestP.y, yestP.m, yestP.d, nowP.h);
      var todayKwh = sumKnown(todayHours);
      var yestKwh = sumKnown(yestHours);
      var energyMwh = pointUnit(p, 'Hourly_Energy_Consumption_his') === 'mwh';
      {   /* every project: the bottom bar's Energy consumption reading (EKO_HEAT.energy) */
        var consumptionUnit = pointUnit(p, 'Hourly_Energy_Consumption_his');
        site.medicalEnergyHours = !consumptionUnit || ['wh', 'kwh', 'mwh'].includes(consumptionUnit) ? hourlyFlat.map(function (pt) {
          return { day: ymd(new Date(pt.y, pt.m, pt.d)), hour: pt.h, kwh: pt.val * (energyMwh ? 1000 : consumptionUnit === 'wh' ? 0.001 : 1) };
        }) : [];
      }
      if (todayKwh != null) {
        set(m, "energyTodayKwh", trunc1(energyMwh ? todayKwh * 1000 : todayKwh));
        set(m, "energyTodayMwh", trunc1(energyMwh ? todayKwh : todayKwh / 1000));
      } else {
        m.energyTodayKwh = null;
        m.energyTodayMwh = null;
      }
      /* CO2 today from the Carbon point's history (Carbon_Emissions_his, from the site mapping).
         The backend averages each hour's samples, so a kg/h rate's hour value is that hour's kg; the current hour counts
         for the minutes gone. An hour with no sample leaves the total unknown, never smaller. Only a kg/h rate is
         integrated: any other unit is not known to be a rate, so nothing is shown rather than a wrong sum. */
      var co2Hours = hoursThrough(flattenHist(p.power_history.Carbon_Emissions_his), nowP.y, nowP.m, nowP.d, nowP.h);
      var co2Rate = /^kg(co2|co₂)?\/h(r)?$/.test(pointUnit(p, 'Carbon_Emissions_his'));
      var co2Frac = (nowP.mi || 0) / 60;   /* the site clock's minutes: a half-hour browser offset must not shift them */
      var co2Gap = co2Hours.some(function (v, h) { return v == null && (h < nowP.h || co2Frac > 0); });
      /* the strip's Carbon emission series (client, 3 Dec): each hour's kg from the Carbon point's history (a kg/h rate's hour
         value is that hour's kg, as above); any other unit is not known to be a rate, so no series rather than a wrong one */
      var co2Unit = pointUnit(p, 'Carbon_Emissions_his');
      site.medicalCarbonHours = co2Rate || !co2Unit || /^kg(co2|co₂)?$/.test(co2Unit) ? flattenHist(p.power_history.Carbon_Emissions_his).map(function (pt) {
        return { day: ymd(new Date(pt.y, pt.m, pt.d)), hour: pt.h, kg: pt.val };
      }) : [];
      m.co2TodayKg = historyHas(p, 'Carbon_Emissions_his') && co2Rate && !co2Gap
        ? trunc1(co2Hours.reduce(function (s, v, h) { return s + (v || 0) * (h < nowP.h ? 1 : co2Frac); }, 0)) : null;
      /* Energy Saving by period: the four dedicated Energy Saving points' daily (24 h) history (energy_saving_*_his, Data Mapping
         › Historical › Energy Saving; never the Energy Waste points). Each point counts once a day, its last reading of that day (a
         daily value FIN collected more than once is not added twice); the points are then summed per day. None mapped: no savingDays. */
      var ymdOf = function (pt) { return pt.y + '-' + String(pt.m + 1).padStart(2, '0') + '-' + String(pt.d).padStart(2, '0'); };
      var dailyOf = function (metrics) {
        var his = metrics.map(function (k) { return k + '_his'; }).filter(function (k) { return historyHas(p, k); });
        if (!his.length) return null;
        var out = { points: his.length, today: ymdOf(nowP), days: {}, byPoint: {},   /* byPoint: the report's [EKO report] check */
          metrics: his.map(function (k) { return k.replace(/_his$/, ''); }) };
        his.forEach(function (k) {
          var last = {}, at = out.byPoint[k] = {}, metric = k.replace(/_his$/, '');
          /* the day FIN stamped the reading on (no shift to the day before: client-confirmed) */
          flattenHist(p.power_history[k]).forEach(function (pt) { last[ymdOf(pt)] = pt.val; at[ymdOf(pt)] = pt.val + ' @' + String(pt.h).padStart(2, '0') + 'h'; });   /* sorted by time: the day's last reading wins */
          Object.keys(last).forEach(function (d) {
            var day = out.days[d] || (out.days[d] = { kwh: 0, n: 0, pts: {} });
            day.kwh += last[d]; day.n++; day.pts[metric] = last[d];
          });
        });
        return out;
      };
      if (el) {
        el.savingDays = dailyOf(['energy_saving_idle', 'energy_saving_hvac', 'energy_saving_pf', 'energy_saving_imbalance']);
        /* The reports' cost (report-api.js savingFor): each category's Cost point history (cost_impact_*_his, ADNOC only,
           finSettings.ts), by the same daily rule as Saving. Its `kwh` fields hold the Cost point's own value (AED), as FIN gives it. */
        el.savingCostDays = dailyOf(['cost_impact_idle', 'cost_impact_hvac', 'cost_impact_pf', 'cost_impact_imbalance']);
      }
      /* Hourly water for the Utilities: Water report's table and ADNOC's Water Today, by what the mapping says the history is:
         - "Cumulative water meter" (a totalizer; ADNOC also asks for Total_Water_Consumption_last_his, each hour's LAST reading,
           finSettings.ts): an hour's consumption = its last reading − the previous hour's last reading, on the site clock; never a
           sum of readings. No reading in the previous hour: the change spans more hours ('gap'); a fall is a meter reset ('reset'),
           never negative. The day = today's last reading − yesterday's 23:00 reading (null after a reset or without that reading).
         - "Water use per hour" (the history already holds each hour's volume): those values as they are.
         'YYYY-MM-DD HH' keys. `readings`: today's raw values, for the report's [EKO report] check. */
      if (site.water) {
        var totKey = 'Total_Water_Consumption_last_his', totHours = null, totSrc = null, srcKey = null, dayTotal = null, todayRaw = {};
        var todayYmd = ymdOf(nowP), yest23 = ymdOf(Object.assign(shiftDay(nowP.y, nowP.m, nowP.d, -1), { h: 23 })) + ' 23';
        if (historyHas(p, totKey)) {
          totHours = {}; totSrc = 'totalizer'; srcKey = totKey;
          var prevT = null, prevV = null, endYest = null, lastToday = null, resetToday = false;
          flattenHist(p.power_history[totKey]).forEach(function (pt) {
            var t = Date.UTC(pt.y, pt.m, pt.d, pt.h), dv = pt.val - prevV, k = ymdOf(pt) + ' ' + String(pt.h).padStart(2, '0');
            totHours[k] = prevT !== t - 36e5 ? 'gap' : dv < 0 ? 'reset' : Math.round(dv * 1000) / 1000;
            if (k === yest23) endYest = pt.val;
            if (k.slice(0, 10) === todayYmd && pt.h <= nowP.h) { lastToday = pt.val; todayRaw[k.slice(11)] = pt.val; if (totHours[k] === 'reset') resetToday = true; }
            prevT = t; prevV = pt.val;
          });
          dayTotal = endYest != null && lastToday != null && !resetToday && lastToday >= endYest ? Math.round((lastToday - endYest) * 1000) / 1000 : null;   /* a fall is never negative water */
        } else if (waterHistoryKey(p) === HOURLY_WATER_HISTORY && historyHas(p, HOURLY_WATER_HISTORY)) {
          totHours = {}; totSrc = 'hourly'; srcKey = HOURLY_WATER_HISTORY;
          flattenHist(p.power_history[HOURLY_WATER_HISTORY]).forEach(function (pt) {
            var k = ymdOf(pt) + ' ' + String(pt.h).padStart(2, '0');
            totHours[k] = pt.val >= 0 ? pt.val : 'reset';
            if (k.slice(0, 10) === todayYmd) todayRaw[k.slice(11)] = pt.val;
          });
        }
        var totUnit = String((p.units || {})[srcKey] || '').trim();
        site.water.totalizerHours = totHours ? { source: totSrc, unit: /^m(3|³)$/i.test(totUnit) ? 'm³' : totUnit, now: todayYmd + ' ' + String(nowP.h).padStart(2, '0'), hours: totHours, dayTotal: dayTotal, readings: todayRaw } : null;
      }
      // real mode's basis.asOf is already the live site clock (a getter, applyReportingBasis)
      if (site.basis && !realMode) site.basis.asOf = String(nowP.h).padStart(2, "0") + ":00";
      var energyRow = summaryRow(site, "energy");
      if (energyRow && historyHas(p, 'Hourly_Energy_Consumption_his')) {
        energyRow.d = 1;
        energyRow.u = energyMwh ? 'MWh' : 'kWh';
        energyRow.metric = energyMwh ? 'energyTodayMwh' : 'energyTodayKwh';
      }
      if (energyRow) {
        energyRow.spark = todayHours;
        energyRow.sparkCompare = yestHours;
        if (todayKwh != null && yestKwh != null && yestKwh !== 0) {
          var yPct = Math.round(((todayKwh - yestKwh) / Math.abs(yestKwh)) * 100);
          var ySign = yPct > 0 ? "+" : "";
          energyRow.deltaEn = ySign + yPct + "% vs yesterday";
          energyRow.deltaAr = ySign + yPct + "% مقارنة بالأمس";
        } else {
          energyRow.deltaEn = null;
          energyRow.deltaAr = null;
        }
        changed = true;
      }

      if (site.power && site.power.bva && site.power.bva.ranges) {
        var bvaLabs = [], bvaI;
        for (bvaI = 0; bvaI < todayHours.length; bvaI++) bvaLabs.push(String(bvaI).padStart(2, "0"));
        site.power.bva.ranges.today = {
          unit: "kWh",
          labels: bvaLabs,
          actual: todayHours,
          baseline: yestHours.map(function (v) { return v == null ? null : v; })
        };
        changed = true;
      }

      if (historyHas(p, 'Hourly_Energy_Consumption_his') && (!injected || injected.energyFromHourly !== false)) {
        var kwhScale = energyMwh ? 1000 : 1;
        function sumMonth(y, mo) {
          var s = 0, n = 0;
          hourlyFlat.forEach(function (pt) {
            if (pt.y === y && pt.m === mo && pt.val != null && isFinite(pt.val)) { s += pt.val; n++; }
          });
          return n ? s * kwhScale : null;
        }
        var lastHour = null, hi;
        for (hi = todayHours.length - 1; hi >= 0; hi--) {
          if (todayHours[hi] != null && isFinite(todayHours[hi])) { lastHour = todayHours[hi] * kwhScale; break; }
        }
        var liveNow = mapsKey(p, 'current_month') ? asNum(p.current_month) : null;
        if (liveNow != null) liveNow = energyMwh ? liveNow * 1000 : liveNow;
        var currentNow = liveNow != null ? liveNow : lastHour;
        if (!mapsKey(p, 'hourly_energy') && currentNow != null) {
          set(el, 'currentKw', trunc1(currentNow));
          set(el, 'loadUnit', 'kW');
          set(m, 'loadNowKw', trunc1(currentNow));
          var facRow = summaryRow(site, 'facility');
          if (facRow) { facRow.d = 1; facRow.u = 'kW'; facRow.metric = 'loadNowKw'; facRow.capEn = null; facRow.capAr = null; facRow.notConfigured = false; }
        }
        var monthSum = sumMonth(nowP.y, nowP.m);
        if (riskMonthKwh == null) riskMonthKwh = monthSum;
        if (!mapsKey(p, 'current_month') || !injected || injected.energyMonthOwn !== true) {
          if (monthSum != null) {
            set(el, 'mtdKwh', trunc1(monthSum));
            set(el, 'mtdMwh', trunc1(monthSum / 1000));
            set(el, 'mtdUnit', 'kWh');
          }
        }
        var prevM = nowP.m - 1, prevY = nowP.y;
        if (prevM < 0) { prevM = 11; prevY -= 1; }
        var prevSum = sumMonth(prevY, prevM);
        if (prevSum != null && site.power) set(site.power, 'prevMonthKwh', trunc1(prevSum));
        if (site.power) site.power.energyFromFin = true;
      }

      function todayHourly(flat) {
        var now = nowParts();
        var n = Math.min(24, Math.max(1, now.h + 1));
        var hours = [], i;
        for (i = 0; i < n; i++) hours[i] = null;
        (flat || []).forEach(function (p) {
          if (p.y === now.y && p.m === now.m && p.d === now.d && p.h >= 0 && p.h < n) {
            hours[p.h] = Math.trunc(p.val * 100) / 100;
          }
        });
        return hours;
      }

      function cmpPoint(a, b) {
        return a.y - b.y || a.m - b.m || a.d - b.d || a.h - b.h;
      }

      function latestPoint(flats) {
        var latest = null;
        (flats || []).forEach(function (flat) {
          (flat || []).forEach(function (p) {
            if (!latest || cmpPoint(p, latest) > 0) latest = p;
          });
        });
        return latest;
      }

      function firstPoint(flats) {
        var first = null;
        (flats || []).forEach(function (flat) {
          (flat || []).forEach(function (p) {
            if (!first || cmpPoint(p, first) < 0) first = p;
          });
        });
        return first;
      }

      function mondayOf(p) {
        var dt = new Date(p.y, p.m, p.d);
        dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
        return dt;
      }

      function weekKey(dt) {
        return dt.getFullYear() + "-" + (dt.getMonth() + 1) + "-" + dt.getDate();
      }

      function lastNWeeks(flats, n) {
        var now = nowParts();
        var end = mondayOf(now);
        var keys = [], i, dt;
        for (i = n - 1; i >= 0; i--) {
          dt = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i * 7);
          keys.push({ k: weekKey(dt), y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate() });
        }
        return keys;
      }

      function lastNMonths(flats, n) {
        var now = nowParts();
        var keys = [], i, mm, yy;
        for (i = n - 1; i >= 0; i--) {
          mm = now.m - i;
          yy = now.y;
          while (mm < 0) { mm += 12; yy -= 1; }
          keys.push({ k: yy + "-" + (mm + 1), y: yy, m: mm });
        }
        return keys;
      }

      function lastNHours(flats, n) {
        var now = nowParts();
        var end = new Date(now.y, now.m, now.d, now.h);
        var keys = [], i, dt;
        for (i = n - 1; i >= 0; i--) {
          dt = new Date(end.getTime() - i * 36e5);
          keys.push({
            k: dt.getFullYear() + "-" + (dt.getMonth() + 1) + "-" + dt.getDate() + "-" + dt.getHours(),
            y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate(), h: dt.getHours()
          });
        }
        return keys;
      }

      function bucket(flat, keyFn, keys, mode, gaps) {
        var map = {};
        (flat || []).forEach(function (p) {
          var k = keyFn(p);
          if (!map[k]) map[k] = { sum: 0, max: -Infinity };
          map[k].sum += p.val;
          if (p.val > map[k].max) map[k].max = p.val;
        });
        return keys.map(function (dk) {
          var row = map[dk.k];
          if (!row) return gaps || mode === 'max' ? null : 0;
          var v = mode === "max" ? row.max : row.sum;
          return Math.trunc(v * 100) / 100;
        });
      }

      function pointWeekKey(p) {
        return weekKey(mondayOf(p));
      }

      function pointMonthKey(p) {
        return p.y + "-" + (p.m + 1);
      }

      function byHour(flat, keys) {
        var map = {};
        (flat || []).forEach(function (p) {
          map[p.y + "-" + (p.m + 1) + "-" + p.d + "-" + p.h] = p.val;
        });
        return keys.map(function (hk) {
          var v = map[hk.k];
          return v == null ? 0 : Math.trunc(v * 100) / 100;
        });
      }

      function weekBarLabels(keys) {
        return keys.map(function (dk) {
          var sun = new Date(dk.y, dk.m, dk.d + 6);
          return dk.d + "–" + sun.getDate();
        });
      }

      function weekSpanLabel(keys) {
        if (!keys.length) return "";
        var a = keys[0], b = keys[keys.length - 1];
        var sun = new Date(b.y, b.m, b.d + 6);
        if (a.m === sun.getMonth() && a.y === sun.getFullYear()) return a.d + "–" + sun.getDate();
        return a.d + " " + MON[a.m] + "–" + sun.getDate() + " " + MON[sun.getMonth()];
      }

      function monthLabels(keys) {
        var years = {};
        keys.forEach(function (dk) { years[dk.y] = 1; });
        var multi = Object.keys(years).length > 1;
        return keys.map(function (dk) {
          return multi ? MON[dk.m] + " " + String(dk.y).slice(2) : MON[dk.m];
        });
      }

      function hourLabels(n) {
        var out = [], i;
        for (i = 0; i < n; i++) out.push((i % 2 === 0 || i === n - 1) ? String(i).padStart(2, "0") : "");
        return out;
      }

      function hourLabelsFromKeys(keys) {
        return keys.map(function (hk, i) {
          return (i % 2 === 0) ? String(hk.h).padStart(2, "0") : "";
        });
      }

      /* per board: an hour no meter reported is null (a gap), never 0 kWh */
      function todayHourlyGaps(flat) {
        var now = nowParts();
        var n = Math.min(24, Math.max(1, now.h + 1));
        var hours = [], i;
        for (i = 0; i < n; i++) hours[i] = null;
        (flat || []).forEach(function (pt) {
          if (pt.y === now.y && pt.m === now.m && pt.d === now.d && pt.h >= 0 && pt.h < n) hours[pt.h] = Math.trunc(pt.val * 100) / 100;
        });
        return hours;
      }
      function byHourGaps(flat, keys) {
        var map = {};
        (flat || []).forEach(function (pt) { map[pt.y + "-" + (pt.m + 1) + "-" + pt.d + "-" + pt.h] = pt.val; });
        return keys.map(function (hk) { var v = map[hk.k]; return v == null ? null : Math.trunc(v * 100) / 100; });
      }

      var boardList = mappedBoards(p);
      var fromHourly = !!(hourlyFlat && hourlyFlat.length && !boardList.length && (!injected || injected.energyFromHourly !== false) && historyHas(p, 'Hourly_Energy_Consumption_his'));
      if (fromHourly) {
        var buildingFlat = hourlyFlat.map(function (pt) {
          return { y: pt.y, m: pt.m, d: pt.d, h: pt.h, val: pt.val * (energyMwh ? 1000 : 1) };
        });
        boardList = [{ name: 'Building', hue: '#4EA3E8', his: 'Hourly_Energy_Consumption_his', live: 'hourly_energy', pmu: null }];
      }
      /* Demo figures (or the standalone prototype) with no board mapped: the sample boards stay */
      var ZONE_FIELDS = ["zones", "zonesAr", "zoneHues", "zoneHourly", "zoneLast24", "zoneWeekly", "zoneMonthly",
        "zoneWTD", "zoneMTD", "zoneYesterday", "zonePrevWeek", "zonePrevMonth", "pmuFlats"];
      var sampleBoards = null;
      if (site.power && !realMode && !boardList.length) {
        sampleBoards = {};
        ZONE_FIELDS.forEach(function (k) { if (k in site.power) sampleBoards[k] = site.power[k]; });
      }
      if (site.power) {
        var flats = fromHourly ? [buildingFlat] : boardList.map(function (b) {
          var rows = b.his ? flattenHist(p.power_history[b.his]) : [];
          if (!rows.length && b.point) rows = savedPointSeries(b.point, flattenHist) || [];
          return rows;
        });
        site.power.pmuFlats = {};
        if (boardMeterLinks) {
          boardList.forEach(function (b, i) { if (b.pmu) site.power.pmuFlats[meterKey(b.pmu)] = flats[i]; });
        }
        (configuredMeters() || []).forEach(function (m) {
          var meterFlat = m.his && historyHas(p, m.his) ? flattenHist(p.power_history[m.his]) : [];
          if (!meterFlat.length && m.point) meterFlat = savedPointSeries(m.point, flattenHist) || [];
          if (meterFlat.length) site.power.pmuFlats[m.name] = hourlyUse(meterFlat);
        });
        var peakHistoryMw = pointUnit(p, 'Peak_Demand_his') === 'mw';
        var peakFlat = flattenHist(p.power_history.Peak_Demand_his).map(function (pt) {
          return Object.assign({}, pt, { val: pt.val * (peakHistoryMw ? 1000 : 1) });
        });
        var allFlats = flats.concat([peakFlat]);
        site.power.zones = boardList.map(function (b) { return b.name; });
        site.power.zonesAr = site.power.zones.slice();
        site.power.zoneHues = boardList.map(function (b) { return b.hue; });
        var todayZ = flats.map(todayHourlyGaps);
        var todayLen = todayZ[0] ? todayZ[0].length : todayHourlyGaps([]).length;
        site.power.zoneHourly = todayZ;
        changed = true;
        var hourKeys = lastNHours(allFlats, 1);
        site.power.zoneLast24 = flats.map(function (f) { return byHourGaps(f, hourKeys); });
        site.power.peakLast24 = byHourGaps(peakFlat, hourKeys);
        /* The viewer timeline: the site's load per clock hour over the last
           25 hours, oldest first, as the hourly average in kW. The zone meters
           report the energy used in each hour, and a kWh used over one hour is
           a 1 kW average, so their sum is the site's hourly-average load. Each
           hour keeps its real start (start + i × stepMs); an hour no meter has
           reported (the current one, usually) is null: a gap, never a dip to
           zero. AED/h and kg CO2/h derive from it at render. */
        var tlKeys = lastNHours(allFlats, 25);
        var tlSeen = {};
        flats.forEach(function (f) { f.forEach(function (pt) { tlSeen[pt.y + "-" + (pt.m + 1) + "-" + pt.d + "-" + pt.h] = 1; }); });
        var tlZones = flats.map(function (f) { return byHour(f, tlKeys); });
        var tlNow = Date.now();
        site.timeline24 = {
          /* the site clock (Dubai) is a whole-hour offset from UTC, so its
             hours start where UTC hours do */
          start: Math.floor(tlNow / 36e5) * 36e5 - (tlKeys.length - 1) * 36e5,
          stepMs: 36e5,
          asOf: tlNow,
          kw: tlKeys.map(function (hk, i) {
            if (!tlSeen[hk.k]) return null;
            var sum = 0;
            tlZones.forEach(function (z) { sum += z[i] || 0; });
            return Math.trunc(sum * 100) / 100;
          })
        };
        /* Today's peak demand for the timeline: the highest Peak_Demand_his
           value today (kW) and the clock hour it fell in. The curve is hourly,
           so the hour is as precise as the strip needs. */
        var tlToday = nowParts(), tlPk = null;
        peakFlat.forEach(function (pt) {
          if (pt.y !== tlToday.y || pt.m !== tlToday.m || pt.d !== tlToday.d) return;
          if (!tlPk || pt.val > tlPk.val) tlPk = pt;
        });
        site.timeline24.peak = tlPk
          ? { v: Math.trunc(tlPk.val * 100) / 100, t: Math.floor(tlNow / 36e5) * 36e5 - (tlToday.h - tlPk.h) * 36e5 }
          : null;
        var weekKeys = lastNWeeks(allFlats, 6);
        var monthKeys = lastNMonths(allFlats, 6);
        site.power.zoneWeekly = flats.map(function (f) { return bucket(f, pointWeekKey, weekKeys, "sum"); });
        site.power.peakWeekly = bucket(peakFlat, pointWeekKey, weekKeys, "max");
        site.power.weekRange = weekSpanLabel(weekKeys);
        if (monthKeys.length) {
          site.power.zoneMonthly = flats.map(function (f) { return bucket(f, pointMonthKey, monthKeys, "sum"); });
          site.power.peakMonthly = bucket(peakFlat, pointMonthKey, monthKeys, "max");
          changed = true;
        }
        var now = nowParts();
        var weekStart = mondayOf(now);
        function sumIf(flat, test) {
          var sum = 0, n = 0;
          (flat || []).forEach(function (pt) {
            if (test(pt)) { sum += pt.val; n++; }
          });
          return n ? Math.trunc(sum * 100) / 100 : null;
        }
        site.power.zoneWTD = flats.map(function (flat) {
          return sumIf(flat, function (pt) {
            var dt = new Date(pt.y, pt.m, pt.d);
            return dt.getTime() >= weekStart.getTime() && (pt.y < now.y || (pt.y === now.y && (pt.m < now.m || (pt.m === now.m && pt.d <= now.d))));
          });
        });
        site.power.zoneMTD = flats.map(function (flat) {
          return sumIf(flat, function (pt) { return pt.y === now.y && pt.m === now.m; });
        });
        var yest = new Date(now.y, now.m, now.d - 1);
        site.power.zoneYesterday = flats.map(function (flat) {
          return sumIf(flat, function (pt) {
            return pt.y === yest.getFullYear() && pt.m === yest.getMonth() && pt.d === yest.getDate();
          });
        });
        var prevMon = new Date(weekStart.getTime() - 7 * 864e5);
        var prevSun = new Date(weekStart.getTime() - 864e5);
        site.power.zonePrevWeek = flats.map(function (flat) {
          return sumIf(flat, function (pt) {
            var dt = new Date(pt.y, pt.m, pt.d);
            return dt.getTime() >= prevMon.getTime() && dt.getTime() <= prevSun.getTime();
          });
        });
        var pm = now.m - 1, py = now.y;
        if (pm < 0) { pm = 11; py -= 1; }
        site.power.zonePrevMonth = flats.map(function (flat) {
          return sumIf(flat, function (pt) { return pt.y === py && pt.m === pm; });
        });
        changed = true;
        var peakToday = todayHourly(peakFlat);
        site.power.peakSeries = peakToday;
        if (peakFlat.length || mapsKey(p, 'peak_demand')) site.power.peakFromFin = true;
        var peakReported = peakToday.filter(function (v) { return v != null; });
        var pkSum = 0;
        peakReported.forEach(function (v) { pkSum += v; });
        site.power.peakAvgKw = peakReported.length ? Math.trunc((pkSum / peakReported.length) * 10) / 10 : null;
        var nH = todayLen;
        var hourLab = hourKeys.length
          ? String(hourKeys[hourKeys.length - 1].h).padStart(2, "0") + ":00"
          : "";
        site.power.trendX = {
          hourly: hourLab ? [hourLab] : [],
          today: hourLabels(nH),
          weekly: weekBarLabels(weekKeys),
          monthly: monthLabels(monthKeys)
        };
        if (sampleBoards) Object.assign(site.power, sampleBoards);
        if (site.water) {
          var w = site.water;
          w.historyHourly = waterHourly;
          w.todayM3 = null;
          w.avgDrawM3Day = null;
          w.latestReadingHour = null;
          w.sparkToday = [];
          w.hourly = [];
          w.todayH = [];
          w.weekly = [];
          w.monthly = [];
          w.trendX = null;
          w.weekRange = '';
          var wRaw = waterHistory ? flattenHist(p.power_history[waterHistory]) : [];
          var wFlat = [];
          wRaw.forEach(function (pt, i) {
            if ((!w.historyHourly && !i) || cmpPoint(pt, now) > 0) return;
            var volume = w.historyHourly ? pt.val : pt.val - wRaw[i - 1].val;
            if (isFinite(volume) && (w.historyHourly || volume >= 0)) wFlat.push(Object.assign({}, pt, { val: volume }));
          });
          var last7 = [];
          if (wFlat.length) {
            var lastWaterReading = wFlat[wFlat.length - 1];
            w.latestReadingHour = Date.UTC(lastWaterReading.y, lastWaterReading.m, lastWaterReading.d, lastWaterReading.h);
            var wToday = hoursThrough(wFlat, now.y, now.m, now.d, now.h);
            var wHourK = lastNHours([wFlat], 1);
            var wWeekK = lastNWeeks([wFlat], 6);
            var wMonthK = lastNMonths([wFlat], 6);
            w.hourly = byHourGaps(wFlat, wHourK);
            w.todayH = wToday;
            w.weekly = bucket(wFlat, pointWeekKey, wWeekK, "sum", true);
            w.monthly = bucket(wFlat, pointMonthKey, wMonthK, "sum", true);
            w.trendX = {
              hourly: wHourK.length ? [String(wHourK[wHourK.length - 1].h).padStart(2, "0") + ":00"] : [],
              today: hourLabels(wToday.length),
              weekly: weekBarLabels(wWeekK),
              monthly: monthLabels(wMonthK)
            };
            w.weekRange = weekSpanLabel(wWeekK);
            var wtSum = sumKnown(wToday);
            if (wtSum != null) {
              w.todayM3 = wtSum;
              waterToday = wtSum;
            }
            var dayKey = function (pt) { return pt.y + "-" + (pt.m + 1) + "-" + pt.d; };
            var waterDays = [];
            for (var di = 6; di >= 0; di--) {
              waterDays.push({ k: dayKey(shiftDay(now.y, now.m, now.d, -di)) });
            }
            last7 = bucket(wFlat, dayKey, waterDays, "sum", true).filter(function (v) { return v != null; });
            if (last7.length) w.avgDrawM3Day = sumKnown(last7) / last7.length;
            var reportedToday = wToday.filter(function (v) { return v != null; });
            w.sparkToday = reportedToday.length > 1 ? reportedToday : last7;
          }
          applySparkAndDelta(summaryRow(site, 'water'), last7);
          changed = true;
        }
      }

      // ---- GAS page wiring ------------------------------------------------
      if (site.gas) {
        if (asNum(p.total_gas) != null) {   // a non-numeric reading must not erase the last valid one
          site.gas.todayM3 = trunc1(asNum(p.total_gas));
          changed = true;
        }
        if (p.power_history && p.power_history.Total_Gas_Consumption_his) {
          // Gas meters report cumulative m³ — derive consumption via delta
          var gRaw = flattenHist(p.power_history.Total_Gas_Consumption_his);
          var gFlat = [];
          var gi;
          for (gi = 1; gi < gRaw.length; gi++) {
            var gdlt = gRaw[gi].val - gRaw[gi - 1].val;
            if (!isFinite(gdlt) || gdlt < 0) gdlt = 0;
            gFlat.push({ y: gRaw[gi].y, m: gRaw[gi].m, d: gRaw[gi].d, h: gRaw[gi].h, val: gdlt });
          }
          if (gFlat.length) {
            var gNow    = nowParts();
            var gToday  = todayHourly(gFlat);
            var gHourK  = lastNHours([gFlat], 1);
            var gWeekK  = lastNWeeks([gFlat], 6);
            var gMonthK = lastNMonths([gFlat], 6);

            site.gas.hourly  = byHour(gFlat, gHourK);
            site.gas.todayH  = gToday;
            site.gas.weekly  = bucket(gFlat, pointWeekKey, gWeekK, "sum");
            site.gas.monthly = bucket(gFlat, pointMonthKey, gMonthK, "sum");
            site.gas.trendX  = {
              hourly:  gHourK.length ? [String(gHourK[gHourK.length - 1].h).padStart(2, "0") + ":00"] : [],
              today:   hourLabels(gToday.length),
              weekly:  weekBarLabels(gWeekK),
              monthly: monthLabels(gMonthK)
            };
            site.gas.weekRange = weekSpanLabel(gWeekK);

            // Today total (sum of hourly deltas) overrides the scalar if history exists
            var gtSum = 0, gtN = 0;
            for (gi = 0; gi < gToday.length; gi++) {
              if (gToday[gi]) { gtSum += gToday[gi]; gtN++; }
            }
            if (gtN) {
              site.gas.todayM3 = trunc1(gtSum);
              set(m, "gasTodayM3", site.gas.todayM3);
            }

            // 7-day average
            var gDay7 = [], gdi, gddt;
            for (gdi = 6; gdi >= 0; gdi--) {
              gddt = new Date(gNow.y, gNow.m, gNow.d - gdi);
              gDay7.push({ k: gddt.getFullYear() + "-" + (gddt.getMonth() + 1) + "-" + gddt.getDate(),
                           y: gddt.getFullYear(), m: gddt.getMonth(), d: gddt.getDate() });
            }
            var gLast7 = bucket(gFlat, function(pt){ return pt.y + "-" + (pt.m + 1) + "-" + pt.d; }, gDay7, "sum");
            var ga7 = 0, gn7 = 0;
            gLast7.forEach(function(v){ if (v) { ga7 += v; gn7++; } });
            if (gn7) site.gas.avg7M3 = trunc1(ga7 / gn7);

            // Month-to-date
            var gmtdSum = 0;
            gFlat.forEach(function(pt){
              if (pt.y === gNow.y && pt.m === gNow.m) gmtdSum += pt.val;
            });
            if (gmtdSum > 0) site.gas.mtdM3 = trunc1(gmtdSum);

            // daily14 — last 14 days for the bar chart (replaces mock array)
            var g14 = [], g14i, g14dt;
            for (g14i = 13; g14i >= 0; g14i--) {
              g14dt = new Date(gNow.y, gNow.m, gNow.d - g14i);
              g14.push({ k: g14dt.getFullYear() + "-" + (g14dt.getMonth() + 1) + "-" + g14dt.getDate(),
                         y: g14dt.getFullYear(), m: g14dt.getMonth(), d: g14dt.getDate() });
            }
            var gDaily14 = bucket(gFlat, function(pt){ return pt.y + "-" + (pt.m + 1) + "-" + pt.d; }, g14, "sum");
            if (gDaily14.some(function(v){ return v > 0; })) {
              site.gas.daily14          = gDaily14.map(function(v){ return v || 0; });
              site.gas.daily14StartDay  = g14[0].d;
            }

            changed = true;
          }
        }
      }
    }
    if (site.power) {
      var list = mappedBoards(p);
      if (list.length || realMode) {
        /* the board's live key; else its latest reported hour; else null (shown --), never 0 */
        var latest = function (series, name) {
          var i = (site.power.zones || []).indexOf(name);
          var s = i >= 0 && series ? series[i] : null;
          var v = s && s.length ? s[s.length - 1] : null;
          return v == null ? null : v;
        };
        var boards = list.map(function (b) {
          var kw = asNum(p[b.live]);
          if (kw == null) kw = latest(site.power.zoneLast24, b.name);
          if (kw == null) kw = latest(site.power.zoneHourly, b.name);
          return [b.name, kw];
        });
        var prev = site.power.boards;
        var same = prev && prev.length === boards.length && boards.every(function (b, i) {
          return prev[i] && prev[i][0] === b[0] && prev[i][1] === b[1];
        });
        var bases = {};
        list.forEach(function (b) {
          if (!b.base) return;
          var v = asNum(p[b.base]);
          if (v != null) bases[b.name] = v;
        });
        (configuredMeters() || []).forEach(function (m) {
          if (!m.base) return;
          var mv = asNum(p[m.base]);
          if (mv != null) bases[m.name] = mv;
        });
        site.power.baselines = bases;
        if (!same) {
          site.power.boards = boards;
          site.power.zones = list.map(function (b) { return b.name; });
          site.power.zonesAr = site.power.zones.slice();
          site.power.zoneHues = list.map(function (b) { return b.hue; });
          changed = true;
        }
      }
      // Anomalies tiles and measurements use live readings only; board history stays in the charts.
      if (boardMeterLinks) {
        liveBoardKwh = {};
        list.forEach(function (b) {
          if (!b.pmu) return;
          liveBoardKwh[meterKey(b.pmu)] = asNum(p[b.live]);
        });
        writeMeters(liveMeters);
      }
    }
    if (m.energyTodayKwh == null && site.power && Array.isArray(site.power.zoneHourly) && site.power.zoneHourly.length) {
      var zhSum = 0, zhN = 0, zhH, zhR;
      var zhLen = site.power.zoneHourly[0] ? site.power.zoneHourly[0].length : 0;
      var zhHours = [];
      for (zhH = 0; zhH < zhLen; zhH++) {
        var hourSum = 0, hourAny = false;
        for (zhR = 0; zhR < site.power.zoneHourly.length; zhR++) {
          var zv = site.power.zoneHourly[zhR] && site.power.zoneHourly[zhR][zhH];
          if (zv != null && isFinite(zv)) { hourSum += zv; hourAny = true; }
        }
        zhHours.push(hourAny ? hourSum : null);
        if (hourAny) { zhSum += hourSum; zhN++; }
      }
      if (zhN) {
        set(m, "energyTodayKwh", trunc1(zhSum));
        set(m, "energyTodayMwh", zhSum / 1000);
        if (site.power.bva && site.power.bva.ranges) {
          var zhLabs = [], zhi;
          for (zhi = 0; zhi < zhHours.length; zhi++) zhLabs.push(String(zhi).padStart(2, "0"));
          var cur = site.power.bva.ranges.today;
          var hasAct = cur && Array.isArray(cur.actual) && cur.actual.some(function (v) { return v != null; });
          if (!hasAct) {
            site.power.bva.ranges.today = {
              unit: "kWh",
              labels: zhLabs,
              actual: zhHours,
              baseline: (cur && cur.baseline) || zhHours.map(function () { return null; })
            };
          }
        }
      }
    }
    if (site.power && site.power.subview) {
      var sv = site.power.subview;
      sv.peakKw = m.peakTodayKw != null ? m.peakTodayKw : null;
      changed = true;
      var limitKw = m.contractedKw != null ? m.contractedKw : (site.power.contractedMw != null ? site.power.contractedMw * 1000 : null);
      if (limitKw) {
        sv.limitKw = limitKw;
        changed = true;
      }
      if (el && el.currentKw != null) sv.loadNowKw = el.currentKw;
    }
    /* ADNOC's totalizer: Water Today is the same series the report's hourly table reads (see totalizerHours), not the hourly means */
    var wth = site.water && site.water.totalizerHours;
    if (wth && wth.source === 'totalizer') { waterToday = wth.dayTotal == null ? null : trunc1(wth.dayTotal); site.water.todayM3 = waterToday; }
    if ((realMode && !sampleFill) || mapsKey(p, 'total_water') || waterHistory) {
      replaceReading(m, 'waterTodayM3', waterToday);
      replaceReading(site.water, 'todayM3', waterToday);
      var waterLanding = site.landing && site.landing.water;
      replaceReading(waterLanding, 'headEn', waterToday == null ? '--' : waterToday.toFixed(1) + ' m³ today');
      replaceReading(waterLanding, 'headAr', waterToday == null ? '--' : waterToday.toFixed(1) + ' م³ اليوم');
    }
    if (el && el.kpis && ((realMode && !sampleFill) || riskMonthKwh != null)) {
      el.kpis.concat(Object.values(el.liveWasteReadings || {})).forEach(function (k) {
        var share = riskMonthKwh && k.wasteKwh != null ? k.wasteKwh / Math.abs(riskMonthKwh) * 100 : null;
        replaceReading(k, 'sharePct', share);
      });
    }
    if (restoreSample) restoreSample();
    if (liveOverDemo) dropDemoWords(site, p);
    function clearMock(row) {
      if (!row) return;
      row.notConfigured = false;
      row.capEn = null;
      row.capAr = null;
    }
    if (mapsKey(p, 'hourly_energy')) clearMock(summaryRow(site, 'facility'));
    if (mapsKey(p, 'total_water') || waterHistory) clearMock(summaryRow(site, 'water'));
    if (mapsKey(p, 'total_gas') || historyHas(p, 'Total_Gas_Consumption_his')) clearMock(summaryRow(site, 'gas'));
    countUtilityAndEmsMeters(site, site.assets);
    if (changed) paint();
  }

  /* One FIN push can change several things (the equipment, the integration's point count, its heartbeat): each asks for a repaint, and every
     repaint rebuilds the whole shell. While a push is being applied they are collected and the dashboard is painted once, as the push ends. */
  var paintHeld = 0, paintAsked = false;
  function paint() {
    if (paintHeld) { paintAsked = true; return; }
    var E = window.EKO;
    if (E && typeof E.set === 'function') E.set({});
  }

  function norm(s) {
    return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  /* The same equipment: equal ignoring punctuation, or one name inside the other as whole dash-separated parts
     ("ILIANA ECO-ANC09-BF-02" holds "ECO-ANC09-BF-02"; "FCU-ANC09-FF-1" is not in "FCU-ANC09-FF-12" or "XFCU-ANC09-FF-1") */
  function namesMatch(a, b) {
    if (!a || !b) return false;
    var x = norm(a), y = norm(b);
    if (x === y) return true;
    var px = '-' + String(a).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') + '-';
    var py = '-' + String(b).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') + '-';
    return (x.length >= 3 && py.indexOf(px) !== -1) || (y.length >= 3 && px.indexOf(py) !== -1);
  }

  var PMU_CANON = [
    { id: "PMU09", db: "MCC 1" },
    { id: "PMU04", db: "MCC 2" },
    { id: "PMU05", db: "Kitchen SMDB" },
    { id: "PMU06", db: "LVFP" },
    { id: "PMU07", db: "ATS" },
    { id: "PMU08", db: "Sump pump" }
  ];

  function pmuKey(s) {
    var m = String(s || "").toUpperCase().match(/PMU\d+/);
    return m ? m[0] : "";
  }
  /* How a meter is keyed: Marsa Al Arab's by PMU number (its names carry more), any other site's by name */
  function meterKey(name) {
    return (fixtureSite && pmuKey(name)) || String(name || "");
  }

  function applyMeters(meters) {
    if (!liveOverDemo) return writeMeters(meters);
    liveMeters = meters || {};
    refreshLive();
  }

  function writeMeters(meters) {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!site || !site.power) return;
    liveMeters = meters || {};
    meters = liveMeters;
    // FIN reports no meter: demo figures and sample data keep the sample's meters until it does
    if (!Object.keys(meters).length && !configuredMeters() && (!realMode || sampleFill)) return;
    /* /pmu-live lists the meters the project's own meter profile matched (its prefixes, FIN's meter
       tags and the meters named in Settings), so every one is shown. Marsa Al Arab's are keyed by
       PMU number, which its board names and history follow; another site's meter keeps its own name. */
    var byKey = Object.create(null);
    var byName = Object.create(null);
    Object.keys(meters).forEach(function (name) {
      var k = meterKey(name);
      var reading = { name: name, row: meters[name] || {} };
      byKey[k] = reading;
      byName[name.toUpperCase()] = reading;
    });
    if (fixtureSite) {
      (site.assets || []).forEach(function (a) {
        var k = pmuKey(a.id);
        if (k && !byKey[k]) byKey[k] = { name: a.id, row: {} };
      });
    }
    var boards = meterBoards();
    function rowOf(id, equip, live) {
      var r = live && live.row;
      var board = boards.find(function (b) { return sameMeter(id, b.pmu) || (equip && sameMeter(equip, b.pmu)); });
      var link = board ? meterKey(board.pmu) : null;
      var db = board ? board.name : null;
      if (!db && live && live.name) db = (equip || live.name).replace(/^PMU\d+[_\- ]*/i, "").replace(/_/g, " ").trim();
      return {
        id: id,
        db: db || id,
        kw: r ? asNum(r.active_power) : null,
        a: r ? asNum(r.current) : null,
        hz: r ? asNum(r.frequency) : null,
        kwh: link && liveBoardKwh[link] != null ? liveBoardKwh[link] : (r ? asNum(r.total_energy) : null),
        v: r ? asNum(r.voltage) : null,
        pf: r ? asNum(r.power_factor) : null,
        fin: !!live,
        boardMeter: link
      };
    }
    var ids = Object.keys(byKey);
    ids.sort(function (a, b) {
      return (parseInt(a.replace(/\D/g, ""), 10) || 0) - (parseInt(b.replace(/\D/g, ""), 10) || 0) || (a < b ? -1 : a > b ? 1 : 0);
    });
    // no meter reported: the boards' meters are listed (readings "--"); a site that names none lists none
    if (!ids.length) ids = boards.map(function (b) { return meterKey(b.pmu); });
    var chosen = configuredMeters();
    if (chosen) {
      site.power.pmus = chosen.map(function (m) {
        var row = rowOf(m.name, m.equip, byName[m.name.toUpperCase()] || byName[m.equip.toUpperCase()] || byKey[meterKey(m.equip)]);
        row.main = m.main;
        return row;
      });
    } else {
      site.power.pmus = ids.map(function (id) { return rowOf(id, null, byKey[id]); });
    }
    site.power.anomIds = featuredMeters(site.power.pmus, boards);
    paint();
  }

  /* configured boards, else Marsa Al Arab's own */
  function meterBoards() {
    var list = CONFIGURED_BOARDS || (fixtureSite ? PMU_CANON.map(function (m) { return { name: m.db, pmu: m.id }; }) : []);
    return list.filter(function (b) { return b && b.pmu; });
  }

  /* A board's Meter names a meter by its whole name or its leading part (PMU01 for PMU01_MSB_1) */
  function sameMeter(id, text) {
    var a = String(id || "").toUpperCase(), b = String(meterKey(String(text || "").trim())).toUpperCase();
    if (!a || !b) return false;
    return a === b || (a.indexOf(b) === 0 && /[^A-Z0-9]/.test(a.charAt(b.length)));
  }

  /* The meters Anomalies leads with: every one for PMU measurement; else the main ones (ticked Main, then those boards name); else all */
  function featuredMeters(pmus, boards) {
    var all = pmus.map(function (u) { return u.id; });
    if (injected && injected.anomalyAllMeters === true) return all;
    var main = pmus.filter(function (u) { return u.main; }).map(function (u) { return u.id; });
    boards.forEach(function (b) {
      pmus.forEach(function (u) { if (u.boardMeter === meterKey(b.pmu) && main.indexOf(u.id) < 0) main.push(u.id); });
    });
    return main.length ? main : all;
  }

  /* A running total becomes the energy used each hour; an hourly reading is returned as is */
  function hourlyUse(flat) {
    var pts = (flat || []).slice().sort(function (a, b) {
      return Date.UTC(a.y, a.m, a.d, a.h) - Date.UTC(b.y, b.m, b.d, b.h);
    });
    // Signed interval readings must reach the chart with their original sign.
    if (pts.length < 3 || pts.some(function (pt) { return pt.val < 0; })) return pts;
    var drops = 0;
    for (var i = 1; i < pts.length; i++) if (pts[i].val < pts[i - 1].val) drops++;
    // a rare drop is the meter resetting, not an hourly reading
    if (drops > Math.max(1, pts.length * 0.01)) return pts;
    var steps = [];
    for (var j = 1; j < pts.length; j++) {
      var gap = (Date.UTC(pts[j].y, pts[j].m, pts[j].d, pts[j].h) - Date.UTC(pts[j - 1].y, pts[j - 1].m, pts[j - 1].d, pts[j - 1].h)) / 36e5;
      var used = pts[j].val - pts[j - 1].val;
      if (gap === 1 && used >= 0) steps.push({ y: pts[j].y, m: pts[j].m, d: pts[j].d, h: pts[j].h, val: used });
    }
    var sorted = steps.map(function (p) { return p.val; }).sort(function (a, b) { return a - b; });
    var typical = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
    // a bad reading in the total makes one hour jump back up by the whole total
    return typical > 0 ? steps.filter(function (p) { return p.val <= typical * 50; }) : steps;
  }


  var historyCache = new Map();
  var HIST_DAYS = 31;
  var HIST_RETRY_MS = 60000;   // a failed history read is tried again after this long
  /* A board or meter whose history is not in the power poll. Keyed by the FIN point id. */
  var pointHist = {};
  var lastPower = null;
  function finPointId(ref) {
    var proj = (siteInfo() && siteInfo().finProject) || '';
    var id = String(ref || '').trim().replace(/^@/, '');
    if (proj) id = id.split('{project}').join(proj);
    return /^p:[A-Za-z0-9_.-]+:r:[A-Za-z0-9_.-]+$/.test(id) ? id : '';
  }
  function requestPointHistory(id) {
    var slot = pointHist[id];
    if (slot && (slot.pending || (slot.at && Date.now() - slot.at < HIST_RETRY_MS))) return;
    var api = window.DashboardData;
    if (!api || !api.getPointHistory) return;
    var pending = pointHist[id] = { pending: true, at: Date.now() };
    var rev = revision();
    api.getPointHistory(id, HIST_DAYS).then(function (res) {
      if (!current() || rev !== revision() || pointHist[id] !== pending) return;
      pointHist[id] = { history: (res && res.history) || {}, at: Date.now() };
      if (lastPower) applyPower(lastPower);
    }).catch(function () {
      if (!current() || rev !== revision() || pointHist[id] !== pending) return;
      pointHist[id] = { history: {}, at: Date.now() };
    });
  }
  function savedPointSeries(point, flatten) {
    var id = finPointId(point);
    if (!id) return null;
    var slot = pointHist[id];
    if (slot && slot.history) {
      var rows = flatten(slot.history);
      if (rows.length) return rows;
    }
    requestPointHistory(id);
    return null;
  }
  /* none: no historized point to trend; loading; failed: FIN or the backend did not answer; empty: answered, no samples; ok */
  function histStateOf(primary, cached) {
    if (!primary || (!primary.actHis && !primary.spHis)) return "none";
    if (cached && cached.compareV === 3) return (cached.compare.hist.length || cached.compare.days.length) ? "ok" : "empty";
    if (cached && cached.failedAt) return "failed";
    return "loading";
  }
  function histUsable(res) {
    return !!(res && !res.unauthorized && !res.otherProject && res.history && typeof res.history === "object");
  }
  var HIST_MONTHS = { january:0, february:1, march:2, april:3, may:4, june:5, july:6, august:7, september:8, october:9, november:10, december:11 };
  function foldPtName(n) {
    return String(n || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }
  function ptNumVal(p) {
    if (!p) return null;
    var m = String(p.currentValue == null ? "" : p.currentValue).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    if (!m) return null;
    var n = parseFloat(m[0]);
    return isFinite(n) ? n : null;
  }
  function isSpName(k, point) {
    return (point && point.sp === true) || k.indexOf("set") !== -1 || /sp$/.test(k);
  }
  function nameWords(text) {
    return String(text || "").split(/[,;/]+/).map(foldPtName).filter(Boolean);
  }
  function matchesWords(k, words) {
    return words.some(function (w) { return w && k.indexOf(w) !== -1; });
  }
  // "sp" is a suffix, not a substring: "spacetemp" contains "sp" and is not a setpoint.
  function genericSpWord(w) {
    return w === "sp" || w === "setpoint" || w === "setpt" || w === "stpt";
  }
  function equipPointWords() {
    var cfg = (injected && injected.equipPoints) || {};
    return {
      ahuTemp: nameWords(cfg.ahuTemp),
      ahuSp: nameWords(cfg.ahuSetpoint),
      fcuTemp: nameWords(cfg.fcuTemp),
      fcuSp: nameWords(cfg.fcuSetpoint)
    };
  }
  function spTest(words, tempWords) {
    return function (k, point) {
      var specific = [];
      for (var i = 0; i < words.length; i++) if (!genericSpWord(words[i])) specific.push(words[i]);
      if (specific.length && matchesWords(k, specific)) return true;
      var family = tempWords.length ? matchesWords(k, tempWords) : false;
      return family && isSpName(k, point);
    };
  }
  function findPt(points, test) {
    for (var i = 0; i < (points || []).length; i++) {
      if (test(foldPtName(points[i].navName), points[i])) return points[i];
    }
    return null;
  }
  function compatibleUnits(a, b) {
    var actual = String(a || "").toLowerCase().replace(/[°\s]/g, "");
    var setpoint = String(b || "").toLowerCase().replace(/[°\s]/g, "");
    return !actual || !setpoint || actual === setpoint;
  }
  // Alarm and fault points (Zone_Temperature_Sensor_Fault) carry text, not a value the chart can draw.
  function isReading(p) {
    return !!p && p.alarmPoint !== true && p.kind !== "Bool" && (ptNumVal(p) != null || !!(p.his && p.id));
  }
  var SP_END = /(?:setpoint|setpt|stpt|sp)$/;
  function tempStem(k) {
    return k.replace(/temperature|temp/g, "");
  }
  // FIN names a setpoint after its reading: ZoneTemp and ZoneTempSp.
  function ownSetpoint(actual, readings) {
    var k = foldPtName(actual.navName), stem = tempStem(k), found = null;
    for (var i = 0; i < readings.length; i++) {
      var sk = foldPtName(readings[i].navName), base = sk.replace(SP_END, "");
      if (base === sk || !compatibleUnits(actual.unit, readings[i].unit)) continue;
      if (base === k) return readings[i];
      if (!found && stem && tempStem(base) === stem) found = readings[i];
    }
    return found;
  }
  function sameUnit(a, b) {
    return !!String(a || "").trim() && !!String(b || "").trim() && compatibleUnits(a, b);
  }
  // spWords (the project's Studio names) win; loneSp: a terminal unit's only setpoint, whatever its name.
  function makePair(points, key, actTest, spTest, spWords, loneSp) {
    var readings = (points || []).filter(isReading);
    var acts = readings.filter(function (p) { return actTest(foldPtName(p.navName), p); });
    var a = acts[0] || null, s = null;
    if (spWords && spWords.length) s = findPt(readings, function (k, p) { return matchesWords(k, spWords) && (!a || compatibleUnits(a.unit, p.unit)); });
    for (var i = 0; !s && i < acts.length; i++) {
      s = ownSetpoint(acts[i], readings);
      if (s) a = acts[i];
    }
    if (!s) s = findPt(readings, function (k, p) { return spTest(k, p) && (!a || compatibleUnits(a.unit, p.unit)); });
    if (!s && a && loneSp) {
      var spOnly = readings.filter(function (p) { var k = foldPtName(p.navName); return (p.sp === true || SP_END.test(k)) && sameUnit(a.unit, p.unit); });
      if (spOnly.length === 1) s = spOnly[0];
    }
    var av = ptNumVal(a);
    var sv = ptNumVal(s);
    if (av == null && sv == null && !(a && a.his && a.id) && !(s && s.his && s.id)) return null;
    return {
      key: key,
      actual: av,
      sp: sv,
      unit: (a && a.unit) || (s && s.unit) || "",
      actId: a && a.id,
      spId: s && s.id,
      actName: a && a.navName,
      spName: s && s.navName,
      actHis: !!(a && a.his && a.id),
      spHis: !!(s && s.his && s.id)
    };
  }
  function equipKind(name, finType) {
    var id = String(name || "").toUpperCase();
    var type = String(finType || "").toUpperCase();
    if (id.indexOf("FAHU") === 0 || type.indexOf("FAHU") !== -1) return "fahu";
    if (id.indexOf("MAHU") === 0 || type.indexOf("MAHU") !== -1) return "mahu";
    if (id.indexOf("AHU") === 0 || type.indexOf("AHU") !== -1) return "ahu";
    if (id.indexOf("VAV") === 0 || type.indexOf("VAV") !== -1) return "vav";
    if (id.indexOf("FCU") === 0 || type.indexOf("FCU") !== -1) return "fcu";
    // The type as a whole word inside the name ("HOSPITAL_AHU_01"), for a unit FIN gives no type. Only a project that
    // turned the Hospital HVAC graphics on: every other project classifies by the prefix and FIN type alone, as before.
    if (hospitalHvac) {
      var word = (" " + id.replace(/[^A-Z0-9]+/g, " ") + " ").match(/ (FAHU|MAHU|AHU|VAV|FCU) /);
      if (word) return word[1].toLowerCase();
    }
    return "gen";
  }
  function comparePairs(eq) {
    var points = eq.points || [];
    var kind = equipKind(eq.name, eq.type);
    var names = equipPointWords();
    var specs = [];
    var specific = function (words) { return words.filter(function (w) { return !genericSpWord(w); }); };
    var fcuSpSet = specific(names.fcuSp), ahuSpSet = specific(names.ahuSp);
    var zoneTemps = names.fcuTemp.length ? [names.fcuTemp] : [["zonetemp"], ["spacetemp"], ["roomtemp"]];
    var zoneSpecs = zoneTemps.map(function (fcuTemp) {
      return makePair(points, "apCmpZone", function (k, point) { return matchesWords(k, fcuTemp) && !isSpName(k, point); }, spTest(names.fcuSp, fcuTemp), fcuSpSet, kind === "fcu" || kind === "vav");
    });
    if (kind === "fcu" || kind === "vav") {
      specs = zoneSpecs;
    } else if (kind === "ahu" && names.ahuTemp.length) {
      specs = [
        makePair(points, "apCmpSA", function (k, point) { return matchesWords(k, names.ahuTemp) && !isSpName(k, point); }, spTest(names.ahuSp, names.ahuTemp), ahuSpSet)
      ];
    } else if (kind === "ahu") {
      specs = [
        makePair(points, "apCmpSA", function (k, point) { return (k.indexOf("satemp") !== -1 || k.indexOf("supplyairtemp") !== -1) && !isSpName(k, point); }, spTest(names.ahuSp, ["satemp", "supplyairtemp"]), ahuSpSet),
        makePair(points, "apCmpRA", function (k, point) { return (k.indexOf("ratemp") !== -1 || k.indexOf("returnairtemp") !== -1) && !isSpName(k, point); }, spTest([], ["ratemp", "returnairtemp"])),
        makePair(points, "apCmpRAHum", function (k, point) { return k.indexOf("rahum") !== -1 && !isSpName(k, point); }, function (k, point) { return k.indexOf("rahum") !== -1 && isSpName(k, point); }),
        makePair(points, "apCmpRACO2", function (k, point) { return (k.indexOf("raco2") !== -1 || k === "raco2" || (k.indexOf("co2") !== -1 && k.indexOf("ra") !== -1)) && !isSpName(k, point); }, function (k, point) { return k.indexOf("co2") !== -1 && isSpName(k, point); })
      ];
    } else if (kind === "fahu" || kind === "mahu") {
      var airTemps = names.ahuTemp.length ? [names.ahuTemp] : [["satemp", "supplyairtemp"], ["freshairtemp"], ["ratemp", "returnairtemp"]];
      specs = airTemps.map(function (words) {
        return makePair(points, "apCmpSA", function (k, point) { return matchesWords(k, words) && !isSpName(k, point); }, spTest(names.ahuSp, words), ahuSpSet);
      });
    } else {
      specs = [
        makePair(points, "apCmpTemp", function (k, point) { return k.indexOf("temp") !== -1 && !isSpName(k, point); }, function (k, point) { return k.indexOf("temp") !== -1 && isSpName(k, point); })
      ];
    }
    return specs.filter(Boolean);
  }
  function histDaily(hist) {
    var rows = [];
    if (!hist) return rows;
    Object.keys(hist).forEach(function (year) {
      Object.keys(hist[year] || {}).forEach(function (month) {
        Object.keys(hist[year][month] || {}).forEach(function (day) {
          var hData = hist[year][month][day];
          var sum = 0, count = 0, hours = [];
          for (var h = 0; h < 24; h++) hours.push(null);
          Object.keys(hData || {}).forEach(function (hr) {
            var n = parseFloat(hData[hr]);
            if (!isFinite(n)) return;
            sum += n; count++;
            var at = HOUR_AT[String(hr).toLowerCase()];
            if (at != null) hours[at] = n;
          });
          if (!count) return;
          var mi = HIST_MONTHS[String(month).toLowerCase()];
          var dnum = parseInt(String(day).replace(/\D/g, ""), 10);
          rows.push({
            t: Date.UTC(+year, mi == null ? 0 : mi, dnum || 1),
            avg: Math.trunc((sum / count) * 100) / 100,
            label: String(dnum || day),
            hours: hours
          });
        });
      });
    });
    rows.sort(function (a, b) { return a.t - b.t; });
    return rows;
  }
  function blankHours() {
    var hours = [];
    for (var h = 0; h < 24; h++) hours.push(null);
    return hours;
  }
  // Keep each reading in its logged bucket. The comparison chart renders missing values as gaps.
  function alignCompare(actAll, spAll) {
    var byT = {};
    function row(t) {
      if (!byT[t]) byT[t] = { t: +t, a: blankHours(), b: blankHours(), aAvg: null, bAvg: null, label: "" };
      return byT[t];
    }
    function pad(hours) {
      var out = (hours || []).slice();
      while (out.length < 24) out.push(null);
      return out;
    }
    (actAll || []).forEach(function (d) {
      var r = row(d.t);
      r.a = pad(d.hours);
      r.aAvg = d.avg;
      r.label = d.label;
    });
    (spAll || []).forEach(function (d) {
      var r = row(d.t);
      r.b = pad(d.hours);
      r.bAvg = d.avg;
      if (!r.label) r.label = d.label;
    });
    return Object.keys(byT).map(function (k) { return byT[k]; }).sort(function (a, b) { return a.t - b.t; });
  }
  function applyEquipment(payload) {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    var list = payload && payload.equipment;
    if (!site || !Array.isArray(list)) return;
    // when the backend last read FIN's equipment (it keeps the old list when a read fails): the Live Twin marks data stale by it
    site.equipmentAt = payload.timestamp || null;
    // what the backend's name rule keeps out of the list (energy meters...): only the Hospital Live Twin reads it, as unverified candidates
    site.finExcluded = (Array.isArray(payload.excluded) ? payload.excluded : []).map(function (eq) {
      return { id: eq.name, finId: eq.finId || '', bimId: eq.bimId, floor: eq.floor, tags: eq.tags || [], typeEn: String(eq.type || '').toUpperCase(), st: 'ok', points: eq.points || [] };
    });
    if (Object.prototype.hasOwnProperty.call(payload, 'workOrderError')) {
      site.workOrderError = payload.workOrderError || '';
      site.workOrderState = payload.workOrderState || '';
    }
    if (sampleFill && !list.length) {
      applyHeat(list);
      return;
    }

    // Build fresh asset list from FIN live data
    var newAssets = list.map(function (eq) {
      var crit = "C";
      if (/chiller|pump|mcc|smdb|facp/i.test(eq.type)) crit = "A";
      else if (/ahu|fahu|mahu|lift/i.test(eq.type)) crit = "B";

      var sys = sysFromFin(eq);

      var wtyStart = null;
      var wtyEnd = null;
      var params = [];
      var analog = [];
      var alarmPts = [];
      var fddGroups = {};
      var fddOrder = [];
      (eq.points || []).forEach(function (p) {
        if (!p || !p.reporting) return;
        var folded = String(p.navName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (folded.indexOf("warrant") !== -1) {
          if (folded.indexOf("start") !== -1) { wtyStart = p.currentValue; return; }
          if (folded.indexOf("end") !== -1) { wtyEnd = p.currentValue; return; }
        }
        var raw = String(p.currentValue == null ? "" : p.currentValue).trim();
        if (!raw || raw === "—" || raw === "--") return;
        var rawU = raw.toUpperCase();
        var isFdd = folded.indexOf("fdd") === 0 || folded.indexOf("rule") === 0;
        var isAlarmPt = p.alarmPoint === true;
        var isFlag = p.kind === "Bool" || typeof p.bool === "boolean" || rawU === "T" || rawU === "F" || rawU === "TRUE" || rawU === "FALSE";
        // FIN's enum word (NORMAL, FAULT…), not On/Off
        var row = [p.navName, "", p.text || p.currentValue];
        if (isFdd) {
          // Shown while in fault; a message also beside its faulted flag
          var g = fddGroup(p.navName);
          if (!fddGroups[g]) { fddGroups[g] = { rows: [], flagOn: false }; fddOrder.push(g); }
          var active = readingInAlarm(row[2], isFlag);
          fddGroups[g].rows.push({ row: row, isFlag: isFlag, active: active });
          if (isFlag && active) fddGroups[g].flagOn = true;
        } else {
          // FD&D rules also carry alarmPoint, so they are checked first. An alarm point in alarm is also listed under
          // Alarms; at rest it is still one of the asset's live parameters (Analytics never waits for an alarm)
          if (isAlarmPt && readingInAlarm(row[2], isFlag)) alarmPts.push(row);
          // The backend's point_control decision: the asset panel marks the row editable
          if (p.control) row[4] = p;
          analog.push(row);
        }
      });
      fddOrder.forEach(function (g) {
        var fam = fddGroups[g];
        fam.rows.forEach(function (r) {
          if (r.active || (!r.isFlag && fam.flagOn && !looksHealthy(r.row[2]))) params.push(r.row);
        });
      });

      var alarmIds = (site.alarms || []).filter(function(a) { return namesMatch(a.asset, eq.name) || namesMatch(a.asset, eq.bimId); }).map(function(a) { return a.id; });
      var linked = window.EKO?.medicalLiveUi && window.EKO_HOST_ENGINE?.linkedEquipment?.(eq.name, eq.finId);
      var assetData = {
        id: eq.name,
        bimId: linked?.guid || eq.bimId,
        finId: eq.finId || "",   // FIN's own record id (backend _flatten_equip); the Live Twin checks its mapping against it
        sys: sys,
        crit: crit,
        wtyStart: wtyStart,
        wtyEnd: wtyEnd,
        tags: eq.tags || [],
        st: (alarmIds.length || eq.inAlarm) ? "alarm" : "ok",
        inAlarm: !!eq.inAlarm,
        alarms: alarmIds,
        floor: eq.floor || "Unknown",
        zone: "",
        zoneAr: "",
        typeEn: (eq.type && eq.type !== "other" ? eq.type : "equipment").toUpperCase(),
        typeAr: (eq.type && eq.type !== "other" ? eq.type : "معدات").toUpperCase(),
        level: eq.floor || "Level",
        levelAr: eq.floor || "الطابق",
        equipId: normEquipId(eq.equipId),
        workOrders: Array.isArray(eq.workOrders) ? eq.workOrders : [],
        wos: 0,
        wost: null,
        make: "--",
        serial: "--",
        svc: "--",
        cafm: "--",
        trend7: null,
        compare: null,
        params: params,
        analog: analog,
        alarmPts: alarmPts,
        points: eq.points || [],
        activity: [],
        spark7: null   // set from FIN history below
      };

      var pairs = comparePairs(eq);
      var primary = pairs.filter(function (p) { return p.actHis || p.spHis; })[0] || pairs[0];
      var historyKey = assetData.equipId || assetData.finId || eq.name;
      var signature = primary && JSON.stringify([
        primary.actId, primary.spId, primary.actName, primary.spName, primary.unit, primary.actHis, primary.spHis,
      ]);
      var cached = historyCache.get(historyKey);
      if (cached && cached.signature !== signature) {
        historyCache.delete(historyKey);
        cached = null;
      }
      assetData.compare = {
        pairs: pairs,
        histState: histStateOf(primary, cached),
        days: (cached && cached.compareV === 3 && cached.compare && cached.compare.days) || [],
        hist: (cached && cached.compareV === 3 && cached.compare && cached.compare.hist) || [],
        unit: (cached && cached.compare && cached.compare.unit) || ((primary && primary.unit) || ""),
        actName: (cached && cached.compare && cached.compare.actName) || (primary && primary.actName) || "",
        spName: (cached && cached.compare && cached.compare.spName) || (primary && primary.spName) || "",
        spNow: primary && !primary.spHis ? primary.sp : null
      };
      if (cached && cached.trend7) {
        assetData.trend7 = cached.trend7;
        assetData.spark7 = cached.spark7;
      }

      var retry = !!(cached && cached.failedAt && Date.now() - cached.failedAt >= HIST_RETRY_MS);
      var refresh = !!(window.EKO?.medicalLiveUi && cached?.fetchedAt && Date.now() - cached.fetchedAt >= 300000);
      var ready = !!(cached && cached.compareV === 3 && cached.compare);
      var wantHist = !!(primary && (primary.actHis || primary.spHis) && (primary.actId || primary.spId));
      var holdOff = !!(cached && cached.failedAt && !retry);
      if (wantHist && window.DashboardData && window.DashboardData.getPointHistory && !(cached && cached.fetching) && !holdOff && (!ready || retry || refresh)) {
        var pending = Object.assign({}, cached, { fetching: true, signature: signature });
        var rev = revision();
        historyCache.set(historyKey, pending);
        var actP = primary.actHis
          ? window.DashboardData.getPointHistory(primary.actId, HIST_DAYS)
          : Promise.resolve(null);
        var spP = primary.spHis
          ? window.DashboardData.getPointHistory(primary.spId, HIST_DAYS)
          : Promise.resolve(null);
        var isPending = function () { return current() && rev === revision() && historyCache.get(historyKey) === pending; };
        var sameAsset = function (a) { return a.id === eq.name && (a.equipId || a.finId || a.id) === historyKey; };
        var failed = function () {
          if (!isPending()) return;
          historyCache.set(historyKey, { failedAt: Date.now(), signature: signature });
          var live = window.EKO_DATA && window.EKO_DATA.marsa;
          if (live && Array.isArray(live.assets)) {
            live.assets.forEach(function (a) { if (sameAsset(a) && a.compare) a.compare.histState = "failed"; });
          }
          paint();
        };
        Promise.all([actP, spP]).then(function (both) {
          if (!isPending()) return;
          var actOk = histUsable(both[0]);
          var spOk = histUsable(both[1]);
          if (!actOk && !spOk) return failed();
          var actAll = actOk ? histDaily(both[0].history) : [];
          var spAll = spOk ? histDaily(both[1].history) : [];
          if (actAll.length && spAll.length && !compatibleUnits(both[0].unit, both[1].unit)) spAll = [];
          var aligned = alignCompare(actAll, spAll);
          var tail = aligned.slice(-7);
          var days = tail.map(function (d) {
            return { label: d.label, actual: d.aAvg, sp: d.bAvg != null ? d.bAvg : undefined };
          });
          var hist = aligned.map(function (d) {
            return { t: d.t, a: d.a, b: d.b, aAvg: d.aAvg, bAvg: d.bAvg };
          });
          var vals = tail.map(function (d) { return d.aAvg != null ? d.aAvg : d.bAvg; }).filter(function (v) { return v != null && isFinite(v); });
          var spark7 = assetData.spark7;
          var unit = (actAll.length && both[0].unit) || (spAll.length && both[1].unit) || primary.unit || "";
          if (vals.length) {
            var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), range = mx - mn || 1;
            spark7 = vals.map(function (v) { return (v - mn) / range; });
          }
          var packed = {
            signature: signature,
            fetchedAt: Date.now(),
            compareV: 3,
            compare: {
              days: days,
              hist: hist,
              unit: unit,
              actName: primary.actName || "",
              spName: primary.spName || ""
            },
            trend7: vals.length ? { point: primary.actName, unit: unit, vals: vals } : null,
            spark7: spark7
          };
          historyCache.set(historyKey, packed);
          var live = window.EKO_DATA && window.EKO_DATA.marsa;
          if (live && Array.isArray(live.assets)) {
            live.assets.forEach(function (a) {
              if (!sameAsset(a)) return;
              a.compare = {
                pairs: (a.compare && a.compare.pairs) || pairs,
                days: packed.compare.days,
                hist: packed.compare.hist,
                unit: packed.compare.unit,
                actName: packed.compare.actName,
                spName: packed.compare.spName,
                spNow: a.compare ? a.compare.spNow : null,
                histState: (packed.compare.hist.length || packed.compare.days.length) ? "ok" : "empty"
              };
              a.trend7 = packed.trend7;
              a.spark7 = packed.spark7;
            });
          }
          paint();
        }).catch(function () {
          if (current()) failed();
        });
      }

      return assetData;
    });

    site.assets = newAssets;
    if (window.EKO?.medicalLiveUi) linkAlarms(site);
    site.registerTotal = newAssets.length;
    finAssets = true;
    // FIN's equipment is the register now, not the sample model's item list
    if (sampleFill) delete site.register;

    if (site.landing && site.landing.reg) {
      site.landing.reg.headEn = newAssets.length + " assets";
      site.landing.reg.headAr = newAssets.length + " أصلًا";
    }

    // Link FIN's alarms to their equipment
    newAssets.forEach(function(asset) {
      (site.alarms || []).forEach(function(al) {
        if (namesMatch(al.asset, asset.id) || (asset.bimId && al.bimId === asset.bimId)) {
          al.bimId = al.bimId || asset.bimId;
          al.sys = classifySys(al.locEn || al.asset, asset);
        }
      });
    });
    linkAlarms(site);

    if (site.power) {
      applyMeters((window.DashboardData && window.DashboardData.meters) || {});
    }

    if (window.EKO_HOST_ENGINE && typeof window.EKO_HOST_ENGINE.resolveAllAssetPositions === 'function') {
      window.EKO_HOST_ENGINE.resolveAllAssetPositions();
    } else if (window.EKO_HOST_ENGINE && typeof window.EKO_HOST_ENGINE.applyStatusColors === 'function') {
      window.EKO_HOST_ENGINE.applyStatusColors();
    }

    if (site.systems && site.systems.groups) {
      site.systems.groups.forEach(function (grp) {
        if (!grp.cards || grp.hidden) return;
        var keys = grp.sysKey || [];
        var list = newAssets.filter(function (a) { return keys.indexOf(a.sys) >= 0; });
        var total = list.length;
        var alarmN = list.filter(function (a) { return a.st === 'alarm'; }).length;
        var active = total - alarmN;
        var healthPct = total > 0 ? Math.round((active / total) * 1000) / 10 : null;
        grp.cards.forEach(function (c) {
          if (c.labelEn === 'OVERALL HEALTH' && healthPct != null) {
            c.v = String(healthPct);
            c.capEn = healthPct >= 95 ? 'Healthy' : healthPct >= 80 ? 'Fair' : 'Critical';
            c.capAr = healthPct >= 95 ? 'سليم' : healthPct >= 80 ? 'مقبول' : 'حرج';
            c.tone = healthPct >= 95 ? 'ok' : 'warn';
          }
          if (/AIR HANDLING/i.test(c.labelEn || '')) {
            var ahusLive = list.filter(function (a) { return equipKind(a.id, a.typeEn) === 'ahu'; });
            if (ahusLive.length) {
              var ahuAlarm = ahusLive.filter(function (a) { return a.st === 'alarm'; }).length;
              c.v = ahusLive.length + ' / ' + ahusLive.length;
              c.capEn = 'Total: ' + ahusLive.length + (ahuAlarm ? '' : ', all running');
              c.capAr = 'الإجمالي: ' + ahusLive.length + (ahuAlarm ? '' : '، كلها تعمل');
              c.chipEn = ahuAlarm ? ahuAlarm + ' with an alarm' : '';
              c.chipAr = ahuAlarm ? ahuAlarm + ' عليها إنذار' : '';
              c.tone = ahuAlarm ? 'warn' : 'ok';
              c.wash = ahuAlarm ? 'warn' : '';
            }
          }
          if (/EQUIPMENT|METERS/i.test(c.labelEn || '')) {
            if (total > 0) {
              c.v = active + ' / ' + total;
              c.capEn = 'Total: ' + total;
              c.capAr = 'الإجمالي: ' + total;
              c.chipEn = alarmN > 0 ? alarmN + ' inactive' : null;
              c.chipAr = alarmN > 0 ? alarmN + ' غير نشطة' : null;
              c.tone = alarmN > 0 ? 'warn' : 'ok';
            } else {
              c.capEn = 'No equipment connected';
              c.capAr = 'لا توجد معدات متصلة';
              c.tone = 'warn';
            }
          }
        });
      });
    }

    countUtilityAndEmsMeters(site, newAssets);

    applyHeat(list);
    stampWorkOrders();
    paint();
  }

  var woState = { byId: {} };
  var finAssets = false;

  function normEquipId(value) {
    if (value == null || value === '') return '';
    if (typeof value === 'number' && isFinite(value)) return String(Math.trunc(value));
    var text = String(value).trim().replace(/^"|"$/g, '');
    if (/^\d+\.0+$/.test(text)) return text.replace(/\.0+$/, '');
    return text;
  }

  function woDueStatus(order) {
    if (!order || !order.dueIso) return 'sched';
    var due = new Date(order.dueIso + 'T00:00:00');
    if (isNaN(due.getTime())) return 'sched';
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    if (due < today) return 'over';
    var limit = new Date(today);
    limit.setDate(limit.getDate() + 30);
    return due <= limit ? 'due' : 'sched';
  }

  function woStatusRank(status) {
    if (status === 'over') return 0;
    if (status === 'due') return 1;
    return 2;
  }

  function stampWorkOrders() {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!site || !Array.isArray(site.assets)) return;
    // the sample's own assets keep their sample work orders
    if (sampleFill && !finAssets) return;
    site.assets.forEach(function (asset) {
      var equipId = normEquipId(asset.equipId);
      asset.equipId = equipId;
      var fromIndex = equipId && woState.byId[equipId] ? woState.byId[equipId] : [];
      var embedded = asset.workOrders || [];
      var source = fromIndex.length >= embedded.length ? fromIndex : embedded;
      var list = source.map(function (order) {
        return Object.assign({}, order, { status: woDueStatus(order) });
      });
      list.sort(function (a, b) {
        var rank = woStatusRank(a.status) - woStatusRank(b.status);
        if (rank) return rank;
        return String(a.dueIso || '').localeCompare(String(b.dueIso || ''));
      });
      asset.workOrders = list;
      asset.wos = list.length;
      asset.wost = list.length
        ? (list.some(function (order) { return order.status === 'over'; }) ? 'over'
          : list.some(function (order) { return order.status === 'due'; }) ? 'due' : 'sched')
        : null;
    });
  }

  function applyWorkOrders(payload) {
    woState = { byId: {} };
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (site) {
      site.workOrderError = (payload && payload.error) || '';
      site.workOrderState = (payload && payload.state) || '';
    }
    ((payload && payload.orders) || []).forEach(function (order) {
      var equipId = normEquipId(order.equipment);
      if (!equipId) return;
      if (!woState.byId[equipId]) woState.byId[equipId] = [];
      woState.byId[equipId].push(order);
    });
    stampWorkOrders();
    paint();
  }

  function assetBlob(a) {
    return ((a && a.id) || '') + ' ' + ((a && a.typeEn) || '') + ' ' + ((a && a.tags) || []).join(' ') + ' ' + ((a && a.sys) || '');
  }

  function countUtilityAndEmsMeters(site, assets) {
    assets = assets || (site && site.assets) || [];
    function blob(a) { return assetBlob(a).toLowerCase(); }
    var gasList = assets.filter(function (a) {
      var b = blob(a);
      return /gas[_-]?meter|(?:^|[^a-z])gm[-_]|gas-meter/.test(b) || (a.sys === 'Utilities' && /gas/.test(b) && !/water/.test(b));
    });
    var waterList = assets.filter(function (a) {
      var b = blob(a);
      if (gasList.indexOf(a) >= 0) return false;
      if (a.sys === 'Utilities') return true;
      return /water[_-]?meter|wm[-_]/.test(b);
    });
    if (site && site.utilLanding) {
      var wAlarm = waterList.filter(function (a) { return a.st === 'alarm'; }).length;
      var gAlarm = gasList.filter(function (a) { return a.st === 'alarm'; }).length;
      site.utilLanding.waterMeters = waterList.length;
      site.utilLanding.waterActive = waterList.length - wAlarm;
      site.utilLanding.waterChipEn = wAlarm > 0 ? wAlarm + ' inactive' : null;
      site.utilLanding.waterChipAr = wAlarm > 0 ? wAlarm + ' غير نشطة' : null;
      site.utilLanding.gasMeters = gasList.length;
      site.utilLanding.gasActive = gasList.length - gAlarm;
      site.utilLanding.gasChipEn = gAlarm > 0 ? gAlarm + ' inactive' : null;
      site.utilLanding.gasChipAr = gAlarm > 0 ? gAlarm + ' غير نشطة' : null;
    }
    var emsList = assets.filter(function (a) {
      return a.sys === 'EMS' || /^pmu\d/i.test(a.id || '');
    });
    if (site && site.energyLanding) {
      var emsEl = site.energyLanding;
      var emsAlarm = emsList.filter(function (a) { return a.st === 'alarm'; }).length;
      emsEl.emsTotal = emsList.length;
      emsEl.emsActive = emsList.length - emsAlarm;
      emsEl.emsChipEn = emsAlarm > 0 ? emsAlarm + ' inactive' : null;
      emsEl.emsChipAr = emsAlarm > 0 ? emsAlarm + ' غير نشطة' : null;
      emsEl.emsTone = emsAlarm > 0 ? 'warn' : 'ok';
    }
  }

  function sensorKey(name) {
    var m = String(name || '').toUpperCase().match(/(IAQ|IS)[-_\s]?(\d+)/);
    if (!m || (m[1] === 'IS' && /IAQ/.test(String(name || '').toUpperCase()))) return '';
    return m[1] + String(parseInt(m[2], 10)).padStart(2, '0');
  }

  function sensorKind(name) {
    var key = sensorKey(name);
    if (key.indexOf('IAQ') === 0) return 'iaq';
    if (key.indexOf('IS') === 0) return 'is';
    return '';
  }

  /* Marsa Including Spaces rooms. Used only when the project has no space links.
     Old and new ids: docs/Models/MAA-RAM-AN09-ZZ-ME-M3-0001-space-ids.json.
     IS-01..07 → Space 22..28 one-to-one. IAQ-01..04 → two rooms each. */
  var SPACE_22 = { bimId: '1udQe6xPr0vPBzlkNZrBsM', space: 'Space 22' };
  var SPACE_23 = { bimId: '1udQe6xPr0vPBzlkNZrBsH', space: 'Space 23' };
  var SPACE_24 = { bimId: '1udQe6xPr0vPBzlkNZrBsG', space: 'Space 24' };
  var SPACE_25 = { bimId: '1udQe6xPr0vPBzlkNZrBsJ', space: 'Space 25' };
  var SPACE_26 = { bimId: '1udQe6xPr0vPBzlkNZrBsI', space: 'Space 26' };
  var SPACE_27 = { bimId: '1udQe6xPr0vPBzlkNZrBsj', space: 'Space 27' };
  var SPACE_28 = { bimId: '1udQe6xPr0vPBzlkNZrBsi', space: 'Space 28' };
  var SPACE_GUID = {
    IS01: [SPACE_22], IS02: [SPACE_23], IS03: [SPACE_24], IS04: [SPACE_25],
    IS05: [SPACE_26], IS06: [SPACE_27], IS07: [SPACE_28],
    IAQ01: [SPACE_22, SPACE_23],
    IAQ02: [SPACE_24, SPACE_25],
    IAQ03: [SPACE_26, SPACE_27],
    IAQ04: [SPACE_28]
  };

  function readSpaceLinks() {
    var host = window.EKO_HOST_ENGINE;
    var list = host && typeof host.spaceLinks === 'function' ? host.spaceLinks() : [];
    return Array.isArray(list) ? list : [];
  }

  function foldId(id) {
    var s = String(id || '');
    if (s.indexOf('ast-') === 0) s = s.substring(4);
    return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  /* A linked room wins. Any space link at all turns the Marsa room table off. */
  function pinsFor(key, name) {
    var links = readSpaceLinks();
    var hits = links.filter(function (l) {
      var n = String(l.name || '');
      var sk = sensorKey(n);
      if (key && sk && sk === key) return true;
      return foldId(n) === foldId(name);
    });
    if (hits.length) return hits.map(function (l) { return { bimId: l.guid, space: l.element || l.name }; });
    if (links.length) return [];
    return (SPACE_GUID[key] || []).slice();
  }

  function blankZone(key) {
    var kind = key.indexOf('IAQ') === 0 ? 'iaq' : 'is';
    var name = key.slice(0, kind === 'iaq' ? 3 : 2) + '-' + key.slice(kind === 'iaq' ? 3 : 2);
    var pins = pinsFor(key, name);
    return {
      nameEn: name, nameAr: name, floor: '', kind: kind,
      tempC: null, rh: null, co2: null, hours: [],
      bimId: pins[0] ? pins[0].bimId : '',
      bimIds: pins.map(function (p) { return p.bimId; }),
      spaceName: pins.map(function (p) { return p.space; }).join(' · ')
    };
  }

  /* a fault or alarm flag can carry the sensor's words ("Zone_Temperature_Sensor_Fault", "CO2_Level_High") */
  function numberPoint(pt) {
    return !pt.kind || /^number$/i.test(pt.kind);
  }

  function pointRef(eq, test) {
    var pts = eq.points || [];
    for (var i = 0; i < pts.length; i++) {
      if (!numberPoint(pts[i]) || !test(String(pts[i].navName || ''))) continue;
      var n = parseFloat(String(pts[i].currentValue == null ? '' : pts[i].currentValue).replace(/[^0-9.\-]/g, ''));
      return { id: pts[i].id || '', value: isFinite(n) ? n : null, found: true };
    }
    return { id: '', value: null };
  }

  function navFold(n) {
    return String(n || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  /* A setpoint ends in sp / setpoint. The letters sp inside SpaceTemp are not one. */
  function spName(n) {
    return /(?:setpoint|setpt|stpt|sp)$/.test(navFold(n));
  }

  function bestPoint(eq, tests) {
    var pts = (eq && eq.points) || [];
    for (var t = 0; t < tests.length; t++) {
      for (var i = 0; i < pts.length; i++) {
        var nav = String(pts[i].navName || '');
        if (!numberPoint(pts[i]) || spName(nav) || !tests[t](navFold(nav))) continue;
        var n = parseFloat(String(pts[i].currentValue == null ? '' : pts[i].currentValue).replace(/[^0-9.\-]/g, ''));
        return { id: pts[i].id || '', value: isFinite(n) ? n : null, found: true };
      }
    }
    return { id: '', value: null };
  }

  /* A room named after a FIN unit, not an IS/IAQ sensor, shows that unit's air reading. */
  function equipAir(eq) {
    // Live + Demo: an air handling unit's return air is the air of the rooms it serves, before its supply air
    var back = function (test) { return liveOverDemo ? [test] : []; };
    return {
      temp: bestPoint(eq, [
        function (f) { return f.indexOf('zonetemp') >= 0 || f.indexOf('spacetemp') >= 0 || f.indexOf('roomtemp') >= 0; }
      ].concat(back(function (f) { return f === 'ratemp' || f.indexOf('returnairtemp') >= 0; }), [
        function (f) { return f === 'temp' || f === 'temperature' || f === 'airtemperature'; },
        function (f) { return f === 'satemp' || f.indexOf('supplyairtemp') >= 0; }
      ])),
      rh: bestPoint(eq, [
        function (f) { return f.indexOf('zonehumid') >= 0 || f.indexOf('spacehumid') >= 0 || f.indexOf('roomhumid') >= 0; }
      ].concat(back(function (f) { return f === 'rahumidity' || f.indexOf('returnairhumid') >= 0; }), [
        function (f) { return f === 'rh' || f === 'humidity' || f === 'relativehumidity'; }
      ])),
      co2: bestPoint(eq, back(function (f) { return f === 'raco2' || f.indexOf('returnairco2') >= 0; }).concat([
        function (f) { return f.indexOf('co2') >= 0; }
      ]))
    };
  }

  function heatSensorAir(eq) {
    var air = equipAir(eq);
    var kind = sensorKind(eq && eq.name);
    if (kind === 'is') {
      var temp = pointRef(eq, function (n) { return /zone[\s_-]*temp/i.test(n) && !/sp|setpoint/i.test(n); });
      var rh = pointRef(eq, function (n) { return /zone[\s_-]*humid/i.test(n); });
      if (temp.found) air.temp = temp;
      if (rh.found) air.rh = rh;
    } else if (kind === 'iaq') {
      var co2 = pointRef(eq, function (n) { return /co2/i.test(n); });
      if (co2.found) air.co2 = co2;
    }
    return air;
  }

  var ROOM_HEAT_READINGS = {
    temp: { point: 'tempId', live: 'liveTemp', value: 'tempC', air: 'temp' },
    hum: { point: 'rhId', live: 'liveRh', value: 'rh', air: 'rh' },
    comfort: { point: 'co2Id', live: 'liveCo2', value: 'co2', air: 'co2' },
    energy: { point: 'kwhId', live: 'liveKwh', value: 'kwh' }
  };

  var heatEquip = null;
  var heatRange = window.EKO?.state?.hmRange === 'live' || window.EKO?.medicalLiveUi ? 'live' : 'today';
  /* A13: Custom range dates (inside the 31 days of history ensureHistory fetches); Last 6 hours is 'h6' */
  var heatCustom = null;
  var RANGES = ['live', 'h6', 'today', 'week', 'month', 'custom'];
  var heatStep = null;
  var heatHist = {};
  var BANDS = ['12 am', '3 am', '6 am', '9 am', '12 pm', '3 pm', '6 pm', '9 pm'];
  var MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
  var HOUR_AT = {
    '12 am': 0, '1 am': 1, '2 am': 2, '3 am': 3, '4 am': 4, '5 am': 5,
    '6 am': 6, '7 am': 7, '8 am': 8, '9 am': 9, '10 am': 10, '11 am': 11,
    '12 pm': 12, '1 pm': 13, '2 pm': 14, '3 pm': 15, '4 pm': 16, '5 pm': 17,
    '6 pm': 18, '7 pm': 19, '8 pm': 20, '9 pm': 21, '10 pm': 22, '11 pm': 23
  };

  function ymd(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function dailyMap(res) {
    var out = {};
    var hist = res && res.history;
    if (!hist) return out;
    Object.keys(hist).forEach(function (year) {
      Object.keys(hist[year] || {}).forEach(function (monthName) {
        var mi = MONTHS.indexOf(monthName);
        if (mi < 0) return;
        Object.keys(hist[year][monthName] || {}).forEach(function (dayKey) {
          var dm = String(dayKey).match(/(\d+)/);
          if (!dm) return;
          var hours = hist[year][monthName][dayKey] || {};
          var sum = 0, count = 0;
          var slotSum = [0, 0, 0, 0, 0, 0, 0, 0];
          var slotN = [0, 0, 0, 0, 0, 0, 0, 0];
          var hourSum = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
          var hourN = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
          Object.keys(hours).forEach(function (hr) {
            var n = parseFloat(hours[hr]);
            var at = HOUR_AT[String(hr).toLowerCase()];
            if (!isFinite(n) || at == null) return;
            var band = Math.floor(at / 3);
            slotSum[band] += n;
            slotN[band]++;
            hourSum[at] += n;
            hourN[at]++;
            sum += n;
            count++;
          });
          if (!count) return;
          out[ymd(new Date(Number(year), mi, Number(dm[1])))] = {
            v: sum / count,
            sum: sum,
            slots: slotSum.map(function (s, i) { return slotN[i] ? s / slotN[i] : null; }),
            slotSum: slotSum.slice(),
            hourSum: hourSum,
            hourN: hourN
          };
        });
      });
    });
    return out;
  }

  /* The site's clock, so "this hour" is the site's hour. */
  function siteClock() {
    var tz = siteTimezone();
    try {
      var parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23'
      }).formatToParts(new Date());
      var g = {};
      parts.forEach(function (p) { g[p.type] = p.value; });
      var hour = Number(g.hour);
      return { ymd: g.year + '-' + g.month + '-' + g.day, hour: hour >= 0 && hour <= 23 ? hour : 0 };
    } catch (e) {
      var now = new Date();
      return { ymd: ymd(now), hour: now.getHours() };
    }
  }

  function specRange(spec) {
    var w = spec && spec.window;
    if (w === 'hour' || w === 'today' || w === 'week') return w;
    if (w === 'month') return 'calmonth';
    return ['week', 'month', 'h6', 'custom'].indexOf(heatRange) >= 0 ? heatRange : 'today';
  }

  function boundsFor(range) {
    var clock = siteClock();
    var p = clock.ymd.split('-');
    var start = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    if (range === 'week') start.setDate(start.getDate() - 6);
    else if (range === 'month') start.setDate(start.getDate() - 29);
    else if (range === 'calmonth') start = new Date(start.getFullYear(), start.getMonth(), 1);
    else if (range === 'h6') return { from: lastHours(6)[0].ymd, to: clock.ymd };
    else if (range === 'custom' && heatCustom) return { from: heatCustom.from, to: heatCustom.to < clock.ymd ? heatCustom.to : clock.ymd };
    return { from: ymd(start), to: clock.ymd };
  }

  /* A13: the last n hours on the site clock (the running one last), oldest first, as { ymd, hour }, across midnight */
  function lastHours(n) {
    var clock = siteClock(), p = clock.ymd.split('-'), out = [];
    for (var i = n - 1; i >= 0; i--) {
      var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), clock.hour - i);
      out.push({ ymd: ymd(d), hour: d.getHours() });
    }
    return out;
  }
  /* one hour from the daily history: its sum (energy) or average; null when the hour has no reading */
  function hourValue(days, h, how) {
    var row = h && days && days[h.ymd];
    if (!row || !row.hourN || !row.hourN[h.hour]) return null;
    return how === 'sum' ? row.hourSum[h.hour] : row.hourSum[h.hour] / row.hourN[h.hour];
  }
  function lastHoursValue(days, how) {
    var s = 0, n = 0;
    lastHours(6).forEach(function (h) { var row = days && days[h.ymd]; if (row && row.hourN && row.hourN[h.hour]) { s += row.hourSum[h.hour]; n += row.hourN[h.hour]; } });
    return n ? (how === 'sum' ? s : s / n) : null;
  }

  /* Medical live shows no value without history; a Live + Demo room with no sensor keeps its demo value */
  function noHistoryValue(id, live) {
    return window.EKO?.medicalLiveUi && !(sampleFill && !id) ? null : live;
  }

  function reduced(id, live, range, how) {
    var days = id && heatHist[id] && heatHist[id].days;
    if (range === 'hour') {
      if (!days) return noHistoryValue(id, live);
      var clock = siteClock();
      var today = days[clock.ymd];
      if (!today || !today.hourN || !today.hourN[clock.hour]) return window.EKO?.medicalLiveUi ? null : live;
      return how === 'sum' ? today.hourSum[clock.hour] : today.hourSum[clock.hour] / today.hourN[clock.hour];
    }
    if (!days) return noHistoryValue(id, live);
    if (range === 'h6') return lastHoursValue(days, how);
    var b = boundsFor(range);
    var keys = Object.keys(days).filter(function (k) {
      var row = days[k];
      var piece = row && (how === 'sum' ? (isFinite(row.sum) ? row.sum : row.v) : row.v);
      return k >= b.from && k <= b.to && isFinite(piece);
    });
    if (!keys.length) return range === 'today' && !window.EKO?.medicalLiveUi ? live : null;
    if (how === 'sum') return keys.reduce(function (n, k) {
      var row = days[k];
      return n + (isFinite(row.sum) ? row.sum : row.v);
    }, 0);
    return keys.reduce(function (n, k) { return n + days[k].v; }, 0) / keys.length;
  }

  function windowed(id, live, range) {
    var pack = id && heatHist[id];
    var days = pack && pack.days;
    if (!days) return noHistoryValue(id, live);
    if (range === 'h6') return lastHoursValue(days, 'avg');
    var keys = rangeKeys(days, range).filter(function (k) { return days[k] && isFinite(days[k].v); });
    if (!keys.length) return range === 'today' && !window.EKO?.medicalLiveUi ? live : null;
    return keys.reduce(function (n, k) { return n + days[k].v; }, 0) / keys.length;
  }

  function rangeKeys(days, range) {
    if (window.EKO?.medicalLiveUi || range === 'h6' || range === 'custom') {
      var b = boundsFor(range);
      return Object.keys(days).filter(k => k >= b.from && k <= b.to);
    }
    var now = new Date();
    var start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (range === 'week') start.setDate(start.getDate() - 6);
    if (range === 'month') start.setDate(start.getDate() - 29);
    var from = ymd(start), to = ymd(now);
    return Object.keys(days).filter(function (k) { return k >= from && k <= to; });
  }

  function hourBands(id, range) {
    var days = id && heatHist[id] && heatHist[id].days;
    if (!days) return [];
    var keys = rangeKeys(days, range);
    var sum = [0, 0, 0, 0, 0, 0, 0, 0];
    var n = [0, 0, 0, 0, 0, 0, 0, 0];
    keys.forEach(function (k) {
      var slots = days[k] && days[k].slots;
      if (!slots) return;
      slots.forEach(function (v, i) {
        if (v == null || !isFinite(v)) return;
        sum[i] += v;
        n[i]++;
      });
    });
    var vals = sum.map(function (s, i) { return n[i] ? s / n[i] : null; });
    return vals.some(function (v) { return v != null; }) ? vals : [];
  }

  function playDates() {
    if (heatRange === 'custom' && heatCustom) {
      var b = boundsFor('custom'), d = new Date(b.from + 'T00:00:00'), days = [];
      while (ymd(d) <= b.to && days.length < 31) { days.push(ymd(d)); d.setDate(d.getDate() + 1); }
      return days;
    }
    var n = heatRange === 'month' ? 30 : 7;
    var out = [];
    var today = window.EKO?.medicalLiveUi ? new Date(siteClock().ymd + 'T00:00:00') : new Date();
    today.setHours(0, 0, 0, 0);
    for (var i = n - 1; i >= 0; i--) {
      var day = new Date(today);
      day.setDate(today.getDate() - i);
      out.push(ymd(day));
    }
    return out;
  }

  function sliceValue(id, live, spec) {
    var locked = !!(spec && spec.window);
    if (heatRange === 'live' && !locked) return live;
    var summing = !!(spec && spec.reduce === 'sum');
    if (locked || summing) {
      var range = specRange(spec);
      if (heatStep == null || range === 'hour' || locked) return reduced(id, live, range, summing ? 'sum' : 'avg');
      var packStep = id && heatHist[id] && heatHist[id].days;
      if (!packStep) return null;
      if (range === 'h6') return hourValue(packStep, lastHours(6)[heatStep], summing ? 'sum' : 'avg');
      if (range === 'today') {
        var dayStep = packStep[siteClock().ymd];
        if (!dayStep) return null;
        if (summing && dayStep.slotSum) return Number.isFinite(dayStep.slots?.[heatStep]) ? dayStep.slotSum[heatStep] : null;
        return dayStep.slots ? dayStep.slots[heatStep] : null;
      }
      var stepKey = playDates()[heatStep];
      var stepHit = stepKey && packStep[stepKey];
      if (!stepHit) return null;
      return summing && isFinite(stepHit.sum) ? stepHit.sum : stepHit.v;
    }
    if (heatStep == null) return windowed(id, live, heatRange);
    var pack = id && heatHist[id] && heatHist[id].days;
    if (!pack) return null;
    if (heatRange === 'h6') return hourValue(pack, lastHours(6)[heatStep], 'avg');
    if (heatRange === 'today') {
      var day = pack[window.EKO?.medicalLiveUi ? siteClock().ymd : ymd(new Date())];
      return day && day.slots ? day.slots[heatStep] : null;
    }
    var key = playDates()[heatStep];
    var hit = key && pack[key];
    return hit ? hit.v : null;
  }

  function playLabel() {
    if (heatStep == null) return '';
    if (heatRange === 'today') return BANDS[heatStep] || '';
    if (heatRange === 'h6') { var hh = lastHours(6)[heatStep]; return hh ? String(hh.hour).padStart(2, '0') + ':00' : ''; }
    var key = playDates()[heatStep];
    if (!key) return '';
    var p = key.split('-');
    return Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1].slice(0, 3);
  }

  function shownId(z) {
    var mode = window.EKO_HEAT_SPEC && EKO_HEAT_SPEC.mode
      ? EKO_HEAT_SPEC.mode()
      : (window.EKO && EKO.state && EKO.state.hmMode);
    if (mode === 'energy' && z.kwhId) return z.kwhId;
    if (mode === 'comfort') return z.co2Id;
    if (mode === 'hum' || mode === 'occ') return z.rhId;
    return z.tempId;
  }

  function applyShown() {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    var zones = site && site.heat && site.heat.zones;
    if (!zones) return;
    var byName = {};
    var tempSpec = window.EKO_HEAT_SPEC && EKO_HEAT_SPEC.measure('temp');
    var humSpec = window.EKO_HEAT_SPEC && EKO_HEAT_SPEC.measure('hum');
    var co2Spec = window.EKO_HEAT_SPEC && EKO_HEAT_SPEC.measure('comfort');
    var kwhSpec = window.EKO_HEAT_SPEC && EKO_HEAT_SPEC.measure('energy');
    var byGuid = {};
    var byMeasure = {};
    zones.forEach(function (z) {
      z.tempC = sliceValue(z.tempId, z.liveTemp, tempSpec);
      z.rh = sliceValue(z.rhId, z.liveRh, humSpec);
      z.co2 = sliceValue(z.co2Id, z.liveCo2, co2Spec);
      if (z.kwhId || z.liveKwh != null) z.kwh = sliceValue(z.kwhId, z.liveKwh, kwhSpec);
      z.hours = hourBands(shownId(z), heatRange);
      byName[z.nameEn] = z;
      (z.bimIds || []).forEach(function (id) { if (id) byGuid[id] = z; });
      if (z.bimId) byGuid[z.bimId] = z;
      Object.keys(z.measurePins || {}).forEach(function (measure) {
        var rooms = byMeasure[measure] || (byMeasure[measure] = new Map());
        z.measurePins[measure].forEach(function (id) { rooms.set(id, z); });
      });
    });
    (site.heat.rooms || []).forEach(function (r) {
      var z = byGuid[r.guid] || byName[r.zone];
      if (r.own) {
        r.tempC = sliceValue(r.tempId, r.liveTemp, tempSpec);
        r.rh = sliceValue(r.rhId, r.liveRh, humSpec);
        r.co2 = sliceValue(r.co2Id, r.liveCo2, co2Spec);
      } else {
        r.tempC = z ? z.tempC : null;
        r.rh = z ? z.rh : null;
        r.co2 = z ? z.co2 : null;
      }
      r.kwh = z ? z.kwh : null;
      Object.keys(ROOM_HEAT_READINGS).forEach(function (measure) {
        if (!r.heatSources?.[measure]) return;
        var value = ROOM_HEAT_READINGS[measure].value;
        r[value] = byMeasure[measure]?.get(r.guid)?.[value] ?? null;
      });
    });
  }

  function ensureHistory(id) {
    var old = id && heatHist[id];
    // a demo room's history is seeded here (seedSampleHistory); FIN has none to replace it with
    if (!id || String(id).indexOf('sample:') === 0 || (old && (old.pending || !window.EKO?.medicalLiveUi || Date.now() - (old.at || 0) < 300000))) return;
    var pending = heatHist[id] = { pending: true, days: old?.days || null };
    var rev = revision();
    var api = window.DashboardData;
    if (!api || !api.getPointHistory) {
      heatHist[id] = { pending: false, days: {}, at: Date.now() };
      return;
    }
    api.getPointHistory(id, 31).then(function (res) {
      if (!current() || rev !== revision() || heatHist[id] !== pending) return;
      heatHist[id] = { pending: false, days: dailyMap(res), at: Date.now() };
      applyShown();
      paint();
    }).catch(function () {
      if (current() && rev === revision() && heatHist[id] === pending) heatHist[id] = { pending: false, days: {}, at: Date.now() };
    });
  }

  function floorToken(floor) {
    var s = String(floor || '').toUpperCase();
    if (/ROOF|\bRF\b/.test(s)) return 'RF';
    if (/BASEMENT|\bBF\b/.test(s)) return 'BF';
    if (/GROUND|\bGF\b/.test(s)) return 'GF';
    var m = s.match(/(?:LEVEL|FLOOR|FLR|L)[\s_-]*0*(\d+)/) || s.match(/\b(\d+)\s*F\b/);
    var words = s.split(/[^A-Z]+/);
    var named = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH']
      .findIndex(function (word) { return words.includes(word); }) + 1;
    var n = m ? parseInt(m[1], 10) : named;
    return n > 0 ? n + 'F' : 'GF';
  }

  function finiteNum(n) {
    return typeof n === 'number' && isFinite(n);
  }

  function sampleSpacesOn() {
    if (dashboard && realMode && !sampleFill) return false;
    var h = window.INJECTED_PROJECT_CONFIG && window.INJECTED_PROJECT_CONFIG.heatmap;
    return !h || h.sampleSpaces !== false;
  }

  /* Hospital rooms share these sensors. One zone per sensor, not one zone per room. */
  var SAMPLE_SENSOR_COUNT = 7;

  function sampleIndex(key) {
    var m = String(key || '').match(/(\d+)/);
    var n = m ? parseInt(m[1], 10) : 1;
    return isFinite(n) && n > 0 ? n : 1;
  }

  function sampleIndexFromGuid(guid) {
    var s = String(guid || '');
    var n = 0;
    for (var i = 0; i < s.length; i++) n = (n + s.charCodeAt(i) * (i + 1)) % 97;
    return (n % 9) + 1;
  }

  function sampleBucket(guid) {
    var s = String(guid || '');
    var n = 0;
    for (var i = 0; i < s.length; i++) n = (n + s.charCodeAt(i) * (i + 1)) % 97;
    return n % SAMPLE_SENSOR_COUNT;
  }

  /* Inside the legend bands: 21–25 °C, 40–80 %, 600–1200 ppm. Not the old Marsa room table. */
  function sampleTemp(n) { return Math.round((21 + ((n - 1) % 9) * 0.5) * 10) / 10; }
  function sampleRh(n) { return 40 + ((n - 1) % 9) * 5; }
  function sampleCo2(n) { return 600 + ((n - 1) % 13) * 50; }

  function seedSampleHistory(id, base) {
    if (!id || heatHist[id]) return;
    var days = {};
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var span = base >= 100 ? 40 : (base >= 30 ? 3 : 0.4);
    for (var i = 0; i < 30; i++) {
      var day = new Date(today);
      day.setDate(today.getDate() - i);
      var slots = [];
      for (var b = 0; b < 8; b++) {
        var wobble = Math.sin((i + 1) * 0.35 + b * 0.8) * span;
        var v = base + wobble;
        slots.push(base >= 30 ? Math.round(v) : Math.round(v * 10) / 10);
      }
      var sum = 0;
      for (var s = 0; s < slots.length; s++) sum += slots[s];
      days[ymd(day)] = { v: sum / slots.length, slots: slots };
    }
    heatHist[id] = { pending: false, days: days };
  }

  function fillSampleReadings(zones, links) {
    if (!sampleSpacesOn() || !links || !links.length) return;
    var guids = {};
    links.forEach(function (l) {
      if (l && l.guid) guids[l.guid] = true;
    });
    zones.forEach(function (z) {
      var ids = z.bimIds && z.bimIds.length ? z.bimIds : (z.bimId ? [z.bimId] : []);
      var linked = false;
      for (var i = 0; i < ids.length; i++) if (guids[ids[i]]) linked = true;
      if (!linked || z.kwhId || z.unit) return;
      // Live + Demo: a sensor point FIN has stays empty when it has no value
      var open = function (value, id) { return !finiteNum(value) && !(liveOverDemo && id); };
      var key = sensorKey(z.nameEn);
      var n = key ? sampleIndex(key) : sampleIndexFromGuid(z.nameEn || z.bimId || ids[0]);
      var tag = key || z.nameEn || String(z.bimId || ids[0]);
      /* One reading for every room on this sensor. */
      z.sample = true;
      if (open(z.liveTemp, z.tempId)) {
        z.liveTemp = sampleTemp(n);
        if (!z.tempId) {
          z.tempId = 'sample:' + tag + ':temp';
          seedSampleHistory(z.tempId, z.liveTemp);
        }
      }
      if (open(z.liveRh, z.rhId)) {
        z.liveRh = sampleRh(n);
        if (!z.rhId) {
          z.rhId = 'sample:' + tag + ':rh';
          seedSampleHistory(z.rhId, z.liveRh);
        }
      }
      if (open(z.liveCo2, z.co2Id)) {
        z.liveCo2 = sampleCo2(n);
        if (!z.co2Id) {
          z.co2Id = 'sample:' + tag + ':co2';
          seedSampleHistory(z.co2Id, z.liveCo2);
        }
      }
    });
  }

  function kpiReading(name) {
    var want = foldId(name);
    if (!want) return null;
    var rows = (window.EKO_DATA && EKO_DATA.marsa && EKO_DATA.marsa.finExcluded) || [];
    for (var i = 0; i < rows.length; i++) {
      var pts = rows[i].points || [];
      for (var j = 0; j < pts.length; j++) {
        if (foldId(pts[j].navName) !== want) continue;
        var n = parseFloat(String(pts[j].currentValue == null ? '' : pts[j].currentValue).replace(/[^0-9.\-]/g, ''));
        return { id: pts[j].id || '', value: isFinite(n) ? n : null };
      }
    }
    return null;
  }

  /* A shared room source can supply every air reading it reports. Live + Demo also uses the
     air handling unit listing the room under "Rooms served" to fill in missing points. */
  function addUnitZones(zones, list, links, usedGuid) {
    var byName = {};
    list.forEach(function (eq) { if (eq && eq.name) byName[foldId(eq.name)] = eq; });
    var host = window.EKO_HOST_ENGINE;
    var serving = {};
    if (liveOverDemo) {
      ((host && host.servedLinks && host.servedLinks()) || []).forEach(function (l) {
        var eq = byName[foldId(l.equip)];
        if (eq) (l.rooms || []).forEach(function (guid) { serving[guid] = serving[guid] || eq; });
      });
    }
    var groups = {};
    links.forEach(function (l) {
      if (!l || !l.guid || usedGuid[l.guid] || sensorKey(l.name)) return;
      var own = byName[foldId(l.name)] || null, air = serving[l.guid] || null;
      if ((!own && !air) || kpiReading(l.name)) return;
      usedGuid[l.guid] = true;
      var first = own || air, second = own && air && air !== own ? air : null;
      var name = second ? first.name + ' · ' + second.name : first.name;
      var z = groups[name];
      if (!z) {
        z = groups[name] = unitZone(name, first, second);
        zones.push(z);
      }
      z.bimIds.push(l.guid);
      if (!z.bimId) z.bimId = l.guid;
      if (!z.floor && l.level) z.floor = floorToken(l.level);
    });
  }

  /* a demo CO2 beside a real unit stays under the 800 ppm target: it must not read as a fault on that unit */
  function quietCo2(n) { return 560 + (n % 6) * 40; }

  function unitZone(name, first, second) {
    var a = equipAir(first), b = second ? equipAir(second) : null;
    var z = { nameEn: name, nameAr: name, floor: first.floor ? floorToken(first.floor) : '', kind: 'is', unit: true,
      tempC: null, rh: null, co2: null, hours: [], bimId: '', bimIds: [], spaceName: name };
    [['temp', 'liveTemp', 'tempId', sampleTemp], ['rh', 'liveRh', 'rhId', sampleRh], ['co2', 'liveCo2', 'co2Id', quietCo2]].forEach(function (m) {
      var ref = a[m[0]].found ? a[m[0]] : b && b[m[0]].found ? b[m[0]] : null;
      if (ref) { z[m[2]] = ref.id; z[m[1]] = ref.value; return; }
      if (!sampleSpacesOn()) return;
      z[m[2]] = 'sample:' + name + ':' + m[0];
      z[m[1]] = m[3](sampleIndexFromGuid(name));
      seedSampleHistory(z[m[2]], z[m[1]]);
    });
    return z;
  }

  /* Redirect the selected reading's model pins to its own source. The ordinary pins still
     describe the shared source and keep the same rooms available to the occupancy layer. */
  function applyRoomHeatSources(zones, links, list, byKey) {
    var rooms = links.filter(function (link) { return link.heatSources && link.guid; });
    if (!rooms.length) return;
    var equipment = new Map(list.filter(function (eq) { return eq && eq.name; })
      .map(function (eq) { return [foldId(eq.name), eq]; }));
    var sensors = new Map(list.filter(function (eq) { return eq && sensorKey(eq.name); })
      .map(function (eq) { return [sensorKey(eq.name), eq]; }));
    var namedZones = new Map(zones.map(function (z) { return [foldId(z.nameEn), z]; }));
    var sourceZones = new Map();
    var roomGuids = new Set(zones.flatMap(function (z) { return z.bimIds || []; }));
    Object.keys(ROOM_HEAT_READINGS).forEach(function (measure) {
      var binding = ROOM_HEAT_READINGS[measure];
      var assigned = new Set();
      var toZone = new Map();
      var resolved = new Map();
      rooms.forEach(function (room) {
        var source = String(room.heatSources[measure] || '').trim();
        if (!source) return;
        var name = foldId(source);
        var zone = resolved.get(name);
        if (!zone) {
          var sensor = sensorKey(source);
          var eq = equipment.get(name) || sensors.get(sensor);
          var ref = measure === 'energy' ? kpiReading(source) : heatSensorAir(eq)[binding.air];
          var base = measure === 'energy' ? null : namedZones.get(name) || byKey[sensor];
          var key = measure === 'energy' ? 'energy:' + name : name;
          zone = base && !String(base[binding.point] || '').startsWith('sample:') ? base : sourceZones.get(key);
          if (!zone) {
            var label = eq?.name || source;
            zone = { nameEn: label, nameAr: label, kind: 'is', sourceOnly: true, floor: '',
              hours: [], bimId: '', bimIds: [], spaceName: '' };
            sourceZones.set(key, zone);
            zones.push(zone);
          }
          zone[binding.point] = ref?.id || '';
          zone[binding.live] = ref?.value ?? null;
          if (!zone.floor) zone.floor = floorToken(eq?.floor || room.level);
          resolved.set(name, zone);
        }
        var ids = toZone.get(zone) || [];
        ids.push(room.guid);
        toZone.set(zone, ids);
        assigned.add(room.guid);
      });
      if (!assigned.size) return;
      zones.forEach(function (z) {
        var ids = z.bimIds || [];
        var keep = ids.filter(function (id) { return !assigned.has(id); });
        var picked = toZone.get(z);
        if (picked || keep.length !== ids.length) {
          (z.measurePins ||= {})[measure] = picked ? keep.concat(picked) : keep;
        }
      });
    });
    rooms.forEach(function (room) {
      if (roomGuids.has(room.guid)) return;
      var name = room.element || room.name;
      zones.push({ nameEn: name, nameAr: name, floor: floorToken(room.level), occupancyOnly: true,
        hours: [], bimId: room.guid, bimIds: [room.guid], spaceName: name });
    });
  }

  function applyHeat(list) {
    if (Array.isArray(list)) heatEquip = list;
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!site || !site.heat || !Array.isArray(list)) return;
    var zones = [];
    var linkedSpaces = readSpaceLinks();
    if (sampleFill && !linkedSpaces.length && !list.some(function (eq) { return eq && sensorKey(eq.name); })) return;
    if (!linkedSpaces.length) {
      for (var i = 1; i <= 4; i++) zones.push(blankZone('IAQ' + String(i).padStart(2, '0')));
      for (var j = 1; j <= 7; j++) zones.push(blankZone('IS' + String(j).padStart(2, '0')));
    }
    var byKey = {};
    zones.forEach(function (z) { byKey[sensorKey(z.nameEn)] = z; });
    list.forEach(function (eq) {
      var key = sensorKey(eq.name);
      if (!key) return;
      var z = byKey[key];
      if (!z) {
        z = blankZone(key);
        zones.push(z);
        byKey[key] = z;
      }
      var air = heatSensorAir(eq);
      z.tempId = air.temp.id; z.liveTemp = air.temp.value;
      z.rhId = air.rh.id; z.liveRh = air.rh.value;
      z.co2Id = air.co2.id; z.liveCo2 = air.co2.value;
      if (eq.floor) z.floor = floorToken(eq.floor);
    });
    var usedGuid = {};
    zones.forEach(function (z) {
      (z.bimIds || []).forEach(function (id) { if (id) usedGuid[id] = true; });
    });
    addUnitZones(zones, list, linkedSpaces, usedGuid);
    /* Unnamed rooms share S-01..S-07. A room already named IS-01 or IAQ-02 stays on that sensor. */
    linkedSpaces.forEach(function (l) {
      if (!l || !l.guid || usedGuid[l.guid]) return;
      var kpi = kpiReading(l.name);
      if (kpi) {
        usedGuid[l.guid] = true;
        var label = l.element || l.name;
        zones.push({
          nameEn: label, nameAr: label, floor: l.level ? floorToken(l.level) : '', kind: 'is',
          tempC: null, rh: null, co2: null, hours: [],
          kwh: kpi.value, liveKwh: kpi.value, kwhId: kpi.id,
          bimId: l.guid, bimIds: [l.guid], spaceName: label
        });
        return;
      }
      var key = sensorKey(l.name);
      if (!key && !sampleSpacesOn()) return;
      usedGuid[l.guid] = true;
      var z;
      if (key) {
        z = byKey[key];
        if (!z) {
          z = blankZone(key);
          zones.push(z);
          byKey[key] = z;
        }
      } else {
        var skey = 'S-' + String(sampleBucket(l.guid) + 1).padStart(2, '0');
        z = byKey[skey];
        if (!z) {
          z = {
            nameEn: skey, nameAr: skey, floor: '', kind: 'is',
            tempC: null, rh: null, co2: null, hours: [],
            bimId: l.guid, bimIds: [],
            spaceName: skey, sample: true
          };
          zones.push(z);
          byKey[skey] = z;
        }
      }
      if (z.bimIds.indexOf(l.guid) < 0) z.bimIds.push(l.guid);
      if (!z.bimId) z.bimId = l.guid;
      z.bimIds.forEach(function (id) { if (id) usedGuid[id] = true; });
      if (sampleSpacesOn()) z.sample = true;
    });
    /* Demo and legacy sample readings only fill linked rooms with missing readings. */
    fillSampleReadings(zones, linkedSpaces);
    applyRoomHeatSources(zones, linkedSpaces, list, byKey);
    zones.sort(function (a, b) { return a.nameEn.localeCompare(b.nameEn, undefined, { numeric: true }); });
    zones.forEach(function (z) { ensureHistory(z.kwhId); });
    zones.forEach(function (z, i) {
      z.rect = [10 + (i % 4) * 22, 16 + Math.floor(i / 4) * 22, 18, 16];
    });
    var order = ['BF', 'GF', '1F', '2F', 'RF'];
    var seen = {};
    zones.forEach(function (z) { seen[z.floor] = true; });
    linkedSpaces.forEach(function (room) { if (room.level) seen[floorToken(room.level)] = true; });
    var floors = ['All'].concat(order.filter(function (f) { return seen[f]; }));
    Object.keys(seen).forEach(function (f) { if (f && order.indexOf(f) < 0) floors.push(f); });
    site.heat.zones = zones;
    site.heat.floors = floors;
    var spaceNames = {};
    linkedSpaces.forEach(function (l) { if (l && l.guid) spaceNames[l.guid] = l.name || ''; });
    site.heat.spaceNames = spaceNames;
    var byGuidZone = {};
    zones.forEach(function (z) {
      (z.bimIds || []).forEach(function (id) { if (id) byGuidZone[id] = z; });
      if (z.bimId) byGuidZone[z.bimId] = z;
    });
    var equipByFold = {};
    (Array.isArray(list) ? list : []).forEach(function (eq) {
      if (eq && eq.name) equipByFold[foldId(eq.name)] = eq;
    });
    site.heat.rooms = linkedSpaces.map(function (l) {
      var z = byGuidZone[l.guid];
      // Live + Demo rooms read their zone, which already holds the unit's and its air handling unit's readings
      var named = liveOverDemo || sensorKey(l.name) ? null : equipByFold[foldId(l.name)];
      var air = named ? equipAir(named) : null;
      var own = !!(air && (air.temp.id || finiteNum(air.temp.value) || air.rh.id || finiteNum(air.rh.value) || air.co2.id || finiteNum(air.co2.value)));
      var level = l.level || (named && named.floor) || '';
      var room = {
        guid: l.guid,
        name: l.element || l.name || l.guid,
        sensor: l.name || '',
        level: level,
        floor: level ? floorToken(level) : '',
        zone: z ? z.nameEn : '',
        own: own,
        heatSources: l.heatSources
      };
      if (own) {
        room.tempId = air.temp.id; room.liveTemp = air.temp.value;
        room.rhId = air.rh.id; room.liveRh = air.rh.value;
        room.co2Id = air.co2.id; room.liveCo2 = air.co2.value;
      }
      return room;
    });
    site.heat.rooms.sort(function (a, b) {
      return String(a.level).localeCompare(String(b.level), undefined, { numeric: true })
        || String(a.name).localeCompare(String(b.name), undefined, { numeric: true });
    });
    zones.forEach(function (z) { ensureHistory(z.tempId); ensureHistory(z.rhId); ensureHistory(z.co2Id); });
    site.heat.rooms.forEach(function (r) {
      if (!r.own) return;
      ensureHistory(r.tempId); ensureHistory(r.rhId); ensureHistory(r.co2Id);
    });
    applyShown();
  }

  window.EKO_HEAT = {
    apply: function (range, custom) {
      if (range === 'custom' && !(custom && custom.from && custom.to && custom.from <= custom.to)) return;   /* no or a reversed range: stay where it was */
      heatRange = RANGES.indexOf(range) >= 0 ? range : 'today';
      heatCustom = range === 'custom' ? { from: custom.from, to: custom.to } : null;
      heatStep = null;
      applyShown();
    },
    /* A13: the Custom range's limits for the date fields: today on the site clock and 30 days before it (the history fetched) */
    today: function () { return siteClock().ymd; },
    earliest: function () { var p = siteClock().ymd.split('-'); return ymd(new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]) - 30)); },
    count: function () {
      if (heatRange === 'live') return 0;
      if (heatRange === 'h6') return 6;
      return heatRange === 'today' ? BANDS.length : playDates().length;
    },
    step: function (i) {
      heatStep = i == null ? null : i;
      applyShown();
      return playLabel();
    },
    /* The Heat map bar's curve (client, 3 Dec; the reference's K37g): the picked measure over the window, one point per play step,
       across the visible rooms, with ticks where readings leave their band. LIVE draws the last 24 hours. */
    series: function (zones) {
      if (!zones || !window.EKO_HEAT_SPEC) return null;
      var mode = EKO_HEAT_SPEC.mode(), spec = EKO_HEAT_SPEC.measure(mode), sum = !!(spec && spec.reduce === 'sum');
      var how = sum ? 'sum' : 'avg', clock = siteClock(), steps = [];
      var live = heatRange === 'live', win = live ? 'live' : heatRange;
      if (win === 'live') lastHours(24).forEach(function (h) { steps.push({ label: String(h.hour).padStart(2, '0') + ':00', at: function (days) { return hourValue(days, h, how); } }); });
      else if (win === 'h6') lastHours(6).forEach(function (h) { steps.push({ label: String(h.hour).padStart(2, '0') + ':00', at: function (days) { return hourValue(days, h, how); } }); });
      else if (win === 'today') BANDS.forEach(function (b, i) { steps.push({ label: b, at: function (days) { var d = days[clock.ymd]; if (!d || !d.slots) return null; return sum && d.slotSum ? (Number.isFinite(d.slots[i]) ? d.slotSum[i] : null) : d.slots[i]; } }); });
      else playDates().forEach(function (k) { var p = k.split('-'); steps.push({ label: Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1].slice(0, 3), at: function (days) { var d = days[k]; return d ? (sum && isFinite(d.sum) ? d.sum : d.v) : null; } }); });
      var band = spec && spec.method === 'scale' && mode !== 'occ' ? [spec.low, spec.high] : null;
      var per = steps.map(function () { return []; });
      var counted = new Set();
      zones.forEach(function (z) {
        // Occupancy has no measured history here. Energy requires the zone's own meter.
        var id = mode === 'occ' ? null : mode === 'energy' ? z.kwhId : shownId(z);
        var days = id && heatHist[id] && heatHist[id].days;
        if (!days) return;
        if (mode === 'energy' && counted.has(id)) return;
        if (mode === 'energy') counted.add(id);
        steps.forEach(function (st, i) { var v = st.at(days); if (v != null && isFinite(v)) per[i].push({ z: z.nameEn, v: v }); });
      });
      var pts = steps.map(function (st, i) {
        var xs = per[i], tot = xs.reduce(function (n, x) { return n + x.v; }, 0);
        return { label: st.label, v: xs.length ? (sum ? tot : tot / xs.length) : null,
          out: band ? xs.filter(function (x) { return x.v < band[0] || x.v > band[1]; }).map(function (x) { return x.z; }) : [] };
      });
      var ticks = [];
      pts.forEach(function (p, i) { if (i && p.out.some(function (n) { return pts[i - 1].out.indexOf(n) < 0; })) ticks.push(i); });
      return { mode: mode, live: live, pts: pts, ticks: ticks, band: band, step: heatStep };
    },
    energy: function () {
      var site = window.EKO_DATA && window.EKO_DATA.marsa;
      var clock = siteClock(), bounds = boundsFor(heatRange);
      var stepDate = heatStep != null && heatRange !== 'today' && heatRange !== 'h6' ? playDates()[heatStep] : null;
      var six = heatRange === 'h6' ? lastHours(6) : null;
      var slots = (site?.medicalEnergyHours || []).filter(pt => {
        if (pt.day < bounds.from || pt.day > bounds.to || (pt.day === clock.ymd && pt.hour > clock.hour)) return false;
        if (heatRange === 'live') return pt.day === clock.ymd && pt.hour === clock.hour;
        if (six) return (heatStep == null ? six : [six[heatStep]]).some(h => h && h.ymd === pt.day && h.hour === pt.hour);
        if (heatStep == null) return true;
        return heatRange === 'today' ? Math.floor(pt.hour / 3) === heatStep : pt.day === stepDate;
      });
      var from = stepDate || bounds.from;
      var duration = Math.round((Date.parse(bounds.to) - Date.parse(from)) / 86400000) * 24 + (bounds.to === clock.ymd ? clock.hour + 1 : 24);
      if (six) duration = heatStep == null ? 6 : 1;
      else if (heatStep != null) {
        if (heatRange === 'today') duration = Math.max(0, Math.min(3, clock.hour + 1 - heatStep * 3));
        else if (from !== bounds.to) duration = 24;
      }
      return { kwh: slots.length ? slots.reduce((n, pt) => n + pt.kwh, 0) : null,
        hours: slots.length, expected: heatRange === 'live' ? 1 : duration };
    },
    relink: function () {
      if (!Array.isArray(heatEquip)) return;
      applyHeat(heatEquip);
    }
  };

  function applyAlarmHistory(payload) {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!site || !payload) return;
    site.alarmHistory = payload;
    paint();
  }

  function applyDocuments(payload) {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    var families = payload && payload.families;
    if (!site || !Array.isArray(families)) return;
    site.documents = families;
    paint();
  }

  window.addEventListener('dashboard-data', function onData(e) {
    if (!current()) { window.removeEventListener('dashboard-data', onData); return; }
    var d = e.detail || {};
    var config = window.INJECTED_PROJECT_CONFIG;
    if (window.EKO?.medicalLiveUi && (d.projectId !== config?.projectId || d.revision !== (config?.revision || 0))) return;
    if (historyRevision !== revision()) {
      historyRevision = revision();
      historyCache.clear();
      pointHist = {};
      heatHist = {};
      lastPower = null;
    }
    paintHeld++;
    try {
    if (d.type === 'alarms') applyAlarms(d.data);
    if (d.type === 'power') applyPower(d.data);
    if (d.type === 'meters') applyMeters(d.data);
    if (d.type === 'equipment') applyEquipment(d.data);
    if (d.type === 'documents') applyDocuments(d.data);
    if (d.type === 'workorders') applyWorkOrders(d.data);
    if (d.type === 'alarmHistory') applyAlarmHistory(d.data);
    if (d.type === 'status') finIntegration({ st: d.data && d.data.connected ? 'Live' : 'Not connected' });
    if (d.type === 'power' && d.data) finIntegration({ st: 'Live', hb: hhmm() });
    if (d.type === 'equipment' && d.data && Array.isArray(d.data.equipment)) {
      var pts = d.data.equipment.reduce(function (n, eq) { return n + ((eq && eq.points) || []).length; }, 0);
      finIntegration({ pts: pts + (pts === 1 ? ' point' : ' points'), hb: hhmm() });
    }
    } finally {
      paintHeld--;
      if (!paintHeld && paintAsked) { paintAsked = false; paint(); }
    }
  }, { signal: lifetime });

  /* Live + Demo with no linked room: the demo's rooms name their readings tempC, rhPct and co2Ppm, which the Heat Map
     does not list. Give them the names it reads. */
  (function showDemoRooms() {
    var site = window.EKO_DATA && window.EKO_DATA.marsa;
    if (!liveOverDemo || !site || !site.heat) return;
    (site.heat.zones || []).forEach(function (z) {
      if (z.kind || z.sample) return;
      z.sample = true;
      z.liveTemp = z.tempC;
      z.rh = z.liveRh = z.rh != null ? z.rh : z.rhPct;
      z.co2 = z.liveCo2 = z.co2 != null ? z.co2 : z.co2Ppm;
      if (!z.bimId && z.gid) z.bimId = z.gid;
    });
  })();

  if (window.DashboardData && window.DashboardData.alarms) applyAlarms(window.DashboardData.alarms);
  if (window.DashboardData && window.DashboardData.power) applyPower(window.DashboardData.power);
  if (window.DashboardData && window.DashboardData.meters) applyMeters(window.DashboardData.meters);
  if (window.DashboardData && window.DashboardData.equipment) applyEquipment(window.DashboardData.equipment);
  if (window.DashboardData && window.DashboardData.documents) applyDocuments(window.DashboardData.documents);
  if (window.DashboardData && window.DashboardData.workorders) applyWorkOrders(window.DashboardData.workorders);
  if (window.DashboardData && window.DashboardData.alarmHistory) applyAlarmHistory(window.DashboardData.alarmHistory);
})();
