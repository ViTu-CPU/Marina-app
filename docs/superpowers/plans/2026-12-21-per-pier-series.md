# Per-pier pontoon series (manual design, phase 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each pier may have its own pontoon series (width + module lengths), so that drawing, module joints, anchoring stations, the bill of materials and the pier panel follow that pier; e.g. a 44 × 20 m raft of 4 m modules (Meri, D57/D59) beside 2.7 m Premier piers.

**Architecture:** Two optional fields on `MainPier` (`series`, `moduleLengths`); missing = the project's series (`params.pierSeries`, `pierModuleLengths`, `mainPierWidth`), so old files and generated piers behave as before. One helper resolves a pier's module lengths; every consumer that today reads `params.pierModuleLengths` for a pier goes through it. The store keeps a session-only "series for new piers".

**Tech Stack:** TypeScript, React 19, zustand, Konva, Vitest, Playwright e2e (`e2e/smoke.cjs`).

**Spec:** approved design in the conversation of 2026-12-21 (owner: *"Jatka"*), recorded as **D86** in `docs/DECISIONS.md` (Task 5).

## Global Constraints

- UI in English; conversation Finnish (CLAUDE.md).
- Lengths in m with 1 decimal, areas m² and counts as integers (CLAUDE.md); module lengths keep their catalogue decimals (19.9, 16.05).
- Never claim technical or safety compliance from geometry.
- Generator (`engine/generate.ts`) keeps using the project's series: no change there.
- Old project files without the new fields load and behave exactly as before.
- Raft is not a separate concept and no raft preset is added (no product source).
- Each task: `npx tsc --noEmit` and `npx vitest run` green before commit; final task also `npm run build && node e2e/smoke.cjs`.

## Review Focus

- Changing a pier to a series of another width: berths and fingers of that pier are removed (as D72 `setPierWidth`), length unchanged → test in Task 2.
- A pier switched back to "Project series" takes the project width and drops both fields → test in Task 2.
- Locked pier: series cannot be changed → test in Task 2.
- A pier whose width differs from the project width and matches no price-list series within 0.05 m is unpriced and listed in `unpriced`, not silently priced with the wrong series → test in Task 4.
- Custom module lengths with zero/negative values rejected on load → test in Task 1.

---

### Task 1: Model, helper, project file

**Files:**
- Modify: `src/engine/model.ts` (`MainPier`), `src/engine/modules.ts`, `src/state/projectFile.ts`
- Test: `src/engine/__tests__/modules.test.ts`, `src/state/projectFile.test.ts` (or the existing project-file test file)

**Interfaces:**
- Produces:
  - `MainPier.series?: string` — preset id of `PIER_SERIES` or `'custom'`; missing = project series.
  - `MainPier.moduleLengths?: number[]` — longest first; `[]` = any length; present iff `series` present.
  - `pierModuleLengthsOf(pier: Pick<MainPier, 'moduleLengths'>, projectLengths: readonly number[]): readonly number[]` in `modules.ts`.
  - `interface PierSeriesSpec { series: string; width: number; moduleLengths: number[] }` in `modules.ts`.

- [ ] Test `pierModuleLengthsOf`: `{}` → project lengths; `{ moduleLengths: [4] }` → `[4]`; `{ moduleLengths: [] }` → `[]`.
- [ ] Test project file round trip: a pier with `series: 'custom', moduleLengths: [4], width: 20` survives save/load; a pier without them loads without the keys; `moduleLengths: [0]` fails with a message naming `moduleLengths`.
- [ ] Run, see FAIL; implement; run, see PASS; commit.

### Task 2: Editing operations and store

**Files:**
- Modify: `src/engine/edit.ts`, `src/state/store.ts`
- Test: `src/engine/__tests__/manual.test.ts` (or `editMore.test.ts`)

**Interfaces:**
- Consumes: `PierSeriesSpec`.
- Produces:
  - `addPier(layout, start, end, ctx, spec?: PierSeriesSpec | null): Layout` — with spec: `width = spec.width`, `series`, `moduleLengths` set; without: as today.
  - `setPierSeries(layout, pierId, spec: PierSeriesSpec | null, ctx): Layout` — null: drop both fields, width = `ctx.params.mainPierWidth`; width change removes the pier's berths and fingers (same as `setPierWidth`); length unchanged; locked pier unchanged.
  - Store: `newPierSeries: PierSeriesSpec | null` (session only, not saved), `setNewPierSeries(spec)`, `setPierSeries(layoutId, pierId, spec)`; the pier tool's commit passes `newPierSeries` to `addPier`.
  - `setPierWidth` on a pier with a preset series whose width differs → `series: 'custom'` (lengths kept).

