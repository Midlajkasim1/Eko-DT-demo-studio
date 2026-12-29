/* Data Centre plug-in module (registered in src/modules/registry.ts). Loaded only for a project on the Data Centre
   template, after the page archetypes and before app.js. It adds its own words, menu entry, layouts and pages, and
   puts its Overview in place of the standard one; the shared dashboard files name none of them. "addon" keeps the
   menu entry only while Dashboard Setup lists it. Sample names and figures live in demo-data.js, never here. */
(function(){
  'use strict';
  const I = window.EKO_I18N, L = window.EKO_LAYOUTS, P = window.EKO_P;
  if(!I || !I.en || !I.ar || !L || !L.nav || !P) return;

  /* The dashboard's scripts run again each time it is rebuilt (closed and reopened, a mode or template change, an applied
     preset), and each run starts from new words (en.js, ar.js), new pages (archetypes.js) and no plug-in actions. A file
     of this module that finds its own mark from the earlier run would skip itself, so the Thermal rack words, the rack
     press and the hall cards' lines were gone after the first rebuild. Module.js loads first: it clears the marks. */
  ['EKO_DC_AH', 'EKO_DC_TH', 'EKO_DC_CFD', 'EKO_DC_RO', 'EKO_DC_SER', 'EKO_DC_RP', 'EKO_DC_WI'].forEach(k => { delete window[k]; });

  Object.assign(I.en, {
    'dc.mod': 'Data Centre',
    'dc.nav.power': 'Power chain',
    'dc.nav.thermal': 'Thermal',
    'dc.th.t': 'Thermal',
    'dc.th.within': 'within the envelope',
    'dc.th.site': 'Site',
    'dc.th.chooseRow': 'Choose a row',
    'dc.th.row': 'Row {r}',
    'dc.th.legend': 'Rack temperature',
    'dc.th.legendI': 'Each rack by its top inlet sensor. Recommended 18 to 27 °C, allowable up to 32 °C (ASHRAE TC 9.9). A high alarm is raised above 27 °C, a critical alarm above 32 °C.',
    'dc.th.band.ok': '18 to 27 °C',
    'dc.th.band.high': 'above 27 °C',
    'dc.th.band.crit': 'above 32 °C',
    'dc.th.band.low': 'below 18 °C',
    'dc.th.stale': 'stale',
    'dc.th.rose': 'dot: rose more than 5 K in 15 min',
    'dc.th.hot': 'Hot spots by row',
    'dc.th.hotRow': '{hall}, Row {r}',
    'dc.th.hotRose': '{rack} · {n} rose more than 5 K in 15 min (last hour)',
    'dc.th.noHot': 'No rack above the envelope',
    'dc.th.pick': 'Pick a hall',
    'dc.th.hall': 'Hall',
    'dc.th.supply': 'Supply air',
    'dc.th.supplyV': '{v} °C · limit {l} °C · {s}',
    'dc.th.above': 'above its limit',
    'dc.th.below': 'within its limit',
    'dc.th.it': 'IT load',
    'dc.th.worst': 'Worst rack inlet',
    'dc.th.over': 'Racks above the envelope',
    'dc.th.chillers': 'Chillers running',
    'dc.th.of': '{a} of {b}',
    'dc.th.dew': 'Dew point',
    'dc.th.notMetered': 'not metered',
    'dc.pc.normal': 'Normal · Redundancy state now: {s}',
    'dc.pc.planned': 'Planned',
    'dc.pc.openRec': 'Open the record of {id}',
    'dc.pc.openMk': '{id}: {what}',
    'dc.pc.wrench': '{id}: maintenance window {wo}',
    'dc.pc.wiLost': 'What if {id} is lost (Power chain)',
    'dc.pc.title': 'Power chain',
    'dc.pc.i': 'What feeds each hall now, from the utility and the generators through the transfer switches, the UPS systems and the PDUs. Press a unit or a hall to open its card.',
    'dc.pc.col.sources': 'Sources',
    'dc.pc.col.transfer': 'Transfer',
    'dc.pc.col.ups': 'UPS',
    'dc.pc.col.pdu': 'PDU',
    'dc.pc.col.halls': 'Halls',
    'dc.pc.gens': 'Generators {r} of {n}',
    'dc.pc.gensState': 'standing by, N+{s}',
    'dc.pc.of': '{v} of {c} kW',
    'dc.pc.in': 'feed {f} · {v} kW in',
    'dc.pc.load': '{v} kW, {p}% · feed {f}',
    'dc.pc.battery': 'battery {m} min',
    'dc.pc.work': 'Planned · {wo}',
    'dc.pc.board': 'Mechanical board',
    'dc.pc.mechL': '{id}: utility and | generator (assumed) | {v} kW, sum of its | meters (assumed); | not UPS backed',
    'dc.pc.hallOne': '{v} kW · {f} feed only',
    'dc.pc.leg.on': 'Solid: energised',
    'dc.pc.leg.standby': 'Dashed: standby',
    'dc.pc.leg.off': 'Grey: de energised',
    'dc.pc.hallsT': 'Hall feeds',
    'dc.pc.hallsAll': 'Every hall on feeds A and B',
    'dc.pc.hallWin': '{hall} on {f} only, {a} to {b} ({wo})',
    'dc.pc.tab.chain': 'Power chain',
    'dc.pc.tab.single': 'Single line',
    'dc.pc.tab.events': 'Power events',
    'dc.nd.t': 'Node',
    'dc.nd.x': 'Close the node card',
    'dc.nd.none': 'No alarm on this node',
    'dc.nd.show': 'Show in model',
    'dc.nd.noObj': 'No model object',
    'dc.nd.details': 'Details',
    'dc.nd.schem': 'Open in schematic',
    'dc.nd.gens': 'Generators',
    'dc.nd.wi': 'What if this node is out',
    'dc.nd.later': 'Not built yet',
    'dc.nd.standby': 'Standing by',
    'dc.nd.fuel': '{p}% · {l} L',
    'dc.hc.t': 'Hall',
    'dc.hc.x': 'Close the hall card',
    'dc.hc.two': 'Feeds A and B available',
    'dc.hc.one': 'Feed {f} only',
    'dc.hc.load': '{v} of {c} kW · Hottest rack inlet {t} °C, band 18 to 27',
    'dc.hc.thermal': 'Open in Thermal',
    'dc.hc.plan': 'Show on plan',
    'dc.hc.trace': 'Trace a rack here',
    'dc.pc.leg.a': 'Path A',
    'dc.pc.leg.b': 'Path B',
    'dc.z.fit': 'Fit',
    'dc.z.out': 'Zoom out',
    'dc.z.in': 'Zoom in',
    'dc.z.reset': 'Reset to fit',
    'dc.tr.l': 'Trace a rack',
    'dc.tr.room': 'Room',
    'dc.tr.row': 'Row',
    'dc.tr.rack': 'Rack',
    'dc.tr.chip': 'Trace',
    'dc.tr.t': 'Rack feed trace',
    'dc.tr.where': '{hall}, Row {r}',
    'dc.tr.i': 'Per the model and the breaker states now. EKO does not see the server\'s dual cording or the load split inside the rack. Each rack is served by the PDU of its room and feed; there is no circuit per rack.',
    'dc.tr.clear': 'Clear trace',
    'dc.tr.openRack': 'Open rack',
    'dc.tr.both': 'Both paths available',
    'dc.tr.single': 'One path only ({f} open: {w})',
    'dc.tr.none': 'No path ({w})',
    'dc.tr.win': 'maintenance window',
    'dc.tr.out': 'out of service',
    'dc.tr.path': 'Path {f}',
    'dc.tr.ok': 'available',
    'dc.tr.broken': 'broken',
    'dc.tr.planned': 'isolated (planned, {wo})',
    'dc.tr.genbus': 'Generator bus',
    'dc.tr.strip': 'strip {f}',
    'dc.tr.onUtil': 'on utility · {v} kW',
    'dc.tr.closed': 'closed · {v} kW · {p}%',
    'dc.tr.closedKw': 'closed · {v} kW',
    'dc.tr.standby': 'standby',
    'dc.tr.open': 'open',
    'dc.tr.winT': '{f} feed isolated {a} to {b} ({wo})',
    'dc.sl.t': 'Simplified single line; ratings assumed',
    'dc.sl.i': 'An assumed single line: on a live site it is drawn from the site\'s own single line. The MV figure is the sum of the LV boards; the MV side is not metered and transformer losses are not included. Breaker and switch positions are assumed; on a site they come from the EPMS. One generator bus is drawn.',
    'dc.sl.mv': '{v} kW, sum of LV boards (MV not metered)',
    'dc.sl.mvBus': '{kv} kV bus',
    'dc.sl.tx': '{id} {kv} kV / {v} V',
    'dc.sl.txR': 'rating not given',
    'dc.sl.lv': 'Main LV board, {v} V',
    'dc.sl.genBus': 'Generator bus',
    'dc.sl.inferred': 'inferred from {a}',
    'dc.sl.standby': 'standing by',
    'dc.sl.board': '{v} kW, mechanical board meters',
    'dc.sl.boardKw': '{v} kW',
    'dc.sl.pdu': '{v} kW, {p}%',
    'dc.sl.closed': 'closed',
    'dc.sl.open': 'open',
    'dc.sl.lg.ass': 'Italic, A: assumed (no site drawing for this site)',
    'dc.sl.lg.read': 'position read from the site',
    'dc.sl.lg.st': 'States (read every {n} s):',
    'dc.sl.lg.inf': 'dashed: inferred from another point',
    'dc.sl.lg.hatch': 'hatched: not monitored, {n} devices, no position shown',
    'dc.sl.lg.dot': 'dot: feeders join; gap: they cross',
    'dc.sl.lg.rbi': 'R rectifier, B battery, I inverter; thin lines: static and maintenance bypass',
    'dc.sl.lg.tx': 'two circles: transformer',
    'dc.ev.t': 'Power events',
    'dc.ev.i': 'Device events of the last 24 hours on the power chain, rebuilt from the device logs (the UPS card, the transfer switch controller and the generator controller, on the site\'s time source). FIN records their arrival; EKO reads FIN every 60 s.',
    'dc.ev.n1': '1 event in the last 24 hours',
    'dc.ev.n': '{n} events in the last 24 hours',
    'dc.ev.none': 'No power event in the last 24 hours',
    'dc.ev.row': 'Utility lost at {a} for {d}; generators carried the site {f} to {to}; no PDU alarm recorded',
    'dc.ev.open': 'Open the ladder',
    'dc.ev.close': 'Close the ladder',
    'dc.ev.title': 'Reconstructed from the device event logs; EKO read it within its poll. Not observed live.',
    'dc.ev.titleI': 'The device time is the event time, where the controllers keep logs with synchronised clocks. FIN records the change with its own time stamp; EKO reads within its poll.',
    'dc.ev.showed': 'What EKO showed at the time',
    'dc.ev.group': 'At {t} EKO showed steps {a} to {b} at once: their order within the minute comes from the device logs.',
    'dc.ev.c.n': 'Step',
    'dc.ev.c.ev': 'Event',
    'dc.ev.c.dev': 'Device time',
    'dc.ev.c.fin': 'FIN arrival',
    'dc.ev.c.eko': 'EKO read',
    'dc.ev.c.by': 'Logged by',
    'dc.ev.c.paths': 'Path A · Path B · Mechanical',
    'dc.ev.by.ats': 'Transfer switch controller',
    'dc.ev.by.ups': 'UPS card',
    'dc.ev.by.gen': 'Generator controller',
    'dc.ev.p.util': 'Utility',
    'dc.ev.p.batt': 'Battery',
    'dc.ev.p.genBatt': 'Generator, UPS on battery',
    'dc.ev.p.gen': 'Generator',
    'dc.ev.p.none': 'No supply',
    'dc.ev.foot': 'Energy by source and the generator run',
    'dc.ev.footI': 'The generators carried the site from {f} to {to} ({m} min), about {g} kWh. The UPS batteries carried the IT load for {s} s before the transfer, about {b} kWh. Modelled from the loads at this minute, not metered for the event.',
    'dc.ev.dur': '{m} min {s} s',
    'dc.ev.seePq': 'See power quality',
    'dc.ev.seePqTip': 'The power quality meters\' view of {t}',
    'dc.nav.pq': 'Power quality',
    'dc.nav.schem': 'Schematic',
    'dc.nav.eqschem': 'Equipment schematic',
    'dc.nav.sld': 'Single line diagram',
    'dc.nav.model3d': '3D model',
    'dc.nav.triage': 'Alarm Center',
    'dc.nav.capacity': 'Capacity',
    'dc.nav.cdu': 'Liquid cooling (CDU)',
    'dc.th.back': 'Back to {p}',
    'dc.nav.gens': 'Generators',
    'dc.nav.eff': 'Efficiency',
    'dc.nav.rc': 'Rack changes (DCIM)',
    'dc.nav.health': 'Data health',
    'dc.nav.corr': 'Correlation',
    'dc.nav.points': 'Points used',
    'dc.nav.kpi': 'KPIs',
    'dc.nav.cfd': 'CFD',
    'dc.gen.range': '{a} to {b}',
    'dc.gen.banner': '{r} of {n} generators standing by; first set dry {h} h',
    'dc.gen.av': 'Available',
    'dc.gen.avSub': 'N+{x}, not out of service: {need} carry the design load ({d} kW, assumed), {x} spare',
    'dc.gen.dry': 'First set dry',
    'dc.gen.drySub': '{a} first; tanks and load assumed',
    'dc.gen.next': 'Next monthly test',
    'dc.gen.bank': 'Oldest load bank test',
    'dc.gen.daysAgoU': 'days ago',
    'dc.gen.daysAgo': '{n} days ago',
    'dc.gen.inH': 'in {h} h',
    'dc.gen.overdue': 'overdue',
    'dc.gen.h': '{v} h',
    'dc.gen.l': '{v} L',
    'dc.gen.min': '{v} min',
    'dc.gen.tab.all': 'All {n} generators',
    'dc.gen.tab.run': 'During the {t} outage',
    'dc.gen.tab.tests': 'Monthly tests',
    'dc.gen.standby': 'Standing by',
    'dc.gen.lastTest': 'Last test',
    'dc.gen.fuel': 'Fuel',
    'dc.gen.run': 'Run',
    'dc.gen.c.set': 'Set',
    'dc.gen.c.state': 'State',
    'dc.gen.c.fuel': 'Fuel',
    'dc.gen.c.auto': 'Autonomy',
    'dc.gen.c.runH': 'Run hours',
    'dc.gen.c.lastRun': 'Last run',
    'dc.gen.c.lastTest': 'Last monthly test',
    'dc.gen.c.due': 'Next due',
    'dc.gen.c.bank': 'Last load bank',
    'dc.gen.c.acts': 'Actions',
    'dc.gen.c.load': 'Load, % of {kw} kW continuous',
    'dc.gen.c.mins': 'Minutes',
    'dc.gen.c.minsRun': 'Minutes run',
    'dc.gen.c.litres': 'Litres',
    'dc.gen.c.against': 'Against {p} percent for {m} minutes',
    'dc.gen.pass': 'Pass',
    'dc.gen.review': 'Review',
    'dc.gen.menu': 'Actions for {a}',
    'dc.gen.show': 'Show in model',
    'dc.gen.details': 'Details',
    'dc.gen.schem': 'Open in schematic',
    'dc.gen.wi': 'What if {a} is lost (Power chain)',
    'dc.gen.lead': 'All {n} sets shared the load equally: {p}% each ({kw} kW) while they carried it, {d}; {m} min run with the cool-down; about {l} L each, {sum} L in all (modelled)',
    'dc.gen.showSets': 'Show the {n} sets',
    'dc.gen.openSeq': 'Open the {t} sequence in Power events',
    'dc.gen.finding': '{a} · {h} h below {p} percent load in {d} days · load bank run suggested',
    'dc.gen.i.av1': '{r} of {n} standing by, the design load needs {need} (configured N; {kw} kW a set, continuous at the site design ambient, assumed)',
    'dc.gen.i.av2': 'N is {need}: the design facility load ({d} kW) over one set\'s continuous rating at the site design ambient ({kw} kW, assumed), rounded up; both are assumptions in the site config, to confirm with the operator. Available: not out of service',
    'dc.gen.i.srcCtrl': 'Source: {r} controllers (Modbus TCP via the EPMS gateway) via EPMS',
    'dc.gen.i.readCtrl': 'Read: {t}; generator controllers every {s} s (assumed)',
    'dc.gen.i.dry1': '{a} runs dry first, at {h} h: its tank at its share of the present load. All {n} base tanks together hold {p} h at the present load.',
    'dc.gen.i.dry2': '({a}); usable volume, transfer and load assumed; no bulk tank modelled',
    'dc.gen.i.dry3': '{l} litres in the {n} base tanks, at the present load with all {n} sets sharing it; about {d} h at the design load, set by set (after {x} sets run dry, {y} remain, below N = {need}); base tanks only, no bulk tank in the model',
    'dc.gen.i.srcFuel': 'Source: {r} fuel level via BMS',
    'dc.gen.i.readBms': 'Read: {t}; BMS every {m} min (EKO reads FIN every {s} s)',
    'dc.gen.i.rule': 'Monthly test: {m} minutes at {p} percent load or more',
    'dc.gen.i.srcTest': 'Source: test records of {r} via CAFM',
    'dc.gen.i.record': 'Record: {r}, synced {t}',
    'dc.gen.i.bank': '{a}; an annual load bank test is this site\'s practice (NFPA 110 asks for one when the monthly runs stay under {p} percent)',
    'dc.gen.i.all1': 'Last test: the monthly test\'s load, percent of the set\'s {kw} kW continuous rating (the standby nameplate is not in the site data)',
    'dc.gen.i.all2': 'The yard enclosures are standby generators: an assumption from the model. Autonomy per set: its tank at its share of the present load.',
    'dc.gen.i.all3': 'Generator controllers via EPMS (Modbus TCP) into FIN every {s} s (assumed); fuel level via the BMS every {m} min; tests from CAFM (demo feeds).',
    'dc.gen.i.run1': '{n} sets ran {f} to {t} ({m} min); {p}% of the {kw} kW continuous rating a set ({e} kW, shared equally); fuel used {l} L at {b} L per kWh; run hours up {h} h',
    'dc.gen.i.run2': 'The burn is the energy the generators carried at the configuration\'s litres per kWh; the cool down at no load is not counted (the configuration has no idle burn). The present fuel is the level before the event less that burn.',
    'dc.gen.i.run3': '{a} ran this event at {p}% of its {kw} kW continuous rating, above {min} percent; its monthly tests ran at {low}%, under the {min} percent of NFPA 110 8.4.2',
    'dc.gen.i.run4': 'NFPA 110 8.4.2: monthly, {m} minutes at not less than {min} percent of the standby nameplate kW (or the manufacturer\'s minimum exhaust temperature). The site\'s own standard governs. The percentages here are of each set\'s {kw} kW continuous rating: the standby nameplate is not in the site data, so the {min} percent line is read against the continuous rating (assumed). Each set\'s share of the load in this event is the site load shared equally by the sets running (the engine has no load sharing of its own).',
    'dc.gen.i.run5': 'The {t} run does not replace a monthly test: it was {m} minutes under load.',
    'dc.gen.i.srcRun': 'Source: {r} controllers via EPMS',
    'dc.gen.i.recRun': 'Record: the {t} event, synced {s}',
    'dc.gen.i.lead1': 'Fuel modelled: {b} L per kWh times {e} kW for the {d} the sets carried the load; the unloaded running before and after is not counted. No fuel meter in the model.',
    'dc.gen.i.srcLead': 'Source: derived from {r} controllers, the run record and the litres per kWh basis (EPMS)',
    'dc.gen.i.tests1': 'Each set\'s last monthly test against NFPA 110 8.4.2: {p} percent of nameplate for {m} minutes. The site\'s standard governs.',
    'dc.gen.i.tests2': 'Review means the record falls short of that line; the remedy in 8.4.2.3 is the annual supplemental load test.',
    'dc.gen.i.low1': '{a} ran {h} hours below {p} percent load in the last {d} days (its monthly tests). Low load running is associated with wet stacking (manufacturer guidance); a load bank run is the usual practice.',
    'dc.gen.i.low2': 'Advice only; the test plan stays with the operator.',
    'dc.tg.t': 'Alarms raised after an upstream trip, same hall',
    'dc.tg.i': 'Every active alarm on the site. Grouped puts the alarms raised after an upstream trip, in the same hall, under that trip; the others are listed on their own. Order: priority, then the time raised, oldest first. A press on a row selects its equipment and shows it in the model; Details is in the row\'s menu.',
    'dc.tg.left': 'Alarm Center',
    'dc.tg.leftI': 'EKO groups and ranks the alarms the site systems raise. A filter narrows the list; it does not change the counts. An acknowledgement here is recorded in EKO; the BMS, EPMS and DCIM keep their own.',
    'dc.tg.fSev': 'Priority',
    'dc.tg.fHall': 'Hall',
    'dc.tg.fAck': 'Acknowledged in EKO',
    'dc.tg.all': 'All',
    'dc.tg.unack': 'Not acknowledged in EKO',
    'dc.tg.acked': 'Acknowledged in EKO',
    'dc.tg.crit': 'Critical',
    'dc.tg.high': 'High',
    'dc.tg.med': 'Medium',
    'dc.tg.cActive': 'active',
    'dc.tg.cUnack': 'not acknowledged in EKO',
    'dc.tg.cCrit': 'critical',
    'dc.tg.cHigh': 'high',
    'dc.tg.cMed': 'medium',
    'dc.tg.view': 'List view',
    'dc.tg.grouped': 'Grouped',
    'dc.tg.flat': 'All alarms',
    'dc.tg.sent': '{n} alarms in {hall} raised after this {type}\'s trip · {u} not acknowledged in EKO',
    'dc.tg.sentAll': '{n} alarms in {hall} raised after this {type}\'s trip · all acknowledged in EKO',
    'dc.tg.sent1': '1 alarm in {hall} raised after this {type}\'s trip',
    'dc.tg.showAll': 'Show all',
    'dc.tg.showFew': 'Show fewer',
    'dc.tg.other': 'Show the other {n} · {list}',
    'dc.tg.hideOther': 'Hide the other {n}',
    'dc.tg.racks': '{n} racks in row {r}',
    'dc.tg.racks1': '1 rack in row {r}',
    'dc.tg.and': ' and ',
    'dc.tg.one': 'the {type} {a} ({t})',
    'dc.tg.alone': 'Not linked to a trip · {n}',
    'dc.tg.active': 'Active {d}, not acknowledged in EKO',
    'dc.tg.activeAck': 'Active {d}, acknowledged in EKO {t}',
    'dc.tg.min': '{m} min',
    'dc.tg.hour': '{h} h {m} min',
    'dc.tg.day': '{d} d {h} h',
    'dc.tg.tripped': 'Tripped',
    'dc.tg.stopped': 'Stopped',
    'dc.tg.nodata': 'No data since {t}',
    'dc.tg.pri': 'P{p} · {w}',
    'dc.tg.wo.prog': 'In progress',
    'dc.tg.wo.asgn': 'Assigned',
    'dc.tg.wo.pend': 'Pending',
    'dc.tg.wo.req': 'Requested',
    'dc.tg.wo.acc': 'Accepted',
    'dc.tg.wo.done': 'Closed',
    'dc.tg.menu': 'Actions for {a}',
    'dc.tg.show': 'Show in model',
    'dc.tg.details': 'Details',
    'dc.tg.ack': 'Acknowledge in EKO',
    'dc.tg.ackN': 'Acknowledged in EKO ({n})',
    'dc.tg.ackConfirm': 'Press again to acknowledge {n}',
    'dc.tg.openWo': 'Open {w}',
    'dc.tg.none': 'No active alarms',
    'dc.tg.noMatch': 'No alarm matches these filters',
    'dc.inv.go': 'Investigate',
    'dc.inv.goTip': 'Step by step from the worst rack after this trip',
    'dc.inv.goSub': 'starts at the warmest: {a}',
    'dc.inv.t': 'Investigation',
    'dc.inv.after': 'Investigation · after the {a} trip, {t}',
    'dc.inv.end': 'End investigation',
    'dc.inv.back': 'Back',
    'dc.inv.next': 'Next: {s}',
    'dc.inv.line': 'row {r}, {hall}',
    'dc.inv.raisedL': 'raised {t}',
    'dc.inv.tileIn': 'top inlet, limit {l}',
    'dc.inv.tileAct': 'active, raised {t}',
    'dc.inv.tileGrp': 'alarms after the trip',
    'dc.inv.tileGrp1': 'alarm after the trip',
    'dc.inv.orient': 'Opened from the {a} trip: the warmest of its {n} alarms.',
    'dc.inv.record': 'The alarm record',
    'dc.inv.cRaised': 'Raised',
    'dc.inv.cAck': 'Acknowledged in EKO',
    'dc.inv.cWo': 'Work order',
    'dc.inv.cNorm': 'Back to normal',
    'dc.inv.cClosed': 'Closed',
    'dc.inv.notYet': 'not yet',
    'dc.inv.pcT': 'Possible chain',
    'dc.inv.pcS': 'from the dependency map',
    'dc.inv.pcRow': 'Row {r}',
    'dc.inv.pcRacks': '{n} racks above {l} °C',
    'dc.inv.pcRacks1': '1 rack above {l} °C',
    'dc.inv.trT': 'Top inlet, last hour',
    'dc.inv.trS': 'DCIM, every {p} s',
    'dc.inv.trAria': 'Top inlet of {r} over the last hour, read every {p} s: {a} °C an hour ago, {b} °C now',
    'dc.inv.trAlw': 'allowable {v}',
    'dc.inv.trRec': 'recommended {v}',
    'dc.inv.trTrip': 'trip {t}',
    'dc.inv.trRaised': 'raised {t}',
    'dc.inv.steps': 'Steps',
    'dc.inv.n1': 'Alarm',
    'dc.inv.n2': 'Locate',
    'dc.inv.n3': 'Context',
    'dc.inv.n4': 'Evidence',
    'dc.inv.n5': 'Work order',
    'dc.inv.n6': 'Track and close',
    'dc.inv.lock5': 'Waits until the alarm is acknowledged in EKO',
    'dc.inv.lock6': 'After the work order',
    'dc.inv.acked': 'acknowledged in EKO {t}',
    'dc.inv.r1': '{v} °C against {l} °C, top inlet',
    'dc.inv.r2': 'Row {r}, {hall} · {n} racks in this row above {l} °C',
    'dc.inv.r2one': 'Row {r}, {hall} · 1 rack in this row above {l} °C',
    'dc.inv.val': 'Value',
    'dc.inv.valIn': '{v} °C top inlet · recommended up to {hi} °C, allowable {a} °C',
    'dc.inv.src': 'Source',
    'dc.inv.srcRack': 'DCIM rack sensor, read every {s} s · raised after {n} readings in a row above the limit',
    'dc.inv.srcStrip': 'DCIM · rack sensors and power strips',
    'dc.inv.grp': 'Grouped under',
    'dc.inv.grpTrip': '{a}, tripped {t}',
    'dc.inv.grpRaised': '{a}, raised {t}',
    'dc.inv.ackL': 'Acknowledged in EKO',
    'dc.inv.ackNo': 'Not yet',
    'dc.inv.ackBy': '{t}, by {who}',
    'dc.inv.ackB': 'Acknowledge in EKO',
    'dc.inv.ackQ': 'Acknowledge {a} in EKO? Press again',
    'dc.inv.ackDest': 'Recorded in EKO only: who, role and when. Not passed to FIN, the BMS or the DCIM: write-back is off on this site, a site decision. Acknowledge at the source too if your procedure asks.',
    'dc.inv.ackLine': 'Records who, role and when in EKO only. Nothing goes to FIN, the BMS or the DCIM: write-back to FIN is off on this site, a site decision. EKO writes nothing to the plant.',
    'dc.inv.cancel': 'Cancel',
    'dc.inv.shows': 'Shows',
    'dc.inv.sh3d': '3D · rack',
    'dc.inv.seen': 'The model shows {a}.',
    'dc.inv.priI1': 'Inlet: the air entering the front of the rack, the air the equipment draws in.',
    'dc.inv.priI2': 'Site rule: above {hi} °C is High ({ph}), above {a} °C is Critical ({pc}).',
    'dc.inv.priI3': '{hi} °C is the upper end of the ASHRAE recommended range ({lo} to {hi} °C); {a} °C is the upper end of the ASHRAE class A1 allowable range.',
    'dc.inv.priI4': 'Priority comes from the source system\'s priority ({p0} to {p1}), mapped to EKO severity by the site\'s priority map.',
    'dc.inv.srcI1': 'The DCIM reads this rack\'s sensor every {s} s.',
    'dc.inv.srcI2': 'On-delay: the alarm is raised only after {n} readings in a row above the limit, so a single spike does not raise it. A standard alarm design practice against chattering alarms.',
    'dc.inv.srcI3': 'This alarm is about the rack. The {k} trip is a separate alarm from the {src}. EKO links them in the possible chain.',
    'dc.inv.srcI3a': 'This alarm is about the rack.',
    'dc.inv.r3': 'After {a} tripped at {t} · possible chain from the dependency map',
    'dc.inv.r3none': 'No upstream trip is recorded for this alarm',
    'dc.inv.path': 'Path: {p}',
    'dc.inv.noDraw': 'The cooling drawing is not built yet.',
    'dc.inv.what': 'What happened',
    'dc.wh.tip.a': 'What happened around {a}',
    'dc.wh.tip.t': 'What happened around {t}',
    'dc.wh.close': 'Close',
    'dc.wh.trends': 'Open trends',
    'dc.wh.replay': 'Replay this window',
    'dc.wh.csv': 'Export CSV',
    'dc.wh.print': 'Printable page',
    'dc.wh.printTitle': 'What happened: evidence based reconstruction',
    'dc.wh.csvHead': 'id,time,event,asset,source,kind,time quality,uncertainty s,person,on this path,value,limit',
    'dc.wh.q': 'Question as understood:',
    'dc.wh.qA': 'Events around {x}',
    'dc.wh.qW': 'Events in the chart window',
    'dc.wh.sum': 'Summary',
    'dc.wh.win': 'Window {f} to {t}',
    'dc.wh.winA': 'default: from the last reading inside limits, {f}, to 15 min after the last related event',
    'dc.wh.winT': 'default: 15 min each side of {t}, to the end of the recorded sequence',
    'dc.wh.winS': 'nothing new today on this asset or a chain through it: the last 30 minutes',
    'dc.wh.winW': "the chart's window: {a} to {b}",
    'dc.wh.winU': 'set in 5 min steps; Default restores the default window',
    'dc.wh.less': '5 min less',
    'dc.wh.more': '5 min more',
    'dc.wh.lessTip': 'The window 5 minutes shorter at each end',
    'dc.wh.moreTip': 'The window 5 minutes longer at each end',
    'dc.wh.default': 'Default',
    'dc.wh.tab.tl': 'Timeline',
    'dc.wh.tab.ch': 'Possible chain',
    'dc.wh.tab.un': 'Not known',
    'dc.wh.tab.sp': 'Same path',
    'dc.wh.dup': 'The events are the table on the left; rows in this answer are marked.',
    'dc.wh.legClose': 'too close to order',
    'dc.wh.legCloseTip': 'The gap between the two rows is smaller than their two time uncertainties, so their order cannot be set',
    'dc.wh.legSame': 'same second (1 s device clocks)',
    'dc.wh.brClose': 'too close to order: {g} apart, uncertainty {u}',
    'dc.wh.s': '{s} s',
    'dc.wh.m': '{m} min',
    'dc.wh.ms': '{m} min {s} s',
    'dc.wh.person': 'person',
    'dc.wh.plusAlarm': '+ alarm',
    'dc.wh.anchor': 'anchor, before the narrowed window',
    'dc.wh.showAll': 'Show all {n}',
    'dc.wh.showFew': 'Show the first 10',
    'dc.wh.off1': '1 other event in this window, not on this asset\'s path',
    'dc.wh.offN': '{n} other events in this window, not on this asset\'s path',
    'dc.wh.noOnPath': 'No event in this window on {a} or a chain through it.',
    'dc.wh.noEvents': 'No new events from {f} to {t} in {l}.',
    'dc.wh.stand': 'Standing in this window',
    'dc.wh.onPath': 'on this path',
    'dc.wh.notPath': 'not on this path',
    'dc.wh.by': 'Written by: fixed template from the records',
    'dc.wh.back': 'Back to answer',
    'dc.wh.backX': 'Remove Back to answer',
    'dc.wh.cnt': '{n} events from {f} to {t} in {l}',
    'dc.wh.cnt1': '1 event from {f} to {t} in {l}',
    'dc.wh.cntBr': '{n} brackets',
    'dc.wh.cntBr1': '1 bracket',
    'dc.wh.cntCh': '1 possible chain',
    'dc.wh.cntCh0': 'no chain found',
    'dc.wh.fig.trip': 'Chiller tripped',
    'dc.wh.fig.first': 'First rack above {l} °C',
    'dc.wh.fig.n': 'Racks above {l} °C',
    'dc.wh.fig.util': 'Utility lost',
    'dc.wh.fig.batt': 'On battery',
    'dc.wh.fig.gen': 'On generators',
    'dc.wh.fig.ev': 'Events in the window',
    'dc.wh.fig.ev1': 'Event in the window',
    'dc.wh.fig.ch': 'Possible chains',
    'dc.wh.fig.st': 'Standing items',
    'dc.wh.ev.raised': 'Alarm raised: {x}',
    'dc.wh.ev.cleared': 'Alarm cleared: {x}',
    'dc.wh.ev.ack': 'Acknowledged by {w}',
    'dc.wh.ev.shift': 'the shift engineer',
    'dc.wh.ev.woOpen': 'Work order {w} opened',
    'dc.wh.ev.woDone': 'Work order {w} closed',
    'dc.wh.ev.winStart': 'Maintenance window start, {f} feed ({w})',
    'dc.wh.ev.pduState': 'PDU state: on to maintenance window',
    'dc.wh.ev.cross': 'Inlet above {l} °C ({v} °C)',
    'dc.wh.ev.crossR': 'Inlet above {l} °C ({v} to {w} °C)',
    'dc.wh.ev.lost': 'Utility supply lost (undervoltage)',
    'dc.wh.ev.onBattery': 'UPS on battery',
    'dc.wh.ev.startSignal': 'Engine start signal from the transfer switches',
    'dc.wh.ev.genReady': 'Generator bus ready (the leading sets on the bus)',
    'dc.wh.ev.transfer': 'Transfer to the generators',
    'dc.wh.ev.stable': 'Generators accepted the load (from the transfer switch state)',
    'dc.wh.ev.upsMains': 'UPS back on input',
    'dc.wh.ev.utilBack': 'Utility supply back',
    'dc.wh.ev.retransfer': 'Retransfer to the utility',
    'dc.wh.ev.stopped': 'Generators stopped after cool down',
    'dc.wh.kind.raised': 'alarm raised',
    'dc.wh.kind.cleared': 'alarm cleared',
    'dc.wh.kind.ack': 'acknowledged',
    'dc.wh.kind.woOpen': 'work order opened',
    'dc.wh.kind.woDone': 'work order closed',
    'dc.wh.kind.state': 'state change',
    'dc.wh.kind.cross': 'threshold crossing',
    'dc.wh.q.dev': 'device time, 1 s',
    'dc.wh.q.trend': 'transfer switch state, derived',
    'dc.wh.q.min': 'minute history, up to 60 s late',
    'dc.wh.q.bms': 'alarm by event notification, up to {n} s',
    'dc.wh.q.epms': 'alarm by event notification, up to {n} s',
    'dc.wh.q.dcim': 'read time, up to {n} s late',
    'dc.wh.q.cmms': 'entered by a person, 5 min',
    'dc.wh.q.ack': 'server time, 1 s',
    'dc.wh.qs.dev': 'device, 1 s',
    'dc.wh.qs.trend': 'switch state, derived',
    'dc.wh.qs.min': 'minute history',
    'dc.wh.qs.bms': 'alarm, {n} s',
    'dc.wh.qs.epms': 'alarm, {n} s',
    'dc.wh.qs.dcim': 'read, {n} s',
    'dc.wh.qs.cmms': 'entered, 5 min',
    'dc.wh.qs.ack': 'server, 1 s',
    'dc.wh.sx.trip': '{a} tripped {t}',
    'dc.wh.sx.ack': 'acknowledged {t}',
    'dc.wh.sx.wo': '{w} opened {t}',
    'dc.wh.sx.row': 'row {r} of {h}',
    'dc.wh.sx.cross': '{n} racks in {r} crossed {l} °C from {f} to {t}',
    'dc.wh.sx.cross1': '1 rack in {r} crossed {l} °C at {f}',
    'dc.wh.sx.rkAl': 'rack alarms {f} to {t}',
    'dc.wh.sx.rkAl1': 'rack alarm {f}',
    'dc.wh.sx.sa': 'supply air alarm {a} {t}',
    'dc.wh.sx.lost': 'Utility lost {t} for {d}',
    'dc.wh.sx.batt': 'UPS on battery {d}',
    'dc.wh.sx.gens': 'generators carried the load {f} to {t}',
    'dc.wh.sx.back': 'retransfer {r}, generators stopped {s}',
    'dc.wh.sx.old': '{a}: alarm standing since {t}{k}; no new events today on its path.',
    'dc.wh.sx.oldAck': ', acknowledged {t}',
    'dc.wh.sx.first': '{n} events from {f} to {t} in {l}; the earliest recorded is {e}, {a} at {at}.',
    'dc.wh.sx.first1': '1 event from {f} to {t} in {l}: {e}, {a} at {at}.',
    'dc.wh.st.win': '{a}: in its maintenance window {f} to {t} ({w}), {h} on one feed',
    'dc.wh.st.al': '{a}: alarm standing since {t}',
    'dc.wh.st.trip': '{a}: tripped since {t}',
    'dc.wh.st.deg': '{a}: {x} since {t}',
    'dc.wh.st.stale': '{a}: no data since {t} (top inlet sensor)',
    'dc.wh.st.shelf': '{a}: alarm raised {t}; shelved until {u}',
    'dc.wh.st.row': '{r}: {n} rack alarms standing, raised {f} to {t}',
    'dc.wh.st.wo': '{w} open on {a} since {t}',
    'dc.wh.cntChN': '{n} possible chains',
    'dc.wh.and': '{a} and {b}',
    'dc.wh.inferred': '{n} (inferred from {l})',
    'dc.wh.ch.label': 'A sequence from the dependency map and the event times, not a finding of cause.',
    'dc.wh.ch.head': '{a}: {e} at {t}, earliest recorded',
    'dc.wh.ch.head2': '{a}: {e} at {t}, first in this chain',
    'dc.wh.ch.level': 'Evidence level: {x}',
    'dc.wh.ch.agree': 'timing and declared links agree',
    'dc.wh.ch.assumed': 'timing agrees, links assumed',
    'dc.wh.ch.unclear': 'timing unclear',
    'dc.wh.ch.f': 'followed by',
    'dc.wh.ch.q': 'in the same second',
    'dc.wh.ch.s': 'on the same path',
    'dc.wh.ch.c': 'too close to order with the earliest recorded',
    'dc.wh.ch.to': '{a} to {b}',
    'dc.wh.ch.cross': 'Inlet above {l} °C',
    'dc.wh.ch.resp': 'response, {f} to {t}: {e} (the standby source, started on the transfer switches\' signal; that control link is not in the map)',
    'dc.wh.ch.sibNone': '{l}, on the same loop (assumed), show no inlet crossing in this window.',
    'dc.wh.ch.sibSome': '{h}, on the same loop (assumed): {n} racks with an inlet crossing in this window.',
    'dc.wh.ch.path': '{a} is upstream of {b}',
    'dc.wh.ch.dis': 'Would not hold if: {x}',
    'dc.wh.ch.disCool': 'an event in {h} before {t} (checked from {f}); the chilled water loop half cannot be tested here: no pump or valve points are connected',
    'dc.wh.ch.disPower': 'an event on {l} before {t} in the device logs',
    'dc.wh.ch.disInf': '({n} has no record of its own: inferred from {l})',
    'dc.wh.ch.links': 'Timing per link',
    'dc.wh.ch.assumedN': '{n} of {m} links assumed',
    'dc.wh.ch.evidence': 'Evidence',
    'dc.wh.ch.none': 'No chain: no upstream change on this path inside the window.',
    'dc.wh.ch.stand': 'No chain through {a} in this window.',
    'dc.wh.ch.before': 'No chain inside this window: {a} tripped at {t}, before it; the chain from it starts outside the window.',
    'dc.wh.ch.stale': 'No chain: {s} is stale in this window, so no time order can be set on its path.',
    'dc.wh.ch.ruled': 'Not shown: a chain from {a} ({e} at {t}); {b} at {tb} comes before it on its own path, its "would not hold if" condition.',
    'dc.wh.sh.tripped': 'tripped',
    'dc.wh.sh.air': 'supply air alarm',
    'dc.wh.sh.inlet': 'inlet alarm',
    'dc.wh.lk.n2': 'ordered on {o} of {m} links',
    'dc.wh.lk.nSame': '{n} in the same second (1 s device clocks)',
    'dc.wh.lk.nClose': '{n} too close to order',
    'dc.wh.lk.nNone': '{n} with no event at one end',
    'dc.wh.lk.n0': 'no link has events at both ends ({n} of {m} with no event at one end)',
    'dc.wh.lk.e2e': 'End to end: {a} {ta} to {b} {tb}, {g} apart, {s} ({u})',
    'dc.wh.lk.ordW': 'ordered',
    'dc.wh.lk.sameW': 'same second',
    'dc.wh.lk.closeW': 'too close to order',
    'dc.wh.lk.devU': '1 s device clocks',
    'dc.wh.lk.unc': 'uncertainty {u}',
    'dc.wh.lk.assumed': 'link assumed',
    'dc.wh.lk.both': 'node and link assumed',
    'dc.wh.lk.contents': 'its racks and supply air point',
    'dc.wh.lk.noneUp': 'no event at this end (upstream)',
    'dc.wh.lk.noneDown': 'no event at this end (downstream)',
    'dc.wh.lk.noneInf': 'no event at this end ({n}\'s records are inferred from {l})',
    'dc.wh.lk.ord': 'ordered: {a} {ta}, {b} {tb}, {g} apart ({u})',
    'dc.wh.lk.same': 'same second (1 s device clocks): {a} {ta}{v} and {b} {tb}',
    'dc.wh.lk.rev': 'the downstream end recorded first: {b} {tb}, {a} {ta}{v}',
    'dc.wh.lk.close': 'too close to order: {a} {ta} and {b} {tb}, {g} apart ({u})',
    'dc.wh.lk.via': ' (through {n})',
    'dc.wh.ung.conn': 'Not connected',
    'dc.wh.ung.assumed': 'Assumed links',
    'dc.wh.ung.timing': 'Timing',
    'dc.wh.ung.plant': 'The plant response not in the records',
    'dc.wh.ung.clocks': 'Clocks',
    'dc.wh.ung.past': 'Past states',
    'dc.wh.un.stale': '{s}: {a} no data since {t} (top inlet sensor)',
    'dc.wh.un.nc': 'Not connected on this site: {l}',
    'dc.wh.un.util': 'Why the utility was lost is outside this site\'s data',
    'dc.wh.un.cooling': 'Cooling side events during the {d} transfer are not in this demo\'s records (no chiller, pump or cooling unit record in the BMS)',
    'dc.wh.un.loop': 'The loop\'s supply temperature, differential pressure and flow are not connected',
    'dc.wh.un.amb': 'Outdoor ambient temperature is not connected',
    'dc.wh.un.src': 'Sources checked: {l}',
    'dc.wh.un.see': 'The map cannot see: a manual action nobody recorded, an IT event, anything upstream of the utility incomer {u}',
    'dc.wh.un.ctrl': 'Control links are not in the map: set points, sequences, the transfer switches\' engine start signal, interlocks',
    'dc.wh.un.assumedOn': 'Assumed links on this path: {l}',
    'dc.wh.un.assumedNone': 'No assumed link on this path',
    'dc.wh.un.brk': 'Breaker positions: {x}; {a}\'s position is assumed',
    'dc.wh.un.map': 'Map dated {d} ({n} days before the clock), not checked on site; {a} of {m} links assumed',
    'dc.wh.un.fresh': 'Every source checked reported in this window (BMS alarms by event notification and trends every {bt} s, EPMS by event notification, DCIM every {d} s; the CAFM sends records when a person enters them)',
    'dc.wh.un.qual': 'Time quality per source: {x}',
    'dc.wh.qd.dev': 'Ladder records (transfer switches, UPS, generator controllers): device time, uncertainty {n} s (assumed)',
    'dc.wh.qd.trend': 'The ladder\'s "accepted the load" step: derived from the transfer switches\' state (a power quality meter would time the recovery; none on this site, assumed)',
    'dc.wh.qd.min': 'Threshold crossings: minute history, up to {n} s late (assumed)',
    'dc.wh.qd.bms': 'BMS alarms: BACnet alarm event notification, delivered within {n} s (assumed)',
    'dc.wh.qd.bmsT': 'BMS trend readings: every {n} s; "the last reading inside limits" is read from them (assumed)',
    'dc.wh.qd.epms': 'EPMS alarms and states: event notification from the devices, delivered within {n} s (assumed)',
    'dc.wh.qd.dcim': 'DCIM alarms: read time, up to {n} s late, the declared polling interval (assumed)',
    'dc.wh.qd.ack': 'Acknowledgements: the server\'s time at the press, uncertainty {n} s (assumed)',
    'dc.wh.qd.cmms': 'CAFM times: entered by a person, uncertainty {n} min (assumed)',
    'dc.wh.un.mech': 'The mechanical board ({a}) had no supply from {f} to {t} (inferred from {l} on the ladder); what the chillers, pumps and cooling units did then is not in the records',
    'dc.wh.un.air': 'The air side: the hall\'s cooling units are not in the map; a hall\'s supply air point stands in for them',
    'dc.wh.un.chAfter': 'After the {t} trip the records at {n} hold the plant at N+{x} ({r} running: {l}; {s} on standby: {m}); the other chillers\' loads, setpoints and start times are not in the records',
    'dc.wh.un.chFault': '{a}\'s own fault record is not connected; the BMS record gives the trip reason as: {r}',
    'dc.wh.un.chFault0': '{a}\'s own fault record is not connected',
    'dc.wh.un.clock': 'Clock synchronisation between devices: NTP or PTP is not known on this site.',
    'dc.wh.un.clock2': 'Two records of one device in different seconds are ordered{x}; records of two devices in the same second read "same second"',
    'dc.wh.un.clockX': ' (the two ordered links at {t} compare two records of the same transfer switch controller)',
    'dc.wh.un.past': 'Past states used here: {l}',
    'dc.wh.un.chBefore': '{a} available before {t}, tripped from {t} (from its alarm record)',
    'dc.wh.un.hallBoth': '{h} on both feeds at {t} (the {a} window began {w})',
    'dc.wh.un.hallOne': '{h} on the {f} feed from {w} ({a} in its window)',
    'dc.wh.sp.head': 'Reduced redundancy and open work on this path, state at {t}, not a forecast',
    'dc.wh.sp.headSite': 'Reduced redundancy and open work on site, state at {t}, not a forecast',
    'dc.wh.sp.none': 'Nothing recorded on this path at {t}; sources checked: {l}.',
    'dc.wh.pt.ch': 'Chillers: {a} of {n} available, N+{x} at {t}; {d}',
    'dc.wh.pt.wo': '{w} open ({a})',
    'dc.wh.pt.ats': '{l} on the utility since the retransfer at {t}',
    'dc.wh.pt.gens': 'Generators: {a} of {n} standing by, N+{x}',
    'dc.wh.pt.ups': '{u}: {s} of {n} battery strings, {m} min autonomy at the present load',
    'dc.wh.pt.win': '{a} in its window until {t} ({w})',
    'dc.wh.pt.room': '{h}: {f}',
    'dc.wh.pt.feeds2': 'on both feeds',
    'dc.wh.pt.feeds1': 'on the {f} feed alone',
    'dc.wh.pt.cool0': 'no cooling headroom while its thermal alarm stands (a rule, not a measured figure)',
    'dc.wh.pt.alarms': '{n} alarms',
    'dc.inv.r4': 'Top {t}, middle {m}, bottom {b} °C · outlet {o} °C · strips A {a}, B {bk} kW',
    'dc.inv.evT': 'Readings at {t}',
    'dc.inv.evSrc': 'rack record, DCIM',
    'dc.inv.evIn': 'Inlet, top · middle · bottom',
    'dc.inv.evOut': 'Outlet (rear)',
    'dc.inv.evStr': 'Strips',
    'dc.inv.evStrV': 'A {a} kW · B {b} kW',
    'dc.inv.evFeeds': 'Feed A and B',
    'dc.inv.feed': 'Feed {f}:',
    'dc.inv.feedOn': 'online',
    'dc.inv.feedWin': 'in its maintenance window',
    'dc.inv.noTop': 'no data',
    'dc.inv.find': 'Finding',
    'dc.inv.fTop': 'Top inlet {t} °C, above the recommended {hi} °C; middle {m} °C; bottom {b} °C; outlet {o} °C.',
    'dc.inv.fTopOk': 'Top inlet {t} °C, within the recommended {hi} °C; middle {m} °C; bottom {b} °C; outlet {o} °C.',
    'dc.inv.fStale': 'Top inlet not reporting since {t}; middle {m} °C; bottom {b} °C; outlet {o} °C.',
    'dc.inv.fSlots': 'Top of the rack, by the warm sensor: {s}.',
    'dc.inv.fLoad': 'Load {k} kW: feed A {a} kW, feed B {b} kW.',
    'dc.inv.fRank': 'Warmest {n} of {m} racks in row {r}.',
    'dc.inv.u1': 'U{a}',
    'dc.inv.uN': 'U{a} to U{b}',
    'dc.inv.k.server': 'server',
    'dc.inv.k.switch': 'switch',
    'dc.inv.k.patch': 'patch panel',
    'dc.inv.k.blank': 'blanking panel',
    'dc.inv.k.cable': 'cable manager',
    'dc.inv.proc': 'Site procedure for this alarm',
    'dc.inv.procI': 'Configured in EKO per alarm type from the site\'s operating procedures (demo text)',
    'dc.inv.woT': 'Work orders on this rack',
    'dc.inv.woNone': 'No work orders on this rack',
    'dc.inv.woC': 'Corrective repair',
    'dc.inv.woP': 'Planned maintenance',
    'dc.inv.woClosed': 'Closed',
    'dc.inv.rep': 'repair {d}',
    'dc.inv.mttr': 'Mean work order duration (raised to closed) for this asset, last 90 days: {m} ({n} orders)',
    'dc.inv.mttr1': 'Mean work order duration (raised to closed) for this asset, last 90 days: {m} (1 order)',
    'dc.inv.rack': 'Rack details',
    'dc.inv.c5s': 'Filled from this journey. EKO sends a request to CAFM and writes nothing to the plant.',
    'dc.inv.fAsset': 'Asset',
    'dc.inv.fAssetV': 'Row {r}, {hall}',
    'dc.inv.fAlarm': 'Alarm',
    'dc.inv.fAlarmV': '{a}, since {t}',
    'dc.inv.fPri': 'Priority',
    'dc.inv.fReadV': 'Top {t} °C, middle {m} °C, bottom {b} °C, outlet {o} °C; strips A {a} kW, B {bk} kW',
    'dc.inv.fProc': 'Site procedure',
    'dc.inv.fCfd': 'CFD scenario',
    'dc.inv.fCfd0': 'None opened',
    'dc.inv.fNote': 'Note for the technician (optional)',
    'dc.inv.submit': 'Submit request',
    'dc.inv.woQ': 'Submit this request to CAFM?',
    'dc.inv.woQP': 'Priority: {p}',
    'dc.inv.woQA': 'Press again to send it',
    'dc.inv.woIs': '{w}: {s}',
    'dc.inv.woDone': '{w} created, status Requested',
    'dc.inv.rSub': 'submitted {t}',
    'dc.inv.r5': '{w} · {p} · due in {h} h · request for CAFM (simulated in this demo)',
    'dc.inv.r6': '{w} closed {t} · alarm cleared {c} by the rack sensor',
    'dc.inv.endCf': 'End the investigation? The note for the technician is not sent. Press again',
    'dc.inv.cmmsT': '{w} in CAFM',
    'dc.inv.lastRead': 'last read {t}, every {m} min',
    'dc.inv.tk.req': 'Requested',
    'dc.inv.tk.reqS': 'by EKO, from this investigation',
    'dc.inv.tk.acc': 'Accepted',
    'dc.inv.tk.accS': 'by the maintenance planner, in CAFM',
    'dc.inv.tk.prog': 'In progress',
    'dc.inv.tk.progS': 'technician on site',
    'dc.inv.tk.done': 'Work done',
    'dc.inv.tk.doneS': 'the technician\'s note from CAFM',
    'dc.inv.tk.normal': 'Back to normal',
    'dc.inv.tk.normalS': 'the DCIM sensor reads below {l} °C, cleared by the source rule',
    'dc.inv.tk.normalSrc': 'cleared by the source rule',
    'dc.inv.tk.closed': 'Closed',
    'dc.inv.tk.closedS': 'in CAFM',
    'dc.inv.play': 'Play the close (demo)',
    'dc.inv.playTip': 'Plays, at a steady pace, the steps CAFM and the plant would report; demo times after the screen clock',
    'dc.inv.playing': 'Playing step {n} of {m}',
    'dc.inv.demoPb': 'Demo playback',
    'dc.inv.demoTip': 'The close is a demo playback with assumed steps and times after the screen clock. Nothing was sent to CAFM or to the plant. Reloading the dashboard restores it.',
    'dc.inv.openC': 'Open in CAFM',
    'dc.inv.openCTip': 'Opens the work order record (in this demo, the rack\'s card)',
    'dc.inv.owns': 'CAFM owns the order: accepting, changing and cancelling happen there. EKO reads the status back.',
    'dc.inv.alT': 'Alarm',
    'dc.inv.alStill': 'Still active · clears when the rack sensor reads below {l} °C',
    'dc.inv.alStillSrc': 'Still active · cleared by its source system',
    'dc.inv.alClr': 'Cleared {t} by the rack sensor',
    'dc.inv.stCleared': 'Cleared {t}',
    'dc.inv.tileClr': 'raised {t} to cleared',
    'dc.inv.tr3': 'Top inlet, last 3 hours',
    'dc.inv.closeSum': 'Repair time for {w}: {r}. Mean work order duration (raised to closed) for {a}, last 90 days, corrective: {m} ({n} closed)',
    'dc.tg.floodT': 'Alarm flood at {t}:',
    'dc.tg.floodNow': 'Alarm flood now, since {t}:',
    'dc.tg.floodN': '{n} new alarms in 10 min (flood line {f})',
    'dc.tg.quiet': 'Quiet now',
    'dc.tg.last10N': 'Last 10 min: {n} new',
    'dc.tg.shown': '{a} active alarms shown as {g} problems',
    'dc.tg.shown1': '{a} active alarms shown as 1 problem',
    'dc.tg.floodE': 'Earlier flood at {t}:',
    'dc.tg.floodEN': '{n} new alarms in 10 min (flood line {f}), cleared since',
    'dc.tg.floodI1': 'Flood line: more than {f} new alarms in 10 minutes for one operator, the ISA-18.2 alarm management definition. A site setting.',
    'dc.tg.floodI2': 'A problem is an upstream trip with the alarms raised after it in the same hall, or one alarm on its own. Every alarm stays in the list and the counts; nothing is suppressed.',
    'dc.tg.floodI3': 'Counted by raised time.',
    'dc.tg.glWas': '{k} of the {n} {p} was raised after the {a} trip',
    'dc.tg.glWere': '{k} of the {n} {p} were raised after the {a} trip',
    'dc.tg.lone1': '1 on its own',
    'dc.tg.loneN': '{c} on their own',
    'dc.tg.h10': 'Last 10 min',
    'dc.tg.h10v': '{n} alarms, flood line {f}',
    'dc.tg.hFl': 'Flood',
    'dc.tg.hFlv': '{n} alarms in the 10 min to {t}',
    'dc.tg.hFlE': ' · earlier {n} to {t}',
    'dc.tg.hSt': 'Standing',
    'dc.tg.hSh': 'Shelved',
    'dc.tg.hStv': '{a}, {d}',
    'dc.tg.hShv': '{a} until {t}',
    'dc.tg.none0': 'none',
    'dc.tg.ageH': '{n} h',
    'dc.tg.ageD': '{n} d',
    'dc.tg.footSh': 'Shelved {n}',
    'dc.tg.footSu': 'Suppressed during maintenance {n}',
    'dc.tg.footCl': 'Cleared this shift {n} ({w})',
    'dc.tg.shT': 'Shelved',
    'dc.tg.shRange': 'Shelved {f} to {to}, {d}',
    'dc.tg.shStart': 'started {t} · for {d}',
    'dc.tg.shUntil': 'Shelved until {t}: {why}',
    'dc.tg.winI': '{f} to {to}. Out of service under {wo}; the alarm downstream of it is suppressed by design while that holds. Both are logged and viewable (the button shows them) and return at {to}.',
    'dc.tg.supLine': 'Suppressed during maintenance: {n} ({a} window {f} to {to}, {wo})',
    'dc.tg.supShow': 'Show suppressed',
    'dc.tg.supHide': 'Hide suppressed',
    'dc.tg.supT': 'Suppressed, maintenance window',
    'dc.tg.oos': 'Out of service',
    'dc.tg.byDesign': 'Suppressed by design',
    'dc.tg.started': 'Started {t} · for {d}',
    'dc.tg.supKid': '1 alarm raised after it, same hall',
    'dc.tg.clT': 'Cleared this shift',
    'dc.tg.clMeta': '{n} alarms · {w}',
    'dc.tg.clBy': '{t} utility failure',
    'dc.tg.clI': 'Raised and cleared during the utility dip, from the alarm history; not in the active counts.',
    'dc.tg.clRow': '{f} to {to} ({d})',
    'dc.tg.clDev': '{n} devices',
    'dc.tg.cl.util': 'Utility failure',
    'dc.tg.cl.battery': 'UPS on battery',
    'dc.tg.cl.ats': 'Transfer switch on the generators',
    'dc.tg.cl.gen': 'Generator running',
    'dc.tg.secs': '{s} s',
    'dc.tg.mins': '{m} min {s} s',
    'dc.tg.ladder': 'Open the ladder',
    'dc.tg.selG': 'Selected: {a} and the {n} alarms after its trip',
    'dc.tg.selOne': 'Selected: {a}',
    'dc.tg.selNone': '{a}: not in the model',
    'dc.pq.t': 'Power quality',
    'dc.pq.last': 'Last 24 h',
    'dc.pq.i1': '**What EKO does:** reads the event list and the 10 minute values the power quality meters keep in the EPMS, groups the events that reached several feeds within 2 s into one disturbance, counts repeats of the same small event as noise, and places each against the ITIC curve and the IEEE 1159 categories.',
    'dc.pq.i2': '**What EKO does not do:** no protection and no switching, no action within milliseconds (EKO reads the EPMS every 60 s), no waveform storage: captures stay in the power monitoring system.',
    'dc.pq.i3': '**Source:** EPMS power quality meters on {f}. Event times are the meters\' own.',
    'dc.pq.i4': '**Read:** {a} grouped into {b}.',
    'dc.pq.find': 'Finding',
    'dc.pq.findTip': 'Finding, not an alarm: the feeds are metered upstream of the double conversion UPS.',
    'dc.pq.news1': '1 event outside the ITIC envelope: {e}, reached {f}.',
    'dc.pq.newsN': '{c} outside the ITIC envelope: {e}.',
    'dc.pq.newsOk': 'No event outside the ITIC envelope.',
    'dc.pq.ride': '{u} carried the IT load on battery from {a} to {b} (UPS records). The meters are upstream of the UPS; no meter at the UPS outputs.',
    'dc.pq.rideNo': 'UPS state at {t} not in the records. The meters are upstream of the UPS; no meter at the UPS outputs.',
    'dc.pq.and': ' and ',
    'dc.pq.sep': ', ',
    'dc.pq.n.sag.1': '1 sag',
    'dc.pq.n.sag.2': '2 sags',
    'dc.pq.n.sag.n': '{n} sags',
    'dc.pq.n.sag.m': '{n} sags',
    'dc.pq.n.swell.1': '1 swell',
    'dc.pq.n.swell.2': '2 swells',
    'dc.pq.n.swell.n': '{n} swells',
    'dc.pq.n.swell.m': '{n} swells',
    'dc.pq.n.int.1': '1 interruption',
    'dc.pq.n.int.2': '2 interruptions',
    'dc.pq.n.int.n': '{n} interruptions',
    'dc.pq.n.int.m': '{n} interruptions',
    'dc.pq.n.tra.1': '1 transient',
    'dc.pq.n.tra.2': '2 transients',
    'dc.pq.n.tra.n': '{n} transients',
    'dc.pq.n.tra.m': '{n} transients',
    'dc.pq.n.ev.1': '1 event',
    'dc.pq.n.ev.2': '2 events',
    'dc.pq.n.ev.n': '{n} events',
    'dc.pq.n.ev.m': '{n} events',
    'dc.pq.n.mev.1': '1 meter event',
    'dc.pq.n.mev.2': '2 meter events',
    'dc.pq.n.mev.n': '{n} meter events',
    'dc.pq.n.mev.m': '{n} meter events',
    'dc.pq.n.row.1': '1 row',
    'dc.pq.n.row.2': '2 rows',
    'dc.pq.n.row.n': '{n} rows',
    'dc.pq.n.row.m': '{n} rows',
    'dc.pq.n.feed.1': '1 feed',
    'dc.pq.n.feed.2': '2 feeds',
    'dc.pq.n.feed.n': '{n} feeds',
    'dc.pq.n.feed.m': '{n} feeds',
    'dc.pq.n.time.1': '1 time',
    'dc.pq.n.time.2': '2 times',
    'dc.pq.n.time.n': '{n} times',
    'dc.pq.n.time.m': '{n} times',
    'dc.pq.syn': 'Synopsis, last 24 h',
    'dc.pq.synI': 'Per feed, the meter\'s own events in the last 24 h. A disturbance that reached several feeds counts on each of them. The voltage THD maximum leaves out the 10 minute values that held an event (flagged by the meter).',
    'dc.pq.c.feed': 'Feed',
    'dc.pq.c.events': 'Events',
    'dc.pq.c.worst': 'Worst event',
    'dc.pq.c.vmax': 'Voltage THD max',
    'dc.pq.c.verdict': 'Verdict',
    'dc.pq.worstTip': '{t}, {d}, at {w}',
    'dc.pq.vOk': 'No event outside the ITIC envelope',
    'dc.pq.vOut': '{c} outside: {e}',
    'dc.pq.vUps': 'UPS on battery, IT load carried',
    'dc.pq.none': 'None',
    'dc.pq.noVal': 'no value',
    'dc.pq.itic': 'ITIC curve',
    'dc.pq.iticI': '**ITIC (CBEMA) curve:** the voltage tolerance envelope the Information Technology Industry Council publishes for IT equipment (2000 revision). Inside the envelope, IT equipment is expected to keep working.\n**Here:** drawn as a reference for the {v} V, {hz} Hz feeds; the curve is written for 120 V, 60 Hz equipment, so durations are in seconds, not cycles.\n**Dots:** one per event, or one for several feeds or repeats with the same depth and length.',
    'dc.pq.xAx': 'Duration (log scale)',
    'dc.pq.yAx': 'Voltage, % of nominal',
    'dc.pq.rProh': 'Prohibited region',
    'dc.pq.rNoInt1': 'No interruption',
    'dc.pq.rNoInt2': 'region',
    'dc.pq.rNoDmg': 'No damage region',
    'dc.pq.to500': 'Upper line rises to 500 % (below 1 ms)',
    'dc.pq.ty.sag': 'Sag',
    'dc.pq.ty.swell': 'Swell',
    'dc.pq.ty.int': 'Interruption',
    'dc.pq.ty.tra': 'Transient',
    'dc.pq.cl.inst': 'instantaneous',
    'dc.pq.cl.mom': 'momentary',
    'dc.pq.cl.temp': 'temporary',
    'dc.pq.cl.sus': 'sustained',
    'dc.pq.cl.uv': 'undervoltage',
    'dc.pq.cl.ov': 'overvoltage',
    'dc.pq.cl.imp': 'impulsive',
    'dc.pq.typeCl': '{t}, {c}',
    'dc.pq.onsetUv': 'after an undervoltage',
    'dc.pq.in': 'Inside',
    'dc.pq.out': 'Outside',
    'dc.pq.inL': 'Inside the envelope',
    'dc.pq.outL': 'Outside the envelope',
    'dc.pq.k.feed': 'Feed',
    'dc.pq.k.time': 'Time',
    'dc.pq.k.dur': 'Duration',
    'dc.pq.k.res': 'Residual voltage',
    'dc.pq.k.peak': 'Peak voltage',
    'dc.pq.k.ph': 'Phases',
    'dc.pq.k.itic': 'ITIC',
    'dc.pq.k.src': 'Source',
    'dc.pq.k.rep': 'Repeated {c}, {f} to {l}',
    'dc.pq.ev': 'Events',
    'dc.pq.evI': '**Grouped:** events that start within 2 s of each other on several feeds are one disturbance, shown once with the feeds it reached (the alarm grouping does the same).\n**Noise:** repeats of the same small event on one feed (depth within 2 points, length within 20 ms, inside the envelope) are one row with a count.\n**Type:** the IEEE 1159 category by length, at {hz} Hz.',
    'dc.pq.e.time': 'Time',
    'dc.pq.e.feed': 'Feed',
    'dc.pq.e.type': 'Type',
    'dc.pq.e.dur': 'Duration',
    'dc.pq.e.mag': 'Magnitude',
    'dc.pq.e.itic': 'ITIC',
    'dc.pq.e.grp': 'Grouped with',
    'dc.pq.e.links': 'Links',
    'dc.pq.res': '{v} % residual',
    'dc.pq.peak': '{v} % peak',
    'dc.pq.grpRep': 'Repeated × {n}',
    'dc.pq.grpOpen': 'Show the events of {t}',
    'dc.pq.grpClose': 'Hide the events of {t}',
    'dc.pq.wave': 'Waveform',
    'dc.pq.waveL': 'Waveform in the EPMS',
    'dc.pq.waveTip': 'Opens the meter\'s capture in the power monitoring system; EKO does not copy waveforms. Not connected in the demo.',
    'dc.pq.wh': 'What happened',
    'dc.pq.whTip': 'What happened around {t}',
    'dc.pq.today': 'Today, {d}',
    'dc.pq.h': 'Harmonics, 10 minute values',
    'dc.pq.hI': '**THD:** total harmonic distortion of the voltage and of the current, 10 minute values (IEC 61000-4-30 aggregation) over 24 h. A value that held a dip, swell or interruption is flagged and left as a gap.\n**IEEE 519:** limits apply at the point of common coupling (the utility incomer {a}): voltage THD {v} % for a bus at 1 kV or less; current distortion (TDD) {i} % when the short circuit ratio is under 20. Drawn as a reference, site limit to confirm.\n**Current:** this page shows current THD, as the meters keep it. IEEE 519 sets its limit on TDD, measured against the site\'s maximum demand current; EKO will show TDD once the site gives that current.',
    'dc.pq.hV': 'Voltage THD, 24 h',
    'dc.pq.hC': 'Current THD, 24 h',
    'dc.pq.hMax': 'Max',
    'dc.pq.hAt': '{v} % at {t}',
    'dc.pq.refV': 'IEEE 519 reference {v} %, site limit to confirm',
    'dc.pq.refI': 'IEEE 519 TDD reference {v} % at the point of common coupling, site limit to confirm',
    'dc.pq.refVL': 'ref. {v} %',
    'dc.pq.refIL': 'TDD ref. {v} %',
    'dc.pq.noPcc': 'IEEE 519 applies at {a}',
    'dc.pq.ms': '{v} ms',
    'dc.pq.s': '{v} s',
    'dc.pq.mins': '{m} min {s} s',
    'dc.pq.min': '{m} min',
    'dc.ov.summary': 'Site status',
    'dc.ov.panel': 'Halls and alarms',
    'dc.none': 'Not configured',
    'dc.demo': 'Demo data.',
    'dc.action': '{hall}: {n} not acknowledged in EKO',
    'dc.red.t': 'Redundancy',
    'dc.red.chillers': 'Chillers',
    'dc.red.generators': 'Generators',
    'dc.red.ups': 'UPS feeds',
    'dc.red.halls': 'Hall feeds',
    'dc.red.i': 'A coloured dot is an active alarm in that group. Green: a unit is spare and there is no alarm. A grey ring: a state that is not an alarm, such as a hall on one feed.',
    'dc.red.single': '{hall} on {feed} only',
    'dc.red.dual': 'Every hall has both feeds',
    'dc.racks': 'racks above the envelope',
    'dc.k.it': 'IT load',
    'dc.k.pue': 'PUE, last 60 min',
    'dc.k.inlet': 'Worst inlet',
    'dc.k.ups': 'UPS autonomy',
    'dc.k.fuel': 'Fuel autonomy',
    'dc.k.mttr': 'Mean work order duration (raised to closed)',
    'dc.k.wue': 'WUE',
    'dc.u.min': 'min',
    'dc.u.h': 'h',
    'dc.u.MW': 'MW',
    'dc.u.kW': 'kW',
    'dc.u.°C': '°C',
    'dc.change': '{v} {u} on yesterday',
    'dc.same': 'no change on yesterday',
    'dc.nn.t': 'Not normal now',
    'dc.nn.i': 'Equipment that is not in its normal state now: tripped or stopped, degraded, standing, a sensor not reporting, in work or shelved. Filled icon: not yet acknowledged in EKO. Outline: acknowledged in EKO and still active.',
    'dc.nn.tripped': 'Tripped',
    'dc.nn.stopped': 'Stopped',
    'dc.nn.degraded': 'Degraded',
    'dc.nn.standing': 'Standing',
    'dc.nn.stale': 'Sensor not reporting',
    'dc.nn.alarm': 'Alarm',
    'dc.nn.planned': 'Planned',
    'dc.nn.work': 'In work',
    'dc.nn.shelved': 'Shelved until {t}',
    'dc.nn.none': 'No equipment out of its normal state',
    'dc.h.t': 'Data halls',
    'dc.h.i': 'Each hall: IT load of its design figure, the hottest rack inlet and its active alarms. The dot is the worst alarm priority in the hall. Roof alarms are not counted per hall.',
    'dc.h.line': 'Hottest inlet {c} °C',
    'dc.h.al1': '1 alarm',
    'dc.h.al': '{n} alarms',
    'dc.h.planned': '{feed} feed only (planned)',
    'dc.h.one': 'On feed {feed} alone',
    'dc.h.band': 'Hottest rack inlet {c} °C, band {lo} to {hi}',
    'dc.h.over': '{n} racks above the envelope',
    'dc.h.dual': 'Feeds A and B available',
    'dc.h.single': 'Feed {feed} only',
    'dc.h.room': 'Room to add {p} kW of power, {c} kW of cooling',
    'dc.al.t': 'Site alarms, critical and high',
    'dc.al.after': '{t} critical and high: {g} raised after the {root} alarm; {other} on its own',
    'dc.al.count': '{t} critical and high',
    'dc.al.none': 'No critical or high alarms',
    'dc.al.center': 'Alarm Center, {n} active',
    /* the shared Shift brief marks a critical alarm with hospital wording */
    'br14d.risk': 'critical alarm'
  });
  Object.assign(I.ar, {
    'dc.mod': 'مركز البيانات',
    'dc.nav.power': 'سلسلة الطاقة',
    'dc.nav.thermal': 'الحرارة',
    'dc.th.t': 'الحرارة',
    'dc.th.within': 'ضمن النطاق',
    'dc.th.site': 'الموقع',
    'dc.th.chooseRow': 'اختر صفا',
    'dc.th.row': 'الصف {r}',
    'dc.th.legend': 'حرارة الخزائن',
    'dc.th.legendI': 'كل خزانة حسب مستشعر الدخول العلوي. الموصى به من 18 إلى 27 °م، والمسموح حتى 32 °م (ASHRAE TC 9.9). يرفع إنذار عال فوق 27 °م وإنذار حرج فوق 32 °م.',
    'dc.th.band.ok': 'من 18 إلى 27 °م',
    'dc.th.band.high': 'فوق 27 °م',
    'dc.th.band.crit': 'فوق 32 °م',
    'dc.th.band.low': 'تحت 18 °م',
    'dc.th.stale': 'قراءة قديمة',
    'dc.th.rose': 'نقطة: ارتفاع أكثر من 5 K خلال 15 دقيقة',
    'dc.th.hot': 'النقاط الساخنة حسب الصف',
    'dc.th.hotRow': '{hall}، الصف {r}',
    'dc.th.hotRose': '{rack} · {n} ارتفعت أكثر من 5 K خلال 15 دقيقة (آخر ساعة)',
    'dc.th.noHot': 'لا توجد خزانة فوق النطاق',
    'dc.th.pick': 'اختر قاعة',
    'dc.th.hall': 'القاعة',
    'dc.th.supply': 'هواء الإمداد',
    'dc.th.supplyV': '{v} °م · الحد {l} °م · {s}',
    'dc.th.above': 'فوق حده',
    'dc.th.below': 'ضمن حده',
    'dc.th.it': 'حمل تقنية المعلومات',
    'dc.th.worst': 'أعلى حرارة دخول خزانة',
    'dc.th.over': 'خزائن فوق النطاق',
    'dc.th.chillers': 'المبردات العاملة',
    'dc.th.of': '{a} من {b}',
    'dc.th.dew': 'نقطة الندى',
    'dc.th.notMetered': 'غير مقاسة',
    'dc.pc.normal': 'طبيعي · حالة التكرار الاحتياطي الآن: {s}',
    'dc.pc.planned': 'مخطط',
    'dc.pc.openRec': 'افتح سجل {id}',
    'dc.pc.openMk': '{id}: {what}',
    'dc.pc.wrench': '{id}: نافذة صيانة {wo}',
    'dc.pc.wiLost': 'ماذا لو فُقدت {id} (سلسلة الطاقة)',
    'dc.pc.title': 'سلسلة الطاقة',
    'dc.pc.i': 'ما يغذي كل قاعة الآن، من المرافق والمولدات عبر مفاتيح التحويل ووحدات UPS ووحدات توزيع الطاقة. اضغط وحدة أو قاعة لفتح بطاقتها.',
    'dc.pc.col.sources': 'المصادر',
    'dc.pc.col.transfer': 'التحويل',
    'dc.pc.col.ups': 'UPS',
    'dc.pc.col.pdu': 'PDU',
    'dc.pc.col.halls': 'القاعات',
    'dc.pc.gens': 'المولدات {r} من {n}',
    'dc.pc.gensState': 'في الاستعداد، N+{s}',
    'dc.pc.of': '{v} من {c} ك.و',
    'dc.pc.in': 'التغذية {f} · {v} ك.و داخلة',
    'dc.pc.load': '{v} ك.و، {p}% · التغذية {f}',
    'dc.pc.battery': 'البطارية {m} دقيقة',
    'dc.pc.work': 'مخطط · {wo}',
    'dc.pc.board': 'لوحة الميكانيكا',
    'dc.pc.mechL': '{id}: الشبكة العامة | والمولدات (مفترض) | {v} ك.و، مجموع | عداداتها (مفترض)؛ | غير مدعومة بـ UPS',
    'dc.pc.hallOne': '{v} ك.و · التغذية {f} فقط',
    'dc.pc.leg.on': 'متصل: موصول بالطاقة',
    'dc.pc.leg.standby': 'متقطع: في الاستعداد',
    'dc.pc.leg.off': 'رمادي: مفصول عن الطاقة',
    'dc.pc.hallsT': 'تغذيات القاعات',
    'dc.pc.hallsAll': 'كل القاعات على التغذيتين A وB',
    'dc.pc.hallWin': '{hall} على {f} فقط، من {a} إلى {b} ({wo})',
    'dc.pc.tab.chain': 'سلسلة الطاقة',
    'dc.pc.tab.single': 'المخطط الأحادي',
    'dc.pc.tab.events': 'أحداث الطاقة',
    'dc.nd.t': 'عقدة',
    'dc.nd.x': 'إغلاق بطاقة العقدة',
    'dc.nd.none': 'لا إنذار على هذه العقدة',
    'dc.nd.show': 'إظهار في النموذج',
    'dc.nd.noObj': 'لا عنصر في النموذج',
    'dc.nd.details': 'التفاصيل',
    'dc.nd.schem': 'فتح في المخطط',
    'dc.nd.gens': 'المولدات',
    'dc.nd.wi': 'ماذا لو توقفت هذه العقدة',
    'dc.nd.later': 'لم يُبنَ بعد',
    'dc.nd.standby': 'في الاستعداد',
    'dc.nd.fuel': '{p}% · {l} لتر',
    'dc.hc.t': 'القاعة',
    'dc.hc.x': 'إغلاق بطاقة القاعة',
    'dc.hc.two': 'التغذيتان A وB متاحتان',
    'dc.hc.one': 'التغذية {f} فقط',
    'dc.hc.load': '{v} من {c} ك.و · أعلى مدخل خزانة {t} °م، النطاق 18 إلى 27',
    'dc.hc.thermal': 'افتح في الحرارة',
    'dc.hc.plan': 'عرض على المخطط',
    'dc.hc.trace': 'تتبّع خزانة هنا',
    'dc.pc.leg.a': 'المسار A',
    'dc.pc.leg.b': 'المسار B',
    'dc.z.fit': 'ملاءمة',
    'dc.z.out': 'تصغير',
    'dc.z.in': 'تكبير',
    'dc.z.reset': 'إعادة إلى الملاءمة',
    'dc.tr.l': 'تتبع خزانة',
    'dc.tr.room': 'الغرفة',
    'dc.tr.row': 'الصف',
    'dc.tr.rack': 'الخزانة',
    'dc.tr.chip': 'تتبع',
    'dc.tr.t': 'تتبع تغذية الخزانة',
    'dc.tr.where': '{hall}، الصف {r}',
    'dc.tr.i': 'حسب النموذج وحالات القواطع الآن. لا يرى EKO التوصيل المزدوج للخادم ولا توزيع الحمل داخل الخزانة. تغذى كل خزانة من وحدة PDU الخاصة بغرفتها وتغذيتها؛ ولا توجد دائرة لكل خزانة.',
    'dc.tr.clear': 'مسح التتبع',
    'dc.tr.openRack': 'فتح الخزانة',
    'dc.tr.both': 'المساران متاحان',
    'dc.tr.single': 'مسار واحد فقط ({f} مفتوح: {w})',
    'dc.tr.none': 'لا مسار ({w})',
    'dc.tr.win': 'نافذة صيانة',
    'dc.tr.out': 'خارج الخدمة',
    'dc.tr.path': 'المسار {f}',
    'dc.tr.ok': 'متاح',
    'dc.tr.broken': 'منقطع',
    'dc.tr.planned': 'معزول (مخطط، {wo})',
    'dc.tr.genbus': 'قضيب المولدات',
    'dc.tr.strip': 'الشريط {f}',
    'dc.tr.onUtil': 'على المرافق · {v} ك.و',
    'dc.tr.closed': 'مغلق · {v} ك.و · {p}%',
    'dc.tr.closedKw': 'مغلق · {v} ك.و',
    'dc.tr.standby': 'في الاستعداد',
    'dc.tr.open': 'مفتوح',
    'dc.tr.winT': 'التغذية {f} معزولة من {a} إلى {b} ({wo})',
    'dc.sl.t': 'مخطط أحادي مبسط؛ القيم الاسمية مفترضة',
    'dc.sl.i': 'مخطط أحادي مفترض: في الموقع الحي يرسم من المخطط الأحادي للموقع نفسه. رقم الجهد المتوسط هو مجموع لوحات الجهد المنخفض؛ جانب الجهد المتوسط غير مقاس ولا تحسب خسائر المحولات. مواضع القواطع والمفاتيح مفترضة؛ وفي الموقع تأتي من نظام EPMS. يرسم قضيب مولدات واحد.',
    'dc.sl.mv': '{v} ك.و، مجموع لوحات الجهد المنخفض (الجهد المتوسط غير مقاس)',
    'dc.sl.mvBus': 'قضيب {kv} ك.ف',
    'dc.sl.tx': '{id} {kv} ك.ف / {v} ف',
    'dc.sl.txR': 'القيمة الاسمية غير معطاة',
    'dc.sl.lv': 'لوحة الجهد المنخفض الرئيسية، {v} ف',
    'dc.sl.genBus': 'قضيب المولدات',
    'dc.sl.inferred': 'مستنتج من {a}',
    'dc.sl.standby': 'في الاستعداد',
    'dc.sl.board': '{v} ك.و، عدادات لوحة الميكانيكا',
    'dc.sl.boardKw': '{v} ك.و',
    'dc.sl.pdu': '{v} ك.و، {p}%',
    'dc.sl.closed': 'مغلق',
    'dc.sl.open': 'مفتوح',
    'dc.sl.lg.ass': 'مائل، A: مفترض (لا يوجد مخطط للموقع)',
    'dc.sl.lg.read': 'موضع مقروء من الموقع',
    'dc.sl.lg.st': 'الحالات (تُقرأ كل {n} ث):',
    'dc.sl.lg.inf': 'متقطع: مستنتج من نقطة أخرى',
    'dc.sl.lg.hatch': 'مظلل: غير مراقب، {n} أجهزة، لا يظهر موضع',
    'dc.sl.lg.dot': 'نقطة: تلتقي المغذيات؛ فجوة: تتقاطع',
    'dc.sl.lg.rbi': 'R مقوم، B بطارية، I عاكس؛ الخطوط الرفيعة: التحويل الساكن وتجاوز الصيانة',
    'dc.sl.lg.tx': 'دائرتان: محول',
    'dc.ev.t': 'أحداث الطاقة',
    'dc.ev.i': 'أحداث الأجهزة خلال آخر 24 ساعة في سلسلة الطاقة، معاد بناؤها من سجلات الأجهزة (بطاقة UPS ووحدة تحكم مفتاح التحويل ووحدة تحكم المولد، على مصدر الوقت في الموقع). يسجل FIN وصولها؛ ويقرأ EKO من FIN كل 60 ث.',
    'dc.ev.n1': 'حدث واحد خلال آخر 24 ساعة',
    'dc.ev.n': '{n} أحداث خلال آخر 24 ساعة',
    'dc.ev.none': 'لا يوجد حدث طاقة خلال آخر 24 ساعة',
    'dc.ev.row': 'انقطاع المرافق عند {a} لمدة {d}؛ حملت المولدات الموقع من {f} إلى {to}؛ لم يسجل إنذار PDU',
    'dc.ev.open': 'فتح التسلسل',
    'dc.ev.close': 'إغلاق التسلسل',
    'dc.ev.title': 'معاد بناؤه من سجلات أحداث الأجهزة؛ قرأه EKO ضمن دورة قراءته. لم يرصد مباشرة.',
    'dc.ev.titleI': 'وقت الجهاز هو وقت الحدث، حيث تحفظ وحدات التحكم سجلات بساعات متزامنة. يسجل FIN التغيير بختم وقته الخاص؛ ويقرأ EKO ضمن دورة قراءته.',
    'dc.ev.showed': 'ما عرضه EKO في حينه',
    'dc.ev.group': 'عند {t} عرض EKO الخطوات من {a} إلى {b} دفعة واحدة: ترتيبها داخل الدقيقة يأتي من سجلات الأجهزة.',
    'dc.ev.c.n': 'الخطوة',
    'dc.ev.c.ev': 'الحدث',
    'dc.ev.c.dev': 'وقت الجهاز',
    'dc.ev.c.fin': 'الوصول إلى FIN',
    'dc.ev.c.eko': 'قراءة EKO',
    'dc.ev.c.by': 'سجله',
    'dc.ev.c.paths': 'المسار A · المسار B · الميكانيكا',
    'dc.ev.by.ats': 'وحدة تحكم مفتاح التحويل',
    'dc.ev.by.ups': 'بطاقة UPS',
    'dc.ev.by.gen': 'وحدة تحكم المولد',
    'dc.ev.p.util': 'المرافق',
    'dc.ev.p.batt': 'البطارية',
    'dc.ev.p.genBatt': 'المولد، وUPS على البطارية',
    'dc.ev.p.gen': 'المولد',
    'dc.ev.p.none': 'لا تغذية',
    'dc.ev.foot': 'الطاقة حسب المصدر وتشغيل المولدات',
    'dc.ev.footI': 'حملت المولدات الموقع من {f} إلى {to} ({m} دقيقة)، نحو {g} ك.و.س. وحملت بطاريات UPS حمل تقنية المعلومات {s} ث قبل التحويل، نحو {b} ك.و.س. محسوب من أحمال هذه الدقيقة، وغير مقاس للحدث.',
    'dc.ev.dur': '{m} دقيقة {s} ث',
    'dc.ev.seePq': 'عرض جودة الطاقة',
    'dc.ev.seePqTip': 'ما سجلته عدادات جودة الطاقة عند {t}',
    'dc.nav.pq': 'جودة الطاقة',
    'dc.nav.schem': 'المخطط',
    'dc.nav.eqschem': 'مخطط المعدات',
    'dc.nav.sld': 'المخطط أحادي الخط',
    'dc.nav.model3d': 'النموذج ثلاثي الأبعاد',
    'dc.nav.triage': 'مركز الإنذارات',
    'dc.nav.capacity': 'السعة',
    'dc.nav.cdu': 'التبريد السائل (CDU)',
    'dc.th.back': 'العودة إلى {p}',
    'dc.nav.gens': 'المولدات',
    'dc.nav.eff': 'الكفاءة',
    'dc.nav.rc': 'تغييرات الخزائن (DCIM)',
    'dc.nav.health': 'سلامة البيانات',
    'dc.nav.corr': 'الارتباط الزمني',
    'dc.nav.points': 'النقاط المستخدمة',
    'dc.nav.kpi': 'المؤشرات',
    'dc.nav.cfd': 'CFD',
    'dc.gen.range': 'من {a} إلى {b}',
    'dc.gen.banner': '{r} من {n} مولدات في الاحتياط؛ أول مجموعة تجف خلال {h} س',
    'dc.gen.av': 'المتاحة',
    'dc.gen.avSub': 'N+{x}، غير خارجة عن الخدمة: {need} تحمل حمل التصميم ({d} ك.و، مفترض)، و{x} احتياط',
    'dc.gen.dry': 'أول مولد ينفد',
    'dc.gen.drySub': '{a} أولًا؛ الخزانات والحمل مفترضة',
    'dc.gen.next': 'الاختبار الشهري التالي',
    'dc.gen.bank': 'أقدم اختبار بنك أحمال',
    'dc.gen.daysAgoU': 'يومًا مضت',
    'dc.gen.daysAgo': 'قبل {n} يوما',
    'dc.gen.inH': 'خلال {h} س',
    'dc.gen.overdue': 'متأخر',
    'dc.gen.h': '{v} س',
    'dc.gen.l': '{v} لتر',
    'dc.gen.min': '{v} د',
    'dc.gen.tab.all': 'جميع المولدات الـ{n}',
    'dc.gen.tab.run': 'أثناء انقطاع {t}',
    'dc.gen.tab.tests': 'الاختبارات الشهرية',
    'dc.gen.standby': 'في الاستعداد',
    'dc.gen.lastTest': 'آخر اختبار',
    'dc.gen.fuel': 'الوقود',
    'dc.gen.run': 'التشغيل',
    'dc.gen.c.set': 'المجموعة',
    'dc.gen.c.state': 'الحالة',
    'dc.gen.c.fuel': 'الوقود',
    'dc.gen.c.auto': 'الاستقلالية',
    'dc.gen.c.runH': 'ساعات التشغيل',
    'dc.gen.c.lastRun': 'آخر تشغيل',
    'dc.gen.c.lastTest': 'آخر اختبار شهري',
    'dc.gen.c.due': 'الاستحقاق التالي',
    'dc.gen.c.bank': 'آخر بنك أحمال',
    'dc.gen.c.acts': 'الإجراءات',
    'dc.gen.c.load': 'الحمل، % من {kw} ك.و مستمر',
    'dc.gen.c.mins': 'الدقائق',
    'dc.gen.c.minsRun': 'دقائق التشغيل',
    'dc.gen.c.litres': 'اللترات',
    'dc.gen.c.against': 'مقابل {p} بالمئة لمدة {m} دقيقة',
    'dc.gen.pass': 'ناجح',
    'dc.gen.review': 'مراجعة',
    'dc.gen.menu': 'إجراءات {a}',
    'dc.gen.show': 'إظهار في النموذج',
    'dc.gen.details': 'التفاصيل',
    'dc.gen.schem': 'فتح في المخطط',
    'dc.gen.wi': 'ماذا لو فُقد {a} (سلسلة الطاقة)',
    'dc.gen.lead': 'تقاسمت المولدات الـ{n} الحمل بالتساوي: {p}% لكل منها ({kw} كيلوواط) أثناء حملها له، {d}؛ {m} د تشغيل مع التبريد؛ نحو {l} لتر لكل منها، {sum} لتر إجمالًا (محسوب بالنموذج)',
    'dc.gen.showSets': 'إظهار المولدات الـ{n}',
    'dc.gen.openSeq': 'افتح تسلسل {t} في أحداث الطاقة',
    'dc.gen.finding': '{a} · {h} ساعة تحت {p} بالمئة من الحمل خلال {d} يوما · يقترح تشغيل على حمل اختباري',
    'dc.gen.i.av1': '{r} من {n} في وضع الاستعداد، ويحتاج الحمل التصميمي إلى {need} (N المضبوط؛ {kw} ك.و للمولد، مستمر عند حرارة التصميم المحيطة للموقع، مفترض)',
    'dc.gen.i.av2': 'N هو {need}: حمل المنشأة التصميمي ({d} كيلوواط) مقسومًا على التصنيف المستمر للمولد الواحد عند حرارة التصميم المحيطة للموقع ({kw} كيلوواط، مفترض)، مقربًا للأعلى؛ وكلاهما افتراض في إعدادات الموقع، للتأكيد مع المشغّل. المتاحة: غير خارجة عن الخدمة',
    'dc.gen.i.srcCtrl': 'المصدر: وحدات تحكم {r} (Modbus TCP عبر بوابة EPMS) عبر EPMS',
    'dc.gen.i.readCtrl': 'القراءة: {t}؛ وحدات تحكم المولدات كل {s} ث (مفترض)',
    'dc.gen.i.dry1': 'ينفد {a} أولًا عند {h} س: خزانه بحصته من الحمل الحالي. تكفي الخزانات الأساسية الـ{n} معًا {p} س عند الحمل الحالي.',
    'dc.gen.i.dry2': '({a})؛ الحجم القابل للاستخدام والنقل والحمل افتراض؛ لا خزان رئيسي في النموذج',
    'dc.gen.i.dry3': '{l} لتر في الخزانات الأساسية الـ{n}، عند الحمل الحالي مع تقاسم المولدات الـ{n} له؛ نحو {d} س عند حمل التصميم، مولدًا بمولد (بعد نفاد {x} مولدات يبقى {y}، أقل من N = {need})؛ الخزانات الأساسية فقط، لا خزان رئيسي في النموذج',
    'dc.gen.i.srcFuel': 'المصدر: مستوى وقود {r} عبر BMS',
    'dc.gen.i.readBms': 'القراءة: {t}؛ نظام إدارة المبنى كل {m} د (يقرأ EKO من FIN كل {s} ث)',
    'dc.gen.i.rule': 'الاختبار الشهري: {m} دقيقة عند {p} بالمئة من الحمل أو أكثر',
    'dc.gen.i.srcTest': 'المصدر: سجلات اختبار {r} عبر CAFM',
    'dc.gen.i.record': 'السجل: {r}، مزامنة {t}',
    'dc.gen.i.bank': '{a}؛ اختبار حمل البنك السنوي ممارسة هذا الموقع (يطلبه NFPA 110 عندما تبقى التشغيلات الشهرية دون {p} بالمئة)',
    'dc.gen.i.all1': 'آخر اختبار: حمل الاختبار الشهري، بالمئة من التصنيف المستمر للمولد {kw} ك.و (قدرة لوحة التشغيل الاحتياطي ليست في بيانات الموقع)',
    'dc.gen.i.all2': 'حاويات الساحة مولدات احتياطية: افتراض من النموذج. الاستقلالية لكل مجموعة: خزانها عند حصتها من الحمل الحالي.',
    'dc.gen.i.all3': 'وحدات تحكم المولدات عبر EPMS (Modbus TCP) إلى FIN كل {s} ث (مفترض)؛ مستوى الوقود عبر نظام إدارة المبنى كل {m} د؛ الاختبارات من CAFM (تغذيات تجريبية).',
    'dc.gen.i.run1': 'عملت {n} مجموعات من {f} إلى {t} ({m} د)؛ {p}% من التصنيف المستمر {kw} ك.و لكل مجموعة ({e} ك.و، بالتساوي)؛ وقود مستهلك {l} لتر عند {b} لتر لكل ك.و.س؛ ساعات التشغيل زادت {h} س',
    'dc.gen.i.run2': 'الاستهلاك هو الطاقة التي حملتها المولدات بعدد اللترات لكل ك.و.س في الإعداد؛ لا يُحسب التبريد دون حمل (لا استهلاك خامل في الإعداد). الوقود الحالي هو المستوى قبل الحدث ناقص ذلك الاستهلاك.',
    'dc.gen.i.run3': 'عمل {a} في هذا الحدث عند {p}% من تصنيفه المستمر {kw} ك.و، فوق {min} بالمئة؛ وجرت اختباراته الشهرية عند {low}%، دون {min} بالمئة في NFPA 110 8.4.2',
    'dc.gen.i.run4': 'NFPA 110 8.4.2: شهريًا، {m} دقيقة عند ما لا يقل عن {min} بالمئة من قدرة لوحة التشغيل الاحتياطي (أو الحد الأدنى لحرارة العادم لدى المصنّع). المعيار الخاص بالموقع هو الحاكم. النسب هنا من التصنيف المستمر لكل مجموعة {kw} ك.و: قدرة لوحة التشغيل الاحتياطي ليست في بيانات الموقع، لذا يُقرأ خط {min} بالمئة مقابل التصنيف المستمر (مفترض). حصة كل مجموعة من الحمل في هذا الحدث هي حمل الموقع مقسومًا بالتساوي على المجموعات العاملة (لا تقاسم للحمل في المحرك).',
    'dc.gen.i.run5': 'تشغيل {t} لا يحل محل الاختبار الشهري: كان {m} دقيقة تحت الحمل.',
    'dc.gen.i.srcRun': 'المصدر: وحدات تحكم {r} عبر EPMS',
    'dc.gen.i.recRun': 'السجل: حدث {t}، مزامنة {s}',
    'dc.gen.i.lead1': 'الوقود محسوب بالنموذج: {b} لتر لكل كيلوواط ساعة مضروبًا في {e} كيلوواط طوال {d} حملت فيها المولدات الحمل؛ التشغيل بلا حمل قبلها وبعدها غير محسوب. لا عداد وقود في النموذج.',
    'dc.gen.i.srcLead': 'المصدر: مشتق من وحدات تحكم {r} وسجل التشغيل وأساس اللترات لكل ك.و.س (EPMS)',
    'dc.gen.i.tests1': 'آخر اختبار شهري لكل مجموعة مقابل NFPA 110 8.4.2: {p} بالمئة من القدرة الاسمية لمدة {m} دقيقة. يسري معيار الموقع.',
    'dc.gen.i.tests2': 'المراجعة تعني أن السجل دون ذلك الخط؛ والعلاج في 8.4.2.3 هو اختبار الحمل التكميلي السنوي.',
    'dc.gen.i.low1': 'عمل {a} {h} ساعة دون {p} بالمئة من الحمل في آخر {d} يومًا (اختباراته الشهرية). يرتبط التشغيل بحمل منخفض بتراكم الوقود غير المحترق (إرشادات المصنّع)؛ والتشغيل على بنك الأحمال هو الممارسة المعتادة.',
    'dc.gen.i.low2': 'نصيحة فقط؛ تبقى خطة الاختبار للمشغل.',
    'dc.tg.t': 'إنذارات أُطلقت بعد فصل في المصدر، القاعة نفسها',
    'dc.tg.i': 'كل إنذار نشط في الموقع. عرض "مجمعة" يضع الإنذارات التي أُطلقت بعد فصل في المصدر، في القاعة نفسها، تحت ذلك الفصل؛ والباقي يظهر منفردا. الترتيب: الأولوية ثم وقت الإطلاق، الأقدم أولا. الضغط على صف يحدد معدته ويظهرها في النموذج؛ و"التفاصيل" في قائمة الصف.',
    'dc.tg.left': 'مركز الإنذارات',
    'dc.tg.leftI': 'يجمع EKO الإنذارات التي تطلقها أنظمة الموقع ويرتبها. التصفية تضيق القائمة ولا تغير الأعداد. الإقرار هنا يُسجل في EKO؛ وتحتفظ أنظمة BMS وEPMS وDCIM بإقرارها.',
    'dc.tg.fSev': 'الأولوية',
    'dc.tg.fHall': 'القاعة',
    'dc.tg.fAck': 'الإقرار في EKO',
    'dc.tg.all': 'الكل',
    'dc.tg.unack': 'لم يُقر بها في EKO',
    'dc.tg.acked': 'مقر بها في EKO',
    'dc.tg.crit': 'حرج',
    'dc.tg.high': 'عال',
    'dc.tg.med': 'متوسط',
    'dc.tg.cActive': 'نشط',
    'dc.tg.cUnack': 'لم يُقر بها في EKO',
    'dc.tg.cCrit': 'حرج',
    'dc.tg.cHigh': 'عال',
    'dc.tg.cMed': 'متوسط',
    'dc.tg.view': 'طريقة العرض',
    'dc.tg.grouped': 'مجمعة',
    'dc.tg.flat': 'كل الإنذارات',
    'dc.tg.sent': '{n} إنذارات في {hall} بعد فصل {type} · {u} لم يُقر بها في EKO',
    'dc.tg.sentAll': '{n} إنذارات في {hall} بعد فصل {type} · كلها مقر بها في EKO',
    'dc.tg.sent1': 'إنذار واحد في {hall} بعد فصل {type}',
    'dc.tg.showAll': 'عرض الكل',
    'dc.tg.showFew': 'عرض أقل',
    'dc.tg.other': 'عرض الباقي {n} · {list}',
    'dc.tg.hideOther': 'إخفاء الباقي {n}',
    'dc.tg.racks': '{n} خزائن في الصف {r}',
    'dc.tg.racks1': 'خزانة واحدة في الصف {r}',
    'dc.tg.and': ' و',
    'dc.tg.one': '{type} {a} ({t})',
    'dc.tg.alone': 'غير مرتبطة بفصل · {n}',
    'dc.tg.active': 'نشط منذ {d}، لم يُقر به في EKO',
    'dc.tg.activeAck': 'نشط منذ {d}، أُقر به في EKO {t}',
    'dc.tg.min': '{m} د',
    'dc.tg.hour': '{h} س {m} د',
    'dc.tg.day': '{d} ي {h} س',
    'dc.tg.tripped': 'مفصول',
    'dc.tg.stopped': 'متوقف',
    'dc.tg.nodata': 'لا بيانات منذ {t}',
    'dc.tg.pri': 'P{p} · {w}',
    'dc.tg.wo.prog': 'قيد التنفيذ',
    'dc.tg.wo.asgn': 'مسند',
    'dc.tg.wo.pend': 'معلق',
    'dc.tg.wo.req': 'مطلوب',
    'dc.tg.wo.acc': 'مقبول',
    'dc.tg.wo.done': 'مغلق',
    'dc.tg.menu': 'إجراءات {a}',
    'dc.tg.show': 'إظهار في النموذج',
    'dc.tg.details': 'التفاصيل',
    'dc.tg.ack': 'إقرار في EKO',
    'dc.tg.ackN': 'تم الإقرار في EKO ({n})',
    'dc.tg.ackConfirm': 'اضغط مرة أخرى للإقرار بعدد {n}',
    'dc.tg.openWo': 'فتح {w}',
    'dc.tg.none': 'لا توجد إنذارات نشطة',
    'dc.tg.noMatch': 'لا يوجد إنذار يطابق هذه التصفية',
    'dc.inv.go': 'تحقيق',
    'dc.inv.goTip': 'خطوة بخطوة من أسوأ خزانة بعد هذا الفصل',
    'dc.inv.goSub': 'يبدأ بالأدفأ: {a}',
    'dc.inv.t': 'تحقيق',
    'dc.inv.after': 'تحقيق · بعد فصل {a}، {t}',
    'dc.inv.end': 'إنهاء التحقيق',
    'dc.inv.back': 'رجوع',
    'dc.inv.next': 'التالي: {s}',
    'dc.inv.line': 'الصف {r}، {hall}',
    'dc.inv.raisedL': 'صدر {t}',
    'dc.inv.tileIn': 'الدخول العلوي، الحد {l}',
    'dc.inv.tileAct': 'نشط، صدر {t}',
    'dc.inv.tileGrp': 'إنذارات بعد الفصل',
    'dc.inv.tileGrp1': 'إنذار بعد الفصل',
    'dc.inv.orient': 'فُتح من فصل {a}: الأدفأ بين إنذاراته الـ {n}.',
    'dc.inv.record': 'سجل الإنذار',
    'dc.inv.cRaised': 'صدر',
    'dc.inv.cAck': 'الإقرار في EKO',
    'dc.inv.cWo': 'أمر العمل',
    'dc.inv.cNorm': 'عاد إلى الطبيعي',
    'dc.inv.cClosed': 'أُغلق',
    'dc.inv.notYet': 'ليس بعد',
    'dc.inv.pcT': 'سلسلة محتملة',
    'dc.inv.pcS': 'من خريطة الاعتماديات',
    'dc.inv.pcRow': 'الصف {r}',
    'dc.inv.pcRacks': '{n} خزانة فوق {l} °م',
    'dc.inv.pcRacks1': 'خزانة واحدة فوق {l} °م',
    'dc.inv.trT': 'الدخول العلوي، آخر ساعة',
    'dc.inv.trS': 'DCIM، كل {p} ث',
    'dc.inv.trAria': 'الدخول العلوي لـ {r} خلال آخر ساعة، يُقرأ كل {p} ث: {a} °م قبل ساعة، {b} °م الآن',
    'dc.inv.trAlw': 'المسموح {v}',
    'dc.inv.trRec': 'الموصى به {v}',
    'dc.inv.trTrip': 'الفصل {t}',
    'dc.inv.trRaised': 'الصدور {t}',
    'dc.inv.steps': 'الخطوات',
    'dc.inv.n1': 'الإنذار',
    'dc.inv.n2': 'تحديد الموقع',
    'dc.inv.n3': 'السياق',
    'dc.inv.n4': 'الأدلة',
    'dc.inv.n5': 'أمر العمل',
    'dc.inv.n6': 'المتابعة والإغلاق',
    'dc.inv.lock5': 'ينتظر الإقرار بالإنذار في EKO',
    'dc.inv.lock6': 'بعد أمر العمل',
    'dc.inv.acked': 'تم الإقرار في EKO {t}',
    'dc.inv.r1': '{v} °م مقابل {l} °م، الدخول العلوي',
    'dc.inv.r2': 'الصف {r}، {hall} · {n} خزانة في هذا الصف فوق {l} °م',
    'dc.inv.r2one': 'الصف {r}، {hall} · خزانة واحدة في هذا الصف فوق {l} °م',
    'dc.inv.val': 'القيمة',
    'dc.inv.valIn': '{v} °م الدخول العلوي · الموصى به حتى {hi} °م، والمسموح {a} °م',
    'dc.inv.src': 'المصدر',
    'dc.inv.srcRack': 'مستشعر خزانة DCIM، يُقرأ كل {s} ث · يصدر بعد {n} قراءات متتالية فوق الحد',
    'dc.inv.srcStrip': 'DCIM · مستشعرات الخزائن وأشرطة الطاقة',
    'dc.inv.grp': 'مجمع تحت',
    'dc.inv.grpTrip': '{a}، فُصل {t}',
    'dc.inv.grpRaised': '{a}، صدر {t}',
    'dc.inv.ackL': 'الإقرار في EKO',
    'dc.inv.ackNo': 'ليس بعد',
    'dc.inv.ackBy': '{t}، بواسطة {who}',
    'dc.inv.ackB': 'إقرار في EKO',
    'dc.inv.ackQ': 'تسجيل الإقرار بـ {a} في EKO؟ اضغط مرة أخرى',
    'dc.inv.ackDest': 'يُسجل في EKO وحده: من ودوره ومتى. لا يُمرر إلى FIN أو BMS أو DCIM: الكتابة الراجعة متوقفة في هذا الموقع، وهي قرار للموقع. أقر عند المصدر أيضًا إذا طلب إجراؤك ذلك.',
    'dc.inv.ackLine': 'يسجل في EKO وحده من ودوره ومتى. لا يُرسل شيء إلى FIN أو BMS أو DCIM: الكتابة الراجعة إلى FIN متوقفة في هذا الموقع، وهي قرار للموقع. لا يكتب EKO شيئًا إلى المنشأة.',
    'dc.inv.cancel': 'إلغاء',
    'dc.inv.shows': 'يعرض',
    'dc.inv.sh3d': 'ثلاثي الأبعاد · الخزانة',
    'dc.inv.seen': 'يعرض النموذج {a}.',
    'dc.inv.priI1': 'الدخول: الهواء الداخل إلى مقدمة الخزانة، وهو الهواء الذي تسحبه المعدات.',
    'dc.inv.priI2': 'قاعدة الموقع: فوق {hi} °م عالية ({ph})، وفوق {a} °م حرجة ({pc}).',
    'dc.inv.priI3': '{hi} °م هو الحد الأعلى لنطاق ASHRAE الموصى به ({lo} إلى {hi} °م)؛ و{a} °م هو الحد الأعلى لنطاق ASHRAE المسموح للفئة A1.',
    'dc.inv.priI4': 'تأتي الأولوية من أولوية النظام المصدر ({p0} إلى {p1})، وتُحوَّل إلى خطورة EKO بخريطة الأولويات في الموقع.',
    'dc.inv.srcI1': 'يقرأ نظام DCIM مستشعر هذه الخزانة كل {s} ث.',
    'dc.inv.srcI2': 'تأخير التشغيل: لا يصدر الإنذار إلا بعد {n} قراءات متتالية فوق الحد، فلا تُصدره قراءة مفاجئة واحدة. وهي ممارسة معتادة في تصميم الإنذارات لمنع الإنذارات المتذبذبة.',
    'dc.inv.srcI3': 'هذا الإنذار يخص الخزانة. فصل {k} إنذار منفصل من {src}. يربط EKO بينهما في السلسلة المحتملة.',
    'dc.inv.srcI3a': 'هذا الإنذار يخص الخزانة.',
    'dc.inv.r3': 'بعد فصل {a} عند {t} · سلسلة محتملة من خريطة الاعتماديات',
    'dc.inv.r3none': 'لا فصل في المنبع مسجل لهذا الإنذار',
    'dc.inv.path': 'المسار: {p}',
    'dc.inv.noDraw': 'مخطط التبريد لم يُبنَ بعد.',
    'dc.inv.what': 'ماذا حدث',
    'dc.wh.tip.a': 'ماذا حدث حول {a}',
    'dc.wh.tip.t': 'ماذا حدث حول {t}',
    'dc.wh.close': 'إغلاق',
    'dc.wh.trends': 'فتح الاتجاهات',
    'dc.wh.replay': 'إعادة تشغيل هذه النافذة',
    'dc.wh.csv': 'تصدير CSV',
    'dc.wh.print': 'صفحة للطباعة',
    'dc.wh.printTitle': 'ماذا حدث: إعادة بناء قائمة على الأدلة',
    'dc.wh.csvHead': 'id,time,event,asset,source,kind,time quality,uncertainty s,person,on this path,value,limit',
    'dc.wh.q': 'السؤال كما فُهم:',
    'dc.wh.qA': 'الأحداث حول {x}',
    'dc.wh.qW': 'الأحداث في نافذة المخطط',
    'dc.wh.sum': 'الملخص',
    'dc.wh.win': 'النافذة من {f} إلى {t}',
    'dc.wh.winA': 'الافتراضي: من آخر قراءة ضمن الحدود، {f}، إلى 15 د بعد آخر حدث مرتبط',
    'dc.wh.winT': 'الافتراضي: 15 د على جانبي {t}، حتى نهاية التسلسل المسجل',
    'dc.wh.winS': 'لا جديد اليوم على هذا الأصل أو على سلسلة تمر به: آخر 30 دقيقة',
    'dc.wh.winW': 'نافذة المخطط: من {a} إلى {b}',
    'dc.wh.winU': 'مضبوطة بخطوات 5 د؛ الافتراضي يعيد النافذة الافتراضية',
    'dc.wh.less': '5 د أقل',
    'dc.wh.more': '5 د أكثر',
    'dc.wh.lessTip': 'النافذة أقصر بخمس دقائق عند كل طرف',
    'dc.wh.moreTip': 'النافذة أطول بخمس دقائق عند كل طرف',
    'dc.wh.default': 'الافتراضي',
    'dc.wh.tab.tl': 'الخط الزمني',
    'dc.wh.tab.ch': 'السلسلة المحتملة',
    'dc.wh.tab.un': 'غير معروف',
    'dc.wh.tab.sp': 'المسار نفسه',
    'dc.wh.dup': 'الأحداث هي الجدول بجانب هذه اللوحة؛ والصفوف في هذه الإجابة معلّمة.',
    'dc.wh.legClose': 'أقرب من أن يُرتّب',
    'dc.wh.legCloseTip': 'الفارق بين السطرين أقل من مجموع عدم اليقين في وقتيهما، فلا يمكن ترتيبهما',
    'dc.wh.legSame': 'الثانية نفسها (ساعات أجهزة دقتها 1 ث)',
    'dc.wh.brClose': 'أقرب من أن يُرتّب: الفارق {g}، وعدم اليقين {u}',
    'dc.wh.s': '{s} ث',
    'dc.wh.m': '{m} د',
    'dc.wh.ms': '{m} د {s} ث',
    'dc.wh.person': 'شخص',
    'dc.wh.plusAlarm': '+ إنذار',
    'dc.wh.anchor': 'المرساة، قبل النافذة المضيّقة',
    'dc.wh.showAll': 'عرض الكل ({n})',
    'dc.wh.showFew': 'عرض أول 10',
    'dc.wh.off1': 'حدث آخر في هذه النافذة، ليس على مسار هذا الأصل',
    'dc.wh.offN': '{n} أحداث أخرى في هذه النافذة، ليست على مسار هذا الأصل',
    'dc.wh.noOnPath': 'لا حدث في هذه النافذة على {a} أو على سلسلة تمر به.',
    'dc.wh.noEvents': 'لا أحداث جديدة من {f} إلى {t} في {l}.',
    'dc.wh.stand': 'القائم في هذه النافذة',
    'dc.wh.onPath': 'على هذا المسار',
    'dc.wh.notPath': 'ليس على هذا المسار',
    'dc.wh.by': 'كتبه: قالب ثابت من السجلات',
    'dc.wh.back': 'العودة إلى الإجابة',
    'dc.wh.backX': 'إزالة العودة إلى الإجابة',
    'dc.wh.cnt': '{n} حدثًا من {f} إلى {t} في {l}',
    'dc.wh.cnt1': 'حدث واحد من {f} إلى {t} في {l}',
    'dc.wh.cntBr': '{n} أقواس',
    'dc.wh.cntBr1': 'قوس واحد',
    'dc.wh.cntCh': 'سلسلة محتملة واحدة',
    'dc.wh.cntCh0': 'لم تُوجد سلسلة',
    'dc.wh.fig.trip': 'فصل المبرد',
    'dc.wh.fig.first': 'أول خزانة فوق {l} °C',
    'dc.wh.fig.n': 'خزائن فوق {l} °C',
    'dc.wh.fig.util': 'فقدان الشبكة العامة',
    'dc.wh.fig.batt': 'على البطارية',
    'dc.wh.fig.gen': 'على المولدات',
    'dc.wh.fig.ev': 'أحداث في النافذة',
    'dc.wh.fig.ev1': 'حدث في النافذة',
    'dc.wh.fig.ch': 'سلاسل محتملة',
    'dc.wh.fig.st': 'عناصر قائمة',
    'dc.wh.ev.raised': 'صدر إنذار: {x}',
    'dc.wh.ev.cleared': 'زال الإنذار: {x}',
    'dc.wh.ev.ack': 'أقر به {w}',
    'dc.wh.ev.shift': 'مهندس الوردية',
    'dc.wh.ev.woOpen': 'فُتح أمر العمل {w}',
    'dc.wh.ev.woDone': 'أُغلق أمر العمل {w}',
    'dc.wh.ev.winStart': 'بدء نافذة الصيانة، التغذية {f} ({w})',
    'dc.wh.ev.pduState': 'حالة وحدة التوزيع: من التشغيل إلى نافذة الصيانة',
    'dc.wh.ev.cross': 'الدخول فوق {l} °م ({v} °م)',
    'dc.wh.ev.crossR': 'الدخول فوق {l} °م (من {v} إلى {w} °م)',
    'dc.wh.ev.lost': 'فقدان تغذية الشبكة العامة (انخفاض الجهد)',
    'dc.wh.ev.onBattery': 'UPS على البطارية',
    'dc.wh.ev.startSignal': 'إشارة تشغيل المحركات من مفاتيح التحويل',
    'dc.wh.ev.genReady': 'ناقل المولدات جاهز (أولى المولدات على الناقل)',
    'dc.wh.ev.transfer': 'التحويل إلى المولدات',
    'dc.wh.ev.stable': 'تسلّمت المولدات الحمل (من حالة مفتاح التحويل)',
    'dc.wh.ev.upsMains': 'UPS عاد إلى الدخل',
    'dc.wh.ev.utilBack': 'عادت تغذية الشبكة العامة',
    'dc.wh.ev.retransfer': 'إعادة التحويل إلى الشبكة العامة',
    'dc.wh.ev.stopped': 'توقفت المولدات بعد التبريد',
    'dc.wh.kind.raised': 'صدور إنذار',
    'dc.wh.kind.cleared': 'زوال إنذار',
    'dc.wh.kind.ack': 'إقرار',
    'dc.wh.kind.woOpen': 'فتح أمر عمل',
    'dc.wh.kind.woDone': 'إغلاق أمر عمل',
    'dc.wh.kind.state': 'تغير حالة',
    'dc.wh.kind.cross': 'تجاوز حد',
    'dc.wh.q.dev': 'وقت الجهاز، 1 ث',
    'dc.wh.q.trend': 'حالة مفتاح التحويل، مشتقة',
    'dc.wh.q.min': 'سجل الدقائق، تأخر حتى 60 ث',
    'dc.wh.q.bms': 'إنذار بإشعار حدث، حتى {n} ث',
    'dc.wh.q.epms': 'إنذار بإشعار حدث، حتى {n} ث',
    'dc.wh.q.dcim': 'وقت القراءة، تأخر حتى {n} ث',
    'dc.wh.q.cmms': 'أدخله شخص، 5 د',
    'dc.wh.q.ack': 'وقت الخادم، 1 ث',
    'dc.wh.qs.dev': 'جهاز، 1 ث',
    'dc.wh.qs.trend': 'حالة المفتاح، مشتقة',
    'dc.wh.qs.min': 'سجل الدقائق',
    'dc.wh.qs.bms': 'إنذار، {n} ث',
    'dc.wh.qs.epms': 'إنذار، {n} ث',
    'dc.wh.qs.dcim': 'قراءة، {n} ث',
    'dc.wh.qs.cmms': 'إدخال، 5 د',
    'dc.wh.qs.ack': 'خادم، 1 ث',
    'dc.wh.sx.trip': '{a} فُصل عند {t}',
    'dc.wh.sx.ack': 'أُقر به عند {t}',
    'dc.wh.sx.wo': 'فُتح {w} عند {t}',
    'dc.wh.sx.row': 'الصف {r} في {h}',
    'dc.wh.sx.cross': 'تجاوزت {n} خزانة في {r} حد {l} °م من {f} إلى {t}',
    'dc.wh.sx.cross1': 'تجاوزت خزانة واحدة في {r} حد {l} °م عند {f}',
    'dc.wh.sx.rkAl': 'إنذارات الخزائن من {f} إلى {t}',
    'dc.wh.sx.rkAl1': 'إنذار خزانة عند {f}',
    'dc.wh.sx.sa': 'إنذار هواء الإمداد {a} عند {t}',
    'dc.wh.sx.lost': 'فُقدت الشبكة العامة عند {t} لمدة {d}',
    'dc.wh.sx.batt': 'UPS على البطارية {d}',
    'dc.wh.sx.gens': 'حملت المولدات الحمل من {f} إلى {t}',
    'dc.wh.sx.back': 'إعادة التحويل عند {r}، وتوقفت المولدات عند {s}',
    'dc.wh.sx.old': '{a}: إنذار قائم منذ {t}{k}؛ لا أحداث جديدة اليوم على مساره.',
    'dc.wh.sx.oldAck': '، أُقر به عند {t}',
    'dc.wh.sx.first': '{n} أحداث من {f} إلى {t} في {l}؛ الأسبق تسجيلًا {e}، {a} عند {at}.',
    'dc.wh.sx.first1': 'حدث واحد من {f} إلى {t} في {l}: {e}، {a} عند {at}.',
    'dc.wh.st.win': '{a}: في نافذة الصيانة من {f} إلى {t} ({w})، {h} على تغذية واحدة',
    'dc.wh.st.al': '{a}: إنذار قائم منذ {t}',
    'dc.wh.st.trip': '{a}: مفصول منذ {t}',
    'dc.wh.st.deg': '{a}: {x} منذ {t}',
    'dc.wh.st.stale': '{a}: لا بيانات منذ {t} (مستشعر الدخول العلوي)',
    'dc.wh.st.shelf': '{a}: صدر الإنذار عند {t}؛ مؤجل حتى {u}',
    'dc.wh.st.row': '{r}: {n} إنذارات خزائن قائمة، صدرت من {f} إلى {t}',
    'dc.wh.st.wo': '{w} مفتوح على {a} منذ {t}',
    'dc.wh.cntChN': '{n} سلاسل محتملة',
    'dc.wh.and': '{a} و{b}',
    'dc.wh.inferred': '{n} (مستنتج من {l})',
    'dc.wh.ch.label': 'تسلسل من خريطة الاعتماديات وأوقات الأحداث، وليس استنتاجًا لسبب.',
    'dc.wh.ch.head': '{a}: {e} عند {t}، الأسبق تسجيلًا',
    'dc.wh.ch.head2': '{a}: {e} عند {t}، الأول في هذه السلسلة',
    'dc.wh.ch.level': 'مستوى الأدلة: {x}',
    'dc.wh.ch.agree': 'التوقيت والروابط المعلنة متوافقة',
    'dc.wh.ch.assumed': 'التوقيت متوافق، والروابط مفترضة',
    'dc.wh.ch.unclear': 'التوقيت غير واضح',
    'dc.wh.ch.f': 'تلاه',
    'dc.wh.ch.q': 'في الثانية نفسها',
    'dc.wh.ch.s': 'على المسار نفسه',
    'dc.wh.ch.c': 'أقرب من أن يُرتّب مع الأسبق تسجيلًا',
    'dc.wh.ch.to': '{a} إلى {b}',
    'dc.wh.ch.cross': 'الدخول فوق {l} °م',
    'dc.wh.ch.resp': 'استجابة، من {f} إلى {t}: {e} (المصدر الاحتياطي، بدأ بإشارة مفاتيح التحويل؛ ورابط التحكم هذا ليس في الخريطة)',
    'dc.wh.ch.sibNone': '{l}، على الحلقة نفسها (مفترض)، لا تظهر أي تجاوز لحد الدخول في هذه النافذة.',
    'dc.wh.ch.sibSome': '{h}، على الحلقة نفسها (مفترض): {n} خزائن تجاوزت حد الدخول في هذه النافذة.',
    'dc.wh.ch.path': '{a} في المنبع من {b}',
    'dc.wh.ch.dis': 'لا تصح إذا: {x}',
    'dc.wh.ch.disCool': 'حدث في {h} قبل {t} (فُحص منذ {f})؛ ولا يمكن فحص نصف حلقة المياه المبردة هنا: لا توجد نقاط مضخات أو صمامات متصلة',
    'dc.wh.ch.disPower': 'حدث على {l} قبل {t} في سجلات الأجهزة',
    'dc.wh.ch.disInf': '(ليس لـ {n} سجل خاص به: مستنتج من {l})',
    'dc.wh.ch.links': 'التوقيت لكل رابط',
    'dc.wh.ch.assumedN': '{n} من {m} روابط مفترضة',
    'dc.wh.ch.evidence': 'الأدلة',
    'dc.wh.ch.none': 'لا سلسلة: لا تغير في المنبع على هذا المسار داخل النافذة.',
    'dc.wh.ch.stand': 'لا سلسلة تمر بـ {a} في هذه النافذة.',
    'dc.wh.ch.before': 'لا سلسلة داخل هذه النافذة: فُصل {a} عند {t}، قبلها؛ وتبدأ السلسلة منه خارج النافذة.',
    'dc.wh.ch.stale': 'لا سلسلة: {s} قديم في هذه النافذة، فلا يمكن ترتيب الوقت على مساره.',
    'dc.wh.ch.ruled': 'غير معروضة: سلسلة من {a} ({e} عند {t})؛ {b} عند {tb} يسبقها على مسارها نفسه، وهو شرط "لا تصح إذا" الخاص بها.',
    'dc.wh.sh.tripped': 'فُصل',
    'dc.wh.sh.air': 'إنذار هواء الإمداد',
    'dc.wh.sh.inlet': 'إنذار الدخول',
    'dc.wh.lk.n2': 'مرتّب في {o} من {m} روابط',
    'dc.wh.lk.nSame': '{n} في الثانية نفسها (ساعات أجهزة دقتها 1 ث)',
    'dc.wh.lk.nClose': '{n} أقرب من أن يُرتّب',
    'dc.wh.lk.nNone': '{n} بلا حدث عند أحد طرفيه',
    'dc.wh.lk.n0': 'لا رابط له أحداث عند طرفيه ({n} من {m} بلا حدث عند أحد طرفيه)',
    'dc.wh.lk.e2e': 'من الطرف إلى الطرف: {a} {ta} إلى {b} {tb}، الفارق {g}، {s} ({u})',
    'dc.wh.lk.ordW': 'مرتّب',
    'dc.wh.lk.sameW': 'الثانية نفسها',
    'dc.wh.lk.closeW': 'أقرب من أن يُرتّب',
    'dc.wh.lk.devU': 'ساعات أجهزة دقتها 1 ث',
    'dc.wh.lk.unc': 'عدم اليقين {u}',
    'dc.wh.lk.assumed': 'الرابط مفترض',
    'dc.wh.lk.both': 'العقدة والرابط مفترضان',
    'dc.wh.lk.contents': 'خزائنها ونقطة هواء الإمداد',
    'dc.wh.lk.noneUp': 'لا حدث عند هذا الطرف (الأعلى)',
    'dc.wh.lk.noneDown': 'لا حدث عند هذا الطرف (الأدنى)',
    'dc.wh.lk.noneInf': 'لا حدث عند هذا الطرف (سجلات {n} مستنتجة من {l})',
    'dc.wh.lk.ord': 'مرتّب: {a} {ta}، {b} {tb}، الفارق {g} ({u})',
    'dc.wh.lk.same': 'الثانية نفسها (ساعات أجهزة دقتها 1 ث): {a} {ta}{v} و{b} {tb}',
    'dc.wh.lk.rev': 'سُجل الطرف الأدنى أولًا: {b} {tb}، {a} {ta}{v}',
    'dc.wh.lk.close': 'أقرب من أن يُرتّب: {a} {ta} و{b} {tb}، الفارق {g} ({u})',
    'dc.wh.lk.via': ' (عبر {n})',
    'dc.wh.ung.conn': 'غير متصل',
    'dc.wh.ung.assumed': 'روابط مفترضة',
    'dc.wh.ung.timing': 'التوقيت',
    'dc.wh.ung.plant': 'استجابة المحطة ليست في السجلات',
    'dc.wh.ung.clocks': 'الساعات',
    'dc.wh.ung.past': 'الحالات السابقة',
    'dc.wh.un.stale': '{s}: {a} لا بيانات منذ {t} (مستشعر الدخول العلوي)',
    'dc.wh.un.nc': 'غير متصل في هذا الموقع: {l}',
    'dc.wh.un.util': 'سبب فقدان الشبكة العامة خارج بيانات هذا الموقع',
    'dc.wh.un.cooling': 'أحداث جانب التبريد خلال النقل لمدة {d} ليست في سجلات هذا العرض (لا سجل لمبرد أو مضخة أو وحدة تبريد في BMS)',
    'dc.wh.un.loop': 'درجة حرارة إمداد الحلقة وفرق الضغط والتدفق غير متصلة',
    'dc.wh.un.amb': 'درجة الحرارة الخارجية غير متصلة',
    'dc.wh.un.src': 'المصادر التي فُحصت: {l}',
    'dc.wh.un.see': 'لا ترى الخريطة: إجراءً يدويًا لم يسجله أحد، أو حدثًا في تقنية المعلومات، أو أي شيء قبل مدخل الشبكة العامة {u}',
    'dc.wh.un.ctrl': 'روابط التحكم ليست في الخريطة: نقاط الضبط، والتسلسلات، وإشارة تشغيل المحركات من مفاتيح التحويل، والتعشيقات',
    'dc.wh.un.assumedOn': 'روابط مفترضة على هذا المسار: {l}',
    'dc.wh.un.assumedNone': 'لا رابط مفترضًا على هذا المسار',
    'dc.wh.un.brk': 'مواضع القواطع: {x}؛ وموضع {a} مفترض',
    'dc.wh.un.map': 'خريطة بتاريخ {d} (قبل {n} يومًا من الساعة)، لم تُفحص في الموقع؛ {a} من {m} روابط مفترضة',
    'dc.wh.un.fresh': 'كل مصدر فُحص أبلغ في هذه النافذة (إنذارات BMS بإشعار حدث واتجاهاته كل {bt} ث، وEPMS بإشعار حدث، وDCIM كل {d} ث؛ ويرسل CAFM السجلات حين يدخلها شخص)',
    'dc.wh.un.qual': 'جودة الوقت لكل مصدر: {x}',
    'dc.wh.qd.dev': 'سجلات السلّم (مفاتيح التحويل وUPS ووحدات تحكم المولدات): وقت الجهاز، عدم يقين {n} ث (مفترض)',
    'dc.wh.qd.trend': 'خطوة "تسلّم الحمل" في السلّم: مشتقة من حالة مفاتيح التحويل (عداد جودة الطاقة يوقّت التعافي؛ لا يوجد في هذا الموقع، مفترض)',
    'dc.wh.qd.min': 'تجاوزات الحدود: سجل الدقائق، تأخر حتى {n} ث (مفترض)',
    'dc.wh.qd.bms': 'إنذارات BMS: إشعار حدث إنذار BACnet، يصل خلال {n} ث (مفترض)',
    'dc.wh.qd.bmsT': 'قراءات اتجاه BMS: كل {n} ث؛ ومنها تُقرأ "آخر قراءة ضمن الحدود" (مفترض)',
    'dc.wh.qd.epms': 'إنذارات EPMS وحالاته: إشعار حدث من الأجهزة، يصل خلال {n} ث (مفترض)',
    'dc.wh.qd.dcim': 'إنذارات DCIM: وقت القراءة، تأخر حتى {n} ث، فترة الاستطلاع المعلنة (مفترض)',
    'dc.wh.qd.ack': 'الإقرارات: وقت الخادم عند الضغط، عدم يقين {n} ث (مفترض)',
    'dc.wh.qd.cmms': 'أوقات CAFM: يدخلها شخص، عدم يقين {n} د (مفترض)',
    'dc.wh.un.mech': 'لم يكن للوحة الميكانيكية ({a}) تغذية من {f} إلى {t} (مستنتج من {l} في السلّم)؛ وما فعلته المبردات والمضخات ووحدات التبريد حينها ليس في السجلات',
    'dc.wh.un.air': 'جانب الهواء: وحدات تبريد القاعة ليست في الخريطة؛ وتقوم نقطة هواء الإمداد في القاعة مقامها',
    'dc.wh.un.chAfter': 'بعد الفصل عند {t} تحفظ السجلات عند {n} المحطة عند N+{x} ({r} قيد التشغيل: {l}؛ {s} في الاحتياط: {m})؛ وأحمال المبردات الأخرى ونقاط ضبطها وأوقات تشغيلها ليست في السجلات',
    'dc.wh.un.chFault': 'سجل أعطال {a} نفسه غير متصل؛ ويذكر سجل BMS سبب الفصل: {r}',
    'dc.wh.un.chFault0': 'سجل أعطال {a} نفسه غير متصل',
    'dc.wh.un.clock': 'مزامنة الساعات بين الأجهزة: NTP أو PTP غير معروف في هذا الموقع.',
    'dc.wh.un.clock2': 'سجلا جهاز واحد في ثانيتين مختلفتين مرتّبان{x}؛ وسجلا جهازين في الثانية نفسها يُقرآن "الثانية نفسها"',
    'dc.wh.un.clockX': ' (الرابطان المرتّبان عند {t} يقارنان سجلين لوحدة تحكم مفتاح التحويل نفسها)',
    'dc.wh.un.past': 'حالات سابقة استُخدمت هنا: {l}',
    'dc.wh.un.chBefore': '{a} متاح قبل {t}، ومفصول من {t} (من سجل إنذاره)',
    'dc.wh.un.hallBoth': '{h} على التغذيتين عند {t} (بدأت نافذة {a} عند {w})',
    'dc.wh.un.hallOne': '{h} على التغذية {f} من {w} ({a} في نافذته)',
    'dc.wh.sp.head': 'تراجع الاحتياطي والأعمال المفتوحة على هذا المسار، الحالة عند {t}، وليست توقعًا',
    'dc.wh.sp.headSite': 'تراجع الاحتياطي والأعمال المفتوحة في الموقع، الحالة عند {t}، وليست توقعًا',
    'dc.wh.sp.none': 'لا شيء مسجل على هذا المسار عند {t}؛ المصادر التي فُحصت: {l}.',
    'dc.wh.pt.ch': 'المبردات: {a} من {n} متاحة، N+{x} عند {t}؛ {d}',
    'dc.wh.pt.wo': '{w} مفتوح ({a})',
    'dc.wh.pt.ats': '{l} على الشبكة العامة منذ إعادة التحويل عند {t}',
    'dc.wh.pt.gens': 'المولدات: {a} من {n} في وضع الاستعداد، N+{x}',
    'dc.wh.pt.ups': '{u}: \u200f{s} من {n} سلاسل بطاريات، استقلالية {m} د عند الحمل الحالي',
    'dc.wh.pt.win': '{a} في نافذته حتى {t} ({w})',
    'dc.wh.pt.room': '{h}: {f}',
    'dc.wh.pt.feeds2': 'على التغذيتين',
    'dc.wh.pt.feeds1': 'على التغذية {f} وحدها',
    'dc.wh.pt.cool0': 'لا هامش تبريد ما دام إنذارها الحراري قائمًا (قاعدة، وليس رقمًا مقيسًا)',
    'dc.wh.pt.alarms': '{n} إنذارات',
    'dc.inv.r4': 'العلوي {t}، الأوسط {m}، السفلي {b} °م · الخروج {o} °م · الشريطان A {a}، B {bk} ك.و',
    'dc.inv.evT': 'القراءات عند {t}',
    'dc.inv.evSrc': 'سجل الخزانة، DCIM',
    'dc.inv.evIn': 'الدخول، العلوي · الأوسط · السفلي',
    'dc.inv.evOut': 'الخروج (الخلفي)',
    'dc.inv.evStr': 'الشريطان',
    'dc.inv.evStrV': 'A {a} ك.و · B {b} ك.و',
    'dc.inv.evFeeds': 'التغذيتان A وB',
    'dc.inv.feed': 'التغذية {f}:',
    'dc.inv.feedOn': 'في الخدمة',
    'dc.inv.feedWin': 'ضمن نافذة الصيانة',
    'dc.inv.noTop': 'لا بيانات',
    'dc.inv.find': 'النتيجة',
    'dc.inv.fTop': 'الدخول العلوي {t} °م، فوق الموصى به {hi} °م؛ الأوسط {m} °م؛ السفلي {b} °م؛ الخروج {o} °م.',
    'dc.inv.fTopOk': 'الدخول العلوي {t} °م، ضمن الموصى به {hi} °م؛ الأوسط {m} °م؛ السفلي {b} °م؛ الخروج {o} °م.',
    'dc.inv.fStale': 'الدخول العلوي لا يرسل قراءات منذ {t}؛ الأوسط {m} °م؛ السفلي {b} °م؛ الخروج {o} °م.',
    'dc.inv.fSlots': 'أعلى الخزانة، عند المستشعر الدافئ: {s}.',
    'dc.inv.fLoad': 'الحمل {k} ك.و: التغذية A {a} ك.و، التغذية B {b} ك.و.',
    'dc.inv.fRank': 'الأدفأ رقم {n} من {m} خزانة في الصف {r}.',
    'dc.inv.u1': 'U{a}',
    'dc.inv.uN': 'U{a} إلى U{b}',
    'dc.inv.k.server': 'خادم',
    'dc.inv.k.switch': 'مبدّل شبكة',
    'dc.inv.k.patch': 'لوحة توصيل',
    'dc.inv.k.blank': 'لوح تغطية',
    'dc.inv.k.cable': 'منظم كابلات',
    'dc.inv.proc': 'إجراء الموقع لهذا الإنذار',
    'dc.inv.procI': 'مُعد في EKO لكل نوع إنذار من إجراءات التشغيل في الموقع (نص تجريبي)',
    'dc.inv.woT': 'أوامر العمل على هذه الخزانة',
    'dc.inv.woNone': 'لا أوامر عمل على هذه الخزانة',
    'dc.inv.woC': 'إصلاح تصحيحي',
    'dc.inv.woP': 'صيانة مخططة',
    'dc.inv.woClosed': 'مغلق',
    'dc.inv.rep': 'الإصلاح {d}',
    'dc.inv.mttr': 'متوسط مدة أمر العمل (من الطلب إلى الإغلاق) لهذا الأصل، آخر 90 يومًا: {m} ({n} أوامر)',
    'dc.inv.mttr1': 'متوسط مدة أمر العمل (من الطلب إلى الإغلاق) لهذا الأصل، آخر 90 يومًا: {m} (أمر واحد)',
    'dc.inv.rack': 'تفاصيل الخزانة',
    'dc.inv.c5s': 'معبأ من هذا المسار. يرسل EKO طلبًا إلى CAFM ولا يكتب شيئًا إلى المنشأة.',
    'dc.inv.fAsset': 'الأصل',
    'dc.inv.fAssetV': 'الصف {r}، {hall}',
    'dc.inv.fAlarm': 'الإنذار',
    'dc.inv.fAlarmV': '{a}، منذ {t}',
    'dc.inv.fPri': 'الأولوية',
    'dc.inv.fReadV': 'العلوي {t} °م، الأوسط {m} °م، السفلي {b} °م، الخروج {o} °م؛ الشريطان A {a} ك.و، B {bk} ك.و',
    'dc.inv.fProc': 'إجراء الموقع',
    'dc.inv.fCfd': 'سيناريو CFD',
    'dc.inv.fCfd0': 'لم يُفتح أي سيناريو',
    'dc.inv.fNote': 'ملاحظة للفني (اختيارية)',
    'dc.inv.submit': 'إرسال الطلب',
    'dc.inv.woQ': 'إرسال هذا الطلب إلى CAFM؟',
    'dc.inv.woQP': 'الأولوية: {p}',
    'dc.inv.woQA': 'اضغط مرة أخرى للإرسال',
    'dc.inv.woIs': '{w}: {s}',
    'dc.inv.woDone': 'أُنشئ {w}، الحالة: مطلوب',
    'dc.inv.rSub': 'أُرسل {t}',
    'dc.inv.r5': '{w} · {p} · الاستحقاق خلال {h} س · طلب لنظام CAFM (محاكاة في هذا العرض)',
    'dc.inv.r6': 'أُغلق {w} {t} · زال الإنذار {c} بمستشعر الخزانة',
    'dc.inv.endCf': 'إنهاء التحقيق؟ لن تُرسل الملاحظة للفني. اضغط مرة أخرى',
    'dc.inv.cmmsT': '{w} في CAFM',
    'dc.inv.lastRead': 'آخر قراءة {t}، كل {m} د',
    'dc.inv.tk.req': 'مطلوب',
    'dc.inv.tk.reqS': 'من EKO، من هذا التحقيق',
    'dc.inv.tk.acc': 'مقبول',
    'dc.inv.tk.accS': 'من مخطط الصيانة، في CAFM',
    'dc.inv.tk.prog': 'قيد التنفيذ',
    'dc.inv.tk.progS': 'الفني في الموقع',
    'dc.inv.tk.done': 'أُنجز العمل',
    'dc.inv.tk.doneS': 'ملاحظة الفني من CAFM',
    'dc.inv.tk.normal': 'عاد إلى الطبيعي',
    'dc.inv.tk.normalS': 'يقرأ مستشعر DCIM دون {l} °م، أزالته قاعدة المصدر',
    'dc.inv.tk.normalSrc': 'أزالته قاعدة المصدر',
    'dc.inv.tk.closed': 'مغلق',
    'dc.inv.tk.closedS': 'في CAFM',
    'dc.inv.play': 'تشغيل الإغلاق (تجريبي)',
    'dc.inv.playTip': 'يعرض بوتيرة ثابتة الخطوات التي يبلغ عنها CAFM والمنشأة؛ أوقات تجريبية بعد ساعة الشاشة',
    'dc.inv.playing': 'تشغيل الخطوة {n} من {m}',
    'dc.inv.demoPb': 'عرض تجريبي',
    'dc.inv.demoTip': 'الإغلاق عرض تجريبي بخطوات وأوقات مفترضة بعد ساعة الشاشة. لم يُرسل شيء إلى CAFM أو إلى المنشأة. إعادة تحميل لوحة المعلومات تعيده.',
    'dc.inv.openC': 'فتح في CAFM',
    'dc.inv.openCTip': 'يفتح سجل أمر العمل (في هذا العرض، بطاقة الخزانة)',
    'dc.inv.owns': 'يملك CAFM أمر العمل: القبول والتعديل والإلغاء تتم فيه. يقرأ EKO الحالة.',
    'dc.inv.alT': 'الإنذار',
    'dc.inv.alStill': 'ما زال نشطًا · يزول عندما يقرأ مستشعر الخزانة دون {l} °م',
    'dc.inv.alStillSrc': 'ما زال نشطًا · يزيله نظام المصدر',
    'dc.inv.alClr': 'زال {t} بمستشعر الخزانة',
    'dc.inv.stCleared': 'زال {t}',
    'dc.inv.tileClr': 'من الصدور {t} حتى الزوال',
    'dc.inv.tr3': 'الدخول العلوي، آخر 3 ساعات',
    'dc.inv.closeSum': 'زمن الإصلاح لـ {w}: {r}. متوسط مدة أمر العمل (من الطلب إلى الإغلاق) لـ {a}، آخر 90 يومًا، تصحيحي: {m} ({n} مغلق)',
    'dc.tg.floodT': 'تدفق إنذارات عند {t}:',
    'dc.tg.floodNow': 'تدفق إنذارات الآن، منذ {t}:',
    'dc.tg.floodN': '{n} إنذارًا جديدًا خلال 10 د (خط التدفق {f})',
    'dc.tg.quiet': 'هادئ الآن',
    'dc.tg.last10N': 'آخر 10 د: {n} جديدة',
    'dc.tg.shown': '{a} إنذارًا نشطًا معروضة في {g} مشكلات',
    'dc.tg.shown1': '{a} إنذارًا نشطًا معروضة في مشكلة واحدة',
    'dc.tg.floodE': 'تدفق سابق عند {t}:',
    'dc.tg.floodEN': '{n} إنذارًا جديدًا خلال 10 د (خط التدفق {f})، زال منذ ذلك',
    'dc.tg.floodI1': 'خط التدفق: أكثر من {f} إنذارات جديدة خلال 10 دقائق لمشغل واحد، وفق تعريف إدارة الإنذارات في ISA-18.2. إعداد للموقع.',
    'dc.tg.floodI2': 'المشكلة فصل في المنبع مع الإنذارات التي صدرت بعده في القاعة نفسها، أو إنذار واحد بمفرده. يبقى كل إنذار في القائمة وفي العدّ؛ لا يُخفى شيء.',
    'dc.tg.floodI3': 'معدودة حسب وقت الصدور.',
    'dc.tg.glWas': '{k} من {n} {p} صدر بعد فصل {a}',
    'dc.tg.glWere': '{k} من {n} {p} صدرت بعد فصل {a}',
    'dc.tg.lone1': '1 بمفرده',
    'dc.tg.loneN': '{c} بمفردها',
    'dc.tg.h10': 'آخر 10 دقائق',
    'dc.tg.h10v': '{n} إنذار، خط التدفق {f}',
    'dc.tg.hFl': 'التدفق',
    'dc.tg.hFlv': '{n} إنذارًا خلال الدقائق العشر حتى {t}',
    'dc.tg.hFlE': ' · سابق {n} حتى {t}',
    'dc.tg.hSt': 'قائم',
    'dc.tg.hSh': 'مؤجلة',
    'dc.tg.hStv': '{a}، {d}',
    'dc.tg.hShv': '{a} حتى {t}',
    'dc.tg.none0': 'لا يوجد',
    'dc.tg.ageH': '{n} س',
    'dc.tg.ageD': '{n} يوم',
    'dc.tg.footSh': 'مؤجلة {n}',
    'dc.tg.footSu': 'مكبوتة أثناء الصيانة {n}',
    'dc.tg.footCl': 'زالت في هذه المناوبة {n} ({w})',
    'dc.tg.shT': 'مؤجلة',
    'dc.tg.shRange': 'مؤجل من {f} إلى {to}، {d}',
    'dc.tg.shStart': 'بدأ {t} · منذ {d}',
    'dc.tg.shUntil': 'مؤجل حتى {t}: {why}',
    'dc.tg.winI': '{f} إلى {to}. خارج الخدمة بموجب {wo}؛ والإنذار في المصب منه مكبوت بالتصميم ما دام ذلك قائمًا. كلاهما مسجل ويمكن عرضه (الزر يظهرهما) ويعودان عند {to}.',
    'dc.tg.supLine': 'مكبوتة أثناء الصيانة: {n} (نافذة {a} من {f} إلى {to}، {wo})',
    'dc.tg.supShow': 'إظهار المكبوتة',
    'dc.tg.supHide': 'إخفاء المكبوتة',
    'dc.tg.supT': 'مكبوتة، نافذة صيانة',
    'dc.tg.oos': 'خارج الخدمة',
    'dc.tg.byDesign': 'مكبوت حسب التصميم',
    'dc.tg.started': 'بدأ {t} · منذ {d}',
    'dc.tg.supKid': 'إنذار واحد صدر بعده في القاعة نفسها',
    'dc.tg.clT': 'زالت في هذه المناوبة',
    'dc.tg.clMeta': '{n} إنذارًا · {w}',
    'dc.tg.clBy': '{t} انقطاع الشبكة العامة',
    'dc.tg.clI': 'صدرت وزالت خلال انقطاع الشبكة، من سجل الإنذارات؛ ليست ضمن الأعداد النشطة.',
    'dc.tg.clRow': 'من {f} إلى {to} ({d})',
    'dc.tg.clDev': 'الأجهزة: {n}',
    'dc.tg.cl.util': 'انقطاع الشبكة العامة',
    'dc.tg.cl.battery': 'UPS على البطارية',
    'dc.tg.cl.ats': 'مفتاح التحويل على المولدات',
    'dc.tg.cl.gen': 'المولد يعمل',
    'dc.tg.secs': '{s} ث',
    'dc.tg.mins': '{m} د {s} ث',
    'dc.tg.ladder': 'افتح التسلسل',
    'dc.tg.selG': 'المحدد: {a} و{n} إنذارًا بعد فصله',
    'dc.tg.selOne': 'المحدد: {a}',
    'dc.tg.selNone': '{a}: ليس في النموذج',
    'dc.pq.t': 'جودة الطاقة',
    'dc.pq.last': 'آخر 24 ساعة',
    'dc.pq.i1': '**ما يفعله EKO:** يقرأ قائمة الأحداث وقيم الدقائق العشر التي تحفظها عدادات جودة الطاقة في EPMS، ويجمع الأحداث التي وصلت إلى عدة مغذيات خلال ثانيتين في اضطراب واحد، ويعد تكرار الحدث الصغير نفسه ضجيجا، ويضع كل حدث على منحنى ITIC وفئات IEEE 1159.',
    'dc.pq.i2': '**ما لا يفعله EKO:** لا حماية ولا تحويل، ولا أي إجراء خلال أجزاء من الثانية (يقرأ EKO نظام EPMS كل 60 ث)، ولا تخزين لأشكال الموجة: تبقى التسجيلات في نظام مراقبة الطاقة.',
    'dc.pq.i3': '**المصدر:** عدادات جودة الطاقة في EPMS على {f}. أوقات الأحداث هي أوقات العدادات نفسها.',
    'dc.pq.i4': '**القراءة:** {a}، جمعت في {b}.',
    'dc.pq.find': 'نتيجة',
    'dc.pq.findTip': 'نتيجة وليست إنذارا: المغذيات مقيسة قبل أجهزة UPS ذات التحويل المزدوج.',
    'dc.pq.news1': 'حدث واحد خارج غلاف ITIC: {e}، وصل إلى {f}.',
    'dc.pq.newsN': '{c} خارج غلاف ITIC: {e}.',
    'dc.pq.newsOk': 'لا يوجد حدث خارج غلاف ITIC.',
    'dc.pq.ride': 'حملت {u} حمل تقنية المعلومات على البطارية من {a} إلى {b} (سجلات UPS). العدادات قبل أجهزة UPS؛ لا عداد عند مخارج UPS.',
    'dc.pq.rideNo': 'حالة UPS عند {t} غير موجودة في السجلات. العدادات قبل أجهزة UPS؛ لا عداد عند مخارج UPS.',
    'dc.pq.and': ' و',
    'dc.pq.sep': '، ',
    'dc.pq.n.sag.1': 'انخفاض واحد',
    'dc.pq.n.sag.2': 'انخفاضان',
    'dc.pq.n.sag.n': '{n} انخفاضات',
    'dc.pq.n.sag.m': '{n} انخفاضا',
    'dc.pq.n.swell.1': 'ارتفاع واحد',
    'dc.pq.n.swell.2': 'ارتفاعان',
    'dc.pq.n.swell.n': '{n} ارتفاعات',
    'dc.pq.n.swell.m': '{n} ارتفاعا',
    'dc.pq.n.int.1': 'انقطاع واحد',
    'dc.pq.n.int.2': 'انقطاعان',
    'dc.pq.n.int.n': '{n} انقطاعات',
    'dc.pq.n.int.m': '{n} انقطاعا',
    'dc.pq.n.tra.1': 'حدث عابر واحد',
    'dc.pq.n.tra.2': 'حدثان عابران',
    'dc.pq.n.tra.n': '{n} أحداث عابرة',
    'dc.pq.n.tra.m': '{n} حدثا عابرا',
    'dc.pq.n.ev.1': 'حدث واحد',
    'dc.pq.n.ev.2': 'حدثان',
    'dc.pq.n.ev.n': '{n} أحداث',
    'dc.pq.n.ev.m': '{n} حدثا',
    'dc.pq.n.mev.1': 'حدث واحد من العدادات',
    'dc.pq.n.mev.2': 'حدثان من العدادات',
    'dc.pq.n.mev.n': '{n} أحداث من العدادات',
    'dc.pq.n.mev.m': '{n} حدثا من العدادات',
    'dc.pq.n.row.1': 'صف واحد',
    'dc.pq.n.row.2': 'صفين',
    'dc.pq.n.row.n': '{n} صفوف',
    'dc.pq.n.row.m': '{n} صفا',
    'dc.pq.n.feed.1': 'مغذ واحد',
    'dc.pq.n.feed.2': 'مغذيين',
    'dc.pq.n.feed.n': '{n} مغذيات',
    'dc.pq.n.feed.m': '{n} مغذيا',
    'dc.pq.n.time.1': 'مرة واحدة',
    'dc.pq.n.time.2': 'مرتين',
    'dc.pq.n.time.n': '{n} مرات',
    'dc.pq.n.time.m': '{n} مرة',
    'dc.pq.syn': 'الملخص، آخر 24 ساعة',
    'dc.pq.synI': 'لكل مغذ، أحداث العداد نفسه في آخر 24 ساعة. الاضطراب الذي وصل إلى عدة مغذيات يحسب على كل منها. أعلى THD للجهد يستبعد قيم الدقائق العشر التي احتوت حدثا (يعلمها العداد).',
    'dc.pq.c.feed': 'المغذي',
    'dc.pq.c.events': 'الأحداث',
    'dc.pq.c.worst': 'أسوأ حدث',
    'dc.pq.c.vmax': 'أعلى THD للجهد',
    'dc.pq.c.verdict': 'الحكم',
    'dc.pq.worstTip': '{t}، {d}، عند {w}',
    'dc.pq.vOk': 'لا يوجد حدث خارج غلاف ITIC',
    'dc.pq.vOut': '{c} خارج الغلاف: {e}',
    'dc.pq.vUps': 'UPS على البطارية، وحمل حمل تقنية المعلومات',
    'dc.pq.none': 'لا شيء',
    'dc.pq.noVal': 'لا قيمة',
    'dc.pq.itic': 'منحنى ITIC',
    'dc.pq.iticI': '**منحنى ITIC (CBEMA):** غلاف تحمل الجهد الذي ينشره مجلس صناعة تقنية المعلومات لأجهزة تقنية المعلومات (مراجعة 2000). داخل الغلاف يتوقع أن تستمر الأجهزة في العمل.\n**هنا:** مرسوم مرجعا لمغذيات {v} فولت و{hz} هرتز؛ المنحنى مكتوب لأجهزة 120 فولت و60 هرتز، لذلك المدد بالثواني وليس بالدورات.\n**النقاط:** نقطة لكل حدث، أو نقطة واحدة لعدة مغذيات أو تكرارات بالعمق والطول نفسيهما.',
    'dc.pq.xAx': 'المدة (مقياس لوغاريتمي)',
    'dc.pq.yAx': 'الجهد، % من الاسمي',
    'dc.pq.rProh': 'المنطقة المحظورة',
    'dc.pq.rNoInt1': 'منطقة',
    'dc.pq.rNoInt2': 'بلا انقطاع',
    'dc.pq.rNoDmg': 'منطقة بلا ضرر',
    'dc.pq.to500': 'الخط الأعلى يرتفع حتى 500 % (أقل من 1 م ث)',
    'dc.pq.ty.sag': 'انخفاض',
    'dc.pq.ty.swell': 'ارتفاع',
    'dc.pq.ty.int': 'انقطاع',
    'dc.pq.ty.tra': 'عابر',
    'dc.pq.cl.inst': 'آني',
    'dc.pq.cl.mom': 'لحظي',
    'dc.pq.cl.temp': 'مؤقت',
    'dc.pq.cl.sus': 'مستمر',
    'dc.pq.cl.uv': 'انخفاض جهد طويل',
    'dc.pq.cl.ov': 'ارتفاع جهد طويل',
    'dc.pq.cl.imp': 'نبضي',
    'dc.pq.typeCl': '{t}، {c}',
    'dc.pq.onsetUv': 'بعد انخفاض في الجهد',
    'dc.pq.in': 'داخل',
    'dc.pq.out': 'خارج',
    'dc.pq.inL': 'داخل الغلاف',
    'dc.pq.outL': 'خارج الغلاف',
    'dc.pq.k.feed': 'المغذي',
    'dc.pq.k.time': 'الوقت',
    'dc.pq.k.dur': 'المدة',
    'dc.pq.k.res': 'الجهد المتبقي',
    'dc.pq.k.peak': 'ذروة الجهد',
    'dc.pq.k.ph': 'الأطوار',
    'dc.pq.k.itic': 'ITIC',
    'dc.pq.k.src': 'المصدر',
    'dc.pq.k.rep': 'تكرر {c}، من {f} إلى {l}',
    'dc.pq.ev': 'الأحداث',
    'dc.pq.evI': '**التجميع:** الأحداث التي تبدأ خلال ثانيتين من بعضها على عدة مغذيات اضطراب واحد، يظهر مرة واحدة مع المغذيات التي وصل إليها (كما يفعل تجميع الإنذارات).\n**الضجيج:** تكرار الحدث الصغير نفسه على مغذ واحد (العمق ضمن نقطتين، والطول ضمن 20 م ث، داخل الغلاف) صف واحد مع العدد.\n**النوع:** فئة IEEE 1159 حسب الطول، عند {hz} هرتز.',
    'dc.pq.e.time': 'الوقت',
    'dc.pq.e.feed': 'المغذي',
    'dc.pq.e.type': 'النوع',
    'dc.pq.e.dur': 'المدة',
    'dc.pq.e.mag': 'المقدار',
    'dc.pq.e.itic': 'ITIC',
    'dc.pq.e.grp': 'مجمع مع',
    'dc.pq.e.links': 'روابط',
    'dc.pq.res': '{v} % متبق',
    'dc.pq.peak': '{v} % ذروة',
    'dc.pq.grpRep': 'تكرر × {n}',
    'dc.pq.grpOpen': 'إظهار أحداث {t}',
    'dc.pq.grpClose': 'إخفاء أحداث {t}',
    'dc.pq.wave': 'شكل الموجة',
    'dc.pq.waveL': 'شكل الموجة في EPMS',
    'dc.pq.waveTip': 'يفتح تسجيل العداد في نظام مراقبة الطاقة؛ لا ينسخ EKO أشكال الموجة. غير متصل في العرض التجريبي.',
    'dc.pq.wh': 'ماذا حدث',
    'dc.pq.whTip': 'ماذا حدث حول {t}',
    'dc.pq.today': 'اليوم، {d}',
    'dc.pq.h': 'التوافقيات، قيم الدقائق العشر',
    'dc.pq.hI': '**THD:** التشوه التوافقي الكلي للجهد وللتيار، قيم الدقائق العشر (تجميع IEC 61000-4-30) على مدى 24 ساعة. القيمة التي احتوت انخفاضا أو ارتفاعا أو انقطاعا معلمة وتظهر فجوة.\n**IEEE 519:** الحدود تنطبق عند نقطة الربط المشتركة (مدخل الشبكة {a}): THD للجهد {v} % لقضيب بجهد 1 كيلوفولت أو أقل؛ وتشوه التيار (TDD) {i} % عندما تكون نسبة قصر الدائرة أقل من 20. مرسومة مرجعا، وحد الموقع يؤكد لاحقا.\n**التيار:** تعرض هذه الصفحة THD للتيار كما تحفظه العدادات. يضع IEEE 519 حده على TDD، مقيسا إلى أقصى تيار طلب في الموقع؛ سيعرض EKO قيمة TDD عندما يعطي الموقع ذلك التيار.',
    'dc.pq.hV': 'THD للجهد، 24 ساعة',
    'dc.pq.hC': 'THD للتيار، 24 ساعة',
    'dc.pq.hMax': 'الأعلى',
    'dc.pq.hAt': '{v} % عند {t}',
    'dc.pq.refV': 'مرجع IEEE 519 {v} %، وحد الموقع يؤكد لاحقا',
    'dc.pq.refI': 'مرجع TDD في IEEE 519 {v} % عند نقطة الربط المشتركة، وحد الموقع يؤكد لاحقا',
    'dc.pq.refVL': 'مرجع {v} %',
    'dc.pq.refIL': 'مرجع TDD {v} %',
    'dc.pq.noPcc': 'IEEE 519 ينطبق عند {a}',
    'dc.pq.ms': '{v} م ث',
    'dc.pq.s': '{v} ث',
    'dc.pq.mins': '{m} د {s} ث',
    'dc.pq.min': '{m} د',
    'dc.ov.summary': 'حالة الموقع',
    'dc.ov.panel': 'القاعات والإنذارات',
    'dc.none': 'غير مهيأ',
    'dc.demo': 'بيانات تجريبية.',
    'dc.action': '{hall}: {n} دون إقرار في EKO',
    'dc.red.t': 'التكرار الاحتياطي',
    'dc.red.chillers': 'المبردات',
    'dc.red.generators': 'المولدات',
    'dc.red.ups': 'تغذيات UPS',
    'dc.red.halls': 'تغذيات القاعات',
    'dc.red.i': 'النقطة الملونة تعني إنذارا نشطا في المجموعة. الأخضر: توجد وحدة احتياطية ولا إنذار. الحلقة الرمادية: حالة ليست إنذارا، مثل قاعة على تغذية واحدة.',
    'dc.red.single': '{hall} على {feed} فقط',
    'dc.red.dual': 'لكل قاعة تغذيتان',
    'dc.racks': 'خزائن فوق النطاق',
    'dc.k.it': 'حمل تقنية المعلومات',
    'dc.k.pue': 'PUE، آخر 60 دقيقة',
    'dc.k.inlet': 'أعلى حرارة دخول',
    'dc.k.ups': 'زمن بطارية UPS',
    'dc.k.fuel': 'زمن الوقود',
    'dc.k.mttr': 'متوسط مدة أمر العمل (من الإنشاء إلى الإغلاق)',
    'dc.k.wue': 'WUE',
    'dc.u.min': 'دقيقة',
    'dc.u.h': 'ساعة',
    'dc.u.MW': 'م.و',
    'dc.u.kW': 'ك.و',
    'dc.u.°C': '°م',
    'dc.change': '{v} {u} عن أمس',
    'dc.same': 'دون تغيير عن أمس',
    'dc.nn.t': 'غير طبيعي الآن',
    'dc.nn.i': 'المعدات التي ليست في حالتها الطبيعية الآن: مفصولة أو متوقفة، متدهورة، قائمة منذ مدة، مستشعر لا يرسل قراءات، تحت العمل أو مؤجلة. الرمز الممتلئ: دون إقرار في EKO. المفرغ: تم الإقرار وما زال نشطا.',
    'dc.nn.tripped': 'مفصول',
    'dc.nn.stopped': 'متوقف',
    'dc.nn.degraded': 'أداء متدهور',
    'dc.nn.standing': 'قائم',
    'dc.nn.stale': 'المستشعر لا يرسل قراءات',
    'dc.nn.alarm': 'إنذار',
    'dc.nn.planned': 'مخطط',
    'dc.nn.work': 'تحت العمل',
    'dc.nn.shelved': 'مؤجل حتى {t}',
    'dc.nn.none': 'لا توجد معدات خارج حالتها الطبيعية',
    'dc.h.t': 'قاعات البيانات',
    'dc.h.i': 'لكل قاعة: حمل تقنية المعلومات من رقم التصميم، وأعلى حرارة دخول خزانة، والإنذارات النشطة. النقطة هي أعلى أولوية إنذار في القاعة. إنذارات السطح لا تحسب ضمن القاعات.',
    'dc.h.line': 'أعلى حرارة دخول {c} °م',
    'dc.h.al1': 'إنذار واحد',
    'dc.h.al': '{n} إنذارات',
    'dc.h.planned': 'تغذية {feed} فقط (مخطط)',
    'dc.h.one': 'على التغذية {feed} وحدها',
    'dc.h.band': 'أعلى حرارة دخول خزانة {c} °م، النطاق من {lo} إلى {hi}',
    'dc.h.over': '{n} خزائن فوق النطاق',
    'dc.h.dual': 'التغذيتان A وB متاحتان',
    'dc.h.single': 'تغذية {feed} فقط',
    'dc.h.room': 'متسع لإضافة {p} ك.و من الطاقة و{c} ك.و من التبريد',
    'dc.al.t': 'إنذارات الموقع، الحرجة والعالية',
    'dc.al.after': '{t} حرجة وعالية: {g} ظهرت بعد إنذار {root}؛ {other} منفرد',
    'dc.al.count': '{t} حرجة وعالية',
    'dc.al.none': 'لا توجد إنذارات حرجة أو عالية',
    'dc.al.center': 'مركز الإنذارات، {n} نشطة',
    'br14d.risk': 'إنذار حرج'
  });

  const modules = L.nav.modules;
  if(!modules.some(m => m.id === 'datacentre')){
    modules.splice(modules.findIndex(m => m.id === 'overview') + 1, 0,
      /* the entry itself opens the Overview, as in the reference; its pages are listed under it */
      { id: 'datacentre', label: 'dc.mod', icon: 'columns', pageId: 'marsa-overview', addon: true,
        subs: [ { id: 'power', label: 'dc.nav.power', pageId: 'dc-power' }, { id: 'pq', label: 'dc.nav.pq', pageId: 'dc-pq' },
          { id: 'schem', label: 'dc.nav.schem', pageId: 'dc-schem' }, { id: 'eqschem', label: 'dc.nav.eqschem', pageId: 'dc-eqschem' }, { id: 'sld', label: 'dc.nav.sld', pageId: 'dc-sld' }, { id: 'model3d', label: 'dc.nav.model3d', pageId: 'dc-model3d' },
          { id: 'thermal', label: 'dc.nav.thermal', pageId: 'dc-thermal' }, { id: 'triage', label: 'dc.nav.triage', pageId: 'dc-triage' },
          { id: 'capacity', label: 'dc.nav.capacity', pageId: 'dc-capacity' }, { id: 'cdu', label: 'dc.nav.cdu', pageId: 'dc-cdu' }, { id: 'gens', label: 'dc.nav.gens', pageId: 'dc-gens' },
          { id: 'eff', label: 'dc.nav.eff', pageId: 'dc-eff' }, { id: 'kpi', label: 'dc.nav.kpi', pageId: 'dc-kpi' },
          { id: 'cfd', label: 'dc.nav.cfd', pageId: 'dc-cfd' }, { id: 'corr', label: 'dc.nav.corr', pageId: 'dc-corr' }, { id: 'points', label: 'dc.nav.points', pageId: 'dc-points' }, { id: 'rc', label: 'dc.nav.rc', pageId: 'dc-rc' }, { id: 'health', label: 'dc.nav.health', pageId: 'dc-health' } ] });
  }
  L['dc-triage'] = { schemaVersion: 1, pageId: 'dc-triage', archetype: 'categoryLanding', site: 'marsa', askChips: [],
    widgets: [
      { id: 'summary', type: 'dcTriageSummary', grid: { x: 0, y: 0, w: 5, h: 12 } },
      { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, dock: 'full', timeline: false } },
      { id: 'panel', type: 'dcTriagePanel', grid: { x: 18, y: 0, w: 6, h: 12 } } ] };

  /* this module has its own Alarm Center page, in one place: Dashboard Setup puts it in the menu as the Alarm Center entry
     (alarmCenterPlace 'menu') or keeps it under Data Centre ('module'). In the menu, Live opens the project's alarm list,
     as the page does not read FIN yet. */
  const chosen = ((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {});
  if(chosen.alarmCenterPlace === 'menu'){
    const dcm = modules.find(m => m.id === 'datacentre'), ac = modules.find(m => m.id === 'alarm-center');
    if(dcm) dcm.subs = dcm.subs.filter(s => s.id !== 'triage');
    if(ac && chosen.mode !== 'live') ac.pageId = 'dc-triage';
  } else {
    /* inside Data Centre, or a setup that does not say: while the subpage is on, the standalone one leaves the menu, so there is one (Demo) */
    const ownCentre = (chosen.alarmCenterPlace === 'module' || chosen.mode === 'demo' || chosen.mode === 'hybrid') && (chosen.modules || []).includes('datacentre') && (!chosen.subpages || chosen.subpages.includes('datacentre.triage'));
    if(ownCentre){ const at = modules.findIndex(m => m.id === 'alarm-center'); if(at >= 0) modules.splice(at, 1); }
  }

  /* Thermal sits over the model, as the Overview does: the chooser on the start side, the halls on the end side */
  L['dc-thermal'] = { schemaVersion: 1, pageId: 'dc-thermal', archetype: 'categoryLanding', site: 'marsa', askChips: [],
    widgets: [
      { id: 'summary', type: 'dcThermalSummary', grid: { x: 0, y: 0, w: 5, h: 12 } },
      { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, dock: 'full', timeline: false } },
      { id: 'panel', type: 'dcThermalPanel', grid: { x: 18, y: 0, w: 6, h: 12 } } ] };

  /* the module's own clicks; app.js adds them to its actions without replacing any of its own */
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcHall: el => { const v = el.dataset.v !== undefined ? el.dataset.v : el.value; window.EKO.set({ dcHall: v || null, dcRow: null, dcRack: null, dcCfd: false }); },
    dcRow: el => window.EKO.set({ dcHall: el.dataset.hall || window.EKO.state.dcHall, dcRow: el.dataset.v || null, dcRack: null }),
    /* Power chain: its tab, the rack trace (a select's change) and the drawing's zoom */
    dcPcTab: el => { if(el.dataset.v === 'chain' && window.EKO_DC_RP) window.EKO_DC_RP.halt(window.EKO); window.EKO.set({ dcPcTab: el.dataset.v }); },
    /* Generators: its tabs, one set's menu and the fold under the outage */
    dcGnTab: el => window.EKO.set({ dcGnTab: el.dataset.v, dcGnMenu: null }),
    dcGnMenu: el => { const E = window.EKO; E.set({ dcGnMenu: E.state.dcGnMenu === el.dataset.v ? null : el.dataset.v }); },
    dcGnSets: () => window.EKO.set({ dcGnSets: !window.EKO.state.dcGnSets }),
    dcTrHall: el => window.EKO.set({ dcTrHall: el.value || null, dcTrRow: null, dcTrace: null }),
    dcTrRow: el => window.EKO.set({ dcTrRow: el.value || null, dcTrace: null }),
    dcTrRack: el => window.EKO.set({ dcTrace: el.value || null }),
    dcTrClear: () => window.EKO.set({ dcTrace: null, dcTrHall: null, dcTrRow: null }),
    dcThBack: () => { const E = window.EKO, from = E.state.dcThFrom; if(!from) return; E.state.dcThFrom = null; E.go('dc-' + from, 'datacentre', from); },
    dcOpenRack: el => { const E = window.EKO; E.state.dcHall = el.dataset.hall; E.state.dcRow = el.dataset.row; E.state.dcRack = null; E.go('dc-thermal', 'datacentre', 'thermal'); },
    dcZoom: el => { const z = window.EKO.state.dcZoom || 1, v = el.dataset.v;
      window.EKO.set({ dcZoom: v === 'in' ? Math.min(3, z * 1.25) : v === 'out' ? Math.max(0.5, z / 1.25) : 1 }); },
    /* the drawing's side card: a node's or a hall's, one at a time */
    dcNode: el => window.EKO.set({ dcNd: el.dataset.v, dcHc: null, dcWi: null }),
    dcHallCard: el => window.EKO.set({ dcHc: el.dataset.v, dcNd: null, dcWi: null }),
    dcCardClose: () => window.EKO.set({ dcNd: null, dcHc: null }),
    /* the page has no model of its own: the Overview opens, then the camera moves */
    dcShow: el => { const E = window.EKO, id = el.dataset.asset;
      E.go(E.overviewId(), 'overview', null);
      setTimeout(() => { if(window.EKO !== E) return; E.set({ assetSel: id, paint: id }); E.engine.flyTo(id); }, 700); },
    dcHcThermal: el => { const E = window.EKO; E.state.dcHall = el.dataset.v; E.state.dcRow = null; E.state.dcRack = null; E.go('dc-thermal', 'datacentre', 'thermal'); },
    dcHcTrace: el => window.EKO.set({ dcTrHall: el.dataset.v, dcTrRow: null, dcTrace: null, dcHc: null }),
    dcEvLadder: () => window.EKO.set({ dcEvShut: !window.EKO.state.dcEvShut }),
    dcEvShowed: () => window.EKO.set({ dcEvShowed: !window.EKO.state.dcEvShowed }),
    /* Power quality: a row's events open and close, a dot's card is pinned, and the two pages open each other */
    dcPqOpen: el => { const v = el.dataset.v || null, E = window.EKO; E.set({ dcPqOpen: E.state.dcPqOpen === v ? null : v });
      setTimeout(() => { const b = document.querySelector(`.dcPqGb[data-v="${v}"]`); if(b) b.focus(); }, 40); },
    dcPqDot: el => { const E = window.EKO, id = el.dataset.dot;
      if(E.state.dcPqPin === id){ pqUnpin(); return; }
      pqUnpin(); E.state.dcPqPin = id; el.setAttribute('aria-pressed', 'true'); pqShow(el, true); },
    dcPqWave: () => {},
    dcPqWhat: () => { const E = window.EKO; E.state.dcPcTab = 'events'; E.state.dcEvShut = false; E.go('dc-power', 'datacentre', 'power'); },
    dcPqSee: el => { const E = window.EKO; E.state.dcPqPin = null; E.state.dcPqOpen = null; E.state.dcPqFlash = el.dataset.v || null; E.go('dc-pq', 'datacentre', 'pq'); },
    /* Alarm Center: its filters, list view, open groups, row menu and acknowledging */
    /* a row selects its equipment; a second press lets it go. A linked unit is also coloured on the model and the camera
       moves to it. paint is set only then, because the app reports whatever paint names as located in the model */
    dcAlSel: el => { const E = window.EKO, a = (E.data.alarms || []).find(x => x.id === el.dataset.v);
      if(!a) return;
      const linked = !!(window.EKO_BFOCUS && window.EKO_BFOCUS.locatable(E, a.asset));
      const again = E.state.dcAlSel === a.id && (linked ? E.state.paint === a.asset : !E.state.paint);
      const prev = E.state.mkFrom;
      /* the view to go back to is the one from before the first selection */
      const view = prev && prev.for === E.state.paint ? prev.view : (!again && linked && E.back ? E.back.save() : null);
      E.set({ dcAlSel: again ? null : a.id, paint: !again && linked ? a.asset : null, mkFrom: !again && linked ? { for: a.asset, view } : null, dcAlMenu: null });
      if(again){ if(E.back) E.back.fly(view); }
      else if(linked && E.engine && E.engine.flyTo) E.engine.flyTo(a.asset); },
    /* the investigation of one rack alarm, docked where the list is: the list stays as it was under it */
    dcInvGo: el => { const E = window.EKO, a = (E.data.alarms || []).find(x => x.id === el.dataset.v);
      if(!a || !rackOf(E, a.asset)) return;
      const mc = document.querySelector('#modcontent');
      invListAt = mc ? mc.scrollTop : 0;
      invMark(E, a, { dcInv: a.id, dcInvStep: 1, dcInvArm: false, dcInvWoArm: false, dcInvEndArm: false, dcAlSel: null, dcAlMenu: null, assetSel: null });
      setTimeout(() => { const m = document.querySelector('.dcInvScroll'); if(m) m.scrollTop = 0; }, 60); },
    dcInvEnd: () => { const E = window.EKO, from = E.state.mkFrom, view = from && from.for === E.state.paint ? from.view : null, a = invAlarm(E);
      /* a note typed and not sent is asked about once */
      if(a && invUnsent(a) && E.state.dcInvEndArm !== a.id){ invArm(E, 'dcInvEndArm', a.id); return; }
      if(a) delete invDrafts[a.id];
      E.set({ dcInv: null, dcInvStep: null, dcInvArm: false, dcInvWoArm: false, dcInvEndArm: false, paint: null, mkFrom: null });
      if(view && E.back) E.back.fly(view);
      setTimeout(() => { const m = document.querySelector('#modcontent'); if(m) m.scrollTop = invListAt; }, 60); },
    /* Next ticks the step it leaves; 5 and 6 tick by what happened */
    dcInvStep: el => invGo(window.EKO, +el.dataset.v),
    dcInvNext: () => { const E = window.EKO, id = E.state.dcInv, n = E.state.dcInvStep || 1;
      if(n <= 4){ const done = Object.assign({}, E.state.dcInvDone); done[id] = Object.assign({}, done[id], { [n]: true }); E.state.dcInvDone = done; }
      invGo(E, n + 1); },
    dcInvBack: () => invGo(window.EKO, (window.EKO.state.dcInvStep || 1) - 1),
    dcInvShow: () => { const E = window.EKO, a = invAlarm(E); if(a) invMark(E, a, {}); },
    /* acknowledging takes two presses, as the record cannot be taken back */
    dcInvAck: () => { const E = window.EKO, a = invAlarm(E);
      if(!a) return;
      if(!E.state.dcInvArm){ invArm(E, 'dcInvArm', a.id); return; }
      E.state.dcInvArm = false;
      E.acknowledge(a.id);
      E.set({}); },
    /* so does sending the request */
    dcInvWo: () => { const E = window.EKO, a = invAlarm(E);
      if(!a || !a.ack || a.dcWo) return;
      if(E.state.dcInvWoArm !== a.id){ invArm(E, 'dcInvWoArm', a.id); return; }
      E.state.dcInvWoArm = false;
      invSubmit(E, a);
      E.set({});
      setTimeout(invReveal, 60); },
    dcInvPlay: () => { const E = window.EKO, a = invAlarm(E);
      if(!a || !a.dcWo || a.dcWo.t0) return;
      a.dcWo.t0 = E.nowMs();
      invPlayStep(E, a); },
    dcInvDisarm: () => window.EKO.set({ dcInvArm: false, dcInvWoArm: false, dcInvEndArm: false }),
    /* a footer link goes to its card below the list */
    dcAlFoot: el => { const E = window.EKO, v = el.dataset.v;
      E.set(v === 'supp' ? { dcAlSup: true } : {});
      setTimeout(() => { const at = document.querySelector(v === 'supp' ? '.dcTgSupBox' : `.dcTgCard[data-card="${v}"]`);
        if(!at) return;
        at.scrollIntoView({ block: 'nearest' });
        const b = at.querySelector('button'); (b || at).focus({ preventScroll: true }); }, 60); },
    dcAlSup: () => window.EKO.set({ dcAlSup: !window.EKO.state.dcAlSup }),
    dcAlSupKid: () => window.EKO.set({ dcAlSupKid: !window.EKO.state.dcAlSupKid }),
    dcAlF: el => window.EKO.set({ [el.dataset.k]: el.dataset.v || null, dcAlMenu: null }),
    dcAlView: el => window.EKO.set({ dcAlView: el.dataset.v, dcAlMenu: null }),
    dcAlOpen: el => { const E = window.EKO, open = Object.assign({}, E.state.dcAlOpen); open[el.dataset.v] = !open[el.dataset.v]; E.set({ dcAlOpen: open }); },
    dcAlMenu: el => { const E = window.EKO; E.set({ dcAlMenu: E.state.dcAlMenu === el.dataset.v ? null : el.dataset.v }); },
    dcAlAck: el => { const E = window.EKO; E.state.dcAlMenu = null; E.acknowledge(el.dataset.alarm); E.set({}); },
    /* the whole group takes two presses */
    dcAlAckGroup: el => { const E = window.EKO, id = el.dataset.v;
      if(E.state.dcAlArm !== id){ E.set({ dcAlArm: id }); setTimeout(() => { if(window.EKO === E && E.state.dcAlArm === id) E.set({ dcAlArm: null }); }, 8000); return; }
      const root = (E.data.alarms || []).find(a => a.id === id);
      E.state.dcAlArm = null;
      if(root) E.data.alarms.filter(a => a.causedBy === root.asset && !a.shelved).forEach(a => E.acknowledge(a.id));
      E.set({}); }
  });
  /* they leave with this dashboard: the next project may be on another template */
  if(window.EKO_DASHBOARD_LIFETIME) window.EKO_DASHBOARD_LIFETIME.addEventListener('abort', () => { delete window.EKO_PLUGIN_ACTS; }, { once: true });

  L['dc-power'] = { schemaVersion: 1, pageId: 'dc-power', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcPower', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-pq'] = { schemaVersion: 1, pageId: 'dc-pq', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcPq', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  /* drawn by schematic.js */
  L['dc-schem'] = { schemaVersion: 1, pageId: 'dc-schem', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcSchem', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  /* drawn by schematic-views.js */
  L['dc-eqschem'] = { schemaVersion: 1, pageId: 'dc-eqschem', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcEqSchem', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-sld'] = { schemaVersion: 1, pageId: 'dc-sld', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcSld', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-model3d'] = { schemaVersion: 1, pageId: 'dc-model3d', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcModel3d', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-gens'] = { schemaVersion: 1, pageId: 'dc-gens', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcGens', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  /* drawn by kpi.js */
  L['dc-eff'] = { schemaVersion: 1, pageId: 'dc-eff', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcEff', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-rc'] = { schemaVersion: 1, pageId: 'dc-rc', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcRc', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-health'] = { schemaVersion: 1, pageId: 'dc-health', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcDh', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-cdu'] = { schemaVersion: 1, pageId: 'dc-cdu', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcCdu', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-points'] = { schemaVersion: 1, pageId: 'dc-points', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcPt', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-corr'] = { schemaVersion: 1, pageId: 'dc-corr', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcCo', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-kpi'] = { schemaVersion: 1, pageId: 'dc-kpi', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcKpi', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-cfd'] = { schemaVersion: 1, pageId: 'dc-cfd', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcCfdPg', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };
  L['dc-capacity'] = { schemaVersion: 1, pageId: 'dc-capacity', archetype: 'detailPage', site: 'marsa', askChips: [],
    widgets: [ { id: 'page', type: 'dcCap', grid: { x: 0, y: 0, w: 24, h: 12 } } ] };

  /* the Overview keeps the page id every other part of the dashboard opens; only what it shows is the module's */
  L['marsa-overview'] = { schemaVersion: 1, pageId: 'marsa-overview', archetype: 'categoryLanding', site: 'marsa', askChips: [],
    widgets: [
      { id: 'summary', type: 'dcSummary', grid: { x: 0, y: 0, w: 5, h: 12 } },
      { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, dock: 'full', timeline: true } },
      { id: 'panel', type: 'dcPanel', grid: { x: 18, y: 0, w: 6, h: 12 } } ] };

  /* the equipment card lists a unit's open work order; its words follow the dashboard's language when it is drawn */
  function cardOrder(assets, a, openedMs){
    const asset = (assets || []).find(x => x.id === a.asset), wo = a.wo;
    if(!asset) return;
    const order = { id: wo.id, type: 'Corrective', created: new Date(openedMs).toISOString().slice(0, 10) };
    /* status is what the card's Activity tab prints; statusText is the same word for its work order section */
    ['status', 'statusText'].forEach(k => Object.defineProperty(order, k, { enumerable: true, get: () => window.EKO.t('dc.tg.wo.' + wo.status) }));
    Object.defineProperty(order, 'description', { enumerable: true, get: () => (window.EKO.lang === 'ar' && a.plainAr) || a.plainEn });
    asset.workOrders = [order].concat((asset.workOrders || []).filter(o => o.id !== wo.id));
  }
  /* Demo only: the demo records take the place of the other site's sample records, so the alarm counts, the
     Alarm Center and the asset panel agree with the Overview. In Live, app.js clears the sample itself. */
  const setup = (window.INJECTED_PROJECT_CONFIG || {}).dashboard || {};
  /* Live + Demo starts from the same records; live.js puts FIN's readings over them */
  const demo = setup.mode === 'demo' || setup.mode === 'hybrid' ? window.EKO_DC_DEMO : null;
  const site = window.EKO_DATA && window.EKO_DATA.marsa;
  if(demo && site){
    const records = demo.records(Math.floor(Date.now() / 60000) * 60000);   /* the dashboard's clock counts whole minutes */
    Object.assign(site, {
      alarms: records.alarms, assets: records.assets, families: demo.families, alarmsClear: [], metrics: {},
      summary: (site.summary || []).map(item => Object.assign({}, item, { spark: null, sparkCompare: null, deltaEn: '', deltaAr: '' })),
      registerTotal: null, dataCentre: demo.site, workOrderState: 'ok'
    });
    records.alarms.filter(a => a.wo).forEach(a => cardOrder(records.assets, a, Date.parse(a.raisedAt)));
    delete site.energyModel;
  }

  if(window.document && window.document.head){
    const style = window.document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/static/dashboard/modules/datacentre/module.css?v=' + Date.now();
    style.className = 'dt-dashboard-injected';
    window.document.head.appendChild(style);
  }

  /* ------------------------------------------------------------------ helpers */
  const C = () => window.EKO_C;
  /* the Dashboard Setup switch of a card or panel (catalog.ts lists the same ids): it is hidden, renamed and put in order by it */
  const tag = id => C().kpiAttrs ? C().kpiAttrs(id) : '';
  const esc = v => C().esc(v);
  const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => vars[k] == null ? '' : vars[k]);
  const t = (E, key, vars) => vars ? fill(E.t(key), vars) : E.t(key);
  /* a record's own words: en / ar, or captionEn / captionAr and the like */
  const word = (E, row, key) => row[key ? key + (E.lang === 'ar' ? 'Ar' : 'En') : E.lang === 'ar' ? 'ar' : 'en'];
  const num = (v, d) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const unitWord = (E, unit) => unit && I.en['dc.u.' + unit] ? E.t('dc.u.' + unit) : unit || '';
  const RANK = { critical: 3, high: 2, medium: 1 };
  const raisedMs = a => a.raisedAtMs != null ? a.raisedAtMs : Date.parse(a.raisedAt) || 0;
  const worstFirst = (a, b) => (RANK[b.sev] || 1) - (RANK[a.sev] || 1) || raisedMs(a) - raisedMs(b);
  const worst = list => list.slice().sort(worstFirst)[0];
  const open = E => (E.data.alarms || []).filter(a => !C().alarmReturned(a));
  const active = E => open(E).filter(a => !C().alarmShelved(a));
  const hallOf = (E, assetId) => ((E.data.assets || []).find(a => a.id === assetId) || {}).hall || null;
  const info = (E, lines, key) => window.EKO_TIP && window.EKO_TIP.info
    ? window.EKO_TIP.info(lines.filter(Boolean).concat(E.data.dataCentre ? [E.t('dc.demo')] : []).join('\n'), key, E.t('dc.mod')) : '';
  /* the Overview's alarm buttons open this module's Alarm Center, or the standalone one where that page is switched off */
  const alarmCenterOn = () => subOn('triage') || (((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {}).modules || []).includes('alarm-center');
  const goAlarms = () => {
    if(!subOn('triage')) return 'data-act="goMod" data-mod="alarm-center" data-page="alarm-center"';
    const [page, mod, sub] = triageRoute();
    return sub ? `data-act="goSub" data-mod="${mod}" data-sub="${sub}" data-page="${page}"` : `data-act="goMod" data-mod="${mod}" data-page="${page}"`;
  };
  const openAsset = id => `data-act="openAsset" data-asset="${esc(id)}" data-tab="alarms"`;
  const clock = (E, ms) => window.EKO_OVUI ? window.EKO_OVUI.when(ms, E.lang, E.nowMs()) : new Date(ms).toTimeString().slice(0, 5);
  const priority = a => `<span class="ekPriIc" data-sev="${esc(a.sev)}" data-ack="${a.ack ? 1 : 0}" aria-hidden="true"></span>`;

  /* ------------------------------------------------------------- site status */
  function actionLine(E){
    const dc = E.data.dataCentre;
    if(!dc) return '';
    const byHall = {};
    active(E).filter(a => !a.ack).forEach(a => { const h = hallOf(E, a.asset); if(h) (byHall[h] = byHall[h] || []).push(a); });
    const top = Object.keys(byHall).sort((a, b) => byHall[b].length - byHall[a].length)[0];
    const hall = dc.halls.find(h => h.id === top);
    if(!hall) return '';
    const first = worst(byHall[top]);
    const text = t(E, 'dc.action', { hall: word(E, hall), n: byHall[top].length });
    return `<button type="button" class="dcAction" data-sev="${esc(first.sev)}" ${alarmCenterOn() ? goAlarms() : openAsset(first.asset)}>${priority(first)}<span>${esc(text)}</span></button>`;
  }

  function redundancy(E){
    const dc = E.data.dataCentre;
    const head = `<div class="dcH"><span data-dashboard-kpi-label>${esc(E.t('dc.red.t'))}</span>${info(E, [E.t('dc.red.i')], 'dc-red')}</div>`;
    if(!dc) return `<section class="dcRed"${tag('dc.ov.w.status')}>${head}<p class="dcNone">${esc(E.t('dc.none'))}</p></section>`;
    const items = dc.redundancy.map(group => {
      const alarm = worst(active(E).filter(a => group.assets.includes(a.asset)));
      return { id: group.id, tone: alarm ? alarm.sev : group.spare >= 1 ? 'ok' : 'neutral', note: word(E, group) };
    });
    const single = dc.halls.filter(h => h.feeds.length < 2);
    items.push({ id: 'halls', tone: single.length ? 'neutral' : 'ok', note: single.length
      ? single.map(h => t(E, 'dc.red.single', { hall: word(E, h), feed: h.feeds })).join(', ') : E.t('dc.red.dual') });
    const above = dc.halls.reduce((sum, h) => sum + (h.racksAbove || 0), 0);
    return `<section class="dcRed"${tag('dc.ov.w.status')}>${head}<ul>${items.map(item =>
      `<li data-red="${item.id}" title="${esc(item.note)}"><span class="dcDot" data-tone="${item.tone}" aria-hidden="true"></span>${esc(E.t('dc.red.' + item.id))}</li>`).join('')}</ul>
      <p class="dcRacks"><b>${above}</b> ${esc(E.t('dc.racks'))}</p></section>`;
  }

  function trend(values){
    if(!Array.isArray(values) || values.length < 2) return '';
    const lo = Math.min(...values), span = Math.max(...values) - lo || 1;
    const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1) * 100).toFixed(1)},${(20 - (v - lo) / span * 18).toFixed(1)}`).join('');
    return `<svg class="dcSpark" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  const FIGURES = ['it', 'pue', 'inlet', 'ups', 'fuel', 'mttr', 'wue'];
  function figureCaption(E, f){
    if(f.change == null) return word(E, f, 'caption') || '';
    if(f.change === 0) return E.t('dc.same');
    return t(E, 'dc.change', { v: (f.change > 0 ? '+' : '') + f.change, u: unitWord(E, f.changeUnit) });
  }
  function figures(E){
    const dc = E.data.dataCentre;
    return `<div class="dcFigs">${FIGURES.map(id => {
      const f = dc && dc.figures[id];
      const label = esc(E.t('dc.k.' + id));
      if(!f) return `<div class="dcFig" data-fig="${id}"${tag('dc.ov.' + id)}><span class="dcFigL"><span data-dashboard-kpi-label>${label}</span></span><span class="dcFigV dcNone">${esc(E.t('dc.none'))}</span></div>`;
      const unit = unitWord(E, f.unit);
      const value = f.value == null ? `<b>${esc(word(E, f, 'text'))}</b>` : `<b>${esc(num(f.value, f.decimals))}</b>${unit ? ' <small>' + esc(unit) + '</small>' : ''}`;
      const tone = id !== 'inlet' ? '' : f.value > dc.band.allowableC ? 'critical' : f.value > dc.band.recommendedC[1] ? 'high' : '';
      return `<div class="dcFig" data-fig="${id}"${tag('dc.ov.' + id)}>
        <span class="dcFigL">${tone ? `<span class="dcDot" data-tone="${tone}" aria-hidden="true"></span>` : ''}<span data-dashboard-kpi-label>${label}</span></span>
        <span class="dcFigV">${value}</span>${info(E, [word(E, f), f.asset], 'dc-' + id)}
        <span class="dcFigC">${esc(figureCaption(E, f))}</span>${trend(f.trend)}</div>`;
    }).join('')}</div>`;
  }

  P.WIDGETS.dcSummary = E => C().summaryShell(E, E.t('dc.ov.summary'), actionLine(E) + redundancy(E) + figures(E));

  /* --------------------------------------------------------- not normal now */
  /* one row per piece of equipment: alarms worst first then oldest, then open work windows, then shelved alarms. A
     reading outside its limit (kind "condition") is listed only once it has stood more than a day. An alarm that
     says nothing about its kind (a live feed) is always listed. */
  function notNormalRows(E){
    const now = E.nowMs(), standing = a => now - raisedMs(a) > 24 * 36e5;
    const seen = new Set(), rows = [];
    const add = row => { if(!seen.has(row.asset)){ seen.add(row.asset); rows.push(row); } };
    active(E).slice().sort(worstFirst).forEach(a => {
      if(a.kind === 'condition' && !standing(a)) return;
      const kind = a.kind && a.kind !== 'condition' ? a.kind : standing(a) ? 'standing' : 'alarm';
      add({ type: 'alarm', asset: a.asset, alarm: a, what: E.t('dc.nn.' + kind), time: clock(E, raisedMs(a)) });
    });
    ((E.data.dataCentre || {}).work || []).forEach(w =>
      add({ type: 'work', asset: w.asset, what: E.t('dc.nn.work'), time: clock(E, now - w.startedAgo * 60000), wo: w.wo }));
    open(E).filter(a => C().alarmShelved(a)).forEach(a => {
      const until = (a.shelved && a.shelved.until) || a.shelvedUntil;
      add({ type: 'shelved', asset: a.asset, what: until ? t(E, 'dc.nn.shelved', { t: clock(E, until) }) : '', time: '' });
    });
    return rows;
  }

  /* the wrench on the planned work chip */
  const PLAN_IC = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M13.4 4.6a3 3 0 0 1-4.1 3.5l-4.5 4.5a1.3 1.3 0 0 1-1.8-1.8l4.5-4.5a3 3 0 0 1 3.5-4.1L9.2 4l.4 2 2 .4z"/></svg>';
  function notNormal(E){
    const rows = notNormalRows(E);
    const mark = r => r.type === 'alarm' ? priority(r.alarm)
      : r.type === 'work' ? `<span class="dcPlanned">${PLAN_IC}${esc(E.t('dc.nn.planned'))}</span>` : '<span class="ekPriIc" aria-hidden="true"></span>';
    const body = rows.map(r => `<button type="button" class="ekNNRow" data-row="${r.type}"${r.type === 'shelved' ? ' data-shelved="1"' : ''} ${openAsset(r.asset)}>${mark(r)}
      <span class="ekNNName" dir="ltr">${esc(r.asset)}</span><span class="ekNNWhat"${r.wo ? ` title="${esc(r.wo)}"` : ''}>${esc(r.what)}</span><span class="ekNNTime">${esc(r.time)}</span></button>`).join('');
    return `<section class="ekNN dcNN"${tag('dc.ov.w.notnormal')}>
      <h3 class="ovtitle"><span data-dashboard-kpi-label>${esc(E.t('dc.nn.t'))}</span><b class="ekNNCount">${rows.length}</b>${info(E, [E.t('dc.nn.i')], 'dc-nn')}</h3>
      ${body || `<p class="ekNNNone">${esc(E.t(E.data.dataCentre || E.data.alarmFeedAt ? 'dc.nn.none' : 'dc.none'))}</p>`}</section>`;
  }

  /* ------------------------------------------------------------- data halls */
  function hallCard(E, hall, full){
    const dc = E.data.dataCentre;
    const alarms = active(E).filter(a => hallOf(E, a.asset) === hall.id);
    const top = worst(alarms);
    const count = !alarms.length ? '' : alarms.length === 1 ? E.t('dc.h.al1') : t(E, 'dc.h.al', { n: alarms.length });
    const single = hall.feeds.length < 2;
    const line = single && hall.planned ? t(E, 'dc.h.planned', { feed: hall.feeds })
      : [t(E, 'dc.h.line', { c: num(hall.inletC, 1) }), count].filter(Boolean).join(' · ');
    const lines = [
      t(E, 'dc.h.band', { c: num(hall.inletC, 1), lo: dc.band.recommendedC[0], hi: dc.band.recommendedC[1] }),
      hall.racksAbove ? t(E, 'dc.h.over', { n: hall.racksAbove }) : '',
      single ? t(E, 'dc.h.single', { feed: hall.feeds }) : E.t('dc.h.dual'),
      count, t(E, 'dc.h.room', { p: num(hall.powerHeadKw), c: num(hall.coolHeadKw) })
    ];
    const share = Math.max(0, Math.min(100, hall.itKw / (hall.capKw || 1) * 100));
    return `<div class="dcHall" data-hall="${esc(hall.id)}">
      <div class="dcHallN"><span class="dcDot" data-tone="${top ? top.sev : 'ok'}" aria-hidden="true"></span><span>${esc(word(E, hall))}</span>
        ${full && single ? `<span class="dcFeed">${esc(t(E, 'dc.thr.feedChip', { f: hall.feeds }))}</span>` : single && !hall.planned ? `<span class="dcFeed">${esc(t(E, 'dc.h.one', { feed: hall.feeds }))}</span>` : ''}${full ? '' : info(E, lines, 'dc-hall-' + hall.id)}</div>
      <div class="dcHallV"><b>${esc(num(hall.itKw))}</b> / ${esc(num(hall.capKw))} ${esc(E.t('dc.u.kW'))}</div>
      <div class="dcBar" aria-hidden="true"><i style="inline-size:${share.toFixed(1)}%"></i></div>
      ${full ? lines.map((l, i) => i === lines.length - 1 && window.EKO_DC_TH ? window.EKO_DC_TH.roomLine(E, hall.id, l) : l).filter(Boolean)
          .map((l, i) => `<p class="dcHallX"${(i === 0 && hall.inletC > dc.band.recommendedC[1]) || (i === 1 && hall.racksAbove) ? ' data-hot="1"' : ''}>${esc(l)}</p>`).join('')
        : `<div class="dcHallL"${hall.inletC > dc.band.recommendedC[1] ? ' data-hot="1"' : ''}>${esc(line)}</div>`}</div>`;
  }

  function halls(E){
    const dc = E.data.dataCentre;
    return `<div class="alcard dcCard"${tag('dc.ov.w.halls')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('dc.h.t'))}</span>${info(E, [E.t('dc.h.i')], 'dc-halls')}</div>
      ${dc ? dc.halls.map(h => hallCard(E, h)).join('') + (window.EKO_DC_AH ? window.EKO_DC_AH.ovCard(E) : '') : `<p class="dcNone">${esc(E.t('dc.none'))}</p>`}</div>`;
  }

  /* ------------------------------------------------------------- site alarms */
  function siteAlarms(E){
    const all = active(E);
    const serious = all.filter(a => a.sev === 'critical' || a.sev === 'high');
    const roots = serious.filter(a => !a.causedBy).sort(worstFirst);
    const withEffects = roots.filter(r => serious.some(a => a.causedBy === r.asset));
    const others = roots.filter(r => !withEffects.includes(r));
    const meta = !serious.length ? ''
      : withEffects.length === 1 && others.length
        ? t(E, 'dc.al.after', { t: serious.length, g: serious.length - roots.length, root: withEffects[0].asset, other: others.map(a => a.asset).join(', ') })
        : t(E, 'dc.al.count', { t: serious.length });
    const rows = roots.map(a => `<button type="button" class="dcAl" ${openAsset(a.asset)}>${priority(a)}
      <span class="dcAlTag" dir="ltr">${esc(a.asset)}</span><span class="dcAlText">${esc((E.lang === 'ar' ? a.plainAr : a.plainEn) || '')}</span><span class="ekNNTime">${esc(clock(E, raisedMs(a)))}</span></button>`).join('');
    return `<div class="alcard dcCard"${tag('dc.ov.w.alarms')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('dc.al.t'))}</span></div>
      ${meta ? `<p class="dcMeta">${esc(meta)}</p>` : ''}${rows || `<p class="alempty">${esc(E.t('dc.al.none'))}</p>`}
      ${alarmCenterOn() ? `<button type="button" class="btnG btnSm dcMore" ${goAlarms()}>${esc(t(E, 'dc.al.center', { n: all.length }))}</button>` : ''}</div>`;
  }

  P.WIDGETS.dcPanel = E => C().modShell(E, E.t('dc.ov.panel'), '', C().mkEye ? C().mkEye(E) : '',
    notNormal(E) + halls(E) + siteAlarms(E), 'alarms', true);

  /* ------------------------------------------------------------ power chain */
  const nowText = (E, group) => {
    const since = group.sinceAgo != null ? clock(E, E.nowMs() - group.sinceAgo * 60000) : '';
    return fill(word(E, group, 'now') || word(E, group), { t: since });
  };
  /* the halls tile: a hall on one feed, with its planned window when there is one */
  function hallFeeds(E){
    const dc = E.data.dataCentre, now = E.nowMs();
    const single = dc.halls.filter(h => h.feeds.length < 2);
    if(!single.length) return E.t('dc.pc.hallsAll');
    return single.map(h => {
      const w = (dc.work || []).find(x => x.hall === h.id);
      return w ? t(E, 'dc.pc.hallWin', { hall: word(E, h), f: h.feeds, a: clock(E, now - w.startedAgo * 60000), b: clock(E, now + w.endsIn * 60000), wo: w.wo })
        : t(E, 'dc.red.single', { hall: word(E, h), feed: h.feeds });
    }).join(', ');
  }

  /* the banner, worst first: every active alarm on a unit of the chain; on a unit of a redundancy group (a chiller) only
     an alarm that takes it out of service (tripped, stopped, degraded), or one that does not say; then the open work windows */
  const OUT = ['tripped', 'stopped', 'degraded'];
  function powerBanner(E){
    const dc = E.data.dataCentre;
    const chain = new Set(dc.power.nodes.map(n => n.id).concat(dc.power.gens.units.map(u => u.id)));
    const groups = new Set([].concat(...dc.redundancy.map(g => g.assets)));
    const alarms = active(E).filter(a => chain.has(a.asset) || (groups.has(a.asset) && (!a.kind || OUT.includes(a.kind)))).sort(worstFirst);
    const items = alarms.map(a => `<button type="button" class="dcBanItem" ${openAsset(a.asset)}>${priority(a)}<span dir="ltr">${esc(a.asset)}</span> <span>${esc((E.lang === 'ar' ? a.shortAr || a.plainAr : a.shortEn || a.plainEn) || '')}</span></button>`)
      .concat((dc.work || []).map(w => `<button type="button" class="dcBanItem" ${openAsset(w.asset)}><span class="dcPlanned">${PLAN_IC}${esc(E.t('dc.pc.planned'))}</span><span dir="ltr">${esc(w.asset)} ${esc(w.wo)}</span></button>`));
    if(!items.length){
      const state = dc.redundancy.map(g => E.t('dc.red.' + g.id) + ' ' + nowText(E, g)).concat(E.t('dc.pc.hallsT') + ' ' + hallFeeds(E)).join('; ');
      return `<div class="dcBanner" data-sev="ok">${esc(t(E, 'dc.pc.normal', { s: state }))}</div>`;
    }
    const RPX = window.EKO_DC_RP;
    return `<div class="dcBanner" data-sev="${alarms.length ? esc(alarms[0].sev) : 'planned'}">${RPX && RPX.on(E) ? RPX.now(E) : ''}${items.join('')}</div>`;
  }

  /* one tile per redundancy group: neutral with its words; coloured, and opening the record, while an alarm stands on it */
  function powerTiles(E){
    const dc = E.data.dataCentre;
    /* in a what if the tiles say the state after the loss, with a neutral mark; otherwise each offers its what if */
    const WI = window.EKO_DC_WI, wi = !!(WI && WI.on(E));
    /* the whole tile opens the record that colours it (an alarm, or the planned work on the hall feeds), as the demo's does;
       its info button and its What if link keep their own presses */
    const tile = (id, text, note, alarm, key, work) => {
      const rec = !wi && (alarm ? alarm.asset : work ? work.asset : null);
      return `<div class="dcTile"${alarm && !wi ? ` data-sev="${esc(alarm.sev)}"` : ''}${wi ? ' data-wi="1"' : ''}${rec ? ` ${openAsset(rec)} role="button" tabindex="0" title="${esc(t(E, 'dc.pc.openRec', { id: rec }))}"` : ''}${tag('dc.power.' + key)}>
      <div class="dcH"><span data-dashboard-kpi-label>${esc(E.t(id))}</span>${info(E, [note], 'dc-pc-' + id)}${!wi && WI ? WI.tileGo(E, key) : ''}</div>
      ${wi ? `<p class="dcTileV">${esc(WI.tileText(E, key) || text)}</p><p class="dcMeta dcWiIn">${esc(E.t('dc.wi.in'))}</p>`
        : `<p class="dcTileV">${esc(text)}</p>`}</div>`;
    };
    const RPX = window.EKO_DC_RP, rp = !!(RPX && RPX.on(E));   /* in the replay the tiles keep the present state and say so */
    return `${rp ? RPX.note(E) : ''}<div class="dcTiles"${rp ? ' data-rp="1"' : ''}>${dc.redundancy.map(g => tile('dc.red.' + g.id, nowText(E, g), word(E, g), worst(active(E).filter(a => g.assets.includes(a.asset))), g.id))
      .join('')}${tile('dc.red.halls', hallFeeds(E), E.t('dc.h.i'), null, 'halls', (dc.work || [])[0])}</div>`;
  }

  /* the drawing: five columns left to right in both languages (a power flow drawing), in one SVG */
  const COLS = ['sources', 'transfer', 'ups', 'pdu', 'halls'];
  const W = 1040, TOP = 34, NODE_W = 184, LINE = 15, GAP = (W - NODE_W) / (COLS.length - 1);
  function nodeLines(E, n, tr){
    const dc = E.data.dataCentre, work = (dc.work || []).find(w => w.asset === n.id);
    /* in the replay a node says where its power comes from at that step */
    const RS = window.EKO_DC_RP && window.EKO_DC_RP.state(E), over = RS && window.EKO_DC_RP.lines(E, n, RS);
    if(over) return over;
    if(n.kind === 'gens'){
      const g = dc.power.gens;
      return [t(E, 'dc.pc.gens', { r: g.ready, n: g.total }), t(E, 'dc.pc.gensState', { s: g.spare })];
    }
    if(n.kind === 'hall'){
      const h = dc.halls.find(x => x.id === n.hall);
      if(window.EKO_DC_WI && window.EKO_DC_WI.hallLost(E, n.hall)) return [word(E, h), E.t('dc.wi.noSupply')];
      return [word(E, h), h.feeds.length < 2 ? t(E, 'dc.pc.hallOne', { v: num(h.itKw), f: h.feeds }) : t(E, 'dc.pc.of', { v: num(h.itKw), c: num(h.capKw) })]
        .concat(tr && tr.hall === n.hall ? [tr.rack.id] : []);
    }
    if(n.kind === 'board') return [E.t('dc.pc.board')].concat(t(E, 'dc.pc.mechL', { id: n.id, v: num(n.kw) }).split('|').map(l => l.trim()));
    if(work) return [n.id, t(E, 'dc.pc.work', { wo: work.wo })];
    const lines = [n.id];
    if(n.capKw) lines.push(t(E, 'dc.pc.of', { v: num(n.kw), c: num(n.capKw) }));
    else if(n.kwIn != null) lines.push(t(E, 'dc.pc.in', { f: n.feed, v: num(n.kwIn) }));
    else if(n.kw != null) lines.push(t(E, 'dc.pc.load', { v: num(n.kw), p: n.pct, f: n.feed }));
    if(n.batteryMin != null) lines.push(t(E, 'dc.pc.battery', { m: n.batteryMin }));
    return lines;
  }
  /* the drawings stay left to right in both languages; an Arabic line inside them still reads right to left */
  const rtl = (E, s) => E.lang === 'ar' ? '‫' + s + '‬' : s;
  /* the alarm marker on a node's corner, in the alarm's priority colour */
  /* a press on the marker opens that alarm's record in the side panel, as in the demo; a press on the box opens the node card */
  const markAt = (E, alarm, x, y) => alarm ? `<g class="dcMk" transform="translate(${x},${y})" data-act="openAsset" data-asset="${esc(alarm.asset)}" data-tab="alarms" role="button" tabindex="0" aria-label="${esc(t(E, 'dc.pc.openMk', { id: alarm.asset, what: (E.lang === 'ar' ? alarm.shortAr || alarm.plainAr : alarm.shortEn || alarm.plainEn) || '' }))}"><title>${esc(alarm.asset)}</title><circle r="11" class="dcMkHit"/><circle r="11" class="dcMkPulse" data-sev="${esc(alarm.sev)}"/><circle r="9" class="dcNodeMark" data-sev="${esc(alarm.sev)}"/><text y="4" text-anchor="middle" class="dcNodeMarkT">!</text></g>` : '';
  /* the planned-work marker: a neutral wrench, never an alarm colour; it opens the work order's record. As in the demo: an outlined
     wrench on a grey disc, ringed in the link colour on hover, focus and while the side panel shows its asset; no visible pulse */
  const WRENCH = 'M10.5 2.2a3.4 3.4 0 0 0-3.9 4.4L2.4 10.8a1.3 1.3 0 0 0 1.8 1.8l4.2-4.2a3.4 3.4 0 0 0 4.4-3.9l-2 2-1.8-.5-.5-1.8z';
  const workAt = (E, work, x, y) => work ? `<g class="dcMk dcMkWo"${E.state.assetSel === work.asset ? ' data-sel="1"' : ''} transform="translate(${x},${y})" data-act="openAsset" data-asset="${esc(work.asset)}" data-tab="alarms" role="button" tabindex="0" aria-label="${esc(t(E, 'dc.pc.wrench', { id: work.asset, wo: work.wo }))}"><title>${esc(work.asset)} ${esc(work.wo)}</title><circle r="11" class="dcMkHit"/><circle r="8" class="dcMkWoC"/><path class="dcMkWoP" transform="translate(-5.6 -5.6) scale(.7)" d="${WRENCH}"/></g>` : '';
  /* a drawing's width at the present zoom: 1 fits the card */
  const zoomStyle = (E, minPx) => { const z = E.state.dcZoom || 1; return `style="inline-size:${(z * 100).toFixed(0)}%;min-inline-size:${Math.round(minPx * z)}px"`; };
  const pathAttr = (tr, key) => tr && tr.on[key] ? ` data-path="${tr.on[key]}"` : '';
  /* what a press on a box opens, and the mark on the box whose card is open */
  const press = (E, act, v) => ` data-act="${act}" data-v="${esc(v)}"${(act === 'dcNode' ? E.state.dcNd : E.state.dcHc) === v ? ' data-sel="1"' : ''}`;
  function powerDrawing(E, tr){
    const dc = E.data.dataCentre, P0 = dc.power;
    const g = P0.gens, gensExtra = 2 * 22 + g.notes.length * 2 * LINE + 6;
    const box = {}, height = [];
    COLS.forEach((c, col) => {
      const nodes = P0.nodes.filter(n => n.col === col);
      const sizes = nodes.map(n => 12 + nodeLines(E, n, tr).length * LINE + (n.kind === 'gens' ? gensExtra : 0));
      height[col] = sizes.reduce((a, b) => a + b, 0) + (nodes.length - 1) * 14;
      box[col] = { nodes, sizes };
    });
    const H = Math.max(500, ...height.map(h => h + 40)) + TOP;
    const pos = {};
    COLS.forEach((c, col) => {
      const { nodes, sizes } = box[col], free = (H - TOP - height[col]) / (nodes.length + 1);
      let y = TOP + free;
      nodes.forEach((n, i) => { pos[n.id] = { x: col * GAP, y, h: sizes[i], n }; y += sizes[i] + 14 + free; });
    });
    const RPX = window.EKO_DC_RP, RS = RPX && RPX.state(E);   /* the replay: no what if, no marks, no presses */
    const WM = !RS && window.EKO_DC_WI ? window.EKO_DC_WI.marks(E) : null;
    const links = P0.links.map(([from, to, state]) => {
      const a = pos[from], b = pos[to]; if(!a || !b) return '';
      const x1 = a.x + NODE_W, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2;
      return `<path class="dcLink" data-state="${state || 'on'}"${RS ? RPX.flowAttr(RS, from + '>' + to, '', state === 'off') : ''}${WM && WM.dead.has(from + '>' + to) ? ' data-wi="dead"' : ''}${pathAttr(tr, from + '>' + to)} d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`;
    }).join('');
    const nodes = Object.values(pos).map(({ x, y, h, n }) => {
      const alarm = RS ? null : worst(active(E).filter(a => a.asset === n.id));
      const work = RS ? null : (dc.work || []).find(w => w.asset === n.id);
      const lines = nodeLines(E, n, tr);
      const text = lines.map((l, i) => `<text x="${x + 10}" y="${y + 20 + i * LINE}" class="${i === 0 ? 'dcNodeT' : 'dcNodeS'}"${i === 0 && !n.kind ? ' data-tag="1"' : ''}>${rtl(E, esc(l))}</text>`).join('');
      let extra = '';
      if(n.kind === 'gens'){
        const top = y + 14 + lines.length * LINE;
        extra = g.units.map((u, i) => `<rect class="dcGen"${RS ? ` data-rp="${RPX.genState(RS)}"` : ` data-act="dcNode" data-v="${esc(u.id)}"`}${E.state.dcNd === u.id ? ' data-sel="1"' : ''} x="${x + 10 + (i % 6) * 24}" y="${top + Math.floor(i / 6) * 22}" width="18" height="16" rx="2"><title>${esc(u.id)}</title></rect>`).join('')
          + g.notes.map((note, i) => `<text x="${x + 14}" y="${top + 58 + i * 2 * LINE}" class="dcNodeS" dir="ltr">• ${esc(note.asset)}</text><text x="${x + 22}" y="${top + 58 + LINE + i * 2 * LINE}" class="dcNodeS">${rtl(E, esc(word(E, note)))}</text>`).join('');
      }
      const act = RS || n.kind === 'gens' ? '' : n.kind === 'hall' ? press(E, 'dcHallCard', n.hall) : press(E, 'dcNode', n.id);
      return `<g class="dcNode"${act}${RS && RPX.nodeState(RS, n) ? ` data-rp="${RPX.nodeState(RS, n)}"` : ''} data-kind="${n.kind || 'unit'}"${WM && WM.node[n.id] ? ` data-wi="${WM.node[n.id]}"` : ''}${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}${work ? ' data-work="1"' : ''}${n.kind === 'board' ? ' data-work="1"' : ''}${pathAttr(tr, n.id)}>
        <rect x="${x}" y="${y}" width="${NODE_W}" height="${h}" rx="6"/>${text}${extra}${markAt(E, alarm, x + NODE_W - 10, y - 6)}${workAt(E, work, x + NODE_W - (alarm ? 34 : 10), y - 6)}</g>`;
    }).join('');
    const heads = COLS.map((c, col) => `<text x="${col * GAP}" y="14" class="dcColT">${esc(E.t('dc.pc.col.' + c).toLocaleUpperCase())}</text>`).join('');
    return `<svg class="dcChain" dir="ltr"${tr ? ' data-trace="1"' : ''}${RS ? ' data-rp="1"' : ''} ${zoomStyle(E, 900)} viewBox="-4 0 ${W + 8} ${H}" role="img" aria-label="${esc(E.t('dc.pc.title'))}">${heads}${links}${nodes}</svg>`;
  }
  const lineLegend = (E, tr) => `<div class="dcLegend"><span data-state="on">${esc(E.t('dc.pc.leg.on'))}</span><span data-state="standby">${esc(E.t('dc.pc.leg.standby'))}</span><span data-state="off">${esc(E.t('dc.pc.leg.off'))}</span>${tr
    ? `<span data-state="pathA">${esc(E.t('dc.pc.leg.a'))}</span><span data-state="pathB">${esc(E.t('dc.pc.leg.b'))}</span>` : ''}</div>`;

  /* ------------------------------------------------------------- rack trace */
  /* both feed paths of one rack, from the chain's own links: the PDU of its hall and feed, the UPS before it, the
     transfer switch before that and its sources. A path is broken where a link is off (open, or in a work window). */
  function rackOf(E, id){
    const th = ((E.data.dataCentre || {}).thermal || { halls: [] }).halls;
    for(const h of th) for(const r of h.rows){ const k = r.racks.find(x => x.id === id); if(k) return { hall: h.hall, row: r.id, rack: k }; }
    return null;
  }
  function traceOf(E, id){
    const dc = E.data.dataCentre, at = dc && dc.power && dc.thermal && rackOf(E, id);
    if(!at) return null;
    const P0 = dc.power, hall = dc.halls.find(h => h.id === at.hall);
    const into = nid => P0.links.filter(l => l[1] === nid).map(l => l[0]);
    const stateOf = (a, b) => { const l = P0.links.find(x => x[0] === a && x[1] === b); return l ? l[2] || 'on' : 'on'; };
    const paths = ['A', 'B'].map(f => {
      const pdu = P0.nodes.find(n => n.type === 'pdu' && n.hall === at.hall && n.feed === f);
      if(!pdu) return null;
      const ups = into(pdu.id)[0], ats = ups && into(ups)[0];
      const steps = (ats ? into(ats).map(src => ({ a: src, b: ats })) : []).concat([{ a: ats, b: ups }, { a: ups, b: pdu.id }, { a: pdu.id, b: 'hall:' + at.hall, strip: true }])
        .filter(s => s.a && s.b).map(s => Object.assign(s, { state: stateOf(s.a, s.b) }));
      const ok = !steps.some(s => s.state === 'off');
      return { feed: f, pdu, steps, ok, work: ok ? null : (dc.work || []).find(w => w.asset === pdu.id) || null,
        strip: hall.feeds.includes(f) ? +(at.rack.kw / hall.feeds.length).toFixed(1) : 0 };
    }).filter(Boolean);
    /* what each path lights in a drawing: its nodes and links, "AB" where both pass */
    const on = {};
    const mark = (key, f) => { on[key] = on[key] && on[key] !== f ? 'AB' : f; };
    paths.forEach(p => p.steps.forEach(s => { mark(s.a, p.feed); mark(s.b, p.feed); mark(s.a + '>' + s.b, p.feed); }));
    return Object.assign(at, { paths, on });
  }
  const hhmmss = ms => { const d = new Date(ms); return [d.getHours(), d.getMinutes(), d.getSeconds()].map(v => String(v).padStart(2, '0')).join(':'); };
  const hhmm = ms => hhmmss(ms).slice(0, 5);
  function traceStep(E, p, s){
    const dc = E.data.dataCentre, node = id => dc.power.nodes.find(n => n.id === id) || {}, now = E.nowMs();
    if(s.state === 'off') return p.work
      ? t(E, 'dc.tr.winT', { f: p.feed, a: hhmm(now - p.work.startedAgo * 60000), b: hhmm(now + p.work.endsIn * 60000), wo: p.work.wo }) : E.t('dc.tr.open');
    if(s.state === 'standby') return E.t('dc.tr.standby');
    if(node(s.a).type === 'util') return t(E, 'dc.tr.onUtil', { v: num(node(s.b).kwIn) });
    if(s.strip) return t(E, 'dc.tr.closedKw', { v: num(p.strip, 1) });
    return t(E, 'dc.tr.closed', { v: num(node(s.b).kw), p: node(s.b).pct });
  }
  function traceCard(E, tr){
    const dc = E.data.dataCentre, hall = dc.halls.find(h => h.id === tr.hall);
    const bad = tr.paths.filter(p => !p.ok), why = p => E.t(p.work ? 'dc.tr.win' : 'dc.tr.out');
    const state = !bad.length ? E.t('dc.tr.both') : bad.length < tr.paths.length
      ? t(E, 'dc.tr.single', { f: bad.map(p => p.feed).join(', '), w: why(bad[0]) }) : t(E, 'dc.tr.none', { w: why(bad[0]) });
    const name = (s, p) => [(dc.power.nodes.find(n => n.id === s.a) || {}).kind === 'gens' ? E.t('dc.tr.genbus') : s.a,
      s.strip ? t(E, 'dc.tr.strip', { f: p.feed }) : s.b];
    const path = p => `<section class="dcTrPath" data-feed="${p.feed}"><h4><i aria-hidden="true"></i>${esc(t(E, 'dc.tr.path', { f: p.feed }))}
        <span>${esc(p.ok ? E.t('dc.tr.ok') : p.work ? t(E, 'dc.tr.planned', { wo: p.work.wo }) : E.t('dc.tr.broken'))}</span></h4>
      ${p.steps.map(s => `<div class="dcTrStep" data-state="${s.state}"><span dir="ltr">${name(s, p).map(v => `<bdi${/[A-Z]{2,}-/.test(v) ? ' class="dcId"' : ''}>${esc(v)}</bdi>`).join(' › ')}</span><b>${esc(traceStep(E, p, s))}</b></div>`).join('')}</section>`;
    return `<aside class="dcSide alcard" aria-label="${esc(E.t('dc.tr.t'))}"><div class="dcH"><span class="alcardt">${esc(E.t('dc.tr.t'))}</span>${info(E, [E.t('dc.tr.i')], 'dc-tr')}</div>
      <p class="dcTrWho"><button type="button" class="dcTrRack" dir="ltr" ${openAsset(tr.rack.id)}>${esc(tr.rack.id)}</button> ${esc(t(E, 'dc.tr.where', { hall: word(E, hall), r: tr.row }))}</p>
      <p class="dcTrState" data-ok="${bad.length ? 0 : 1}">${esc(state)}</p>
      <div class="dcTrBtns"><button type="button" class="btnG btnSm" data-act="dcTrClear">${esc(E.t('dc.tr.clear'))}</button>
        <button type="button" class="btnG btnSm" data-act="dcOpenRack" data-hall="${esc(tr.hall)}" data-row="${esc(tr.row)}">${esc(E.t('dc.tr.openRack'))}</button></div>
      <div class="dcTrPaths">${tr.paths.map(path).join('')}</div></aside>`;
  }
  /* Room, Row, Rack: each opens the next; a rack draws its trace */
  function tracePicker(E, tr){
    const dc = E.data.dataCentre, hallId = E.state.dcTrHall || (tr && tr.hall), rowId = E.state.dcTrRow || (tr && tr.row);
    const th = hallId && thermalOf(E, hallId), row = th && th.rows.find(r => r.id === rowId);
    const opt = (v, label, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(label)}</option>`;
    const sel = (act, key, on, options) => `<select class="dcSel" data-chg="${act}" aria-label="${esc(E.t(key))}"${on ? '' : ' disabled'}>${opt('', E.t(key), false)}${options}</select>`;
    return `<div class="dcTrPick"><span>${esc(E.t('dc.tr.l'))}</span>
      ${sel('dcTrHall', 'dc.tr.room', true, dc.halls.map(h => opt(h.id, word(E, h), h.id === hallId)).join(''))}
      ${sel('dcTrRow', 'dc.tr.row', !!th, th ? th.rows.map(r => opt(r.id, t(E, 'dc.th.row', { r: r.id }), r.id === rowId)).join('') : '')}
      ${sel('dcTrRack', 'dc.tr.rack', !!row, row ? row.racks.map(k => opt(k.id, k.id, tr && k.id === tr.rack.id)).join('') : '')}</div>`;
  }
  const ZOOM_ICON = {
    out: '<path d="M4 8h8"/>',
    in: '<path d="M4 8h8M8 4v8"/>',
    reset: '<path d="M3.5 8a4.5 4.5 0 1 0 1.3-3.2"/><path d="M3 2.5v3h3"/>'
  };
  const zoomBar = E => `<div class="dcZoom"><button type="button" class="dcZb dcFit" data-act="dcZoom" data-v="fit">${esc(E.t('dc.z.fit'))}</button>${['out', 'in', 'reset'].map(v =>
    `<button type="button" class="dcZb" data-act="dcZoom" data-v="${v}" aria-label="${esc(E.t('dc.z.' + v))}" title="${esc(E.t('dc.z.' + v))}"><svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">${ZOOM_ICON[v]}</svg></button>`).join('')}</div>`;

  /* ---------------------------------------------------------------- thermal */
  const thermalOf = (E, hallId) => ((E.data.dataCentre || {}).thermal || { halls: [] }).halls.find(h => h.hall === hallId);
  const racksOf = th => [].concat(...th.rows.map(r => r.racks));
  /* a rack's band from the site's envelope: the same limits the alarms use */
  function band(E, k){
    const b = E.data.dataCentre.band;
    if(k.stale) return 'stale';
    return k.inletC > b.allowableC ? 'crit' : k.inletC > b.recommendedC[1] ? 'high' : k.inletC < b.recommendedC[0] ? 'low' : 'ok';
  }
  const hallTone = (E, hallId) => { const a = worst(active(E).filter(x => hallOf(E, x.asset) === hallId)); return a ? a.sev : 'ok'; };
  function hotRows(E){
    const dc = E.data.dataCentre, out = [];
    dc.thermal.halls.forEach(th => th.rows.forEach(row => {
      const over = row.racks.filter(k => !k.stale && k.inletC > dc.band.recommendedC[1]);
      if(!over.length) return;
      const top = over.slice().sort((a, b) => b.inletC - a.inletC)[0];
      out.push({ hall: th.hall, row: row.id, top, rose: row.racks.filter(k => k.rose).length });
    }));
    return out.sort((a, b) => b.top.inletC - a.top.inletC).slice(0, 5);
  }
  /* the legend: three groups that fold, kept while the dashboard is open */
  function legend(E){
    const off = E.state.dcLegOff || {};
    const sw = k => `<span class="dcSw" data-band="${k}"><i></i>${esc(E.t('dc.th.band.' + k))}</span>`;
    const ol = (k, key) => `<span class="dcSw dcOl" data-tone="${k}"><i></i>${esc(E.t(key))}</span>`;
    const group = (id, title, body) => `<section class="dcLegG" data-open="${off[id] ? 0 : 1}"><button type="button" class="dcLegH" data-act="dcLegG" data-v="${id}" aria-expanded="${!off[id]}">
        <span>${esc(title)}</span><i aria-hidden="true"></i></button>${off[id] ? '' : `<div class="dcLegB">${body}</div>`}</section>`;
    return `<div class="dcLeg">
      ${group('rack', E.t('dc.th.legend'), `<div class="dcSws">${['ok', 'high', 'crit', 'low'].map(sw).join('')}${info(E, [E.t('dc.th.legendI')], 'dc-th-leg')}</div>`)}
      ${group('hall', E.t('dc.thr.lgHall'), `<div class="dcSws"><span>${esc(E.t('dc.thr.outline'))}</span>${ol('ok', 'dc.thr.normal')}${ol('medium', 'dc.thr.medium')}${ol('high', 'dc.thr.high')}${ol('critical', 'dc.thr.critical')}</div>
        <p class="dcLegN"><span class="dcFeed">${esc(t(E, 'dc.thr.feedChip', { f: 'A' }))}</span> ${esc(E.t('dc.thr.oneFeed'))}</p><p class="dcLegN">· ${esc(E.t('dc.thr.dots'))}</p>`)}
      ${group('marks', E.t('dc.thr.lgMarks'), `<div class="dcSws"><span class="dcSw dcSelSw"><i></i>${esc(E.t('dc.thr.selected'))}</span><span class="dcSw" data-band="stale"><i></i>${esc(E.t('dc.th.stale'))}</span></div>
        <p class="dcLegN"><span class="dcSw dcRoseSw"><i></i></span> ${esc(E.t('dc.thr.rose'))}</p>`)}
      <p class="dcLegN dcLegC">${esc(E.t('dc.thr.measured'))}</p></div>`;
  }
  /* the rack on screen: the one its card is open on */
  const cardRack = E => {
    const dc = E.data.dataCentre, id = E.state.dcRack;
    if(!id || !dc || !dc.thermal) return null;
    for(const h of dc.thermal.halls) for(const r of h.rows){ const k = r.racks.find(x => x.id === id); if(k) return { rack: k, row: r, hall: h }; }
    return null;
  };
  function thermalChooser(E){
    const dc = E.data.dataCentre, sel = E.state.dcHall && dc.halls.find(h => h.id === E.state.dcHall);
    const opt = (v, label, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(label)}</option>`;
    const room = `<div class="dcRoom"><label for="dcRoomSel">${esc(E.t('dc.thr.room'))}</label><select id="dcRoomSel" class="dcSel" data-chg="dcHall">${opt('', E.t('dc.thr.allRooms'), !sel)}${dc.halls.map(h => opt(h.id, word(E, h), sel && sel.id === h.id)).join('')}</select>${info(E, [E.t('dc.thr.roomI')], 'dc-th-room')}</div>`;
    if(!sel) return room + `<div class="dcHallList">${dc.halls.map(h => {
      const th = thermalOf(E, h.id), racks = th ? racksOf(th) : [];
      const over = racks.filter(k => !k.stale && k.inletC > dc.band.recommendedC[1]).length;
      const top = Math.max(...racks.filter(k => !k.stale).map(k => k.inletC));
      return `<button type="button" class="dcHallRow" data-act="dcHall" data-v="${esc(h.id)}" data-sev="${hallTone(E, h.id)}">
        <span class="dcHallRowN">${esc(word(E, h))}</span><b>${esc(num(top, 1) + ' ' + unitWord(E, '°C'))}</b>
        <span class="dcHallRowS">${esc(over ? t(E, 'dc.h.over', { n: over }) : E.t('dc.th.within'))}</span></button>`;
    }).join('')}</div>${path(E, sel, null, null)}`;
    const th = thermalOf(E, sel.id), row = th && th.rows.find(r => r.id === E.state.dcRow), cur = cardRack(E);
    const chips = th ? `<div class="dcChips">${th.rows.map(r => `<button type="button" class="dcChip" data-act="dcRow" data-v="${esc(r.id)}" data-sev="${esc(rowTone(E, r))}" aria-pressed="${!!row && row.id === r.id}">${esc(r.id)}</button>`).join('')}</div>` : '';
    const note = window.EKO_DC_CFD ? window.EKO_DC_CFD.note(E, sel.id) : '';
    const sync = note ? `<p class="dcSync">${esc(note)}</p>` : `<p class="dcSync">${esc(t(E, 'dc.thr.sync', { t: hhmm(Math.floor(E.nowMs() / 900000) * 900000) }))}${info(E, [E.t('dc.thr.syncI')], 'dc-th-sync')}</p>`;
    const racks = row ? sync + `<div class="dcRackGrid" role="list" aria-label="${esc(t(E, 'dc.th.row', { r: row.id }))}">${row.racks.map(k => `<button type="button" role="listitem" class="dcRack" data-band="${band(E, k)}"${k.rose ? ' data-rose="1"' : ''} data-act="dcRack" data-v="${esc(k.id)}" aria-pressed="${!!cur && cur.rack.id === k.id}" title="${esc(k.id)}">
        <span dir="ltr">${esc(k.id.slice(-2))}</span><b>${k.stale ? '--' : esc(num(k.inletC, 1))}</b>${window.EKO_DC_CFD ? window.EKO_DC_CFD.tile(E, k, row.id, sel.id) : ''}</button>`).join('')}</div>`
      : `<p class="dcNone">${esc(E.t('dc.th.chooseRow'))}</p>`;
    return room + chips + racks + path(E, sel, row, cur);
  }
  /* a row's state: the highest priority among the alarms of its racks */
  const rowTone = (E, row) => { const ids = new Set(row.racks.map(k => k.id)); const a = worst(active(E).filter(x => ids.has(x.asset))); return a ? a.sev : 'ok'; };
  /* Site, hall, row, rack: each one but the last presses back to its level */
  function path(E, sel, row, cur){
    const part = (act, v, label, hall) => `<button type="button" class="dcBack" data-act="${act}" data-v="${esc(v)}"${hall ? ` data-hall="${esc(hall)}"` : ''}>${label}</button>`;
    const parts = [sel ? part('dcHall', '', esc(E.t('dc.th.site'))) : `<b>${esc(E.t('dc.th.site'))}</b>`];
    if(sel) parts.push(`<span class="dcDot" data-tone="${hallTone(E, sel.id)}" aria-hidden="true"></span>` + (row ? part('dcHall', sel.id, esc(word(E, sel))) : `<b>${esc(word(E, sel))}</b>`));
    if(row) parts.push(cur ? part('dcRow', row.id, esc(t(E, 'dc.th.row', { r: row.id })), sel.id) : `<b>${esc(t(E, 'dc.th.row', { r: row.id }))}</b>`);
    return `<p class="dcCrumb dcPath">${parts.join(' › ')}</p>${cur ? `<p class="dcCrumb dcPathR">› <bdi dir="ltr">${esc(cur.rack.id)}</bdi></p>` : ''}`;
  }
  function hotSpots(E){
    const rows = hotRows(E), dc = E.data.dataCentre;
    return `<section class="dcHot"${tag('dc.thermal.w.hot')}><h3 class="dcHotT" data-dashboard-kpi-label>${esc(E.t('dc.th.hot'))}</h3>${rows.length ? rows.map(r => {
      const hall = dc.halls.find(h => h.id === r.hall);
      return `<button type="button" class="dcHotRow" data-act="dcRow" data-hall="${esc(r.hall)}" data-v="${esc(r.row)}" data-sev="${band(E, r.top) === 'crit' ? 'critical' : 'high'}">
        <span>${esc(t(E, 'dc.th.hotRow', { hall: word(E, hall), r: r.row }))}</span><b>${esc(num(r.top.inletC, 1) + ' ' + unitWord(E, '°C'))}</b>
        <span class="dcHallRowS" dir="auto">${esc(r.rose ? t(E, 'dc.th.hotRose', { rack: r.top.id, n: r.rose }) : r.top.id)}</span></button>`;
    }).join('') : `<p class="dcNone">${esc(E.t('dc.th.noHot'))}</p>`}</section>`;
  }
  P.WIDGETS.dcThermalSummary = E => {
    const dc = E.data.dataCentre;
    const inner = dc && dc.thermal ? thermalChooser(E) + legend(E) + (E.state.dcRow && E.state.dcHall ? '' : hotSpots(E)) : `<p class="dcNone">${esc(E.t('dc.none'))}</p>`;
    /* where another page of the module opened this one from, and the way back */
    const from = E.state.dcThFrom, back = from && subOn(from) ? `<p class="dcThBack"><button type="button" class="btnG btnSm dcBackTo" data-act="dcThBack"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>${esc(t(E, 'dc.th.back', { p: E.t('dc.nav.' + from) }))}</button></p>` : '';
    return C().summaryShell(E, E.t('dc.th.t'), `<div class="dcThermal">${back}${inner}</div>`);
  };

  function hallDetail(E, hall){
    const dc = E.data.dataCentre, th = thermalOf(E, hall.id), racks = th ? racksOf(th).filter(k => !k.stale) : [];
    const over = racks.filter(k => k.inletC > dc.band.recommendedC[1]).length;
    const limit = dc.thermal.supplyLimitC;
    const line = (key, value, tone) => `<div class="dcKv"${tone ? ` data-sev="${tone}"` : ''}><span>${esc(E.t(key))}</span><b>${esc(value)}</b></div>`;
    return `<div class="alcard dcCard"${tag('dc.thermal.w.hall')}><div class="dcH"><span class="alcardt">${esc(word(E, hall))}</span>
        <button type="button" class="dcBack" data-act="dcHall" data-v="">${esc(E.t('dc.th.site'))}</button></div>
      ${line('dc.th.supply', t(E, 'dc.th.supplyV', { v: num(th.supplyC, 1), l: num(limit, 1), s: E.t(th.supplyC > limit ? 'dc.th.above' : 'dc.th.below') }), th.supplyC > limit ? 'high' : '')}
      ${line('dc.th.it', num(hall.itKw) + ' ' + E.t('dc.u.kW'))}
      ${line('dc.th.worst', num(Math.max(...racks.map(k => k.inletC)), 1) + ' ' + unitWord(E, '°C'), over ? 'high' : '')}
      ${line('dc.th.over', String(over))}
      ${line('dc.th.chillers', t(E, 'dc.th.of', { a: dc.thermal.chillers.running, b: dc.thermal.chillers.total }))}
      ${line('dc.th.dew', E.t('dc.th.notMetered'))}
      ${word(E, th, 'note') ? `<p class="dcMeta">${esc(word(E, th, 'note'))}</p>` : ''}
      <h4 class="dcSub">${esc(E.t('dc.thr.units'))}</h4><p class="dcMeta">${esc(E.t('dc.thr.noUnits'))}</p></div>`;
  }
  P.WIDGETS.dcThermalPanel = E => {
    const dc = E.data.dataCentre, sel = dc && E.state.dcHall && dc.halls.find(h => h.id === E.state.dcHall), TH = window.EKO_DC_TH;
    const CF = window.EKO_DC_CFD, cfd = !!(sel && CF && CF.on(E) && sel.id === dc.cfd.hall);
    const rk = sel && TH && !cfd ? cardRack(E) : null;
    const body = !dc ? `<p class="dcNone">${esc(E.t('dc.none'))}</p>`
      : cfd ? CF.panel(E)
      : rk ? TH.rackCard(E, rk)
      : sel ? hallDetail(E, sel)
      : `<div class="alcard dcCard"${tag('dc.thermal.w.hall')}><div class="dcH"><span class="alcardt">${esc(E.t('dc.th.pick'))}</span></div>
          <div class="dcPickGrid">${dc.halls.map(h => hallCard(E, h, true).replace('<div class="dcHall"', `<div class="dcHall dcPick" data-act="dcHall" data-v="${esc(h.id)}" role="button" tabindex="0"`)).join('')}</div></div>`;
    const head = (TH ? TH.cfdButton(E) : '') + (C().mkEye ? C().mkEye(E) : '');
    return C().modShell(E, E.t(cfd ? 'dc.cfd.t' : rk ? 'dc.thr.rack' : sel ? 'dc.th.hall' : 'dc.h.t'), '', cfd ? '' : head, body, 'alarms', true);
  };

  /* ------------------------------------------------------------ side cards */
  const later = (E, key) => `<button type="button" class="btnG btnSm" disabled title="${esc(E.t('dc.nd.later'))}">${esc(E.t(key))}</button>`;
  /* the way into the Schematic, for what its drawing holds, where the project has that page on */
  const schemBtn = (E, id, key) => {
    const SC = window.EKO_DC_SC;
    return subOn('schem') && SC && SC.drawn && SC.drawn(E, id) ? `<button type="button" class="btnG btnSm" data-act="dcScOpen" data-v="${esc(id)}">${esc(E.t(key))}</button>` : '';
  };
  const cardOf = (E, kind, body) => `<aside class="dcNc alcard" data-card="${kind}" aria-label="${esc(E.t('dc.' + kind + '.t'))}"><div class="dcNcH"><span class="alcardt">${esc(E.t('dc.' + kind + '.t'))}</span>
    <button type="button" class="dcNcX" data-act="dcCardClose" aria-label="${esc(E.t('dc.' + kind + '.x'))}">×</button></div>${body}</aside>`;
  /* a node: what it is, its figures, its alarm and what can be opened from it */
  function nodeCard(E, id){
    const dc = E.data.dataCentre, P0 = dc.power;
    const gen = P0.gens.units.find(u => u.id === id), n = gen ? null : P0.nodes.find(x => x.id === id && x.type);
    if(!gen && !n) return '';
    const type = gen ? 'gen' : n.type, hall = n && n.hall ? dc.halls.find(h => h.id === n.hall) : null;
    const about = (P0.about || {})[type];
    const what = about ? fill(word(E, about), { f: n && n.feed, hall: hall ? word(E, hall) : '' }) : '';
    const lines = gen ? [E.t('dc.nd.standby'), t(E, 'dc.nd.fuel', { p: gen.fuelPct, l: num(gen.fuelL) })]
      : type === 'board' ? [t(E, 'dc.sl.board', { v: num(n.kw) })] : nodeLines(E, n, null).slice(1);
    const alarm = worst(active(E).filter(a => a.asset === id));
    /* the mechanical board's switch is assumed: there is no record of it to open */
    const record = type !== 'board';
    const shown = record && inModel(id);
    const menu = !record ? '' : `<div class="dcNcBtns">${shown ? `<button type="button" class="btnG btnSm" data-act="dcShow" data-asset="${esc(id)}">${esc(E.t('dc.nd.show'))}</button>` : ''}
      <button type="button" class="btnG btnSm" ${openAsset(id)}>${esc(E.t('dc.nd.details'))}</button>${schemBtn(E, id, 'dc.nd.schem')}${gen && subOn('gens') ? `<button type="button" class="btnG btnSm" data-act="goSub" data-mod="datacentre" data-sub="gens" data-page="dc-gens">${esc(E.t('dc.nd.gens'))}</button>` : ''}
      ${shown ? '' : `<span class="dcNcNo">${esc(E.t('dc.nd.noObj'))}</span>`}</div>`;
    return cardOf(E, 'nd', `<p class="dcNcWho">${record ? `<button type="button" class="dcNcTag" dir="ltr" ${openAsset(id)}>${esc(id)}</button>` : `<b class="dcMono" dir="ltr">${esc(id)}</b>`} <span>${esc(what)}</span></p>
      ${lines.map(l => `<p class="dcNcLine">${esc(l)}</p>`).join('')}
      <p class="dcNcAl" data-sev="${esc(alarm ? alarm.sev : 'ok')}"><i aria-hidden="true"></i><span>${esc(alarm ? word(E, alarm, 'title') || word(E, alarm, 'plain') : E.t('dc.nd.none'))}</span></p>
      ${menu}<div class="dcNcBtns"><button type="button" class="btnG btnSm" data-act="dcWi" data-v="${esc(id)}">${esc(E.t('dc.nd.wi'))}</button></div>`);
  }
  /* a hall: how it is fed, its load and its warmest rack inlet */
  function hallSide(E, id){
    const h = E.data.dataCentre.halls.find(x => x.id === id);
    if(!h) return '';
    const go = (act, key) => `<button type="button" class="btnG btnSm" data-act="${act}" data-v="${esc(id)}">${esc(E.t(key))}</button>`;
    return cardOf(E, 'hc', `<p class="dcNcWho"><b>${esc(word(E, h))}</b> <span>${esc(h.feeds.length < 2 ? t(E, 'dc.hc.one', { f: h.feeds }) : E.t('dc.hc.two'))}</span></p>
      <p class="dcNcLine">${esc(t(E, 'dc.hc.load', { v: num(h.itKw), c: num(h.capKw), t: num(h.inletC, 1) }))}</p>
      <div class="dcNcBtns">${subOn('thermal') ? go('dcHcThermal', 'dc.hc.thermal') : ''}${later(E, 'dc.nd.show')}${later(E, 'dc.hc.plan')}${go('dcHcTrace', 'dc.hc.trace')}</div>`);
  }

  /* ------------------------------------------------------------ single line */
  /* the same chain as an electrical single line, top to bottom: the utility, the MV breaker and bus, the transformers,
     the LV board in two sections with its coupler, the generator bus, the transfer switches, the UPS systems
     (rectifier, battery, inverter), the PDU breakers, the PDUs and the halls. Feed A on the left in both languages. */
  const SL_W = 1240;
  function singleLine(E, tr){
    const dc = E.data.dataCentre, P0 = dc.power, S = P0.single || {}, W = SL_W, mid = W / 2;
    const state = (a, b) => { const l = P0.links.find(x => x[0] === a && x[1] === b); return l ? l[2] || 'on' : 'on'; };
    const util = P0.nodes.find(n => n.type === 'util'), gens = P0.nodes.find(n => n.kind === 'gens'), board = P0.nodes.find(n => n.kind === 'board');
    const ats = P0.nodes.filter(n => n.type === 'ats');
    const ups = ['A', 'B'].map(f => P0.nodes.filter(n => n.type === 'ups' && n.feed === f));
    const upsRow = [].concat(ups[0], board ? [board] : [], ups[1]);
    const pdus = [].concat(...dc.halls.map(h => P0.nodes.filter(n => n.type === 'pdu' && n.hall === h.id).sort((a, b) => a.feed.localeCompare(b.feed))));
    const RPX = window.EKO_DC_RP, RS = RPX && RPX.state(E);   /* the replay: lines carry their flow, no marks, no presses */
    const planned = id => (dc.work || []).find(w => w.asset === id), work = id => RS ? null : planned(id);
    const alarmOf = id => RS ? null : worst(active(E).filter(a => a.asset === id));
    const T = (x, y, inner, cls, anchor) => `<text x="${x}" y="${y}" class="${cls || 'dcNodeS'}"${anchor ? ` text-anchor="${anchor}"` : ''}>${rtl(E, inner)}</text>`;
    const ass = s => `<tspan class="dcAss">${esc(s)}</tspan> <tspan class="dcA">A</tspan>`;
    const seg = (d, st, key, kind) => `<path class="dcSeg" data-state="${st}"${RS ? RPX.flowAttr(RS, key, kind, st === 'off') : ''}${pathAttr(tr, key)} d="${d}"/>`;
    const dot = (x, y) => `<circle class="dcJoin" cx="${x}" cy="${y}" r="2.6"/>`;
    const sq = (x, y, cls, title) => `<rect class="${cls}" x="${x - 6}" y="${y}" width="12" height="12">${title ? `<title>${esc(title)}</title>` : ''}</rect>`;
    /* a box: its lines (already escaped), the first one the name; units open their record */
    const box = (n, x, y, w, lines, opts) => {
      const o = opts || {}, alarm = n.id && alarmOf(n.id);
      const over = RS && n.id && (n.type === 'util' || n.type === 'ats' || n.type === 'ups' || (n.kind === 'board' && o.dashed)) ? RPX.lines(E, n, RS) : null;
      if(over) lines = over.map(esc);
      const h = 10 + lines.length * 15;
      return `<g class="dcNode" data-kind="${o.kind || 'unit'}"${RS ? '' : o.kind === 'hall' ? press(E, 'dcHallCard', o.hall) : press(E, 'dcNode', n.id)}${RS && RPX.nodeState(RS, n) ? ` data-rp="${RPX.nodeState(RS, n)}"` : ''}${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}${o.dashed ? ' data-work="1"' : ''}${pathAttr(tr, o.key || n.id)}>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>${lines.map((l, i) => T(x + 8, y + 16 + i * 15, l, i === 0 ? 'dcNodeT' : 'dcNodeS')).join('')}${markAt(E, alarm, x + w - 8, y - 4)}${workAt(E, n.id && o.kind !== 'hall' ? work(n.id) : null, x + w - (alarm ? 32 : 8), y - 4)}</g>`;
    };
    const out = [];
    const Y = { mvBus: 88, lv: 166, gen: 184, ats: 204, atsBus: 256, ups: 268, rbi: 332, brk: 400, pdu: 420, hall: 480 };
    /* the utility, the MV breaker (not monitored) and the MV bus */
    const xA = Math.round(W * 0.27), xB = Math.round(W * 0.73);
    out.push(box(util, mid - 110, 6, 220, [esc(util.id), esc(t(E, 'dc.pc.of', { v: num(util.kw), c: num(util.capKw) }))]));
    out.push(seg(`M${mid},46 V58 M${mid},70 V${Y.mvBus}`, 'on', '', 'mv'), `<rect class="dcHatch" x="${mid - 6}" y="58" width="12" height="12"/>`);
    out.push(T(mid - 14, 68, esc(t(E, 'dc.sl.mv', { v: num(util.kw) })), 'dcNodeS', 'end'), T(mid + 14, 68, ass(word(E, S, 'mvBreaker') || '')));
    out.push(seg(`M${xA},${Y.mvBus} H${xB}`, 'on', '', 'mv'), dot(mid, Y.mvBus), T(xA - 8, Y.mvBus - 4, ass(t(E, 'dc.sl.mvBus', { kv: S.mvKv })), 'dcNodeS', 'end'));
    /* the two transformers and LV incomers, the LV board in two sections and its coupler */
    (S.tx || []).forEach((id, i) => {
      const x = i ? xB : xA, side = i ? 'end' : '', dx = i ? -16 : 16;
      out.push(dot(x, Y.mvBus), seg(`M${x},${Y.mvBus} V97 M${x},129 V140 M${x},152 V${Y.lv}`, 'on', '', 'mv'),
        `<circle class="dcTx" cx="${x}" cy="106" r="9"/><circle class="dcTx" cx="${x}" cy="120" r="9"/>`, `<rect class="dcHatch" x="${x - 6}" y="140" width="12" height="12"/>`,
        T(x + dx, 106, ass(t(E, 'dc.sl.tx', { id, kv: S.mvKv, v: S.lvV })), 'dcNodeS', side), T(x + dx, 120, ass(E.t('dc.sl.txR')), 'dcNodeS', side),
        T(x + (i ? -12 : 12), 150, ass((S[E.lang === 'ar' ? 'incomersAr' : 'incomersEn'] || [])[i] || ''), 'dcNodeS', side), dot(x, Y.lv));
    });
    out.push(T(16, Y.lv - 6, esc(t(E, 'dc.sl.lv', { v: S.lvV }))), seg(`M16,${Y.lv} H${mid - 8} M${mid + 8},${Y.lv} H${W - 130}`, 'on', '', 'mv'),
      `<rect class="dcHatch" x="${mid - 6}" y="${Y.lv - 6}" width="12" height="12"/>`, T(mid, Y.lv - 12, ass(S.coupler || ''), 'dcNodeS', 'middle'));
    /* the generators, their breaker (inferred from the transfer switches) and the generator bus, on standby */
    if(gens){
      const g = P0.gens, gx = W - 60;
      out.push(`<g${pathAttr(tr, gens.id)} class="dcGenSym"><circle cx="${gx}" cy="40" r="15"/>${T(gx, 45, 'G', 'dcNodeT', 'middle')}</g>`,
        T(gx - 24, 36, esc(t(E, 'dc.pc.gens', { r: g.ready, n: g.total })), 'dcNodeT', 'end'), T(gx - 24, 51, esc(RS && RPX.lines(E, gens, RS) ? RPX.lines(E, gens, RS)[1] : E.t('dc.sl.standby')), 'dcNodeS', 'end'),
        seg(`M${gx},55 V112 M${gx},124 V${Y.gen}`, 'standby', '', 'gen'), `<rect class="dcInf" x="${gx - 6}" y="112" width="12" height="12"/>`,
        T(gx - 14, 116, ass(S.genBreaker || ''), 'dcNodeS', 'end'), T(gx - 14, 131, esc(t(E, 'dc.sl.inferred', { a: ats.map(a => a.id).join(', ') })), 'dcNodeS', 'end'),
        seg(`M16,${Y.gen} H${gx}`, 'standby', '', 'gen'), T(W - 16, Y.gen + 14, esc(E.t('dc.sl.genBus')), 'dcNodeS', 'end'));
    }
    /* the UPS row: feed A, the mechanical board, feed B */
    const slot = W / upsRow.length, centre = {};
    upsRow.forEach((n, i) => { centre[n.id] = Math.round(i * slot + slot / 2); });
    /* the transfer switches over their UPS systems; ATS-M over the board */
    const children = id => P0.links.filter(l => l[0] === id && P0.nodes.some(n => n.id === l[1] && n.type === 'ups')).map(l => l[1]);
    ats.concat(board ? [board] : []).forEach(n => {
      const kids = n.kind === 'board' ? [] : children(n.id);
      const cx = kids.length ? Math.round(kids.reduce((a, k) => a + centre[k], 0) / kids.length) : centre[n.id];
      const w = n.kind === 'board' ? 240 : 180;
      out.push(seg(`M${cx - 30},${Y.lv} V${Y.ats}`, state(util.id, n.id), util.id + '>' + n.id), dot(cx - 30, Y.lv));
      if(gens) out.push(seg(`M${cx + 30},${Y.gen} V${Y.ats}`, state(gens.id, n.id), gens.id + '>' + n.id), dot(cx + 30, Y.gen));
      out.push(n.kind === 'board'
        ? box(n, cx - w / 2, Y.ats, w, [ass(n.id), esc(t(E, 'dc.sl.board', { v: num(n.kw) }))], { kind: 'board' })
        : box(n, cx - w / 2, Y.ats, w, [esc(n.id), esc(t(E, 'dc.pc.in', { f: n.feed, v: num(n.kwIn) }))]));
      if(n.kind === 'board') out.push(seg(`M${cx},${Y.ats + 40} V${Y.ups}`, 'on', '', n.id),
        box(n, cx - 80, Y.ups, 160, [esc(E.t('dc.pc.board')), esc(t(E, 'dc.sl.boardKw', { v: num(n.kw) }))], { kind: 'board', dashed: true, key: '' }));
      else {
        out.push(seg(`M${cx},${Y.ats + 40} V${Y.atsBus}`, 'on', n.id), dot(cx, Y.atsBus));
        kids.forEach(k => out.push(seg(`M${cx},${Y.atsBus} H${centre[k]} V${Y.ups}`, state(n.id, k), n.id + '>' + k)));
      }
    });
    /* each UPS: its box, rectifier, battery and inverter, and its own bus down to its PDU breakers */
    const pduSlot = W / pdus.length, pduX = {};
    pdus.forEach((p, i) => { pduX[p.id] = Math.round(i * pduSlot + pduSlot / 2); });
    [].concat(ups[0], ups[1]).forEach((u, k) => {
      const cx = centre[u.id], busY = 364 + k * 8;
      out.push(box(u, cx - 98, Y.ups, 196, [esc(u.id), esc(t(E, 'dc.pc.load', { v: num(u.kw), p: u.pct, f: u.feed })), esc(t(E, 'dc.pc.battery', { m: u.batteryMin }))]));
      out.push(`<g class="dcRbi"${pathAttr(tr, u.id)}>${['R', 'B', 'I'].map((l, i) => `<rect x="${cx - 42 + i * 30}" y="${Y.rbi}" width="24" height="20" rx="2"/>${T(cx - 30 + i * 30, Y.rbi + 14, l, 'dcNodeS', 'middle')}`).join('')}</g>`,
        seg(`M${cx - 30},${Y.ups + 55} V${Y.rbi} M${cx - 18},${Y.rbi + 10} H${cx - 12} M${cx + 12},${Y.rbi + 10} H${cx + 18}`, 'on', u.id));
      const kids = P0.links.filter(l => l[0] === u.id && pduX[l[1]] != null).map(l => l[1]);
      kids.forEach(p => out.push(seg(`M${cx + 30},${Y.rbi + 20} V${busY} H${pduX[p]} V${Y.brk}`, state(u.id, p), u.id + '>' + p)));
      if(kids.length > 1) out.push(dot(cx + 30, busY));
    });
    /* the PDU breakers (read from the site), the PDUs and the halls */
    pdus.forEach(p => {
      const x = pduX[p.id], st = state(P0.links.find(l => l[1] === p.id)[0], p.id), w = planned(p.id);
      out.push(sq(x, Y.brk, 'dcBrk' + (st === 'off' ? ' dcBrkOpen' : ''), E.t(st === 'off' ? 'dc.sl.open' : 'dc.sl.closed')), seg(`M${x},${Y.brk + 12} V${Y.pdu}`, st, ''));
      out.push(box(p, x - pduSlot / 2 + 8, Y.pdu, pduSlot - 16, [esc(p.id)].concat(w ? esc(w.wo) : p.kw != null ? esc(t(E, 'dc.sl.pdu', { v: num(p.kw), p: p.pct })) : []), { dashed: !!w }));
      out.push(seg(`M${x},${Y.pdu + 40} V${Y.hall}`, state(p.id, 'hall:' + p.hall), p.id + '>hall:' + p.hall));
    });
    dc.halls.forEach(h => {
      const mine = pdus.filter(p => p.hall === h.id);
      if(!mine.length) return;
      const x1 = pduX[mine[0].id] - pduSlot / 2 + 8, x2 = pduX[mine[mine.length - 1].id] + pduSlot / 2 - 8;
      const line = h.feeds.length < 2 ? t(E, 'dc.pc.hallOne', { v: num(h.itKw), f: h.feeds }) : t(E, 'dc.pc.of', { v: num(h.itKw), c: num(h.capKw) });
      out.push(box({ id: '' }, x1, Y.hall, x2 - x1, [esc(word(E, h)), esc(line)].concat(tr && tr.hall === h.id ? [esc(tr.rack.id)] : []), { kind: 'hall', hall: h.id, key: 'hall:' + h.id }));
    });
    const defs = '<defs><pattern id="dcHatchP" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0,0 V4" class="dcHatchL"/></pattern></defs>';
    return `<svg class="dcChain dcSl" dir="ltr"${tr ? ' data-trace="1"' : ''}${RS ? ' data-rp="1"' : ''} ${zoomStyle(E, 900)} viewBox="0 0 ${W} ${Y.hall + 64}" role="img" aria-label="${esc(E.t('dc.sl.t'))}">${defs}${out.join('')}</svg>`;
  }
  const slLegend = (E, tr) => `<div class="dcLegend dcSlLeg"><span data-k="ass"><b>A</b> ${esc(E.t('dc.sl.lg.ass'))}</span><span>${esc(t(E, 'dc.sl.lg.st', { n: E.data.dataCentre.records.readS.EPMS }))}</span><span data-state="on">${esc(E.t('dc.pc.leg.on'))}</span>
    <span data-state="standby">${esc(E.t('dc.pc.leg.standby'))}</span><span data-state="off">${esc(E.t('dc.pc.leg.off'))}</span><span data-k="read">${esc(E.t('dc.sl.lg.read'))}</span>
    <span data-k="inf">${esc(E.t('dc.sl.lg.inf'))}</span><span data-k="hatch">${esc(t(E, 'dc.sl.lg.hatch', { n: E.data.dataCentre.depends.unmonitoredN }))}</span><span>${esc(E.t('dc.sl.lg.dot'))}</span><span>${esc(E.t('dc.sl.lg.rbi'))}</span><span>${esc(E.t('dc.sl.lg.tx'))}</span>${tr
    ? `<span data-state="pathA">${esc(E.t('dc.pc.leg.a'))}</span><span data-state="pathB">${esc(E.t('dc.pc.leg.b'))}</span>` : ''}</div>`;

  /* ----------------------------------------------------------- power events */
  /* the last 24 hours' events from the device logs, the latest first; its ladder, step by step, with each source */
  /* the logs count back from the present ten minutes, the grid the meters keep their 10 minute values on, so an event
     always falls in the same ten minutes of the Power quality page's harmonics */
  const tenNow = E => Math.floor(E.nowMs() / 600000) * 600000;
  /* an event's first step */
  const evBase = (E, ev) => tenNow(E) - ev.agoMin * 60000 + (ev.sec || 0) * 1000;
  /* a page of this module the project has switched off is not linked to */
  const subOn = id => { const m = L.nav.modules.find(x => x.id === 'datacentre'), s = m && (m.subs || []).find(x => x.id === id); return (!!s && !s.locked) || (id === 'triage' && !!triageEntry()); };
  /* the Alarm Center entry of the menu when it opens this module's Alarm Center page (alarmCenterPlace 'menu') */
  const triageEntry = () => {
    const d = (window.INJECTED_PROJECT_CONFIG || {}).dashboard || {}, m = L.nav.modules.find(x => x.id === 'alarm-center');
    return m && m.pageId === 'dc-triage' && (d.modules || []).includes('alarm-center') && !(d.lockedPages || []).includes('alarm-center') ? m : null;
  };
  /* the way to this module's Alarm Center page: [page, menu entry, subpage] */
  const triageRoute = () => triageEntry() ? ['dc-triage', 'alarm-center', null] : ['dc-triage', 'datacentre', 'triage'];
  const goTriage = E => { const r = triageRoute(); E.go(r[0], r[1], r[2]); };
  function powerEvents(E){
    const dc = E.data.dataCentre, evs = dc.power.events || [];
    const head = `<div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('dc.ev.t'))}</span>${info(E, [E.t('dc.ev.i')], 'dc-ev')}</div>
      <p class="dcMeta">${esc(!evs.length ? E.t('dc.ev.none') : evs.length === 1 ? E.t('dc.ev.n1') : t(E, 'dc.ev.n', { n: evs.length }))}</p>`;
    if(!evs.length) return `<div class="alcard dcCard dcEv"${tag('dc.power.w.events')}>${head}</div>`;
    const ev = evs[0], base = evBase(E, ev);
    const at = s => base + s.at * 1000, fin = s => at(s) + s.fin * 1000, eko = s => Math.floor(fin(s) / 60000) * 60000 + 60000;
    const step = key => ev.steps.find(s => s.key === key) || ev.steps[0];
    const lost = step('lost'), back = step('utilBack'), tf = step('transfer'), rt = step('retransfer');
    const gap = back.at - lost.at, open = !E.state.dcEvShut, showed = !!E.state.dcEvShowed;
    const row = t(E, 'dc.ev.row', { a: ev.asset, d: t(E, 'dc.ev.dur', { m: Math.floor(gap / 60), s: gap % 60 }), f: hhmm(at(tf)), to: hhmm(at(rt)) });
    const pqRow = dc.pq && subOn('pq') ? pqRowOf(E, at(lost)) : null;
    const see = pqRow ? `<button type="button" class="btnG btnSm dcEvSee" data-act="dcPqSee" data-v="${esc(pqRow.id)}" data-tip="${esc(t(E, 'dc.ev.seePqTip', { t: hhmm(at(lost)) }))}">${esc(E.t('dc.ev.seePq'))}</button>` : '';
    const RPX = window.EKO_DC_RP, rp = !!(RPX && RPX.on(E)), rpRow = i => RPX ? RPX.rowAttr(E, i) : '', SERX = window.EKO_DC_SER, msv = !!(SERX && SERX.ms(E));
    const evRow = `<div class="dcEvLine"><button type="button" class="dcEvRow" data-act="dcEvLadder" aria-expanded="${open}" title="${esc(E.t(open ? 'dc.ev.close' : 'dc.ev.open'))}">
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="${open ? 'M4 6l4 4 4-4' : 'M6 4l4 4-4 4'}"/></svg><b class="dcMono">${hhmm(at(lost))}</b><span>${esc(row)}</span></button>${RPX ? RPX.start(E, 'events') : ''}${whEvBtn(E, at(lost), 'events', 'dcEvWh')}${see}</div>`;
    if(!open && !rp) return `<div class="alcard dcCard dcEv"${tag('dc.power.w.events')}>${head}${evRow}</div>`;
    let body = '';
    ev.steps.forEach((s, i) => {
      body += `<tr${rpRow(i)}><td>${i + 1}</td><td>${esc(word(E, s))} ${info(E, [word(E, s, 'src')], 'dc-ev-' + s.key)}</td>
        <td class="dcMono">${hhmmss(at(s))}</td><td class="dcMono">${hhmmss(fin(s))}</td><td class="dcMono">${hhmmss(eko(s))}</td>
        <td>${esc(E.t('dc.ev.by.' + s.by))}<small dir="${E.lang === 'ar' && s.devicesAr ? 'rtl' : 'ltr'}">${esc((E.lang === 'ar' && s.devicesAr) || s.devices)}</small></td>
        <td><span class="dcSrcs">${s.paths.map(p => `<span class="dcSrc" data-src="${p}">${esc(E.t('dc.ev.p.' + p))}</span>`).join('')}</span></td></tr>`;
      const next = ev.steps[i + 1];
      if(showed && (!next || eko(next) !== eko(s))){
        const first = ev.steps.findIndex(x => eko(x) === eko(s));
        if(i > first) body += `<tr class="dcEvGrp"><td colspan="7">${esc(t(E, 'dc.ev.group', { t: hhmmss(eko(s)), a: first + 1, b: i + 1 }))}</td></tr>`;
      }
    });
    const cols = ['n', 'ev', 'dev', 'fin', 'eko', 'by', 'paths'].map(c => `<th scope="col">${esc(E.t('dc.ev.c.' + c))}</th>`).join('');
    const util = dc.power.nodes.find(n => n.type === 'util') || { kw: 0 };
    const upsKw = dc.power.nodes.filter(n => n.type === 'ups').reduce((sum, n) => sum + (n.kw || 0), 0);
    const run = rt.at - tf.at, batt = tf.at - lost.at;
    const foot = t(E, 'dc.ev.footI', { f: hhmm(at(tf)), to: hhmm(at(rt)), m: Math.round(run / 60), g: num(util.kw * run / 3600), s: batt, b: num(upsKw * batt / 3600, 1) });
    if(rp){
      /* the replay: the one line above its bar, the ladder under them with the step it is on marked; the row, tools and note step aside */
      const draw = RPX.view(E) === 'single' ? singleLine(E, null) : powerDrawing(E, null);
      return `<div class="alcard dcCard dcEv dcRpCard" data-rp="1"${tag('dc.power.w.events')}><div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t('dc.ev.t'))}</span>${info(E, [E.t('dc.ev.i')], 'dc-ev')}<span class="dcGrow"></span>${RPX.views(E)}${zoomBar(E)}</div>
        <div class="dcDraw" data-fit="${(E.state.dcZoom || 1) === 1 ? 1 : 0}">${draw}</div>${RPX.legend(E)}${RPX.bar(E)}
        <div class="dcEvWrap"><table class="dcLadder"><thead><tr>${cols}</tr></thead><tbody>${body}</tbody></table></div></div>`;
    }
    return `<div class="alcard dcCard dcEv"${tag('dc.power.w.events')}>${head}${evRow}
      <div class="dcEvTools"><p><b>${esc(E.t('dc.ev.title'))}</b>${info(E, [E.t('dc.ev.titleI')], 'dc-ev-t')}</p>
        ${SERX ? SERX.sw(E) : ''}${msv ? '' : `<button type="button" class="btnG btnSm" data-act="dcEvShowed" aria-pressed="${showed}">${esc(E.t('dc.ev.showed'))}</button>`}</div>
      ${msv ? SERX.ladder(E) : `<div class="dcEvWrap"><table class="dcLadder"><thead><tr>${cols}</tr></thead><tbody>${body}</tbody></table></div>`}
      <p class="dcEvFoot">${esc(E.t('dc.ev.foot'))}${info(E, [foot], 'dc-ev-foot')}</p></div>`;
  }

  /* ------------------------------------------------------------- the page */
  const PC_TABS = ['chain', 'single', 'events'];
  P.WIDGETS.dcPower = E => {
    const dc = E.data.dataCentre;
    const back = E.state.dcPcFrom === 'schem' && subOn('schem') ? `<button type="button" class="btnG btnSm dcBackTo" data-act="dcPcBack"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>${esc(E.t('dc.sc.rpBack'))}</button>` : E.state.dcPcFrom === 'thermal' && subOn('thermal') ? `<button type="button" class="btnG btnSm dcBackTo" data-act="dcPcBack"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>${esc(E.t('dc.thr.backP'))}</button>` : '';
    const head = `<div class="pwheadrow"><span class="alcardt pgtitle">${esc(E.navName('datacentre', 'power'))}</span>${back}</div>`;
    if(!dc || !dc.power) return `<div class="pwarea dcPower" data-pg="dc-power">${head}<p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const tab = PC_TABS.includes(E.state.dcPcTab) ? E.state.dcPcTab : 'chain';
    const RPX = window.EKO_DC_RP, rp = !!(RPX && RPX.on(E));   /* the replay of the last power event: no trace, no cards */
    const tr = tab !== 'events' && !rp && E.state.dcTrace ? traceOf(E, E.state.dcTrace) : null;
    const tabs = `<div class="pftabs dcTabs" role="tablist">${PC_TABS.map(id =>
      `<button type="button" class="pftab" role="tab" aria-selected="${id === tab}" data-act="dcPcTab" data-v="${id}">${esc(E.t('dc.pc.tab.' + id))}</button>`).join('')}</div>`;
    let card;
    if(tab === 'events') card = powerEvents(E);
    else {
      const single = tab === 'single';
      const WI = window.EKO_DC_WI, side = rp ? '' : WI && WI.on(E) ? WI.card(E) : E.state.dcHc ? hallSide(E, E.state.dcHc) : E.state.dcNd ? nodeCard(E, E.state.dcNd) : '';
      const chip = tr ? `<span class="dcTrChip"><b>${esc(E.t('dc.tr.chip'))}</b> <span dir="ltr">${esc(tr.rack.id)}</span>
        <button type="button" class="btnG btnSm" data-act="dcTrClear">${esc(E.t('dc.tr.clear'))}</button></span>` : '';
      card = `<div class="alcard dcCard dcPcCard"${tag('dc.power.w.chain')}><div class="dcH dcPcHead"><span class="alcardt" data-dashboard-kpi-label>${esc(E.t(single ? 'dc.sl.t' : 'dc.pc.title'))}</span>${info(E, [E.t(single ? 'dc.sl.i' : 'dc.pc.i')], single ? 'dc-sl' : 'dc-pc')}${chip}${single && RPX ? (rp ? RPX.mode(E) : RPX.start(E, 'sl')) : ''}
          <span class="dcGrow"></span>${rp ? '' : tracePicker(E, tr)}${zoomBar(E)}</div>
        ${rp && single ? RPX.bar(E) : ''}${!single && !rp && window.EKO_DC_AH ? window.EKO_DC_AH.strip(E) : ''}<div class="dcPcBody"><div class="dcDrawWrap"${side ? ' data-card="1"' : ''}><div class="dcDraw">${single ? singleLine(E, tr) : powerDrawing(E, tr)}</div>${side ? `<div class="dcFloat">${side}</div>` : ''}</div>${tr ? traceCard(E, tr) : ''}</div>
        ${single ? slLegend(E, tr) : lineLegend(E, tr)}</div>`;
    }
    return `<div class="pwarea dcPower" data-pg="dc-power">${back ? `<p class="dcThBack">${back}</p>` : ''}${window.EKO_DC_WI && window.EKO_DC_WI.on(E) ? window.EKO_DC_WI.bar(E) : powerBanner(E)}${powerTiles(E)}${tabs}${card}</div>`;
  };

  /* ---------------------------------------------------------- power quality */
  /* What the EPMS power quality meters keep: their event list and their 10 minute THD values, the last 24 h counted back from
     the present ten minutes (as the Power events ladder does). EKO groups and explains them, and places each event
     against the ITIC curve; the waveforms stay in the power monitoring system. Read only: no protection, no switching. */
  const NBSP = ' ', DAY_MS = 86400000;
  /* a time or a code inside Arabic text keeps its own order */
  const iso = (E, s) => E.lang === 'ar' ? '⁦' + s + '⁩' : s;
  const pqOf = E => (E.data.dataCentre || {}).pq || null;
  const pqNow = tenNow;
  const pct = v => v + NBSP + '%';
  const nb = s => String(s).split(' ').join(NBSP);
  /* counts in Arabic: one, two, three to ten, eleven and more take their own forms */
  const count = (E, key, n) => { const r = n % 100;
    return fill(E.t('dc.pq.n.' + key + '.' + (n === 1 ? '1' : n === 2 ? '2' : r >= 3 && r <= 10 ? 'n' : 'm')), { n }); };

  /* the ITIC (CBEMA) curve, 2000 revision, duration in seconds and voltage in percent of nominal. Upper line: 500 % up to
     1/6000 s, falling (straight on the log axis) to 200 % at 1 ms, then 140 % to 3 ms, 120 % to 0.5 s and 110 % after.
     Lower line: 0 % up to 20 ms, then 70 % to 0.5 s, 80 % to 10 s and 90 % after. */
  const T500 = 1 / 6000;
  const iticHi = d => d <= T500 ? 500 : d <= 1e-3 ? 500 - 300 * Math.log10(d / T500) / Math.log10(1e-3 / T500) : d <= 3e-3 ? 140 : d <= 0.5 ? 120 : 110;
  const iticLo = d => d <= 0.02 ? 0 : d <= 0.5 ? 70 : d <= 10 ? 80 : 90;
  const isOut = e => e.type === 'swell' || e.type === 'tra' ? e.mag > iticHi(e.durS) : e.mag < iticLo(e.durS);
  /* the IEEE 1159 category by length (half a cycle to 30 cycles is instantaneous); over 1 min a sag or swell is a long variation */
  const pqClass = (e, hz) => { const d = e.durS;
    if(e.type === 'tra') return 'imp';
    if(e.type === 'int') return d <= 3 ? 'mom' : d <= 60 ? 'temp' : 'sus';
    return d <= 30 / hz ? 'inst' : d <= 3 ? 'mom' : d <= 60 ? 'temp' : e.type === 'sag' ? 'uv' : 'ov'; };
  const typeWord = (E, e) => t(E, 'dc.pq.typeCl', { t: E.t('dc.pq.ty.' + e.type), c: E.t('dc.pq.cl.' + pqClass(e, (pqOf(E).nominal || {}).hz || 50)) });

  /* the feeds: the utility incomer first, then the transfer switches, then the UPS inputs */
  const KIND_RANK = { incomer: 0, ats: 1, ups: 2 };
  const pqFeed = (pq, id) => pq.feeds.find(f => f.id === id) || { id, kind: 'ups', en: id, ar: id };
  const pqRank = (pq, id) => (KIND_RANK[pqFeed(pq, id).kind] || 0) * 10 + pq.feeds.findIndex(f => f.id === id);
  /* every event of the last 24 h, with its time and its place against the envelope */
  function pqEvents(E){ const pq = pqOf(E), A = pqNow(E);
    return pq.events.filter(e => e.agoS >= 0 && e.agoS <= 86400).map(e => Object.assign({}, e, { t: Math.round(A - e.agoS * 1000), out: isOut(e) })); }
  /* the table's rows, newest first: a disturbance (events on several feeds that start within 2 s, one per feed), noise (the
     same small event repeated on one feed: same type, depth within 2 points, length within 20 ms, inside the envelope),
     or a single event */
  function pqRows(E, list){
    const pq = pqOf(E), byTime = list.slice().sort((a, b) => a.t - b.t || pqRank(pq, a.feed) - pqRank(pq, b.feed)), used = new Set(), rows = [];
    byTime.forEach(e => { if(used.has(e.id)) return;
      const per = new Map();
      byTime.forEach(x => { if(!used.has(x.id) && x.t >= e.t && x.t - e.t <= 2000 && !per.has(x.feed)) per.set(x.feed, x); });
      if(per.size < 2) return;
      const mem = [...per.values()].sort((a, b) => pqRank(pq, a.feed) - pqRank(pq, b.feed));
      mem.forEach(x => used.add(x.id)); rows.push({ kind: 'dist', mem, head: mem[0] }); });
    const rest = byTime.filter(e => !used.has(e.id));
    rest.forEach(e => { if(used.has(e.id) || e.out) return;
      const same = rest.filter(x => !used.has(x.id) && !x.out && x.feed === e.feed && x.type === e.type && Math.abs(x.mag - e.mag) <= 2 && Math.abs(x.durS - e.durS) <= 0.02 + 1e-9);
      if(same.length < 2) return;
      same.forEach(x => used.add(x.id)); rows.push({ kind: 'noise', mem: same, head: same[same.length - 1] }); });
    rest.filter(e => !used.has(e.id)).forEach(e => rows.push({ kind: 'one', mem: [e], head: e }));
    rows.forEach(r => { r.id = r.head.id; r.t = r.head.t; r.out = r.mem.some(x => x.out); });
    return rows.sort((a, b) => b.t - a.t);
  }
  /* the row the meters kept for a moment (the Power events ladder opens it) */
  const pqRowOf = (E, ms) => pqRows(E, pqEvents(E)).find(r => r.mem.some(x => Math.abs(x.t - ms) <= 2000)) || null;
  /* the moment the latest power event began, from the device logs */
  const lostAt = E => { const ev = ((E.data.dataCentre.power || {}).events || [])[0]; if(!ev) return null;
    const s = ev.steps.find(x => x.key === 'lost') || ev.steps[0]; return evBase(E, ev) + s.at * 1000; };
  /* a feed's 10 minute values, oldest first; a value is flagged when an event of the feed fell in its ten minutes */
  function pqSeries(E, list, fid, k){
    const pq = pqOf(E), step = pq.thd.stepS * 1000, end = Math.floor(pqNow(E) / step) * step, vals = (pq.thd[k] || {})[fid] || [], mine = list.filter(e => e.feed === fid);
    return vals.map((v, i) => { const te = end - (vals.length - 1 - i) * step, ts = te - step;
      return { ts, te, v, flag: mine.some(e => e.t < te && e.t + e.durS * 1000 > ts) }; });
  }
  const pqMax = sr => sr.reduce((m, p) => p.v != null && !p.flag && (!m || p.v > m.v) ? p : m, null);
  /* the worst event: outside the envelope first, then the deepest and longest */
  const pqSev = e => (e.out ? 1e6 : 0) + Math.abs(100 - e.mag) * Math.log10(e.durS * 1000 + 1);
  function pqFeeds(E, list){ const pq = pqOf(E);
    return pq.feeds.map(f => { const mine = list.filter(e => e.feed === f.id), by = {};
      mine.forEach(e => { by[e.type] = (by[e.type] || 0) + 1; });
      return { f, n: mine.length, by, worst: mine.slice().sort((a, b) => pqSev(b) - pqSev(a))[0] || null,
        outs: mine.filter(e => e.out).sort((a, b) => a.t - b.t), vmax: pqMax(pqSeries(E, list, f.id, 'v')) }; });
  }

  /* times: "16:22" today, "6 Dec 16:22" the day before */
  const dayLabel = (E, ms) => new Date(ms).toLocaleDateString(E.lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: E.lang === 'ar' ? 'long' : 'short' });
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const tenth = ms => hhmmss(ms) + '.' + Math.floor(new Date(ms).getMilliseconds() / 100);
  const pqWhen = (E, ms, A, sec) => { const tm = iso(E, sec === 2 ? tenth(ms) : sec ? hhmmss(ms) : hhmm(ms)); return sameDay(ms, A) ? tm : dayLabel(E, ms) + ' ' + tm; };
  function pqDur(E, s){
    if(s < 1) return t(E, 'dc.pq.ms', { v: Math.round(s * 1000) });
    if(s < 60) return t(E, 'dc.pq.s', { v: s < 10 && s % 1 ? s.toFixed(1) : Math.round(s) });
    const m = Math.floor(s / 60), r = Math.round(s - m * 60); return r ? t(E, 'dc.pq.mins', { m, s: r }) : t(E, 'dc.pq.min', { m });
  }
  const outName = (E, e, A) => pqWhen(E, e.t, A) + ' ' + (E.lang === 'ar' ? E.t('dc.pq.ty.' + e.type) : E.t('dc.pq.ty.' + e.type).toLowerCase());
  const pqMag = (E, e) => t(E, e.type === 'swell' || e.type === 'tra' ? 'dc.pq.peak' : 'dc.pq.res', { v: e.mag });
  const idTag = s => `<bdi class="dcPqId" dir="ltr">${esc(s)}</bdi>`;
  /* outside the envelope is a finding: an outlined ring in the text colour, never an alarm colour */
  const findMark = E => `<span class="dcPqFind" role="img" aria-label="${esc(E.t('dc.pq.outL'))}"></span>`;
  const OK_MARK = '<i class="dcPqOk" aria-hidden="true"></i>';

  /* the UPS ride through, from the UPS records of the latest power event (on battery, back on mains) around an event outside the
     envelope on a UPS input; the meters are upstream of the UPS. With no record the line says so and claims nothing. */
  function pqRide(E, rows){
    const pq = pqOf(E), row = rows.find(r => r.out && r.mem.some(e => e.out && pqFeed(pq, e.feed).kind === 'ups'));
    if(!row) return null;
    const t0 = Math.min(...row.mem.map(e => e.t)), t1 = Math.max(...row.mem.map(e => e.t + e.durS * 1000));
    const power = E.data.dataCentre.power || {}, ev = (power.events || [])[0], step = key => ev && ev.steps.find(s => s.key === key);
    const ups = (power.nodes || []).filter(n => n.type === 'ups').map(n => n.id).sort();
    const on = step('onBattery'), back = step('upsMains'), a = on && evBase(E, ev) + on.at * 1000, b = back && evBase(E, ev) + back.at * 1000;
    if(!on || !back || !ups.length || a < t0 - 2000 || a > t1 + 60000) return { ok: false, t: hhmm(t0) };
    const short = ups.every(u => u.startsWith('UPS-')) ? ups.map((u, i) => i ? u.slice(4) : u) : ups, ids = short.map(u => iso(E, u));
    const list = ids.length === 1 ? ids[0] : ids.slice(0, -1).join(E.t('dc.pq.sep')) + E.t('dc.pq.and') + ids[ids.length - 1];
    return { ok: true, u: list, a: hhmmss(a), b: hhmmss(b), t0, t1 };
  }

  function pqNews(E, rows, A){
    const outs = rows.filter(r => r.out), names = outs.map(r => outName(E, r.head, A));
    const text = !outs.length ? E.t('dc.pq.newsOk') : outs.length === 1 ? t(E, 'dc.pq.news1', { e: names[0], f: count(E, 'feed', outs[0].mem.length) })
      : t(E, 'dc.pq.newsN', { c: count(E, 'ev', outs.length), e: names.join(E.t('dc.pq.sep')) });
    return `<p class="dcPqNews" data-out="${outs.length}">${outs.length ? `<span class="dcPqFnd" data-tip="${esc(E.t('dc.pq.findTip'))}">${findMark(E)}${esc(E.t('dc.pq.find'))}</span>` : ''}<span class="dcPqNm" data-tip="${esc(text)}" data-tipif="trunc">${esc(text)}</span></p>`;
  }

  /* 1. the synopsis: per feed, its events by type, the worst, the voltage THD maximum and a plain verdict */
  function pqSynopsis(E, feeds, A, rd){
    const none = `<span class="dcPqMut">${esc(E.t('dc.pq.none'))}</span>`;
    const counts = s => ['int', 'sag', 'swell', 'tra'].filter(k => s.by[k]).map(k => `<span class="dcPqCt" data-type="${k}">${esc(count(E, k, s.by[k]))}</span>`).join('');
    const body = feeds.map(s => {
      const verdict = !s.outs.length ? E.t('dc.pq.vOk') : t(E, 'dc.pq.vOut', { c: count(E, 'ev', s.outs.length), e: s.outs.map(e => outName(E, e, A)).join(E.t('dc.pq.sep')) });
      const worst = s.worst ? `<span data-tip="${esc(t(E, 'dc.pq.worstTip', { t: typeWord(E, s.worst), d: pqDur(E, s.worst.durS), w: pqWhen(E, s.worst.t, A, true) }))}">${esc(E.t('dc.pq.ty.' + s.worst.type) + E.t('dc.pq.sep'))}${esc(nb(pqDur(E, s.worst.durS)))}</span>` : none;
      const carried = rd && rd.ok && s.f.kind === 'ups' && s.outs.some(e => e.t >= rd.t0 - 2000 && e.t <= rd.t1);
      return `<tr data-feed="${esc(s.f.id)}" data-out="${s.outs.length}"><th scope="row" data-tip="${esc(word(E, s.f))}">${idTag(s.f.id)}</th>
        <td><div class="dcPqCts">${s.n ? counts(s) : none}</div></td><td class="dcPqWo">${worst}</td>
        <td class="dcPqNum" data-c="vmax">${s.vmax ? esc(iso(E, pct(s.vmax.v.toFixed(1)))) : `<span class="dcPqMut">${esc(E.t('dc.pq.noVal'))}</span>`}</td>
        <td class="dcPqVd" data-tip="${esc(verdict)}" data-tipif="trunc">${s.outs.length ? findMark(E) : OK_MARK}<span>${esc(verdict)}</span>${carried ? `<span class="dcPqVu">${esc(E.t('dc.pq.vUps'))}</span>` : ''}</td></tr>`;
    }).join('');
    const cols = ['feed', 'events', 'worst', 'vmax', 'verdict'].map(c => `<th scope="col"${c === 'vmax' ? ' class="dcPqNum"' : ''}>${esc(E.t('dc.pq.c.' + c))}</th>`).join('');
    return `<section class="dcPqPan dcPqSyn"${tag('dc.pq.w.synopsis')}><h3 class="dcPqHd"><span data-dashboard-kpi-label>${esc(E.t('dc.pq.syn'))}</span>${info(E, [E.t('dc.pq.synI')], 'dc-pq-syn')}</h3>
      <div class="dcPqScroll"><table class="dcPqT dcPqSt"><thead><tr>${cols}</tr></thead><tbody>${body}</tbody></table></div></section>`;
  }

  /* 2. the ITIC chart: log duration across, voltage up; each event a dot, or one dot for the feeds or repeats of a row that
     share the depth and length (within 3 points and 15 %) */
  const PQV = { w: 380, h: 240, l: 44, r: 8, t: 20, b: 36 }, PQ_X0 = -4, PQ_X1 = 3, PQ_YMIN = -12, PQ_YMAX = 200;
  const pqX = d => PQV.l + (Math.log10(Math.min(Math.max(d, 1e-4), 1e3)) - PQ_X0) / (PQ_X1 - PQ_X0) * (PQV.w - PQV.l - PQV.r);
  const pqY = v => PQV.t + (1 - (Math.min(v, PQ_YMAX) - PQ_YMIN) / (PQ_YMAX - PQ_YMIN)) * (PQV.h - PQV.t - PQV.b);
  const pqPt = ([d, v]) => pqX(d).toFixed(1) + ' ' + pqY(v).toFixed(1);
  const iticUpper = () => { const p = []; for(let k = 0; k <= 12; k++){ const d = Math.pow(10, -4 + k / 12); p.push([d, iticHi(d)]); }
    return p.concat([[1e-3, 140], [3e-3, 140], [3e-3, 120], [0.5, 120], [0.5, 110], [1e3, 110]]); };
  const ITIC_LOWER = [[1e-4, 0], [0.02, 0], [0.02, 70], [0.5, 70], [0.5, 80], [10, 80], [10, 90], [1e3, 90]];
  function pqDots(rows){ const out = [];
    rows.forEach(r => { const g = [];
      r.mem.forEach(e => { const m = g.find(x => x.type === e.type && Math.abs(x.mag - e.mag) <= 3 && Math.abs(Math.log(x.durS / e.durS)) < 0.15);
        if(m) m.mem.push(e); else g.push({ type: e.type, mag: e.mag, durS: e.durS, mem: [e], row: r }); });
      g.forEach((x, i) => { x.id = r.id + '-' + i; x.out = x.mem.some(e => e.out); out.push(x); }); });
    return out; }
  function pqChart(E, rows){
    const dots = pqDots(rows), up = iticUpper();
    const xt = [[1e-4, 0.1, 'ms'], [1e-3, 1, 'ms'], [1e-2, 10, 'ms'], [0.1, 0.1, 's'], [1, 1, 's'], [10, 10, 's'], [100, 100, 's'], [1000, 1000, 's']];
    const band = 'M' + up.map(pqPt).join(' L') + ' L' + ITIC_LOWER.slice().reverse().map(pqPt).join(' L') + ' Z';
    const label = (x, y, anchor, key, cls) => `<text class="dcPqRg${cls || ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}">${esc(rtl(E, E.t(key)))}</text>`;
    const right = PQV.w - PQV.r, floor = pqY(PQ_YMIN);
    const svg = `<svg class="dcPqSvg" dir="ltr" viewBox="0 0 ${PQV.w} ${PQV.h}" role="img" aria-label="${esc(E.t('dc.pq.itic'))}">
      ${[0, 50, 100, 150, 200].map(v => `<line class="dcPqGrid" x1="${PQV.l}" x2="${right}" y1="${pqY(v).toFixed(1)}" y2="${pqY(v).toFixed(1)}"/><text class="dcPqTk" x="${PQV.l - 6}" y="${(pqY(v) + 4).toFixed(1)}" text-anchor="end">${pct(v)}</text>`).join('')}
      ${xt.map(([d, v, u]) => `<line class="dcPqGrid" x1="${pqX(d).toFixed(1)}" x2="${pqX(d).toFixed(1)}" y1="${PQV.t}" y2="${floor.toFixed(1)}"/><text class="dcPqTk" x="${pqX(d).toFixed(1)}" y="${PQV.h - PQV.b + 15}" text-anchor="middle">${esc(rtl(E, t(E, 'dc.pq.' + u, { v })))}</text>`).join('')}
      <line class="dcPqGrid" x1="${PQV.l}" x2="${right}" y1="${floor.toFixed(1)}" y2="${floor.toFixed(1)}"/>
      <path class="dcPqBand" d="${band}"/><path class="dcPqEnv" d="M${up.map(pqPt).join(' L')}"/><path class="dcPqEnv" d="M${ITIC_LOWER.map(pqPt).join(' L')}"/>
      <line class="dcPqNom" x1="${PQV.l}" x2="${right}" y1="${pqY(100).toFixed(1)}" y2="${pqY(100).toFixed(1)}"/>
      ${label(pqX(3), pqY(160), 'middle', 'dc.pq.rProh')}${label(pqX(1.3e-4), pqY(66), 'start', 'dc.pq.rNoInt1')}${label(pqX(1.3e-4), pqY(53), 'start', 'dc.pq.rNoInt2')}
      ${label(pqX(2.2), pqY(40), 'middle', 'dc.pq.rNoDmg')}${label(pqX(1e-4) + 2, PQV.t - 5, 'start', 'dc.pq.to500', ' dcPqTo')}
      <text class="dcPqAxT" x="${((PQV.l + right) / 2).toFixed(1)}" y="${PQV.h - 4}" text-anchor="middle">${esc(rtl(E, E.t('dc.pq.xAx')))}</text></svg>`;
    const btns = dots.map(x => { const n = x.mem.length, e0 = x.mem[0];
      const who = n < 2 ? e0.feed : x.row.kind === 'noise' ? e0.feed + ' ×' + n : count(E, 'feed', n);
      return `<button type="button" class="dcPqDot" data-act="dcPqDot" data-dot="${esc(x.id)}" data-row="${esc(x.row.id)}" data-type="${x.type}" data-out="${x.out ? 1 : 0}"
        style="left:${(pqX(x.durS) / PQV.w * 100).toFixed(2)}%;top:${(pqY(x.mag) / PQV.h * 100).toFixed(2)}%" aria-label="${esc([E.t('dc.pq.ty.' + x.type), who, hhmmss(e0.t)].join(E.t('dc.pq.sep')))}"
        aria-pressed="${E.state.dcPqPin === x.id}"><i aria-hidden="true"></i>${n > 1 ? `<span class="dcPqN">×${n}</span>` : ''}</button>`; }).join('');
    const legend = ['sag', 'swell', 'int', 'tra'].filter(k => dots.some(x => x.type === k)).map(k => `<span class="dcPqLg"><i class="dcPqSw" data-type="${k}" aria-hidden="true"></i>${esc(E.t('dc.pq.ty.' + k))}</span>`).join('')
      + (dots.some(x => x.out) ? `<span class="dcPqLg">${findMark(E)}${esc(E.t('dc.pq.outL'))}</span>` : '');
    const pq = pqOf(E), nom = pq.nominal || {};
    return `<section class="dcPqPan dcPqChart"${tag('dc.pq.w.itic')}><h3 class="dcPqHd"><span data-dashboard-kpi-label>${esc(E.t('dc.pq.itic'))}</span>${info(E, [t(E, 'dc.pq.iticI', { v: nom.v, hz: nom.hz })], 'dc-pq-itic')}<span class="dcPqYl">${esc(E.t('dc.pq.yAx'))}</span></h3>
      <div class="dcPqPlot">${svg}${btns}<div class="dcPqTip" role="tooltip" dir="${E.lang === 'ar' ? 'rtl' : 'ltr'}" hidden></div></div><div class="dcPqLeg">${legend}</div></section>`;
  }
  /* the card of a dot, on hover, focus or press */
  function pqCard(E, x){
    const pq = pqOf(E), A = pqNow(E), e0 = x.mem[0], n = x.mem.length, rep = x.row.kind === 'noise', peak = x.type === 'swell' || x.type === 'tra';
    const feeds = rep ? idTag(e0.feed) : n > 1 ? esc(count(E, 'feed', n)) + ' ' + x.mem.map(e => idTag(e.feed)).join(' ')
      : idTag(e0.feed) + ` <span class="dcPqMut">${esc(word(E, pqFeed(pq, e0.feed)))}</span>`;
    const when = rep ? t(E, 'dc.pq.k.rep', { c: count(E, 'time', n), f: pqWhen(E, x.mem[0].t, A, true), l: pqWhen(E, x.mem[n - 1].t, A, true) }) : pqWhen(E, e0.t, A, true);
    const mag = peak ? Math.max(...x.mem.map(e => e.mag)) : Math.min(...x.mem.map(e => e.mag));
    const durs = [...new Set(x.mem.map(e => pqDur(E, e.durS)))].join(E.t('dc.pq.sep'));
    const line = (k, v) => `<span class="dcPqK">${esc(E.t('dc.pq.k.' + k))}</span><span>${v}</span>`;
    return `<p class="dcPqTt">${x.out ? findMark(E) : `<i class="dcPqSw" data-type="${x.type}" aria-hidden="true"></i>`}${esc(typeWord(E, e0))}${e0.onset === 'uv' ? `<span class="dcPqMut"> ${esc(E.t('dc.pq.onsetUv'))}</span>` : ''}</p>
      <div class="dcPqTg">${line('feed', feeds)}${line('time', esc(when))}${line('dur', esc(durs))}${line(peak ? 'peak' : 'res', esc(iso(E, pct(mag))))}${line('ph', esc(iso(E, e0.ph)))}${line('itic', esc(E.t(x.out ? 'dc.pq.outL' : 'dc.pq.inL')))}${line('src', esc(word(E, pq, 'source')))}</div>`;
  }

  /* 3. the events, newest first under their day; a row that grouped several feeds or repeats opens to its events */
  function pqTable(E, rows, A){
    const pq = pqOf(E), open = E.state.dcPqOpen, flash = E.state.dcPqFlash, lost = subOn('power') ? lostAt(E) : null;
    const wave = full => `<button type="button" class="dcPqWv" data-act="dcPqWave" aria-disabled="true" data-tip="${esc(E.t('dc.pq.waveTip'))}" aria-label="${esc(E.t('dc.pq.waveL') + '. ' + E.t('dc.pq.waveTip'))}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M1 8h2l2-5 3 10 3-9 2 4h2"/></svg>${esc(E.t(full ? 'dc.pq.waveL' : 'dc.pq.wave'))}</button>`;
    let lastDay = null;
    const body = rows.map(r => {
      const e = r.head, isOpen = open === r.id, day = new Date(e.t).toDateString();
      const dayRow = day !== lastDay ? `<tr class="dcPqDay"><th colspan="8" scope="colgroup">${esc(sameDay(e.t, A) ? t(E, 'dc.pq.today', { d: dayLabel(E, e.t) }) : dayLabel(E, e.t))}</th></tr>` : '';
      lastDay = day;
      const grp = r.kind === 'dist' ? count(E, 'feed', r.mem.length - 1) : r.kind === 'noise' ? t(E, 'dc.pq.grpRep', { n: r.mem.length }) : null;
      const grpCell = !grp ? `<span class="dcPqMut">${esc(E.t('dc.pq.none'))}</span>`
        : `<button type="button" class="dcPqGb" data-act="dcPqOpen" data-v="${esc(r.id)}" aria-expanded="${isOpen}"${r.kind === 'dist' ? ` data-tip="${esc(r.mem.slice(1).map(x => x.feed).join(', '))}"` : ''} aria-label="${esc(t(E, isOpen ? 'dc.pq.grpClose' : 'dc.pq.grpOpen', { t: hhmm(e.t) }))}"><span class="dcPqCar" aria-hidden="true"></span>${esc(grp)}</button>`
          + (r.kind === 'dist' ? `<span class="dcPqGl" data-tip="${esc(r.mem.slice(1).map(x => x.feed).join(', '))}">${r.mem.slice(1).map(x => idTag(x.feed)).join(' ')}</span>` : '');
      const what = lost != null && r.mem.some(x => Math.abs(x.t - lost) <= 2000) ? whEvBtn(E, lost, '', 'dcPqWh') : '';
      const main = `<tr class="dcPqEr${isOpen ? ' dcPqIsOpen' : ''}" data-row="${esc(r.id)}" data-kind="${r.kind}" data-out="${r.out ? 1 : 0}" data-n="${r.mem.length}"${flash === r.id ? ' data-flash="1"' : ''}>
        <td class="dcPqTm">${esc(iso(E, hhmmss(e.t)))}</td><td>${idTag(e.feed)}</td>
        <td><div class="dcPqTy"><i class="dcPqSw" data-type="${e.type}" aria-hidden="true"></i><span>${esc(typeWord(E, e))}${e.onset === 'uv' ? `<span class="dcPqMut dcPqOn">${esc(E.t('dc.pq.onsetUv'))}</span>` : ''}</span></div></td>
        <td class="dcPqNum" data-c="dur">${esc(nb(pqDur(E, e.durS)))}</td><td class="dcPqNum">${esc(pqMag(E, e))}</td>
        <td class="dcPqIt" data-c="itic">${r.out ? findMark(E) + esc(E.t('dc.pq.out')) : OK_MARK + esc(E.t('dc.pq.in'))}</td>
        <td><div class="dcPqGrp">${grpCell}</div></td><td><div class="dcPqLk">${what}${wave(false)}</div></td></tr>`;
      const head = ['e.feed', 'e.time', 'e.type', 'e.dur', 'e.mag', 'k.ph', 'e.itic', 'e.links'].map(k => `<th${k === 'e.dur' || k === 'e.mag' ? ' class="dcPqNum"' : ''}>${esc(E.t('dc.pq.' + k))}</th>`).join('');
      const detail = !isOpen ? '' : `<tr class="dcPqDet"><td colspan="8"><table class="dcPqDt"><thead><tr>${head}</tr></thead><tbody>${r.mem.map(x =>
        `<tr data-ev="${esc(x.id)}"><td>${idTag(x.feed)} <span class="dcPqMut">${esc(word(E, pqFeed(pq, x.feed)))}</span></td><td class="dcPqTm">${esc(pqWhen(E, x.t, A, 2))}</td><td>${esc(typeWord(E, x))}</td>
          <td class="dcPqNum">${esc(nb(pqDur(E, x.durS)))}</td><td class="dcPqNum">${esc(pqMag(E, x))}</td><td>${esc(iso(E, x.ph))}</td><td>${esc(E.t(x.out ? 'dc.pq.out' : 'dc.pq.in'))}</td><td>${wave(true)}</td></tr>`).join('')}</tbody></table></td></tr>`;
      return dayRow + main + detail;
    }).join('');
    const cols = ['time', 'feed', 'type', 'dur', 'mag', 'itic', 'grp', 'links'].map(k => `<th scope="col"${k === 'dur' || k === 'mag' ? ' class="dcPqNum"' : ''}>${esc(E.t('dc.pq.e.' + k))}</th>`).join('');
    return `<section class="dcPqPan dcPqEv"${tag('dc.pq.w.events')}><h3 class="dcPqHd"><span data-dashboard-kpi-label>${esc(E.t('dc.pq.ev'))}</span>${info(E, [t(E, 'dc.pq.evI', { hz: (pq.nominal || {}).hz || 50 })], 'dc-pq-ev')}</h3>
      <div class="dcPqScroll"><table class="dcPqT dcPqEt"><colgroup>${[1, 2, 3, 4, 5, 6, 7, 8].map(i => `<col class="dcPqC${i}">`).join('')}</colgroup>
      <thead><tr>${cols}</tr></thead><tbody>${body}</tbody></table></div></section>`;
  }

  /* 4. harmonics: per feed, the voltage and current THD over 24 h; the IEEE 519 reference applies at the point of common
     coupling (the utility incomer), so it is drawn on that feed's row and the others say where it applies */
  function pqSpark(sr, ref, label){
    const W2 = 240, H2 = 34, vals = sr.filter(p => p.v != null).map(p => p.v), top = Math.max(ref || 0, ...vals) * 1.15 || 1, n = sr.length;
    const x = i => (i / Math.max(1, n - 1) * (W2 - 2) + 1).toFixed(1), y = v => (H2 - 2 - v / top * (H2 - 6)).toFixed(1);
    let d = '', pen = false;
    sr.forEach((p, i) => { if(p.v == null || p.flag){ pen = false; return; } d += (pen ? 'L' : 'M') + x(i) + ' ' + y(p.v); pen = true; });
    const rings = sr.map((p, i) => p.v != null && p.flag ? `<circle class="dcPqFl" cx="${x(i)}" cy="${y(p.v)}" r="1.6"/>` : '').join('');
    return `<svg class="dcPqSp" viewBox="0 0 ${W2} ${H2}" preserveAspectRatio="none" aria-hidden="true">${ref != null ? `<line class="dcPqRef" x1="0" x2="${W2}" y1="${y(ref)}" y2="${y(ref)}"/>` : ''}<path class="dcPqLn" d="${d}"/>${rings}</svg>`
      + (ref != null ? `<span class="dcPqRl" style="top:${(y(ref) / H2 * 100).toFixed(1)}%">${esc(label)}</span>` : '');
  }
  function pqHarm(E, list, A){
    const pq = pqOf(E), rv = pq.refs.vThd, ri = pq.refs.iTdd, pcc = pq.feeds.find(f => f.kind === 'incomer'), noPcc = pcc ? t(E, 'dc.pq.noPcc', { a: pcc.id }) : '';
    const at = p => p ? esc(t(E, 'dc.pq.hAt', { v: p.v.toFixed(1), t: pqWhen(E, p.ts, A) })) : '';
    const body = pq.feeds.map(f => { const sv = pqSeries(E, list, f.id, 'v'), si = pqSeries(E, list, f.id, 'i'), on = f === pcc;
      return `<tr data-feed="${esc(f.id)}"><th scope="row">${idTag(f.id)}<span class="dcPqMut dcPqFn">${esc(word(E, f))}</span></th>
        <td class="dcPqSpc" data-tip="${esc(on ? t(E, 'dc.pq.refV', { v: rv }) : noPcc)}"><div class="dcPqSpw">${pqSpark(sv, on ? rv : null, t(E, 'dc.pq.refVL', { v: rv }))}</div></td><td class="dcPqNum" data-c="vmax">${at(pqMax(sv))}</td>
        <td class="dcPqSpc" data-tip="${esc(on ? t(E, 'dc.pq.refI', { v: ri }) : noPcc)}"><div class="dcPqSpw">${pqSpark(si, on ? ri : null, t(E, 'dc.pq.refIL', { v: ri }))}</div></td><td class="dcPqNum" data-c="imax">${at(pqMax(si))}</td></tr>`; }).join('');
    const step = pq.thd.stepS * 1000, from = Math.floor((A - DAY_MS) / step) * step;
    /* the axis runs left to right as the trend does; each label reads in its own language */
    const axis = `<span class="dcPqAxr">${[pqWhen(E, from, A), pqWhen(E, A - DAY_MS / 2, A), iso(E, hhmm(A))].map(s => `<span dir="${E.lang === 'ar' ? 'rtl' : 'ltr'}">${esc(s)}</span>`).join('')}</span>`;
    const cols = `<th scope="col">${esc(E.t('dc.pq.c.feed'))}</th><th scope="col">${esc(E.t('dc.pq.hV'))}${axis}</th><th scope="col" class="dcPqNum">${esc(E.t('dc.pq.hMax'))}</th>
      <th scope="col">${esc(E.t('dc.pq.hC'))}${axis}</th><th scope="col" class="dcPqNum">${esc(E.t('dc.pq.hMax'))}</th>`;
    return `<section class="dcPqPan dcPqHarm"${tag('dc.pq.w.harmonics')}><h3 class="dcPqHd"><span data-dashboard-kpi-label>${esc(E.t('dc.pq.h'))}</span>${info(E, [t(E, 'dc.pq.hI', { a: pcc ? pcc.id : '', v: rv, i: ri })], 'dc-pq-thd')}</h3>
      <div class="dcPqScroll"><table class="dcPqT dcPqHt"><colgroup><col class="dcPqHc1"><col><col class="dcPqHc3"><col><col class="dcPqHc3"></colgroup><thead><tr>${cols}</tr></thead><tbody>${body}</tbody></table></div></section>`;
  }

  /* the dot card and the row it belongs to, shown together */
  function pqMark(row){
    document.querySelectorAll('.dcPq [data-hl]').forEach(x => x.removeAttribute('data-hl'));
    if(row) document.querySelectorAll('.dcPq [data-row]').forEach(x => { if(x.dataset.row === row) x.setAttribute('data-hl', '1'); });
  }
  function pqShow(btn, pin){
    const E = window.EKO, plot = btn && btn.closest('.dcPqPlot'), card = plot && plot.querySelector('.dcPqTip');
    if(!card || !E || !pqOf(E)) return;
    const x = pqDots(pqRows(E, pqEvents(E))).find(d => d.id === btn.dataset.dot);
    if(!x) return;
    card.innerHTML = pqCard(E, x); card.hidden = false; card.dataset.pin = pin ? '1' : '';
    const pr = plot.getBoundingClientRect(), br = btn.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    const cx = br.left + br.width / 2 - pr.left, cy = br.top + br.height / 2 - pr.top;
    let left = cx + 14; if(left + w > pr.width - 2) left = cx - 14 - w;
    card.style.left = Math.max(2, Math.min(left, pr.width - w - 2)) + 'px';
    card.style.top = Math.max(2, Math.min(cy - h / 2, pr.height - h - 2)) + 'px';
    pqMark(btn.dataset.row);
  }
  function pqHide(force){
    const card = document.querySelector('.dcPq .dcPqTip');
    if(!card || card.hidden || (card.dataset.pin === '1' && !force)) return;
    card.hidden = true; card.dataset.pin = ''; pqMark(null);
  }
  function pqUnpin(){ window.EKO.state.dcPqPin = null; pqHide(true); document.querySelectorAll('.dcPqDot[aria-pressed="true"]').forEach(b => b.setAttribute('aria-pressed', 'false')); }
  /* after a render: a pinned card comes back, and the row the Power events ladder opened is in view for a moment */
  let pqFlashTimer = null;
  function pqAfter(){
    const E = window.EKO;
    if(!E || !document.querySelector('.dcPq')) return;
    if(E.state.dcPqPin){ const b = document.querySelector(`.dcPqDot[data-dot="${E.state.dcPqPin}"]`); if(b) pqShow(b, true); }
    const f = E.state.dcPqFlash, tr = f && document.querySelector(`.dcPqEr[data-row="${f}"]`);
    if(tr && !pqFlashTimer){
      tr.scrollIntoView({ block: 'nearest' });
      pqFlashTimer = setTimeout(() => { pqFlashTimer = null; if(E.state.dcPqFlash !== f) return; E.state.dcPqFlash = null;
        const x = document.querySelector(`.dcPqEr[data-row="${f}"]`); if(x) x.removeAttribute('data-flash'); }, 2400);
    }
  }
  /* hover and focus on the chart and the table; they leave with this dashboard */
  if(window.document && window.document.addEventListener){
    const opt = { capture: true, signal: window.EKO_DASHBOARD_LIFETIME || undefined };
    const pinned = () => { const c = document.querySelector('.dcPq .dcPqTip'); return !!(c && c.dataset.pin === '1'); };
    document.addEventListener('input', ev => { const n = ev.target; if(n && n.classList && n.classList.contains('dcInvNote')) invDrafts[n.dataset.al] = n.value; }, opt);
    document.addEventListener('pointerover', ev => { const n = ev.target; if(!n || !n.closest) return;
      const dot = n.closest('.dcPqDot'); if(dot){ if(!pinned()) pqShow(dot, false); return; }
      const row = n.closest('.dcPqEr'); if(row && !pinned()) pqMark(row.dataset.row); }, opt);
    document.addEventListener('pointerout', ev => { const n = ev.target; if(!n || !n.closest) return;
      const dot = n.closest('.dcPqDot'), row = n.closest('.dcPqEr'), into = ev.relatedTarget;
      if(dot && !(into && dot.contains(into))) pqHide(false);
      else if(row && !(into && row.contains(into)) && !pinned()) pqMark(null); }, opt);
    document.addEventListener('focusin', ev => { const dot = ev.target.closest && ev.target.closest('.dcPqDot'); if(dot && !pinned()) pqShow(dot, false); }, opt);
    document.addEventListener('focusout', ev => { const dot = ev.target.closest && ev.target.closest('.dcPqDot'); if(dot) pqHide(false); }, opt);
    document.addEventListener('pointerdown', ev => { const E = window.EKO;
      if(!E || !E.state.dcPqPin || (ev.target.closest && ev.target.closest('.dcPqDot, .dcPqTip'))) return; pqUnpin(); }, opt);
    document.addEventListener('keydown', ev => { const E = window.EKO;
      if(ev.key !== 'Escape' || !E || ev.defaultPrevented || !document.querySelector('.dcPq') || document.querySelector('.ipop[aria-expanded="true"]')) return;
      if(E.state.dcPqPin){ const id = E.state.dcPqPin; pqUnpin(); const b = document.querySelector(`.dcPqDot[data-dot="${id}"]`); if(b) b.focus(); return; }
      if(E.state.dcPqOpen){ const id = E.state.dcPqOpen; E.set({ dcPqOpen: null }); setTimeout(() => { const b = document.querySelector(`.dcPqGb[data-v="${id}"]`); if(b) b.focus(); }, 60); } }, opt);
  }

  P.WIDGETS.dcPq = E => {
    const pq = pqOf(E), title = `<span class="alcardt pgtitle">${esc(E.navName ? E.navName('datacentre', 'pq') : E.t('dc.nav.pq'))}</span>`;
    if(!pq) return `<div class="pwarea dcPq" data-pg="dc-pq"><div class="pwheadrow dcPqTop">${title}</div><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    if(window.requestAnimationFrame) window.requestAnimationFrame(pqAfter);
    const A = pqNow(E), list = pqEvents(E), rows = pqRows(E, list), rd = pqRide(E, rows);
    const about = info(E, [E.t('dc.pq.i1'), E.t('dc.pq.i2'), t(E, 'dc.pq.i3', { f: count(E, 'feed', pq.feeds.length) }),
      t(E, 'dc.pq.i4', { a: count(E, 'mev', list.length), b: count(E, 'row', rows.length) })], 'dc-pq');
    const ride = !rd ? '' : `<p class="dcPqRide" data-ride="${rd.ok ? 1 : 0}">${esc(rd.ok ? t(E, 'dc.pq.ride', { u: rd.u, a: iso(E, rd.a), b: iso(E, rd.b) }) : t(E, 'dc.pq.rideNo', { t: iso(E, rd.t) }))}</p>`;
    return `<div class="pwarea dcPq" data-pg="dc-pq">
      <div class="pwheadrow dcPqTop">${title}${about}<span class="dcPqLast">${esc(E.t('dc.pq.last'))}</span>${pqNews(E, rows, A)}</div>
      ${ride}<div class="dcPqMid">${pqSynopsis(E, pqFeeds(E, list), A, rd)}${pqChart(E, rows)}</div>${pqTable(E, rows, A)}${pqHarm(E, list, A)}</div>`;
  };
  /* ----------------------------------------------------------- Alarm Center */
  /* Step 1: the active alarms, those raised after an upstream trip in the same hall under that trip, and the filters.
     Rows are the project's own alarm records; acknowledging, the equipment card and "show in model" are the dashboard's. */
  const TG_FIRST = 3, TG_SEV = { critical: 'crit', high: 'high', medium: 'med' };
  const tgSev = a => a.sev === 'critical' || a.sev === 'high' ? a.sev : 'medium';
  const tgOrder = (a, b) => (RANK[tgSev(b)] || 1) - (RANK[tgSev(a)] || 1) || raisedMs(a) - raisedMs(b);
  const byRaised = (a, b) => raisedMs(a) - raisedMs(b);
  const tgDay = (E, ms) => new Date(ms).toLocaleDateString(E.lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', { day: 'numeric', month: E.lang === 'ar' ? 'long' : 'short' });
  /* a time today, the date before today */
  const tgTime = (E, ms) => sameDay(ms, E.nowMs()) ? iso(E, hhmm(ms)) : tgDay(E, ms);
  const tgDur = (E, ms) => { const m = Math.max(0, Math.floor((E.nowMs() - ms) / 60000)), h = Math.floor(m / 60);
    return m < 60 ? t(E, 'dc.tg.min', { m }) : h < 24 ? t(E, 'dc.tg.hour', { h, m: m % 60 }) : t(E, 'dc.tg.day', { d: Math.floor(h / 24), h: h % 24 }); };
  const tgAckAt = (E, ack) => { const ms = ack.atMs || Date.parse(ack.at); return Number.isFinite(ms) ? tgTime(E, ms) : iso(E, ack.time || ''); };
  const canAck = (E, a) => !a.ack && (E.canAcknowledgeAlarm ? E.canAcknowledgeAlarm(a) : true);
  /* whether the model can show a unit: it is linked in the project */
  const inModel = id => !!(window.EKO_BFOCUS && window.EKO_BFOCUS.locatable(window.EKO, id));
  const showBtn = (E, id) => inModel(id)
    ? `<button type="button" class="btnG btnSm" data-act="locate" data-asset="${esc(id)}">${esc(E.t('dc.tg.show'))}</button>`
    : `<button type="button" class="btnG btnSm" disabled title="${esc(E.t('dc.nd.noObj'))}">${esc(E.t('dc.tg.show'))}</button>`;
  const selected = E => { const a = (E.data.alarms || []).find(x => x.id === E.state.dcAlSel); return a && (inModel(a.asset) ? E.state.paint === a.asset : !E.state.paint) ? a : null; };
  const assetOf = (E, id) => (E.data.assets || []).find(x => x.id === id) || { id };
  const typeOf = (E, id) => { const a = assetOf(E, id), s = (E.lang === 'ar' ? a.typeAr : a.typeEn) || id; return E.lang === 'ar' ? s : s.toLowerCase(); };
  const hallName = (E, id) => { const h = (((E.data.dataCentre || {}).halls) || []).find(x => x.id === id); return h ? word(E, h) : ''; };

  /* an alarm is an effect of a root when it says it was raised after that equipment's alarm, and not before it */
  function tgGroups(list){
    const roots = list.filter(r => !r.causedBy), used = new Set(), groups = [];
    roots.sort(tgOrder).forEach(root => {
      const kids = list.filter(a => a.causedBy === root.asset && raisedMs(a) >= raisedMs(root) && !used.has(a.id)).sort(byRaised);
      if(!kids.length) return;
      used.add(root.id); kids.forEach(k => used.add(k.id)); groups.push({ root, kids });
    });
    return { groups, alone: list.filter(a => !used.has(a.id)).sort(tgOrder) };
  }
  function tgPasses(E, a){
    const s = E.state;
    if(s.dcAlSev && tgSev(a) !== s.dcAlSev) return false;
    if(s.dcAlHall && hallOf(E, a.asset) !== s.dcAlHall) return false;
    if(s.dcAlAck === 'un' && a.ack) return false;
    if(s.dcAlAck === 'ack' && !a.ack) return false;
    return true;
  }

  /* ---------------------------------------------- flood, health and cleared */
  const msOf = v => typeof v === 'number' ? v : Date.parse(v);
  const shelvedList = E => (E.data.alarms || []).filter(a => C().alarmShelved(a));
  /* the alarms the last power event raised and cleared, on the same clock as its ladder */
  function clearedOf(E){
    const dc = E.data.dataCentre, ev = (((dc || {}).power || {}).events || [])[0];
    if(!ev || !ev.cleared) return null;
    const base = evBase(E, ev);
    if(E.nowMs() - base > dc.shiftH * 3600000) return null;
    const kinds = ev.cleared.map(k => Object.assign({}, k, { from: base + k.at * 1000, until: base + k.to * 1000 }));
    return { base, kinds, n: kinds.reduce((sum, k) => sum + k.assets.length, 0) };
  }
  /* floods this shift, by raised time: each run in which more than the flood line were new within 10 minutes, with its peak */
  function tgFlood(E){
    const dc = E.data.dataCentre, now = E.nowMs(), since = now - dc.shiftH * 3600000, c = clearedOf(E);
    const times = (E.data.alarms || []).map(raisedMs).concat(c ? [].concat(...c.kinds.map(k => k.assets.map(() => k.from))) : [])
      .filter(x => x > since && x <= now).sort((a, b) => a - b);
    const within = end => times.filter(x => x > end - 600000 && x <= end).length;
    const floods = [];
    let cur = null;
    times.forEach(x => {
      const n = within(x);
      if(n <= dc.floodLine){ cur = null; return; }
      if(!cur || x - cur.last > 600000){ cur = { n, at: x, last: x }; floods.push(cur); return; }
      cur.last = x;
      if(n >= cur.n){ cur.n = n; cur.at = x; }
    });
    return { line: dc.floodLine, floods, last10: within(now) };
  }
  const clockAt = (E, ms) => iso(E, hhmm(ms));
  function tgBanner(E, live){
    const F = tgFlood(E);
    if(!F.floods.length) return '';
    const last = F.floods[F.floods.length - 1], now = F.last10 > F.line;
    const g = tgGroups(live.slice()), problems = g.groups.length + g.alone.length;
    const tail = [now ? null : F.last10 ? t(E, 'dc.tg.last10N', { n: F.last10 }) : E.t('dc.tg.quiet'),
      t(E, problems === 1 ? 'dc.tg.shown1' : 'dc.tg.shown', { a: live.length, g: problems })].filter(Boolean).join(' · ');
    return `<div class="dcTgFlood" role="note"><b>${esc(t(E, now ? 'dc.tg.floodNow' : 'dc.tg.floodT', { t: clockAt(E, last.at) }))}</b>${info(E, [t(E, 'dc.tg.floodI1', { f: F.line }), E.t('dc.tg.floodI2'), E.t('dc.tg.floodI3')], 'dc-tg-flood')}
      ${esc(t(E, 'dc.tg.floodN', { n: last.n, f: F.line }))} <span>· ${esc(tail)}</span></div>`
      + F.floods.slice(0, -1).reverse().map(f => `<div class="dcTgFlood" role="note"><b>${esc(t(E, 'dc.tg.floodE', { t: clockAt(E, f.at) }))}</b> ${esc(t(E, 'dc.tg.floodEN', { n: f.n, f: F.line }))}</div>`).join('');
  }
  /* how the counts explain each other: per priority, how many were raised after a trip and which stand on their own */
  const TG_WORD = { critical: 'cCrit', high: 'cHigh', medium: 'cMed' };
  function tgWhy(E, live){
    const groups = tgGroups(live.slice()).groups;
    const under = new Set([].concat(...groups.map(g => g.kids.concat(g.root))).map(a => a.id));
    const lines = ['critical', 'high', 'medium'].map(sev => {
      const all = live.filter(a => tgSev(a) === sev);
      const per = groups.map(g => ({ a: g.root.asset, k: g.kids.filter(a => tgSev(a) === sev).length })).filter(q => q.k);
      if(!per.length) return null;
      const lone = all.filter(a => !under.has(a.id));
      const own = !lone.length ? [] : [t(E, lone.length === 1 ? 'dc.tg.lone1' : 'dc.tg.loneN', { c: lone.length })
        + (lone.length <= 3 ? ' (' + lone.map(a => iso(E, a.asset)).join(E.lang === 'ar' ? '، ' : ', ') + ')' : '')];
      return per.map(q => t(E, q.k === 1 ? 'dc.tg.glWas' : 'dc.tg.glWere', { k: q.k, n: all.length, p: E.t('dc.tg.' + TG_WORD[sev]), a: iso(E, q.a) })).concat(own).join(' · ');
    }).filter(Boolean);
    return lines.length ? info(E, lines, 'dc-tg-why') : '';
  }
  /* four facts under the filters */
  const tgAge = (E, ms) => { const h = Math.floor((E.nowMs() - ms) / 3600000); return h < 48 ? t(E, 'dc.tg.ageH', { n: h }) : t(E, 'dc.tg.ageD', { n: Math.floor(h / 24) }); };
  function tgHealth(E){
    const F = tgFlood(E), none = E.t('dc.tg.none0'), sep = E.lang === 'ar' ? '، ' : ', ';
    const standing = active(E).filter(a => E.nowMs() - raisedMs(a) > 86400000).sort(byRaised);
    const floods = F.floods.slice().reverse().map((f, i) => t(E, i ? 'dc.tg.hFlE' : 'dc.tg.hFlv', { n: f.n, t: clockAt(E, f.at) })).join('');
    const facts = [['h10', t(E, 'dc.tg.h10v', { n: F.last10, f: F.line })], ['hFl', floods || none],
      ['hSt', standing.map(a => t(E, 'dc.tg.hStv', { a: iso(E, a.asset), d: tgAge(E, raisedMs(a)) })).join(sep) || none],
      ['hSh', shelvedList(E).map(a => t(E, 'dc.tg.hShv', { a: iso(E, a.asset), t: tgTime(E, msOf(a.shelved.until)) })).join(sep) || none]];
    return `<dl class="dcTgHealth">${facts.map(([k, v]) => `<div data-k="${k}"><dt>${esc(E.t('dc.tg.' + k))}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  }
  function tgStrip(E){
    const a = selected(E);
    if(!a) return '';
    const g = tgGroups(active(E).slice()).groups.find(x => x.root.id === a.id), tag = iso(E, a.asset);
    const text = [g ? t(E, 'dc.tg.selG', { a: tag, n: g.kids.length }) : t(E, 'dc.tg.selOne', { a: tag })]
      .concat(inModel(a.asset) ? [] : [t(E, 'dc.tg.selNone', { a: tag })]).join(' · ');
    return `<div class="dcTgStrip" role="status">${esc(text)}</div>`;
  }
  /* a length of time: minutes, whole hours, or both */
  const tgSpan = (E, ms) => { const m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60);
    return m < 60 ? t(E, 'dc.tg.min', { m }) : m % 60 ? t(E, 'dc.tg.hour', { h, m: m % 60 }) : t(E, 'dc.tg.ageH', { n: h }); };
  const tagBtn = id => `<button type="button" class="dcNcTag" dir="ltr" ${openAsset(id)}>${esc(id)}</button>`;
  const priIc = (E, sev) => `<span class="ekPriIc" data-sev="${esc(sev)}" data-ack="1" role="img" aria-label="${esc(E.t('dc.tg.' + TG_SEV[sev]))}"></span>`;
  const cardHead = (E, title, meta, lines, key) => `<div class="dcH"><span class="alcardt" data-dashboard-kpi-label>${esc(title)}</span>${meta ? `<span class="dcTgDim">${esc(meta)}</span>` : ''}<span class="dcGrow"></span>${lines ? info(E, lines, key) : ''}</div>`;
  /* shelved alarms, and what an open maintenance window holds back */
  function tgShelfCard(E, shelf, w){
    if(!shelf.length && !w) return '';
    const now = E.nowMs(), from = w ? now - w.startedAgo * 60000 : 0, to = w ? now + w.endsIn * 60000 : 0;
    const span = w ? { f: clockAt(E, from), to: clockAt(E, to), wo: w.wo } : null;
    const rows = shelf.map(a => {
      const start = msOf(a.shelved.from) || raisedMs(a), end = msOf(a.shelved.until), why = word(E, a.shelved, 'reason');
      return `<div class="dcTgSh">${priIc(E, tgSev(a))}<div><p>${tagBtn(a.asset)} ${esc(word(E, a, 'plain'))}</p>
          <p>${esc(t(E, 'dc.tg.shRange', { f: tgTime(E, start), to: tgTime(E, end), d: tgSpan(E, end - start) }))}</p>
          <p class="dcTgDim">${esc(t(E, 'dc.tg.shStart', { t: tgTime(E, raisedMs(a)), d: tgSpan(E, now - raisedMs(a)) }))}</p>
          <div class="dcTgActs">${showBtn(E, a.asset)}<button type="button" class="btnG btnSm" ${openAsset(a.asset)}>${esc(E.t('dc.tg.details'))}</button></div></div></div>
        ${why ? `<p class="dcTgDim">${esc(t(E, 'dc.tg.shUntil', { t: tgTime(E, end), why }))}</p>` : ''}`;
    }).join('');
    let held = '';
    if(w && w.expected){
      const open = !!E.state.dcAlSup, kid = !!E.state.dcAlSupKid;
      const rec = (e, chip, show) => `<div class="dcTgSh">${priIc(E, 'medium')}<div><p>${tagBtn(w.asset)} ${esc(word(E, e))}</p><p><span class="dcTgChip">${esc(E.t(chip))}</span></p>
        <p class="dcTgDim">${esc(t(E, 'dc.tg.started', { t: clockAt(E, from), d: tgSpan(E, now - from) }))}</p>${show ? `<div class="dcTgActs">${showBtn(E, w.asset)}</div>` : ''}</div></div>`;
      const [own, ...after] = w.expected;
      held = `<div class="dcTgSupLine"><span>${esc(t(E, 'dc.tg.supLine', Object.assign({ n: w.expected.length, a: iso(E, w.asset) }, span)))}</span>
        <button type="button" class="btnG btnSm" data-act="dcAlSup" aria-pressed="${open}">${esc(E.t(open ? 'dc.tg.supHide' : 'dc.tg.supShow'))}</button></div>`
        + (open ? `<section class="dcTgSupBox" aria-label="${esc(E.t('dc.tg.supT'))}"><h5>${esc(E.t('dc.tg.supT'))}</h5>${rec(own, 'dc.tg.oos', true)}
          ${after.length ? `<button type="button" class="dcTgAll" data-act="dcAlSupKid" aria-expanded="${kid}">${esc(E.t('dc.tg.supKid'))}</button>` : ''}${kid ? after.map(e => rec(e, 'dc.tg.byDesign', false)).join('') : ''}</section>` : '');
    }
    return `<div class="dcTgCard" data-card="shelved" tabindex="-1"${tag('dc.triage.w.shelved')}>${cardHead(E, E.t('dc.tg.shT'), '', w ? [t(E, 'dc.tg.winI', span)] : null, 'dc-tg-win')}${rows}${held}</div>`;
  }
  const secs = (E, ms) => { const s = Math.round(ms / 1000); return s < 60 ? t(E, 'dc.tg.secs', { s }) : t(E, 'dc.tg.mins', { m: Math.floor(s / 60), s: s % 60 }); };
  function tgClearedCard(E, c){
    if(!c) return '';
    const rows = c.kinds.map(k => `<div class="dcTgSh">${priIc(E, k.sev)}<div>
        <p>${esc(E.t('dc.tg.cl.' + k.type))} ${k.assets.length > 4 ? `<span class="dcTgDim">${esc(t(E, 'dc.tg.clDev', { n: k.assets.length }))}</span>` : k.assets.map(tagBtn).join(' ')}${k.noteEn ? ` <span class="dcTgDim">(${esc(word(E, k, 'note'))})</span>` : ''}</p>
        <p class="dcTgDim">${esc(t(E, 'dc.tg.clRow', { f: iso(E, hhmmss(k.from)), to: iso(E, hhmmss(k.until)), d: secs(E, k.until - k.from) }))}</p></div></div>`).join('');
    return `<div class="dcTgCard" data-card="cleared" tabindex="-1"${tag('dc.triage.w.cleared')}>${cardHead(E, E.t('dc.tg.clT'), t(E, 'dc.tg.clMeta', { n: c.n, w: t(E, 'dc.tg.clBy', { t: clockAt(E, c.base) }) }), [E.t('dc.tg.clI')], 'dc-tg-clr')}${rows}
      ${subOn('power') ? `<button type="button" class="btnG btnSm dcTgLadder" data-act="dcPqWhat">${esc(E.t('dc.tg.ladder'))}</button>` : ''}</div>`;
  }
  /* the footer links and the cards they go to */
  function tgBelow(E){
    const shelf = shelvedList(E), w = (E.data.dataCentre.work || []).find(x => x.expected) || null, c = clearedOf(E);
    const link = (v, text) => `<button type="button" class="dcTgAll" data-act="dcAlFoot" data-v="${v}">${esc(text)}</button>`;
    const foot = (shelf.length ? link('shelved', t(E, 'dc.tg.footSh', { n: shelf.length })) : '')
      + (w ? link('supp', t(E, 'dc.tg.footSu', { n: w.expected.length })) : '')
      + (c ? link('cleared', t(E, 'dc.tg.footCl', { n: c.n, w: t(E, 'dc.tg.clBy', { t: clockAt(E, c.base) }) })) : '');
    return `<div class="dcTgFoot">${foot}</div>${tgShelfCard(E, shelf, w)}${tgClearedCard(E, c)}`;
  }

  /* ------------------------------------------------------------- generators */
  const GN_TABS = ['all', 'run', 'tests'];
  const gnShort = id => id.split('-').slice(-2).join('-');
  const gnRange = (E, g) => t(E, 'dc.gen.range', { a: g.units[0].id, b: g.units[g.units.length - 1].id.split('-').pop() });
  /* hours the base tanks last at the design load: the sets share it, a dry set drops out, until fewer are left than the
     load needs */
  function gnDesign(g, need){
    const tanks = g.units.map(u => u.fuelL).sort((a, b) => a - b);
    let hours = 0, used = 0, dry = 0;
    while(tanks.length - dry >= need){
      hours += (tanks[dry] - used) / (g.designKw / (tanks.length - dry) * g.burnLPerKwh);
      used = tanks[dry++];
    }
    return { hours, dry, left: tanks.length - dry };
  }
  function gnFacts(E, g){
    const share = g.loadKw / g.ready, hours = u => u.fuelL / (share * g.burnLPerKwh);
    const litres = g.units.reduce((sum, u) => sum + u.fuelL, 0), need = Math.ceil(g.designKw / g.ratingKw);
    const testAt = u => whShift(E, u.testAgoH * 60), dueAt = u => testAt(u) + g.test.everyDays * DAY_MS;
    const first = g.units.reduce((a, b) => hours(b) < hours(a) ? b : a);
    const next = g.units.reduce((a, b) => dueAt(b) < dueAt(a) ? b : a);
    const bank = g.units.reduce((a, b) => b.bankAgoDays > a.bankAgoDays ? b : a);
    return { hours, first, next, bank, testAt, dueAt, litres, need, spare: g.units.length - need, pooled: litres / (g.loadKw * g.burnLPerKwh), design: gnDesign(g, need) };
  }
  /* what each set did in the last power event: from the ladder's own times, its fuel modelled from the burn per kWh */
  function gnRun(E, g){
    const ev = ((E.data.dataCentre.power || {}).events || [])[0];
    if(!ev) return null;
    const [lost, ready, transfer, back, stopped] = ['lost', 'genReady', 'transfer', 'retransfer', 'stopped'].map(key => ev.steps.find(s => s.key === key));
    if(!lost || !ready || !transfer || !back || !stopped) return null;
    const base = evBase(E, ev), kw = g.loadKw / g.units.length, loadS = back.at - transfer.at, litres = kw * g.burnLPerKwh * loadS / 3600;
    return { at: base + lost.at * 1000, from: base + ready.at * 1000, to: base + stopped.at * 1000, runS: stopped.at - ready.at, loadS,
      kw: Math.round(kw), pct: Math.round(kw / g.ratingKw * 100), litres: Math.round(litres), total: Math.round(litres * g.units.length) };
  }
  const gnH = (E, v, d) => t(E, 'dc.gen.h', { v: num(v, d == null ? 1 : d) });
  function gnDue(E, at){
    const left = at - E.nowMs();
    return left < 0 ? E.t('dc.gen.overdue') : left < DAY_MS ? t(E, 'dc.gen.inH', { h: Math.max(1, Math.ceil(left / 3600000)) }) : tgDay(E, at);
  }
  /* a card's or a row's actions. The schematic and the what if view are not built */
  function gnMenu(E, id, key){
    const open = E.state.dcGnMenu === key;
    const pop = !open ? '' : `<div class="dcGnPop" role="menu"><p class="dcGnPopH"><code class="dcMono" dir="ltr">${esc(id)}</code></p>${inModel(id) ? `<button type="button" class="btnG btnSm" data-act="dcShow" data-asset="${esc(id)}"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M8 1.5 14 4.8v6.4L8 14.5 2 11.2V4.8zM2 4.8 8 8l6-3.2M8 8v6.5"/></svg>${esc(E.t('dc.gen.show'))}</button>` : `<button type="button" class="btnG btnSm" disabled title="${esc(t(E, 'dc.tg.selNone', { a: id }))}"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M8 1.5 14 4.8v6.4L8 14.5 2 11.2V4.8zM2 4.8 8 8l6-3.2M8 8v6.5"/></svg>${esc(E.t('dc.gen.show'))}</button>`}
      <button type="button" class="btnG btnSm" ${openAsset(id)}>${esc(E.t('dc.gen.details'))}</button>${schemBtn(E, id, 'dc.gen.schem')}
      <button type="button" class="btnG btnSm" disabled title="${esc(E.t('dc.nd.later'))}"><span>${esc(t(E, 'dc.gen.wi', { a: id }))}</span></button></div>`;
    return `<div class="dcGnMw"><button type="button" class="dcTgMb" data-act="dcGnMenu" data-v="${esc(key)}" aria-haspopup="menu" aria-expanded="${open}" aria-label="${esc(t(E, 'dc.gen.menu', { a: id }))}" title="${esc(t(E, 'dc.gen.menu', { a: id }))}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="3" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="8" cy="13" r="1.4"/></svg></button>${pop}</div>`;
  }
  const gnTable = (heads, rows) => `<div class="dcGnWrap"><table class="dcGnT"><thead><tr>${heads.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  /* a figure is held left to right; one with Arabic words in it reads right to left, in the text face */
  const gnArabic = s => /[\u0600-\u06FF]/.test(s);
  const gnIso = (E, s) => gnArabic(s) ? s : iso(E, s);
  const gnCell = (E, text) => `<td${gnArabic(text) ? '' : ' class="dcMono"'}>${esc(gnIso(E, text))}</td>`;
  const gnSet = id => `<th scope="row" class="dcMono"><bdi dir="ltr">${esc(id)}</bdi></th>`;

  function gnAll(E, g, F, R){
    const state = u => { const a = worst(active(E).filter(x => x.asset === u.id)); return a ? word(E, a, 'title') || word(E, a, 'plain') : E.t('dc.gen.standby'); };
    /* the bar runs to 50 percent load, with a mark at the test's line */
    const cards = g.units.map(u => {
      const ok = u.testPct >= g.test.loadPct && u.testMin >= g.test.minutes;
      const line = (label, value) => `<p class="dcGnL"><span>${esc(E.t(label))}</span><b>${esc(gnIso(E, value))}</b></p>`;
      return `<li class="dcGnSet" data-ok="${ok ? 1 : 0}"><div class="dcGnSetH"><b class="dcMono" dir="ltr">${esc(gnShort(u.id))}</b>${gnMenu(E, u.id, 'card:' + u.id)}</div>
        <p class="dcGnSt">${esc(state(u))}</p>${line('dc.gen.lastTest', u.testPct + '%')}
        <span class="dcGnBar" aria-hidden="true"><i style="inline-size:${Math.min(100, Math.round(u.testPct / 50 * 100))}%"></i><b style="inset-inline-start:${Math.round(g.test.loadPct / 50 * 100)}%"></b></span>
        ${line('dc.gen.fuel', u.fuelPct + '%')}${line('dc.gen.run', gnH(E, u.runH))}</li>`;
    }).join('');
    /* a figure with several parts may break between them, never inside one */
    const parts = list => list.map(nb).join(NBSP + '· ');
    /* the standing word stays on one line; an alarm's title may wrap */
    const oneLine = s => s === E.t('dc.gen.standby') ? nb(s) : s;
    const rows = g.units.map(u => `<tr>${gnSet(u.id)}<td>${esc(oneLine(state(u)))}</td>
      ${gnCell(E, parts([iso(E, u.fuelPct + '%'), t(E, 'dc.gen.l', { v: num(u.fuelL) })]))}${gnCell(E, gnH(E, F.hours(u)))}${gnCell(E, gnH(E, u.runH))}
      ${gnCell(E, R ? parts([hhmm(R.at), iso(E, R.pct + '%'), t(E, 'dc.gen.l', { v: R.litres })]) : '·')}
      ${gnCell(E, parts([tgDay(E, F.testAt(u)), t(E, 'dc.gen.min', { v: u.testMin }), iso(E, u.testPct + '%')]))}${gnCell(E, nb(gnDue(E, F.dueAt(u)))).replace('<td', F.dueAt(u) - E.nowMs() < DAY_MS ? '<td data-soon="1"' : '<td')}
      <td title="${esc(tgDay(E, E.nowMs() - u.bankAgoDays * DAY_MS))}">${esc(t(E, 'dc.gen.daysAgo', { n: u.bankAgoDays }))}</td>
      <td>${gnMenu(E, u.id, 'row:' + u.id)}</td></tr>`).join('');
    const cols = ['set', 'state', 'fuel', 'auto', 'runH', 'lastRun', 'lastTest', 'due', 'bank', 'acts'].map(c => E.t('dc.gen.c.' + c));
    return `<ul class="dcGnGrid">${cards}</ul>${gnTable(cols, rows)}`;
  }
  function gnOutage(E, g, R, tip){
    const d = whDur(E, R.loadS * 1000), m = Math.round(R.runS / 60), open = !!E.state.dcGnSets;
    const lead = t(E, 'dc.gen.lead', { n: g.units.length, p: R.pct, kw: R.kw, d, m, l: R.litres, sum: R.total });
    const rows = g.units.map(u => `<tr>${gnSet(u.id)}${gnCell(E, String(R.pct))}${gnCell(E, String(m))}${gnCell(E, String(R.litres))}</tr>`).join('');
    const cols = [E.t('dc.gen.c.set'), t(E, 'dc.gen.c.load', { kw: g.ratingKw }), E.t('dc.gen.c.minsRun'), E.t('dc.gen.c.litres')];
    return `<p class="dcGnLead">${esc(lead)}${tip}</p>
      <div class="dcGnFold"><button type="button" data-act="dcGnSets" aria-expanded="${open}">${esc(t(E, 'dc.gen.showSets', { n: g.units.length }))}</button></div>
      ${open ? gnTable(cols, rows) : ''}
      ${subOn('power') ? `<p><button type="button" class="btnG btnSm dcGnSeq" data-act="dcPqWhat">${esc(t(E, 'dc.gen.openSeq', { t: iso(E, hhmm(R.at)) }))} <span aria-hidden="true">${E.lang === 'ar' ? '←' : '→'}</span></button></p>` : ''}`;
  }
  function gnTests(E, g, F, tip){
    const low = g.lowLoad;
    const rows = g.units.map(u => { const ok = u.testPct >= g.test.loadPct && u.testMin >= g.test.minutes;
      return `<tr data-ok="${ok ? 1 : 0}">${gnSet(u.id)}${gnCell(E, tgDay(E, F.testAt(u)))}${gnCell(E, String(u.testPct))}${gnCell(E, String(u.testMin))}
        <td class="dcGnRes">${esc(E.t(ok ? 'dc.gen.pass' : 'dc.gen.review'))}</td></tr>`; }).join('');
    const cols = [E.t('dc.gen.c.set'), E.t('dc.gen.c.lastTest'), t(E, 'dc.gen.c.load', { kw: g.ratingKw }), E.t('dc.gen.c.mins'), t(E, 'dc.gen.c.against', { p: g.test.loadPct, m: g.test.minutes })];
    return `${low ? `<p class="dcGnFind"><i aria-hidden="true"></i><span>${esc(t(E, 'dc.gen.finding', { a: iso(E, low.asset), h: low.hours, p: g.test.loadPct, d: low.days }))}</span>${tip}</p>` : ''}<div class="dcGnTests">${gnTable(cols, rows)}</div>`;
  }

  P.WIDGETS.dcGens = E => {
    const dc = E.data.dataCentre, g = dc && dc.power && dc.power.gens;
    if(!g || !g.ratingKw) return `<div class="pwarea dcGens" data-pg="dc-gens"><div class="pwheadrow"><span class="alcardt pgtitle">${esc(E.navName('datacentre', 'gens'))}</span></div><p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const F = gnFacts(E, g), R = gnRun(E, g), now = E.nowMs(), r = gnRange(E, g), n = g.units.length;
    const read = iso(E, hhmmss(Math.floor(now / 60000) * 60000)), synced = iso(E, hhmm(Math.floor(now / 900000) * 900000));
    const x = (key, vars) => t(E, 'dc.gen.i.' + key, vars);
    const rule = x('rule', { m: g.test.minutes, p: g.test.loadPct });
    const records = [x('srcTest', { r }), x('record', { r, t: synced })], ctrl = x('readCtrl', { t: read, s: g.read.ctrlS });

    const banner = (() => {
      const own = active(E).filter(a => g.units.some(u => u.id === a.asset)).sort(worstFirst);
      const text = t(E, 'dc.gen.banner', { r: g.ready, n: g.total, h: num(F.hours(F.first), 1) });
      return `<div class="dcBanner" data-sev="${own.length ? esc(own[0].sev) : 'ok'}"><i class="dcGnDot" aria-hidden="true"></i><b>${esc(text)}</b>${own.map(a => `<button type="button" class="dcBanItem" ${openAsset(a.asset)}>${priority(a)}<span dir="ltr">${esc(a.asset)}</span></button>`).join('')}</div>`;
    })();
    const tile = (key, value, unit, sub, lines) => `<div class="dcTile"${tag('dc.gens.' + key)}><div class="dcH"><span data-dashboard-kpi-label>${esc(E.t('dc.gen.' + key))}</span>${info(E, lines, 'dc-gn-' + key)}</div>
      <p class="dcGnV"><b>${esc(gnIso(E, value))}</b>${unit ? ` <small>${esc(unit)}</small>` : ''}</p><p class="dcGnSub">${esc(sub)}</p></div>`;
    const tiles = `<div class="dcTiles">${tile('av', g.ready + ' / ' + g.total, '', t(E, 'dc.gen.avSub', { x: F.spare, need: F.need, d: num(g.designKw) }),
        [x('av1', { r: g.ready, n: g.total, need: F.need, kw: g.ratingKw }), x('av2', { need: F.need, d: num(g.designKw), kw: g.ratingKw }), x('srcCtrl', { r }), ctrl])}
      ${tile('dry', num(F.hours(F.first), 1), t(E, 'dc.gen.h', { v: '' }).trim(), t(E, 'dc.gen.drySub', { a: F.first.id }),
        [x('dry1', { a: F.first.id, h: num(F.hours(F.first), 1), n, p: Math.round(F.pooled) }), x('dry2', { a: F.first.id }),
          x('dry3', { l: num(F.litres), n, d: Math.round(F.design.hours), x: F.design.dry, y: F.design.left, need: F.need }), x('srcFuel', { r }), x('readBms', { t: read, m: g.read.bmsMin, s: g.read.ekoS })])}
      ${tile('next', gnDue(E, F.dueAt(F.next)), '', F.next.id, [rule].concat(records))}
      ${tile('bank', String(F.bank.bankAgoDays), E.t('dc.gen.daysAgoU'), F.bank.id, [x('bank', { a: F.bank.id, p: g.test.loadPct })].concat(records))}</div>`;

    const have = GN_TABS.filter(id => id !== 'run' || R), tab = have.includes(E.state.dcGnTab) ? E.state.dcGnTab : 'all';
    const name = id => t(E, 'dc.gen.tab.' + id, { n, t: R ? iso(E, hhmm(R.at)) : '' });
    const tabs = `<div class="pftabs dcTabs" role="tablist">${have.map(id => `<button type="button" class="pftab" role="tab" aria-selected="${id === tab}" data-act="dcGnTab" data-v="${id}">${esc(name(id))}</button>`).join('')}</div>`;

    let tip, body;
    if(tab === 'run'){
      const low = g.lowLoad && g.units.find(u => u.id === g.lowLoad.asset), m = Math.round(R.runS / 60), at = iso(E, hhmm(R.at));
      tip = [x('run1', { n, f: iso(E, hhmm(R.from)), t: iso(E, hhmm(R.to)), m, p: R.pct, kw: g.ratingKw, e: R.kw, l: R.total, b: g.burnLPerKwh, h: num(R.runS / 3600, 1) }), E.t('dc.gen.i.run2'),
        low && R.pct >= g.test.loadPct && low.testPct < g.test.loadPct ? x('run3', { a: low.id, p: R.pct, kw: g.ratingKw, min: g.test.loadPct, low: low.testPct }) : '',
        x('run4', { m: g.test.minutes, min: g.test.loadPct, kw: g.ratingKw }), x('run5', { t: at, m: Math.round(R.loadS / 60) }), x('srcRun', { r }), x('recRun', { t: at, s: synced })];
      body = gnOutage(E, g, R, info(E, [x('lead1', { b: g.burnLPerKwh, e: R.kw, d: whDur(E, R.loadS * 1000) }), x('srcLead', { r }), ctrl], 'dc-gn-lead'));
    } else if(tab === 'tests'){
      tip = [x('tests1', { p: g.test.loadPct, m: g.test.minutes }), E.t('dc.gen.i.tests2')].concat(records);
      body = gnTests(E, g, F, g.lowLoad ? info(E, [x('low1', { a: g.lowLoad.asset, h: g.lowLoad.hours, p: g.test.loadPct, d: g.lowLoad.days }), E.t('dc.gen.i.low2')].concat(records), 'dc-gn-low') : '');
    } else {
      tip = [rule, x('all1', { kw: g.ratingKw }), E.t('dc.gen.i.all2'), x('all3', { s: g.read.ctrlS, m: g.read.bmsMin })].concat(records);
      body = gnAll(E, g, F, R);
    }
    return `<div class="pwarea dcPower dcGens" data-pg="dc-gens">${banner}${tiles}${tabs}
      <div class="alcard dcCard dcGnCard"${tag('dc.gens.w.units')}><div class="dcH"><span class="alcardt">${esc(name(tab))}</span>${info(E, tip, 'dc-gn-' + tab)}</div>${body}</div></div>`;
  };
  /* after each draw: the table keeps its sideways scroll, and an open menu is hung from the card, inside it, so the
     table cannot cut it off */
  let gnX = 0;
  function gnPlace(){
    const doc = window.document;
    if(!doc || !doc.querySelector) return;
    const wrap = doc.querySelector('.dcGnWrap'), pop = doc.querySelector('.dcGnPop');
    if(wrap){
      wrap.scrollLeft = gnX;
      wrap.onscroll = () => { if(Math.abs(wrap.scrollLeft - gnX) < 2) return; gnX = wrap.scrollLeft;
        const E = window.EKO; if(E.state.dcGnMenu) E.set({ dcGnMenu: null }); };
    }
    if(!pop) return;
    const card = pop.closest('.dcGnCard'), c = card.getBoundingClientRect(), b = pop.previousElementSibling.getBoundingClientRect(), p = pop.getBoundingClientRect();
    const rtl = window.EKO.lang === 'ar', left = rtl ? b.left - c.left : b.right - c.left - p.width;
    const under = b.bottom - c.top + 2, over = b.top - c.top - p.height - 2;
    /* upward when it would end under the screen's lower bar */
    const low = b.bottom + p.height > (window.innerHeight || Infinity) - 64 && b.top > p.height;
    pop.style.left = Math.max(4, Math.min(left, c.width - p.width - 4)) - card.clientLeft + 'px';
    pop.style.top = ((under + p.height > c.height || low) && over > 0 ? over : under) - card.clientTop + 'px';
  }
  /* the mouse wheel zooms a power drawing, up in and down out, around the pointer. At the end of the range the wheel scrolls the page again.
     Chrome makes a document wheel listener passive unless it says otherwise. */
  if(window.document && window.document.addEventListener){
    window.document.addEventListener('wheel', ev => { const E = window.EKO, n = ev.target;
      if(!E || !E.state || !n || !n.closest || ev.defaultPrevented || ev.ctrlKey) return;
      const dr = n.closest('.dcPcCard .dcDraw, .dcRpCard .dcDraw'); if(!dr || !dr.querySelector('.dcChain')) return;
      const z = E.state.dcZoom || 1, nz = Math.min(3, Math.max(0.5, z * Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.0015))));
      if(Math.abs(nz - z) < 0.001) return;
      ev.preventDefault();
      const r = dr.getBoundingClientRect(), cx = ev.clientX - r.left, fx = (dr.scrollLeft + cx) / Math.max(1, dr.scrollWidth);
      E.set({ dcZoom: nz });
      const keep = () => { const d = document.querySelector('.dcPcCard .dcDraw, .dcRpCard .dcDraw'); if(d) d.scrollLeft = fx * d.scrollWidth - cx; };
      keep(); if(window.requestAnimationFrame) window.requestAnimationFrame(keep);
    }, { passive: false, signal: window.EKO_DASHBOARD_LIFETIME || undefined });
  }

  /* a set's menu closes on Escape and on a press anywhere else */
  if(window.document && window.document.addEventListener){
    const shut = () => { const E = window.EKO; E.state.dcGnMenu = null; setTimeout(() => E.set({}), 0); };
    window.document.addEventListener('click', ev => { const E = window.EKO;
      if(E && E.state && E.state.dcGnMenu && !(ev.target.closest && ev.target.closest('[data-act="dcGnMenu"]'))) shut();
    }, { signal: window.EKO_DASHBOARD_LIFETIME || undefined });
    window.document.addEventListener('keydown', ev => { const E = window.EKO;
      if(ev.key === 'Escape' && E && E.state && E.state.dcGnMenu && !ev.defaultPrevented){ ev.preventDefault(); shut(); }
    }, { signal: window.EKO_DASHBOARD_LIFETIME || undefined });
  }

  /* ------------------------------------------------------------ what happened */
  /* A side panel opened over a page: the records around one unit, or around the power event, in time order. It lists
     what the sources recorded and when. It decides no cause and writes nothing.
     whState: the answer on show; whRet: the answer kept while the reader looks at one of its records. */
  let whState = null, whRet = null;
  const whIcon = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.4 1.6"/></svg>';
  const WH_KIND = { raised: 'M8 2.5 14 13H2z', cleared: 'M3 8.5l3 3 7-7', ack: 'M8 3a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 14c0-3 2-4.5 5-4.5s5 1.500 5 4.500', woOpen: 'M10.500 2.500a3 3 0 0 0-3 4L2.500 11.500l2 2 5-5a3 3 0 0 0 4-3l-2 2-2-2z', woDone: 'M3 8.500l3 3 7-7', state: 'M3 8h10M9 4l4 4-4 4', cross: 'M2 12l4-4 3 2 5-6M10.500 4H14v3.500' };
  const whBtn = (E, asset) => `<button type="button" class="btnG btnSm dcWhEntry" data-act="dcWhOpen" data-asset="${esc(asset)}" title="${esc(t(E, 'dc.wh.tip.a', { a: asset }))}">${whIcon}${esc(E.t('dc.inv.what'))}</button>`;
  /* the power event's own button; from says the ladder is already on the page */
  const whEvBtn = (E, at, from, cls) => `<button type="button" class="btnG btnSm dcWhEntry ${cls}" data-act="dcWhOpen"${from ? ` data-from="${from}"` : ''} data-tip="${esc(t(E, 'dc.wh.tip.t', { t: hhmm(at) }))}">${whIcon}${esc(E.t('dc.inv.what'))}</button>`;
  /* the dashboard keeps an acknowledgement's time as atMs once it has read it */
  const whAckMs = ack => ack.atMs != null ? ack.atMs : msOf(ack.at);
  const whIds = text => String(text).match(/[A-Z]+(?:-[A-Z0-9]+)+/g) || [];
  /* a time in the panel: seconds only where the record has them, the date where it is not today */
  const whT = (E, ms) => { const s = iso(E, ms % 60000 ? hhmmss(ms) : hhmm(ms)); return sameDay(ms, E.nowMs()) ? s : tgDay(E, ms) + ' ' + s; };
  const whDur = (E, ms) => { const s = Math.round(Math.abs(ms) / 1000); return s < 60 ? t(E, 'dc.wh.s', { s }) : s % 60 ? t(E, 'dc.wh.ms', { m: Math.floor(s / 60), s: s % 60 }) : t(E, 'dc.wh.m', { m: s / 60 }); };
  const whAlarmName = (E, a) => E.lang === 'ar' ? a.eventAr || a.titleAr || a.plainAr : a.eventEn || a.titleEn || a.plainEn;
  const whAlarms = E => (E.data.alarms || []).concat(E.data.shelvedAlarms || []);

  /* every record the connected sources hold, in time order */
  function whStore(E){
    const dc = E.data.dataCentre, rec = dc.records, out = [];
    const add = (id, at, kind, key, vars, assets, src, q, more) => { if(Number.isFinite(at)) out.push(Object.assign({ id, t: at, kind, key, vars, assets, src, q, u: rec.timeS[q] }, more)); };
    whAlarms(E).forEach(a => {
      const src = a.source || 'BMS', q = src.toLowerCase(), x = () => ({ x: whAlarmName(E, a) });
      add('r-' + a.id, raisedMs(a), 'raised', 'raised', x(), [a.asset], src, q, { al: a });
      if(a.ack) add('k-' + a.id, whAckMs(a.ack), 'ack', 'ack', { w: a.ack.who === rec.shiftWho ? E.t('dc.wh.ev.shift') : a.ack.who || '' }, [a.asset], src, 'ack', { human: true });
      if(a.wo && a.wo.openedAt) add('w-' + a.wo.id, msOf(a.wo.openedAt), 'woOpen', 'woOpen', { w: a.wo.id }, [a.asset], 'CMMS', 'cmms', { human: true, wo: true });
      if(a.dcWo) add('w-' + a.dcWo.id, a.dcWo.at, 'woOpen', 'woOpen', { w: a.dcWo.id }, [a.asset], 'CMMS', 'cmms', { human: true, wo: true });
      if(a.normal) add('c-' + a.id, a.normalAt, 'cleared', 'cleared', x(), [a.asset], src, q);
      if(a.dcWo && a.dcWo.closedAt) add('d-' + a.dcWo.id, a.dcWo.closedAt, 'woDone', 'woDone', { w: a.dcWo.id }, [a.asset], 'CMMS', 'cmms', { human: true, wo: true });
      /* the first reading of the rack's history above its limit */
      const hist = a.inletHist, i = hist ? hist.findIndex(v => v > a.inletLimitC) : -1;
      if(i >= 0) add('x-' + a.id, a.histEnd - (hist.length - 1 - i) * 60000, 'cross', 'cross', { l: a.inletLimitC, v: hist[i].toFixed(1) }, [a.asset], 'DCIM', 'min', { al: a, value: hist[i], limit: a.inletLimitC });
    });
    (dc.work || []).forEach(w => {
      const from = whShift(E, w.startedAgo);
      add('w-' + w.wo, whShift(E, w.orderedAgo), 'woOpen', 'woOpen', { w: w.wo }, [w.asset], 'CMMS', 'cmms', { human: true, wo: true });
      add('m-' + w.wo, from, 'state', 'winStart', { f: w.feed, w: w.wo }, [w.asset], 'CMMS', 'cmms', { human: true });
      add('p-' + w.wo, from, 'state', 'pduState', {}, [w.asset], 'EPMS', 'epms');
    });
    const ev = ((dc.power || {}).events || [])[0];
    if(ev){
      const base = evBase(E, ev), gens = ((dc.power.gens || {}).units || []).map(u => u.id);
      ev.steps.forEach(s => {
        const assets = s.by === 'gen' ? gens : [...new Set(whIds(s.devices))];
        add('l-' + s.key, base + s.at * 1000, 'state', s.key, {}, assets, 'EPMS', s.key === 'stable' ? 'trend' : 'dev',
          { step: s.key, plus: (ev.cleared || []).some(c => (c.at === s.at || c.to === s.at) && c.assets.some(x => assets.includes(x))) });
      });
    }
    if(window.EKO_DC_SER) window.EKO_DC_SER.store(E, out);   /* Milliseconds: the recorder's own stamps and rows */
    return out.sort((a, b) => a.t - b.t);
  }
  /* a sample time given in minutes before the dashboard opened */
  const whShift = (E, ago) => (whAlarms(E).find(a => a.histEnd) || { histEnd: E.nowMs() }).histEnd - ago * 60000;

  /* the units on one unit's path: itself, what its alarm was raised after and that trip's supply air, everything raised
     after it, and for a unit of the power event the whole sequence */
  function whPath(E, id, all){
    const alarms = whAlarms(E), own = alarms.find(a => a.asset === id), set = new Set([id]);
    const after = root => alarms.filter(a => a.causedBy === root);
    const root = own && own.causedBy ? own.causedBy : after(id).length ? id : null;
    if(root){
      set.add(root);
      const air = after(root).filter(a => !rackOf(E, a.asset));
      air.forEach(a => set.add(a.asset));
      if(id === root || air.some(a => a.asset === id)) after(root).forEach(a => set.add(a.asset));
    }
    const ladder = all.some(e => e.step && e.assets.includes(id));
    if(ladder) all.filter(e => e.step).forEach(e => e.assets.forEach(x => set.add(x)));
    return { set, root, ladder };
  }

  /* identical records of the same minute on several units are one line */
  function whLines(events){
    const lines = [], by = new Map();
    events.forEach(e => {
      const k = [e.t, e.kind, e.key, e.src, e.kind === 'cross' ? '' : JSON.stringify(e.vars)].join('|');
      if(by.has(k)) by.get(k).ev.push(e);
      else { const line = { ev: [e] }; by.set(k, line); lines.push(line); }
    });
    lines.forEach(l => { l.assets = [...new Set([].concat(...l.ev.map(e => e.assets)))].sort(); });
    return lines;
  }
  /* two neighbouring lines whose time stamps cannot set their order */
  function whPair(a, b){
    if(a.assets.some(x => b.assets.includes(x))) return null;
    const x = a.ev[0], y = b.ev[0], gap = Math.abs(y.t - x.t);
    if(x.q === 'dev' && y.q === 'dev') return gap < 1000 ? { same: true } : null;
    return gap < (x.u + y.u) * 1000 ? { gap, u: (x.u + y.u) * 1000 } : null;
  }

  /* the answer to the question: its window, the lines on the path and off it */
  function whAnswer(E){
    const S = whState, dc = E.data.dataCentre, rec = dc.records, now = E.nowMs();
    const all = whStore(E), MIN = 60000;
    const path = S.asset ? whPath(E, S.asset, all) : null;
    const onPath = e => !path || e.assets.some(x => path.set.has(x));
    let from, to, rule, lead = null;
    const ladder = all.filter(e => e.step);
    if(S.win){
      /* a window given by the page that opened the answer (Correlation): every record inside it, on no one asset's path */
      from = S.win[0]; to = S.win[1];
      rule = t(E, 'dc.wh.winW', { a: whT(E, from), b: whT(E, to) });
    } else if(!S.asset){
      const t0 = ladder.length ? ladder[0].t : now;
      from = Math.floor(t0 / MIN) * MIN - 15 * MIN;
      to = Math.max(t0 + 15 * MIN, ...ladder.map(e => e.t));
      rule = t(E, 'dc.wh.winT', { t: whT(E, Math.floor(t0 / MIN) * MIN) });
    } else {
      const recent = all.filter(e => onPath(e) && e.t > now - DAY_MS);
      const first = recent.find(e => e.kind === 'raised' || e.step) || recent[0];
      if(first){
        lead = first;
        const read = (rec.readS[first.src] || 60) * 1000;
        from = Math.floor((first.t - 1000) / read) * read;
        to = Math.max(from + 5 * MIN, Math.min(Math.max(recent[recent.length - 1].t + 15 * MIN, from), Math.max(now, recent[recent.length - 1].t)));
        rule = t(E, 'dc.wh.winA', { f: whT(E, from) });
      } else {
        to = Math.floor(now / MIN) * MIN;
        from = to - 30 * MIN;
        rule = E.t('dc.wh.winS');
      }
    }
    const adj = S.adj * 5 * MIN;
    if(adj){ rule = E.t('dc.wh.winU'); }
    from -= adj; to += adj;
    const inside = all.filter(e => e.t >= from && e.t <= to);
    const on = inside.filter(onPath);
    /* a narrowed window keeps the record the answer starts from */
    const anchor = lead && lead.t < from ? lead : null;
    const lines = whLines(anchor ? [anchor].concat(on) : on), off = whLines(inside.filter(e => !onPath(e)));
    const brackets = lines.reduce((n, l, i) => n + (i && whPair(lines[i - 1], l) ? 1 : 0), 0);
    const answer = { all, path, from, to, rule, lines, off, anchor, lead, brackets, onPath, shrink: to - from > 10 * MIN };
    answer.inside = anchor ? [anchor].concat(inside) : inside;
    Object.assign(answer, whChains(E, answer));
    answer.standing = whStanding(E, answer);
    return answer;
  }

  /* ---- the dependency map and the possible chains ---- */
  /* what feeds what: the power links, then each chiller to the loop and the loop to each hall */
  function whLinks(E){
    const dc = E.data.dataCentre, dep = dc.depends, co = dep.cooling, guessed = Object.keys(dep.inferred);
    return (dc.power.links || []).map(l => ({ from: l[0], to: l[1], dom: 'power', assumed: guessed.includes(l[0]) || guessed.includes(l[1]) }))
      .concat(co.chillers.map(c => ({ from: c, to: co.loop.id, dom: 'cool', assumed: true })), co.halls.map(h => ({ from: co.loop.id, to: 'hall:' + h, dom: 'cool', assumed: true })));
  }
  /* every node below (or above) one node */
  function whReach(links, id, up){
    const seen = new Set(), todo = [id];
    while(todo.length){
      const n = todo.pop();
      links.forEach(l => { const next = up ? l.from : l.to; if((up ? l.to : l.from) === n && !seen.has(next)){ seen.add(next); todo.push(next); } });
    }
    return seen;
  }
  const whJoin = (E, list) => list.join(E.lang === 'ar' ? '، ' : ', ');
  const whAnd = (E, list) => list.length > 1 ? t(E, 'dc.wh.and', { a: whJoin(E, list.slice(0, -1)), b: list[list.length - 1] }) : list[0] || '';
  const whGuess = (E, id) => { const from = E.data.dataCentre.depends.inferred[id]; return from ? t(E, 'dc.wh.inferred', { n: id, l: whAnd(E, from) }) : id; };
  /* the units of one line: a long run is its first, its last and the count */
  const whWho = (E, ids) => { const list = [...new Set(ids)].sort(); return list.length > 4 ? list[0] + ' … ' + list[list.length - 1] + ' (' + list.length + ')' : whJoin(E, list.map(id => whGuess(E, id))); };
  const whNode = (E, n) => { const loop = E.data.dataCentre.depends.cooling.loop; return n === loop.id ? word(E, loop) : n.startsWith('hall:') ? hallName(E, n.slice(5)) : n; };
  /* how two records stand in time: ordered, in the same second, or too close for their stamps */
  const whRel = (a, b) => { const gap = Math.abs(b.t - a.t); return a.q === 'dev' && b.q === 'dev' ? (gap < 1000 ? 'same' : 'ord') : gap < (a.u + b.u) * 1000 ? 'close' : 'ord'; };
  const whOrdered = (a, b) => b.t > a.t && whRel(a, b) === 'ord';
  /* a record that says something about temperature */
  const whThermal = e => !!e.al && !e.human && e.al.kind !== 'stale' && !!(e.al.inletHist || e.al.fam === 'cool');
  const whName = (E, e) => e.kind === 'cross' ? t(E, 'dc.wh.ch.cross', { l: e.limit }) : whText(E, { ev: [e] }).replace(/\s*\([^)]*\)\s*$/, '');
  const whShort = (E, e) => { const a = e.kind === 'raised' && e.al;
    return a && a.kind === 'tripped' ? E.t('dc.wh.sh.tripped') : a && a.inletHist ? E.t('dc.wh.sh.inlet') : a && a.fam === 'cool' && a.causedBy ? E.t('dc.wh.sh.air') : whName(E, e); };
  const whUnc = (E, a, b) => a.q === 'dev' && b.q === 'dev' ? E.t('dc.wh.lk.devU') : t(E, 'dc.wh.lk.unc', { u: whDur(E, (a.u + b.u) * 1000) });

  /* a chain starts at a chiller trip or at the loss of the utility, and holds what the map puts below it. It is not
     shown when a record below its head comes before it */
  function whChains(E, A){
    const dc = E.data.dataCentre, dep = dc.depends, links = whLinks(E), S = whState;
    const gens = new Set((((dc.power || {}).gens || {}).units || []).map(u => u.id));
    const chains = [], ruled = [];
    const heads = A.inside.filter(e => (e.step === 'lost') || (e.kind === 'raised' && e.al && e.al.kind === 'tripped' && dep.cooling.chillers.includes(e.assets[0])));
    heads.forEach(head => {
      const dom = head.step ? 'power' : 'cool', root = head.assets[0], below = whReach(links.filter(l => l.dom === dom), root);
      const under = e => dom === 'power' ? !!e.step && e.assets.some(x => below.has(x)) : whThermal(e) && below.has('hall:' + hallOf(E, e.assets[0]));
      const back = dom === 'cool' && head.al.normal ? head.al.normalAt + dep.settleS.cool * 1000 : Infinity;
      const members = A.inside.filter(e => e !== head && under(e) && e.t <= back && !whOrdered(e, head));
      if(!members.some(e => whOrdered(head, e) || (dom === 'power' && whRel(head, e) === 'same'))) return;
      const reached = new Set(members.map(e => hallOf(E, e.assets[0])));
      const early = A.all.find(e => e.t >= Math.min(A.from, head.t) && under(e) && (dom === 'power' || reached.has(hallOf(E, e.assets[0]))) && whOrdered(e, head));
      const resp = dom === 'power' ? A.inside.filter(e => e.step && e.t >= head.t && e.assets.every(x => gens.has(x))) : [];
      const same = A.inside.filter(e => e !== head && !e.human && e.t >= head.t && e.assets.includes(root) && !members.includes(e) && !!e.step === !!head.step && e.kind !== 'raised');
      if(S.asset && ![head].concat(same, members, resp).some(e => e.assets.includes(S.asset))) return;
      if(early){ ruled.push({ head, early }); return; }
      chains.push(whChain(E, { head, dom, root, members, same, resp, links }));
    });
    let none = '';
    if(!chains.length){
      const stale = S.asset && whAlarms(E).find(a => a.asset === S.asset && a.kind === 'stale' && msOf(a.silentSince) < A.to);
      const trip = S.asset && dep.cooling.chillers.includes(S.asset) && whAlarms(E).find(a => a.kind === 'tripped' && !C().alarmReturned(a) && raisedMs(a) < A.from && dep.cooling.chillers.includes(a.asset));
      none = stale ? t(E, 'dc.wh.ch.stale', { s: stale.source + ' ' + S.asset }) : ruled.length ? '' : trip ? t(E, 'dc.wh.ch.before', { a: trip.asset, t: whT(E, raisedMs(trip)) })
        : S.asset && !A.lead ? t(E, 'dc.wh.ch.stand', { a: S.asset }) : E.t('dc.wh.ch.none');
    }
    return { chains, ruled, noChain: none };
  }
  /* one chain: its links, each judged on its own two ends, and the level that follows */
  function whChain(E, c){
    const dep = E.data.dataCentre.depends, inChain = new Map(), all = [c.head].concat(c.same, c.members, c.resp);
    const records = all.slice().sort((a, b) => a.t - b.t);
    const below = whReach(c.links.filter(l => l.dom === c.dom), c.root);
    const parent = n => c.links.find(l => l.dom === c.dom && l.to === n && (l.from === c.root || below.has(l.from)));
    const walk = n => { const l = parent(n); if(!l) return; if(l.from !== c.root) walk(l.from); inChain.set(l.from + '>' + l.to, l); };
    c.members.forEach(e => {
      if(c.dom === 'power') e.assets.filter(x => below.has(x)).forEach(walk);
      else { const hall = 'hall:' + hallOf(E, e.assets[0]); walk(hall); inChain.set(hall + '>', { from: hall, to: null, dom: 'cool', assumed: false }); }
    });
    const links = [...inChain.values()];
    /* the record at a node: its own. A position read from others has none */
    const ownAt = n => n.startsWith('hall:') || dep.inferred[n] ? null : records.find(e => e.assets.includes(n)) || null;
    /* a switch closed on its supply passes that supply's loss through at once, so a power link's upstream end is the
       earlier of the node's own record and the one that reached it */
    const upAt = n => {
      if(n === c.root) return { e: c.head };
      const own = ownAt(n), p = parent(n);
      if(p && p.dom === 'power'){ const up = upAt(p.from); if(up && (!own || up.e.t <= own.t)) return { e: up.e, via: n }; }
      return own ? { e: own } : null;
    };
    const timed = links.map(l => {
      const up = upAt(l.from), down = l.to ? ownAt(l.to) : c.members.find(e => 'hall:' + hallOf(E, e.assets[0]) === l.from);
      if(!up || !down) return { l, state: 'none', miss: up ? 'down' : 'up', inf: up && l.to && dep.inferred[l.to] ? l.to : null };
      const rel = whRel(up.e, down);
      return { l, up: up.e, via: up.via, e: down, state: down.t < up.e.t && rel === 'ord' ? 'rev' : rel };
    });
    const count = state => timed.filter(x => x.state === state).length;
    const judged = timed.filter(x => x.state !== 'none'), first = c.members[0];
    const e2e = first ? { e: first, state: whOrdered(c.head, first) ? 'ord' : whRel(c.head, first) } : null;
    const assumed = links.filter(l => l.assumed).length;
    const level = judged.length ? (judged.some(x => x.state === 'close' || x.state === 'rev') ? 'unclear' : judged.some(x => x.l.assumed) ? 'assumed' : 'agree')
      : e2e && e2e.state !== 'close' ? (assumed ? 'assumed' : 'agree') : 'unclear';
    return Object.assign(c, { all, links, timed, judged: judged.length, e2e, assumed, level, ordered: count('ord'), same2: count('same'), close: count('close') + count('rev'), missing: count('none') });
  }

  /* ---- the Possible chain tab ---- */
  const whFold = (E, key, head, inner) => `<div class="dcWhFold"><button type="button" data-act="dcWhFold" data-v="${key}" aria-expanded="${!!whState[key]}"><svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true"><path d="${whState[key] ? 'M3 6l5 5 5-5' : E.lang === 'ar' ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'}"/></svg>${head}</button>${whState[key] ? inner : ''}</div>`;
  function whLinkLine(E, x){
    const l = x.l, guessed = E.data.dataCentre.depends.inferred, loop = E.data.dataCentre.depends.cooling.loop.id;
    const name = whNode(E, l.from) + ' > ' + (l.to ? whNode(E, l.to) : E.t('dc.wh.lk.contents'));
    const mark = l.assumed ? ' (' + E.t([l.from, l.to].some(n => n === loop || guessed[n]) ? 'dc.wh.lk.both' : 'dc.wh.lk.assumed') + ')' : '';
    let text;
    if(x.state === 'none') text = x.inf ? t(E, 'dc.wh.lk.noneInf', { n: x.inf, l: whAnd(E, guessed[x.inf]) }) : E.t(x.miss === 'up' ? 'dc.wh.lk.noneUp' : 'dc.wh.lk.noneDown');
    else text = t(E, 'dc.wh.lk.' + x.state, { a: whName(E, x.up), ta: whT(E, x.up.t), b: whName(E, x.e), tb: whT(E, x.e.t), g: whDur(E, x.e.t - x.up.t), u: whUnc(E, x.up, x.e), v: x.via ? t(E, 'dc.wh.lk.via', { n: x.via }) : '' });
    return `<li data-t="${x.state}">${whMarkIds(name + mark)}: ${whMarkIds(text)}</li>`;
  }
  function whOneChain(E, A, c, i){
    const dc = E.data.dataCentre, head = c.head;
    const count = c.judged ? [t(E, 'dc.wh.lk.n2', { o: c.ordered, m: c.links.length }), c.same2 ? t(E, 'dc.wh.lk.nSame', { n: c.same2 }) : '', c.close ? t(E, 'dc.wh.lk.nClose', { n: c.close }) : '', c.missing ? t(E, 'dc.wh.lk.nNone', { n: c.missing }) : ''].filter(Boolean).join(E.lang === 'ar' ? '، ' : ', ')
      : t(E, 'dc.wh.lk.n0', { n: c.missing, m: c.links.length });
    const e2e = c.e2e && (!c.judged || c.dom === 'cool') ? t(E, 'dc.wh.lk.e2e', { a: head.assets[0] + ' ' + whShort(E, head), ta: whT(E, head.t), b: c.e2e.e.assets[0] + ' ' + whShort(E, c.e2e.e), tb: whT(E, c.e2e.e.t),
      g: whDur(E, c.e2e.e.t - head.t), s: E.t('dc.wh.lk.' + c.e2e.state + 'W'), u: whUnc(E, head, c.e2e.e) }) : '';
    /* records of one kind, source and relation to the head are one line */
    const groups = [], by = new Map();
    c.same.concat(c.members).filter(e => !c.resp.includes(e)).sort((a, b) => a.t - b.t).forEach(e => {
      const rel = c.same.includes(e) ? 's' : whOrdered(head, e) ? 'f' : whRel(head, e) === 'same' ? 'q' : 'c';
      const k = [rel, e.kind, e.key, e.src, e.kind === 'cross' ? e.limit : JSON.stringify(e.vars)].join('|');
      if(!by.has(k)){ by.set(k, { rel, ev: [] }); groups.push(by.get(k)); }
      by.get(k).ev.push(e);
    });
    const line = (rel, when, text, who) => `<li data-rel="${rel}"><b>${esc(E.t('dc.wh.ch.' + rel))}</b> <span class="dcWhTm">${esc(when)}</span> ${whMarkIds(text)}${who ? ` <bdi class="dcWhTag" dir="ltr">${esc(who)}</bdi>` : ''}</li>`;
    const rows = groups.map(g => { const a = g.ev[0], b = g.ev[g.ev.length - 1];
      return line(g.rel, b.t !== a.t ? t(E, 'dc.wh.ch.to', { a: whT(E, a.t), b: whT(E, b.t) }) : whT(E, a.t), a.kind === 'cross' ? t(E, 'dc.wh.ch.cross', { l: a.limit }) : whText(E, { ev: [a] }), whWho(E, [].concat(...g.ev.map(e => e.assets)))); }).join('');
    const resp = c.resp.length ? `<li data-rel="r">${whMarkIds(t(E, 'dc.wh.ch.resp', { f: whT(E, c.resp[0].t), t: whT(E, c.resp[c.resp.length - 1].t), e: whJoin(E, c.resp.map(e => whName(E, e) + ' ' + whT(E, e.t))) }))}</li>` : '';
    let sib = '';
    if(c.dom === 'cool'){
      const hit = new Set(c.links.filter(l => l.from === dc.depends.cooling.loop.id).map(l => l.to.slice(5)));
      const others = dc.depends.cooling.halls.filter(h => !hit.has(h)).map(h => ({ h, n: new Set(A.inside.filter(e => e.kind === 'cross' && hallOf(E, e.assets[0]) === h).map(e => e.assets[0])).size }));
      const quiet = others.filter(o => !o.n).map((o, k) => { const hall = dc.halls.find(h => h.id === o.h) || {}; return k && E.lang !== 'ar' ? hall.shortEn : hallName(E, o.h); });
      sib = (quiet.length ? [t(E, 'dc.wh.ch.sibNone', { l: whAnd(E, quiet) })] : []).concat(others.filter(o => o.n).map(o => t(E, 'dc.wh.ch.sibSome', { h: hallName(E, o.h), n: o.n }))).join(' ');
    }
    const downTo = [...new Set(c.links.filter(l => l.to).map(l => whNode(E, l.to)))];
    const firstDown = [...new Set(c.links.filter(l => l.from === c.root).map(l => l.to))];
    const inferred = firstDown.filter(n => dc.depends.inferred[n]);
    const dis = c.dom === 'cool' ? t(E, 'dc.wh.ch.disCool', { h: whAnd(E, [...new Set(c.members.map(e => hallName(E, hallOf(E, e.assets[0]))))]), t: whT(E, head.t), f: whT(E, Math.min(A.from, head.t)) })
      : [t(E, 'dc.wh.ch.disPower', { l: whJoin(E, firstDown.filter(n => !dc.depends.inferred[n])), t: whT(E, head.t) })].concat(inferred.map(n => t(E, 'dc.wh.ch.disInf', { n, l: whAnd(E, dc.depends.inferred[n]) }))).join(' ');
    const seen = new Set(), evidence = [head].concat(c.members, c.same).filter(e => { const k = e.kind + '|' + e.key + '|' + (e.al ? whShort(E, e) : ''); if(seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
    return `<div class="dcWhCh" data-level="${c.level}"><p class="dcWhChH"><b>${whMarkIds(t(E, i ? 'dc.wh.ch.head2' : 'dc.wh.ch.head', { a: whWho(E, head.assets), e: whText(E, { ev: [head] }), t: whT(E, head.t) }))}</b></p>
      <p><span class="dcWhLvl" data-level="${c.level}">${esc(t(E, 'dc.wh.ch.level', { x: E.t('dc.wh.ch.' + c.level) }))}</span></p>
      <p class="dcTgDim">${esc(count)}</p>${e2e ? `<p>${whMarkIds(e2e)}</p>` : ''}
      <ul class="dcWhChL">${rows}${resp}</ul>${sib ? `<p>${esc(sib)}</p>` : ''}
      <p>${whMarkIds(t(E, 'dc.wh.ch.path', { a: c.root, b: whJoin(E, downTo) }))}</p>
      <p>${whMarkIds(t(E, 'dc.wh.ch.dis', { x: dis }))}</p>
      ${whFold(E, 'links' + i, `${esc(E.t('dc.wh.ch.links'))} <span class="dcTgDim">${esc(t(E, 'dc.wh.ch.assumedN', { n: c.assumed, m: c.links.length }))}</span>`, `<ul class="dcWhSt">${c.timed.map(x => whLinkLine(E, x)).join('')}</ul>`)}
      <p class="dcWhEvd"><span class="dcTgDim">${esc(E.t('dc.wh.ch.evidence'))}:</span> ${evidence.map(e => `<button type="button" class="dcWhId2" data-act="dcWhFind" data-v="${esc(e.id)}"><span class="dcWhTm">${esc(whT(E, e.t))}</span> <bdi dir="ltr">${esc(whWho(E, e.assets))}</bdi> ${esc(whShort(E, e))}</button>`).join('')}</p></div>`;
  }
  function whChainTab(E, A){
    const ruled = A.ruled.map(r => `<p>${whMarkIds(t(E, 'dc.wh.ch.ruled', { a: r.head.assets[0], e: whName(E, r.head), t: whT(E, r.head.t), b: whName(E, r.early) + ' ' + r.early.assets[0], tb: whT(E, r.early.t) }))}</p>`).join('');
    return `<p class="dcWhLbl">${esc(E.t('dc.wh.ch.label'))}</p>${A.chains.map((c, i) => whOneChain(E, A, c, i)).join('')}${A.noChain ? `<p>${whMarkIds(A.noChain)}</p>` : ''}${ruled}`;
  }

  /* which of power and cooling a question is about */
  function whDoms(E){
    const id = whState.asset, a = id ? assetOf(E, id) : {}, chiller = id && E.data.dataCentre.depends.cooling.chillers.includes(id);
    if(chiller || (a.sys === 'cool' && a.hall)) return { cool: true, power: false };
    return { cool: a.sys !== 'power', power: true };
  }
  /* open work orders, from the alarms, the sample orders without one and the maintenance windows */
  const whOrders = E => whAlarms(E).filter(a => a.wo && a.wo.openedAt && a.wo.status !== 'done' && !C().alarmReturned(a)).map(a => ({ id: a.wo.id, asset: a.asset, at: msOf(a.wo.openedAt) }))
    .concat(whAlarms(E).filter(a => a.dcWo && !a.dcWo.closedAt).map(a => ({ id: a.dcWo.id, asset: a.asset, at: a.dcWo.at })),
      (E.data.dataCentre.otherOrders || []).map(o => ({ id: o.id, asset: o.asset, at: whShift(E, o.ago) })), (E.data.dataCentre.work || []).map(w => ({ id: w.wo, asset: w.asset, at: whShift(E, w.orderedAgo) })));

  /* ---- the Not known tab ---- */
  /* what the answer cannot tell, in up to six groups. It is never empty */
  function whUnknown(E, A){
    const S = whState, dc = E.data.dataCentre, dep = dc.depends, rec = dc.records, now = E.nowMs(), doms = whDoms(E);
    const out = { conn: [], assumed: [], timing: [A.rule], plant: [], clocks: [], past: [] };
    const step = key => A.all.find(e => e.step === key), lost = step('lost'), tf = step('transfer');
    const dip = !!lost && A.from <= lost.t && A.to >= lost.t && A.chains.concat(A.lines.map(l => l.ev[0])).some(x => x.step || x.dom === 'power');
    const cool = doms.cool || A.chains.some(c => c.dom === 'cool');
    const guessed = Object.keys(dep.inferred);
    const stale = whAlarms(E).filter(a => a.kind === 'stale' && !C().alarmReturned(a) && msOf(a.silentSince) < A.to);
    stale.forEach(a => out.conn.push(t(E, 'dc.wh.un.stale', { s: a.source, a: a.asset, t: whT(E, msOf(a.silentSince)) })));
    out.conn.push(t(E, 'dc.wh.un.nc', { l: word(E, dep.notConnected) }));
    if(dip) out.conn.push(E.t('dc.wh.un.util'));
    if(dip && tf && !A.all.some(e => e.src === 'BMS' && e.t >= lost.t && e.t <= A.to)) out.conn.push(t(E, 'dc.wh.un.cooling', { d: whDur(E, tf.t - lost.t) }));
    out.conn.push(E.t('dc.wh.un.loop'), E.t('dc.wh.un.amb'), t(E, 'dc.wh.un.src', { l: whJoin(E, rec.sources) }));

    const links = whLinks(E), util = dc.power.nodes.find(n => n.type === 'util') || { id: '' };
    let guessedLinks = [].concat(...A.chains.map(c => c.links.filter(l => l.assumed)));
    if(!A.chains.length && S.asset){ const up = whReach(links, S.asset, true).add(S.asset); guessedLinks = links.filter(l => l.assumed && up.has(l.to)); }
    const names = [...new Set(guessedLinks.map(l => whNode(E, l.from) + ' > ' + whGuess(E, whNode(E, l.to))))];
    out.assumed.push(t(E, 'dc.wh.un.see', { u: util.id }), E.t('dc.wh.un.ctrl'),
      names.length ? t(E, 'dc.wh.un.assumedOn', { l: whJoin(E, names.slice(0, 6)) + (names.length > 6 ? ' (+' + (names.length - 6) + ')' : '') }) : E.t('dc.wh.un.assumedNone'));
    if(doms.power || A.chains.length) out.assumed.push(t(E, 'dc.wh.un.brk', { x: word(E, dep.unmonitored), a: whJoin(E, guessed.map(n => whGuess(E, n))) }));
    out.assumed.push(t(E, 'dc.wh.un.map', { d: tgDay(E, now - dep.daysOld * DAY_MS), n: dep.daysOld, a: dep.assumed, m: dep.links }));

    if(!stale.length) out.timing.push(t(E, 'dc.wh.un.fresh', { bt: rec.readS.BMS, d: rec.readS.DCIM }));
    ['dev', 'trend', 'min', 'bms', 'bmsT', 'epms', 'dcim', 'ack', 'cmms'].forEach(q => out.timing.push(t(E, 'dc.wh.un.qual', { x: t(E, 'dc.wh.qd.' + q, { n: q === 'bmsT' ? rec.readS.BMS : q === 'cmms' ? rec.timeS.cmms / 60 : rec.timeS[q] }) })));

    if(dip && tf) guessed.forEach(n => out.plant.push(t(E, 'dc.wh.un.mech', { a: n, f: whT(E, lost.t), t: whT(E, tf.t), l: whAnd(E, dep.inferred[n]) })));
    if(cool) out.plant.push(E.t('dc.wh.un.air'));
    const trip = A.inside.find(e => e.kind === 'raised' && e.al && e.al.kind === 'tripped' && dep.cooling.chillers.includes(e.assets[0]) && (doms.cool || A.onPath(e)));
    if(trip){
      const tripped = new Set(whAlarms(E).filter(a => a.kind === 'tripped' && !C().alarmReturned(a)).map(a => a.asset));
      const standby = dep.cooling.standby.filter(c => !tripped.has(c)), run = dep.cooling.chillers.filter(c => !tripped.has(c) && !standby.includes(c));
      const red = (dc.redundancy || []).find(r => r.id === 'chillers') || { spare: 0 }, why = word(E, trip.al, 'detail') || '';
      out.plant.push(t(E, 'dc.wh.un.chAfter', { t: whT(E, trip.t), n: whT(E, now), x: red.spare, r: run.length, l: whJoin(E, run), s: standby.length, m: whJoin(E, standby) || '0' }),
        t(E, why ? 'dc.wh.un.chFault' : 'dc.wh.un.chFault0', { a: trip.assets[0], r: why.charAt(0).toUpperCase() + why.slice(1) }));
    }

    out.clocks.push(E.t('dc.wh.un.clock') + ' ' + t(E, 'dc.wh.un.clock2', { x: lost ? t(E, 'dc.wh.un.clockX', { t: whT(E, Math.floor(lost.t / 60000) * 60000) }) : '' }));

    const past = [], reach = id => !S.asset || A.path.set.has(id) || A.chains.some(c => c.all.some(e => e.assets.includes(id)));
    (dc.work || []).forEach(w => {
      const from = whShift(E, w.startedAgo);
      if(!reach(w.asset)) return;
      if(lost && A.from < from && A.from <= lost.t && A.to >= lost.t) past.push(t(E, 'dc.wh.un.hallBoth', { h: hallName(E, w.hall), t: whT(E, lost.t), a: w.asset, w: whT(E, from) }));
      else if(A.to >= from) past.push(t(E, 'dc.wh.un.hallOne', { h: hallName(E, w.hall), f: (dc.halls.find(h => h.id === w.hall) || {}).feeds, w: whT(E, from), a: w.asset }));
    });
    whAlarms(E).filter(a => a.kind === 'tripped' && dep.cooling.chillers.includes(a.asset)).forEach(a => {
      const at = raisedMs(a);
      if(A.from < at && A.to >= at && (reach(a.asset) || doms.cool)) past.push(t(E, 'dc.wh.un.chBefore', { a: a.asset, t: whT(E, at) }));
    });
    if(past.length) out.past.push(t(E, 'dc.wh.un.past', { l: whJoin(E, past) }));
    return Object.keys(out).filter(k => out[k].length).map(k => ({ k, items: out[k] }));
  }
  /* a long line is split at its sentences and clauses */
  const whClauses = text => text.length <= 150 ? [text] : text.split(/(?<=[;.؛])\s+(?=[A-Z\u0600-\u06FF(])/);
  const whUnknownTab = (E, A) => `<div class="dcWhUn">${whUnknown(E, A).map(g => whFold(E, 'g_' + g.k, `${esc(E.t('dc.wh.ung.' + g.k))} <span class="dcTgDim">${g.items.length}</span>`,
    `<ul class="dcWhSt">${[].concat(...g.items.map(whClauses)).map(x => `<li>${whMarkIds(x)}</li>`).join('')}</ul>`)).join('')}</div>`;

  /* ---- the Same path tab ---- */
  /* the state now of what is on the path: reduced redundancy and open work. Not a forecast */
  function whSame(E, A){
    const S = whState, dc = E.data.dataCentre, dep = dc.depends, co = dep.cooling, now = E.nowMs(), doms = whDoms(E);
    const links = whLinks(E), on = new Set();
    if(!S.asset) links.forEach(l => { on.add(l.from); on.add(l.to); });
    else {
      const own = hallOf(E, S.asset);
      if(doms.cool && !doms.power){ co.chillers.forEach(c => on.add(c)); (own ? [own] : co.halls).forEach(h => on.add('hall:' + h)); }
      else if(own && assetOf(E, S.asset).sys === 'it'){ on.add('hall:' + own); whReach(links, 'hall:' + own, true).forEach(n => on.add(n)); }
      else if(!doms.cool){ [S.asset].concat([...whReach(links, S.asset)], [...whReach(links, S.asset, true)]).forEach(n => on.add(n)); }
    }
    const open = (E.data.alarms || []).filter(a => !C().alarmReturned(a) && !C().alarmShelved(a));
    const orders = whOrders(E), out = [];
    const onWork = ids => orders.filter(o => ids.includes(o.asset)).map(o => t(E, 'dc.wh.pt.wo', { w: o.id, a: o.asset }));
    const spare = id => ((dc.redundancy || []).find(r => r.id === id) || { spare: 0 }).spare;
    if(co.chillers.some(c => on.has(c))){
      const own = open.filter(a => co.chillers.includes(a.asset)).sort(byRaised), tripped = own.filter(a => a.kind === 'tripped');
      const said = tripped.concat(own.filter(a => a.kind !== 'tripped')).map(a => t(E, a.kind === 'tripped' ? 'dc.wh.st.trip' : 'dc.wh.st.al', { a: a.asset, t: whT(E, raisedMs(a)) }));
      out.push(t(E, 'dc.wh.pt.ch', { a: co.chillers.length - tripped.length, n: co.chillers.length, x: spare('chillers'), t: whT(E, Math.floor(now / 60000) * 60000), d: whJoin(E, said.concat(onWork(co.chillers))) }));
    }
    const rt = A.all.find(e => e.step === 'retransfer');
    if(rt && rt.t <= now && dc.power.nodes.some(n => (n.type === 'util' || n.type === 'ats') && on.has(n.id)))
      out.push(t(E, 'dc.wh.pt.ats', { l: whAnd(E, rt.assets.slice().sort((a, b) => (dep.inferred[a] ? 1 : 0) - (dep.inferred[b] ? 1 : 0) || a.localeCompare(b)).map(a => whGuess(E, a))), t: whT(E, Math.floor(rt.t / 60000) * 60000) }));
    const gens = dc.power.gens;
    if(gens && on.has(gens.id)){ const work = onWork(gens.units.map(u => u.id)); out.push([t(E, 'dc.wh.pt.gens', { a: gens.ready, n: gens.total, x: gens.spare })].concat(work.length ? [whJoin(E, work)] : []).join(E.lang === 'ar' ? '؛ ' : '; ')); }
    dc.power.nodes.filter(n => n.type === 'ups' && on.has(n.id)).forEach(n => {
      const work = onWork([n.id]), strings = n.strings;
      if((strings && strings[0] < strings[1]) || work.length)
        out.push([strings ? t(E, 'dc.wh.pt.ups', { u: n.id, s: strings[0], n: strings[1], m: n.batteryMin }) : n.id].concat(work.length ? [whJoin(E, work)] : []).join(E.lang === 'ar' ? '؛ ' : '; '));
    });
    (dc.work || []).forEach(w => { if(on.has(w.asset) && whShift(E, w.startedAgo) <= now && whShift(E, -w.endsIn) > now) out.push(t(E, 'dc.wh.pt.win', { a: w.asset, t: whT(E, whShift(E, -w.endsIn)), w: w.wo })); });
    const unit = new Set(dc.power.nodes.map(n => n.id));
    dc.halls.filter(h => on.has('hall:' + h.id)).forEach(h => {
      const here = id => hallOf(E, id) === h.id && !unit.has(id), own = open.filter(a => here(a.asset));
      const bits = doms.power ? [t(E, h.feeds.length > 1 ? 'dc.wh.pt.feeds2' : 'dc.wh.pt.feeds1', { f: h.feeds })] : [];
      const thermal = own.filter(a => a.inletHist || a.fam === 'cool');
      if(thermal.length) bits.push(E.t('dc.wh.pt.cool0'));
      const said = doms.cool && doms.power ? own : doms.cool ? thermal : own.filter(a => !a.inletHist && a.fam !== 'cool' && a.kind !== 'stale');
      if(said.length) bits.push(t(E, 'dc.wh.st.al', { a: said.length === 1 ? said[0].asset : t(E, 'dc.wh.pt.alarms', { n: said.length }), t: whT(E, Math.min(...said.map(raisedMs))) }));
      bits.push(...orders.filter(o => here(o.asset)).map(o => t(E, 'dc.wh.pt.wo', { w: o.id, a: o.asset })));
      if(bits.length) out.push(t(E, 'dc.wh.pt.room', { h: hallName(E, h.id), f: whJoin(E, bits) }));
    });
    return out;
  }
  function whSameTab(E, A){
    const now = whT(E, Math.floor(E.nowMs() / 60000) * 60000), list = whSame(E, A);
    return `<h4 class="dcWhH4">${esc(t(E, whState.asset ? 'dc.wh.sp.head' : 'dc.wh.sp.headSite', { t: now }))}</h4>${list.length ? `<ul class="dcWhPt">${list.map(x => `<li>${whMarkIds(x)}</li>`).join('')}</ul>`
      : `<p>${esc(t(E, 'dc.wh.sp.none', { t: now, l: whJoin(E, E.data.dataCentre.records.sources) }))}</p>`}`;
  }

  /* what was already standing when the window ended and is not one of its lines */
  function whStanding(E, A){
    const dc = E.data.dataCentre, out = [], shown = new Set([].concat(...A.lines.concat(A.off).map(l => l.ev.map(e => e.id))));
    const mark = ids => A.path ? ids.some(x => A.path.set.has(x)) : null;
    const push = (text, ids, human) => out.push({ text, on: mark(ids), human });
    (dc.work || []).forEach(w => { const from = whShift(E, w.startedAgo);
      if(from <= A.to) push(t(E, 'dc.wh.st.win', { a: w.asset, f: whT(E, from), t: whT(E, whShift(E, -w.endsIn)), w: w.wo, h: hallName(E, w.hall) }), [w.asset]); });
    const open = whAlarms(E).filter(a => !C().alarmReturned(a) && raisedMs(a) <= A.to && (a.kind === 'stale' || !shown.has('r-' + a.id)));
    const rows = {};
    open.forEach(a => {
      const at = rackOf(E, a.asset);
      if(a.causedBy && at){ (rows[at.hall + '|' + at.row] = rows[at.hall + '|' + at.row] || []).push(a); return; }
      const v = { a: a.asset, t: whT(E, raisedMs(a)) };
      if(a.kind === 'stale') push(t(E, 'dc.wh.st.stale', { a: a.asset, t: whT(E, msOf(a.silentSince) || raisedMs(a)) }), [a.asset]);
      else if(C().alarmShelved(a)) push(t(E, 'dc.wh.st.shelf', Object.assign(v, { u: whT(E, a.shelved.until) })), [a.asset]);
      else if(a.kind === 'tripped') push(t(E, 'dc.wh.st.trip', v), [a.asset]);
      else if(a.kind === 'degraded') push(t(E, 'dc.wh.st.deg', Object.assign(v, { x: word(E, a, 'short') || whAlarmName(E, a) })), [a.asset]);
      else push(t(E, 'dc.wh.st.al', v), [a.asset]);
    });
    Object.keys(rows).forEach(k => { const list = rows[k].sort(byRaised), [hall, row] = k.split('|');
      push(t(E, 'dc.wh.st.row', { r: t(E, 'dc.wh.sx.row', { r: row, h: hallName(E, hall) }), n: list.length, f: whT(E, raisedMs(list[0])), t: whT(E, raisedMs(list[list.length - 1])) }), list.map(a => a.asset)); });
    whOrders(E).filter(o => o.at < A.from).forEach(o => push(t(E, 'dc.wh.st.wo', { w: o.id, a: o.asset, t: whT(E, o.at) }), [o.asset], true));
    return out;
  }

  /* the summary and its three figures, from all the records of the story, not only those inside the window */
  function whStory(E, A){
    const S = whState, dc = E.data.dataCentre, root = A.path && A.path.root;
    const trip = root ? whAlarms(E).find(a => a.asset === root && a.kind === 'tripped') : null;
    const ladder = A.all.filter(e => e.step);
    const sep = E.lang === 'ar' ? '؛ ' : '; ', comma = E.lang === 'ar' ? '، ' : ', ';
    if(trip){
      const kids = whAlarms(E).filter(a => a.causedBy === root), racks = kids.filter(a => rackOf(E, a.asset)).sort(byRaised);
      const crossed = A.all.filter(e => e.kind === 'cross' && racks.some(a => a.asset === e.assets[0]));
      const air = kids.find(a => !rackOf(E, a.asset)), limit = dc.band.recommendedC[1];
      const wo = trip.wo && trip.wo.openedAt ? t(E, 'dc.wh.sx.wo', { w: trip.wo.id, t: whT(E, msOf(trip.wo.openedAt)) }) : '';
      const extra = [trip.ack ? t(E, 'dc.wh.sx.ack', { t: whT(E, whAckMs(trip.ack)) }) : '', wo].filter(Boolean).join(comma);
      const parts = [t(E, 'dc.wh.sx.trip', { a: root, t: whT(E, raisedMs(trip)) }) + (extra ? ' (' + extra + ')' : '')];
      const at = racks.length ? rackOf(E, racks[0].asset) : null;
      if(crossed.length && at) parts.push(t(E, crossed.length === 1 ? 'dc.wh.sx.cross1' : 'dc.wh.sx.cross', { n: crossed.length, r: t(E, 'dc.wh.sx.row', { r: at.row, h: hallName(E, at.hall) }), l: limit, f: whT(E, crossed[0].t), t: whT(E, crossed[crossed.length - 1].t) }));
      if(racks.length) parts.push(t(E, racks.length === 1 ? 'dc.wh.sx.rkAl1' : 'dc.wh.sx.rkAl', { f: whT(E, raisedMs(racks[0])), t: whT(E, raisedMs(racks[racks.length - 1])) }));
      if(air) parts.push(t(E, 'dc.wh.sx.sa', { a: air.asset, t: whT(E, raisedMs(air)) }));
      return { text: parts.join(sep) + '.', figures: [[E.t('dc.wh.fig.trip'), whT(E, raisedMs(trip))], [t(E, 'dc.wh.fig.first', { l: limit }), crossed.length ? whT(E, crossed[0].t) : '·'], [t(E, 'dc.wh.fig.n', { l: limit }), String(crossed.length)]] };
    }
    const by = key => ladder.find(e => e.step === key);
    if((!S.asset || A.path.ladder) && by('lost') && by('utilBack') && by('transfer') && by('retransfer') && by('stopped') && by('upsMains')){
      const lost = by('lost').t, back = by('utilBack').t - lost, batt = by('upsMains').t - lost, tf = by('transfer').t, rt = by('retransfer').t;
      const text = [t(E, 'dc.wh.sx.lost', { t: whT(E, lost), d: whDur(E, back) }), t(E, 'dc.wh.sx.batt', { d: whDur(E, batt) }),
        t(E, 'dc.wh.sx.gens', { f: whT(E, tf), t: whT(E, rt) }), t(E, 'dc.wh.sx.back', { r: whT(E, rt), s: whT(E, by('stopped').t) })].join(sep) + '.';
      return { text, figures: [[E.t('dc.wh.fig.util'), whDur(E, back)], [E.t('dc.wh.fig.batt'), whDur(E, batt)], [E.t('dc.wh.fig.gen'), whDur(E, rt - tf)]] };
    }
    const n = A.lines.length;
    const figures = [[E.t(n === 1 ? 'dc.wh.fig.ev1' : 'dc.wh.fig.ev'), String(n)], [E.t('dc.wh.fig.ch'), String(A.chains.length)], [E.t('dc.wh.fig.st'), String(A.standing.length)]];
    const old = whAlarms(E).find(a => a.asset === S.asset && !C().alarmReturned(a));
    if(old && raisedMs(old) < E.nowMs() - DAY_MS)
      return { text: t(E, 'dc.wh.sx.old', { a: old.asset, t: whT(E, raisedMs(old)), k: old.ack ? t(E, 'dc.wh.sx.oldAck', { t: whT(E, whAckMs(old.ack)) }) : '' }), figures };
    if(!n) return { text: t(E, 'dc.wh.noEvents', { f: whT(E, A.from), t: whT(E, A.to), l: dc.records.sources.join(comma) }), figures };
    const first = A.lines[0], e = first.ev[0];
    return { text: t(E, n === 1 ? 'dc.wh.sx.first1' : 'dc.wh.sx.first', { n, f: whT(E, A.from), t: whT(E, A.to), l: whSources(E, A), e: whText(E, first), a: first.assets[0], at: whT(E, e.t) }), figures };
  }
  const whSources = (E, A) => [...new Set([].concat(...A.lines.map(l => l.ev.map(e => e.src))))].join(E.lang === 'ar' ? '، ' : ', ');
  function whText(E, line){
    const e = line.ev[0];
    if(e.kind === 'cross' && line.ev.length > 1){
      const v = line.ev.map(x => x.value), a = Math.min(...v).toFixed(1), b = Math.max(...v).toFixed(1);
      if(a !== b) return t(E, 'dc.wh.ev.crossR', { l: e.limit, v: a, w: b });
    }
    return t(E, 'dc.wh.ev.' + e.key, e.vars);
  }

  /* identifiers keep their own order inside the sentence */
  const whMarkIds = text => esc(text).replace(/[A-Z]+(?:-[A-Z0-9]+)+/g, m => `<bdi class="dcWhId" dir="ltr">${m}</bdi>`);
  function whRow(E, A, line, before, after){
    const e = line.ev[0], ids = line.assets, rec = E.data.dataCentre.records;
    const tags = ids.length > 2 ? ids[0] + '+' + (ids.length - 1) : ids.join(', ');
    const src = [e.src + ' · ' + t(E, 'dc.wh.qs.' + e.q, { n: rec.timeS[e.q] }), e.human ? E.t('dc.wh.person') : '', line.ev.some(x => x.plus) ? E.t('dc.wh.plusAlarm') : '',
      A.anchor && line.ev.includes(A.anchor) ? E.t('dc.wh.anchor') : ''].filter(Boolean).join(' · ');
    const tip = [E.t('dc.wh.kind.' + e.kind), t(E, 'dc.wh.q.' + e.q, { n: rec.timeS[e.q] }), ids.length > 2 ? ids.join(', ') : ''].filter(Boolean).join(' · ');
    const pair = before || after;
    const mark = !pair ? '' : `<span class="dcWhBr" data-top="${before ? 1 : 0}" data-bot="${after ? 1 : 0}"${before ? ` title="${esc(before.same ? E.t('dc.wh.legSame') : t(E, 'dc.wh.brClose', { g: whDur(E, before.gap), u: whDur(E, before.u) }))}"` : ''}>${before ? `<b>${before.same ? '=' : '≈'}</b>` : ''}</span>`;
    return `<li class="dcWhLn" data-id="${esc(e.id)}"${whState.mark === e.id ? ' data-mark="1"' : ''}>${mark}<button type="button" data-act="dcWhRow" data-v="${esc(e.id)}" data-asset="${esc(ids[0])}" title="${esc(tip)}">
      <span class="dcWhTm">${esc(e.q === 'ser' && window.EKO_DC_SER ? window.EKO_DC_SER.tms(E, e.t) : whT(E, e.t))}</span><svg class="dcWhKi" data-k="${e.human ? 'person' : e.kind}" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="${WH_KIND[e.human && !e.wo ? 'ack' : e.kind] || WH_KIND.state}"/></svg>
      <span class="dcWhTx">${whMarkIds(whText(E, line))} <bdi class="dcWhTag" dir="ltr">${esc(tags)}</bdi></span><span class="dcWhSrc">${esc(src)}</span></button></li>`;
  }
  function whList(E, A, lines){
    return `<ol class="dcWhTl">${lines.map((l, i) => whRow(E, A, l, i ? whPair(lines[i - 1], l) : null, i + 1 < lines.length ? whPair(l, lines[i + 1]) : null)).join('')}</ol>`;
  }
  function whTimeline(E, A){
    const S = whState, pairs = [];
    [A.lines, S.off ? A.off : []].forEach(list => list.forEach((l, i) => { const p = i ? whPair(list[i - 1], l) : null; if(p) pairs.push(p); }));
    const legend = [pairs.some(p => !p.same) ? `<span title="${esc(E.t('dc.wh.legCloseTip'))}"><b aria-hidden="true">≈</b> ${esc(E.t('dc.wh.legClose'))}</span>` : '',
      pairs.some(p => p.same) ? `<span><b aria-hidden="true">=</b> ${esc(E.t('dc.wh.legSame'))}</span>` : ''].filter(Boolean).join(' · ');
    const shown = S.all ? A.lines : A.lines.slice(0, 10);
    const body = A.lines.length ? whList(E, A, shown)
      : `<p class="dcWhQuiet">${esc(S.asset ? t(E, 'dc.wh.noOnPath', { a: S.asset }) : t(E, 'dc.wh.noEvents', { f: whT(E, A.from), t: whT(E, A.to), l: E.data.dataCentre.records.sources.join(', ') }))}</p>`;
    const more = A.lines.length > 10 ? `<button type="button" class="btnG btnSm dcWhMore" data-act="dcWhFold" data-v="all">${esc(S.all ? E.t('dc.wh.showFew') : t(E, 'dc.wh.showAll', { n: A.lines.length }))}</button>` : '';
    const fold = (key, text, inner) => whFold(E, key, text, inner);
    const off = A.off.length ? fold('off', esc(A.off.length === 1 ? E.t('dc.wh.off1') : t(E, 'dc.wh.offN', { n: A.off.length })), whList(E, A, A.off)) : '';
    const standing = A.standing.length ? fold('stand', `${esc(E.t('dc.wh.stand'))} <span class="dcTgDim">${A.standing.length}</span>`,
      `<ul class="dcWhSt">${A.standing.map(s => `<li${s.on === false ? ' data-off="1"' : ''}>${whMarkIds(s.text)}${s.human ? ' · ' + esc(E.t('dc.wh.person')) : ''}${s.on == null ? '' : ' · <i>' + esc(E.t(s.on ? 'dc.wh.onPath' : 'dc.wh.notPath')) + '</i>'}</li>`).join('')}</ul>`) : '';
    const serN = window.EKO_DC_SER && !S.asset && !S.win ? window.EKO_DC_SER.note(E) : '';
    return `${serN}${legend ? `<p class="dcWhLeg">${legend}</p>` : ''}${body}${more}${off}${standing}`;
  }

  /* opened from the Power events ladder, the events are already on the page */
  const whDup = E => !!whState && whState.from === 'events' && !whState.asset && E.state.pageId === 'dc-power' && E.state.dcPcTab === 'events';
  function whHtml(E){
    const S = whState, A = whAnswer(E), dc = E.data.dataCentre, story = whStory(E, A), dup = whDup(E);
    const q = S.win ? E.t('dc.wh.qW') : S.asset ? t(E, 'dc.wh.qA', { x: S.asset }) : t(E, 'dc.wh.qA', { x: whT(E, Math.floor((A.all.find(e => e.step) || { t: E.nowMs() }).t / 60000) * 60000) });
    const act = (a, key) => `<button type="button" class="btnG btnSm" data-act="${a}">${esc(E.t(key))}</button>`;
    const n = A.lines.length;
    const counts = [t(E, n === 1 ? 'dc.wh.cnt1' : 'dc.wh.cnt', { n, f: whT(E, A.from), t: whT(E, A.to), l: whSources(E, A) || dc.records.sources.join(', ') }),
      A.brackets ? (A.brackets === 1 ? E.t('dc.wh.cntBr1') : t(E, 'dc.wh.cntBr', { n: A.brackets })) : '', A.chains.length > 1 ? t(E, 'dc.wh.cntChN', { n: A.chains.length }) : E.t(A.chains.length ? 'dc.wh.cntCh' : 'dc.wh.cntCh0')].filter(Boolean).join(' · ');
    const winBtn = (v, key, tip, can) => `<button type="button" class="btnG btnSm" data-act="dcWhWin" data-v="${v}"${tip ? ` title="${esc(E.t(tip))}"` : ''}${can ? '' : ' disabled'}>${esc(E.t(key))}</button>`;
    const tabs = dup ? ['ch', 'un', 'sp'] : ['tl', 'ch', 'un', 'sp'], cur = tabs.includes(S.tab) ? S.tab : tabs[0];
    const tab = key => `<button type="button" role="tab" aria-selected="${key === cur}" data-act="dcWhTab" data-v="${key}">${esc(E.t('dc.wh.tab.' + key))}</button>`;
    const pane = { tl: whTimeline, ch: whChainTab, un: whUnknownTab, sp: whSameTab }[cur];
    const power = !S.asset || (A.path.ladder && !A.path.root);
    return `<div class="dcWhH"><span class="alcardt">${whIcon} ${esc(E.t('dc.inv.what'))}</span><span class="dcGrow"></span>
        <button type="button" class="dcWhX" data-act="dcWhClose" aria-label="${esc(E.t('dc.wh.close'))}" title="${esc(E.t('dc.wh.close'))}"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
        <div class="dcWhActs">${power && !S.asset && !S.win && window.EKO_DC_SER ? window.EKO_DC_SER.sw(E) : ''}${power ? act('dcWhReplay', 'dc.wh.replay') : act('dcWhTrends', 'dc.wh.trends')}${act('dcWhCsv', 'dc.wh.csv')}${act('dcWhPrint', 'dc.wh.print')}</div></div>
      <div class="dcWhB">
        <p class="dcWhQ"><span class="dcTgDim">${esc(E.t('dc.wh.q'))}</span> <b>${whMarkIds(q)}</b></p>
        <section aria-label="${esc(E.t('dc.wh.sum'))}"><p class="dcWhStory">${whMarkIds(story.text)}</p>
          <div class="dcWhFigs">${story.figures.map(f => `<div class="dcWhFig"><span class="dcTgDim">${esc(f[0])}</span><b>${esc(f[1])}</b></div>`).join('')}</div>
          <p class="dcWhCnt">${esc(counts)}</p></section>
        <div class="dcWhWin"><p title="${esc(A.rule)}"><b>${esc(t(E, 'dc.wh.win', { f: whT(E, A.from), t: whT(E, A.to) }))}</b> <span class="dcTgDim">· ${esc(dc.records.sources.join(', '))}</span></p>
          <span class="dcWhWb">${winBtn(-1, 'dc.wh.less', 'dc.wh.lessTip', A.shrink)}${winBtn(1, 'dc.wh.more', 'dc.wh.moreTip', true)}${S.adj ? winBtn(0, 'dc.wh.default', '', true) : ''}</span></div>
        ${dup ? `<p class="dcWhDup">${esc(E.t('dc.wh.dup'))}</p>` : ''}
        <div class="pftabs dcWhTabs" role="tablist">${tabs.map(tab).join('')}</div>
        <div role="tabpanel" data-tab="${cur}">${pane(E, A)}</div>
        <p class="dcWhBy">${esc(E.t('dc.wh.by'))}</p></div>`;
  }


  /* ---- the actions of the panel: Replay this window, Open trends, Export CSV, Printable page ---- */
  /* local time with its offset, as the screen shows it ("2026-11-05T09:22:00+04:00"); a recorder stamp keeps its milliseconds */
  function whIsoLocal(ms, withMs){
    const d = new Date(ms), o = -d.getTimezoneOffset(), a = Math.abs(o), p = (v, n) => String(v).padStart(n || 2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
      + (withMs ? '.' + p(d.getMilliseconds(), 3) : '') + (o >= 0 ? '+' : '-') + p(Math.floor(a / 60)) + ':' + p(a % 60);
  }
  /* every record of the answer, the window, the brackets, the chains, what is not known and the path now, in English columns */
  function whCsv(E, A){
    const q = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"', rec = E.data.dataCentre.records;
    const en = (key, vars) => fill(I.en[key] || key, vars || {}), rows = [en('dc.wh.csvHead')], row = list => rows.push(list.map(q).join(','));
    A.inside.forEach(e => row([e.id, whIsoLocal(e.t, e.q === 'ser'), whText(E, { ev: [e] }), e.assets.join(' '), e.src, e.kind, en('dc.wh.q.' + e.q, { n: rec.timeS[e.q] }), e.u,
      e.human ? 'yes' : 'no', A.onPath(e) ? 'yes' : 'no', e.value != null ? e.value : '', e.limit != null ? e.limit : '']));
    rows.push('');
    row(['window', whIsoLocal(A.from), whIsoLocal(A.to)]);
    A.lines.forEach((l, i) => { const p = i ? whPair(A.lines[i - 1], l) : null;
      if(p) row([p.same ? 'same second (1 s device clocks)' : 'too close to order', A.lines[i - 1].ev[0].id, l.ev[0].id, p.same ? '' : Math.round(p.gap / 1000) + ' s', p.same ? '' : Math.round(p.u / 1000) + ' s']); });
    A.chains.forEach(c => row(['possible chain', c.head.id, c.level, c.ordered + ' ordered, ' + c.same2 + ' same second, ' + c.close + ' too close, ' + c.missing + ' no event',
      c.assumed + ' of ' + c.links.length + ' links assumed', c.all.map(e => e.id).join(' ')]));
    A.ruled.forEach(r => row(['chain not shown', r.head.id, 'ruled out by ' + r.early.id]));
    if(!A.chains.length) row(['possible chain', A.noChain || '']);
    whUnknown(E, A).forEach(g => row(['not known', g.k, g.items.join(' | ')]));
    whSame(E, A).forEach(x => row(['same path', x]));
    A.standing.forEach(s => row(['standing', s.text]));
    row(['sources', rec.sources.join(' ')]);
    return rows.join('\r\n');
  }
  /* the answer as one printable page: every part open, no buttons */
  function whPrintHtml(E, A){
    const keep = whState, open = { all: true, off: true, stand: true };
    for(let i = 0; i < 6; i++) open['links' + i] = true;
    ['conn', 'assumed', 'timing', 'plant', 'clocks', 'past'].forEach(k => { open['g_' + k] = true; });
    whState = Object.assign({}, keep, open);
    try {
      const H = x => `<h2>${esc(E.t('dc.wh.tab.' + x))}</h2>`, story = whStory(E, A), dup = false;
      const q = keep.win ? E.t('dc.wh.qW') : keep.asset ? t(E, 'dc.wh.qA', { x: keep.asset }) : t(E, 'dc.wh.qA', { x: whT(E, Math.floor((A.all.find(e => e.step) || { t: E.nowMs() }).t / 60000) * 60000) });
      const body = `<h1>${esc(E.t('dc.wh.printTitle'))}</h1>
        <p><span class="dcWhPrDim">${esc(E.t('dc.wh.q'))}</span> <b>${whMarkIds(q)}</b></p>
        <p>${whMarkIds(story.text)}</p><ul class="dcWhPrFig">${story.figures.map(f => `<li><span class="dcWhPrDim">${esc(f[0])}</span> <b>${esc(f[1])}</b></li>`).join('')}</ul>
        <p class="dcWhPrDim">${esc(t(E, 'dc.wh.win', { f: whT(E, A.from), t: whT(E, A.to) }))} · ${esc(E.data.dataCentre.records.sources.join(', '))}</p>
        ${H('tl')}${whTimeline(E, A)}${H('ch')}${whChainTab(E, A)}${H('un')}${whUnknownTab(E, A)}${H('sp')}${whSameTab(E, A)}
        <p class="dcWhPrDim">${esc(E.t('dc.wh.by'))}</p>`;
      return `<style>.dcWhPrint{font:13px/1.45 system-ui,sans-serif;color:#111}.dcWhPrint h1{font-size:20px;margin:0 0 10px}.dcWhPrint h2{font-size:15px;margin:18px 0 6px;border-bottom:1px solid #bbb}.dcWhPrint ol,.dcWhPrint ul{margin:4px 0;padding-inline-start:20px}.dcWhPrint li{margin:2px 0;break-inside:avoid}.dcWhPrint .dcWhPrDim,.dcWhPrint .dcTgDim{color:#555}.dcWhPrint .dcWhPrFig{display:flex;gap:18px;list-style:none;padding:0}.dcWhPrint .dcWhTm,.dcWhPrint bdi{font-family:ui-monospace,Consolas,monospace}.dcWhPrint .dcWhSrc{display:block;color:#555;font-size:12px}</style>
        <div class="dcWhPrint" dir="${E.lang === 'ar' ? 'rtl' : 'ltr'}">${body.replace(/<button[^>]*>/g, '<span>').replace(/<\/button>/g, '</span>')}</div>`;
    } finally { whState = keep; }
  }
  function whDownload(text, name, type){
    const blob = new Blob(['﻿' + text], { type }), RX = window.EKO_RX;
    if(RX && RX.download) RX.download(blob, name);
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  }
  /* Replay this window: the replay of the power event, on Power events, with Back to answer to return */
  function whReplay(E){
    if(!whState || !subOn('power') || !window.EKO_PLUGIN_ACTS.dcRpStart) return;
    const body = document.querySelector('.dcWh .dcWhB'), kept = Object.assign({}, whState, { mark: null, top: body ? body.scrollTop : 0, home: whState.page });
    whState = null;
    E.state.dcPcTab = 'events'; E.state.dcEvShut = false;
    if(E.state.pageId !== 'dc-power') E.go('dc-power', 'datacentre', 'power'); else E.set({});
    whRet = Object.assign(kept, { page: E.state.pageId });
    window.EKO_PLUGIN_ACTS.dcRpStart({ dataset: { v: 'chain' } });
    whPaint(E);
  }
  /* Open trends: the equipment record of the first unit of the answer */
  function whTrends(E){
    if(!whState) return;
    const A = whAnswer(E), line = A.lines[0], id = whState.asset || (line && line.assets[0]);
    if(!id) return;
    whLeave(E, line ? line.ev[0].id : null, id);
  }

  const whHost = () => window.DASHBOARD_ROOT || document.querySelector('.dashboard-native-container') || document.body;
  function whEl(cls, make){
    let el = document.querySelector('.' + cls);
    if(!make){ if(el) el.remove(); return null; }
    if(!el){ el = document.createElement(cls === 'dcWh' ? 'aside' : 'div'); el.className = cls; whHost().appendChild(el); }
    return el;
  }
  /* after each render of the dashboard: the panel, the Back to answer chip and the ladder's marked rows */
  function whPaint(E){
    if(!window.document || !window.document.querySelector) return;
    if(whState && (!E.data.dataCentre || whState.page !== E.state.pageId)) whState = null;
    if(whRet && (!E.data.dataCentre || whRet.page !== E.state.pageId)) whRet = null;
    const bar = document.getElementById('topbar'), top = bar && bar.getBoundingClientRect ? Math.round(bar.getBoundingClientRect().bottom) + 8 : 60;
    const p = whEl('dcWh', !!whState);
    if(p){
      p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', E.t('dc.inv.what')); p.dir = E.lang === 'ar' ? 'rtl' : 'ltr';
      p.style.insetBlockStart = top + 'px';
      if(whDup(E)) p.dataset.narrow = '1'; else delete p.dataset.narrow;
      const html = whHtml(E);
      if(p.dcHtml !== html){
        const body = p.querySelector('.dcWhB'), at = body ? body.scrollTop : 0;
        const held = p.contains(document.activeElement) ? document.activeElement : null, key = held && held.dataset ? [held.dataset.act, held.dataset.v] : null;
        p.innerHTML = html; p.dcHtml = html;
        const next = p.querySelector('.dcWhB'); if(next) next.scrollTop = at;
        if(key && key[0]){ const b = p.querySelector(`[data-act="${key[0]}"]${key[1] != null ? `[data-v="${key[1]}"]` : ''}`); if(b) b.focus({ preventScroll: true }); }
      }
    }
    const chip = whEl('dcWhRet', !!whRet);
    if(chip){
      chip.dir = E.lang === 'ar' ? 'rtl' : 'ltr'; chip.style.insetBlockStart = top + 'px';
      const html = `<button type="button" class="dcWhBack" data-act="dcWhBack">${E.lang === 'ar' ? '›' : '‹'} ${esc(E.t('dc.wh.back'))}</button><button type="button" data-act="dcWhDrop" aria-label="${esc(E.t('dc.wh.backX'))}">×</button>`;
      if(chip.dcHtml !== html){ chip.innerHTML = html; chip.dcHtml = html; }
    }
    /* beside the ladder the page makes room, so the rows the answer speaks of stay in reach */
    document.querySelectorAll('.dcPower').forEach(page => { if(whState && whDup(E)) page.dataset.wh = '1'; else delete page.dataset.wh; });
    document.querySelectorAll('.dcLadder').forEach(table => { if(whState && !whState.asset) table.dataset.wh = '1'; else delete table.dataset.wh; });
  }
  function whOpen(E, asset, from, win){
    whRet = null;
    whState = { asset: asset || null, from: from || null, win: win || null, tab: null, adj: 0, all: false, off: false, stand: false, mark: null, page: E.state.pageId };
    E.set({ dcAlMenu: null, assetSel: null });
    whPaint(E);
    const x = document.querySelector('.dcWh .dcWhX'); if(x) x.focus({ preventScroll: true });
  }
  const whRepaint = E => { E.set({}); whPaint(E); };
  /* a record's own place: the equipment card, or for a step of the power event the ladder. The answer is kept */
  function whLeave(E, id, asset){
    const e = whStore(E).find(x => x.id === id), body = document.querySelector('.dcWh .dcWhB');
    const kept = Object.assign({}, whState, { mark: id, top: body ? body.scrollTop : 0, home: whState.page });
    whState = null;
    if(e && e.step && subOn('power')){
      E.state.dcPcTab = 'events'; E.state.dcEvShut = false;
      if(E.state.pageId !== 'dc-power') E.go('dc-power', 'datacentre', 'power'); else E.set({});
    } else E.set({ assetSel: asset, apTab: e && e.wo ? 'activity' : 'alarms', apAlarmId: null });
    whRet = Object.assign(kept, { page: E.state.pageId });
    whPaint(E);
  }
  function whBack(E){
    const kept = whRet;
    if(!kept) return;
    whRet = null;
    if(window.EKO_DC_RP) window.EKO_DC_RP.halt(E);
    if(E.state.pageId !== kept.home){
      const to = kept.home === 'dc-pq' ? ['dc-pq', 'datacentre', 'pq'] : kept.home === 'dc-triage' ? triageRoute() : kept.home === 'dc-power' ? ['dc-power', 'datacentre', 'power'] : kept.home === 'dc-schem' ? ['dc-schem', 'datacentre', 'schem'] : null;
      if(to) E.go(to[0], to[1], to[2]);
    }
    whState = Object.assign({}, kept, { page: E.state.pageId });
    E.set({ assetSel: null });
    whPaint(E);
    const body = document.querySelector('.dcWh .dcWhB'); if(body) body.scrollTop = kept.top || 0;
    const row = document.querySelector('.dcWh .dcWhLn[data-mark="1"] button'); if(row) row.focus({ preventScroll: false });
  }
  /* an evidence line points at its row in the timeline, or beside the ladder at the ladder's own row */
  function whFind(E, id){
    if(!whState) return;
    if(whDup(E)){
      const step = (whStore(E).find(e => e.id === id) || {}).step, steps = (((E.data.dataCentre.power || {}).events || [])[0] || {}).steps || [];
      const row = document.querySelectorAll('.dcLadder tbody tr:not(.dcEvGrp)')[steps.findIndex(s => s.key === step)];
      if(!row) return;
      row.scrollIntoView({ block: 'center' }); row.classList.add('dcWhHit');
      setTimeout(() => row.classList.remove('dcWhHit'), 1600);
      return;
    }
    const A = whAnswer(E), has = l => l.ev.some(e => e.id === id);
    const at = A.lines.findIndex(has), line = at >= 0 ? A.lines[at] : A.off.find(has);
    if(!line) return;
    Object.assign(whState, { tab: 'tl', mark: line.ev[0].id }, at >= 10 ? { all: true } : null, at < 0 ? { off: true } : null);
    whRepaint(E);
    const row = document.querySelector('.dcWh .dcWhLn[data-mark="1"] button'); if(row) row.focus({ preventScroll: false });
  }
  const WH_ACTS = {
    dcWhTab: el => { if(!whState) return; whState.tab = el.dataset.v; whRepaint(window.EKO); },
    dcWhFind: el => whFind(window.EKO, el.dataset.v),
    dcWhOpen: el => whOpen(window.EKO, el.dataset.asset, el.dataset.from, el.dataset.wf ? [+el.dataset.wf, +el.dataset.wt] : null),
    dcWhClose: () => { whState = null; whPaint(window.EKO); },
    dcWhWin: el => { const v = +el.dataset.v; if(!whState) return; whState.adj = v === 0 ? 0 : whState.adj + v; whRepaint(window.EKO); },
    dcWhFold: el => { if(!whState) return; whState[el.dataset.v] = !whState[el.dataset.v]; whRepaint(window.EKO); },
    dcWhRow: el => whLeave(window.EKO, el.dataset.v, el.dataset.asset),
    dcWhBack: () => whBack(window.EKO),
    dcWhReplay: () => whReplay(window.EKO),
    dcWhTrends: () => whTrends(window.EKO),
    dcWhCsv: () => { const E = window.EKO; if(whState) whDownload(whCsv(E, whAnswer(E)), 'what-happened.csv', 'text/csv'); },
    dcWhPrint: () => { const E = window.EKO, RX = window.EKO_RX; if(whState && RX && RX.printHtml) RX.printHtml(E, { id: 'what-happened', lang: E.lang, title: E.t('dc.wh.printTitle'), html: whPrintHtml(E, whAnswer(E)) }); },
    dcWhDrop: () => { whRet = null; whPaint(window.EKO); }
  };
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, WH_ACTS);
  /* the side panel of a piece of equipment carries two more ways on, as the demo's does: into the Schematic, and into a Power chain
     what if that names the item. The panel is the host's, so the row is put in after each draw and only when the item has them. */
  const SIDE_WI = /^(UPS-|PDU-|ATS-|UTIL-|GEN-)/;
  function sidePlace(E){
    if(typeof document === 'undefined' || !document.querySelector) return;
    const old = document.querySelector('#assetpanel .dcApX'), head = document.querySelector('#assetpanel .aphead'), id = E.state && E.state.assetSel;
    const SC = window.EKO_DC_SC, WI = window.EKO_DC_WI;
    const schem = !!(id && subOn('schem') && SC && SC.drawn && SC.drawn(E, id) && E.state.pageId !== 'dc-schem');
    const wi = !!(id && subOn('power') && SIDE_WI.test(id) && WI && WI.known && WI.known(E, id));
    const key = head && (schem || wi) ? [id, E.lang, schem, wi].join('|') : '';
    if(old && old.dataset.key === key && old.previousElementSibling === head) return;
    if(old) old.remove();
    if(!key) return;
    const row = document.createElement('div');
    row.className = 'dcApX'; row.dataset.key = key;
    row.innerHTML = (schem ? `<button type="button" class="btnG btnSm" data-act="dcApSchem" data-v="${esc(id)}">${esc(E.t('dc.nd.schem'))}</button>` : '')
      + (wi ? `<button type="button" class="btnG btnSm" data-act="dcApWi" data-v="${esc(id)}">${esc(t(E, 'dc.pc.wiLost', { id }))}</button>` : '');
    head.insertAdjacentElement('afterend', row);
  }
  Object.assign(window.EKO_PLUGIN_ACTS, {
    dcApSchem: el => window.EKO_PLUGIN_ACTS.dcScOpen(el),
    dcApWi: el => { const E = window.EKO; E.set({ assetSel: null, apAlarmId: null }); E.go('dc-power', 'datacentre', 'power'); window.EKO_PLUGIN_ACTS.dcWi({ dataset: { v: el.dataset.v } }); }
  });
  window.EKO_PLUGIN_AFTER = E => { whPaint(E); gnPlace(); sidePlace(E); };
  if(window.EKO_DASHBOARD_LIFETIME) window.EKO_DASHBOARD_LIFETIME.addEventListener('abort', () => {
    delete window.EKO_PLUGIN_AFTER; whState = whRet = null;
    if(window.document && window.document.querySelector){ whEl('dcWh', false); whEl('dcWhRet', false); } }, { once: true });
  if(window.document && window.document.addEventListener){
    window.document.addEventListener('keydown', ev => { const E = window.EKO;
      if(ev.key !== 'Escape' || !E || ev.defaultPrevented) return;
      if(whState){ ev.preventDefault(); ev.stopPropagation(); whState = null; whPaint(E); }
      else if(whRet){ ev.preventDefault(); ev.stopPropagation(); whBack(E); }
    }, { capture: true, signal: window.EKO_DASHBOARD_LIFETIME || undefined });
  }

  /* ----------------------------------------------------------- investigation */
  /* the rack alarm an alarm can be investigated through: itself on a rack, else the warmest rack alarm raised after it */
  function invTarget(E, a){
    if(!E.data.dataCentre || a.shelved) return null;
    if(rackOf(E, a.asset)) return a;
    return active(E).filter(k => k.causedBy === a.asset && rackOf(E, k.asset))
      .sort((p, q) => rackOf(E, q.asset).rack.inletC - rackOf(E, p.asset).rack.inletC)[0] || null;
  }
  const invBtn = (E, a, cls) => `<button type="button" class="${cls} btnSm" data-act="dcInvGo" data-v="${esc(a.id)}" title="${esc(E.t('dc.inv.goTip'))}">${esc(E.t('dc.inv.go'))}</button>`;
  /* the alarm being investigated, while it is still there; one its own work order brought back to normal stays to be read */
  function invAlarm(E){
    const a = E.state.dcInv && E.data.dataCentre ? (E.data.alarms || []).find(x => x.id === E.state.dcInv) : null;
    return a && !C().alarmShelved(a) && (a.dcWo || !C().alarmReturned(a)) && rackOf(E, a.asset) ? a : null;
  }
  /* the note for the technician, typed and not sent, by alarm */
  const invDrafts = {};
  const invUnsent = a => !a.dcWo && !!String(invDrafts[a.id] || '').trim();
  /* step 5 waits for the acknowledgement, step 6 for the request */
  const invLock = (a, n) => n === 5 && !a.ack ? 'dc.inv.lock5' : n === 6 && !a.dcWo ? 'dc.inv.lock6' : '';
  const invKind = a => a.inletHist ? 'inlet' : a.kind === 'stale' ? 'stale' : 'strip';
  const invPriNo = (E, a) => a.priorityNo ? 'P' + a.priorityNo : '';
  /* a first press asks; the question goes after 8 s */
  function invArm(E, key, id){
    E.set({ [key]: id });
    setTimeout(() => { if(window.EKO === E && E.state[key] === id) E.set({ [key]: false }); }, 8000);
  }
  let invListAt = 0;
  /* bring the open step up where it is not all in view */
  function invReveal(){
    const box = document.querySelector('.dcInvScroll'), at = document.querySelector('.dcInvStep[aria-current]');
    if(!box || !at) return;
    const b = box.getBoundingClientRect(), r = at.getBoundingClientRect();
    if(r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - 8;
  }
  /* colour the rack on the model and move to it, where it is linked; paint is set only then */
  function invMark(E, a, patch){
    const linked = !!(window.EKO_BFOCUS && window.EKO_BFOCUS.locatable(E, a.asset));
    const prev = E.state.mkFrom;
    const view = prev && prev.for === E.state.paint ? prev.view : (linked && E.back ? E.back.save() : null);
    E.set(Object.assign({ paint: linked ? a.asset : null, mkFrom: linked ? { for: a.asset, view } : null }, patch));
    if(linked && E.engine && E.engine.flyTo) E.engine.flyTo(a.asset);
  }
  function invGo(E, n){
    const a = invAlarm(E);
    if(!a || n < 1 || n > 6 || invLock(a, n)) return;
    const patch = { dcInvStep: n, dcInvArm: false, dcInvWoArm: false, dcInvEndArm: false };
    if(n === 2) invMark(E, a, patch);
    else E.set(patch);
    setTimeout(invReveal, 60);
  }
  const invRoot = (E, a) => a.causedBy ? active(E).find(x => x.asset === a.causedBy && !x.causedBy) || null : null;
  const invRow = (E, a) => {
    const at = rackOf(E, a.asset), dc = E.data.dataCentre;
    const row = dc.thermal.halls.find(h => h.hall === at.hall).rows.find(r => r.id === at.row);
    return { r: iso(E, at.row), hall: hallName(E, at.hall), over: row.racks.filter(k => !k.stale && k.inletC > dc.band.recommendedC[1]).length };
  };
  const degC = (E, v) => num(v, 1) + NBSP + unitWord(E, '°C');
  /* the alarm's own reading: kept as it was once the demo close has cooled the rack */
  const invNow = (E, a) => a.dcValueC != null ? a.dcValueC : rackOf(E, a.asset).rack.inletC;
  const invPri = (E, a) => a.priorityNo ? t(E, 'dc.tg.pri', { p: a.priorityNo, w: E.t('dc.tg.' + TG_SEV[tgSev(a)]) }) : E.t('dc.tg.' + TG_SEV[tgSev(a)]);
  function invPriInfo(E, a){
    const dc = E.data.dataCentre, [lo, hi] = dc.band.recommendedC, alw = dc.band.allowableC, p = dc.priorities;
    const rule = a.inletHist ? [E.t('dc.inv.priI1'), t(E, 'dc.inv.priI2', { hi, a: alw, ph: p.high, pc: p.critical }), t(E, 'dc.inv.priI3', { lo, hi, a: alw })] : [];
    return info(E, rule.concat(t(E, 'dc.inv.priI4', { p0: p.first, p1: p.last })), 'dc-inv-pri');
  }
  /* what the alarm reads, for an alarm that is not about the inlet */
  const invOther = (E, a) => a.kind === 'stale' ? t(E, 'dc.tg.nodata', { t: tgTime(E, Date.parse(a.silentSince) || raisedMs(a)) }) : iso(E, word(E, a, 'value') || '');
  function invHead(E, a, root){
    const where = invRow(E, a), title = word(E, a, 'title') || word(E, a, 'plain');
    const cleared = C().alarmReturned(a) ? a.normalAt : 0;
    const state = cleared ? t(E, 'dc.inv.stCleared', { t: tgTime(E, cleared) })
      : a.ack ? t(E, 'dc.tg.activeAck', { d: tgDur(E, raisedMs(a)), t: tgAckAt(E, a.ack) }) : t(E, 'dc.tg.active', { d: tgDur(E, raisedMs(a)) });
    const tile = (big, unit, caption) => `<div class="dcInvTile"><span><b>${esc(big)}</b>${unit ? ' ' + esc(unit) : ''}</span><span class="dcTgDim">${esc(caption)}</span></div>`;
    const hi = E.data.dataCentre.band.recommendedC[1], kids = root ? active(E).filter(k => k.causedBy === root.asset) : [];
    const mins = Math.max(0, Math.floor((E.nowMs() - raisedMs(a)) / 60000));
    const tiles = (a.inletHist ? tile(num(invNow(E, a), 1), unitWord(E, '°C'), t(E, 'dc.inv.tileIn', { l: hi })) : tile(invOther(E, a), '', title))
      + (cleared ? tile(invLength(E, cleared - raisedMs(a)), '', t(E, 'dc.inv.tileClr', { t: tgTime(E, raisedMs(a)) }))
        : mins < 60 ? tile(String(mins), t(E, 'dc.tg.min', { m: '' }).trim(), t(E, 'dc.inv.tileAct', { t: tgTime(E, raisedMs(a)) }))
        : tile(tgDur(E, raisedMs(a)), '', t(E, 'dc.inv.tileAct', { t: tgTime(E, raisedMs(a)) })))
      + (kids.length ? tile(String(kids.length), '', E.t(kids.length === 1 ? 'dc.inv.tileGrp1' : 'dc.inv.tileGrp')) : '');
    const orient = root && invTarget(E, root) === a ? `<p class="dcTgDim">${esc(t(E, 'dc.inv.orient', { a: iso(E, root.asset), n: kids.length }))}</p>` : '';
    return `<div class="dcInvId">${priIc(E, tgSev(a))}<b class="dcMono" dir="ltr">${esc(a.asset)}</b><span class="dcTgChip">${esc(invPri(E, a))}</span>${invPriInfo(E, a)}${a.source ? `<span class="dcTgSrc">${esc(a.source)}</span>` : ''}<span class="dcTgChip">${esc(state)}</span></div>
      <p class="dcInvLine">${esc([title, t(E, 'dc.inv.line', where), t(E, 'dc.inv.raisedL', { t: tgTime(E, raisedMs(a)) })].join(' · '))}</p>
      <div class="dcInvTiles">${tiles}</div>${orient}`;
  }
  /* raised to closed; a stage is done when the record says so, and the first one not done is next */
  const INV_ICON = {
    cRaised: 'M5 11V7a3 3 0 016 0v4l1 1H4zM7 14h2', cAck: 'M8 8a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM3.5 14c.5-2.700 2.300-4 4.500-4s4 1.300 4.500 4',
    cWo: 'M10.500 2.500a3 3 0 00-2.800 4L3 11.200 4.800 13l4.700-4.700a3 3 0 004-2.800l-2 1-1.500-1.500z', cNorm: 'M6.500 9V4a1.500 1.500 0 013 0v5a2.500 2.500 0 11-3 0z',
    cClosed: 'M4 7.500h8V13H4zM5.800 7.500V5.500a2.200 2.200 0 014.400 0v2'
  };
  function invRecord(E, a){
    const w = a.dcWo, n = w ? w.n : 0;
    const stages = [['cRaised', true, tgTime(E, raisedMs(a))], ['cAck', !!a.ack, a.ack ? tgAckAt(E, a.ack) : E.t('dc.inv.notYet')],
      ['cWo', n >= 3, w ? [w.id, E.t('dc.tg.wo.' + a.wo.status)] : ''], ['cNorm', n >= 5, n >= 5 ? tgTime(E, a.normalAt) : ''], ['cClosed', n >= 6, n >= 6 ? tgTime(E, w.closedAt) : '']];
    const next = stages.findIndex(s => !s[1]);
    return `<ol class="dcInvRec" aria-label="${esc(E.t('dc.inv.record'))}">${stages.map(([k, done, sub], i) => `<li data-s="${done ? 'ok' : i === next ? 'now' : 'todo'}"${i === next ? ' aria-current="step"' : ''}>
      <span class="dcInvDot" aria-hidden="true">${done ? '✓' : `<svg viewBox="0 0 16 16" width="15" height="15"><path d="${INV_ICON[k]}"/></svg>`}</span>
      <b>${esc(E.t('dc.inv.' + k))}</b>${sub ? `<span class="dcTgDim">${[].concat(sub).map(v => esc(v)).join('<br>')}</span>` : ''}</li>`).join('')}</ol>`;
  }
  function invUp(E, root){
    if(!root || root.fam !== 'cool') return [];
    const rank = x => x === root ? 0 : /^SA-/.test(x.asset) ? 2 : 1;
    return [root].concat(active(E).filter(k => k.causedBy === root.asset && k.fam === 'cool')).sort((p, q) => rank(p) - rank(q));
  }
  /* the cooling items of the same trip that carry an alarm, then the row, then this rack. The links are the site's assumed dependency map */
  function invChain(E, a, root){
    const up = invUp(E, root);
    if(!up.length) return '';
    const where = invRow(E, a), hi = E.data.dataCentre.band.recommendedC[1];
    const item = (name, parts, me) => `<li class="dcInvLink"${me ? ' data-me="1"' : ''}><b class="dcMono">${esc(name)}</b>${parts.join('')}</li>`;
    const line = v => v ? `<span>${esc(v)}</span>` : '', time = x => `<span class="dcTgDim">${esc(tgTime(E, raisedMs(x)))}</span>`;
    const items = up.map(x => item(x.asset, [x.kind === 'tripped' ? `<span class="dcTgChip" data-sev="critical">${esc(E.t('dc.tg.tripped'))}</span>` : line(iso(E, word(E, x, 'value') || '')), time(x)]))
      .concat(item(t(E, 'dc.inv.pcRow', where), [line(t(E, where.over === 1 ? 'dc.inv.pcRacks1' : 'dc.inv.pcRacks', { n: where.over, l: hi }))]))
      .concat(item(a.asset, [line(a.inletHist ? degC(E, invNow(E, a)) : invOther(E, a)), time(a)], true));
    return `<section class="dcInvSec"><h4><span>${esc(E.t('dc.inv.pcT'))}</span><span class="dcTgDim">${esc(E.t('dc.inv.pcS'))}</span></h4><ol class="dcInvChain">${items.join('<li class="dcInvArrow" aria-hidden="true"></li>')}</ol></section>`;
  }
  /* the top inlet over the last hour, with both limits and when the trip and this alarm happened. Time runs left to right in both languages */
  function invTrend(E, a, root){
    const v = a.inletHist;
    if(!v) return '';
    const dc = E.data.dataCentre, rec = dc.band.recommendedC[1], alw = dc.band.allowableC, poll = dc.rackSensor.pollS;
    const end = a.histEnd, from = end - (v.length - 1) * 60000;
    const lo = Math.floor(Math.min(...v, rec - 4) - 0.5), top = Math.ceil(Math.max(...v, alw) + 0.8);
    const y = c => +((1 - (c - lo) / (top - lo)) * 100).toFixed(2), x = ms => +((ms - from) / (end - from) * 100).toFixed(2);
    const mark = (ms, key) => ms >= from && ms <= end ? `<span class="dcInvMark" style="left:${x(ms)}%"><em>${esc(t(E, key, { t: tgTime(E, ms) }))}</em></span>` : '';
    const limit = (c, key, cls) => `<span class="dcInvLim ${cls}" style="top:${y(c)}%">${esc(t(E, key, { v: c }))}</span>`;
    return `<section class="dcInvSec"><h4><span>${esc(E.t('dc.inv.trT'))}</span><span class="dcTgDim">${esc(t(E, 'dc.inv.trS', { p: poll }))}</span></h4>
      <div class="dcInvPlot" dir="ltr" role="img" aria-label="${esc(t(E, 'dc.inv.trAria', { r: a.asset, p: poll, a: num(v[0], 1), b: num(v[v.length - 1], 1) }))}">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line class="dcInvAlw" x1="0" x2="100" y1="${y(alw)}" y2="${y(alw)}"/><line class="dcInvRecL" x1="0" x2="100" y1="${y(rec)}" y2="${y(rec)}"/>
          <polyline points="${v.map((c, i) => (i / (v.length - 1) * 100).toFixed(2) + ',' + y(c)).join(' ')}"/></svg>
        ${limit(alw, 'dc.inv.trAlw', 'dcInvLimA')}${limit(rec, 'dc.inv.trRec', 'dcInvLimR')}${root ? mark(raisedMs(root), 'dc.inv.trTrip') : ''}${mark(raisedMs(a), 'dc.inv.trRaised')}</div>
      <div class="dcInvAxis" dir="ltr"><span>${esc(hhmm(from))}</span><span>${esc(hhmm(end))}</span></div></section>`;
  }
  /* steps 1 to 4 tick when passed (1 also on the acknowledgement); 5 and 6 by what happened */
  const invDone = (E, a, n) => n === 5 ? !!a.dcWo : n === 6 ? !!(a.dcWo && a.dcWo.fin)
    : !!(((E.state.dcInvDone || {})[a.id] || {})[n]) || (n === 1 && !!a.ack);
  function invResult(E, a, n){
    const hi = E.data.dataCentre.band.recommendedC[1];
    if(n === 1) return [a.inletHist ? t(E, 'dc.inv.r1', { v: num(invNow(E, a), 1), l: hi }) : invOther(E, a), a.priorityNo ? 'P' + a.priorityNo : '', a.source, t(E, 'dc.inv.raisedL', { t: tgTime(E, raisedMs(a)) })].filter(Boolean).join(' · ');
    if(n === 3){ const root = invRoot(E, a); return root ? t(E, 'dc.inv.r3', { a: iso(E, root.asset), t: tgTime(E, raisedMs(root)) }) : E.t('dc.inv.r3none'); }
    if(n === 4){ const R = invReadings(E, a); return t(E, 'dc.inv.r4', { t: R.top, m: R.mid, b: R.bot, o: R.out, a: R.a, bk: R.b }); }
    if(n === 5) return t(E, 'dc.inv.r5', { w: iso(E, a.dcWo.id), p: invPriNo(E, a) || invPri(E, a), h: E.data.dataCentre.cafm.dueH });
    if(n === 6) return t(E, 'dc.inv.r6', { w: iso(E, a.dcWo.id), t: tgTime(E, a.dcWo.closedAt), c: tgTime(E, a.normalAt) });
    const where = invRow(E, a);
    return t(E, where.over === 1 ? 'dc.inv.r2one' : 'dc.inv.r2', { r: where.r, hall: where.hall, n: where.over, l: hi });
  }
  /* what the rack record holds now. A silent top sensor has no reading; the strips share the load unless the record says otherwise */
  function invReadings(E, a, kept){
    const at = rackOf(E, a.asset), k = kept || at.rack, hall = E.data.dataCentre.halls.find(h => h.id === at.hall);
    const half = f => hall.feeds.includes(f) ? k.kw / hall.feeds.length : 0;
    const one = v => v == null ? E.t('dc.inv.noTop') : num(v, 1);
    return { top: k.stale ? E.t('dc.inv.noTop') : num(k.inletC, 1), mid: one(k.midC), bot: one(k.botC), out: one(k.outC),
      a: num(k.strips ? k.strips[0] : half('A'), 1), b: num(k.strips ? k.strips[1] : half('B'), 1), kw: num(k.kw, 1) };
  }
  /* the two PDUs that feed the rack's hall, and whether each is in a maintenance window */
  function invFeeds(E, a){
    const dc = E.data.dataCentre, hall = rackOf(E, a.asset).hall;
    return dc.power.nodes.filter(n => n.type === 'pdu' && n.hall === hall).sort((p, q) => p.feed < q.feed ? -1 : 1)
      .map(p => `<span>${esc(t(E, 'dc.inv.feed', { f: p.feed }))} <span class="dcMono" dir="ltr">${esc(p.id)}</span> ${esc(E.t((dc.work || []).some(w => w.asset === p.id) ? 'dc.inv.feedWin' : 'dc.inv.feedOn'))}</span>`).join('<br>');
  }
  /* what sits in the top nine units, by the warm sensor, with neighbours of one kind read as one range */
  function invSlots(E, a){
    const dc = E.data.dataCentre, fitted = dc.rackFitted[a.asset] || [];
    const covered = u => fitted.some(([from, h]) => u >= from && u < from + h);
    const items = dc.rackContents.filter(([u]) => !covered(u)).concat(fitted).filter(([u, h]) => u + h - 1 > dc.rackUnits - 9).sort((p, q) => p[0] - q[0]);
    const groups = [];
    items.forEach(([u, h, kind]) => { const last = groups[groups.length - 1];
      if(last && last.kind === kind && last.to + 1 === u) last.to = u + h - 1; else groups.push({ kind, from: u, to: u + h - 1 }); });
    return groups.map(g => t(E, g.from === g.to ? 'dc.inv.u1' : 'dc.inv.uN', { a: g.from, b: g.to }) + ' ' + E.t('dc.inv.k.' + g.kind)).join(E.lang === 'ar' ? '، ' : ', ');
  }
  /* the rack's work orders, the open one first, and the mean duration of its corrective orders closed in the last 90 days */
  function invOrders(E, a){
    const dc = E.data.dataCentre, now = E.nowMs();
    const open = (dc.openOrders[a.asset] || []).map(o => ({ id: o.id, name: word(E, o), state: E.t('dc.tg.wo.' + o.status), opened: now - o.ago * 60000 }));
    const past = (dc.rackWorkOrders[a.asset] || '').split(', ').filter(Boolean).map(s => { const [id, kind, raised, closed] = s.split(' ');
      return { id, cm: kind === 'c', name: E.t(kind === 'c' ? 'dc.inv.woC' : 'dc.inv.woP'), state: E.t('dc.inv.woClosed'), opened: now - raised * 60000, closed: now - closed * 60000 }; });
    const w = a.dcWo;
    const mine = !w ? [] : [w.closedAt ? { id: w.id, cm: true, name: E.t('dc.inv.woC'), state: E.t('dc.inv.woClosed'), opened: w.at, closed: w.closedAt }
      : { id: w.id, name: word(E, a, 'title') || word(E, a, 'plain'), state: E.t('dc.tg.wo.' + a.wo.status), opened: w.at }];
    const done = past.concat(mine).filter(o => o.cm && o.closed > now - 90 * DAY_MS).map(o => o.closed - o.opened);
    return { list: mine.concat(open, past).sort((p, q) => q.opened - p.opened).slice(0, 4), mean: done.length ? done.reduce((s, v) => s + v, 0) / done.length : 0, n: done.length };
  }
  const invLength = (E, ms) => { const m = Math.max(1, Math.round(ms / 60000));
    return m < 60 ? t(E, 'dc.tg.min', { m }) : t(E, 'dc.tg.hour', { h: Math.floor(m / 60), m: m % 60 }); };
  /* the cooling drawing is not built: the path from the trip to this rack is given in words */
  function invContextStep(E, a, root){
    const up = invUp(E, root);
    const names = up.map(x => iso(E, x.asset)).concat(t(E, 'dc.inv.pcRow', invRow(E, a)), iso(E, a.asset));
    return `<p>${esc(invResult(E, a, 3))}</p>${up.length ? `<p>${esc(t(E, 'dc.inv.path', { p: names.join(E.lang === 'ar' ? ' ← ' : ' → ') }))}</p>` : ''}
      <p class="dcTgDim">${esc(E.t('dc.inv.noDraw'))}</p><div class="dcTgActs">${whBtn(E, a.asset)}</div>`;
  }
  const invBox = (kindOf, title, html, extra) => `<section class="dcInvBox" data-k="${kindOf}"${extra || ''}><h5>${esc(title)}</h5>${html}</section>`;
  /* the rack's work orders, the open one first */
  function invOrdersBox(E, a){
    const wos = invOrders(E, a);
    const orders = wos.list.length ? `<ul class="dcInvWos">${wos.list.map(o => `<li><span class="dcMono" dir="ltr">${esc(o.id)}</span><span>${esc(o.name)}</span><span class="dcTgChip">${esc(o.state)}</span>${o.cm ? `<span class="dcTgDim">${esc(t(E, 'dc.inv.rep', { d: invLength(E, o.closed - o.opened) }))}</span>` : ''}</li>`).join('')}</ul>`
      + (wos.n ? `<p class="dcTgDim">${esc(t(E, wos.n === 1 ? 'dc.inv.mttr1' : 'dc.inv.mttr', { m: invLength(E, wos.mean), n: wos.n }))}</p>` : '')
      : `<p>${esc(E.t('dc.inv.woNone'))}</p>`;
    return invBox('wo', E.t('dc.inv.woT'), orders);
  }
  /* what the rack's alarm found, the site procedure for it and the rack's work orders */
  function invBoxes(E, a){
    const dc = E.data.dataCentre, at = rackOf(E, a.asset), R = invReadings(E, a), hi = dc.band.recommendedC[1];
    const ranked = dc.thermal.halls.find(h => h.hall === at.hall).rows.find(r => r.id === at.row).racks.filter(k => !k.stale).sort((p, q) => q.inletC - p.inletC);
    const rank = ranked.findIndex(k => k.id === a.asset) + 1;
    const found = [at.rack.stale ? t(E, 'dc.inv.fStale', { t: tgTime(E, Date.parse(a.silentSince) || raisedMs(a)), m: R.mid, b: R.bot, o: R.out })
        : t(E, at.rack.inletC > hi ? 'dc.inv.fTop' : 'dc.inv.fTopOk', { t: R.top, hi, m: R.mid, b: R.bot, o: R.out }),
      t(E, 'dc.inv.fSlots', { s: invSlots(E, a) }), t(E, 'dc.inv.fLoad', { k: R.kw, a: R.a, b: R.b }),
      rank ? t(E, 'dc.inv.fRank', { n: rank, m: ranked.length, r: iso(E, at.row) }) : ''].filter(Boolean);
    return invBox('find', E.t('dc.inv.find'), found.map(s => `<p>${esc(s)}</p>`).join(''), ` data-sev="${esc(tgSev(a))}"`)
      + invBox('proc', E.t('dc.inv.proc'), `<p class="dcTgDim">${esc(E.t('dc.inv.procI'))}</p><p>${esc(word(E, dc.procedures[invKind(a)]))}</p>`)
      + invOrdersBox(E, a);
  }
  function invEvidenceStep(E, a){
    const R = invReadings(E, a), unit = unitWord(E, '°C');
    const rows = [['evIn', esc([R.top, R.mid, R.bot].join(' · ') + ' ' + unit)], ['evOut', esc(R.out + ' ' + unit)],
      ['evStr', esc(t(E, 'dc.inv.evStrV', { a: R.a, b: R.b }))], ['evFeeds', invFeeds(E, a)]];
    return invBox('read', t(E, 'dc.inv.evT', { t: tgTime(E, E.nowMs()) }), `<p class="dcTgDim">${esc(E.t('dc.inv.evSrc'))}</p><dl class="dcInvDl">${rows.map(([k, html]) => `<dt>${esc(E.t('dc.inv.' + k))}</dt><dd>${html}</dd>`).join('')}</dl>`)
      + invBoxes(E, a)
      + `<div class="dcTgActs"><button type="button" class="btnG btnSm" ${openAsset(a.asset)}>${esc(E.t('dc.inv.rack'))}</button></div>`;
  }
  /* the boxes under an Open rack's tabs: the alarm's finding and procedure where the rack has an alarm, and its work orders */
  const rackBoxes = (E, id) => { const a = worst(active(E).filter(x => x.asset === id)); return a ? invBoxes(E, a) : invOrdersBox(E, { asset: id }); };
  /* step 5: the request as it is filled from the investigation, and what it held once sent */
  function invOrderStep(E, a){
    const dc = E.data.dataCentre, w = a.dcWo, R = invReadings(E, a, w && w.rack);
    const rows = [['fAsset', `<span class="dcMono" dir="ltr">${esc(a.asset)}</span> ${esc(t(E, 'dc.inv.fAssetV', invRow(E, a)))}`],
      ['fAlarm', esc(t(E, 'dc.inv.fAlarmV', { a: word(E, a, 'title') || word(E, a, 'plain'), t: tgTime(E, raisedMs(a)) }))],
      ['fPri', esc(invPri(E, a))],
      ['evT', esc(t(E, 'dc.inv.fReadV', { t: R.top, m: R.mid, b: R.bot, o: R.out, a: R.a, bk: R.b }))],
      ['fProc', esc(word(E, dc.procedures[invKind(a)]))], ['evFeeds', invFeeds(E, a)], ['fCfd', esc(E.t('dc.inv.fCfd0'))]];
    const dl = list => `<dl class="dcInvDl">${list.map(([k, html]) => `<dt>${esc(t(E, 'dc.inv.' + k, { t: tgTime(E, w ? w.at : E.nowMs()) }))}</dt><dd>${html}</dd>`).join('')}</dl>`;
    const first = w ? `<p><span class="dcTgChip">${esc(t(E, 'dc.inv.woIs', { w: iso(E, w.id), s: E.t('dc.tg.wo.' + a.wo.status) }))}</span></p>` : `<p class="dcTgDim">${esc(E.t('dc.inv.c5s'))}</p>`;
    /* data-keep: the dashboard leaves the field being typed in where it is when it redraws */
    const note = w ? (w.note ? `<section class="dcInvBox">${dl([['fNote', esc(w.note)]])}</section>` : '')
      : `<div class="dcInvNoteW" data-keep="dcInvNote"><label for="dcInvNote">${esc(E.t('dc.inv.fNote'))}</label><textarea id="dcInvNote" class="dcInvNote" data-al="${esc(a.id)}" rows="2" maxlength="400">${esc(invDrafts[a.id] || '')}</textarea></div>`;
    return `${first}<section class="dcInvBox">${dl(rows)}</section>${note}`;
  }
  /* the request is kept on the alarm record; nothing is sent anywhere from the demo */
  function invSubmit(E, a){
    const dc = E.data.dataCentre;
    const used = (E.data.alarms || []).map(x => x.wo && x.wo.id).concat(...Object.values(dc.openOrders).map(list => list.map(o => o.id)));
    const id = 'WO-' + (Math.max(dc.cafm.afterWo, ...used.map(v => +String(v || '').replace(/\D/g, '') || 0)) + 1);
    a.dcWo = { id, at: E.nowMs(), note: String(invDrafts[a.id] || '').trim().slice(0, 400), rack: Object.assign({}, rackOf(E, a.asset).rack), n: 0, t0: 0, closedAt: 0, fin: false };
    a.wo = { id, status: 'req' };
    delete invDrafts[a.id];
    cardOrder(E.data.assets, a, a.dcWo.at);
    if(window.EKO_FB && window.EKO_FB.toast) window.EKO_FB.toast({ text: t(E, 'dc.inv.woDone', { w: id }), tone: 'info' });
  }
  /* the demo close, one thing the CAFM or the plant would report at a time */
  const INV_PLAY = ['accepted', 'prog', 'done', 'below', 'normal', 'closed', 'mean'];
  const invStepAt = (E, w, k) => w.t0 + E.data.dataCentre.cafm.close.stepsMin[k] * 60000;
  /* it changes the sample readings, so the Thermal page, the hall and the equipment card agree */
  function invCool(E, a){
    const dc = E.data.dataCentre, at = rackOf(E, a.asset), k = at.rack, fix = dc.cafm.close;
    a.dcValueC = k.inletC;
    if(invKind(a) === 'stale') delete k.stale;
    else if(invKind(a) === 'strip') delete k.strips;
    else {
      if(k.outC != null) k.outC = +(k.outC - (k.inletC - fix.inletC)).toFixed(1);
      if(k.midC != null) k.midC = Math.min(k.midC, fix.midC);
      k.inletC = fix.inletC;
      delete k.rose;
      const racks = [].concat(...dc.thermal.halls.find(h => h.hall === at.hall).rows.map(r => r.racks)).filter(r => !r.stale);
      const hall = dc.halls.find(h => h.id === at.hall);
      hall.inletC = Math.max(...racks.map(r => r.inletC));
      if(hall.racksAbove != null) hall.racksAbove = racks.filter(r => r.inletC > dc.band.recommendedC[1]).length;
      const asset = (E.data.assets || []).find(x => x.id === a.asset);
      if(asset){ asset.inletC = k.inletC; if(asset.params && asset.params[0]) asset.params[0][2] = k.inletC.toFixed(1) + ' °C'; }
    }
  }
  function invPlayStep(E, a){
    if(window.EKO !== E || (window.EKO_DASHBOARD_LIFETIME && window.EKO_DASHBOARD_LIFETIME.aborted)) return;
    const w = a.dcWo, step = INV_PLAY[w.n];
    w.n += 1;
    if(step === 'accepted') a.wo.status = 'acc';
    if(step === 'prog') a.wo.status = 'prog';
    if(step === 'below') invCool(E, a);
    const asset = (E.data.assets || []).find(x => x.id === a.asset);
    if(step === 'normal'){
      a.normal = a.normalAt = invStepAt(E, w, 'normal');
      if(asset && !active(E).some(x => x.asset === a.asset)) asset.st = 'ok';
    }
    if(step === 'closed'){
      a.wo.status = 'done'; w.closedAt = invStepAt(E, w, 'closed');
      if(asset) asset.workOrders = (asset.workOrders || []).filter(o => o.id !== w.id);
    }
    w.fin = w.n >= INV_PLAY.length;
    E.set({});
    if(!w.fin) setTimeout(() => invPlayStep(E, a), 1600);
  }
  /* the top inlet over three hours, ending on what the close settles at */
  function invTrend3h(E, a){
    const dc = E.data.dataCentre, hi = dc.band.recommendedC[1], hist = a.inletHist, now = E.nowMs();
    const v = Array.from({ length: 23 }, (_, i) => +(hist[0] + (i % 3 - 1) * 0.1).toFixed(1)).concat(hist.filter((_, i) => i % 5 === 0), dc.cafm.close.inletC);
    const lo = Math.min(hi - 3, ...v) - 0.5, top = Math.max(hi + 1, ...v) + 0.5;
    const y = c => +((1 - (c - lo) / (top - lo)) * 100).toFixed(2);
    return `<figure class="dcInv3h"><figcaption class="dcTgDim">${esc(E.t('dc.inv.tr3'))}</figcaption>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" dir="ltr" role="img" aria-label="${esc(E.t('dc.inv.tr3') + ': ' + num(v[0], 1) + ' > ' + num(v[v.length - 1], 1) + ' ' + unitWord(E, '°C'))}"><line x1="0" x2="100" y1="${y(hi)}" y2="${y(hi)}"/><polyline points="${v.map((c, i) => (i / (v.length - 1) * 100).toFixed(2) + ',' + y(c)).join(' ')}"/></svg>
      <div class="dcInvAxis" dir="ltr"><span>${esc(hhmm(now - 3 * 3600000))}</span><span>${esc(hi + NBSP + unitWord(E, '°C'))}</span><span>${esc(hhmm(now))}</span></div></figure>`;
  }
  /* step 6: the order as EKO reads it back from the CAFM, which owns it, and the alarm beside it */
  function invTrackStep(E, a){
    const dc = E.data.dataCentre, w = a.dcWo, n = w.n, hi = dc.band.recommendedC[1];
    const when = k => tgTime(E, k === 'req' ? w.at : invStepAt(E, w, k));
    const word2 = k => E.t('dc.inv.tk.' + k);
    const items = [['req', true, 'req', word2('reqS')], ['acc', n >= 1, 'accepted', word2('accS')], ['prog', n >= 2, 'prog', word2('progS')],
      ['done', n >= 3, 'done', n >= 3 ? word(E, dc.cafm.close.notes[invKind(a)]) : word2('doneS')],
      ['normal', n >= 5, 'normal', a.inletHist ? t(E, 'dc.inv.tk.normalS', { l: hi }) : word2('normalSrc')], ['closed', n >= 6, 'closed', word2('closedS')]];
    const lastRead = when(items.filter(x => x[1]).pop()[2]);
    const list = `<ol class="dcInvTrk">${items.map(([k, done, at, sub]) => `<li data-s="${done ? 'ok' : 'todo'}"><i aria-hidden="true"></i><span><b>${esc(word2(k))}</b><span class="dcTgDim">${esc(sub)}</span></span><span class="dcTgDim">${done ? esc(when(at)) : ''}</span></li>`).join('')}</ol>`;
    const chip = w.t0 ? `<span class="dcInvDemo" title="${esc(E.t('dc.inv.demoTip'))}">${esc(E.t('dc.inv.demoPb'))}</span> ` : '';
    const wos = w.fin ? invOrders(E, a) : null;
    const cleared = n >= 5;
    return `<section class="dcInvBox"><h5>${esc(t(E, 'dc.inv.cmmsT', { w: iso(E, w.id) }))}</h5><p class="dcTgDim">${chip}${esc(t(E, 'dc.inv.lastRead', { t: lastRead, m: dc.cafm.pollMin }))}</p>${list}
        ${wos ? `<p class="dcTgDim">${esc(t(E, 'dc.inv.closeSum', { w: iso(E, w.id), r: invLength(E, w.closedAt - w.at), a: iso(E, a.asset), m: invLength(E, wos.mean), n: wos.n }))}</p>` : ''}
        <div class="dcTgActs">${w.t0 ? '' : `<button type="button" class="btnP btnSm" data-act="dcInvPlay" title="${esc(E.t('dc.inv.playTip'))}">${esc(E.t('dc.inv.play'))}</button>`}<button type="button" class="btnG btnSm" data-act="openAsset" data-asset="${esc(a.asset)}" data-tab="activity" title="${esc(E.t('dc.inv.openCTip'))}">${esc(E.t('dc.inv.openC'))}</button></div>
        ${w.t0 && !w.fin ? `<p class="dcTgDim" role="status">${esc(t(E, 'dc.inv.playing', { n, m: INV_PLAY.length }))}</p>` : ''}<p class="dcTgDim">${esc(E.t('dc.inv.owns'))}</p></section>
      <section class="dcInvBox" data-k="find" data-sev="${cleared ? 'ok' : esc(tgSev(a))}"><h5>${esc(E.t('dc.inv.alT'))}</h5><p>${esc(cleared ? t(E, 'dc.inv.alClr', { t: tgTime(E, a.normalAt) }) : a.inletHist ? t(E, 'dc.inv.alStill', { l: hi }) : E.t('dc.inv.alStillSrc'))}</p>${n >= 4 && a.inletHist ? invTrend3h(E, a) : ''}</section>`;
  }
  /* the question the first press of an acknowledgement asks */
  const invAsk = (E, a) => `<div class="dcInvAsk" role="alert"><b>${esc(t(E, 'dc.inv.ackQ', { a: iso(E, a.asset) }))}</b><span>${esc(E.t('dc.inv.ackDest'))}</span><button type="button" class="btnG btnSm" data-act="dcInvDisarm">${esc(E.t('dc.inv.cancel'))}</button></div>`;
  function invAlarmStep(E, a, root){
    const dc = E.data.dataCentre, sensor = dc.rackSensor;
    const value = a.inletHist ? t(E, 'dc.inv.valIn', { v: num(invNow(E, a), 1), hi: dc.band.recommendedC[1], a: dc.band.allowableC }) : invOther(E, a);
    const bySensor = a.inletHist || a.kind === 'stale';
    const why = [t(E, 'dc.inv.srcI1', { s: sensor.pollS }), a.inletHist ? t(E, 'dc.inv.srcI2', { n: sensor.onDelayPolls }) : '',
      root ? t(E, 'dc.inv.srcI3', { k: word(E, root, 'unit') || typeOf(E, root.asset), src: root.source }) : E.t('dc.inv.srcI3a')];
    const rows = [['val', esc(value) + invPriInfo(E, a)],
      ['src', esc(bySensor ? t(E, 'dc.inv.srcRack', { s: sensor.pollS, n: sensor.onDelayPolls }) : E.t('dc.inv.srcStrip')) + info(E, why, 'dc-inv-src')],
      root ? ['grp', esc(t(E, root.kind === 'tripped' ? 'dc.inv.grpTrip' : 'dc.inv.grpRaised', { a: iso(E, root.asset), t: tgTime(E, raisedMs(root)) }))] : null,
      ['ackL', esc(!a.ack ? E.t('dc.inv.ackNo') : a.ack.who ? t(E, 'dc.inv.ackBy', { t: tgAckAt(E, a.ack), who: a.ack.who }) : tgAckAt(E, a.ack))]];
    const armed = E.state.dcInvArm === a.id;
    const ack = canAck(E, a) ? `<div class="dcTgActs"><button type="button" class="btnG btnSm" data-act="dcInvAck" aria-pressed="${armed}">${esc(E.t('dc.inv.ackB'))}</button>${info(E, [E.t('dc.inv.ackLine')], 'dc-inv-ack')}</div>`
      + (armed ? invAsk(E, a) : '') : '';
    return `<dl class="dcInvDl">${rows.filter(Boolean).map(([k, html]) => `<dt>${esc(E.t('dc.inv.' + k))}</dt><dd>${html}</dd>`).join('')}</dl>${ack}`;
  }
  function invLocateStep(E, a){
    return `<p>${esc(invResult(E, a, 2))}</p><p class="dcTgDim">${esc(inModel(a.asset) ? t(E, 'dc.inv.seen', { a: iso(E, a.asset) }) : t(E, 'dc.tg.selNone', { a: iso(E, a.asset) }))}</p>
      <div class="dcTgActs">${inModel(a.asset) ? `<button type="button" class="btnG btnSm" data-act="dcInvShow">${esc(E.t('dc.tg.show'))}</button>` : showBtn(E, a.asset)}</div>`;
  }
  /* the six steps, one open; a locked one says what it waits for */
  function invSteps(E, a, root, n){
    const BODY = [invAlarmStep, invLocateStep, invContextStep, invEvidenceStep, invOrderStep, invTrackStep];
    return [1, 2, 3, 4, 5, 6].map(k => {
      const now = k === n, done = invDone(E, a, k), lock = !done && !now ? invLock(a, k) : '';
      const meta = k === 1 && a.ack ? t(E, 'dc.inv.acked', { t: tgAckAt(E, a.ack) }) : k === 5 && a.dcWo ? t(E, 'dc.inv.rSub', { t: tgTime(E, a.dcWo.at) }) : '';
      /* step 3 has no drawing yet, so it names nothing the model shows */
      const tag = k !== 3 && inModel(a.asset) ? E.t('dc.inv.shows') + ' ' + E.t('dc.inv.sh3d') : '';
      return `<li class="dcInvStep" data-s="${now ? 'now' : done ? 'ok' : lock ? 'off' : 'todo'}"${now ? ' aria-current="step"' : ''}>
        <button type="button" class="dcInvSh" ${lock ? 'aria-disabled="true"' : `data-act="dcInvStep" data-v="${k}"`}${now ? ' aria-expanded="true"' : ''}>
          <span class="dcInvNo" aria-hidden="true">${done ? '✓' : k}</span><span class="dcInvName"><b>${esc(E.t('dc.inv.n' + k))}</b>${meta ? `<i>${esc(meta)}</i>` : ''}</span>${tag ? `<span class="dcTgDim">${esc(tag)}</span>` : ''}</button>
        ${done && !now ? `<p class="dcInvRes">${esc(invResult(E, a, k))}</p>` : ''}${lock ? `<p class="dcInvRes">${esc(E.t(lock))}</p>` : ''}
        ${now ? `<div class="dcInvBody">${done && k >= 5 ? `<p class="dcInvRes">${esc(invResult(E, a, k))}</p>` : ''}${BODY[k - 1](E, a, root)}</div>` : ''}</li>`;
    }).join('');
  }
  function invPanel(E, a){
    const root = invRoot(E, a);
    let n = Math.min(6, Math.max(1, E.state.dcInvStep || 1));
    if(n === 6 && !a.dcWo) n = 5;
    if(n === 5 && !a.ack) n = 1;
    /* coming back from a rack card the panel is new: return to the open step, not the top */
    if(n > 1 && window.document && !document.querySelector('.dcInv')) window.setTimeout(invReveal, 60);
    const title = root ? t(E, 'dc.inv.after', { a: iso(E, root.asset), t: tgTime(E, raisedMs(root)) }) : E.t('dc.inv.t');
    const close = `<button type="button" class="iconbtn icon26 dcInvX" data-act="dcInvEnd" aria-label="${esc(E.t('dc.inv.end'))}" title="${esc(E.t('dc.inv.end'))}">×</button>`;
    /* one primary button: the next step, or what that step waits for. Step 6 has its own in its box */
    const lock = n < 6 ? invLock(a, n + 1) : '', primary = (act, key, armed) => `<button type="button" class="btnP btnSm" data-act="${act}" aria-pressed="${armed}">${esc(E.t(key))}</button>`;
    const waits = lock === 'dc.inv.lock5' && canAck(E, a), toSend = lock === 'dc.inv.lock6' && n === 5;
    const next = n === 6 ? '' : waits ? primary('dcInvAck', 'dc.inv.ackB', E.state.dcInvArm === a.id)
      : toSend ? primary('dcInvWo', 'dc.inv.submit', E.state.dcInvWoArm === a.id)
      : `<button type="button" class="btnP btnSm" ${lock ? `disabled title="${esc(E.t(lock))}"` : 'data-act="dcInvNext"'}>${esc(t(E, 'dc.inv.next', { s: E.t('dc.inv.n' + (n + 1)) }))}</button>`;
    const question = (head, lines) => `<div class="dcInvAsk" role="alert"><b>${esc(head)}</b>${lines.map(l => `<span>${esc(l)}</span>`).join('')}<button type="button" class="btnG btnSm" data-act="dcInvDisarm">${esc(E.t('dc.inv.cancel'))}</button></div>`;
    const ask = E.state.dcInvEndArm === a.id ? question(E.t('dc.inv.endCf'), [])
      : waits && E.state.dcInvArm === a.id ? invAsk(E, a)
      : toSend && E.state.dcInvWoArm === a.id ? question(E.t('dc.inv.woQ'), [iso(E, a.asset) + ': ' + (word(E, a, 'title') || word(E, a, 'plain')), t(E, 'dc.inv.woQP', { p: invPri(E, a) }), E.t('dc.inv.woQA')])
      : '';
    const foot = `<footer class="dcInvFoot">${n > 1 ? `<button type="button" class="btnG btnSm" data-act="dcInvBack">${esc(E.t('dc.inv.back'))}</button>` : ''}<button type="button" class="btnG btnSm" data-act="dcInvEnd">${esc(E.t('dc.inv.end'))}</button><span class="dcGrow"></span>${next}</footer>`;
    return C().modShell(E, title, '', close, `<div class="dcInv"><div class="dcInvScroll scrollY">${invHead(E, a, root)}${invRecord(E, a)}${invChain(E, a, root)}${invTrend(E, a, root)}
      <section class="dcInvSec"><h4><span>${esc(E.t('dc.inv.steps'))}</span></h4><ol class="dcInvSteps">${invSteps(E, a, root, n)}</ol></section></div>${ask}${foot}</div>`);
  }

  P.WIDGETS.dcTriageSummary = E => {
    /* the filters fold away while an alarm is investigated */
    if(invAlarm(E)) return '';
    const dc = E.data.dataCentre, s = E.state;
    const chips = (key, cur, list) => list.map(([v, label, sev]) =>
      `<button type="button" class="dcTgF" data-act="dcAlF" data-k="${key}" data-v="${esc(v)}" aria-pressed="${(cur || '') === v}">${sev ? `<span class="ekPriIc" data-sev="${sev}" data-ack="0" aria-hidden="true"></span>` : ''}${esc(label)}</button>`).join('');
    const group = (label, body) => `<div class="dcTgFg"><span class="dcTgFl">${esc(label)}</span><div class="dcTgFc" role="group" aria-label="${esc(label)}">${body}</div></div>`;
    const inner = !dc ? `<p class="dcNone">${esc(E.t('dc.none'))}</p>` : `<div class="dcTgLeft"${tag('dc.triage.w.filters')}>`
      + group(E.t('dc.tg.fSev'), chips('dcAlSev', s.dcAlSev, [['', E.t('dc.tg.all')], ['critical', E.t('dc.tg.crit'), 'critical'], ['high', E.t('dc.tg.high'), 'high'], ['medium', E.t('dc.tg.med'), 'medium']]))
      + group(E.t('dc.tg.fHall'), chips('dcAlHall', s.dcAlHall, [['', E.t('dc.tg.all')]].concat(dc.halls.map(h => [h.id, word(E, h, 'short') || word(E, h)]))))
      + group(E.t('dc.tg.fAck'), chips('dcAlAck', s.dcAlAck, [['', E.t('dc.tg.all')], ['un', E.t('dc.tg.unack')], ['ack', E.t('dc.tg.acked')]])) + tgHealth(E) + '</div>';
    /* the demo's info icon sits beside the panel title, not in the body */
    const shell = C().summaryShell(E, E.t('dc.tg.left'), inner), ic = dc ? info(E, [E.t('dc.tg.leftI')], 'dc-tg-left') : '';
    return (ic ? shell.replace(/(<span class="ovtitle">[^<]*<\/span>)/, m => m + ic) : shell) + (dc ? tgStrip(E) : '');
  };

  const tgBtn = (act, a, label, extra) => `<button type="button" class="btnG btnSm" data-act="${act}" data-asset="${esc(a.asset)}" data-alarm="${esc(a.id)}"${extra || ''}>${esc(label)}</button>`;
  function tgValue(E, a){
    if(a.kind === 'tripped') return `<span class="dcTgChip" data-sev="${esc(tgSev(a))}">${esc(E.t('dc.tg.tripped'))}</span>`;
    if(a.kind === 'stopped') return `<span class="dcTgChip">${esc(E.t('dc.tg.stopped'))}</span>`;
    if(a.kind === 'stale') return `<span class="dcTgChip">${esc(t(E, 'dc.tg.nodata', { t: tgTime(E, Date.parse(a.silentSince) || raisedMs(a)) }))}</span>`;
    const v = word(E, a, 'value');
    return v ? `<b class="dcTgVal">${esc(iso(E, v))}</b>` : '';
  }
  function tgRow(E, a, o){
    o = o || {};
    const title = word(E, a, 'title') || word(E, a, 'plain'), detail = word(E, a, 'detail'), menu = E.state.dcAlMenu === a.id;
    const state = a.ack ? t(E, 'dc.tg.activeAck', { d: tgDur(E, raisedMs(a)), t: tgAckAt(E, a.ack) }) : t(E, 'dc.tg.active', { d: tgDur(E, raisedMs(a)) });
    const wo = a.wo && a.wo.id ? `<button type="button" class="dcTgWo" data-act="openAsset" data-asset="${esc(a.asset)}" data-tab="alarms"><span class="dcMono">${esc(a.wo.id)}</span>${a.wo.status ? ' · ' + esc(E.t('dc.tg.wo.' + a.wo.status)) : ''}</button>` : '';
    const rk = menu && subOn('thermal') ? rackOf(E, a.asset) : null;
    const openRack = rk ? `<button type="button" class="btnG btnSm" data-act="dcOpenRack" data-hall="${esc(rk.hall)}" data-row="${esc(rk.row)}">${esc(E.t('dc.tr.openRack'))}</button>` : '';
    const target = menu ? invTarget(E, a) : null;
    const pop = !menu ? '' : `<div class="dcTgPop" role="menu">${whBtn(E, a.asset)}${target ? invBtn(E, target, 'btnG') : ''}${showBtn(E, a.asset)}${tgBtn('openAsset', a, E.t('dc.tg.details'), ' data-tab="alarms"')}${openRack}${canAck(E, a) ? tgBtn('dcAlAck', a, E.t('dc.tg.ack')) : ''}${a.wo && a.wo.id ? tgBtn('openAsset', a, t(E, 'dc.tg.openWo', { w: a.wo.id }), ' data-tab="alarms"') : ''}</div>`;
    return `<div class="dcTgRow${o.root ? ' dcTgRoot' : ''}${o.kid ? ' dcTgKid' : ''}" data-sev="${esc(tgSev(a))}" data-al="${esc(a.id)}" data-act="dcAlSel" data-v="${esc(a.id)}"${selected(E) === a ? ' data-sel="1"' : ''} role="listitem">
      <span class="ekPriIc" data-sev="${esc(tgSev(a))}" data-ack="${a.ack ? 1 : 0}" role="img" aria-label="${esc(E.t('dc.tg.' + TG_SEV[tgSev(a)]))}"></span>
      <span class="dcTgTime">${esc(tgTime(E, raisedMs(a)))}</span>
      <div class="dcTgMain">
        <div class="dcTgHead"><button type="button" class="dcTgTag" data-act="dcAlSel" data-v="${esc(a.id)}" aria-pressed="${selected(E) === a}" dir="ltr">${esc(a.asset)}</button>
          <span class="dcTgPri">${esc(a.priorityNo ? t(E, 'dc.tg.pri', { p: a.priorityNo, w: E.t('dc.tg.' + TG_SEV[tgSev(a)]) }) : E.t('dc.tg.' + TG_SEV[tgSev(a)]))}</span>
          ${a.source ? `<span class="dcTgSrc">${esc(a.source)}</span>` : ''}</div>
        <div class="dcTgWhat">${esc(title)}${detail ? `<span class="dcTgDe"> · ${esc(detail)}</span>` : ''}</div>
        ${o.sentence || ''}
        <div class="dcTgSt">${tgValue(E, a)}<span>${esc(state)}</span>${wo}</div>
        ${o.actions || ''}
      </div>
      <div class="dcTgMw"><button type="button" class="dcTgMb" data-act="dcAlMenu" data-v="${esc(a.id)}" aria-haspopup="menu" aria-expanded="${menu}" aria-label="${esc(t(E, 'dc.tg.menu', { a: a.asset }))}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="3" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="8" cy="13" r="1.4"/></svg></button>${pop}</div>
    </div>`;
  }
  /* what the folded effects are: the racks by their row, anything else by its kind, tag and time */
  function tgRest(E, rest){
    const rows = {}, others = [];
    rest.forEach(a => { const m = /^RK-.*-([A-Z])\d+$/.exec(a.asset); if(m) rows[m[1]] = (rows[m[1]] || 0) + 1; else others.push(a); });
    return Object.keys(rows).sort().map(r => t(E, rows[r] === 1 ? 'dc.tg.racks1' : 'dc.tg.racks', { n: rows[r], r: iso(E, r) }))
      .concat(others.map(a => t(E, 'dc.tg.one', { type: typeOf(E, a.asset), a: iso(E, a.asset), t: tgTime(E, raisedMs(a)) }))).join(E.t('dc.tg.and'));
  }
  function tgGroup(E, g){
    const root = g.root, open = !!(E.state.dcAlOpen || {})[root.id], filtered = !!(E.state.dcAlSev || E.state.dcAlHall || E.state.dcAlAck);
    const kids = g.kids.filter(a => tgPasses(E, a)), un = g.kids.filter(a => !a.ack).length;
    const key = g.kids.length === 1 ? 'dc.tg.sent1' : un ? 'dc.tg.sent' : 'dc.tg.sentAll';
    const hall = hallName(E, hallOf(E, g.kids[0].asset));
    const toggle = `<button type="button" class="dcTgAll" data-act="dcAlOpen" data-v="${esc(root.id)}" aria-expanded="${open}">`;
    const sentence = `<p class="dcTgSent">${esc(t(E, key, { n: g.kids.length, u: un, hall, type: word(E, root, 'unit') || typeOf(E, root.asset) }))}</p>
      ${g.kids.length > TG_FIRST ? `<p class="dcTgCount">${toggle}<span class="dcTgKgi" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 9 4.9-9 4.9-9-4.9Z"/><path d="m3 11.9 9 4.9 9-4.9"/><path d="m3 16.9 9 4.9 9-4.9"/></svg><b class="dcTgKbd">${g.kids.length}</b></span><span class="dcTgKgl">${esc(E.t(open ? 'dc.tg.showFew' : 'dc.tg.showAll'))} <span aria-hidden="true">${open ? '▴' : '▾'}</span></span></button></p>` : ''}`;
    const todo = g.kids.filter(a => canAck(E, a)), armed = E.state.dcAlArm === root.id;
    const target = invTarget(E, root);
    const inv = target ? `<span class="dcInvW">${invBtn(E, target, 'btnP')}${target === root ? '' : `<span class="dcTgDim">${esc(t(E, 'dc.inv.goSub', { a: iso(E, target.asset) }))}</span>`}</span>` : '';
    const actions = `<div class="dcTgActs">${inv}${whBtn(E, root.asset)}${todo.length ? `<button type="button" class="btnG btnSm" data-act="dcAlAckGroup" data-v="${esc(root.id)}" aria-pressed="${armed}">${esc(t(E, armed ? 'dc.tg.ackConfirm' : 'dc.tg.ackN', { n: todo.length }))}</button>` : ''}${showBtn(E, root.asset)}</div>`;
    const shown = open || filtered ? kids : kids.slice(0, TG_FIRST), rest = kids.slice(TG_FIRST);
    const more = filtered || !rest.length ? '' : `${toggle.replace('dcTgAll', 'dcTgMore')}${esc(open ? t(E, 'dc.tg.hideOther', { n: rest.length }) : t(E, 'dc.tg.other', { n: rest.length, list: tgRest(E, rest) }))}</button>`;
    return `<div class="dcTgGroup" data-root="${esc(root.asset)}">${tgRow(E, root, { root: true, sentence, actions })}
      <div class="dcTgKids">${shown.map(a => tgRow(E, a, { kid: true })).join('')}${more}</div></div>`;
  }

  P.WIDGETS.dcTriagePanel = E => {
    const open = invAlarm(E);
    if(open) return invPanel(E, open);
    const dc = E.data.dataCentre, head = info(E, [E.t('dc.tg.i')], 'dc-tg');
    if(!dc) return C().modShell(E, E.t('dc.nav.triage'), '', head, `<p class="dcNone">${esc(E.t('dc.none'))}</p>`);
    const live = active(E), n = sev => live.filter(a => tgSev(a) === sev).length;
    const count = (v, key, sev) => `<span class="dcTgCnt" data-k="${key}">${sev ? `<span class="ekPriIc" data-sev="${sev}" data-ack="0" aria-hidden="true"></span>` : ''}<b>${v}</b> ${esc(E.t('dc.tg.' + key))}</span>`;
    const flat = E.state.dcAlView === 'flat';
    const view = `<div class="dcTgView" role="group" aria-label="${esc(E.t('dc.tg.view'))}">${['grouped', 'flat'].map(v =>
      `<button type="button" class="dcTgF" data-act="dcAlView" data-v="${v}" aria-pressed="${(v === 'flat') === flat}">${esc(E.t('dc.tg.' + v))}</button>`).join('')}</div>`;
    let body;
    if(!live.length) body = `<p class="dcNone">${esc(E.t('dc.tg.none'))}</p>`;
    else if(!live.some(a => tgPasses(E, a))) body = `<p class="dcNone">${esc(E.t('dc.tg.noMatch'))}</p>`;
    else if(flat) body = live.filter(a => tgPasses(E, a)).sort(tgOrder).map(a => tgRow(E, a)).join('');
    else {
      const g = tgGroups(live.slice());
      const groups = g.groups.filter(x => [x.root].concat(x.kids).some(a => tgPasses(E, a))), alone = g.alone.filter(a => tgPasses(E, a));
      body = groups.map(x => tgGroup(E, x)).join('')
        + (alone.length ? `${g.groups.length ? `<p class="dcTgAlone">${esc(t(E, 'dc.tg.alone', { n: alone.length }))}</p>` : ''}${alone.map(a => tgRow(E, a)).join('')}` : '');
    }
    const counts = `<div class="dcTgCounts">${count(live.length, 'cActive')}${count(live.filter(a => !a.ack).length, 'cUnack')}</div>
      <div class="dcTgCounts">${count(n('critical'), 'cCrit', 'critical')}${count(n('high'), 'cHigh', 'high')}${count(n('medium'), 'cMed', 'medium')}</div>`;
    return C().modShell(E, E.t('dc.tg.t'), '', head, `<div class="dcTg">${dc ? tgBanner(E, live) : ''}${counts}<div class="dcTgSwitch">${view}${dc ? tgWhy(E, live) : ''}</div><div class="dcTgList" role="list">${body}</div>${dc ? tgBelow(E) : ''}</div>`);
  };
  /* what schematic.js shares with the other pages */
  window.EKO_DC_UI = { esc, tag, goTriage, t, word, num, info, active, worst, worstFirst, raisedMs, hhmm, hhmmss, iso, tgDay, sameDay, hallName, later, showBtn, whBtn, evBase, tgFlood, gnFacts, gnRun, subOn, NBSP, DAY_MS, unitWord, rackBoxes, invFeeds, invSlots, canAck, openAsset, tgTime, tgRow, tgOrder, sidePlace, schemBtn, invTarget, invBtn, inModel, hallOf, PLAN_IC };
})();
