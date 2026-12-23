# Report Renewal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The layout report reads front page → solution and reasons → figures (location, detailed plan, layout, waves, anchoring, equipment) → design basis → appendix, with a source or an assumption mark for every number.

**Architecture:** `buildReportHtml` (sync, `src/ui/export/report.ts`) stays the single report builder and gets the map images in a new `figures` input. The images are prepared asynchronously in the toolbar's `printReport` by a new `prepareReportFigures` (injectable renderers, so its decisions are unit-tested). New pure modules: `siteMap.ts` (map figure plan + canvas renderer, reusing `waveMap.ts`'s tile helpers), `reportReasons.ts` (reasons and design basis rows), and `equipmentPlanSvg` in `planSvg.ts`.

**Tech Stack:** TypeScript (strict, `exactOptionalPropertyTypes`), React 19, Vitest (jsdom for UI), Playwright e2e (`e2e/smoke.cjs`).

**Spec:** `docs/superpowers/specs/2026-12-23-report-renewal-design.md`

## Global Constraints

- UI and report text in English (`src/i18n/en.ts`); conversation in Finnish.
- Lengths in m with 1 decimal, areas m² and counts as integers; wave heights 2 decimals (D54). Use the existing formatters (`formatLength`, `formatCount`, `formatEuro`, `formatKn` in `src/ui/format.ts`).
- Never claim technical or safety compliance. No report text may match `/\b(complies|compliant|compliance with|meets the (standard|requirement)|is safe|certified)\b/i`.
- Every number in the reasons, the figure captions and the design basis has a source (URL + reading date already in the data, a decision id of `docs/DECISIONS.md`, or a SPEC section) or the word "Assumption" / "ESTIMATE". Do not invent sources: cite only ids that exist (Task 4 tests this).
- Disclaimer on the first page and as the footer of every page (existing `printDocument`).
- Map attribution drawn on each map: OSM "© OpenStreetMap contributors" (U17), City of Helsinki `HEL_ATTRIBUTION` (U34).
- Tests never use the network; e2e answers map requests with a transparent PNG (I134).
- No new calculations; the report shows what the tool computes today.
- Decisions go to `docs/DECISIONS.md` (next free: D87, I140, U46). Commit after each task when `npx tsc --noEmit` and `npx vitest run` pass.

## Review Focus

1. A new project still on the start map (`map.startMap`, no water drawn): no location or plan map is drawn at Senate Square; both figures say "no position". (Task 1)
2. A site outside Helsinki: the plan figure is one line ("covers Helsinki only"), never an empty image. (Task 1)
3. A map service that does not answer: printing still happens after the tile timeout, and the figure says it could not be loaded. (Task 1, `renderMap` returning null)
4. No price list (`model === null`): no anchoring or equipment figure; each says why; the report still prints. (Task 5)
5. A large site (several km): the map figure stays within `MAX_FIGURE_TILES` tiles. (Task 2)

---

### Task 1: Figure preparation and its decisions

**Files:**
- Create: `src/ui/export/reportFigures.ts`
- Test: `src/ui/export/reportFigures.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type FigureMissing = 'noPosition' | 'outsideHelsinki' | 'noAnswer' | 'noFetches';
  export type MapFigure = { image: string } | { missing: FigureMissing };
  export interface ReportFigures { location: MapFigure; plan: MapFigure; waves: MapFigure }
  /** Position and whether the site outline can be drawn (map origin placed). Same rule as useSitePosition (U36). */
  export function reportPosition(project: Project): { position: { lat: number; lon: number } | null; origin: GeoOrigin | null };
  export interface FigureDeps {
    renderSite: (kind: 'location' | 'plan', project: Project, layout: Layout, position: { lat: number; lon: number }, origin: GeoOrigin | null) => Promise<string | null>;
    renderWaves: (project: Project, layout: Layout) => Promise<string | null>;
    lookupPlan: (lat: number, lon: number) => Promise<unknown[]>;
  }
  export async function prepareReportFigures(project: Project, layout: Layout, deps: FigureDeps): Promise<ReportFigures>;
  ```
