/* EKO Ref 1.0, ticket A16 (reference L2, js/viewer/layers.js and the toolbar's Layers flyout): the Layers panel, every site.
   - each discipline a labelled switch (On or Off in words, never colour alone), what it holds under its name where the
     reference says so; a search over the names;
   - the sets as chips: Default (B's reset) and the sets saved on this device, each with Delete; Save as... opens a naming
     field (Enter saves, Esc cancels; an empty name or the built-in name is refused in words); "Saved on this device".
   Input: Developer B's layersPanel(E) props (static/dashboard/js/viewer/toolbar.js; contract LayersPanelData):
     { groups: [{ id, labelKey, visible }], presets: [{ id, name, selection }], selection: { mode }, selectedPresetId,
       lang, t (the dashboard's E.t, for the group labels) }
   Buttons send 'eko-ui' { action: 'layer.set', groupId, visible } | 'layer.reset' | 'preset.apply' { presetId } |
   'preset.save' { name } | 'preset.delete' { presetId }; js/ui/snapshot-ui.js maps them to DashboardAction.
   Not here (B's side has no action yet): the reference's "Services only" set, All on, Rename. Loaded as window.EKO_LAYUI. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_LAYUI = api;
})(typeof window !== 'undefined' ? window : this, function (root) {
  'use strict';

  /* words: the reference's lay3.* strings (js/i18n/en.js, ar.js) */
  var WORDS = {
    en: { title: 'Layers', on: 'On', off: 'Off', search: 'Search layers', noMatch: 'No layer matches', sets: 'Layer sets', setDefault: 'Default',
          applyTip: 'Show the layers of {s}', saveAs: 'Save as...', saveAsTip: 'Keep the layers shown now under a name', saveAsT: 'Name this layer set',
          namePh: 'A name, for example Pipes only', save: 'Save', cancel: 'Cancel', del: 'Delete', delTip: 'Delete {s}',
          whyEmpty: 'Type a name for the set', whyTaken: '{s} is the name of a built-in set', device: 'Saved on this device', none: 'No layers in this model' },
    ar: { title: 'الطبقات', on: 'تشغيل', off: 'إيقاف', search: 'ابحث في الطبقات', noMatch: 'لا توجد طبقة مطابقة', sets: 'مجموعات الطبقات', setDefault: 'الافتراضي',
          applyTip: 'إظهار طبقات {s}', saveAs: 'حفظ باسم...', saveAsTip: 'احفظ الطبقات الظاهرة الآن باسم', saveAsT: 'سمّ مجموعة الطبقات هذه',
          namePh: 'اسم، مثل الأنابيب فقط', save: 'حفظ', cancel: 'إلغاء', del: 'حذف', delTip: 'حذف {s}',
          whyEmpty: 'اكتب اسما للمجموعة', whyTaken: '{s} اسم مجموعة مدمجة', device: 'محفوظة على هذا الجهاز', none: 'لا توجد طبقات في هذا النموذج' }
  };
  /* what a layer holds (reference lay3.d.*), only where the reference's layer is the same as the Studio's discipline group */
  var HOLDS = {
    en: { arch: 'Walls, floors, doors and glass', str: 'Columns, beams and slabs', mech: 'Ducts and HVAC runs', elec: 'Cable trays and containment', equip: 'Units and devices with markers' },
    ar: { arch: 'الجدران والأرضيات والأبواب والزجاج', str: 'الأعمدة والكمرات والبلاطات', mech: 'مجاري الهواء وتمديدات التكييف', elec: 'حوامل الكابلات ومساراتها', equip: 'الوحدات والأجهزة ذات العلامات' }
  };
  var NAME_MAX = 32;

  function w(lang, k, vars) {
    var s = (WORDS[lang] || WORDS.en)[k];
    return vars ? s.replace(/\{(\w+)\}/g, function (m, x) { return vars[x] == null ? '' : vars[x]; }) : s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function cleanName(n) { return String(n == null ? '' : n).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX); }
  /* a name for a saved set: '' when it is fine, else the reason in words */
  function nameProblem(name, lang) {
    var n = cleanName(name);
    if (!n) return w(lang, 'whyEmpty');
    if ([WORDS.en.setDefault, WORDS.ar.setDefault].some(function (b) { return b.toLowerCase() === n.toLowerCase(); })) return w(lang, 'whyTaken', { s: n });
    return '';
  }

  function html(o) {
    var lang = o.lang || 'en', t = o.t || function (k) { return k; }, groups = o.groups || [], presets = o.presets || [];
    var isDef = !o.selection || o.selection.mode === 'default';
    var rows = groups.map(function (g) {
      var name = t(g.labelKey) || g.id, holds = '' /* A16: the discipline names only, no descriptions */, on = !!g.visible;
      return '<button type="button" class="ekLayRow" role="menuitemcheckbox" aria-checked="' + on + '" data-on="' + on + '" data-eklay="layer.set" data-v="' + esc(g.id) + '"' +
        ' data-q="' + esc((name + ' ' + holds).toLowerCase()) + '" aria-label="' + esc(name + (holds ? ', ' + holds : '') + ': ' + w(lang, on ? 'on' : 'off')) + '">' +
        '<span class="ekLayNm"><span class="ekLayN">' + esc(name) + '</span>' + (holds ? '<span class="ekLayD">' + esc(holds) + '</span>' : '') + '</span>' +
        '<span class="ekLaySt" aria-hidden="true">' + esc(w(lang, on ? 'on' : 'off')) + '</span><span class="ekLayKnob" aria-hidden="true"><i></i></span></button>';
    }).join('');
    var chip = function (id, name, on, act, mine) {
      var b = '<button type="button" class="ekLaySet" data-eklay="' + act + '" data-v="' + esc(id) + '" data-on="' + on + '" aria-pressed="' + on + '" title="' + esc(w(lang, 'applyTip', { s: name })) + '">' + esc(name) + '</button>';
      return mine ? '<span class="ekLaySetW" data-on="' + on + '">' + b + '<button type="button" class="ekLayDel" data-eklay="preset.delete" data-v="' + esc(id) + '" title="' + esc(w(lang, 'delTip', { s: name })) + '" aria-label="' + esc(w(lang, 'delTip', { s: name })) + '">' +
        '<svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true"><path d="M4 4l8 8m0-8-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></span>' : b;
    };
    var sets = '<div class="ekLaySets" role="group" aria-label="' + esc(w(lang, 'sets')) + '">' +
      chip('default', w(lang, 'setDefault'), isDef, 'layer.reset', false) +
      presets.map(function (p) { return chip(p.id, p.name, p.id === o.selectedPresetId, 'preset.apply', true); }).join('') +
      '<button type="button" class="ekLaySet ekLaySave" data-eklay="save.open" title="' + esc(w(lang, 'saveAsTip')) + '">+ ' + esc(w(lang, 'saveAs')) + '</button></div>' +
      '<div class="ekLayName" role="group" aria-label="' + esc(w(lang, 'saveAsT')) + '" hidden>' +
        '<input class="ekLayNmIn" type="text" maxlength="' + NAME_MAX + '" placeholder="' + esc(w(lang, 'namePh')) + '" aria-label="' + esc(w(lang, 'namePh')) + '" autocomplete="off" spellcheck="false">' +
        '<button type="button" class="btnP" data-eklay="save.ok">' + esc(w(lang, 'save')) + '</button><button type="button" class="btnG" data-eklay="save.no">' + esc(w(lang, 'cancel')) + '</button>' +
        '<p class="ekLayWhy" role="alert" hidden></p></div>';
    return '<div class="ekLay" data-lang="' + esc(lang) + '"><div class="ekLayHead"><span class="ekLayT">' + esc(w(lang, 'title')) + '</span>' +
      '<input class="ekLayQ" type="search" placeholder="' + esc(w(lang, 'search')) + '" aria-label="' + esc(w(lang, 'search')) + '" autocomplete="off"></div>' +
      sets + '<div class="ekLayList" role="menu">' + (rows || '<p class="ekLayEmpty">' + esc(w(lang, 'none')) + '</p>') +
      '<p class="ekLayEmpty ekLayNoMatch" hidden>' + esc(w(lang, 'noMatch')) + '</p></div>' +
      '<div class="ekLayFoot">' + esc(w(lang, 'device')) + '</div></div>';
  }

  /* the search: rows whose name or contents hold the words */
  function filter(panel, q) {
    var words = String(q || '').toLowerCase().trim(), n = 0;
    panel.querySelectorAll('.ekLayRow').forEach(function (r) { var hit = !words || r.getAttribute('data-q').indexOf(words) >= 0; r.hidden = !hit; if (hit) n++; });
    var nm = panel.querySelector('.ekLayNoMatch'); if (nm) nm.hidden = n > 0 || !panel.querySelector('.ekLayRow');
  }

  if (root && root.document) {
    var doc = root.document;
    var lifetime = { signal: root.EKO_DASHBOARD_LIFETIME };
    var send = function (d) { if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('eko-ui', { detail: d })); };
    var naming = function (panel, open) {
      var box = panel.querySelector('.ekLayName'), save = panel.querySelector('.ekLaySave'), why = panel.querySelector('.ekLayWhy');
      box.hidden = !open; save.hidden = open; why.hidden = true;
      if (open) { var i = box.querySelector('input'); i.value = ''; i.focus(); } else save.focus();
    };
    var trySave = function (panel) {
      var lang = panel.getAttribute('data-lang') || 'en', input = panel.querySelector('.ekLayNmIn'), why = panel.querySelector('.ekLayWhy'), p = nameProblem(input.value, lang);
      if (p) { why.textContent = p; why.hidden = false; input.focus(); return; }
      send({ action: 'preset.save', name: cleanName(input.value) });
      naming(panel, false);
    };
    doc.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-eklay]'); if (!b) return;
      var panel = b.closest('.ekLay'), act = b.getAttribute('data-eklay'), v = b.getAttribute('data-v');
      if (act === 'save.open') return naming(panel, true);
      if (act === 'save.no') return naming(panel, false);
      if (act === 'save.ok') return trySave(panel);
      if (act === 'layer.set') return send({ action: act, groupId: v, visible: b.getAttribute('data-on') !== 'true' });
      if (act === 'layer.reset') return send({ action: act });
      send({ action: act, presetId: v });
    }, lifetime);
    doc.addEventListener('input', function (e) { if (e.target.classList && e.target.classList.contains('ekLayQ')) filter(e.target.closest('.ekLay'), e.target.value); }, lifetime);
    // Enter saves, Esc cancels and does not close the flyout around the panel
    doc.addEventListener('keydown', function (e) {
      var f = e.target; if (!f.classList || !f.classList.contains('ekLayNmIn') || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      e.preventDefault(); e.stopPropagation();
      var panel = f.closest('.ekLay'); if (e.key === 'Enter') trySave(panel); else naming(panel, false);
    }, { capture: true, signal: lifetime.signal });
  }

  return { html: html, nameProblem: nameProblem, cleanName: cleanName, filter: filter, WORDS: WORDS, HOLDS: HOLDS };
});
