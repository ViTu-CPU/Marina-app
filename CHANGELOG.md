# Changelog

Notable changes to Marina Layout Planner. Decisions and assumptions behind each change are in
[docs/DECISIONS.md](docs/DECISIONS.md); earlier changes are in the git history and in DECISIONS.

## 2026-12-25 — Mobile use (U47)

### Added
- Phones (screens below 768 px wide): the panels stack with the wave panel first. On any touch screen the map
  takes taps (a little finger movement allowed), double-taps, one-finger panning and two-finger zoom.
- Tablets in portrait keep the side-by-side layout: the map is narrow there (known limitation).
- "Use my location" in the wave panel.
- On touch devices the reports open in a tab of their own with a "Print / Save as PDF" button.

## 2026-12-25 — Report renewal (U46)

### Changed
- The layout report opens with the summary, then **Solution and reasons**, **Figures** and **Design basis**;
  the detailed sections and the appendix follow.
- The layout and anchoring plans are among the figures, each with a caption and its basis.

### Added
- Figures: the site on an OpenStreetMap area map, over the City of Helsinki detailed plan (Helsinki only),
  the fetch rays and wave heights, and a new equipment plan (ladders, safety posts, pedestals).
- Design basis tables: value, reason and source per topic.
- "Preparing the report…" while the maps are drawn.

## 2026-12-22 — Development proposals, first round (I134–I139, U44–U45)

### Changed
- The disclaimer is shown once on screen (the footer); exported images still carry it (U44).
- The "Regenerate" hint names the inputs that changed, e.g. "Obstacles, Min fairway width (m)" (U45).
- Exports (CSV, DXF, berth list, report, BOM, mooring package, wave report) are loaded when used:
  the start-up bundle is 134 kB gzip instead of 186 kB (I137).
- The DXF draws the anchoring plan of the cost model instead of computing its own (I136).
- A pier saved with a preset series but no module lengths takes the preset's lengths (I138).

### Added
- Cost estimate note when a pier of its own modules is priced with the chosen series' modules (I138).
- A locked pier of a custom series shows its module lengths (I138).

### Tests
- The e2e uses no network: default answers for the services, a dead proxy for anything else (I134).
- CI runs the unit tests in parallel and the generation timing test alone (I135).

## 2026-12-21 — A pier's own pontoon series (D86)

### Added
- "Pontoon series" in the selection panel of a pier: the project's series, a preset or custom module lengths.
  A preset sets the pier's width and modules; a new width removes that pier's berths and fingers.
- "Series for new piers" below "Add pier": drawn piers take its width and snap to its modules, e.g. a
  20 m wide raft of 4 m modules beside 2.7 m piers.
- The pier's own series is used for its module joints, its "Modules" row, the anchoring lines at its
  joints, and its pontoons in the bill of materials and the DXF (the price-list series of its width;
  unpriced when there is none).

### Changed
- e2e: the reload step waits for the page load, not for network idle (the depth lookup can hang in the
  test browser).

## 2026-12-21 — Ice comparison reworded (D85)

### Changed
- The ice note no longer gives the bridge-foundation ice pressure in kN along the longest pontoon, which
  read as an anchor load; it says the value is a comparison per metre, not a load on the anchors.

## 2026-12-21 — The anchoring's wave load from the wave screening (D84)

### Changed
- The anchoring no longer puts AS 3962:2020's 2 kN/m structural minimum on every pontoon when a
  complete wave screening shows small waves: no wave load up to a 50-year Hm0 of 0.30 m (UFC 4-152-07
  6-3.4.7.2), linear to 2 kN/m at 0.60 m, in proportion above. The 2 kN/m is noted as applying to the
  pontoons and their connections. Without a complete screening, or with "minimum on every pontoon", the
  earlier rule (D76). A note asks for dynamic analysis above 0.46 m (UFC 4-159-03 Table 3-10).