- [ ] Tests: addPier with `{series:'custom', width:20, moduleLengths:[4]}` → pier width 20, moduleLengths [4]; setPierSeries premier3300 on a filled 2.7 m pier → width 3.3, no berths/fingers on it, others untouched, same end point; setPierSeries null → no `series`/`moduleLengths`, width = params; locked → same object; setPierWidth on a premier3300 pier to 3.0 → series 'custom'.
- [ ] FAIL → implement → PASS → commit.

### Task 3: Consumers in drawing and canvas

**Files:**
- Modify: `src/ui/tools/pierSnap.ts`, `src/ui/canvas/MarinaCanvas.tsx` (`PierJoints`, `PierPreview` props), `src/ui/panels/RightSidebar.tsx`
- Create: `src/ui/panels/PierSeriesPicker.tsx`
- Test: `src/ui/App.test.tsx` (one UI test) 

**Interfaces:**
- Consumes: `pierModuleLengthsOf`, store `newPierSeries`, `setNewPierSeries`, `setPierSeries`.
- Produces: `PierSeriesPicker({ value: PierSeriesSpec | null, onChange(spec: PierSeriesSpec | null), projectLabel: string })` — select with "Project series (<name>)", the `PIER_SERIES` presets, "Custom"; with Custom a width field and a module-lengths field (same `NumberListField` style as the left sidebar).
- Snap and preview use `newPierSeries?.moduleLengths ?? params.pierModuleLengths` and `newPierSeries?.width ?? params.mainPierWidth`.
- `PierJoints` and the panel's "Modules" row use `pierModuleLengthsOf(pier, params.pierModuleLengths)`.
- Panel: "Pontoon series" picker for unlocked piers (read-only row when locked); "Series for new piers" picker under the "Add pier" button while the pier tool is on.

- [ ] UI test: select a pier, pick "Marinetek Premier 3300" in its "Pontoon series" → the width field shows 3.3.
- [ ] FAIL → implement → PASS → commit.

### Task 4: Anchoring stations and bill of materials per pier

**Files:**
- Modify: `src/engine/anchoring.ts` (joint positions at line ~1032), `src/engine/bom.ts` (pontoon section ~317–360)
- Test: `src/engine/__tests__/anchoring.test.ts`, `src/engine/__tests__/bom.test.ts`

**Interfaces:**
- Anchoring: for a held item that is a pier, joints from `pierModuleLengthsOf(pier, input.moduleLengths ?? [])`; access pontoons unchanged.
- BOM: a pier whose width differs from `params.mainPierWidth` by more than 0.05 m is priced with the price-list pontoon series whose width is within 0.05 m of the pier's (closest; tie: lower price per metre, as `closestByWidth`); none → no pontoon lines for it, `leaveOut('Pontoons of <id>', length, 'm', 'No pontoon series <w> m wide in the price list.')` and no width-mismatch note. All other items as today (chosen series, mismatch note).

- [ ] Tests: a 44 m pier with `moduleLengths: [4]` gets 10 joint stations (4, 8 … 40) while the same pier without the field uses the project modules (19.9 + 16.05 + … combination) → different line count; BOM: a 3.3 m pier in a 2.7 m project is priced with "Marinetek Premier 3300" products; a 20 m wide pier appears in `unpriced` with its length and no pontoon lines.
- [ ] FAIL → implement → PASS → commit.

### Task 5: Decisions, handoff, changelog, e2e

**Files:**
- Modify: `docs/DECISIONS.md` (D86), `docs/HANDOFF.md`, `CHANGELOG.md`, `e2e/smoke.cjs` (manual-alternative step)

- [ ] D86: owner's approval quote, rules above, assumptions (0.05 m width tolerance, as the existing mismatch note; session-only new-pier series; generator unchanged; pontoon fingers keep the project series).
- [ ] e2e: in the manual step, set "Series for new piers" to Custom 20 m / 4 m before drawing a second pier, assert in the saved state that it has width 20 and moduleLengths [4].
- [ ] `npx tsc --noEmit`, `npx vitest run`, `npm run build && node e2e/smoke.cjs` all green; commit; push.
