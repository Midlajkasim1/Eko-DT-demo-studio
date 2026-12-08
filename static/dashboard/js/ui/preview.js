/* EKO Ref 1.0 UI v2: a manual preview of Developer A's new UI inside the running app, before Developer B wires it in.
   Nothing loads this file on its own. To use it, open a project's dashboard and run in the browser console (F12, Console):
     var s=document.createElement('script');s.src='/static/dashboard/js/ui/preview.js?'+Date.now();document.head.appendChild(s)
   It switches data-ui="v2" on the dashboard, loads js/ui/*.js and shows a bar at the top: Popup, Card, Overview, Layers, Chart,
   Off. The content is SAMPLE data (a Hospital oxygen line and fan coil), not the project's own. Buttons do not change anything:
   the bar shows the action each one would send to B's code. Language and theme follow the dashboard (press a button again after
   switching). Off removes everything. */
(function () {
  'use strict';
  if (window.__ekoPreview) { window.__ekoPreview.show(); return; }
  var me = document.currentScript && document.currentScript.src, base = me ? me.replace(/preview\.js.*$/, '') : '/static/dashboard/js/ui/';
  var FILES = ['alarm-ui.js', 'card-ui.js', 'tabs-ui.js', 'popup-ui.js', 'overview-ui.js', 'layers-ui.js', 'compare-ui.js', 'snapshot-ui.js'];
  var root = function () { return document.querySelector('.dashboard-native-container'); };
  var host = function () { var r = root(); return (r && r.querySelector('body')) || r || document.body; };
  var lang = function () { try { return localStorage.getItem('eko-lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var NOW = Date.now(), H = 3600000;

  /* ---- sample data (not the project's) ---- */
  var O2 = { id: 'O2-LINE-1', tag: 'O2-LINE-1', nameEn: 'Oxygen line, Level 1', nameAr: 'خط الأكسجين، المستوى 1', level: 'Level 1 · OXYGEN STORE 78', levelAr: 'المستوى 1 · مخزن الأكسجين 78', typeEn: 'Medical gas line', typeAr: 'خط غاز طبي', wtyEnd: '2026-12-31', cafm: null };
  var FCU = { id: 'FCU L2-01', tag: 'FCU L2-01', nameEn: 'Fan coil, patient room 2.11', level: 'Level 2 · PATIENT ROOM 2.11', typeEn: 'Fan coil unit', wtyEnd: '2026-12-31', cafm: 'MC-1' };
  var ALARMS = [
    { id: 'a-o2', asset: 'O2-LINE-1', sev: 'critical', fam: 'medgas', noShelve: true, plainEn: 'Oxygen line pressure low', plainAr: 'ضغط خط الأكسجين منخفض', raisedAt: NOW - H },
    { id: 'a-fcu', asset: 'FCU L2-01', sev: 'high', fam: 'ahu', plainEn: 'Cooling is not reaching the set point', raisedAt: NOW - 2.5 * H, wo: { id: 'WO-5127', status: 'Assigned' } },
    { id: 'a-fcu2', asset: 'FCU L2-01', sev: 'medium', fam: 'ahu', plainEn: 'Filter loading', raisedAt: NOW - H },
    { id: 'a-ahu', asset: 'AHU-1', sev: 'medium', fam: 'heat', plainEn: 'Supply air slightly warm', raisedAt: NOW - 3 * H, shelved: { until: NOW + 2 * H } }];
  var ASSETS = { 'O2-LINE-1': O2, 'FCU L2-01': FCU };
  var at = function (h) { return new Date(NOW - (6 - h) * H).toISOString(); };
  var CMP = { label: { en: 'Room temperature', ar: 'درجة حرارة الغرفة' }, unit: '°C',
    samples: [22.3, 22.5, 22.4, 23.0, null, null, 23.9, 24.4, 24.8, 25.1, 25.0, 25.2, 25.2].map(function (v, i) { return { at: at(i / 2), actual: v, setpoint: i < 8 ? 22 : 21 }; }) };
  var LAYERS = { groups: [['arch', 'layArch', true], ['str', 'layStr', true], ['mech', 'layMech', false], ['elec', 'layElec', false], ['plumb', 'layPlumb', true], ['equip', 'layEquip', true]]
    .map(function (g) { return { id: g[0], labelKey: g[1], visible: g[2] }; }), presets: [{ id: 'pipes only', name: 'Pipes only' }], selection: { mode: 'default' }, selectedPresetId: null };

  /* ---- the preview elements ---- */
  var bar, panel, last, cardTab = 'alarm', cardAsset = FCU;
  function tabBody(tab, lg) {
    var T = window.EKO_TABSUI, al = ALARMS.filter(function (a) { return a.asset === cardAsset.id; });
    if (tab === 'analytics') return '<div style="padding:12px 14px">' + window.EKO_CMPUI.html({ comparison: CMP, lang: lg, alarm: al[0] }) + '</div>';
    if (tab === 'activity') return T.activityTab({ lang: lg, open: [{ id: 'WO-5127', type: 'cm', state: 'Assigned', raised: '2026-11-05' }], nextPm: { task: 'Filter change', due: '2026-12-20', src: 'interval' },
      history: [1, 2, 3, 4, 5, 6].map(function (i) { return { date: '2026-10-0' + i, id: 'WO-50' + i, title: 'Coil cleaned', type: 'cm' }; }), spares: [{ part: 'Valve actuator', qty: 2 }],
      events: [{ at: '08:00', alarm: al[0] }, { at: '08:05', text: 'Acknowledged in EKO' }] });
    if (tab === 'docs') return T.docsTab({ lang: lg, asset: { tag: cardAsset.tag, make: 'Daikin', serves: ['Patient room 2.11', 'Patient room 2.12'], servesAssumed: true, svc: 'Coolserv' },
      docs: { om: { name: 'FCU O&M', date: '2024-02-01', url: '#' }, data: { name: 'Datasheet', demo: true } }, warranty: { provider: 'Daikin', end: '2026-12-31' } });
    return T.alarmTab({ lang: lg, alarms: al, now: Date.now(), guide: al[0] && al[0].noShelve ? {} : { source: 'template', steps: ['Check the chilled water valve opens', 'Inspect the coil for blockage', 'Check the room set point'],
      causes: [{ text: 'Valve stuck closed', verdict: 'possible' }, { text: 'Chilled water too warm', verdict: 'ruledOut', value: '6.8 °C' }] },
      readings: [{ label: 'Room temperature', value: 25.2, unit: '°C' }, { label: 'Set point', value: 21, unit: '°C' }, { label: 'Supply air', value: null }], tech: { code: 'FCU-3768537', points: ['L2_FCU01_RAT'] } });
  }
  function openPanel(html, width) {
    closePanel();
    panel = document.createElement('div'); panel.className = 'ekPreviewPanel';
    panel.style.cssText = 'position:fixed; top:56px; inset-inline-end:12px; width:' + (width || 380) + 'px; max-width:calc(100vw - 24px); max-height:calc(100vh - 70px); overflow:auto; z-index:59;' +
      'background:var(--s2); border:1px solid var(--bd1); border-radius:8px; box-shadow:0 8px 24px rgba(0,0,0,.35); pointer-events:auto';
    panel.innerHTML = html; host().appendChild(panel);
  }
  function closePanel() { if (panel) { panel.remove(); panel = null; } }
  function showCard() { var lg = lang(); openPanel(window.EKO_CARDUI.frame({ asset: cardAsset, alarms: ALARMS.filter(function (a) { return a.asset === cardAsset.id; }), lang: lg, tab: cardTab,
    can: { shelve: true }, site: { sourceWord: 'FIN' }, body: tabBody(cardTab, lg) })); }
  var ACTS = {
    popup: function () {
      closePanel();
      var a = window.EKO_SPLIT && window.EKO_SPLIT.freeArea ? window.EKO_SPLIT.freeArea() : null;
      var area = a && a.right > a.left ? a : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      window.EKO_POPUI.open({ assetId: O2.id, anchor: { x: Math.round((area.left + area.right) / 2 - 120), y: Math.round((area.top + area.bottom) / 2) }, area: area,
        html: window.EKO_POPUI.html({ asset: O2, alarm: ALARMS[0], lang: lang(), now: Date.now(), site: { sourceWord: 'FIN' } }) });
    },
    card: function () { cardAsset = FCU; cardTab = 'alarm'; showCard(); },
    card2: function () { cardAsset = O2; cardTab = 'alarm'; showCard(); },
    overview: function () {
      var lg = lang(), O = window.EKO_OVUI;
      openPanel('<div style="display:flex; align-items:center; gap:6px; padding:10px 12px; border-bottom:1px solid var(--bd1)"><b style="flex:1">' + (lg === 'ar' ? 'نظرة عامة' : 'Overview') + '</b>' + O.headerTools(lg) + '</div>' +
        '<div style="padding:8px 12px; display:grid; gap:14px">' + O.notNormal({ alarms: ALARMS, assets: ASSETS, lang: lg }) + O.bySystem({ alarms: ALARMS, assets: ASSETS, lang: lg }) + '</div>');
    },
    layers: function () { openPanel('<div style="padding:12px">' + window.EKO_LAYUI.html(Object.assign({}, LAYERS, { lang: lang(), t: function (k) { return window.EKO && window.EKO.t ? window.EKO.t(k) : k; } })) + '</div>', 296); },
    chart: function () { cardAsset = FCU; cardTab = 'analytics'; showCard(); },
    off: function () { remove(); }
  };
  var LABELS = [['popup', 'Popup'], ['card', 'Card (FCU)'], ['card2', 'Card (O2, life safety)'], ['overview', 'Overview'], ['layers', 'Layers'], ['chart', 'Chart'], ['off', 'Off']];
  function buildBar() {
    bar = document.createElement('div'); bar.className = 'ekPreviewBar';
    bar.style.cssText = 'position:fixed; top:8px; left:50%; transform:translateX(-50%); z-index:61; display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding:6px 10px; max-width:calc(100vw - 24px);' +
      'background:var(--s2); border:1px dashed var(--acc); border-radius:8px; font:12px var(--fB),sans-serif; color:var(--t2); pointer-events:auto; box-shadow:0 4px 14px rgba(0,0,0,.3)';
    bar.innerHTML = '<b style="color:var(--acc)">UI v2 preview · sample data</b>' + LABELS.map(function (l) { return '<button type="button" class="btnG" data-ekprev="' + l[0] + '">' + l[1] + '</button>'; }).join('') +
      '<span class="ekPreviewLast" style="flex-basis:100%; text-align:center">Press a button; each action the new UI sends shows here</span>';
    host().appendChild(bar); last = bar.querySelector('.ekPreviewLast');
  }
  function onClick(e) { var b = e.target.closest && e.target.closest('[data-ekprev]'); if (b) ACTS[b.getAttribute('data-ekprev')](); }
  function onUi(e) {
    var d = e.detail || {};
    if (d.action === 'card.tab' && panel && d.value) { cardTab = d.value; showCard(); }
    if (d.action === 'card.close' || d.action === 'closeAsset') closePanel();
    if (last) {
      var c = window.EKO_SNAP && window.EKO_SNAP.action(d);
      last.textContent = 'Sent: ' + JSON.stringify(d) + (c ? '  →  B receives: ' + JSON.stringify(c) : '  (no B action for this yet)');
    }
  }
  // today's card close button (data-act="closeAsset") is the dashboard's own action; inside the preview it just closes the panel
  function onClose(e) { if (panel && e.target.closest && e.target.closest('[data-act="closeAsset"]') && panel.contains(e.target)) { e.stopPropagation(); closePanel(); } }
  function remove() {
    closePanel(); if (window.EKO_POPUI) window.EKO_POPUI.close();
    if (bar) bar.remove(); bar = null;
    document.removeEventListener('click', onClick); document.removeEventListener('click', onClose, true); window.removeEventListener('eko-ui', onUi);
    var r = root(); if (r) r.removeAttribute('data-ui');
    delete window.__ekoPreview;
  }

  function load(i) {
    if (i >= FILES.length) return start();
    var g = FILES[i].replace(/\.js$/, ''), have = { 'alarm-ui': 'EKO_ALUI', 'card-ui': 'EKO_CARDUI', 'tabs-ui': 'EKO_TABSUI', 'popup-ui': 'EKO_POPUI', 'overview-ui': 'EKO_OVUI', 'layers-ui': 'EKO_LAYUI', 'compare-ui': 'EKO_CMPUI', 'snapshot-ui': 'EKO_SNAP' }[g];
    if (window[have]) return load(i + 1);
    var s = document.createElement('script'); s.src = base + FILES[i]; s.onload = function () { load(i + 1); };
    s.onerror = function () { console.error('UI v2 preview: could not load ' + s.src); };
    document.head.appendChild(s);
  }
  function start() {
    var r = root();
    if (!r) { alert('UI v2 preview: open a project and its dashboard first.'); return; }
    r.setAttribute('data-ui', 'v2');
    buildBar();
    document.addEventListener('click', onClick); document.addEventListener('click', onClose, true); window.addEventListener('eko-ui', onUi);
    window.__ekoPreview = { show: function () { if (!bar) buildBar(); }, remove: remove };
    console.log('UI v2 preview on (sample data). Press Off in the bar to remove it.');
  }
  load(0);
})();