- Consumes: `localToLatLon`, `GeoOrigin` (`src/state/geo.ts`), `centroid` (`src/engine/geometry.ts`).

- [ ] **Step 1: Write the failing tests** in `reportFigures.test.ts` (deps as `vi.fn` fakes):
  - `start map without water gives no position and no map calls`: project with `map: { ...DEFAULT_START_MAP-like, startMap: true }`, `site.water = []`, `waves.location = null` → `reportPosition(p).position === null`; `prepareReportFigures` → `location` and `plan` equal `{ missing: 'noPosition' }`; `renderSite` not called.
  - `placed map: location image and a plan when a plan area is found`: demo project with `map = { provider: 'osm', lat: 60.15, lon: 24.95, opacity: 1 }`, `lookupPlan` resolves `[{}]`, `renderSite` resolves `'data:L'` / `'data:P'` by kind → `{ location: { image: 'data:L' }, plan: { image: 'data:P' } }`; `renderSite` called with `origin` equal to the map.
  - `outside Helsinki`: `lookupPlan` resolves `[]` → `plan` is `{ missing: 'outsideHelsinki' }` and `renderSite` was called only for `'location'`.
  - `lookup or render fails`: `lookupPlan` rejects → `plan` `{ missing: 'noAnswer' }`; `renderSite` resolves `null` → `location` `{ missing: 'noAnswer' }`.
  - `waves`: `waves.autoFetch === null` → `{ missing: 'noFetches' }` and `renderWaves` not called; with an `autoFetch` and `renderWaves` resolving `'data:W'` → `{ image: 'data:W' }`.
  - `wave position only`: `map = null`, `waves.location = { lat: 61, lon: 25 }` → `reportPosition` gives that position and `origin === null`.
- [ ] **Step 2: Run** `npx vitest run src/ui/export/reportFigures.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `reportPosition` (entered wave position first, else centroid of the water area on a placed map, as `src/ui/sitePosition.ts`; `origin` = the map when placed) and `prepareReportFigures` (the three figures concurrently with `Promise.all`; any rejection → `noAnswer`).
- [ ] **Step 4: Run** the test file — Expected: PASS.
- [ ] **Step 5: Commit** `git add src/ui/export/reportFigures.ts src/ui/export/reportFigures.test.ts && git commit -m "Report figures: which maps can be drawn and why not"`

### Task 2: Site map figure (location and detailed plan)

**Files:**
- Create: `src/ui/export/siteMap.ts`
- Modify: `src/ui/export/waveMap.ts` (export `loadTile`; no behaviour change)
- Test: `src/ui/export/siteMap.test.ts`

**Interfaces:**
- Consumes: `worldPixel`, `MAX_FIGURE_TILES`, `loadTile` (`waveMap.ts`); `localToLatLon`, `osmTileUrl`, `TILE_PIXELS` (`src/state/geo.ts`); `baseTileUrl`, `planTileUrl`, `HEL_ATTRIBUTION` (`src/state/helsinki.ts`).
- Produces:
  ```ts
  export interface SiteMapPlan { width: number; height: number; zoom: number; tiles: { z: number; x: number; y: number; left: number; top: number }[];
    outlines: { kind: 'water' | 'pier' | 'access'; points: { x: number; y: number }[] }[]; marker: { x: number; y: number } }
  export function siteMapPlan(input: { position: { lat: number; lon: number }; origin: GeoOrigin | null; site: Site; layout: Layout;
    width?: number; height?: number; spanM: number; maxZoom?: number }): SiteMapPlan;
  export async function renderSiteMap(plan: SiteMapPlan, layers: ((t: { z: number; x: number; y: number }) => string)[], attribution: string[], timeoutMs?: number): Promise<string | null>;
  ```
  Defaults: `width` 1000, `height` 700, `maxZoom` 17. Location figure uses `spanM` 3000 and OSM; plan figure uses `spanM` = max(1.5 × site extent, 300) and layers `[baseTileUrl('helsinki-base'), planTileUrl]`.

- [ ] **Step 1: Write the failing tests** for `siteMapPlan`:
  - `centres the marker`: `marker` within 1 px of (`width/2`, `height/2`).
  - `the span fits`: at the chosen zoom the ground width of the image is ≥ `spanM`, and at zoom + 1 it would be < `spanM` (unless `maxZoom`).
  - `outlines only with an origin`: with `origin: null` `outlines` is `[]`; with the demo `rectBasin` and an origin, there is one `'water'` outline and one `'pier'` outline per pier (centreline start→end as 2 points).
  - `tile cap`: `spanM: 50000`, `width: 4000`, `height: 4000` → `tiles.length <= MAX_FIGURE_TILES`.
- [ ] **Step 2: Run** `npx vitest run src/ui/export/siteMap.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `siteMapPlan` (Web Mercator via `worldPixel`; lower the zoom until the tiles under the image are ≤ `MAX_FIGURE_TILES`) and `renderSiteMap` (draw each layer's tiles in order, then outlines: water blue line, piers dark 3 px lines, a red site marker, scale bar and north arrow as in `waveMap`'s overlay, attribution lines bottom right; `null` when no canvas context; when every tile of the first layer failed, return `null`). `renderSiteMap` is not unit-tested (jsdom has no canvas); the e2e covers it (Task 6).
- [ ] **Step 4: Run** the test file and `npx vitest run src/ui/export/waveMap.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Site map figure for the report: location and detailed plan"` (the three files).

