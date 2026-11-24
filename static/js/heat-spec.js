/* Heat-map colour defaults. Keep them in step with src/lib/heatMeasures.ts. */
(function (root) {
  var ORDER = ['temp', 'comfort', 'hum', 'occ', 'energy'];
  var BUILTIN = {
    temp:    { id: 'temp',    on: true,  method: 'scale', low: 21,  high: 25,   colors: ['#5B8DEF', '#D61F1F'], reduce: 'avg' },
    comfort: { id: 'comfort', on: true,  method: 'scale', low: 600, high: 1200, colors: ['#6BCB77', '#C45C26'], reduce: 'avg' },
    hum:     { id: 'hum',     on: true,  method: 'scale', low: 40,  high: 80,   colors: ['#E6C35C', '#0E7C74'], reduce: 'avg' },
    occ:     { id: 'occ',     on: true,  method: 'scale', low: 0,   high: 1,    colors: ['#60a5fa', '#fbbf24', '#ef4444'], reduce: 'avg' },
    energy:  { id: 'energy',  on: false, method: 'rank',  low: 0,   high: 1,    colors: ['#6BCB77', '#D61F1F'], reduce: 'sum' }
  };
  /* Warsan: lowest light green, then dark green, yellow, orange, highest red. */
  var ADNOC_ENERGY = {
    id: 'energy', on: true, method: 'rank', low: 0, high: 1,
    colors: ['#86efac', '#10b981', '#eab308', '#f97316', '#ef4444'],
    window: 'hour', reduce: 'sum'
  };

  function hexOk(s) {
    return typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
  }
  function copy(m) {
    var row = {
      id: m.id, on: m.on !== false, method: m.method, low: m.low, high: m.high,
      colors: m.colors.slice(), reduce: m.reduce
    };
    if (m.window) row.window = m.window;
    return row;
  }
  function normalize(row) {
    if (!row || !BUILTIN[row.id]) return null;
    var b = BUILTIN[row.id];
    var colors = Array.isArray(row.colors) ? row.colors.filter(hexOk).slice(0, 6) : [];
    if (colors.length < 2) colors = b.colors.slice();
    var method = row.method === 'rank' || row.method === 'scale' ? row.method : b.method;
    var low = isFinite(Number(row.low)) ? Number(row.low) : b.low;
    var high = isFinite(Number(row.high)) ? Number(row.high) : b.high;
    if (high === low) high = low + (b.high - b.low || 1);
    var reduce = row.reduce === 'sum' || row.reduce === 'avg' ? row.reduce : b.reduce;
    var out = { id: row.id, on: row.on !== false, method: method, low: low, high: high, colors: colors, reduce: reduce };
    if (row.window === 'hour' || row.window === 'today' || row.window === 'week' || row.window === 'month') out.window = row.window;
    return out;
  }
  function measures(cfg) {
    cfg = cfg || root.INJECTED_PROJECT_CONFIG || {};
    var saved = cfg.heatmap && cfg.heatmap.measures;
    if (Array.isArray(saved) && saved.length) {
      var byId = {};
      saved.forEach(function (row) {
        var n = normalize(row);
        if (n) byId[n.id] = n;
      });
      return ORDER.map(function (id) {
        if (byId[id]) return byId[id];
        var off = copy(BUILTIN[id]);
        off.on = false;
        return off;
      });
    }
    if (cfg.profile === 'adnoc') {
      return ORDER.map(function (id) {
        if (id === 'energy') return copy(ADNOC_ENERGY);
        var off = copy(BUILTIN[id]);
        off.on = false;
        return off;
      });
    }
    return ORDER.map(function (id) { return copy(BUILTIN[id]); });
  }
  function measure(id, cfg) {
    var list = measures(cfg);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return copy(BUILTIN[id] || BUILTIN.temp);
  }
  function enabled(cfg) {
    return measures(cfg).filter(function (m) { return m.on !== false; });
  }
  function first(cfg) {
    var list = enabled(cfg);
    return (list[0] && list[0].id) || 'temp';
  }
  function mode(prefer, cfg) {
    var id = prefer || (root.EKO && root.EKO.state && root.EKO.state.hmMode);
    var list = enabled(cfg);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return id;
    return (list[0] && list[0].id) || 'temp';
  }
  /* 0 is the lowest room, 1 the highest. Ties share the middle of their step. */
  function orderRank(v, vals) {
    var list = (vals || []).filter(function (n) { return n != null && isFinite(n); }).sort(function (a, b) { return a - b; });
    if (list.length <= 1) return 1;
    var firstAt = -1, lastAt = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i] === v) {
        if (firstAt < 0) firstAt = i;
        lastAt = i;
      }
    }
    if (firstAt < 0) return 0;
    return ((firstAt + lastAt) / 2) / (list.length - 1);
  }
  /* Where v sits between the lowest and highest number, not its place in line. */
  function spanRank(v, vals) {
    var list = (vals || []).filter(function (n) { return n != null && isFinite(n); });
    if (!list.length) return 1;
    var mn = Math.min.apply(null, list), mx = Math.max.apply(null, list);
    if (mx === mn) return 1;
    return (v - mn) / (mx - mn);
  }

  root.EKO_HEAT_SPEC = {
    order: ORDER,
    builtin: BUILTIN,
    measures: measures,
    measure: measure,
    first: first,
    mode: mode,
    orderRank: orderRank,
    spanRank: spanRank
  };
})(typeof window !== 'undefined' ? window : this);