- New anchoring inputs: "Wave load on the anchoring" and "50-year wave up to which the anchoring takes no
  wave load"; both in the project file (older files take the new defaults) and the manufacturer's package.

## 2026-12-21 — English only: Finnish translation removed (D83)

### Removed
- The Finnish UI and report translation (`i18n/fi.ts`, `ui/fiMessages.ts`, about 117 kB of source) and the
  EN/FI toggle in the toolbar. The UI, the reports and the exports are in English. Projects saved
  earlier open unchanged (the language was never stored in the project file).

## 2026-12-21 — Maximum wave height note, AS 3962:2020 4.8.2.1 (D82)

### Added
- The wave screening estimates the maximum wave height Hmax = 1.85 × Hm0 (AS 3962:2020 C4.8.2.2) and
  warns where it exceeds 1.5 × the "moderate" Hs criteria of Table 4.2 (4.8.2.1), by direction, heading
  and event. Shown in the Waves window and the wave report; the Hs checks and the protection advice
  are unchanged. AS 3962 criteria only.

## 2026-12-20 — Ice data, reported only (D81)

### Added
- Ice thickness in the anchoring parameters. With a thickness the anchoring plan shows orders of
  magnitude from Väylävirasto 86/2023: vertical ice load on a pile P = h² MN, thermal ice pressure on
  bridge foundations 50–100 kN/m for comparison, wind-driven ice about 1 kN/m per km of open water, and
  how ice acts on floating pontoons. Nothing of it enters the sizing.
- With the pontoons in the water over winter and no thickness, the plan asks for one and gives
  reference thicknesses (FMI 2022/23, Väylävirasto 86/2023).

## 2026-12-18 — AS 3962 checks on the 2020 edition (D80)

### Changed
- Gangway widths follow AS 3962:2020 Table 3.4 (at least 1.0 m up to 10 berths) in the check and the
  bill of materials; gangway slope at most 1:4 (Table 3.5); double berths 2 × beam + 1.5 m from 20 m and
  + 2.0 m from 30 m.
- The entrance note says the preferred width is the greater of 30 m and 6 B, and gives the narrowed
  section allowed at breakwaters (15 m or 3 B).
- The AS 3962 panel is titled AS 3962:2020 and says the checks cover the geometry only.

### Removed
- The DBW note on 36-inch gangways (AS 3962:2020 already asks for 1.0 m).

## 2026-12-18 — Walkway widths from AS 3962:2020, primary and secondary (D79)

### Changed
- The AS 3962 walkway check follows AS 3962:2020 Table 3.3: berth piers reached from an access pontoon
  are secondary walkways (1.8 m over 200 m), access pontoons and piers with their own gangway primary
  (2.4 m over 200 m), and a primary walkway is at least as wide as its gangway. The 2001 rule of 1.8 m
  over 100 m is gone.

## 2026-12-18 — Boat beams from AS 3962:2020 (D78)

