# Data Centre schematic views

Anthony's `<eko-dc-schematic>` (version 2.0.0, received 2026-12-28 as "Schematic subApp"): the equipment schematic and the
single line diagram. Only the files these two need are here; his own pages, tests and the sign-in page's build are left out.

- Build after any change: `npm run build:schematic` (writes `static/dashboard/modules/datacentre/schematic-views`).
- The page that shows it: `static/dashboard/modules/datacentre/schematic-views.js`.
- `network/eko_dc_network.json`: the 357 units, their connections and points.

Our changes to his code, to repeat when he sends a new version:

1. `only="equipment"` or `only="single-line"` on the element: one drawing, without the switch to the other and without its own
   connection to a server (`component.js`, `app.js`, the last lines of `ui.css`). It can be changed while the drawing is open.
   With the `other` attribute the button to the other drawing shows, and pressing it sends `schematic-other` to the page.
2. The two rack models are loaded as `.glb` files instead of text inside a script (`rack3d.js`, `app.js`).
3. A missing reading is never shown as 0, as a good state or as a stopped unit. A total without readings is –, one with gaps says "180 of 240 reporting",
   and PUE needs every rack (`total` and `part` in `state.js`). A unit without the reading that decides its state is "No status".
   "No chiller running" and the like are only said when every one of them has a state (`none` in `readAll`).
   Anthony's own tests (`test/*.test.mjs` in his folder) pass on this copy.
4. The EKO look is one file of its own, `src/eko-look.css`, added last by the build. Its colours come from the dashboard
   (`--dcs...` in `module.css`), so they follow its theme.
5. In Arabic the six group names of the Simple drawing are short ("UPS A"): the longer ones ran into each other (`src/lang/ar.js`).
6. `setValues(values, at)` takes the time the values were read, and `design()` goes back to the design values.

FIN readings: `schematic-views.js` hands them over, each unit by its FIN record ID (`rid` in the network file) or by the points chosen
in Data Mapping > Data Centre Equipment for a unit with the drawing's name. Nothing else is matched by equipment name. A new unit in
FIN needs its record ID in the network file.
