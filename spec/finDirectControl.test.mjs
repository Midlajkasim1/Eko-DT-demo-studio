import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

// The Studio talks to FIN from the browser (static/js/fin-direct.js) and stamps point control there, with the same class rule as
// backend/point_control.py. FIN names the Eko Hospital's units with a site prefix (HOSPITAL_FCU_01): the type is a whole word anywhere.
const src = fs.readFileSync(new URL('../static/js/fin-direct.js', import.meta.url), 'utf8')
const CLASS_RE = eval(src.match(/var CLASS_RE = (\/.*\/);/)[1])
const cls = n => (String(n).toUpperCase().match(CLASS_RE) || [])[1] || null

test('the unit type is a whole word anywhere in the FIN name, never part of another word', () => {
  assert.deepEqual(['FCU_01', 'HOSPITAL_FCU_01', 'HOSPITAL AHU_01', 'HOSPITAL_FAHU_01', 'MAHU-ANC09-BF-01', 'VAV_06', 'EXHAUST_FAN_04', 'CCTV_05', 'AHUB_1', 'SCHOOL_FCUX'].map(cls),
    ['FCU', 'FCU', 'AHU', 'FAHU', 'MAHU', 'VAV', null, null, null, null])
})
