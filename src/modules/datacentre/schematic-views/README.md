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
3. Where no unit of a group has a reading, its total is shown as – instead of 0 (`silent` in `state.js`, used in `app.js`, `inspector.js`
   and `views/common.js`). Anthony's own tests (`test/*.test.mjs` in his folder) pass on this copy.
4. The EKO look is one file of its own, `src/eko-look.css`, added last by the build. Its colours come from the dashboard
   (`--dcs...` in `module.css`), so they follow its theme.
5. In Arabic the six group names of the Simple drawing are short ("UPS A"): the longer ones ran into each other (`src/lang/ar.js`).
