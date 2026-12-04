/* Layout document: the Alarm Center (WP-CORE-07A), an add-on page. Archetype: categoryLanding (the model, and the Alarm Center in the right panel).
   It shows in the menu only on a project whose Dashboard Setup lists the module "alarm-center" (app.js navVisible). */
window.EKO_LAYOUTS = window.EKO_LAYOUTS || {};
window.EKO_LAYOUTS["alarm-center"] = {
  "schemaVersion": 1, "pageId": "alarm-center", "archetype": "categoryLanding", "site": "marsa",
  "askChips": ["chipEquip", "chipUnits", "!chipWaterwk"],
  "widgets": [
    { "id": "model", "type": "viewer3d", "grid": { "x": 0, "y": 0, "w": 18, "h": 12 }, "config": { "markers": true, "timeline": false } },
    { "id": "panel", "type": "alarmCenterPanel", "grid": { "x": 18, "y": 0, "w": 6, "h": 12 } }
  ]
};