### Changed
- The default boat classes take the monohull beams of AS 3962:2020 Table 3.2 (7 m 3.2 m, 9 m 3.7 m,
  12 m 4.3 m; 5 m 3.0 m, the table's 6 m value). Fewer berths fit: the demo projects' best
  alternatives drop from 373 to 299 and from 351 to 306 berths. Saved projects keep their beams.
- A new boat class starts with the table's beam, and the AS 3962 panel notes classes narrower than it.

## 2026-12-18 — Depth checks: yacht draughts from AS 3962:2020, 95th percentile (D77)

### Changed
- The depth checks at the berths and in the fairways take the yacht draughts of AS 3962:2020
  Table 3.1, 95th percentile column (12 m yacht 2.4 m, before 2.0 m from the 2001 edition). The
  average column can be chosen in the AS 3962 panel.

## 2026-12-18 — Test: demo timing measured without the parallel load (I133)

### Fixed
- The test that the demo projects generate in under 2 seconds no longer fails at random when all
  tests run at once: it takes the fastest of up to three runs. The 2-second limit is unchanged.

## 2026-12-18 — Anchoring: AS 3962:2020 wave minimum, 2 m between concrete anchors (D76)

### Changed
- The minimum wave load is never below 2 kN/m (AS 3962:2020 4.8.2.3); where the wave screening's
  50-year wave is above 0.6 m it is raised in proportion. A lower value only from your own analysis.
- Concrete anchors stay **2 m apart** concrete to concrete (setting): tandem anchors lie 2 m apart on
  their chain, and lines are added or tandems used only where the anchors fit. Anchors that still
  come too close are warned about.
- Lines that chains do not hold are listed in the bill of materials as anchors to be designed (no
  longer as pile anchors).

## 2026-12-17 — Anchoring: tandem anchors, insufficient lines, user-chosen guide piles (D75)

### Changed
- **Anchoring system** (Anchoring panel): chains with concrete anchors (default), chains or guide
  piles, or guide piles only. Guide piles are no longer added automatically.
- Where one 5 t anchor does not hold even with lines every 2 m, each line gets **2 anchors in
  tandem** joined by chain (warned; their capacity is an untested upper bound).
- Lines that chains do not hold even then are shown as **insufficient** (red, not priced, in the
  anchoring status and the summary) with the reason and the anchor mass per metre of pontoon.
- The minimum wave load scales with the wave screening's 50-year wave height (full 2 kN/m from
  0.6 m), when every direction with open water has an estimate.
- Anchor chains are at least 20 mm (setting).

## 2026-12-13 — Manual design, phase 3 (D74)

### Added
- **Optimize berths** (Selection panel, for a layout with piers): fills every side of the piers
  again as new manual alternatives — the most metres of boats, and the largest boat class that fits
  each side — ranked by the project's objective. The piers stay where they are.

## 2026-12-13 — Manual design, phase 1 (D73)

### Added
- **New manual alternative**: an empty alternative to draw piers in; kept when the layouts are
  generated again and saved in the project file.
- Drawing a pier snaps its shore end to the shoreline or an access pontoon's edge, its direction
  square to the edge (or parallel to another pier, or in 5° steps) and its length to whole modules
  of the pier series; the pier being drawn shows its modules, length and angle.
- Module joints on every pier, and the modules in the pier panel.

## 2026-12-03 — Anchoring: more lines first, guide piles only when needed (D72)

### Changed
- Chains with **concrete anchors are the default**: where one anchor would be over 5 t the tool adds
  lines between the module joints (down to a minimum spacing, default 2 m) instead of heavier anchors.
- Where no 5 t anchor holds even then, the pontoon is held by **guide piles on its sides** (or along
  its middle) instead of chains; piles are no longer put at the ends of chains. Guide piles are
  shown on the plans, in the summary, the anchoring status and as an unpriced line.

### Added
- Anchoring settings: automatic line count, minimum line spacing, pile placement.
- Pier panel: **width** and **superstructure height** (buildings add wind area).
- Reference tests against Iisalmi's drawing and Meri (Vaasa).

## 2026-12-02 — Reports in Finnish; prepared by (U42–U43)

### Added
- The reports in **Finnish** throughout (language toggle FI): the engine's notes, warnings, cost
  notes and the built-in price list texts are translated; quotations stay in their language.
- **Prepared by** (Project section): in both reports and the basis of the study.

## 2026-12-02 — Layout report and berth list (U38–U41)

### Added
- The layout report opens with a **summary**: key figures (berths by class, pontoon metres, cost
  range and per berth, status) and the open items to resolve first (berths left out, anchor lines
  needing pile anchors, waves over the criteria, unpriced items, guideline warnings).
- **Layout plan and anchoring plan as drawings**: piers with ids and lengths, pier spacings,
  boats in class colours, legend with counts; chains and anchors by kind.
- **Cost per alternative** (total, range, per berth, pile-anchor lines) in the comparison.
- **Berth list (XLSX)** in the Export menu, and berths per pier in the report.
- **Basis of the study**: site position, inputs fingerprint and the dates of the fetched data.

