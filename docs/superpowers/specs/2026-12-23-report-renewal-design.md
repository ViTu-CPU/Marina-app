# Report renewal: design (2026-12-23)

Approved by the owner on 2026-12-23 ("juu") as proposed in the conversation.

## Intent and why

The owner asked (HANDOFF, open tasks 2): the layout report should be *"selkeämpi ja ymmärrettävämpi;
kaikki lähteet ja perusteet miksi ratkaisu tehty; kuvat: satama alueen kartalla ja asemakaavassa
(kartta.hel.fi, vain Helsinki), eri suunnittelutasot omina kuvinaan (aalto, ankkurointi, varustus jne.)"*.

Today (demo `rectBasin`, 2026-12-23) the report is 9 A4 pages, mostly dense tables, in the order
summary, layout plan, comparison, inputs, AS 3962 / DBW checks, anchoring, cost, appendix. Sources exist
but are scattered (price sources and sizing notes in the appendix), and nowhere does it say in one place
why this alternative and this anchoring were chosen. There is no map figure unless the canvas shows a map,
no wave figure (only in the separate wave report) and no equipment figure.

The reader was not named (asked, not answered). **Assumption:** a reader who has to understand and
accept the proposal without the tool (the owner's client, board or the city), so the reasons and
figures come first and the detailed tables last.

## Goals

1. The report reads in this order: front page → solution and reasons → figures → design basis → appendix.
2. Every number in the solution, the figure captions and the design basis has its source (URL + reading
   date, a decision id of `docs/DECISIONS.md`) or is marked "Assumption" / "ESTIMATE".
3. Figures, each with a caption (what it shows, key numbers, "Basis" lines):
   site on an area map, the detailed plan (Helsinki), layout, waves, anchoring, equipment.

## Non-goals

- No new calculations or changed results: the report shows what the tool computes today.
- The separate wave report (Waves → Print) stays as it is.
- No Finnish report (D83: English only).

## Anti-goals

- Any wording that claims technical or safety compliance (CLAUDE.md). The disclaimer stays on the first
  page and as the footer of every page.
- A number without a source or an assumption mark.
- A figure that silently shows nothing: when a figure cannot be drawn (no position, outside Helsinki, map
  service not answering) the report says so in one line instead.

## Structure (as approved)

1. **Front page:** name, location (lat, lon, WGS 84), date, prepared by, disclaimer, key figures
   (as today), and a **location map**: OpenStreetMap around the site with the site outlined.
2. **Solution and reasons:** the chosen alternative and why, in plain sentences built from the data:
   berths against the target, cost range and per berth, open items, the objective weights, and a short
   comparison with the other alternatives (berths, cost, open items). Then the open items (as today, U38).
3. **Figures,** each its own block with a caption and "Basis" lines:
   - a. Location (area map, same as the front page but larger, or omitted from the front page: builder's call).
   - b. **Detailed plan:** the City of Helsinki up-to-date detailed plan (`avoindata:Ajantasa_asemakaava`)
     over a Helsinki base map with the layout outline; only when the site lies in a plan area
     (`lookupPlanAt`, WFS). Elsewhere one line: "No detailed plan data: the City of Helsinki service covers
     Helsinki only."
   - c. **Layout** (existing `layoutPlanSvg`).
   - d. **Waves:** the fetch-ray map (existing `renderWaveMap`) and Hm0 per direction, when the wave
     screening has fetches; else one line on what is missing.
   - e. **Anchoring** (existing `anchoringPlanSvg`).
   - f. **Equipment (new):** ladders, safety equipment posts and power/water pedestals from
     `equipmentPlan`, drawn on the layout like the anchoring plan, with counts and the spacing rules.
4. **Design basis by topic** (layout, waves, anchoring, equipment, cost): one table each,
   *item · value · reason · source*.
5. **Appendix:** today's detailed tables (inputs, AS 3962 and DBW notes, loads, sensitivity, bill of
   materials, price and product sources).

## Constraints

- Map figures are fetched in the browser when printing, as the wave report does (OSM tiles; Helsinki WMS
  for the plan; both send `access-control-allow-origin: *`, U17, U34). They need the network; without it
  the figure is replaced by its one-line note. Attribution is drawn on each map (OSM, City of Helsinki
  CC BY 4.0).
- The layout outline on a map needs the project's map origin (`project.map`, not the start map) and the
  Web Mercator scale of U15. With only a wave position the map shows a marker, not the outline.
- The report is built by `buildReportHtml` (sync) from data prepared in `printReport` (Toolbar, async):
  map images are rendered there and passed in, like `mapImage` in the wave report.
- The e2e answers map requests with a transparent PNG (I134); tests must not need the network.

## Approaches

- **A. Rebuild the existing report in place** (`report.ts`), new figure modules beside `planSvg.ts` and
  `waveMap.ts`, the map images prepared in `printReport`. One report, existing tests kept and extended.
  **Chosen:** it is what the approved structure describes and reuses every existing piece.
- B. A new short "summary report" beside the existing detailed one: two buttons, and the reasons and
  figures would be missing from the detailed one. Not chosen: the owner asked for the report to be clearer,
  not for a second one.
- C. PDF generated by a library or a server: the app is a static site (GitHub Pages) printing through the
  browser (U24). Ruled out.

## Left to the builder

- Wording of the "reasons" sentences, within goal 2 and the anti-goals.
- Page breaks, figure sizes and whether the front page carries the small map or only figure a.
- Map zoom and extent (e.g. the site plus a margin for the plan, a wider area for the location map).
- How the equipment figure marks the three kinds (shapes or colours, with a legend).
