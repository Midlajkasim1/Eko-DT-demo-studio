export const OPTIONAL_ENERGY_WASTE_KPIS = [
  {
    id: 'waste.chiller',
    key: 'chiller',
    label: 'Chiller efficiency',
    labelAr: 'كفاءة المبرد',
    unit: '%',
    readingLabel: 'Chiller efficiency loss',
    points: ['chiller_efficiency_loss', 'kpi_chiller_efficiency', 'energy_loss_chiller', 'cost_impact_chiller'],
  },
  {
    id: 'waste.filter',
    key: 'filter',
    label: 'AHU-1 filter',
    labelAr: 'فلتر AHU-1',
    unit: 'Pa',
    readingLabel: 'AHU-1 filter differential pressure',
    points: ['ahu1_filter_dp', 'kpi_ahu1_filter', 'energy_loss_ahu1_filter', 'cost_impact_ahu1_filter'],
  },
] as const

export const ENERGY_KPI_FIN_INPUTS: Readonly<Record<string, readonly string[] | undefined>> = {
  ...Object.fromEntries(OPTIONAL_ENERGY_WASTE_KPIS.map(kpi => [kpi.id, kpi.points])),
  'energy.performance': ['energy_performance', 'kpi_energy_performance'],
  'energy.overnight': ['after_hours_deviation', 'kpi_after_hours_ratio'],
  'energy.enDev': ['energy_deviation', 'kpi_energy_deviation'],
  'energy.loadFactor': ['load_factor', 'kpi_load_factor'],
  'waste.overnight': ['after_hours_deviation', 'kpi_after_hours_ratio', 'energy_loss_idle', 'cost_impact_idle'],
  'waste.epr': ['hvac_epr', 'kpi_hvac_epr', 'energy_loss_hvac', 'cost_impact_hvac'],
  'waste.pf': ['power_factor', 'kpi_power_factor', 'energy_loss_pf', 'cost_impact_pf'],
  'waste.imbalance': ['load_imbalance', 'kpi_load_imbalance', 'energy_loss_imbalance', 'cost_impact_imbalance'],
  'waste.risk': ['waste_risk_month_energy'],
  'waste.totalEnergy': ['total_waste_energy'],
  'waste.totalCost': ['total_waste_cost'],
}