### Changed
- Advisory notes of one kind are one line ("+6 similar: P2 … P7"); the load table, sizing notes and
  sources moved to an appendix; long alternative names no longer push the pages over the edge.

## 2026-12-02 — Visual wave report (U37)

### Changed
- The wave report (Waves → Print) opens with key figures and shows **the fetch rays on an
  OpenStreetMap map**, coloured by each direction's result and labelled with the fetches, with a
  close-up of the site when long rays dominate; the fetch figure beside the wind rose; **a bar chart
  of Hm0** once a year and in 50 years against the criteria; red rows for the exceeding directions;
  the exceeded criteria as a table. The chart is also in the layout report.

## 2026-12-01 — California DBW 2005 advisory checks (I132)

### Added
- A **"California DBW 2005 checks (advisory)"** list beside the AS 3962 checks and in the report:
  finger width by length (Table C-1), main walkways and access pontoons (Tables C-2, C-3), entrance
  width and depths (Tables B-1, B-3), berth width, the design wind pressure against 15 psf, mooring
  piles in long double berths, sections with one gangway and gangway width.
- The AS 3962 walkway check covers the access pontoons too.

### Changed
- docs: the fairway rule (1.75 × longest boat) is DBW's own rule when the boats are longer than the
  fingers (I130, corrects I62); full comparison of the guideline with the tool in docs/RESEARCH.md §9.3.1.

## 2026-12-01 — Finger widths from the products (D70)

### Changed
- Fingers and booms are **products with a length and a width** ("Finger products: length × width").
  A finger takes the shortest product that fits, with its width; the defaults are Marinetek's
  standard models (0.35–0.7 m wide). Demo berths: rectangular basin 358 → 373, irregular bay 335 → 351.
- Boats too long for every finger product get a **pontoon of the pier series** as their finger (a 20 m
  boat: 16.05 × 2.7 m Premier 2700), priced with the pontoons.
- The AS 3962 finger note counts the fingers of the layout narrower than 0.9 m.
- A product can be limited to boats up to a length ("5×0.35≤5"): the 5 m boom is a finger only for
  boats up to 5 m, and the 7 m boom is no longer a default finger (D71).

### Fixed
- The browser autosave is written without indentation: large projects no longer exceed the storage
  quota and lose their layouts on reload (I131).

## 2026-11-24 — Several shorelines (D69)

### Added
- The shoreline can be drawn in **several separate pieces** (e.g. two facing quays): each drawing adds
  a piece, listed, edited and deleted on its own.
- Piers come from **both banks** of a line when one pier cannot reach across.

## 2026-11-24 — Mixed directions sized by boat class (D68); anchors near land on blocks

### Changed
- Strategy F sizes every row by its own boats where it can (as E): large boats in one group, the
  smaller ones in the other direction. Test basins: U-shaped 344 berths (best single direction 298),
  wide L 732 (E 577).
- An anchor that would lie on land now goes to a concrete block at the foot of the wall by default.

## 2026-11-24 — Piers in more than one direction (D67)

### Added
- **Strategy F – Mixed directions:** where the shore turns (an L-shaped bay, a corner), the layout
  can have groups of piers in different directions, each square to its own stretch of shore. The
  groups share fairways and every berth must be reachable from the entrance; F is ranked with the
  other alternatives. In the L-shaped example: 260 berths against 223 for one direction.

## 2026-11-24 — Anchors never on land (D66)

### Changed
- An anchor is never placed on land (beyond the shoreline or on an island): the chain goes to a
  concrete block on the seabed at the foot of the wall on a shorter chain (default), or, by choice,
  is fixed to the shore wall where it meets it. Anchors beyond other edges of the water area get a warning to draw the shoreline.

## 2026-11-24 — Start map (U36)

### Changed
- A new project opens on **OpenStreetMap at the centre of Helsinki** (Senate Square); draw the site
  straight on it. Loading a background image replaces the map.

