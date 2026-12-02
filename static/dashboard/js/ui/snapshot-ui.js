/* EKO Ref 1.0: the bridge between Developer B's DashboardSnapshot / DashboardAction (src/lib/dashboard/contracts.ts, draft B01)
   and the inputs of the A modules (alarm-ui, popup-ui, overview-ui, card-ui, tabs-ui).
   - alarms(snap), assets(snap), activity(snap, equipmentId): the snapshot in the shapes the modules read;
   - action(detail): an 'eko-ui' detail as a DashboardAction body (the host adds projectId and revision), or null when the
     contract has no such action yet.
   Times the draft contract does not carry yet (ack time and person, back-to-normal time, shelved until) are read when B adds
   them as ackAt, ackBy, returnedAt, shelvedUntil; until then they are left out, never invented. Loaded as window.EKO_SNAP. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.EKO_SNAP = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  function ms(iso) { var t = Date.parse(iso); return isNaN(t) ? null : t; }
  function txt(l, lang) { return l ? (lang === 'ar' ? l.ar || l.en : l.en) : ''; }
  function orders(snap) { return (snap && snap.workOrders && snap.workOrders.state === 'ok' && snap.workOrders.orders) || []; }
  var WO_TYPE = { corrective: 'cm', preventive: 'pm' };
  var WO_STATE = { open: 'Open', assigned: 'Assigned', 'in-progress': 'In progress', closed: 'Closed' };

  function alarms(snap) {
    var wos = orders(snap);
    return ((snap && snap.alarms) || []).map(function (a) {
      var wo = wos.filter(function (o) { return o.alarmId === a.id && o.state !== 'closed'; })[0];
      var x = { id: a.id, asset: a.asset, sev: a.sev, raisedAt: ms(a.raisedAt), plainEn: txt(a.title, 'en'), plainAr: txt(a.title, 'ar'),
        ack: a.ack ? { at: ms(a.ackAt), by: a.ackBy || '' } : null, noShelve: a.canShelve === false, canAck: a.canAcknowledge !== false };
      if (a.state === 'returned') x.normal = ms(a.returnedAt) || true;
      if (a.state === 'shelved') x.shelved = { until: ms(a.shelvedUntil) };
      if (wo) x.wo = { id: wo.id, status: WO_STATE[wo.state] || wo.state };
      return x;
    });
  }

  function assets(snap) {
    var by = {};
    ((snap && snap.equipment) || []).forEach(function (e) {
      by[e.id] = { id: e.id, tag: e.id, nameEn: txt(e.displayName, 'en'), nameAr: txt(e.displayName, 'ar'), typeEn: txt(e.type, 'en'), typeAr: txt(e.type, 'ar'),
        level: txt(e.level, 'en'), levelAr: txt(e.level, 'ar'), modelGuid: e.modelGuid, modelEl: e.modelGuid ? undefined : false };
    });
    return by;
  }

  /* tabs-ui activityTab input for one unit: open orders, then the closed ones newest first. cafmLinked follows workOrders.state. */
  function activity(snap, equipmentId, lang) {
    var mine = orders(snap).filter(function (o) { return o.equipmentId === equipmentId; });
    var day = function (iso) { return (iso || '').slice(0, 10); };
    return {
      cafmLinked: !!(snap && snap.workOrders && snap.workOrders.state === 'ok'),
      open: mine.filter(function (o) { return o.state !== 'closed'; }).map(function (o) { return { id: o.id, type: WO_TYPE[o.type], state: WO_STATE[o.state] || o.state, raised: day(o.raisedAt) }; }),
      history: mine.filter(function (o) { return o.state === 'closed'; }).sort(function (a, b) { return (ms(b.closedAt) || 0) - (ms(a.closedAt) || 0); })
        .map(function (o) { return { id: o.id, date: day(o.closedAt), title: txt(o.title, lang), type: WO_TYPE[o.type] }; })
    };
  }

  /* 'eko-ui' detail -> DashboardAction body; null for actions the draft contract does not have */
  function action(d) {
    if (!d) return null;
    switch (d.action) {
      case 'card.open': return d.assetId ? { type: 'open-equipment', equipmentId: d.assetId } : null;
      case 'model.show': return d.assetId ? { type: 'focus-asset', equipmentId: d.assetId } : null;
      case 'alarm.ack': return d.alarmId ? { type: 'acknowledge-alarm', alarmId: d.alarmId } : null;
      case 'markers.toggle': return typeof d.on === 'boolean' ? { type: 'set-alarm-markers', visible: d.on } : null;
      case 'alarm.shelve': return d.alarmId ? { type: 'shelve-alarm', alarmId: d.alarmId, until: d.until } : null;
      case 'layer.set': return d.groupId ? { type: 'set-layer', groupId: d.groupId, visible: !!d.visible } : null;
      case 'layer.reset': return { type: 'reset-layers' };
      case 'preset.save': return d.name ? { type: 'save-layer-preset', name: d.name } : null;
      case 'preset.apply': return d.presetId ? { type: 'apply-layer-preset', presetId: d.presetId } : null;
      case 'preset.delete': return d.presetId ? { type: 'delete-layer-preset', presetId: d.presetId } : null;
      default: return null;
    }
  }

  return { alarms: alarms, assets: assets, activity: activity, action: action };
});
