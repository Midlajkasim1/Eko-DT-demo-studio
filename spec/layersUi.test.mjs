import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// Ticket A16 (reference L2): the Layers panel, drawn from Developer B's layersPanel(E) props (toolbar.js; contract LayersPanelData).
const load = file => { const mod = { exports: {} }; vm.runInNewContext(fs.readFileSync(new URL('../static/dashboard/js/ui/' + file, import.meta.url), 'utf8'), { module: mod, window: {} }); return mod.exports }
const LAY = load('layers-ui.js'), S = load('snapshot-ui.js')
const plain = x => JSON.parse(JSON.stringify(x))
const T = { layArch: 'Architecture', layMech: 'Mechanical', layPlumb: 'Plumbing', layEquip: 'Equipment' }
const PROPS = { groups: [{ id: 'arch', labelKey: 'layArch', visible: true }, { id: 'mech', labelKey: 'layMech', visible: false }, { id: 'plumb', labelKey: 'layPlumb', visible: true }],
  presets: [{ id: 'pipes only', name: 'Pipes only', selection: { mode: 'custom', visibleGroupIds: ['plumb'] } }], selection: { mode: 'default' }, selectedPresetId: null, t: k => T[k] }

test('a switch per layer with On or Off in words, its label from the dashboard words, what it holds where the reference says so', () => {
  const h = LAY.html(PROPS)
  const rows = [...h.matchAll(/class="ekLayRow"[^>]*data-on="(\w+)" data-eklay="layer.set" data-v="(\w+)"[^]*?class="ekLayN">([^<]+)<\/span>(?:<span class="ekLayD">([^<]+))?[^]*?class="ekLaySt"[^>]*>([^<]+)/g)].map(m => m.slice(1))
  assert.deepEqual(rows, [['true', 'arch', 'Architecture', 'Walls, floors, doors and glass', 'On'], ['false', 'mech', 'Mechanical', 'Ducts and HVAC runs', 'Off'], ['true', 'plumb', 'Plumbing', undefined, 'On']])
  assert.match(h, /aria-label="Mechanical, Ducts and HVAC runs: Off"/)
  assert.match(LAY.html({ groups: [] }), /No layers in this model/)
})

test('sets: Default is pressed when the selection is the default; a saved set is pressed when selected, with its own Delete; Save as last', () => {
  const h = LAY.html(PROPS)
  assert.match(h, /data-eklay="layer.reset" data-v="default" data-on="true"[^>]*>Default</)
  assert.match(h, /data-eklay="preset.apply" data-v="pipes only" data-on="false"[^>]*>Pipes only<\/button><button[^>]*data-eklay="preset.delete" data-v="pipes only" title="Delete Pipes only"/)
  const sel = LAY.html({ ...PROPS, selection: { mode: 'custom', visibleGroupIds: ['plumb'] }, selectedPresetId: 'pipes only' })
  assert.match(sel, /data-eklay="layer.reset" data-v="default" data-on="false"/)
  assert.match(sel, /data-v="pipes only" data-on="true"/)
  assert.match(h, /Pipes only<\/button>[^]*<button type="button" class="ekLaySet ekLaySave" data-eklay="save.open"[^>]*>\+ Save as\.\.\.<\/button><\/div><div class="ekLayName"[^>]*hidden>/)
  assert.match(h, /Saved on this device/)
})

test('a set name: trimmed and capped at 32; an empty name or the built-in name refused in words', () => {
  assert.equal(LAY.cleanName('  Pipes   only  '), 'Pipes only')
  assert.equal(LAY.cleanName('x'.repeat(40)).length, 32)
  assert.equal(LAY.nameProblem('   '), 'Type a name for the set')
  assert.equal(LAY.nameProblem('default'), 'default is the name of a built-in set')
  assert.equal(LAY.nameProblem('الافتراضي', 'ar'), 'الافتراضي اسم مجموعة مدمجة')
  assert.equal(LAY.nameProblem('Pipes only'), '')
})

test('Arabic: the panel words and what a layer holds; a name is escaped', () => {
  const h = LAY.html({ ...PROPS, lang: 'ar', presets: [{ id: 'x', name: '<b>' }] })
  assert.match(h, /الطبقات.*ابحث في الطبقات/s); assert.match(h, /الجدران والأرضيات والأبواب والزجاج/); assert.match(h, /حفظ باسم\.\.\./)
  assert.match(h, /&lt;b&gt;/); assert.doesNotMatch(h, /<b>/)
})

test('the panel actions map to the contract\'s layer actions', () => {
  assert.deepEqual(plain(S.action({ action: 'layer.set', groupId: 'mech', visible: true })), { type: 'set-layer', groupId: 'mech', visible: true })
  assert.deepEqual(plain(S.action({ action: 'layer.reset' })), { type: 'reset-layers' })
  assert.deepEqual(plain(S.action({ action: 'preset.save', name: 'Pipes only' })), { type: 'save-layer-preset', name: 'Pipes only' })
  assert.deepEqual(plain(S.action({ action: 'preset.apply', presetId: 'p' })), { type: 'apply-layer-preset', presetId: 'p' })
  assert.deepEqual(plain(S.action({ action: 'preset.delete', presetId: 'p' })), { type: 'delete-layer-preset', presetId: 'p' })
  assert.equal(S.action({ action: 'preset.save', name: '' }), null)
})
