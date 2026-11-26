import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const compiled = await build({
  entryPoints: [fileURLToPath(new URL('../src/lib/finMappingCatalog.ts', import.meta.url))],
  bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'silent',
})
const { catalogFor, catalogEntry, pointViews, rankPoints, mappingCsv, importMappingCsv } =
  await import('data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text).toString('base64'))

const WASTE_RISK = 'Energy Waste & Risk'

test('Energy offers value, status, waste and cost mappings for power factor and load imbalance', () => {
  const fields = [
    ['load_factor', 'Load_Factor', '%', 'Number'],
    ['kpi_load_factor', 'KPI_LOAD_FACTOR', '', 'Str'],
    ['power_factor', 'Power_Factor', '', 'Number'],
    ['kpi_power_factor', 'KPI_PF', '', 'Str'],
    ['energy_loss_pf', 'ENERGY_LOSS_PF', 'kWh', 'Number', WASTE_RISK],
    ['cost_impact_pf', 'COST_IMP_PF', '', 'Number', WASTE_RISK],
    ['load_imbalance', 'Load_Imbalance', '%', 'Number'],
    ['kpi_load_imbalance', 'KPI_LOAD_IMBALANCE', '', 'Str'],
    ['energy_loss_imbalance', 'ENERGY_LOSS_IMBALANCE', 'kWh', 'Number', WASTE_RISK],
    ['cost_impact_imbalance', 'COST_IMP_LOAD_IMBALANCE', '', 'Number', WASTE_RISK],
  ]
  const candidates = pointViews(fields.map(([, name, unit, kind], i) => ({
    ref: `p:{project}:r:pf${i}`, equip: 'WARSAN KPI', navName: name, unit, kind, his: false,
  })))
  const mapping = {}
  for (const [key, name, , , group = 'Energy'] of fields) {
    const entry = catalogEntry('live', key)
    assert.ok(catalogFor('live').includes(entry), `${key} is selectable`)
    assert.equal(entry.group, group, `${key} group`)
    assert.equal(entry.used, true)
    const point = rankPoints(entry, candidates, 1)[0]
    assert.equal(point?.point, name)
    mapping[key] = point.ref
  }
  const csv = mappingCsv(mapping, {}, candidates)
  assert.deepEqual(importMappingCsv(csv, candidates).live, mapping)
})

test('peak demand mappings prioritize the daily peak over board peaks and contracted demand', () => {
  const candidates = pointViews(['PEAK_DEMAND_BK', 'PEAK_DEMAND_CONTRACTED', 'PEAK_DEMAND_DAILY', 'PEAK_DEMAND_RETAIL'].map((navName, i) => ({
    ref: `p:{project}:r:peak${i}`, equip: 'WARSAN KPI', navName, unit: 'kW', kind: 'Number', his: true,
  })))
  for (const [block, key] of [['live', 'peak_demand'], ['history', 'Peak_Demand_his']]) {
    assert.equal(rankPoints(catalogEntry(block, key), candidates, 1)[0].point, 'PEAK_DEMAND_DAILY')
  }
})

test('all displayed KPI status mappings accept the ADNOC FIN point names', () => {
  const statusPoints = [
    ['kpi_energy_performance', 'KPI_ENERGY_PERFORMANCE_OVERALL'],
    ['kpi_energy_deviation', 'KPI_POWER_DEVIATION'],
    ['kpi_temp_deviation', 'KPI_TEMPERATURE_STABILITY_INDEX'],
    ['kpi_comfort_compliance', 'KPI_COMFORT_ENERGY_INDEX'],
    ['kpi_peak_demand', 'KPI_PEAK_DEMAND'],
    ['kpi_after_hours_ratio', 'KPI_OVERNIGHT_LOAD_DEVIATION'],
    ['kpi_hvac_epr', 'KPI_HVAC_EPR'],
    ['kpi_load_factor', 'KPI_LOAD_FACTOR'],
    ['kpi_load_imbalance', 'KPI_LOAD_IMBALANCE_INDEX'],
    ['kpi_power_factor', 'KPI_POWER_FACTOR_DEVIATION'],
  ]
  const views = pointViews(statusPoints.map(([, navName], i) => ({ ref: `p:{project}:r:status${i}`, equip: 'WARSAN KPI', navName, kind: 'Str', his: false })))
  for (const [key, point] of statusPoints) {
    const entry = catalogEntry('live', key)
    assert.ok(entry?.used)
    assert.equal(entry.kind, 'Str')
    assert.equal(rankPoints(entry, views, 1)[0]?.point, point)
  }
})
