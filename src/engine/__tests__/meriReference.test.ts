/**
 * D72: the anchor model against an anchoring in use. Meri, a floating sauna restaurant in front of
 * Vaasa's inner harbour (owner's information, D57, D59; docs/RESEARCH.md §9.15): 11 pontoons of
 * 20 × 4 × 1.4 m side by side (44 × 20 m), anchored with about 45 × 5 000 kg + 8 × 4 000 kg concrete
 * anchors = 53 anchors, 257 t.
 *
 * Its design loads, seabed, depth and freeboard are not known. ASSUMPTIONS, as in the hand
 * calculation of RESEARCH §9.15: the raft as one 44 m long, 20 m wide pontoon with joints every 4 m,
 * freeboard 0.8 m, the tool's defaults otherwise (medium clay μ 0.3, wind 22 m/s, the minimum wave
 * line load 2 kN/m, design depth 4 m, the built-in price list). The test records where the tool
 * stands against the real anchoring; it does not show that either is adequate.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePriceListFile } from '../../catalog/priceList';
import { anchoringPlan, DEFAULT_ANCHORING, type AnchoringParams } from '../anchoring';
import type { MainPier, Site } from '../model';

const parsed = parsePriceListFile(readFileSync('data/hinnasto.xlsx'), 'hinnasto.xlsx');
if (!parsed.ok) throw new Error(parsed.errors.join('; '));

const MERI_ANCHORS = 45 + 8;
const MERI_KG = 45 * 5000 + 8 * 4000;

const site: Site = {
  water: [{ x: -300, y: -300 }, { x: 300, y: -300 }, { x: 300, y: 300 }, { x: -300, y: 300 }],
  shoreline: [{ x: -300, y: -300 }, { x: 300, y: -300 }],
  entrance: { a: { x: -300, y: 300 }, b: { x: 300, y: 300 } },
  obstacles: [],
  zones: [],
};
const plan = (superstructureHeight: number, over: Partial<AnchoringParams> = {}) => {
  const raft: MainPier = { id: 'MERI', start: { x: 0, y: 0 }, end: { x: 44, y: 0 }, width: 20, locked: false, origin: 'manual', superstructureHeight };
  return anchoringPlan({
    layout: { piers: [raft], berths: [] },
    site,
    classes: [],
    params: { ...DEFAULT_ANCHORING, ...over },
    priceList: parsed.priceList,
    vatPct: 25.5,
    pierFreeboard: 0.8,
    moduleLengths: [4],
  });
};
const seabed = (r: ReturnType<typeof plan>) => r.lines.filter((l) => l.fixing === 'seabed');
/** requiredAnchorKg is the line's total (both anchors of a tandem). */
const mass = (r: ReturnType<typeof plan>) => seabed(r).reduce((a, l) => a + l.requiredAnchorKg, 0);

const pieces = (r: ReturnType<typeof plan>) => seabed(r).reduce((n, l) => n + (l.anchorId ? l.anchorCount : 0), 0);

describe('reference in use, Meri, Vaasa (D72, D75, D76)', () => {
  it('the bare raft: 2 concrete anchors of at most 5 t in tandem at the module joints, 1–2 × the real count and mass', () => {
    const r = plan(0);
    expect(r.piles).toEqual([]);
    expect(seabed(r).every((l) => l.status === 'OK' && l.anchorKind === 'block' && l.anchorCount === 2 && l.requiredAnchorKg <= 2 * 5000)).toBe(true);
    expect(pieces(r)).toBeGreaterThan(MERI_ANCHORS);
    expect(pieces(r)).toBeLessThan(2 * MERI_ANCHORS);
    expect(mass(r)).toBeGreaterThan(MERI_KG);
    expect(mass(r)).toBeLessThan(2 * MERI_KG);
    expect(r.issues.map((i) => i.code)).toContain('TANDEM_ANCHORS');
    // D76: one 5 t anchor per line would need about 84 lines, whose anchors do not fit 2 m apart.
    const packed = plan(0, { minAnchorClearance: 0 });
    expect(seabed(packed).every((l) => l.anchorCount === 1)).toBe(true);
    expect(seabed(packed).length).toBeGreaterThan(seabed(r).length);
    expect(packed.issues.map((i) => i.code)).toContain('LINES_ADDED');
  });

  it('buildings on the raft add wind: 3 m over the whole length (assumption) is more than chains with 5 t anchors 2 m apart hold', () => {
    const across = (r: ReturnType<typeof plan>) => r.loads[0]!.cases.find((c) => c.id === 'perp+')!.wind;
    // qz = 0.0006 · 22² = 0.2904 kPa on 2.0 (spec drag) · 44 m · 3 m more.
    expect(across(plan(3)) - across(plan(0))).toBeCloseTo(0.2904 * 2 * 44 * 3, 6);
    // Chains only (default): the lines are marked insufficient, no guide piles are added.
    const r = plan(3);
    expect(r.piles).toEqual([]);
    expect(seabed(r).every((l) => l.status === 'INSUFFICIENT')).toBe(true);
    expect(r.issues.map((i) => i.code)).toContain('CHAIN_INSUFFICIENT');
    // Guide piles only where the user allows them.
    const piled = plan(3, { anchorSystem: 'chainOrPiles' });
    expect(seabed(piled)).toEqual([]);
    expect(piled.piles.length).toBeGreaterThan(0);
    expect(piled.piles.every((x) => x.kind === 'guide' && x.placement === 'side')).toBe(true);
    // Packed without the clearance (D72), chains at 1 m stations would hold.
    const closer = plan(3, { minLineSpacing: 1, minAnchorClearance: 0, maxAnchorsPerLine: 1 });
    expect(closer.piles).toEqual([]);
    expect(seabed(closer).every((l) => l.status === 'OK' && l.requiredAnchorKg <= 5000)).toBe(true);
  });
});

describe('D86: the raft as a pier of its own series in a project of Premier piers', () => {
  it('the anchoring takes the joints of the raft\'s own 4 m modules, not the project\'s', () => {
    const raft: MainPier = { id: 'MERI', start: { x: 0, y: 0 }, end: { x: 44, y: 0 }, width: 20, locked: false, origin: 'manual', series: 'custom', moduleLengths: [4] };
    const own = anchoringPlan({
      layout: { piers: [raft], berths: [] },
      site,
      classes: [],
      params: DEFAULT_ANCHORING,
      priceList: parsed.priceList,
      vatPct: 25.5,
      pierFreeboard: 0.8,
      moduleLengths: [19.9, 16.05, 12.2],
    });
    const reference = plan(0);
    expect(seabed(own).length).toBe(seabed(reference).length);
    expect(seabed(own).map((l) => l.fix)).toEqual(seabed(reference).map((l) => l.fix));
  });
});