## 2026-11-24 — Wave point clicked on the map (U35)

### Added
- Waves, step 1: **"Pick on the map"** sets the point of the wave screening with a click on the map;
  the point shows as a cross-hair and in the position field.

## 2026-11-23 — Easier UI; City of Helsinki maps and detailed plans (U30–U34)

### Added
- **City of Helsinki open map data (U34):** guide map, base map or aerial photo as the background,
  the up-to-date detailed plan over it, and "Pick a detailed plan area": a click on the map finds
  the plan in force there and makes its water the site (plan area ∩ OpenStreetMap water, islands as
  obstacles, a suggested shoreline), or the whole plan area. CC BY 4.0, attribution on the map.
- An empty project asks: marina layout or wave conditions only (U32).
- A checklist of what the generator needs in the Site section (U31).

### Changed
- **Waves** is a panel beside the map instead of a window over it; its steps are numbered from the
  position on, the result comes first, method texts are folded (U30, U32). "Show on the map" puts a
  map under a typed position.
- The four exports are one **Export** menu (U31).
- The results are in three tabs: Alternatives, Compare, Anchoring & cost; map-layer presets
  (Layout, Anchoring, Waves, All) follow the tab and the wave panel; the app starts with the
  Layout preset (U33).
- The amber status reads "Geometry OK, warnings", and each status explains itself (U31).

## 2026-11-23 — Wave screening report from the Waves window (U29)

### Added
- **"Print" in the Waves window**: a printable wave screening report of its own (choose "Save as PDF"),
  also **without a water area or a layout**, so the tool serves a wave-climate study alone. It has the
  position, the result in one line, a fetch figure by direction (with the map rays), the sources of the
  fetches and depths, the sector table, criteria, advice and floating breakwater, the wind rose with the
  extreme winds by direction and the FMI station beside ERA5, and the disclaimer on every page.

### Changed
- The layout report and the wave report share the wave screening section, the print styles and the
  page frame (`src/ui/export/htmlDoc.ts`, `src/ui/export/waveReport.ts`); the layout report itself is unchanged.

## 2026-11-19 — Mooring sizing after the owner's specification; site depth; harbour equipment (D63–D65)

### Changed
- **The anchoring is sized after the owner's specification**
  ([docs/ANKKUROINTI_MITOITUS_SPEC.md](docs/ANKKUROINTI_MITOITUS_SPEC.md), D64): AS 3962:2020 loads
  in four directions, equal tension on the legs anchored against the load, the catenary at low and high
  water, chains with factor of safety 3.0, concrete anchors by friction (NAVFAC μ by seabed, FoS 1.5)
  or the optional cohesive model; the practical rules as warnings. Its Appendix B tests pass.
- **Concrete anchors of at most 5 t, one per line, else a pile anchor** at the end of the chain (D63).
  Screw anchors, rock bolts, drag anchors and the concrete wedge are gone. The demos' lines now all take
  pile anchors (18–48 t needed by friction on medium clay); the pile anchors are unpriced unless the
  price list has one.
- **Access pontoon**: held again by the piers attached to it (owner's D28) together with its shore
  chains; it no longer has chains of its own running into the berths when piers start from it (I122).
  The load table lists what the piers carry for it.
- Seabeds are the specification's eight NAVFAC types (old files: clay → medium clay, sand → fine/medium
  sand). The breakwater shelter and estimated wave heights of the first D63 step are replaced by the
  specification's minimum wave load.

### Added
- The specification's inputs (slope, cohesive model, capacity factor with its basis, 30 s design wind,
  wave line load and minimum, current, draught, extra static load, ice reported only, winter use, uneven
  factor, boat type) and results: its disclaimer, the status, the smallest factors of safety in colour,
  the load table, the governing case of every line, and a JSON data package for the manufacturer of an
  elastic mooring. The workbook gets a Loads sheet and the governing case per line.