### Task 3: Equipment plan drawing

**Files:**
- Modify: `src/ui/export/planSvg.ts`
- Modify: `src/i18n/en.ts`
- Test: `src/ui/export/report.test.ts` (new `describe('equipment plan (U46)')`)

**Interfaces:**
- Consumes: `EquipmentItem` (`src/engine/equipment.ts`); the drawing helpers `anchoringPlanSvg` uses.
- Produces: `export function equipmentPlanSvg(input: { site: Site; layout: Layout; items: readonly EquipmentItem[]; language: Language }): string` — an `<svg data-testid="equipment-plan">` like `anchoringPlanSvg`: piers and access pontoons, ladders as triangles, safety posts as squares, pedestals as circles, a legend with the count of each kind (`legend.ladder`, `legend.safetyPost`, `legend.pedestal`), scale bar and north arrow.

- [ ] **Step 1: Write the failing test** `draws every equipment item with its kind and counts in the legend`: with `model.estimate.equipment.items` of the report test's demo, the SVG contains `data-testid="equipment-plan"`, exactly `items.filter(k === 'ladder').length` elements with `class="eq-ladder"` (same for `eq-post`, `eq-pedestal`), and the legend text contains each count.
- [ ] **Step 2: Run** `npx vitest run src/ui/export/report.test.ts -t "equipment plan"` — Expected: FAIL.
- [ ] **Step 3: Implement** `equipmentPlanSvg` in `planSvg.ts` reusing the frame, scale bar and pier drawing of `anchoringPlanSvg`.
- [ ] **Step 4: Run** the test — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Equipment plan drawing for the report"`.

### Task 4: Reasons and design basis

**Files:**
- Create: `src/ui/export/reportReasons.ts`
- Modify: `src/i18n/en.ts`
- Test: `src/ui/export/reportReasons.test.ts`

