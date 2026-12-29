# Data Centre schematic views

Anthony's `<eko-dc-schematic>` (version 2.0.0): the equipment schematic and the single line diagram, received 2026-12-28 as
"Schematic subApp", and the 3D model of the site, received 2026-12-29 as "Schematic subApp 3D model part.zip" (folder `viewer`).
Only the files these three need are here; the pages, tests and the sign-in page's build that came with them are left out.

- Build after any change: `npm run build:schematic` (writes `static/dashboard/modules/datacentre/schematic-views`).
- The page that shows it: `static/dashboard/modules/datacentre/schematic-views.js`.
- `network/eko_dc_network.json`: the 357 units, their connections and points.
- `data/site.js` (6.5 MB, the model itself: shapes, places, routes) is only in the static folder, exactly as received. To replace it, copy the new file there.

Our changes to that code, to repeat when a new version arrives:

1. `only="equipment"`, `only="single-line"` or `only="3d"` on the element: one drawing, without the switch to the others and without its own
   connection to a server (`component.js`, `app.js`, the last lines of `ui.css`). It can be changed while the drawing is open.
   `other` lists the drawings that have a page of their own now ("single-line 3d"): each gets a button in the details of a unit, and pressing it
   sends `schematic-other` with the drawing's name to the page.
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
9. Small windows, as in Studio on a laptop (a low and narrow one gets the title and the trace options on one line each, `eko-look.css`): the details stay at the side down to 640 px (`wide()` in `app.js`, `ui.css`, `faults.css`, `rack3d.js`),
   the margin around what is shown is at most a sixth of the free space (`viewOf` and `reveal` in `stage.js`; a fixed 60 px made the zoom negative
   and the drawing disappeared), the selected unit stays in view (`keep`), and the bar puts root causes of one kind together from three on.
   The row of places ("Whole site" to "Intake") shows all of them or says that there are more: short of room its buttons stand closer together,
   and what still does not fit is listed behind "More" (`row` and `places` in `app.js`). In the received version the last ones were cut off without a sign.
   The same for the figures under the drawing (`figures`): each name goes over its figure, and in a very small place whole figures leave, never half a number.
10. The note "Select a second unit" stands beside the details and the drawing leaves room for it. Cancelling, Esc or closing ends the question.
11. The 3D rack closes when the drawing changes. In Arabic it stands beside its panel instead of behind it, and its labels keep clear of the title and the buttons.
12. The details and the list of systems keep their scroll position when the dashboard draws its page again (`scrolled` in `app.js`).
13. Arabic: the texts of points 7 and 8 and five descriptions that were still English (`src/lang/ar.js`).

The 3D model (2026-12-29). The client's viewer is a page of its own around the same program; here it is a third drawing in the one program, so the selected unit,
the connections, a simulation and the FIN readings stay the same from page to page:

14. Two stages (`stages.flat` and `stages.model` in `app.js`). `T3` is the model while it shows. The page's files, `assets/model3d.js` and `data/site.js`,
    are loaded the first time it is opened (`getModel`). If the page was left while they were loading, `late` shows the model when it comes back.
    `model3d.js` is the client's `main.js` without its page. It takes the units, states and symbols from `app.js` (`window.EKO_DCS_PARTS`, see `shared` in the
    build script): a copy of its own would show other states than the drawings.
15. `viewer.css` is the client's without the rules for its page. The About text names our pages; it says that the layout is a concept and not surveyed.
16. Speed on a laptop without its own graphics card, two to five times the received version, each marked "EKO-DT" in `site.js` and `stage3d.js`:
    - the table of colours is read for each pixel, not for each corner;
    - every large unit has a light model for the distance. It is at most 1 cm off, keeps all lamps and screens, and is used only where that is less than half a pixel;
    - with a selection, only the lit units are drawn in full and drawn twice, not the whole site;
    - fewer pixels while it moves only where that makes it faster, and only for as long as it is needed (`pace`). In the received version one stall at the start
      made the picture coarse for good, because the flows count as movement.
17. `destroy` gives the graphics memory back (`forceContextLoss`), and in a tall, narrow window the camera may go further away, so the whole site fits.

FIN readings: `schematic-views.js` hands them over, each unit by its FIN record ID (`rid` in the network file) or by the points chosen
in Data Mapping > Data Centre Equipment for a unit with the drawing's name. Nothing else is matched by equipment name. A new unit in
FIN needs its record ID in the network file.