- **Design depth from the mean depth around the site position** (I121): EMODnet at sea, SYKE lake depth
  zones, eight 200 m rays; runs by itself when a position is known; a depth typed in turns it off.
- **Rescue ladders, safety equipment posts and power and water pedestals** (D65): ladders every 40 m
  and posts every 80 m (Top Marine), pedestals one socket per berth and four per pedestal (assumption);
  drawn on their own layer, in the bill of materials, the DXF and the report. Price-list parameters
  `ladder_spacing_m`, `safety_post_spacing_m`, `berths_per_power_pedestal` (now 4) and category
  `safety_post` with Top Marine's post (1 265 € incl. VAT).
- Price-list ESTIMATE rows for 4 000 and 5 000 kg concrete anchors (Savorak's price per kg).

### Removed
- `ladders_per_pier` (replaced by `ladder_spacing_m`); the UFC wind model, the Hm0 wave loads and the
  wedge anchors of the anchoring.

## 2026-11-18 — Anchor sizing no longer multiplies weights (D62)

A test project exported 1 828 concrete weights of 3 000 kg (11–12 per line on the main piers,
about 5 500 t and 44 % of the subtotal): the required mass of a line was split into
⌈mass / 3 000 kg⌉ pieces. Now:

### Changed
- **At most one anchor per line** (`maxAnchorsPerLine`, default 1; 2 only as the user's tandem
  choice, with a warning). The required mass is never split over more anchors, and the line
  spacing is not changed to make blocks fit.
- A line that no anchor of the price list holds is **INFEASIBLE**, with its reason (e.g.
  "block: needs 33 922 kg, max product 3 000 kg"). Its anchor point is not priced; the bill of
  materials gets one row "Anchor point – type and size by geotechnical/mooring design" without
  a price. Its chain and hardware are still priced.
- Diving and work-boat time scale with **anchor pieces**: price-list parameters
  `diver_h_per_anchor`, `diver_h_per_tonne`, `anchors_per_boat_day` and `work_boat_max_lift_kg`
  replace `diver_h_per_anchor_line` and `boat_days_per_10_anchor_lines` (older lists still read,
  with a note). All new parameters are Assumptions.
- A gangway narrower than AS 3962 Table 3.3 asks for is no longer priced with a narrower
  product; it is listed as unpriced with the width it needs.
- "Lines without a price (not in the totals)" counts **every unpriced item** (breakwaters,
  INFEASIBLE anchor points, products missing from the price list, work without a rate), and the
  summary lists them by name. With unpriced items the total rows read
  "Total VAT 0 % (excludes N unpriced items, see list)".
- Breakwaters appear in the bill of materials as rows without a price.

### Added
- Price-list columns `anchor_type` (block | screw | pile | rock_bolt | drag),
  `capacity_horizontal_kn`, `capacity_uplift_kn`, `capacity_basis` (friction_model | published),
  `seabed` and `installed_unit_price_eur`. Blocks are sized by the friction model; other kinds
  only by a published capacity with source URL and date, never automatically without one.
  Schema: [docs/PRICE_LIST.md](docs/PRICE_LIST.md).
- Anchoring parameter "Safety factor on published capacities" (`capacitySafetyFactor`,
  default 1: published figures taken as working loads, Assumption).
- Summary row "Anchoring status: X lines OK, Y lines INFEASIBLE"; anchor-lines sheet columns
  `anchor_type`, `status`, `status_note`.
- Friction sensitivity table (μ 0.2 / 0.3 / 0.5) in the bill-of-materials workbook and the
  report, with the note "Gravity block capacity in soft clay is highly uncertain; requires
  geotechnical data."
- Regression test on a stand-in of the reported project.

### Unchanged
- Wind, wave and line loads (`horizontal_kn`, `uplift_kn`) and the prices and sources of the
  existing price-list rows.

### Note
- With the default clay friction 0.3, every line of the two demo projects needs 3.4–9.1 t and is
  now INFEASIBLE with the built-in price list (heaviest block allowed 3 000 kg).
