/* EKO-DT: the 3D model as a third drawing of the same program. This is the client's viewer/src/main.js without the page around it.
   It is built as a file of its own (assets/model3d.js) that is loaded only when the 3D model is opened, and then reads the model
   (data/site.js). The units, the states and the symbols are those of the drawings: the build takes these imports from app.js (EKO_DCS_PARTS). */
import { D, T, nameOf } from './data.js';
import { LY, view, live } from './views/common.js';
import { read } from './site.js';
import { Stage3D } from './stage3d.js';

const LEGEND = [['electrical', 'Electrical distribution', [['main', 'Main and backup supply'], ['A', 'Feed A'], ['B', 'Feed B'], ['mech', 'Mechanical supply']]], ['cooling', 'Mechanical cooling', [['gs', 'Glycol out'], ['gr', 'Glycol back'], ['air', 'Air']]], ['liquid', 'Liquid cooling', [['ls', 'Coolant to AI racks'], ['lr', 'Coolant back']]], ['it', 'IT equipment', []], ['operational', 'Operational dependencies', [['pair', 'Duty and standby']]], ['monitor', 'Monitoring relationships', [['read', 'Reading']]]];

window.EKO_DCS_MODEL = async () => {
  if (!window.DecompressionStream) throw new Error('This browser is too old for the 3D model. Chrome or Edge from 2023 or newer opens it.');
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('This browser cannot draw 3D here (WebGL 2 is switched off or not supported).');
  const site = await read(window.EKO_3D), H = site.H; window.EKO_3D = null;   /* its 6.5 MB of text are not needed any more */
  return {
    Stage: Stage3D, site, legend: LEGEND, sample: s => `<i class="s3 s3-${s}"></i>`,
    scene: () => ({ view, live, zones: [], caps: null, nodes: Object.keys(H.units).filter(id => D.eq.has(id)).map(id => ({ key: id, ids: [id], id, t: T(id), kind: 'box', name: nameOf(id), ly: LY[T(id)] })), lines: H.pieces.map(q => ({ st: q.y, ly: H.system[q.y], links: q.l, p: q.p, w: q.w })) }),
    keys: [['Drag', 'Turn the model'], ['Right drag', 'Move it'], ['Wheel', 'Zoom to the pointer'], ['Double-click', 'Go to a unit, or open a rack']],
    about: H.status === 'concept' ? 'This model has the same units and connections as the Equipment schematic. The layout is a concept: rooms and distances are not surveyed.' : 'This model has the same units and connections as the Equipment schematic. Positions come from the building model.',
  };
};
