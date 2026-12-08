/* Data Centre plug-in module (registered in src/modules/registry.ts). Loaded only for a project on the Data Centre
   template, after the page archetypes and before app.js. It adds its own words, menu entry, layouts and pages, and
   puts its Overview in place of the standard one; the shared dashboard files name none of them. "addon" keeps the
   menu entry only while Dashboard Setup lists it. Sample names and figures live in demo-data.js, never here. */
(function(){
  'use strict';
  const I = window.EKO_I18N, L = window.EKO_LAYOUTS, P = window.EKO_P;
  if(!I || !I.en || !I.ar || !L || !L.nav || !P) return;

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
    'dc.th.hotRose': '{rack} · {n} rose more than 5 K in 15 min',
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
    'dc.pc.boardIn': 'utility and generator',
    'dc.pc.boardKw': '{v} kW, not UPS backed',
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
    'dc.sl.lg.inf': 'dashed box: inferred from another point',
    'dc.sl.lg.hatch': 'hatched: not monitored, no position shown',
    'dc.sl.lg.rbi': 'R rectifier, B battery, I inverter',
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
    'dc.nav.triage': 'Alarm Center',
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
    'dc.tg.ackN': 'Acknowledge in EKO ({n})',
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
    'dc.pq.whTip': 'The Power events ladder of {t}',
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
    'dc.th.hotRose': '{rack} · {n} ارتفعت أكثر من 5 K خلال 15 دقيقة',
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
    'dc.pc.boardIn': 'المرافق والمولد',
    'dc.pc.boardKw': '{v} ك.و، دون دعم UPS',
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
    'dc.sl.lg.inf': 'مربع متقطع: مستنتج من نقطة أخرى',
    'dc.sl.lg.hatch': 'مظلل: غير مراقب، لا يظهر موضع',
    'dc.sl.lg.rbi': 'R مقوم، B بطارية، I عاكس',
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
    'dc.nav.triage': 'مركز الإنذارات',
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
    'dc.tg.ackN': 'إقرار في EKO ({n})',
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
    'dc.pq.whTip': 'تسلسل أحداث الطاقة عند {t}',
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
          { id: 'thermal', label: 'dc.nav.thermal', pageId: 'dc-thermal' }, { id: 'triage', label: 'dc.nav.triage', pageId: 'dc-triage' } ] });
  }
  L['dc-triage'] = { schemaVersion: 1, pageId: 'dc-triage', archetype: 'categoryLanding', site: 'marsa', askChips: [],
    widgets: [
      { id: 'summary', type: 'dcTriageSummary', grid: { x: 0, y: 0, w: 5, h: 12 } },
      { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, dock: 'full', timeline: false } },
      { id: 'panel', type: 'dcTriagePanel', grid: { x: 18, y: 0, w: 6, h: 12 } } ] };

  /* this module has its own Alarm Center page: while it is on, the standalone one leaves the menu, so there is one.
     Demo only: in Live the page is not configured yet, so the standalone list stays. */
  const chosen = ((window.INJECTED_PROJECT_CONFIG || {}).dashboard || {});
  const ownCentre = chosen.mode === 'demo' && (chosen.modules || []).includes('datacentre') && (!chosen.subpages || chosen.subpages.includes('datacentre.triage'));
  if(ownCentre){ const at = modules.findIndex(m => m.id === 'alarm-center'); if(at >= 0) modules.splice(at, 1); }

  /* Thermal sits over the model, as the Overview does: the chooser on the start side, the halls on the end side */
  L['dc-thermal'] = { schemaVersion: 1, pageId: 'dc-thermal', archetype: 'categoryLanding', site: 'marsa', askChips: [],
    widgets: [
      { id: 'summary', type: 'dcThermalSummary', grid: { x: 0, y: 0, w: 5, h: 12 } },
      { id: 'model', type: 'viewer3d', grid: { x: 5, y: 0, w: 13, h: 12 }, config: { markers: true, dock: 'full', timeline: false } },
      { id: 'panel', type: 'dcThermalPanel', grid: { x: 18, y: 0, w: 6, h: 12 } } ] };

  /* the module's own clicks; app.js adds them to its actions without replacing any of its own */
  window.EKO_PLUGIN_ACTS = Object.assign(window.EKO_PLUGIN_ACTS || {}, {
    dcHall: el => window.EKO.set({ dcHall: el.dataset.v || null, dcRow: null }),
    dcRow: el => window.EKO.set({ dcHall: el.dataset.hall || window.EKO.state.dcHall, dcRow: el.dataset.v || null }),
    /* Power chain: its tab, the rack trace (a select's change) and the drawing's zoom */
    dcPcTab: el => window.EKO.set({ dcPcTab: el.dataset.v }),
    dcTrHall: el => window.EKO.set({ dcTrHall: el.value || null, dcTrRow: null, dcTrace: null }),
    dcTrRow: el => window.EKO.set({ dcTrRow: el.value || null, dcTrace: null }),
    dcTrRack: el => window.EKO.set({ dcTrace: el.value || null }),
    dcTrClear: () => window.EKO.set({ dcTrace: null, dcTrHall: null, dcTrRow: null }),
    dcOpenRack: el => { const E = window.EKO; E.state.dcHall = el.dataset.hall; E.state.dcRow = el.dataset.row; E.go('dc-thermal', 'datacentre', 'thermal'); },
    dcZoom: el => { const z = window.EKO.state.dcZoom || 1, v = el.dataset.v;
      window.EKO.set({ dcZoom: v === 'in' ? Math.min(3, z * 1.25) : v === 'out' ? Math.max(0.5, z / 1.25) : 1 }); },
    /* the drawing's side card: a node's or a hall's, one at a time */
    dcNode: el => window.EKO.set({ dcNd: el.dataset.v, dcHc: null }),
    dcHallCard: el => window.EKO.set({ dcHc: el.dataset.v, dcNd: null }),
    dcCardClose: () => window.EKO.set({ dcNd: null, dcHc: null }),
    /* the page has no model of its own: the Overview opens, then the camera moves */
    dcShow: el => { const E = window.EKO, id = el.dataset.asset;
      E.go(E.overviewId(), 'overview', null);
      setTimeout(() => { if(window.EKO !== E) return; E.set({ assetSel: id, paint: id }); E.engine.flyTo(id); }, 700); },
    dcHcThermal: el => { const E = window.EKO; E.state.dcHall = el.dataset.v; E.state.dcRow = null; E.go('dc-thermal', 'datacentre', 'thermal'); },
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
  const demo = setup.mode === 'demo' ? window.EKO_DC_DEMO : null;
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
  const goAlarms = () => subOn('triage') ? 'data-act="goSub" data-mod="datacentre" data-sub="triage" data-page="dc-triage"'
    : 'data-act="goMod" data-mod="alarm-center" data-page="alarm-center"';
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
    const head = `<div class="dcH"><span>${esc(E.t('dc.red.t'))}</span>${info(E, [E.t('dc.red.i')], 'dc-red')}</div>`;
    if(!dc) return `<section class="dcRed">${head}<p class="dcNone">${esc(E.t('dc.none'))}</p></section>`;
    const items = dc.redundancy.map(group => {
      const alarm = worst(active(E).filter(a => group.assets.includes(a.asset)));
      return { id: group.id, tone: alarm ? alarm.sev : group.spare >= 1 ? 'ok' : 'neutral', note: word(E, group) };
    });
    const single = dc.halls.filter(h => h.feeds.length < 2);
    items.push({ id: 'halls', tone: single.length ? 'neutral' : 'ok', note: single.length
      ? single.map(h => t(E, 'dc.red.single', { hall: word(E, h), feed: h.feeds })).join(', ') : E.t('dc.red.dual') });
    const above = dc.halls.reduce((sum, h) => sum + (h.racksAbove || 0), 0);
    return `<section class="dcRed">${head}<ul>${items.map(item =>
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
      if(!f) return `<div class="dcFig" data-fig="${id}"><span class="dcFigL">${label}</span><span class="dcFigV dcNone">${esc(E.t('dc.none'))}</span></div>`;
      const unit = unitWord(E, f.unit);
      const value = f.value == null ? `<b>${esc(word(E, f, 'text'))}</b>` : `<b>${esc(num(f.value, f.decimals))}</b>${unit ? ' <small>' + esc(unit) + '</small>' : ''}`;
      const tone = id !== 'inlet' ? '' : f.value > dc.band.allowableC ? 'critical' : f.value > dc.band.recommendedC[1] ? 'high' : '';
      return `<div class="dcFig" data-fig="${id}">
        <span class="dcFigL">${tone ? `<span class="dcDot" data-tone="${tone}" aria-hidden="true"></span>` : ''}${label}</span>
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

  function notNormal(E){
    const rows = notNormalRows(E);
    const mark = r => r.type === 'alarm' ? priority(r.alarm)
      : r.type === 'work' ? `<span class="dcPlanned">${esc(E.t('dc.nn.planned'))}</span>` : '<span class="ekPriIc" aria-hidden="true"></span>';
    const body = rows.map(r => `<button type="button" class="ekNNRow" data-row="${r.type}"${r.type === 'shelved' ? ' data-shelved="1"' : ''} ${openAsset(r.asset)}>${mark(r)}
      <span class="ekNNName" dir="ltr">${esc(r.asset)}</span><span class="ekNNWhat"${r.wo ? ` title="${esc(r.wo)}"` : ''}>${esc(r.what)}</span><span class="ekNNTime">${esc(r.time)}</span></button>`).join('');
    return `<section class="ekNN dcNN"${C().kpiAttrs ? C().kpiAttrs('widget.overview.alarmsPanelT') : ''}>
      <h3 class="ovtitle"><span data-dashboard-kpi-label>${esc(E.t('dc.nn.t'))}</span><b class="ekNNCount">${rows.length}</b>${info(E, [E.t('dc.nn.i')], 'dc-nn')}</h3>
      ${body || `<p class="ekNNNone">${esc(E.t('dc.nn.none'))}</p>`}</section>`;
  }

  /* ------------------------------------------------------------- data halls */
  function hallCard(E, hall){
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
        ${single && !hall.planned ? `<span class="dcFeed">${esc(t(E, 'dc.h.one', { feed: hall.feeds }))}</span>` : ''}${info(E, lines, 'dc-hall-' + hall.id)}</div>
      <div class="dcHallV"><b>${esc(num(hall.itKw))}</b> / ${esc(num(hall.capKw))} ${esc(E.t('dc.u.kW'))}</div>
      <div class="dcBar" aria-hidden="true"><i style="inline-size:${share.toFixed(1)}%"></i></div>
      <div class="dcHallL"${hall.inletC > dc.band.recommendedC[1] ? ' data-hot="1"' : ''}>${esc(line)}</div></div>`;
  }

  function halls(E){
    const dc = E.data.dataCentre;
    return `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.h.t'))}</span>${info(E, [E.t('dc.h.i')], 'dc-halls')}</div>
      ${dc ? dc.halls.map(h => hallCard(E, h)).join('') : `<p class="dcNone">${esc(E.t('dc.none'))}</p>`}</div>`;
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
    return `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.al.t'))}</span></div>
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
      .concat((dc.work || []).map(w => `<button type="button" class="dcBanItem" ${openAsset(w.asset)}><span class="dcPlanned">${esc(E.t('dc.pc.planned'))}</span><span dir="ltr">${esc(w.asset)} ${esc(w.wo)}</span></button>`));
    if(!items.length){
      const state = dc.redundancy.map(g => E.t('dc.red.' + g.id) + ' ' + nowText(E, g)).concat(E.t('dc.pc.hallsT') + ' ' + hallFeeds(E)).join('; ');
      return `<div class="dcBanner" data-sev="ok">${esc(t(E, 'dc.pc.normal', { s: state }))}</div>`;
    }
    return `<div class="dcBanner" data-sev="${alarms.length ? esc(alarms[0].sev) : 'planned'}">${items.join('')}</div>`;
  }

  /* one tile per redundancy group: neutral with its words; coloured, and opening the record, while an alarm stands on it */
  function powerTiles(E){
    const dc = E.data.dataCentre;
    const tile = (id, text, note, alarm) => `<div class="dcTile"${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}>
      <div class="dcH"><span>${esc(E.t(id))}</span>${info(E, [note], 'dc-pc-' + id)}</div>
      ${alarm ? `<button type="button" class="dcTileV" ${openAsset(alarm.asset)}>${esc(text)}</button>` : `<p class="dcTileV">${esc(text)}</p>`}</div>`;
    return `<div class="dcTiles">${dc.redundancy.map(g => tile('dc.red.' + g.id, nowText(E, g), word(E, g), worst(active(E).filter(a => g.assets.includes(a.asset)))))
      .join('')}${tile('dc.red.halls', hallFeeds(E), E.t('dc.h.i'), null)}</div>`;
  }

  /* the drawing: five columns left to right in both languages (a power flow drawing), in one SVG */
  const COLS = ['sources', 'transfer', 'ups', 'pdu', 'halls'];
  const W = 1040, TOP = 34, NODE_W = 184, LINE = 15, GAP = (W - NODE_W) / (COLS.length - 1);
  function nodeLines(E, n, tr){
    const dc = E.data.dataCentre, work = (dc.work || []).find(w => w.asset === n.id);
    if(n.kind === 'gens'){
      const g = dc.power.gens;
      return [t(E, 'dc.pc.gens', { r: g.ready, n: g.total }), t(E, 'dc.pc.gensState', { s: g.spare })];
    }
    if(n.kind === 'hall'){
      const h = dc.halls.find(x => x.id === n.hall);
      return [word(E, h), h.feeds.length < 2 ? t(E, 'dc.pc.hallOne', { v: num(h.itKw), f: h.feeds }) : t(E, 'dc.pc.of', { v: num(h.itKw), c: num(h.capKw) })]
        .concat(tr && tr.hall === n.hall ? [tr.rack.id] : []);
    }
    if(n.kind === 'board') return [E.t('dc.pc.board'), n.id + ': ' + E.t('dc.pc.boardIn'), t(E, 'dc.pc.boardKw', { v: num(n.kw) })];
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
  const markAt = (alarm, x, y) => alarm ? `<g transform="translate(${x},${y})"><circle r="9" class="dcNodeMark" data-sev="${esc(alarm.sev)}"/><text y="4" text-anchor="middle" class="dcNodeMarkT">!</text></g>` : '';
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
    const H = Math.max(560, ...height.map(h => h + 40)) + TOP;
    const pos = {};
    COLS.forEach((c, col) => {
      const { nodes, sizes } = box[col], free = (H - TOP - height[col]) / (nodes.length + 1);
      let y = TOP + free;
      nodes.forEach((n, i) => { pos[n.id] = { x: col * GAP, y, h: sizes[i], n }; y += sizes[i] + 14 + free; });
    });
    const links = P0.links.map(([from, to, state]) => {
      const a = pos[from], b = pos[to]; if(!a || !b) return '';
      const x1 = a.x + NODE_W, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2, mx = (x1 + x2) / 2;
      return `<path class="dcLink" data-state="${state || 'on'}"${pathAttr(tr, from + '>' + to)} d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`;
    }).join('');
    const nodes = Object.values(pos).map(({ x, y, h, n }) => {
      const alarm = worst(active(E).filter(a => a.asset === n.id));
      const work = (dc.work || []).find(w => w.asset === n.id);
      const lines = nodeLines(E, n, tr);
      const text = lines.map((l, i) => `<text x="${x + 10}" y="${y + 20 + i * LINE}" class="${i === 0 ? 'dcNodeT' : 'dcNodeS'}"${i === 0 && !n.kind ? ' data-tag="1"' : ''}>${rtl(E, esc(l))}</text>`).join('');
      let extra = '';
      if(n.kind === 'gens'){
        const top = y + 14 + lines.length * LINE;
        extra = g.units.map((u, i) => `<rect class="dcGen" data-act="dcNode" data-v="${esc(u.id)}"${E.state.dcNd === u.id ? ' data-sel="1"' : ''} x="${x + 10 + (i % 6) * 24}" y="${top + Math.floor(i / 6) * 22}" width="18" height="16" rx="2"><title>${esc(u.id)}</title></rect>`).join('')
          + g.notes.map((note, i) => `<text x="${x + 14}" y="${top + 58 + i * 2 * LINE}" class="dcNodeS" dir="ltr">• ${esc(note.asset)}</text><text x="${x + 22}" y="${top + 58 + LINE + i * 2 * LINE}" class="dcNodeS">${rtl(E, esc(word(E, note)))}</text>`).join('');
      }
      const act = n.kind === 'gens' ? '' : n.kind === 'hall' ? press(E, 'dcHallCard', n.hall) : press(E, 'dcNode', n.id);
      return `<g class="dcNode"${act} data-kind="${n.kind || 'unit'}"${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}${work ? ' data-work="1"' : ''}${n.kind === 'board' ? ' data-work="1"' : ''}${pathAttr(tr, n.id)}>
        <rect x="${x}" y="${y}" width="${NODE_W}" height="${h}" rx="6"/>${text}${extra}${markAt(alarm, x + NODE_W - 10, y - 6)}</g>`;
    }).join('');
    const heads = COLS.map((c, col) => `<text x="${col * GAP}" y="14" class="dcColT">${esc(E.t('dc.pc.col.' + c).toLocaleUpperCase())}</text>`).join('');
    return `<svg class="dcChain" dir="ltr"${tr ? ' data-trace="1"' : ''} ${zoomStyle(E, 900)} viewBox="-4 0 ${W + 8} ${H}" role="img" aria-label="${esc(E.t('dc.pc.title'))}">${heads}${links}${nodes}</svg>`;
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
  function legend(E){
    const sw = k => `<span class="dcSw" data-band="${k}"><i></i>${esc(E.t('dc.th.band.' + k))}</span>`;
    return `<section class="dcLeg"><div class="dcH"><span>${esc(E.t('dc.th.legend'))}</span>${info(E, [E.t('dc.th.legendI')], 'dc-th-leg')}</div>
      <div class="dcSws">${['ok', 'high', 'crit', 'low'].map(sw).join('')}<span class="dcSw" data-band="stale"><i></i>${esc(E.t('dc.th.stale'))}</span><span class="dcSw dcRoseSw"><i></i>${esc(E.t('dc.th.rose'))}</span></div></section>`;
  }
  function thermalChooser(E){
    const dc = E.data.dataCentre, sel = E.state.dcHall && dc.halls.find(h => h.id === E.state.dcHall);
    if(!sel) return `<div class="dcHallList">${dc.halls.map(h => {
      const th = thermalOf(E, h.id), racks = th ? racksOf(th) : [];
      const over = racks.filter(k => !k.stale && k.inletC > dc.band.recommendedC[1]).length;
      const top = Math.max(...racks.filter(k => !k.stale).map(k => k.inletC));
      return `<button type="button" class="dcHallRow" data-act="dcHall" data-v="${esc(h.id)}" data-sev="${hallTone(E, h.id)}">
        <span class="dcHallRowN">${esc(word(E, h))}</span><b>${esc(num(top, 1) + ' ' + unitWord(E, '°C'))}</b>
        <span class="dcHallRowS">${esc(over ? t(E, 'dc.h.over', { n: over }) : E.t('dc.th.within'))}</span></button>`;
    }).join('')}</div>`;
    const th = thermalOf(E, sel.id), row = th && th.rows.find(r => r.id === E.state.dcRow);
    const crumbs = `<p class="dcCrumb"><button type="button" class="dcBack" data-act="dcHall" data-v="">${esc(E.t('dc.th.site'))}</button> › <b>${esc(word(E, sel))}</b></p>`;
    const chips = th ? `<div class="dcChips">${th.rows.map(r => `<button type="button" class="dcChip" data-act="dcRow" data-v="${esc(r.id)}" aria-pressed="${!!row && row.id === r.id}">${esc(r.id)}</button>`).join('')}</div>` : '';
    const racks = row ? `<div class="dcRackGrid" role="list" aria-label="${esc(t(E, 'dc.th.row', { r: row.id }))}">${row.racks.map(k => `<button type="button" role="listitem" class="dcRack" data-band="${band(E, k)}"${k.rose ? ' data-rose="1"' : ''} ${openAsset(k.id)} title="${esc(k.id)}">
        <span dir="ltr">${esc(k.id.slice(-3))}</span><b>${k.stale ? '--' : esc(num(k.inletC, 1))}</b></button>`).join('')}</div>`
      : `<p class="dcNone">${esc(E.t('dc.th.chooseRow'))}</p>`;
    return crumbs + chips + racks;
  }
  function hotSpots(E){
    const rows = hotRows(E), dc = E.data.dataCentre;
    return `<section class="dcHot"><h3 class="dcHotT">${esc(E.t('dc.th.hot'))}</h3>${rows.length ? rows.map(r => {
      const hall = dc.halls.find(h => h.id === r.hall);
      return `<button type="button" class="dcHotRow" data-act="dcRow" data-hall="${esc(r.hall)}" data-v="${esc(r.row)}" data-sev="${band(E, r.top) === 'crit' ? 'critical' : 'high'}">
        <span>${esc(t(E, 'dc.th.hotRow', { hall: word(E, hall), r: r.row }))}</span><b>${esc(num(r.top.inletC, 1) + ' ' + unitWord(E, '°C'))}</b>
        <span class="dcHallRowS" dir="auto">${esc(r.rose ? t(E, 'dc.th.hotRose', { rack: r.top.id, n: r.rose }) : r.top.id)}</span></button>`;
    }).join('') : `<p class="dcNone">${esc(E.t('dc.th.noHot'))}</p>`}</section>`;
  }
  P.WIDGETS.dcThermalSummary = E => {
    const dc = E.data.dataCentre;
    const inner = dc && dc.thermal ? thermalChooser(E) + legend(E) + hotSpots(E) : `<p class="dcNone">${esc(E.t('dc.none'))}</p>`;
    return C().summaryShell(E, E.t('dc.th.t'), `<div class="dcThermal">${inner}</div>`);
  };

  function hallDetail(E, hall){
    const dc = E.data.dataCentre, th = thermalOf(E, hall.id), racks = th ? racksOf(th).filter(k => !k.stale) : [];
    const over = racks.filter(k => k.inletC > dc.band.recommendedC[1]).length;
    const limit = dc.thermal.supplyLimitC;
    const line = (key, value, tone) => `<div class="dcKv"${tone ? ` data-sev="${tone}"` : ''}><span>${esc(E.t(key))}</span><b>${esc(value)}</b></div>`;
    return `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(word(E, hall))}</span>
        <button type="button" class="dcBack" data-act="dcHall" data-v="">${esc(E.t('dc.th.site'))}</button></div>
      ${line('dc.th.supply', t(E, 'dc.th.supplyV', { v: num(th.supplyC, 1), l: num(limit, 1), s: E.t(th.supplyC > limit ? 'dc.th.above' : 'dc.th.below') }), th.supplyC > limit ? 'high' : '')}
      ${line('dc.th.it', num(hall.itKw) + ' ' + E.t('dc.u.kW'))}
      ${line('dc.th.worst', num(Math.max(...racks.map(k => k.inletC)), 1) + ' ' + unitWord(E, '°C'), over ? 'high' : '')}
      ${line('dc.th.over', String(over))}
      ${line('dc.th.chillers', t(E, 'dc.th.of', { a: dc.thermal.chillers.running, b: dc.thermal.chillers.total }))}
      ${line('dc.th.dew', E.t('dc.th.notMetered'))}
      ${word(E, th, 'note') ? `<p class="dcMeta">${esc(word(E, th, 'note'))}</p>` : ''}</div>`;
  }
  P.WIDGETS.dcThermalPanel = E => {
    const dc = E.data.dataCentre, sel = dc && E.state.dcHall && dc.halls.find(h => h.id === E.state.dcHall);
    const body = !dc ? `<p class="dcNone">${esc(E.t('dc.none'))}</p>`
      : sel ? hallDetail(E, sel)
      : `<div class="alcard dcCard"><div class="dcH"><span class="alcardt">${esc(E.t('dc.th.pick'))}</span></div>
          ${dc.halls.map(h => hallCard(E, h).replace('<div class="dcHall"', `<div class="dcHall dcPick" data-act="dcHall" data-v="${esc(h.id)}" role="button" tabindex="0"`)).join('')}</div>`;
    return C().modShell(E, E.t(sel ? 'dc.th.hall' : 'dc.h.t'), '', C().mkEye ? C().mkEye(E) : '', body, 'alarms', true);
  };

  /* ------------------------------------------------------------ side cards */
  const later = (E, key) => `<button type="button" class="btnG btnSm" disabled title="${esc(E.t('dc.nd.later'))}">${esc(E.t(key))}</button>`;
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
      <button type="button" class="btnG btnSm" ${openAsset(id)}>${esc(E.t('dc.nd.details'))}</button>${later(E, 'dc.nd.schem')}${gen ? later(E, 'dc.nd.gens') : ''}
      ${shown ? '' : `<span class="dcNcNo">${esc(E.t('dc.nd.noObj'))}</span>`}</div>`;
    return cardOf(E, 'nd', `<p class="dcNcWho">${record ? `<button type="button" class="dcNcTag" dir="ltr" ${openAsset(id)}>${esc(id)}</button>` : `<b class="dcMono" dir="ltr">${esc(id)}</b>`} <span>${esc(what)}</span></p>
      ${lines.map(l => `<p class="dcNcLine">${esc(l)}</p>`).join('')}
      <p class="dcNcAl" data-sev="${esc(alarm ? alarm.sev : 'ok')}"><i aria-hidden="true"></i><span>${esc(alarm ? word(E, alarm, 'title') || word(E, alarm, 'plain') : E.t('dc.nd.none'))}</span></p>
      ${menu}<div class="dcNcBtns">${later(E, 'dc.nd.wi')}</div>`);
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
    const work = id => (dc.work || []).find(w => w.asset === id);
    const alarmOf = id => worst(active(E).filter(a => a.asset === id));
    const T = (x, y, inner, cls, anchor) => `<text x="${x}" y="${y}" class="${cls || 'dcNodeS'}"${anchor ? ` text-anchor="${anchor}"` : ''}>${rtl(E, inner)}</text>`;
    const ass = s => `<tspan class="dcAss">${esc(s)}</tspan> <tspan class="dcA">A</tspan>`;
    const seg = (d, st, key) => `<path class="dcSeg" data-state="${st}"${pathAttr(tr, key)} d="${d}"/>`;
    const dot = (x, y) => `<circle class="dcJoin" cx="${x}" cy="${y}" r="2.6"/>`;
    const sq = (x, y, cls, title) => `<rect class="${cls}" x="${x - 6}" y="${y}" width="12" height="12">${title ? `<title>${esc(title)}</title>` : ''}</rect>`;
    /* a box: its lines (already escaped), the first one the name; units open their record */
    const box = (n, x, y, w, lines, opts) => {
      const o = opts || {}, alarm = n.id && alarmOf(n.id), h = 10 + lines.length * 15;
      return `<g class="dcNode" data-kind="${o.kind || 'unit'}"${o.kind === 'hall' ? press(E, 'dcHallCard', o.hall) : press(E, 'dcNode', n.id)}${alarm ? ` data-sev="${esc(alarm.sev)}"` : ''}${o.dashed ? ' data-work="1"' : ''}${pathAttr(tr, o.key || n.id)}>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>${lines.map((l, i) => T(x + 8, y + 16 + i * 15, l, i === 0 ? 'dcNodeT' : 'dcNodeS')).join('')}${markAt(alarm, x + w - 8, y - 4)}</g>`;
    };
    const out = [];
    const Y = { mvBus: 88, lv: 166, gen: 184, ats: 204, atsBus: 256, ups: 268, rbi: 332, brk: 400, pdu: 420, hall: 480 };
    /* the utility, the MV breaker (not monitored) and the MV bus */
    const xA = Math.round(W * 0.27), xB = Math.round(W * 0.73);
    out.push(box(util, mid - 110, 6, 220, [esc(util.id), esc(t(E, 'dc.pc.of', { v: num(util.kw), c: num(util.capKw) }))]));
    out.push(seg(`M${mid},46 V58 M${mid},70 V${Y.mvBus}`, 'on', ''), `<rect class="dcHatch" x="${mid - 6}" y="58" width="12" height="12"/>`);
    out.push(T(mid - 14, 68, esc(t(E, 'dc.sl.mv', { v: num(util.kw) })), 'dcNodeS', 'end'), T(mid + 14, 68, ass(word(E, S, 'mvBreaker') || '')));
    out.push(seg(`M${xA},${Y.mvBus} H${xB}`, 'on', ''), dot(mid, Y.mvBus), T(xA - 8, Y.mvBus - 4, ass(t(E, 'dc.sl.mvBus', { kv: S.mvKv })), 'dcNodeS', 'end'));
    /* the two transformers and LV incomers, the LV board in two sections and its coupler */
    (S.tx || []).forEach((id, i) => {
      const x = i ? xB : xA, side = i ? 'end' : '', dx = i ? -16 : 16;
      out.push(dot(x, Y.mvBus), seg(`M${x},${Y.mvBus} V97 M${x},129 V140 M${x},152 V${Y.lv}`, 'on', ''),
        `<circle class="dcTx" cx="${x}" cy="106" r="9"/><circle class="dcTx" cx="${x}" cy="120" r="9"/>`, `<rect class="dcHatch" x="${x - 6}" y="140" width="12" height="12"/>`,
        T(x + dx, 106, ass(t(E, 'dc.sl.tx', { id, kv: S.mvKv, v: S.lvV })), 'dcNodeS', side), T(x + dx, 120, ass(E.t('dc.sl.txR')), 'dcNodeS', side),
        T(x + (i ? -12 : 12), 150, ass((S[E.lang === 'ar' ? 'incomersAr' : 'incomersEn'] || [])[i] || ''), 'dcNodeS', side), dot(x, Y.lv));
    });
    out.push(T(16, Y.lv - 6, esc(t(E, 'dc.sl.lv', { v: S.lvV }))), seg(`M16,${Y.lv} H${mid - 8} M${mid + 8},${Y.lv} H${W - 130}`, 'on', ''),
      `<rect class="dcHatch" x="${mid - 6}" y="${Y.lv - 6}" width="12" height="12"/>`, T(mid, Y.lv - 12, ass(S.coupler || ''), 'dcNodeS', 'middle'));
    /* the generators, their breaker (inferred from the transfer switches) and the generator bus, on standby */
    if(gens){
      const g = P0.gens, gx = W - 60;
      out.push(`<g${pathAttr(tr, gens.id)} class="dcGenSym"><circle cx="${gx}" cy="40" r="15"/>${T(gx, 45, 'G', 'dcNodeT', 'middle')}</g>`,
        T(gx - 24, 36, esc(t(E, 'dc.pc.gens', { r: g.ready, n: g.total })), 'dcNodeT', 'end'), T(gx - 24, 51, esc(E.t('dc.sl.standby')), 'dcNodeS', 'end'),
        seg(`M${gx},55 V112 M${gx},124 V${Y.gen}`, 'standby', ''), `<rect class="dcInf" x="${gx - 6}" y="112" width="12" height="12"/>`,
        T(gx - 14, 116, ass(S.genBreaker || ''), 'dcNodeS', 'end'), T(gx - 14, 131, esc(t(E, 'dc.sl.inferred', { a: ats.map(a => a.id).join(', ') })), 'dcNodeS', 'end'),
        seg(`M16,${Y.gen} H${gx}`, 'standby', ''), T(W - 16, Y.gen + 14, esc(E.t('dc.sl.genBus')), 'dcNodeS', 'end'));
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
      if(n.kind === 'board') out.push(seg(`M${cx},${Y.ats + 40} V${Y.ups}`, 'on', ''),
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
      const x = pduX[p.id], st = state(P0.links.find(l => l[1] === p.id)[0], p.id), w = work(p.id);
      out.push(sq(x, Y.brk, 'dcBrk' + (st === 'off' ? ' dcBrkOpen' : ''), E.t(st === 'off' ? 'dc.sl.open' : 'dc.sl.closed')), seg(`M${x},${Y.brk + 12} V${Y.pdu}`, st, ''));
      out.push(box(p, x - pduSlot / 2 + 8, Y.pdu, pduSlot - 16, [esc(p.id), esc(w ? w.wo : t(E, 'dc.sl.pdu', { v: num(p.kw), p: p.pct }))], { dashed: !!w }));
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
    return `<svg class="dcChain dcSl" dir="ltr"${tr ? ' data-trace="1"' : ''} ${zoomStyle(E, 900)} viewBox="0 0 ${W} ${Y.hall + 64}" role="img" aria-label="${esc(E.t('dc.sl.t'))}">${defs}${out.join('')}</svg>`;
  }
  const slLegend = (E, tr) => `<div class="dcLegend dcSlLeg"><span data-k="ass"><b>A</b> ${esc(E.t('dc.sl.lg.ass'))}</span><span data-state="on">${esc(E.t('dc.pc.leg.on'))}</span>
    <span data-state="standby">${esc(E.t('dc.pc.leg.standby'))}</span><span data-state="off">${esc(E.t('dc.pc.leg.off'))}</span><span data-k="read">${esc(E.t('dc.sl.lg.read'))}</span>
    <span data-k="inf">${esc(E.t('dc.sl.lg.inf'))}</span><span data-k="hatch">${esc(E.t('dc.sl.lg.hatch'))}</span><span>${esc(E.t('dc.sl.lg.rbi'))}</span><span>${esc(E.t('dc.sl.lg.tx'))}</span>${tr
    ? `<span data-state="pathA">${esc(E.t('dc.pc.leg.a'))}</span><span data-state="pathB">${esc(E.t('dc.pc.leg.b'))}</span>` : ''}</div>`;

  /* ----------------------------------------------------------- power events */
  /* the last 24 hours' events from the device logs, the latest first; its ladder, step by step, with each source */
  /* the logs count back from the present ten minutes, the grid the meters keep their 10 minute values on, so an event
     always falls in the same ten minutes of the Power quality page's harmonics */
  const tenNow = E => Math.floor(E.nowMs() / 600000) * 600000;
  /* an event's first step */
  const evBase = (E, ev) => tenNow(E) - ev.agoMin * 60000 + (ev.sec || 0) * 1000;
  /* a page of this module the project has switched off is not linked to */
  const subOn = id => { const m = L.nav.modules.find(x => x.id === 'datacentre'), s = m && (m.subs || []).find(x => x.id === id); return !!s && !s.locked; };
  function powerEvents(E){
    const dc = E.data.dataCentre, evs = dc.power.events || [];
    const head = `<div class="dcH"><span class="alcardt">${esc(E.t('dc.ev.t'))}</span>${info(E, [E.t('dc.ev.i')], 'dc-ev')}</div>
      <p class="dcMeta">${esc(!evs.length ? E.t('dc.ev.none') : evs.length === 1 ? E.t('dc.ev.n1') : t(E, 'dc.ev.n', { n: evs.length }))}</p>`;
    if(!evs.length) return `<div class="alcard dcCard dcEv">${head}</div>`;
    const ev = evs[0], base = evBase(E, ev);
    const at = s => base + s.at * 1000, fin = s => at(s) + s.fin * 1000, eko = s => Math.floor(fin(s) / 60000) * 60000 + 60000;
    const step = key => ev.steps.find(s => s.key === key) || ev.steps[0];
    const lost = step('lost'), back = step('utilBack'), tf = step('transfer'), rt = step('retransfer');
    const gap = back.at - lost.at, open = !E.state.dcEvShut, showed = !!E.state.dcEvShowed;
    const row = t(E, 'dc.ev.row', { a: ev.asset, d: t(E, 'dc.ev.dur', { m: Math.floor(gap / 60), s: gap % 60 }), f: hhmm(at(tf)), to: hhmm(at(rt)) });
    const pqRow = dc.pq && subOn('pq') ? pqRowOf(E, at(lost)) : null;
    const see = pqRow ? `<button type="button" class="btnG btnSm dcEvSee" data-act="dcPqSee" data-v="${esc(pqRow.id)}" data-tip="${esc(t(E, 'dc.ev.seePqTip', { t: hhmm(at(lost)) }))}">${esc(E.t('dc.ev.seePq'))}</button>` : '';
    const evRow = `<div class="dcEvLine"><button type="button" class="dcEvRow" data-act="dcEvLadder" aria-expanded="${open}" title="${esc(E.t(open ? 'dc.ev.close' : 'dc.ev.open'))}">
      <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="${open ? 'M4 6l4 4 4-4' : 'M6 4l4 4-4 4'}"/></svg><b class="dcMono">${hhmm(at(lost))}</b><span>${esc(row)}</span></button>${see}</div>`;
    if(!open) return `<div class="alcard dcCard dcEv">${head}${evRow}</div>`;
    let body = '';
    ev.steps.forEach((s, i) => {
      body += `<tr><td>${i + 1}</td><td>${esc(word(E, s))} ${info(E, [word(E, s, 'src')], 'dc-ev-' + s.key)}</td>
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
    return `<div class="alcard dcCard dcEv">${head}${evRow}
      <div class="dcEvTools"><p><b>${esc(E.t('dc.ev.title'))}</b>${info(E, [E.t('dc.ev.titleI')], 'dc-ev-t')}</p>
        <button type="button" class="btnG btnSm" data-act="dcEvShowed" aria-pressed="${showed}">${esc(E.t('dc.ev.showed'))}</button></div>
      <div class="dcEvWrap"><table class="dcLadder"><thead><tr>${cols}</tr></thead><tbody>${body}</tbody></table></div>
      <p class="dcEvFoot">${esc(E.t('dc.ev.foot'))}${info(E, [foot], 'dc-ev-foot')}</p></div>`;
  }

  /* ------------------------------------------------------------- the page */
  const PC_TABS = ['chain', 'single', 'events'];
  P.WIDGETS.dcPower = E => {
    const dc = E.data.dataCentre;
    const head = `<div class="pwheadrow"><span class="alcardt pgtitle">${esc(E.navName('datacentre', 'power'))}</span></div>`;
    if(!dc || !dc.power) return `<div class="pwarea dcPower" data-pg="dc-power">${head}<p class="dcNone">${esc(E.t('dc.none'))}</p></div>`;
    const tab = PC_TABS.includes(E.state.dcPcTab) ? E.state.dcPcTab : 'chain';
    const tr = tab !== 'events' && E.state.dcTrace ? traceOf(E, E.state.dcTrace) : null;
    const tabs = `<div class="pftabs dcTabs" role="tablist">${PC_TABS.map(id =>
      `<button type="button" class="pftab" role="tab" aria-selected="${id === tab}" data-act="dcPcTab" data-v="${id}">${esc(E.t('dc.pc.tab.' + id))}</button>`).join('')}</div>`;
    let card;
    if(tab === 'events') card = powerEvents(E);
    else {
      const single = tab === 'single';
      const side = E.state.dcHc ? hallSide(E, E.state.dcHc) : E.state.dcNd ? nodeCard(E, E.state.dcNd) : '';
      const chip = tr ? `<span class="dcTrChip"><b>${esc(E.t('dc.tr.chip'))}</b> <span dir="ltr">${esc(tr.rack.id)}</span>
        <button type="button" class="btnG btnSm" data-act="dcTrClear">${esc(E.t('dc.tr.clear'))}</button></span>` : '';
      card = `<div class="alcard dcCard dcPcCard"><div class="dcH dcPcHead"><span class="alcardt">${esc(E.t(single ? 'dc.sl.t' : 'dc.pc.title'))}</span>${info(E, [E.t(single ? 'dc.sl.i' : 'dc.pc.i')], single ? 'dc-sl' : 'dc-pc')}${chip}
          <span class="dcGrow"></span>${tracePicker(E, tr)}${zoomBar(E)}</div>
        <div class="dcPcBody"><div class="dcDrawWrap"${side ? ' data-card="1"' : ''}><div class="dcDraw">${single ? singleLine(E, tr) : powerDrawing(E, tr)}</div>${side ? `<div class="dcFloat">${side}</div>` : ''}</div>${tr ? traceCard(E, tr) : ''}</div>
        ${single ? slLegend(E, tr) : lineLegend(E, tr)}</div>`;
    }
    return `<div class="pwarea dcPower" data-pg="dc-power">${powerBanner(E)}${powerTiles(E)}${tabs}${card}</div>`;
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
    return `<section class="dcPqPan dcPqSyn"><h3 class="dcPqHd">${esc(E.t('dc.pq.syn'))}${info(E, [E.t('dc.pq.synI')], 'dc-pq-syn')}</h3>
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
    return `<section class="dcPqPan dcPqChart"><h3 class="dcPqHd">${esc(E.t('dc.pq.itic'))}${info(E, [t(E, 'dc.pq.iticI', { v: nom.v, hz: nom.hz })], 'dc-pq-itic')}<span class="dcPqYl">${esc(E.t('dc.pq.yAx'))}</span></h3>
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
      const what = lost != null && r.mem.some(x => Math.abs(x.t - lost) <= 2000)
        ? `<button type="button" class="btnG btnSm dcPqWh" data-act="dcPqWhat" data-tip="${esc(t(E, 'dc.pq.whTip', { t: hhmm(lost) }))}"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.6V8l2.4 1.6"/></svg>${esc(E.t('dc.pq.wh'))}</button>` : '';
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
    return `<section class="dcPqPan dcPqEv"><h3 class="dcPqHd">${esc(E.t('dc.pq.ev'))}${info(E, [t(E, 'dc.pq.evI', { hz: (pq.nominal || {}).hz || 50 })], 'dc-pq-ev')}</h3>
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
    return `<section class="dcPqPan dcPqHarm"><h3 class="dcPqHd">${esc(E.t('dc.pq.h'))}${info(E, [t(E, 'dc.pq.hI', { a: pcc ? pcc.id : '', v: rv, i: ri })], 'dc-pq-thd')}</h3>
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
  const tgAckAt = (E, ack) => { const ms = Date.parse(ack.at); return Number.isFinite(ms) ? tgTime(E, ms) : iso(E, ack.time || ''); };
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
  const cardHead = (E, title, meta, lines, key) => `<div class="dcH"><span class="alcardt">${esc(title)}</span>${meta ? `<span class="dcTgDim">${esc(meta)}</span>` : ''}<span class="dcGrow"></span>${lines ? info(E, lines, key) : ''}</div>`;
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
    return `<div class="dcTgCard" data-card="shelved" tabindex="-1">${cardHead(E, E.t('dc.tg.shT'), '', w ? [t(E, 'dc.tg.winI', span)] : null, 'dc-tg-win')}${rows}${held}</div>`;
  }
  const secs = (E, ms) => { const s = Math.round(ms / 1000); return s < 60 ? t(E, 'dc.tg.secs', { s }) : t(E, 'dc.tg.mins', { m: Math.floor(s / 60), s: s % 60 }); };
  function tgClearedCard(E, c){
    if(!c) return '';
    const rows = c.kinds.map(k => `<div class="dcTgSh">${priIc(E, k.sev)}<div>
        <p>${esc(E.t('dc.tg.cl.' + k.type))} ${k.assets.length > 4 ? `<span class="dcTgDim">${esc(t(E, 'dc.tg.clDev', { n: k.assets.length }))}</span>` : k.assets.map(tagBtn).join(' ')}${k.noteEn ? ` <span class="dcTgDim">(${esc(word(E, k, 'note'))})</span>` : ''}</p>
        <p class="dcTgDim">${esc(t(E, 'dc.tg.clRow', { f: iso(E, hhmmss(k.from)), to: iso(E, hhmmss(k.until)), d: secs(E, k.until - k.from) }))}</p></div></div>`).join('');
    return `<div class="dcTgCard" data-card="cleared" tabindex="-1">${cardHead(E, E.t('dc.tg.clT'), t(E, 'dc.tg.clMeta', { n: c.n, w: t(E, 'dc.tg.clBy', { t: clockAt(E, c.base) }) }), [E.t('dc.tg.clI')], 'dc-tg-clr')}${rows}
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
      <p class="dcTgDim">${esc(E.t('dc.inv.noDraw'))}</p><div class="dcTgActs"><button type="button" class="btnG btnSm" disabled title="${esc(E.t('dc.nd.later'))}">${esc(E.t('dc.inv.what'))}</button></div>`;
  }
  function invEvidenceStep(E, a){
    const dc = E.data.dataCentre, at = rackOf(E, a.asset), R = invReadings(E, a), unit = unitWord(E, '°C'), hi = dc.band.recommendedC[1];
    const rows = [['evIn', esc([R.top, R.mid, R.bot].join(' · ') + ' ' + unit)], ['evOut', esc(R.out + ' ' + unit)],
      ['evStr', esc(t(E, 'dc.inv.evStrV', { a: R.a, b: R.b }))], ['evFeeds', invFeeds(E, a)]];
    const ranked = dc.thermal.halls.find(h => h.hall === at.hall).rows.find(r => r.id === at.row).racks.filter(k => !k.stale).sort((p, q) => q.inletC - p.inletC);
    const rank = ranked.findIndex(k => k.id === a.asset) + 1;
    const found = [at.rack.stale ? t(E, 'dc.inv.fStale', { t: tgTime(E, Date.parse(a.silentSince) || raisedMs(a)), m: R.mid, b: R.bot, o: R.out })
        : t(E, at.rack.inletC > hi ? 'dc.inv.fTop' : 'dc.inv.fTopOk', { t: R.top, hi, m: R.mid, b: R.bot, o: R.out }),
      t(E, 'dc.inv.fSlots', { s: invSlots(E, a) }), t(E, 'dc.inv.fLoad', { k: R.kw, a: R.a, b: R.b }),
      rank ? t(E, 'dc.inv.fRank', { n: rank, m: ranked.length, r: iso(E, at.row) }) : ''].filter(Boolean);
    const wos = invOrders(E, a);
    const orders = wos.list.length ? `<ul class="dcInvWos">${wos.list.map(o => `<li><span class="dcMono" dir="ltr">${esc(o.id)}</span><span>${esc(o.name)}</span><span class="dcTgChip">${esc(o.state)}</span>${o.cm ? `<span class="dcTgDim">${esc(t(E, 'dc.inv.rep', { d: invLength(E, o.closed - o.opened) }))}</span>` : ''}</li>`).join('')}</ul>`
      + (wos.n ? `<p class="dcTgDim">${esc(t(E, wos.n === 1 ? 'dc.inv.mttr1' : 'dc.inv.mttr', { m: invLength(E, wos.mean), n: wos.n }))}</p>` : '')
      : `<p>${esc(E.t('dc.inv.woNone'))}</p>`;
    const box = (kindOf, title, html, extra) => `<section class="dcInvBox" data-k="${kindOf}"${extra || ''}><h5>${esc(title)}</h5>${html}</section>`;
    return box('read', t(E, 'dc.inv.evT', { t: tgTime(E, E.nowMs()) }), `<p class="dcTgDim">${esc(E.t('dc.inv.evSrc'))}</p><dl class="dcInvDl">${rows.map(([k, html]) => `<dt>${esc(E.t('dc.inv.' + k))}</dt><dd>${html}</dd>`).join('')}</dl>`)
      + box('find', E.t('dc.inv.find'), found.map(s => `<p>${esc(s)}</p>`).join(''), ` data-sev="${esc(tgSev(a))}"`)
      + box('proc', E.t('dc.inv.proc'), `<p class="dcTgDim">${esc(E.t('dc.inv.procI'))}</p><p>${esc(word(E, dc.procedures[invKind(a)]))}</p>`)
      + box('wo', E.t('dc.inv.woT'), orders)
      + `<div class="dcTgActs"><button type="button" class="btnG btnSm" ${openAsset(a.asset)}>${esc(E.t('dc.inv.rack'))}</button></div>`;
  }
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
    const inner = !dc ? `<p class="dcNone">${esc(E.t('dc.none'))}</p>` : `<div class="dcTgLeft">${info(E, [E.t('dc.tg.leftI')], 'dc-tg-left')}`
      + group(E.t('dc.tg.fSev'), chips('dcAlSev', s.dcAlSev, [['', E.t('dc.tg.all')], ['critical', E.t('dc.tg.crit'), 'critical'], ['high', E.t('dc.tg.high'), 'high'], ['medium', E.t('dc.tg.med'), 'medium']]))
      + group(E.t('dc.tg.fHall'), chips('dcAlHall', s.dcAlHall, [['', E.t('dc.tg.all')]].concat(dc.halls.map(h => [h.id, word(E, h, 'short') || word(E, h)]))))
      + group(E.t('dc.tg.fAck'), chips('dcAlAck', s.dcAlAck, [['', E.t('dc.tg.all')], ['un', E.t('dc.tg.unack')], ['ack', E.t('dc.tg.acked')]])) + tgHealth(E) + '</div>';
    return C().summaryShell(E, E.t('dc.tg.left'), inner) + (dc ? tgStrip(E) : '');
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
    const pop = !menu ? '' : `<div class="dcTgPop" role="menu">${target ? invBtn(E, target, 'btnG') : ''}${showBtn(E, a.asset)}${tgBtn('openAsset', a, E.t('dc.tg.details'), ' data-tab="alarms"')}${openRack}${canAck(E, a) ? tgBtn('dcAlAck', a, E.t('dc.tg.ack')) : ''}${a.wo && a.wo.id ? tgBtn('openAsset', a, t(E, 'dc.tg.openWo', { w: a.wo.id }), ' data-tab="alarms"') : ''}</div>`;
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
      ${g.kids.length > TG_FIRST ? `<p class="dcTgCount"><b>${g.kids.length}</b> ${toggle}${esc(E.t(open ? 'dc.tg.showFew' : 'dc.tg.showAll'))}</button></p>` : ''}`;
    const todo = g.kids.filter(a => canAck(E, a)), armed = E.state.dcAlArm === root.id;
    const target = invTarget(E, root);
    const inv = target ? `<span class="dcInvW">${invBtn(E, target, 'btnP')}${target === root ? '' : `<span class="dcTgDim">${esc(t(E, 'dc.inv.goSub', { a: iso(E, target.asset) }))}</span>`}</span>` : '';
    const actions = `<div class="dcTgActs">${inv}${todo.length ? `<button type="button" class="btnG btnSm" data-act="dcAlAckGroup" data-v="${esc(root.id)}" aria-pressed="${armed}">${esc(t(E, armed ? 'dc.tg.ackConfirm' : 'dc.tg.ackN', { n: todo.length }))}</button>` : ''}${showBtn(E, root.asset)}</div>`;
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
})();
