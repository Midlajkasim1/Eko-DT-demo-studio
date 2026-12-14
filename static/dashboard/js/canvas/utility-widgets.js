/* Water and Gas use the same cards in the fixed page and in the widget canvas. */
(function(){
  'use strict';
  const K = window.EKO_CANVAS;
  if(!K) return;

  const tile = (id, setupGroup, desc, width) => ({
    id, setupId: id, setupGroup, title: id, desc,
    kind: 'tile', cat: 'kpi', size: { w: width, h: 3 }, min: { w: 2, h: 3 }, max: { w: 12, h: 6 },
  });
  const card = (id, part, desc, cat, w, h, min) => ({
    id, setupId: 'widget.' + id, setupGroup: 'cards', title: id, desc, part, cat,
    size: { w, h }, min, max: { w: 12, h: 24 },
  });

  function register(pageId, heading, source, readParts, rows){
    let memo;
    const parts = E => {
      if(!memo){
        memo = readParts(E);
        Promise.resolve().then(() => { memo = null; });
      }
      return memo;
    };
    let y = 0;
    const defaults = rows.flatMap(row => {
      let x = 0;
      const items = row.map(d => {
        const { w, h } = d.size;
        const item = { id: d.id, x, y, w, h };
        x += w;
        return item;
      });
      y += Math.max(...row.map(d => d.size.h));
      return items;
    });
    const widgets = rows.flat().map(d => ({
      ...d, source,
      render: E => {
        const p = parts(E);
        return d.part ? p[d.part] : p[d.setupGroup][d.id];
      },
    }));
    const esc = s => window.EKO_C.esc(s);
    K.register({
      pageId, version: 1, cats: ['kpi', 'chart', 'list'], widgets,
      defaults: { '*': defaults },
      head: E => `<span class="alcardt pgtitle">${esc(E.t(heading))}</span><span class="alcardm"> ${esc(E.t('pwSub'))}</span>`,
    });
  }

  register('water', 'wtHdrT', 'cv.src.water', E => window.EKO_A.waterParts(E), [
    [
      tile('wtToday', 'heroes', 'cv.util.today', 3),
      tile('wtAvg', 'heroes', 'wtAvgCap', 3),
      tile('wtTank', 'heroes', 'cv.util.tank', 3),
      tile('wtAutonomy', 'heroes', 'wtAutonomyCap', 3),
    ],
    [
      tile('wtCap', 'details', 'cv.util.capacity', 2),
      tile('wtVol', 'details', 'cv.util.volume', 2),
      tile('wtRefillFrequency', 'details', 'cv.util.refills', 3),
      tile('wtLeakStatus', 'details', 'cv.util.leak', 2),
      tile('wtLeakEvents', 'details', 'cv.util.leakHistory', 3),
    ],
    [
      card('wtDaily', 'daily', 'cv.util.history', 'chart', 7, 9, { w: 5, h: 6 }),
      card('waterAlarmsT', 'alarms', 'waterAlarmsFoot', 'list', 5, 9, { w: 4, h: 4 }),
    ],
  ]);

  register('gas', 'gasHdrT', 'cv.src.gas', E => window.EKO_A.gasParts(E), [
    [
      tile('kGasToday', 'heroes', 'cv.util.today', 4),
      tile('gasAvg7', 'heroes', 'gasAvg7Cap', 4),
      tile('gasMtd', 'heroes', 'cv.util.month', 4),
    ],
    [
      card('gasDailyT', 'daily', 'cv.util.history', 'chart', 7, 8, { w: 5, h: 6 }),
      card('gasAlarmsT', 'alarms', 'gasAlarmsFoot', 'list', 5, 8, { w: 4, h: 4 }),
    ],
    [card('gasBasis', 'basis', 'cv.util.basis', 'list', 12, 4, { w: 4, h: 4 })],
  ]);
})();
