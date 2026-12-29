# Data Centre schematic views

Anthony's `<eko-dc-schematic>` (version 2.0.0, received 2026-12-28 as "Schematic subApp"): the equipment schematic and the
single line diagram. Only the files these two need are here; the pages, tests and the sign-in page's build that came with it are left out.

- Build after any change: `npm run build:schematic` (writes `static/dashboard/modules/datacentre/schematic-views`).
- The page that shows it: `static/dashboard/modules/datacentre/schematic-views.js`.
- `network/eko_dc_network.json`: the 357 units, their connections and points.

Our changes to that code, to repeat when a new version arrives:

1. `only="equipment"` or `only="single-line"` on the element: one drawing, without the switch to the other and without its own
   connection to a server (`component.js`, `app.js`, the last lines of `ui.css`). It can be changed while the drawing is open.
   With the `other` attribute the button to the other drawing shows, and pressing it sends `schematic-other` to the page.
2. The two rack models are loaded as `.glb` files instead of text inside a script (`rack3d.js`, `app.js`).
3. A missing reading is never shown as 0, as a good state or as a stopped unit. A total without readings is –, one with gaps says "180 of 240 reporting",
   and PUE needs every rack (`total` and `part` in `state.js`). A unit without the reading that decides its state is "No status".
   "No chiller running" and the like are only said when every one of them has a state (`none` in `readAll`).
   The tests that came with it (`test/*.test.mjs` in the received folder) pass on this copy.
4. The EKO look is one file of its own, `src/eko-look.css`, added last by the build. Its colours come from the dashboard
   (`--dcs...` in `module.css`), so they follow its theme.
5. In Arabic the six group names of the Simple drawing are short ("UPS A"): the longer ones ran into each other (`src/lang/ar.js`).
6. `setValues(values, at)` takes the time the values were read, and `design()` goes back to the design values.
7. The fault view and "What if this stops?" (2026-12-29). The received folder mixes two dates: its calculation (`faults.js`, `state.js`,
   `values.js`, `stage.js`, `faults.css`) is from 24 December, but its `app.js`, `inspector.js` and `frame.html` are from 22 December, before the
   fault panel existed. That panel only came inside "EKO Data Center - All in One Schematic.html", and is written into our three files from there:
   the bar with the root causes (`#flt`), the Fault button, the "Root cause" and "Why it is in this state" cards, the simulation with Restore,
   charged or empty batteries, "Scenario result", and the cause of a real FIN fault. When the client's own newer files arrive, take those and repeat the points below.
   A simulation is only in the drawing: nothing is written to FIN.
8. In the fault view, a supply without readings is "no data", not "normal", and a unit without readings says that its state follows from the connections
   (`inspector.js`); `scenario` in `values.js` accepts units without any value, as in Live.
9. Small windows, as in Studio on a laptop: the details stay at the side down to 640 px (`wide()` in `app.js`, `ui.css`, `faults.css`, `rack3d.js`),
   the margin around what is shown is at most a sixth of the free space (`viewOf` and `reveal` in `stage.js`; a fixed 60 px made the zoom negative
   and the drawing disappeared), the selected unit stays in view (`keep`), and the bar puts root causes of one kind together from three on.
10. The note "Select a second unit" stands beside the details and the drawing leaves room for it. Cancelling, Esc or closing ends the question.
11. The 3D rack closes when the drawing changes. In Arabic it stands beside its panel instead of behind it, and its labels keep clear of the title and the buttons.
12. The details and the list of systems keep their scroll position when the dashboard draws its page again (`scrolled` in `app.js`).
13. Arabic: the texts of points 7 and 8 and five descriptions that were still English (`src/lang/ar.js`).

FIN readings: `schematic-views.js` hands them over, each unit by its FIN record ID (`rid` in the network file) or by the points chosen
in Data Mapping > Data Centre Equipment for a unit with the drawing's name. Nothing else is matched by equipment name. A new unit in
FIN needs its record ID in the network file.
