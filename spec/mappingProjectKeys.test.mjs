import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const src = fileURLToPath(new URL('../src', import.meta.url))
const output = await build({
  stdin: { contents: `
    export { FinPointMapping } from './components/project/FinPointMapping';
    export { boardKeyOptions } from './lib/finSettings';
    export { mappingKeys, mappingCsv, importMappingCsv } from './lib/finMappingCatalog';
  `, resolveDir: src, loader: 'ts' },
  alias: { '@': src }, bundle: true, format: 'cjs', platform: 'node', jsx: 'automatic',
  external: ['react', 'react/jsx-runtime'], write: false, logLevel: 'silent',
})
const module = { exports: {} }
vm.runInNewContext(output.outputFiles[0].text, { module, exports: module.exports, require: createRequire(import.meta.url) }, { filename: path.join(src, 'mapping-test.cjs') })
const { FinPointMapping, boardKeyOptions, mappingKeys, mappingCsv, importMappingCsv } = module.exports
const meterKey = 'PMU04_MCC_02_his'
const otherMeterKey = 'PMU11_EDB_GF01_his'
const schema = {
  standardProfile: 'marsaAlArab', standardProject: 'marsaAlArab', standardProjectId: 'marsa-id',
  finLivePoints: ['mcc1', 'marsa_custom_live'], finEndpoints: [meterKey, otherMeterKey],
}
const html = props => renderToStaticMarkup(createElement(FinPointMapping, { block: 'history', onChange() {}, ...props }))

test('other projects get shared defaults without Marsa board or meter history rows', () => {
  const keys = boardKeyOptions('adnoc-id', 'adnocWarsan', {}, schema)
  assert.ok(keys.history.includes('Hourly_Energy_Consumption_his'))
  assert.ok(!keys.live.includes('mcc1'))
  assert.ok(!keys.live.includes('marsa_custom_live'))
  assert.ok(!keys.history.includes('Hourly_EC_MCC1_his'))
  assert.ok(!keys.history.includes(meterKey))
  assert.doesNotMatch(html({}), /Marsa Al Arab boards|PMU04_MCC_02_his|PMU11_EDB_GF01_his/)
  assert.doesNotMatch(mappingCsv(undefined, undefined, []), /PMU04_MCC_02_his|Hourly_EC_MCC1_his/)
})

test('verified Marsa retains its board and meter schema keys in the editor and CSV', () => {
  const keys = boardKeyOptions('marsa-id', 'marsaAlArab', {}, schema)
  assert.equal(keys.standard, true)
  assert.ok(keys.live.includes('mcc1'))
  assert.ok(keys.history.includes(meterKey))
  assert.ok(keys.history.includes('Hourly_EC_MCC1_his'))
  assert.match(html({ suggestedKeys: schema.finEndpoints }), /PMU04_MCC_02_his/)
  assert.match(mappingCsv(undefined, undefined, [], { history: schema.finEndpoints }), /PMU04_MCC_02_his/)
})

test('a matching FIN name on another project does not enable Marsa defaults', () => {
  const keys = boardKeyOptions('another-marsa-id', 'marsaAlArab', {}, schema)
  assert.equal(keys.standard, false)
  assert.equal(keys.unverifiedStandard, true)
  assert.ok(!keys.live.includes('mcc1'))
  assert.ok(!keys.history.includes(meterKey))
})

test('saved custom mappings remain available without adding other sites keys', () => {
  const own = { [meterKey]: '/saved-history', Hourly_EC_MCC1_his: '/saved-board-history', warsan_meter_his: '/warsan-history' }
  const keys = boardKeyOptions('adnoc-id', 'adnocWarsan', { history: own }, schema)
  for (const key of Object.keys(own)) assert.ok(keys.history.includes(key))
  assert.ok(!keys.history.includes(otherMeterKey))
  const rendered = html({ value: own })
  assert.match(rendered, /PMU04_MCC_02_his/)
  assert.doesNotMatch(rendered, /PMU11_EDB_GF01_his/)
  const csv = mappingCsv(undefined, own, [])
  assert.doesNotMatch(csv, /PMU11_EDB_GF01_his/)
  assert.deepEqual(JSON.parse(JSON.stringify(importMappingCsv(csv, []).history)), own)
})

test('switching projects returns to shared keys without carrying Marsa schema rows', () => {
  assert.ok(mappingKeys('history', undefined, schema.finEndpoints).includes(meterKey))
  assert.ok(!mappingKeys('history', undefined).includes(meterKey))
})