**Interfaces:**
- Consumes: `CostModel` (`src/ui/costModel.ts`), `Project`, `Layout`, `fairwayWidthFor`, `waveInput`, the formatters.
- Produces:
  ```ts
  export interface ReasonRow { text: string; sources: string[] }          // sources: 'D27', 'SPEC §7', or a text already in the data
  export interface BasisRow { item: string; value: string; reason: string; source: string }
  export type BasisTopic = 'layout' | 'waves' | 'anchoring' | 'equipment' | 'cost';
  export function solutionReasons(project: Project, layout: Layout, model: CostModel | null, language: Language): ReasonRow[];
  export function designBasis(project: Project, layout: Layout, model: CostModel | null, language: Language): { topic: BasisTopic; rows: BasisRow[] }[];
  ```
- Rows to produce (value from the data; source as given; the implementer adds rows only with a source of the same kind):
  - Reasons: how the alternative was chosen — `preferredLayoutId === layout.id` → "chosen by the user", else "ranked k of n by the objective \"<objective name>\"" (SPEC §7; balanced also names the weights); berths and the berth target (`objective.targetBerths` or the classes' counts when `berthTarget === 'count'`); cost range VAT 0 % and per berth, marked ESTIMATE (price list); open items count (U38); a geometric fail says so first.
  - Layout: berth type (D33), fairway width = factor × longest boat, at least the minimum (D27; plus `param.assumption`), pier module lengths / series (D86).
  - Waves: highest Hm0 once a year and in 50 years, directions exceeding (D45, D84), or "not screened".
  - Anchoring: anchor system and anchors per line (D75), wave load source (D84; 2 kN/m minimum D76), friction coefficient (I82), chain stations at joints (D46), capacity factor (D64).
  - Equipment: ladder and safety post spacing and pedestal berths per item, values from `equipmentSpacing(model.priceList)` with the price list's parameter sources (D65).
  - Cost: contingency, overhead and VAT from the price list's parameters with their `source` texts.

- [ ] **Step 1: Write the failing tests:**
  - `every decision id cited exists`: collect `sources` and `source` of all rows for the demo (with and without a price list); every match of `/\b[DIU]\d+\b/` occurs in `readFileSync('docs/DECISIONS.md')` as `| <id> |`.
  - `no compliance claims`: no row text matches the Global Constraints regex.
  - `chosen or ranked`: with `preferredLayoutId = layout.id` the first reason contains "chosen by the user"; without it, for `project.layouts[1]`, it contains "ranked 2 of".
  - `no price list`: `designBasis(..., null, 'en')` has no `equipment` or `cost` topic, and the reasons say the cost is not estimated.
  - `lengths with one decimal`: the fairway width value matches `/^\d+\.\d m$/`.
- [ ] **Step 2: Run** `npx vitest run src/ui/export/reportReasons.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** both functions; all text through `en.ts` keys (`reasons.*`, `basis.topic.*`, `basis.reason.*`).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Reasons and design basis for the report"`.

### Task 5: The new report order

**Files:**
- Modify: `src/ui/export/report.ts`, `src/i18n/en.ts`
- Test: `src/ui/export/report.test.ts`

**Interfaces:**
- Consumes: `ReportFigures` (Task 1), `equipmentPlanSvg` (Task 3), `solutionReasons`, `designBasis` (Task 4), existing `waveHeightChartSvg`, `waveKeyFigures` (`waveReport.ts`).
- Produces: `ReportInput.figures: ReportFigures | null` (null = not prepared: every map figure shows the `noAnswer` line). Figure blocks are `<figure class="fig" data-testid="fig-<name>">` with `<figcaption>` holding what it shows, key numbers and `Basis:` lines; names `location`, `plan`, `layout`, `waves`, `anchoring`, `equipment`. A missing figure is `<p class="small" data-testid="fig-<name>-missing">` with the `figure.missing.<reason>` text: `noPosition` "No site position: place the site on the map or enter a position in Waves.", `outsideHelsinki` "No detailed plan data: the City of Helsinki service covers Helsinki only.", `noAnswer` "The map could not be loaded when the report was printed.", `noFetches` "No fetches looked up on the map (Waves → Look up fetches).", `noPriceList` "No price list: no anchoring or equipment plan.".

- [ ] **Step 1: Write the failing tests:**
  - `sections in the new order`: the `h2` texts of the demo report are, in order, `Summary`, `Solution and reasons`, `Figures`, `Design basis`, then the existing `Comparison`, `Inputs`, AS 3962, DBW, anchoring, cost headings in the appendix part, ending with the appendix heading.
  - `figures with images and missing lines`: with `figures = { location: { image: 'data:image/png;base64,L' }, plan: { missing: 'outsideHelsinki' }, waves: { missing: 'noFetches' } }` the HTML has `data-testid="fig-location"` with that `src`, `fig-plan-missing` with the Helsinki text, `fig-layout`, `fig-waves-missing`, `fig-anchoring`, `fig-equipment`.
  - `no price list`: `model: null` → `fig-anchoring-missing` and `fig-equipment-missing` with the `noPriceList` text; still contains the disclaimer twice.
  - Update the existing tests that depend on the old order or headings; keep their content checks.
- [ ] **Step 2: Run** `npx vitest run src/ui/export/report.test.ts` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the order of the spec (front page with key figures and the location image; "Solution and reasons" with `solutionReasons` and the existing open items; "Figures"; "Design basis" as one table per topic *Item · Value · Reason · Source*; the existing sections moved below under the appendix heading, unchanged inside). Add `figure`/`figcaption` print styles to `htmlDoc.ts` (`break-inside: avoid`).
- [ ] **Step 4: Run** `npx vitest run src/ui/export` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Report in the new order: solution and reasons, figures, design basis, appendix"`.

### Task 6: Printing with the maps, e2e and decisions

**Files:**
- Modify: `src/ui/panels/Toolbar.tsx` (`printReport`)
- Modify: `e2e/smoke.cjs` (the report step; a Helsinki plan check in the existing kartta.hel.fi steps)
- Modify: `docs/DECISIONS.md` (U46), `CHANGELOG.md`, `docs/HANDOFF.md`, `docs/KEHITYSEHDOTUKSET.md` (B8 done)

**Interfaces:**
- Consumes: `prepareReportFigures`, `siteMapPlan`/`renderSiteMap` (Tasks 1–2), `renderWaveMap`/`waveMapPlan` (as `WaveTool.print` uses them), `lookupPlanAt` (`helsinki.ts`), `buildReportHtml` with `figures`.

- [ ] **Step 1: Write the failing e2e checks** in the existing "Report (PDF)" step: the report HTML contains `data-testid="fig-layout"`, `fig-anchoring`, `fig-equipment` and either `fig-location` or `fig-location-missing`; in the Helsinki step (WMS/WFS routed), after placing the site on a plan area, printing gives `data-testid="fig-plan"` with an `<img src="data:image/png`.
- [ ] **Step 2: Run** `npm run build && node e2e/smoke.cjs` — Expected: FAIL at the new checks.
- [ ] **Step 3: Implement** `printReport`: set a "Preparing the report…" status (reuse the printing state pattern of `WaveTool`), `await prepareReportFigures(project, layout, { renderSite, renderWaves, lookupPlan })` with the real renderers (location: OSM `spanM` 3000; plan: Helsinki base + plan layers), then `printHtml(buildReportHtml({ ..., figures }))`.
- [ ] **Step 4: Run** `npx tsc --noEmit && npx vitest run && npm run build && node e2e/smoke.cjs` — Expected: all pass (re-run once if only the 2 s generation step fails: container load, I135).
- [ ] **Step 5: Write U46** in `docs/DECISIONS.md` (the new order, the figures and when each is missing, the reasons' rule "ranked k of n by the objective", sources only from the data or decision ids, the assumption about the reader), the CHANGELOG entry, HANDOFF (open task 2 done; next free D87, I140, U47) and B8 done in KEHITYSEHDOTUKSET.
- [ ] **Step 6: Commit** `git commit -m "Report prints with location, detailed plan and wave maps (U46)"` and push the branch.
