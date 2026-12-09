/* Standalone FIN reader*/
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FinDirect = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var DEFAULT_WO = 'sqlQuery(read(sqlConn), "SELECT * FROM workOrderMarsa")';
  var DEFAULT_RT = {
    points: '/api/{project}/eval?expr=readAll(point+or+cmd+or+sensor+or+rule+or+diag)',
    equipment: '/api/{project}/read?filter=equip',
    alarms: '/api/{project}/eval?expr=readAll(equip+or+point).alarms(today)'
  };
  var DEFAULT_BANDS = { order: 'desc', critical: 250, warning: 150 };
  var DEFAULT_CLASSES = {
    system_tags: ['ahu', 'fahu', 'mahu', 'fcu', 'pump', 'sumpPump'],
    type_priority: ['ahu', 'fahu', 'mahu', 'fcu', 'vav', 'fan', 'exhaust', 'pump', 'sumpPump', 'meter', 'siteMeter', 'elecPanel', 'sitePanel', 'smdb', 'mcc', 'facp', 'fm200', 'lift', 'poolControl', 'coldRoom', 'iaq', 'is', 'kpiCalculation', 'calculation']
  };
  var DEFAULT_METER = {
    prefix: 'PMU',
    point_map: {
      active_power: ['total active power', 'active power', 'power', 'kw'],
      current: ['current', 'amps', 'amp', 'i avg', 'average current'],
      frequency: ['frequency', 'hz', 'freq'],
      power_factor: ['total power factor', 'power factor', 'powerfactor', 'pf'],
      total_energy: ['total energy', 'total_energy', 'energy', 'kwh', 'active energy'],
      voltage: ['voltage', 'volts', 'volt', 'v avg', 'vll', 'vln', 'average voltage']
    }
  };
  var AM_PM = ['12 am', '1 am', '2 am', '3 am', '4 am', '5 am', '6 am', '7 am', '8 am', '9 am', '10 am', '11 am', '12 pm', '1 pm', '2 pm', '3 pm', '4 pm', '5 pm', '6 pm', '7 pm', '8 pm', '9 pm', '10 pm', '11 pm'];
  var MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  var WO_CANON = {
    work_orders: 'id', workorders: 'id', work_order: 'id', wonum: 'id',
    equipment: 'equipment', equipment_description: 'description', equipment_organization: 'organization',
    position: 'position', asset_tag: 'assetTag', work_order_type: 'type', due_date: 'dueDate',
    period_uom: 'period', pm_schedule: 'pmSchedule', wo_created_date: 'created',
    schedule_start_date: 'startDate', schedule_end_date: 'endDate'
  };

  function nowIso() {
    var d = new Date();
    function p(n) { return String(n).padStart(2, '0'); }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function filled(value) {
    if (value == null || value === '') return false;
    if (typeof value === 'object') return Object.keys(value).length > 0;
    return true;
  }

  function fillProject(template, project) {
    project = String(project || '').trim();
    if (!project) return '';
    return String(template || '').split('{project}').join(project);
  }

  function evalPath(project, expr) {
    project = String(project || '').trim();
    if (!project) return '';
    return '/api/' + encodeURIComponent(project) + '/eval?expr=' + encodeURIComponent(expr);
  }

  function decodeZinc(text) {
    return String(text || '').replace(/\\\$/g, '$').replace(/u([0-9a-fA-F]{4})/g, function (_, hex) {
      return String.fromCharCode(parseInt(hex, 16));
    });
  }

  function clipDecimals(text) {
    return String(text).replace(/(-?)(\d+)\.(\d{3,})/g, function (_, sign, whole, frac) {
      return sign + whole + '.' + frac.slice(0, 2);
    });
  }

  function trunc2(val) {
    var shown = clipDecimals(Number(val).toFixed(12)).replace(/0+$/, '').replace(/\.$/, '');
    return shown;
  }

  function safeGet(obj, key) {
    if (obj && typeof obj === 'object') return obj[key];
    return undefined;
  }

  function collapseMetadata(text) {
    if (text.indexOf('<<') < 0) return text;
    var out = [];
    var depth = 0;
    var i = 0;
    while (i < text.length) {
      var openAt = text.indexOf('<<', i);
      if (depth === 0) {
        if (openAt < 0) { out.push(text.slice(i)); break; }
        out.push(text.slice(i, openAt));
        out.push('"[METADATA_BLOCK]"');
        depth += 1;
        i = openAt + 2;
        continue;
      }
      var closeAt = text.indexOf('>>', i);
      if (openAt < 0 && closeAt < 0) break;
      if (closeAt < 0 || (openAt >= 0 && openAt < closeAt)) {
        out.push('"[METADATA_BLOCK]"');
        depth += 1;
        i = openAt + 2;
      } else {
        depth -= 1;
        i = closeAt + 2;
      }
    }
    return out.join('');
  }

  function splitZincLine(line) {
    var parts = [];
    var cur = [];
    var inQuote = false;
    var last = '';
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (ch === '"' && last !== '\\') inQuote = !inQuote;
      else if (ch === ',' && !inQuote) {
        parts.push(cur.join('').trim());
        cur = [];
        last = ch;
        continue;
      }
      cur.push(ch);
      last = ch;
    }
    parts.push(cur.join('').trim());
    return parts;
  }

  function zincValue(val) {
    if (val.charAt(0) === '@') {
      var sp = val.indexOf(' ');
      var ref = sp < 0 ? val : val.slice(0, sp);
      var dis = sp < 0 ? '' : val.slice(sp + 1).trim();
      if (dis.charAt(0) === '"' && dis.charAt(dis.length - 1) === '"') dis = dis.slice(1, -1);
      return { val: ref, dis: decodeZinc(dis) };
    }
    if (val.charAt(0) === '"' && val.charAt(val.length - 1) === '"' && val.length >= 2) {
      return decodeZinc(val.slice(1, -1));
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(val)) return val;
    if (val === 'M') return true;
    if (val === '' || val === 'N' || val === 'NA') return null;   // Zinc null / not-available, not text
    if (/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(val)) {
      var num = Number(val);
      if (isFinite(num)) return num;
    }
    return decodeZinc(val);
  }

  function parseZincCsv(text) {
    if (!text) return [];
    var lines = collapseMetadata(text).replace(/\r/g, '').trim().split('\n');
    var headerAt = -1;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (line.indexOf('id,') === 0 || (line.indexOf(',') >= 0 && line.indexOf('navName') >= 0) || (line.indexOf(',') >= 0 && line.indexOf('message') >= 0)) {
        headerAt = i;
        break;
      }
    }
    if (headerAt < 0) return [];
    var headers = lines[headerAt].split(',').map(function (h) { return h.trim(); });
    var rows = [];
    for (var r = headerAt + 1; r < lines.length; r++) {
      var raw = lines[r].trim();
      if (!raw) continue;
      var parts = splitZincLine(raw);
      var row = {};
      for (var c = 0; c < headers.length; c++) {
        if (c < parts.length) row[headers[c]] = zincValue(parts[c]);
      }
      rows.push(row);
    }
    return rows;
  }

  function cmmsId(value) {
    if (value == null || value === '') return '';
    if (typeof value === 'number' && isFinite(value) && Math.trunc(value) === value) return String(Math.trunc(value));
    var text = String(value).trim().replace(/^"|"$/g, '');
    if (/^\d+\.0+$/.test(text)) return text.split('.')[0];
    return text;
  }

  function normId(value) {
    if (value == null || value === '') return '';
    if (typeof value === 'object') value = value.dis || value.val || '';
    if (typeof value === 'boolean') return '';
    if (typeof value === 'number') {
      if (!isFinite(value)) return '';
      if (Math.trunc(value) === value) return String(Math.trunc(value));
      return String(value);
    }
    var text = String(value).trim().replace(/^"|"$/g, '');
    if (!text || text === 'N' || text === 'NA' || text === 'null') return '';
    if (/^\d+\.0+$/.test(text)) return text.split('.')[0];
    return text;
  }

  function displayCurVal(val, navLower, unit) {
    if (val && typeof val === 'object') val = val.dis || val.val;
    if (val == null || val === '' || val === 'N/A') return ['—', 'Null'];
    if (typeof val === 'boolean') return [val ? 'On' : 'Off', 'Bool'];
    if (typeof val === 'string') {
      var s = val.trim();
      var m = s.match(/^(T|F|true|false)\s*(?:"([^"]*)")?$/i);
      if (m) {
        var shown = decodeZinc((m[2] || '').trim());
        if (shown) return [shown, 'Bool'];
        return [m[1].charAt(0).toUpperCase() === 'T' ? 'On' : 'Off', 'Bool'];
      }
      var cleaned = s.replace(/[°CcFf%]+$/, '');
      var n = Number(cleaned);
      if (cleaned !== '' && isFinite(n) && /^-?\d+(?:\.\d+)?$/.test(cleaned)) val = n;
      else return [clipDecimals(s), 'Str'];
    }
    if (typeof val === 'number' && isFinite(val)) {
      var isFdd = navLower.indexOf('fd') === 0 || navLower.indexOf('fdd') >= 0 || navLower.indexOf('rule') === 0;
      if (!isFdd && unit === '%') return [String(Math.trunc(val)) + '%', 'Number'];
      var text = trunc2(val);
      if (unit) text += unit;
      return [text, 'Number'];
    }
    return [clipDecimals(String(val)), 'Str'];
  }

  function boolState(val) {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      var m = val.trim().match(/^(T|F|true|false)\b/i);
      if (m) return m[1].charAt(0).toUpperCase() === 'T';
    }
    return null;
  }

  /* FIN keeps a Bool's false/true text in enum ("NORMAL,FAULT") */
  function boolText(p, state) {
    if (state == null) return null;
    if (typeof p.enum === 'string') {
      var words = p.enum.split(',').map(function (w) { return w.trim(); });
      if (words.length === 2 && words[state ? 1 : 0]) return words[state ? 1 : 0];
    }
    return state ? 'true' : 'false';
  }

  function alarmIsOpen(row) {
    if (!row || row.alarm !== true || row.active !== true) return false;
    return String(row.message || '').toLowerCase().indexOf('return to normal') < 0;
  }

  // Same as open_alarm_rows in backend/fin_client.py: one row per logical open alarm. Open records
  // with the same source, message and dispatcher are one alarm (FIN re-issues a record while the
  // earlier one is still active); the earliest keeps its id and time, the newest its priority/state.
  function openAlarmRows(rows) {
    var merged = {}, order = [];
    (rows || []).forEach(function (row, n) {
      if (!alarmIsOpen(row)) return;
      var src = String(safeGet(row.sourceRef, 'val') || '').replace(/^@/, '');
      var recId = safeGet(row.id, 'val');
      var key = src
        ? 'c|' + src + '|' + String(row.message || '').split(/\s+/).join(' ').trim().toLowerCase() + '|' + String(row.dispatcher || '').trim().toUpperCase()
        : recId ? 'i|' + recId : 'r|' + n;
      var first = merged[key];
      if (!first) { merged[key] = row; order.push(key); return; }
      var when = function (r) { return String(r.occurred || r.created || ''); };
      var early = when(first) <= when(row) ? first : row, late = early === first ? row : first;
      var keep = {};
      Object.keys(late).forEach(function (k) { keep[k] = late[k]; });
      keep.id = early.id || late.id;
      if (early.occurred != null) keep.occurred = early.occurred;
      merged[key] = keep;
    });
    return order.map(function (k) { return merged[k]; });
  }

  // 16°C, 800ppm, 250Pa: a number FIN wrote with its unit. Not a fault sentence.
  var MEAS = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?:[°%][A-Za-z0-9/%°³².]*|[A-Za-z][A-Za-z0-9/%°³².]*)?$/;

  function foldLabel(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function alarmDetailFromTable(body, message) {
    var sentences = [];
    var numbers = [];
    String(body || '').split('\n').forEach(function (line) {
      line = line.trim();
      if (!line || line.indexOf('ver:') === 0 || line.indexOf('name,') === 0) return;
      var parts = splitZincLine(line);
      if (parts.length < 3) return;
      var name = decodeZinc(parts[0].replace(/^"|"$/g, '')).replace(/_/g, ' ').trim();
      var raw = parts[2].trim();
      if (raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.slice(1, -1);
      raw = decodeZinc(raw).trim();
      if (!raw || raw === 'T' || raw === 'F' || raw === 'true' || raw === 'false' || raw === 'M') return;
      if (MEAS.test(raw)) {
        var shown = raw;
        var n = Number(raw);
        if (raw !== '' && isFinite(n) && /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(raw)) shown = trunc2(n);
        numbers.push([name, shown]);
        return;
      }
      if (/normal\.?$/i.test(raw)) return;
      if (raw.indexOf(' ') < 0 && raw.toLowerCase().indexOf('fault') < 0) return;
      sentences.push([name, raw]);
    });
    if (sentences.length) {
      var want = foldLabel(message);
      if (want) {
        var hit = sentences.filter(function (pair) {
          var name = foldLabel(pair[0]);
          return name && want.indexOf(name) >= 0;
        });
        if (hit.length) {
          hit.sort(function (a, b) { return foldLabel(a[0]).length - foldLabel(b[0]).length; });
          return clipDecimals(hit[hit.length - 1][1]);
        }
      }
      return clipDecimals(sentences[sentences.length - 1][1]);
    }
    if (numbers.length) return clipDecimals(numbers[0][0] + ' ' + numbers[0][1]);
    return '';
  }

  function attachAlarmDetails(text, rows) {
    if (!text || !rows || !rows.length) return;
    var bodies = {};
    String(text).split(/(?=^@)/m).forEach(function (chunk) {
      if (chunk.charAt(0) !== '@') return;
      var idTok = chunk.split(' ')[0].trim();
      var found = chunk.match(/name,sourceRef,value\s*\n([\s\S]*?)\n\s*>>/);
      if (!found || !idTok) return;
      bodies[idTok] = found[1];
    });
    rows.forEach(function (row) {
      var val = safeGet(row.id, 'val');
      var body = val && bodies[val];
      if (!body) return;
      var detail = alarmDetailFromTable(body, row.message || '');
      if (detail) row.detail = detail;
    });
  }

  function pointNav(p, equipName) {
    var nav = String(p.navName || '');
    if (!nav || nav === 'N/A') {
      var dis = safeGet(p.id, 'dis') || String(p.dis || '');
      if (dis && equipName) {
        var at = dis.toUpperCase().indexOf(String(equipName).toUpperCase());
        if (at >= 0) {
          var after = dis.slice(at + equipName.length).trim();
          if (after) nav = after;
        }
      }
      if (!nav || nav === 'N/A') nav = String(p.dis || 'N/A');
    }
    return decodeZinc(nav);
  }

  // Same allow-list as backend/config.json point_control. A project's pointControl adds names and can turn a role off. The backend checks the write again.
  var POINT_CONTROL = {
    enabled: true,
    writeLevel: 8,
    equipment: {
      fcu: ['setpoint', 'status', 'choice'],
      vav: ['setpoint', 'status', 'choice'],
      ahu: ['setpoint', 'status', 'output', 'choice'],
      mahu: ['setpoint', 'status', 'output', 'choice'],
      fahu: ['setpoint', 'status', 'output', 'choice']
    },
    status: ['startstop', 'runcmd', 'onoff', 'fancmd', 'fancommand', 'safancmd', 'rafancmd', 'supplyfancmd', 'exhaustfancmd', 'sfvfdcmd', 'efvfdcmd', 'hrwcmd', 'sensiblecmd', 'enablecmd', 'fanenablecmd', 'fanrunstatus', 'status', 'effectiveoccupancy'],
    output: ['coolingvalvecmd', 'coolingcoil', 'oadamper', 'madamper', 'eadamper', 'sfvfdspdcmd', 'efvfdspdcmd', 'hrwvfdspdcmd', 'sensiblevfdspdcmd', 'sfvfd', 'rfvfd', 'safanvfd', 'rafanvfd', 'supplyfanspeedcmd', 'exhaustfanspeedcmd'],
    choice: ['fanspeedmode', 'fanspeed'],
    ranges: {
      '°C': { min: 16, max: 30, step: 0.5 },
      '%': { min: 0, max: 100, step: 1 },
      '%RH': { min: 30, max: 70, step: 1 },
      ppm: { min: 400, max: 1500, step: 50 },
      Pa: { min: 0, max: 1000, step: 5 },
      kPa: { min: 0, max: 1000, step: 1 },
      Hz: { min: 0, max: 60, step: 0.5 }
    }
  };
  /* the class as a whole word anywhere in the name: FIN names carry a site prefix (HOSPITAL_FCU_01); FAHU is never read as AHU */
  var CLASS_RE = /(?:^|[^A-Z])(MAHU|FAHU|AHU|FCU|VAV)(?=[^A-Z]|$)/;
  var LIFE_RE = /fire|smoke|life|emergency/i;
  var MEAS_RE = /^(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(°C|°F|%RH|ppm|Pa|kPa|Hz|%)$/;

  var GENERIC_SP = { sp: 1, setpoint: 1, setpt: 1, stpt: 1 };
  var CONTROL_ROLES = { setpoint: 1, status: 1, output: 1, choice: 1 };
  var CONTROL_CLASSES = ['fcu', 'vav', 'ahu', 'mahu', 'fahu'];

  function foldName(name) {
    return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  }
  function nameList(value) {
    return String(value || '').split(/[,;\n]+/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 40);
  }
  function extraHit(folded, words) {
    for (var i = 0; i < (words || []).length; i++) {
      var w = foldName(words[i]);
      if (w.length < 4 || GENERIC_SP[w]) continue;
      if (folded.indexOf(w) >= 0) return true;
    }
    return false;
  }
  function isSetpoint(name, point, extra) {
    if (point && point.sp === true) return true;
    var folded = foldName(name);
    if (folded.slice(-8) === 'setpoint' || folded.slice(-5) === 'setpt' || folded.slice(-4) === 'stpt' || folded.slice(-2) === 'sp') return true;
    return extraHit(folded, extra);
  }
  function canonUnit(unit) {
    var key = String(unit || '').trim().replace(/ /g, '').replace(/º/g, '°').replace(/˚/g, '°');
    var low = key.toLowerCase();
    if (key === '°C' || key === '°c' || low === 'c' || low === 'degc' || low === 'celsius' || low === 'celcius') return '°C';
    if (key === '°F' || key === '°f' || low === 'f' || low === 'degf' || low === 'fahrenheit') return '°F';
    if (key === '%' || low === 'percent' || low === 'pct') return '%';
    if (low === '%rh' || low === 'rh') return '%RH';
    if (low === 'ppm') return 'ppm';
    if (low === 'pa') return 'Pa';
    if (low === 'kpa') return 'kPa';
    if (low === 'hz') return 'Hz';
    return key;
  }
  function controlPolicy() {
    var inj = window.INJECTED_PROJECT_CONFIG && window.INJECTED_PROJECT_CONFIG.pointControl;
    if (!inj || typeof inj !== 'object') return POINT_CONTROL;
    var equipment = {};
    CONTROL_CLASSES.forEach(function (cls) {
      var custom = inj.equipment && inj.equipment[cls];
      if (Array.isArray(custom)) {
        var kept = [];
        custom.forEach(function (role) {
          var name = String(role).toLowerCase();
          if (CONTROL_ROLES[name] && kept.indexOf(name) < 0) kept.push(name);
        });
        equipment[cls] = kept;
      } else {
        equipment[cls] = (POINT_CONTROL.equipment[cls] || []).slice();
      }
    });
    return {
      enabled: inj.enabled === false ? false : POINT_CONTROL.enabled,
      writeLevel: POINT_CONTROL.writeLevel,
      equipment: equipment,
      status: POINT_CONTROL.status,
      output: POINT_CONTROL.output,
      choice: POINT_CONTROL.choice,
      setpointExtra: nameList(inj.setpoints),
      statusExtra: nameList(inj.statusPoints),
      outputExtra: nameList(inj.outputPoints),
      choiceExtra: nameList(inj.choicePoints),
      ranges: POINT_CONTROL.ranges
    };
  }
  function namedPoint(folded, exact, extra) {
    return exact.indexOf(folded) >= 0 || extraHit(folded, extra);
  }
  function numOf(value) {
    if (typeof value === 'boolean' || value == null) return null;
    if (typeof value === 'number') return isFinite(value) ? value : null;
    var m = String(value).match(/-?\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  }
  function enumWords(point) {
    var words = typeof point.enum === 'string' ? point.enum.split(',').map(function (w) { return w.trim(); }) : [];
    return words.length >= 2 && words.every(Boolean) ? words : [];
  }
  function pointKindOf(point) {
    if (typeof point.pointKind === 'string' && point.pointKind) return point.pointKind.toLowerCase();
    if (gluedUnit(point.curVal) || gluedUnit(point.currentValue)) return 'number';
    return typeof point.kind === 'string' ? point.kind.toLowerCase() : '';
  }
  function gluedUnit(value) {
    if (value && typeof value === 'object' && value.unit) return String(value.unit);
    var m = String(value || '').replace(/ /g, '').match(MEAS_RE);
    return m ? m[2] : '';
  }
  function unitOf(point, role) {
    var unit = canonUnit(point.unit);
    if (unit) return unit;
    var found = gluedUnit(point.curVal) || gluedUnit(point.currentValue);
    if (found) return canonUnit(found);
    var folded = foldName(point.navName);
    if (role === 'output') return /damper|coil|valve/.test(folded) ? '%' : '';
    if (folded.indexOf('temp') >= 0) return '°C';
    if (folded.indexOf('co2') >= 0) return 'ppm';
    if (folded.indexOf('hum') >= 0) return '%RH';
    if (folded.indexOf('pressure') >= 0) return 'Pa';
    return '';
  }
  function equipmentClass(name, tags, policy) {
    var allowed = policy.equipment;
    var list = tags || [];
    var order = ['mahu', 'fahu', 'vav', 'fcu', 'ahu'];
    for (var i = 0; i < order.length; i++) {
      if (allowed[order[i]] && list.indexOf(order[i]) >= 0) return order[i];
    }
    var match = String(name || '').toUpperCase().match(CLASS_RE);
    var cls = match ? match[1].toLowerCase() : '';
    return allowed[cls] ? cls : '';
  }
  function pointRole(point, roles, policy) {
    var name = String(point.navName || '');
    if (!point.writable || LIFE_RE.test(name)) return '';
    var folded = foldName(name);
    var kind = pointKindOf(point);
    if (roles.indexOf('status') >= 0 && kind === 'bool' && namedPoint(folded, policy.status, policy.statusExtra)) return 'status';
    if (roles.indexOf('choice') >= 0 && kind === 'str' && namedPoint(folded, policy.choice, policy.choiceExtra) && enumWords(point).length) return 'choice';
    if (roles.indexOf('setpoint') >= 0 && kind === 'number' && isSetpoint(name, point, policy.setpointExtra)) return 'setpoint';
    if (roles.indexOf('output') >= 0 && kind === 'number' && namedPoint(folded, policy.output, policy.outputExtra)) return 'output';
    return '';
  }
  function controlFor(point, eqClass, policy) {
    if (!eqClass || !policy.enabled) return null;
    var roles = policy.equipment[eqClass] || [];
    var role = pointRole(point, roles, policy);
    if (!role) return null;
    var level = policy.writeLevel;
    var manual = numOf(point.writeLevel) === level;
    if (role === 'status') {
      var words = enumWords(point);
      if (words.length !== 2) words = ['Off', 'On'];
      return { role: 'status', options: [{ value: false, label: words[0] }, { value: true, label: words[1] }], level: level, manual: manual };
    }
    if (role === 'choice') {
      return { role: 'choice', options: enumWords(point).map(function (w) { return { value: w, label: w }; }), level: level, manual: manual };
    }
    var unit = canonUnit(unitOf(point, role));
    var preset = policy.ranges[unit] || {};
    var ownLow = numOf(point.minVal), ownHigh = numOf(point.maxVal);
    var siteLow = numOf(preset.min), siteHigh = numOf(preset.max);
    var own = ownLow != null && ownHigh != null && ownLow < ownHigh;
    var low, high;
    if (siteLow != null && siteHigh != null) {
      low = siteLow; high = siteHigh;
      if (own && Math.max(ownLow, siteLow) < Math.min(ownHigh, siteHigh)) {
        low = Math.max(ownLow, siteLow); high = Math.min(ownHigh, siteHigh);
      }
    } else if (own) {
      low = ownLow; high = ownHigh;
    } else return null;
    return { role: 'setpoint', unit: unit, min: low, max: high, step: numOf(preset.step) || 1, level: level, manual: manual };
  }

  function buildRealtime(pointsText, equipText, alarmsText) {
    var points = parseZincCsv(pointsText);
    var equipment = parseZincCsv(equipText);
    var alarms = parseZincCsv(alarmsText);
    attachAlarmDetails(alarmsText || '', alarms);
    var openAlarms = openAlarmRows(alarms);   // one per logical alarm, as the alarm list counts them
    var floors = {};
    equipment.forEach(function (equip) {
      var navName = equip.navName;
      if (!navName) return;
      var equipId = safeGet(equip.id, 'val');
      var matched = points.filter(function (p) {
        return !!equipId && safeGet(p.equipRef, 'val') === equipId;
      });
      var equipAlarms = [];
      openAlarms.forEach(function (a) {
        if (safeGet(a.sourceRef, 'val') === equipId) {
          equipAlarms.push({ alarm: a.message || 'N/A', priority: a.priority || 0 });
        }
      });
      var formatted = [];
      var seen = {};
      matched.forEach(function (p) {
        var pNav = pointNav(p, navName);
        var navLower = pNav.toLowerCase().trim();
        if (!navLower || navLower === 'n/a') return;
        var isRule = navLower.indexOf('rule') === 0;
        if (!isRule) {
          if (navLower.indexOf('metadata') >= 0 || navLower.indexOf('[metadata_block]') >= 0) return;
          if ((navLower === 'start/stop' || navLower === 'start_stop' || navLower === 'startstop') && p.writable !== true) return;
        }
        var val = p.curVal;
        var isHis = p.his === true;
        var empty = val == null || val === '' || val === 'N/A';
        if (val && typeof val === 'object') empty = !(val.dis || val.val);
        var reporting = !empty;
        if (!reporting) {
          if (!isHis) return;
          val = null;
        }
        var unit = p.unit || '';
        var display = '—';
        var kind = 'Null';
        if (val != null) {
          var shown = displayCurVal(val, navLower, unit);
          display = shown[0];
          kind = shown[1];
        }
        var state = boolState(val);
        var key = navLower.replace(/ /g, '_');
        if (seen[key]) return;
        seen[key] = true;
        formatted.push({
          navName: pNav,
          currentValue: display,
          status: p.curStatus,
          id: String(safeGet(p.id, 'val') || '').replace(/^@/, ''),
          his: isHis,
          reporting: reporting,
          unit: unit,
          kind: kind,
          // currentValue stays On/Off for the 3D schematics
          bool: state,
          text: boolText(p, state),
          alarmPoint: p.alarmPoint === true,
          writable: p.writable === true,
          pointKind: typeof p.kind === 'string' ? p.kind : null,
          sp: p.sp === true,
          enum: typeof p.enum === 'string' ? p.enum : null,
          minVal: p.minVal,
          maxVal: p.maxVal,
          writeLevel: p.writeLevel
        });
      });
      var floor = safeGet(equip.floorRef, 'dis') || 'Unknown Floor';
      var bucket = String(navName).toLowerCase().indexOf('cctv') >= 0 ? 'cctv' : 'hvac';
      var tags = Object.keys(equip).filter(function (k) { return equip[k] === true && k !== 'equip' && k !== 'inAlarm'; });
      var policy = controlPolicy();
      var eqClass = equipmentClass(navName, tags, policy);
      formatted.forEach(function (pt) { pt.control = controlFor(pt, eqClass, policy); });
      var sysRaw = equip.system;
      if (sysRaw && typeof sysRaw === 'object') sysRaw = sysRaw.dis || sysRaw.val;
      var row = {
        name: navName,
        bimId: equip.bimId || equipId || navName,
        finId: String(equipId || '').replace(/^@/, ''),
        equipId: cmmsId(equip.equipId),
        alarms: equipAlarms,
        points: formatted,
        tags: tags,
        system: String(sysRaw || '').trim().toLowerCase()
      };
      if (!floors[floor]) floors[floor] = { cctv: [], hvac: [] };
      floors[floor][bucket].push(row);
    });
    return { floors: floors, alarms: alarms, points: points };
  }

  function equipType(tags, priority) {
    var list = tags || [];
    for (var i = 0; i < (priority || []).length; i++) {
      if (list.indexOf(priority[i]) >= 0) return priority[i];
    }
    return 'other';
  }

  function flattenEquip(floors, classes) {
    classes = classes || {};
    var systemTags = classes.system_tags || [];
    var list = [];
    Object.keys(floors || {}).forEach(function (floorName) {
      var floor = floors[floorName] || {};
      Object.keys(floor).forEach(function (category) {
        var items = floor[category];
        if (!Array.isArray(items)) return;
        items.forEach(function (eq) {
          var name = eq.name || '';
          var upper = name.toUpperCase();
          if (upper.indexOf('ENERGY') >= 0 || upper.indexOf('USAGE') >= 0 || upper.indexOf('CALC') >= 0) return;
          var tags = eq.tags || [];
          var alarms = eq.alarms || [];
          list.push({
            name: name,
            floor: floorName,
            category: category,
            type: equipType(tags, classes.type_priority || []),
            tags: tags,
            system: String(eq.system || '').trim().toLowerCase(),
            isSystem: systemTags.length ? tags.some(function (t) { return systemTags.indexOf(t) >= 0; }) : true,
            inAlarm: alarms.length > 0,
            alarms: alarms,
            bimId: eq.bimId || '',
            equipId: eq.equipId || '',
            points: eq.points || []
          });
        });
      });
    });
    return list;
  }

  function severityFor(priority, bands) {
    bands = bands || DEFAULT_BANDS;
    if (typeof priority !== 'number' || !isFinite(priority)) return 'info';
    var crit = bands.critical != null ? bands.critical : 250;
    var warn = bands.warning != null ? bands.warning : 150;
    if (String(bands.order || 'desc').toLowerCase() === 'asc') {
      if (priority <= crit) return 'critical';
      return priority <= warn ? 'warning' : 'info';
    }
    if (priority >= crit) return 'critical';
    return priority >= warn ? 'warning' : 'info';
  }

  function flattenAlarms(rows, bands) {
    var alarms = [];
    var counts = { critical: 0, warning: 0, info: 0 };
    openAlarmRows(rows).forEach(function (row) {   // a re-issued FIN record is not a second alarm
      var priority = typeof row.priority === 'number' ? row.priority : null;
      var severity = severityFor(priority, bands);
      counts[severity] += 1;
      var source = row.sourceRef;
      var dispatcher = String(row.dispatcher || '').trim().toUpperCase() || null;
      var message = clipDecimals(String(row.message || ''));
      var detail = clipDecimals(String(row.detail || '').trim());
      if (detail.toLowerCase() === message.trim().toLowerCase()) detail = '';
      alarms.push({
        id: safeGet(row.id, 'val') || null,   // FIN's own record id, as the backend sends it
        source: safeGet(source, 'dis') || safeGet(source, 'val') || '',
        message: message,
        detail: detail,
        priority: priority,
        severity: severity,
        dispatcher: dispatcher,
        diagnosed: dispatcher === 'CONTROL',
        occurred: row.occurred || row.created,
        state: row.state
      });
    });
    alarms.sort(function (a, b) { return String(b.occurred || '').localeCompare(String(a.occurred || '')); });
    return {
      timestamp: nowIso(),
      alarms: alarms,
      counts: { critical: counts.critical, warning: counts.warning, info: counts.info, total: counts.critical + counts.warning + counts.info }
    };
  }

  function sensorAverages(floors) {
    var temp = [];
    var hum = [];
    var co2 = [];
    Object.keys(floors || {}).forEach(function (floor) {
      ((floors[floor] || {}).hvac || []).forEach(function (eq) {
        (eq.points || []).forEach(function (pt) {
          var nav = String(pt.navName || '').toLowerCase();
          var num = parseFloat(String(pt.currentValue ?? '').replace(/[^0-9.\-]/g, ''));
          if (!isFinite(num)) return;
          if (nav.indexOf('temp') >= 0 && num < 50) temp.push(num);
          else if (nav.indexOf('humid') >= 0 && num < 100) hum.push(num);
          else if (nav.indexOf('co2') >= 0 && num < 5000) co2.push(num);
        });
      });
    });
    function avg(list) { return list.length ? Math.round((list.reduce(function (a, b) { return a + b; }, 0) / list.length) * 100) / 100 : null; }
    return { temp: avg(temp), humidity: avg(hum), co2: avg(co2) };
  }

  function fddSummary(floors) {
    var summary = [];
    Object.keys(floors || {}).forEach(function (floor) {
      ((floors[floor] || {}).hvac || []).forEach(function (eq) {
        var rules = {};
        (eq.points || []).forEach(function (pt) {
          var name = String(pt.navName || '');
          if (name.toUpperCase().indexOf('RULE_') === 0) rules[name] = String(pt.currentValue == null ? 'N/A' : pt.currentValue);
        });
        if (Object.keys(rules).length) summary.push({ equip: eq.name || 'Unknown', floor: floor, alarms: (eq.alarms || []).length, rules: rules });
      });
    });
    return summary;
  }

  var PMU_UNITS = {
    active_power: { kw: 1, w: 0.001, watts: 0.001, mw: 1000, milliwatt: 0.000001 },
    current: { a: 1, amp: 1, amps: 1, amperes: 1, ma: 0.001, ka: 1000 },
    frequency: { hz: 1, hertz: 1, khz: 1000 },
    power_factor: { '%': 0.01, percent: 0.01, pct: 0.01, '1': 1, ratio: 1, unitless: 1 },
    total_energy: { kwh: 1, wh: 0.001, mwh: 1000, milliwatthour: 0.000001 },
    voltage: { v: 1, volt: 1, volts: 1, mv: 0.001, kv: 1000 }
  };

  function meterWords(text) {
    return String(text || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function meterRef(pt) {
    return String(safeGet(pt.id, 'val') || pt.id || '').replace(/^@/, '').replace(/^p:[^:]+:r:/, 'p:{project}:r:');
  }

  function meterReading(pt) {
    var kind = pt.pointKind || pt.kind;
    if (kind === 'Bool' || kind === 'Str') return null;
    var raw = 'curVal' in pt ? pt.curVal : pt.currentValue;
    var match = String(raw).trim().match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-zA-Z]+|%)?$/);
    if (!match || !Number.isFinite(Number(match[1]))) return null;
    var nav = pt.navName || safeGet(pt.id, 'dis') || pt.dis;
    var unit = String(match[2] || pt.unit || '').trim();
    unit = ({ mW: 'milliwatt', mWh: 'milliwatthour' })[unit] || unit.toLowerCase();
    return { name: meterWords(nav), ref: meterRef(pt), value: Number(match[1]), unit: unit };
  }

  function meterPhase(name, metric) {
    var pair = metric === 'voltage' && name.match(/\bl([123])\s*(?:to\s+)?l([123])\b/);
    if (pair) return ['line', [pair[1], pair[2]].sort().join('')];
    var phase = name.match(/\b(?:l([123])n?|phase ([123abc])|(?:[iv]|current|voltage)\s*l?([123])n?)\b/);
    if (!phase) return null;
    var label = phase[1] || phase[2] || phase[3];
    return ['phase', ({ a: '1', b: '2', c: '3' })[label] || label];
  }

  function meterMetric(readings, metric, aliases, source, requireSource) {
    var units = PMU_UNITS[metric];
    var words = aliases.map(meterWords);
    var selecting = typeof source === 'string' && /^p:\{project\}:r:[\w.-]+$/.test(source);
    if (requireSource && !selecting) return null;
    var ranked = [];
    for (var i = 0; i < readings.length; i++) {
      var rd = readings[i];
      var scale = units && units[rd.unit];
      if (units && rd.unit && typeof scale !== 'number') continue;
      var value = rd.value * (scale || 1);
      if (!Number.isFinite(value) || (metric === 'power_factor' && Math.abs(value) > 1)) continue;
      if (selecting) {
        if (rd.ref === source) return value;
        continue;
      }
      if (metric === 'active_power' && /\b(?:reactive|apparent|power factor)\b/.test(rd.name)) continue;
      var name = ' ' + rd.name + ' ';
      var score = words.reduce(function (best, word) {
        return word && name.indexOf(' ' + word + ' ') >= 0 ? Math.max(best, word.length) : best;
      }, 0);
      if (score || (metric !== 'power_factor' && typeof scale === 'number')) ranked.push({ score: score, name: rd.name, ref: rd.ref, value: value });
    }
    ranked.sort(function (a, b) {
      return b.score - a.score || (a.name > b.name ? 1 : a.name < b.name ? -1 : 0) || (a.ref > b.ref ? 1 : a.ref < b.ref ? -1 : 0);
    });
    if (!ranked.length) return null;
    if (metric === 'current' || metric === 'voltage') {
      var phases = { phase: new Map(), line: new Map() };
      for (var j = 0; j < ranked.length; j++) {
        var candidate = ranked[j];
        if (/\b(?:avg|average|mean)\b/.test(candidate.name)) {
          if (source !== 'average') return candidate.value;
          continue;
        }
        var phase = meterPhase(candidate.name, metric);
        if (phase && !phases[phase[0]].has(phase[1])) phases[phase[0]].set(phase[1], candidate.value);
      }
      var values = Array.from((phases.phase.size ? phases.phase : phases.line).values());
      if (values.length) return values.reduce(function (sum, value) { return sum + value; }, 0) / values.length;
      if (source === 'average') return null;
    }
    return ranked[0].value;
  }

  function extractMeters(floors, profile, names, pointRows, links) {
    profile = filled(profile) ? profile : DEFAULT_METER;
    var prefixes = String(profile.prefix || '').split(/[,;]/).map(meterWords).filter(Boolean);
    var pointMap = Object.assign({}, DEFAULT_METER.point_map, profile.point_map);
    var named = (names || []).map(meterWords);
    var byName = new Map();
    var powerFactorSources = new Set();
    (links || []).forEach(function (link) {
      if (!link || !link.name || !link.equip) return;
      var key = meterWords(link.equip);
      var matches = byName.get(key) || [];
      matches.push(link);
      byName.set(key, matches);
      var source = safeGet(link.measurements, 'power_factor');
      if (typeof source === 'string' && /^p:\{project\}:r:[\w.-]+$/.test(source)) powerFactorSources.add(source);
    });
    var byEquipment = new Map();
    var mappedPowerFactor = new Map();
    (pointRows || []).forEach(function (pt) {
      var id = String(safeGet(pt.equipRef, 'val') || '').replace(/^@/, '');
      if (id) {
        var points = byEquipment.get(id) || [];
        points.push(pt);
        byEquipment.set(id, points);
      }
      // Explicit PF mappings may point to other equipment in the project.
      if (powerFactorSources.size && powerFactorSources.has(meterRef(pt))) {
        var reading = meterReading(pt);
        if (reading) mappedPowerFactor.set(reading.ref, [reading]);
      }
    });
    var meters = new Map();
    Object.keys(floors || {}).forEach(function (floor) {
      var data = floors[floor];
      Object.keys(data || {}).forEach(function (bucket) {
        var items = data[bucket];
        if (!Array.isArray(items)) return;
        items.forEach(function (eq) {
          var name = String(eq.name || '');
          var points = byEquipment.get(eq.finId) || eq.points || [];
          var equipmentNames = new Set([meterWords(name)]);
          points.forEach(function (pt) {
            var display = meterWords(safeGet(pt.equipRef, 'dis'));
            equipmentNames.add(display);
            // The settings picker can omit the first word of the FIN site name.
            var site = meterWords(safeGet(pt.siteRef, 'dis')).split(' ', 1)[0];
            if (site && display.startsWith(site + ' ')) equipmentNames.add(display.slice(site.length + 1));
          });
          var aliases = Array.from(equipmentNames).filter(Boolean);
          var selected = aliases.flatMap(function (alias) { return byName.get(alias) || []; });
          var tags = eq.tags || [];
          var tagged = tags.indexOf('elecMeter') >= 0 || (tags.indexOf('meter') >= 0 && tags.indexOf('elec') >= 0);
          var discovered = aliases.some(function (alias) {
            return named.indexOf(alias) >= 0 || prefixes.some(function (prefix) { return alias.startsWith(prefix); });
          });
          if (!(selected.length || tagged || discovered)) return;
          var readings = points.map(meterReading).filter(Boolean);
          var sharedEquipment = new Set(selected.map(function (link) { return link.name; })).size > 1;
          (selected.length ? selected : [{ name: name }]).forEach(function (link) {
            var metrics = {};
            var pfReadings = mappedPowerFactor.get(safeGet(link.measurements, 'power_factor')) || readings;
            Object.keys(pointMap).forEach(function (key) {
              if (!Array.isArray(pointMap[key])) return;
              var source = safeGet(link.measurements, key);
              // Separate meter rows on one FIN equipment need separate energy and power sources.
              if (sharedEquipment && key === 'total_energy' && !source) source = link.point;
              var requireSource = sharedEquipment && (key === 'active_power' || key === 'total_energy');
              metrics[key] = meterMetric(key === 'power_factor' ? pfReadings : readings, key, pointMap[key], source, requireSource);
            });
            meters.set(link.name, metrics);
          });
        });
      });
    });
    return Object.fromEntries(meters);
  }

  function facilityServices(floors, classes) {
    classes = classes || {};
    var systemTags = classes.system_tags || [];
    var priority = classes.type_priority || [];
    var totalAlarms = 0;
    var totalFaults = 0;
    var totalMaintenance = 0;
    var totalEquipment = 0;
    var onlineEquipment = 0;
    var allEquipment = 0;
    var byType = {};
    Object.keys(floors || {}).forEach(function (floor) {
      ((floors[floor] || {}).hvac || []).forEach(function (equipment) {
        allEquipment += 1;
        var tags = equipment.tags || [];
        var etype = equipType(tags, priority);
        byType[etype] = (byType[etype] || 0) + 1;
        var isSystem = systemTags.length ? tags.some(function (t) { return systemTags.indexOf(t) >= 0; }) : true;
        if (isSystem) totalEquipment += 1;
        var points = equipment.points || [];
        var alarms = equipment.alarms || [];
        var hasConnectivity = points.some(function (p) { return p && p.reporting; });
        var isFaulty = false;
        if (alarms.length) totalAlarms += alarms.length;
        points.forEach(function (point) {
          if (!point) return;
          var pName = String(point.navName || '').toLowerCase();
          var pVal = String(point.currentValue || '').toLowerCase();
          var pStatus = String(point.status || 'ok').toLowerCase();
          var isTicket = /alarm|failure|broken|stuck|slippage|seizure|fault|error/.test(pVal);
          if (isTicket) { totalAlarms += 1; isFaulty = true; }
          var isIssue = /calibration|no response|working/.test(pVal) || pStatus !== 'ok';
          if (isTicket) isIssue = false;
          if (isIssue) totalFaults += 1;
          if ((pVal.indexOf('maintenance') >= 0 || pName.indexOf('maint') >= 0 || pVal.indexOf('manual') >= 0) && pVal.indexOf('maintaining setpoint') < 0) {
            totalMaintenance += 1;
          }
        });
        if (isSystem && hasConnectivity && !isFaulty) onlineEquipment += 1;
      });
    });
    var uptime = totalEquipment > 0 ? (onlineEquipment / totalEquipment) * 100 : 99.8;
    return {
      openTickets: totalAlarms,
      openIssues: totalFaults,
      maintenance: totalMaintenance,
      avgUptime: Math.round(uptime * 10) / 10,
      totalEquipment: totalEquipment,
      onlineEquipment: onlineEquipment,
      allEquipment: allEquipment,
      byType: byType
    };
  }

  function parseCsv(text) {
    var rows = [];
    var row = [];
    var cur = '';
    var inQ = false;
    var s = String(text || '').replace(/^\uFEFF/, '').replace(/\r/g, '');
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (inQ) {
        if (c === '"') {
          if (s.charAt(i + 1) === '"') { cur += '"'; i += 1; }
          else inQ = false;
        } else cur += c;
      } else if (c === '"') inQ = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur.length || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (item) { return item.some(function (cell) { return String(cell).trim() !== ''; }); });
  }

  function woName(cell) {
    var token = String(cell || '').trim().split(/\s+/)[0].replace(/^"|"$/g, '');
    return WO_CANON[token.toLowerCase()] || token;
  }

  function parseMdy(value) {
    var text = String(value || '').trim().split(' ')[0];
    if (!text) return '';
    var m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m) {
      var year = parseInt(m[3], 10);
      if (year < 100) year += 2000;
      var month = parseInt(m[1], 10);
      var day = parseInt(m[2], 10);
      if (month < 1 || month > 12 || day < 1 || day > 31) return '';
      return year + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
    }
    var iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return iso ? iso[1] + '-' + iso[2] + '-' + iso[3] : '';
  }

  function parseWorkorderText(text) {
    var table = parseCsv(text);
    var headerAt = -1;
    var headers = [];
    for (var i = 0; i < table.length; i++) {
      var joined = table[i].join(',');
      if (joined.toLowerCase().indexOf('ver') === 0 && table[i].length === 1) continue;
      var names = table[i].map(woName);
      if (names.indexOf('equipment') >= 0 && names.indexOf('id') >= 0) {
        headerAt = i;
        headers = names;
        break;
      }
    }
    if (headerAt < 0) return [];
    var orders = [];
    for (var r = headerAt + 1; r < table.length; r++) {
      var raw = table[r];
      if (!raw || raw.length < 2) continue;
      var item = {};
      headers.forEach(function (name, index) {
        if (name && index < raw.length) item[name] = String(raw[index]).trim().replace(/^"|"$/g, '');
      });
      var equip = normId(item.equipment);
      var woId = normId(item.id);
      if (!equip || !woId) continue;
      orders.push({
        id: woId,
        equipment: equip,
        description: item.description || '',
        organization: item.organization || '',
        position: item.position || '',
        assetTag: item.assetTag || '',
        type: item.type || '',
        dueDate: item.dueDate || '',
        dueIso: parseMdy(item.dueDate || ''),
        period: item.period || '',
        pmSchedule: item.pmSchedule || '',
        created: item.created || '',
        startDate: item.startDate || '',
        endDate: item.endDate || ''
      });
    }
    return orders;
  }

  function finError(text) {
    if (!text) return 'EKO returned an empty work-order read';
    if (text.indexOf('errType') < 0 && text.indexOf('Unknown symbol') < 0) return '';
    var match = text.match(/dis:"([^"]+)"/);
    return match ? match[1].slice(0, 240) : 'EKO work-order read failed';
  }

  function liveWorkorderPayload(text) {
    var orders = parseWorkorderText(text);
    return { timestamp: nowIso(), source: 'fin', orders: orders, error: orders.length ? '' : finError(text) };
  }

  function ordersByEquipment(payload) {
    var grouped = {};
    ((payload && payload.orders) || []).forEach(function (order) {
      var id = normId(order.equipment);
      if (!id) return;
      if (!grouped[id]) grouped[id] = [];
      grouped[id].push(order);
    });
    return grouped;
  }

  function attachWorkOrders(equipment, payload) {
    var grouped = ordersByEquipment(payload);
    (equipment.equipment || []).forEach(function (eq) {
      eq.workOrders = (grouped[normId(eq.equipId)] || []).slice();
    });
    equipment.workOrderError = (payload && payload.error) || '';
  }

  function parseHistory(text) {
    var out = { rows: [], curVal: null, unit: '' };
    if (!text) return out;
    var lines = String(text).split('\n');
    for (var i = 0; i < Math.min(lines.length, 20); i++) {
      var cur = lines[i].match(/curVal:([\d.-]+)/);
      if (cur) {
        var n = parseFloat(cur[1]);
        if (isFinite(n)) out.curVal = n;
      }
      var unit = lines[i].match(/unit:"([^"]+)"/);
      if (unit) out.unit = unit[1].replace(' Dubai', '');
    }
    var start = -1;
    for (var j = 0; j < lines.length; j++) {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(lines[j])) { start = j; break; }
    }
    if (start < 0) return out;
    for (var k = start; k < lines.length; k++) {
      var line = lines[k].trim();
      if (!line || line.indexOf(',') < 0) continue;
      var comma = line.indexOf(',');
      var ts = line.slice(0, comma).replace(' Dubai', '').trim().split('.')[0];
      var valStr = line.slice(comma + 1).trim().replace(/^"|"$/g, '').replace(/\u2212/g, '-');
      var sample = valStr.match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
      var val = sample ? Number(sample[0]) : NaN;
      var stamp = ts.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
      if (!stamp || !isFinite(val)) continue;
      out.rows.push({
        date: new Date(+stamp[1], +stamp[2] - 1, +stamp[3], +stamp[4], +stamp[5], +stamp[6]),
        value: val
      });
    }
    return out;
  }

  function parseLeakHistory(text) {
    var samples = new Map();
    var now = Date.now();
    String(text || '').split('\n').forEach(function (line) {
      var comma = line.indexOf(',');
      if (comma < 0) return;
      var stamp = line.slice(0, comma).trim().split(/\s+/)[0];
      if (!/^\d{4}-\d{2}-\d{2}T/.test(stamp) || !/(?:Z|[+-]\d{2}:?\d{2})$/.test(stamp)) return;
      var at = Date.parse(stamp);
      if (!Number.isFinite(at) || at > now) return;
      var raw = line.slice(comma + 1).trim();
      var state = boolState(raw);
      if (state == null) {
        var value = raw.replace(/^"|"$/g, '').toLowerCase();
        if (/^(1|true|leak|leakage|leak detected)$/.test(value)) state = true;
        else if (/^(0|false|normal|no leak|no leakage)$/.test(value)) state = false;
      }
      if (state != null) samples.set(at, state);
    });
    var previous = null;
    var times = Array.from(samples.keys()).sort(function (a, b) { return a - b; });
    var starts = times.filter(function (at) {
      var state = samples.get(at);
      var started = previous === false && state;
      previous = state;
      return started;
    });
    return { lastSampleAt: times.length ? times[times.length - 1] : null, eventStarts: starts };
  }

  function aggregateHistory(rows, sumSamples) {
    if (!rows || !rows.length) return {};
    var ordered = rows.slice().sort(function (a, b) { return a.date - b.date; });
    var agg = {};
    ordered.forEach(function (item) {
      var dt = item.date;
      var key = dt.getFullYear() + '|' + dt.getMonth() + '|' + dt.getDate() + '|' + dt.getHours();
      if (!agg[key]) agg[key] = { sum: 0, count: 0, y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate(), h: dt.getHours() };
      agg[key].sum += item.value;
      agg[key].count += 1;
    });
    var nested = {};
    Object.keys(agg).forEach(function (key) {
      var item = agg[key];
      var year = String(item.y);
      var month = MONTHS[item.m];
      var day = month + ' ' + item.d;
      if (!nested[year]) nested[year] = {};
      if (!nested[year][month]) nested[year][month] = {};
      if (!nested[year][month][day]) {
        var hours = {};
        AM_PM.forEach(function (label) { hours[label] = null; });
        nested[year][month][day] = hours;
      }
      var value = sumSamples ? item.sum : item.sum / item.count;
      nested[year][month][day][AM_PM[item.h]] = String(Math.round(value * 100) / 100);
    });
    return nested;
  }

  function parseLiveValue(text) {
    if (!text || typeof text !== 'string') return null;
    var lines = text.trim().split('\n');
    if (lines.length < 3 || lines[0].indexOf('ver:') !== 0) return null;
    var headers = lines[1].split(',').map(function (h) { return h.trim(); });
    var idx = headers.indexOf('val');
    if (idx < 0) idx = headers.indexOf('curVal');
    if (idx < 0) return null;
    var parts = splitZincLine(lines[2]);
    if (idx >= parts.length) return null;
    var raw = parts[idx].trim();
    if (!raw || raw === 'N' || raw === 'NA' || raw === 'null' || raw === '—') return null;
    if (raw.indexOf('s:') === 0) raw = raw.slice(2);
    if ((raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"')) raw = raw.slice(1, -1);
    if (/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(raw)) return Number(raw);
    var match = raw.match(/-?\d+(?:\.\d+)?/);
    if (match && /^-?\d+(?:\.\d+)?(?:\s*[a-zA-Z%°²³/]+)?$/.test(raw)) return parseFloat(match[0]);
    return raw || null;
  }

  function mapPool(items, limit, fn) {
    var list = items || [];
    var out = new Array(list.length);
    var next = 0;
    if (!list.length) return Promise.resolve(out);
    var workers = [];
    var n = Math.max(1, Math.min(limit, list.length));
    for (var w = 0; w < n; w++) {
      workers.push((async function () {
        while (next < list.length) {
          var i = next++;
          out[i] = await fn(list[i], i);
        }
      })());
    }
    return Promise.all(workers).then(function () { return out; });
  }

  function unauth(value) {
    return !!(value && typeof value === 'object' && value.__unauth);
  }

  function finText(path) {
    if (!path || path.indexOf('/api//') >= 0) return Promise.resolve(null);
    return fetch(path, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { Accept: 'text/zinc, text/plain, */*' }
    }).then(function (res) {
      return res.text().then(function (text) {
        if (res.status === 401 || res.status === 403 || /^\s*</.test(text || '')) return { __unauth: true, status: res.status };
        if (!res.ok) return null;
        return text;
      });
    }).catch(function () { return null; });
  }

  function finalize(raw) {
    raw = raw || {};
    var project = raw.project || '';
    var livePoints = filled(raw.livePoints) ? raw.livePoints : {};
    var powerEndpoints = filled(raw.powerEndpoints) ? raw.powerEndpoints : {};
    var leakRef = livePoints.water_leak_status;
    if (!powerEndpoints.Water_Leakage_his && typeof leakRef === 'string') {
      var prefix = 'p:' + project + ':r:';
      if (project && leakRef.startsWith(prefix)) leakRef = 'p:{project}:r:' + leakRef.slice(prefix.length);
      if (/^p:\{project\}:r:[\w.-]+$/.test(leakRef)) {
        var start = new Date(Date.now() - 31 * 864e5).toISOString().slice(0, 10);
        powerEndpoints = Object.assign({}, powerEndpoints, {
          Water_Leakage_his: '/api/{project}/eval?expr=hisRead(@' + leakRef + ',' + start + '..today()%2C%7B-limit%7D)'
        });
      }
    }
    return {
      project: project,
      livePoints: livePoints,
      powerEndpoints: powerEndpoints,
      workorderExpr: raw.workorderExpr || DEFAULT_WO,
      meterProfile: filled(raw.meterProfile) ? raw.meterProfile : DEFAULT_METER,
      meterNames: Array.isArray(raw.meterNames) ? raw.meterNames : [],
      meterLinks: Array.isArray(raw.meterLinks) ? raw.meterLinks : [],
      severityBands: filled(raw.severityBands) ? raw.severityBands : DEFAULT_BANDS,
      equipmentClasses: filled(raw.equipmentClasses) ? raw.equipmentClasses : DEFAULT_CLASSES,
      realtimeEndpoints: filled(raw.realtimeEndpoints) ? raw.realtimeEndpoints : DEFAULT_RT,
      documents: Array.isArray(raw.documents) ? raw.documents : undefined
    };
  }

  function ymd(date) {
    function p(n) { return String(n).padStart(2, '0'); }
    return date.getFullYear() + '-' + p(date.getMonth() + 1) + '-' + p(date.getDate());
  }

  function Session(raw) {
    this.cfg = finalize(raw);
    this.built = null;
    this.pointRows = [];
    this.sensor = { temp: null, humidity: null, co2: null };
    this.fdd = [];
    this.facility = {};
    this.workorderPayload = { timestamp: null, source: 'fin', orders: [], error: '' };
    this._flight = null;
    this._at = 0;
    this._docs = undefined;
  }

  Session.prototype._load = async function () {
    var cfg = this.cfg;
    var project = cfg.project;
    if (!project) return { unauthorized: true };
    var rt = cfg.realtimeEndpoints;
    var reads = await Promise.all([
      finText(fillProject(rt.points, project)),
      finText(fillProject(rt.equipment, project)),
      finText(fillProject(rt.alarms, project)),
      cfg.workorderExpr ? finText(evalPath(project, cfg.workorderExpr)) : Promise.resolve('')
    ]);
    if (reads.slice(0, 3).some(unauth)) return { unauthorized: true };
    if (reads[1] == null) return this._payload || { equipment: null, alarms: null, meters: null, workorders: null };
    var built = buildRealtime(reads[0] || '', reads[1] || '', reads[2] || '');
    this.built = built;
    this.pointRows = built.points;
    this.sensor = sensorAverages(built.floors);
    this.fdd = fddSummary(built.floors);
    this.facility = facilityServices(built.floors, cfg.equipmentClasses);
    var woText = reads[3];
    if (unauth(woText)) {
      this.workorderPayload = { timestamp: nowIso(), source: 'fin', orders: [], error: 'EKO session ended' };
    } else if (typeof woText === 'string') {
      this.workorderPayload = liveWorkorderPayload(woText);
    } else {
      this.workorderPayload = { timestamp: nowIso(), source: 'fin', orders: [], error: 'EKO work-order read failed' };
    }
    var equipment = {
      timestamp: nowIso(),
      equipment: flattenEquip(built.floors, cfg.equipmentClasses)
    };
    attachWorkOrders(equipment, this.workorderPayload);
    this._at = Date.now();
    return {
      equipment: equipment,
      alarms: flattenAlarms(built.alarms, cfg.severityBands),
      workorders: this.workorderPayload
    };
  };

  Session.prototype.bundle = function () {
    var self = this;
    if (self._flight) return self._flight;
    if (self._payload && Date.now() - self._at < 4000) return Promise.resolve(self._payload);
    self._flight = self._load().then(function (payload) {
      if (payload && payload.equipment) self._payload = payload;
      return payload;
    }).finally(function () { self._flight = null; });
    return self._flight;
  };

  Session.prototype.status = async function () {
    if (!this.cfg.project) return { connected: false, project_name: '' };
    var text = await finText('/api/' + encodeURIComponent(this.cfg.project) + '/read?filter=site');
    var ok = typeof text === 'string' && text.indexOf('errType') < 0;
    return { connected: ok, project_name: this.cfg.project, display_name: this.cfg.project };
  };

  function payloadOf(key) {
    return function (b) {
      if (!b) return null;
      if (b.unauthorized) return b;
      return b[key] || null;
    };
  }
  Session.prototype.equipment = function () { return this.bundle().then(payloadOf('equipment')); };
  Session.prototype.alarms = function () { return this.bundle().then(payloadOf('alarms')); };
  Session.prototype.meters = async function (links) {
    var payload = await this.bundle();
    if (!payload || payload.unauthorized || !this.built) return payloadOf('meters')(payload);
    var cfg = this.cfg;
    return extractMeters(this.built.floors, cfg.meterProfile, cfg.meterNames, this.built.points, links || cfg.meterLinks);
  };
  Session.prototype.workorders = function () { return this.bundle().then(payloadOf('workorders')); };

  Session.prototype.live = async function () {
    var cfg = this.cfg;
    if (!String(cfg.project || '').trim()) return null;
    var keys = Object.keys(cfg.livePoints).filter(function (key) {
      var id = cfg.livePoints[key];
      return key.charAt(0) !== '_' && typeof id === 'string' && id.indexOf(':r:') >= 0;
    });
    var values = await mapPool(keys, 8, function (key) {
      return finText(evalPath(cfg.project, 'readById(@' + fillProject(cfg.livePoints[key], cfg.project) + ')'));
    });
    if (values.some(unauth)) return { unauthorized: true };
    var live = { timestamp: nowIso(), fdd: this.fdd, facilityServices: this.facility, units: {} };
    keys.forEach(function (key, i) {
      var text = typeof values[i] === 'string' ? values[i] : '';
      live[key] = text ? parseLiveValue(text) : null;
      var unit = text.match(/unit:"([^"]+)"/);
      if (unit) live.units[key] = unit[1].replace(/ Dubai/g, '').trim();
    });
    live.carbon_emission = live.carbon != null ? live.carbon : null;
    live.avg_temp = this.sensor.temp;
    live.avg_hum = this.sensor.humidity;
    live.avg_co2 = this.sensor.co2;
    return live;
  };

  Session.prototype.powerHistory = async function () {
    var cfg = this.cfg;
    if (!String(cfg.project || '').trim()) return null;
    var keys = Object.keys(cfg.powerEndpoints).filter(function (key) {
      var path = cfg.powerEndpoints[key];
      return key.charAt(0) !== '_' && typeof path === 'string' && path.charAt(0) === '/';
    });
    var texts = await mapPool(keys, 6, function (key) {
      return finText(fillProject(cfg.powerEndpoints[key], cfg.project));
    });
    if (texts.some(unauth)) return { unauthorized: true };
    var history = {};
    var units = {};
    keys.forEach(function (key, i) {
      var text = typeof texts[i] === 'string' ? texts[i] : '';
      if (key === 'Water_Leakage_his') {
        history[key] = parseLeakHistory(text);
        return;
      }
      var parsed = parseHistory(text);
      var hourlyWater = key === 'Hourly_Water_Consumption_his';
      history[key] = aggregateHistory(parsed.rows, hourlyWater);
      if (parsed.unit) units[key] = parsed.unit;
    });
    if (Object.keys(units).length) history._units = units;
    return history;
  };

  Session.prototype.hisPoints = function () {
    var self = this;
    return this.bundle().then(function () {
      var out = [];
      (self.pointRows || []).forEach(function (row) {
        if (row.his !== true) return;
        var pid = safeGet(row.id, 'val');
        if (!pid) return;
        out.push({
          id: String(pid).replace(/^@/, ''),
          dis: safeGet(row.id, 'dis') || String(row.navName || ''),
          navName: String(row.navName || ''),
          equip: safeGet(row.equipRef, 'dis') || '',
          unit: row.unit || ''
        });
      });
      out.sort(function (a, b) { return (a.equip + a.dis).localeCompare(b.equip + b.dis); });
      return { timestamp: nowIso(), points: out };
    });
  };

  Session.prototype.pointHistory = async function (id, days) {
    var pid = String(id || '').replace(/^@/, '');
    if (!/^[A-Za-z0-9_:.\-]+$/.test(pid)) return null;
    days = Math.max(1, Math.min(parseInt(days, 10) || 7, 365));
    var start = new Date();
    start.setDate(start.getDate() - days);
    var expr = 'hisRead(@' + pid + ',' + ymd(start) + '..today(),{-limit})';
    var text = await finText(evalPath(this.cfg.project, expr));
    if (unauth(text)) return { unauthorized: true };
    if (typeof text !== 'string') return null;
    var parsed = parseHistory(text);
    return {
      id: pid,
      days: days,
      unit: parsed.unit || '',
      curVal: parsed.curVal,
      samples: parsed.rows.length,
      history: aggregateHistory(parsed.rows)
    };
  };

  Session.prototype.alarmHistory = async function (days) {
    days = Math.max(1, Math.min(parseInt(days, 10) || 30, 90));
    var start = new Date();
    start.setDate(start.getDate() - days);
    var expr = 'readAll(equip or point).alarms(' + ymd(start) + '..today())';
    var text = await finText(evalPath(this.cfg.project, expr));
    if (unauth(text)) return { unauthorized: true };
    if (typeof text !== 'string') return null;
    var byDay = {};
    var last24 = [];
    for (var h = 0; h < 24; h++) last24.push(0);
    var now = dubaiNow();
    var bands = this.cfg.severityBands;
    parseZincCsv(text).forEach(function (row) {
      if (row.alarm !== true) return;
      var occurred = row.occurred || row.created || '';
      var stamp = String(occurred).slice(0, 10);
      if (stamp) {
        if (!byDay[stamp]) byDay[stamp] = { critical: 0, warning: 0, info: 0 };
        byDay[stamp][severityFor(typeof row.priority === 'number' ? row.priority : null, bands)] += 1;
      }
      var match = String(occurred).match(/(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})/);
      if (!match || !now) return;
      var when = new Date(+match[1].slice(0, 4), +match[1].slice(5, 7) - 1, +match[1].slice(8, 10), +match[2], +match[3], +match[4]);
      var age = (now - when) / 36e5;
      if (age >= 0 && age < 24) last24[23 - Math.floor(age)] += 1;
    });
    var daysList = Object.keys(byDay).sort().map(function (day) {
      return { date: day, critical: byDay[day].critical, warning: byDay[day].warning, info: byDay[day].info };
    });
    return { days: days, retained: daysList.length > 0, byDay: daysList, last24: last24 };
  };

  function catalogFrom(raw, project) {
    return {
      families: raw.families.filter(function (fam) { return fam && typeof fam === 'object'; }).map(function (fam) {
        var item = {
          id: String(fam.id || ''),
          tags: fam.tags || [],
          codes: fam.codes || [],
          types: fam.types || [],
          names: fam.names || []
        };
        ['om', 'warranty'].forEach(function (kind) {
          var doc = fam[kind];
          if (!doc || !doc.ref) return;
          var ref = String(doc.ref);
          var rec = ref.charAt(0) === '@' ? ref.slice(1) : ref;
          item[kind] = {
            name: String(doc.name || ''),
            nameAr: String(doc.nameAr || ''),
            ref: ref,
            url: '/api/' + encodeURIComponent(project) + '/rec/' + encodeURIComponent(rec).replace(/%3A/gi, ':') + '/file'
          };
        });
        return item;
      })
    };
  }

  Session.prototype.documents = async function () {
    var live = typeof window !== 'undefined' && window.INJECTED_PROJECT_CONFIG && window.INJECTED_PROJECT_CONFIG.fin;
    var own = live && Object.prototype.hasOwnProperty.call(live, 'documents')
      ? (Array.isArray(live.documents) ? live.documents : null)
      : (this.cfg && Array.isArray(this.cfg.documents) ? this.cfg.documents : null);
    var project = String(this.cfg.project || '').trim();
    if (Array.isArray(own)) {
      if (!project) return null;
      return catalogFrom({ families: own }, project);
    }
    if (this._docs !== undefined) return this._docs;
    var raw = null;
    var urls = ['om-warranty.json', '/backend/om-warranty.json'];
    for (var i = 0; i < urls.length; i++) {
      try {
        var res = await fetch(urls[i], { cache: 'no-store' });
        if (!res.ok) continue;
        var json = await res.json();
        if (json && Array.isArray(json.families)) { raw = json; break; }
      } catch (e) { /* catalog is optional */ }
    }
    if (!raw || !project) return null;
    this._docs = catalogFrom(raw, project);
    return this._docs;
  };

  Session.prototype.evalQuery = async function (expr) {
    var text = String(expr || '');
    if (text.length > 2000 || !/^\s*(readById|readAll|hisRead)\s*\(/.test(text)) return null;
    if (/pointWrite|pointOverride|pointEmergency|pointSetDef|pointAuto|ioWrite|invoke|commit|recNew|recEdit|recRemove|eval\s*\(/i.test(text)) return null;
    var body = await finText(evalPath(this.cfg.project, text));
    return typeof body === 'string' ? body : null;
  };

  function dubaiNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Dubai',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23'
      }).formatToParts(new Date());
      function g(type) {
        var part = parts.filter(function (item) { return item.type === type; })[0];
        return part ? parseInt(part.value, 10) : 0;
      }
      return new Date(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'), g('second'));
    } catch (e) {
      return new Date();
    }
  }

  return {
    session: function (cfg) { return new Session(cfg); },
    parseWorkorderText: parseWorkorderText,
    liveWorkorderPayload: liveWorkorderPayload,
    parseZincCsv: parseZincCsv,
    buildRealtime: buildRealtime,
    flattenEquip: flattenEquip,
    flattenAlarms: flattenAlarms,
    extractMeters: extractMeters,
    severityFor: severityFor,
    aggregateHistory: aggregateHistory,
    parseHistory: parseHistory,
    cmmsId: cmmsId,
    normId: normId,
    DEFAULT_WO: DEFAULT_WO
  };
});
