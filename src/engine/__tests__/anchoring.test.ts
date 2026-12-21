/**
 * The anchoring plan after the owner's specification (D64, docs/ANKKUROINTI_MITOITUS_SPEC.md): the
 * layout of the legs (D25, D28, D30, D46, D49, D58), and the sizing with engine/mooring.ts (its own
 * Appendix B tests are in mooring.test.ts). Expected values are computed with the spec's functions,
 * so that these tests check how the plan uses them.
 */
import { describe, expect, it } from 'vitest';
import { anchorPieceCost, blockPlanSizeM, chooseBlock, installParams, pileProduct } from '../anchorChoice';
import { distance } from '../geometry';
import {
  anchoringPlan,
  anchoringStatus,
  anchoringStatusText,
  chainLengthFor,
  choosePileGuide,
  DEFAULT_ANCHORING,
  evenJoints,
  landDistance,
  frictionSensitivity,
  MOORING_DISCLAIMER,
  MOORING_NOTES,
  PILE_GUIDE_OFFSET,
  resetAnchoringFactors,
  SOFT_CLAY_NOTE,
  tributaryLengths,
  screeningWaveLoad,
  type AnchoringInput,
  type AnchoringParams,
} from '../anchoring';
import type { PriceList, Product } from '../catalog';
import type { Berth, BoatClass, MainPier, Site } from '../model';
import { distributeToLegs, environmentalLoads, requiredAnchorMassFriction, vesselWindArea, windPressure } from '../mooring';

const product = (p: Partial<Product> & Pick<Product, 'id' | 'category'>): Product => ({
  supplier: '',
  series: '',
  name: p.id,
  code: '',
  unit: 'pcs',
  price: 1,
  priceIncludesVat: false,
  marginPct: 0,
  lengthM: null,
  widthM: null,
  weightKg: null,
  capacityKg: null,
  freeboardM: null,
  chainDiameterMm: null,
  chainGrade: '',
  breakingLoadKn: null,
  massKgPerM: null,
  anchorMassKg: null,
  anchorKind: null,
  capacityHorizontalKn: null,
  capacityUpliftKn: null,
  capacityBasis: null,
  seabeds: [],
  installedPrice: null,
  shackleMm: null,
  sourceUrl: '',
  sourceDate: '',
  note: '',
  ...p,
});

/** Chains of A-Laiturit-like data and blocks up to 5 t; prices VAT 0 %. */
const LIST: PriceList = {
  title: 'test',
  parameters: [],
  products: [
    product({ id: 'c13', category: 'chain', unit: 'm', price: 10, chainDiameterMm: 13, breakingLoadKn: 61.8, massKgPerM: 3.1 }),
    product({ id: 'c16', category: 'chain', unit: 'm', price: 12, chainDiameterMm: 16, breakingLoadKn: 98.1, massKgPerM: 4.5 }),
    product({ id: 'c22', category: 'chain', unit: 'm', price: 20, chainDiameterMm: 22, breakingLoadKn: 190, massKgPerM: 10 }),
    product({ id: 'c30-no-mbl', category: 'chain', unit: 'm', price: 5, chainDiameterMm: 30, massKgPerM: 20 }),
    product({ id: 'a1000', category: 'anchor', price: 300, anchorMassKg: 1000 }),
    product({ id: 'a2000', category: 'anchor', price: 480, anchorMassKg: 2000 }),
    product({ id: 'a3000', category: 'anchor', price: 700, anchorMassKg: 3000 }),
    product({ id: 'a5000', category: 'anchor', price: 1200, anchorMassKg: 5000 }),
    product({ id: 'a10000', category: 'anchor', price: 2000, anchorMassKg: 10000 }),
  ],
};

/** Pier 30 m × 3 m (axis +y), freeboard 0.5 m, four 10 m motor boats on its left side (−x). */
const pier: MainPier = { id: 'P1', start: { x: 0, y: 0 }, end: { x: 0, y: 30 }, width: 3, locked: false, origin: 'manual' };
const boat: BoatClass = { id: 'b10', name: '10 m', length: 10, beam: 3.5, color: '#000', share: 1, count: 0 };
const berths: Berth[] = [0, 1, 2, 3].map((i) => ({
  id: `P1-L${i + 1}`,
  pierId: 'P1',
  side: 'left',
  boatClassId: 'b10',
  slot: [{ x: -1.5, y: 1 + 4 * i }, { x: -1.5, y: 5 + 4 * i }, { x: -12, y: 5 + 4 * i }, { x: -12, y: 1 + 4 * i }],
  boat: [],
  removed: false,
  issues: [],
}));
const site: Site = {
  water: [{ x: -100, y: -40 }, { x: 100, y: -40 }, { x: 100, y: 100 }, { x: -100, y: 100 }],
  // 30 m behind the pier, beyond its gangway: no shore chains (see 'shore chains under the gangway').
  shoreline: [{ x: -100, y: -30 }, { x: 100, y: -30 }],
  entrance: { a: { x: -100, y: 100 }, b: { x: 100, y: 100 } },
  obstacles: [],
  zones: [],
};
/**
 * D72: the layout tests run where concrete anchors hold (gravel, 15 m/s, 0.5 kN/m) and with the stations
 * of the base pattern only, so that they check the legs; the line count and the guide piles have their
 * own tests ('more lines, then guide piles').
 */
const HOLD: Partial<AnchoringParams> = { seabed: 'gravelCoarseSand', windSpeed: 15, waveMin: 0.5, autoLineCount: false };
/** The spec's defaults (medium clay, 22 m/s, 2 kN/m) with the stations of the base pattern only. */
const SPEC: Partial<AnchoringParams> = { seabed: 'mediumClay', windSpeed: 22, waveMin: 2, autoLineCount: false };
const base = (over: Partial<AnchoringParams> = {}, more: Partial<AnchoringInput> = {}): AnchoringInput => ({
  layout: { piers: [pier], berths },
  site,
  classes: [boat],
  // The light chains of LIST: no thinnest chain (D75 has its own test).
  params: { ...DEFAULT_ANCHORING, tipAnchorMinLength: 1000, minChainDiameter: 0, ...HOLD, ...over },
  priceList: LIST,
  vatPct: 25.5,
  pierFreeboard: 0.5,
  ...more,
});
const plan = (over: Partial<AnchoringParams> = {}, more: Partial<AnchoringInput> = {}) => anchoringPlan(base(over, more));
const codes = (r: ReturnType<typeof plan>) => r.issues.map((i) => i.code);

describe('defaults (spec §2, owner D64)', () => {
  it('the spec’s defaults and the owner’s limits', () => {
    expect(DEFAULT_ANCHORING).toMatchObject({
      seabed: 'mediumClay',
      waveMin: 2,
      waveLineLoad: 0,
      currentSpeed: 0,
      waterDensity: 1025,
      concreteDensity: 2400,
      chainSafetyFactor: 3,
      slidingSafetyFactor: 1.5,
      unevenFactor: 1,
      capacityFactor: 1,
      pontoonFreeboard: 0.5,
      pontoonDraft: 0.5,
      leewardFactor: 0.2,
      maxAnchorMass: 5000,
      // D75 (owner): two in tandem as the last resort, chains of at least 20 mm, chains and concrete anchors.
      maxAnchorsPerLine: 2,
      minChainDiameter: 20,
      anchorSystem: 'chain',
      waveLoadFullHs: 0.6,
      chainLengthFactor: 5,
      winterInWater: true,
      cohesive: null,
    });
    // NAVFAC DM-7.02 lower ends.
    expect(DEFAULT_ANCHORING.friction).toEqual({ rock: 0.7, gravelCoarseSand: 0.55, fineMediumSand: 0.45, fineSiltySand: 0.35, silt: 0.3, stiffClay: 0.4, mediumClay: 0.3 });
  });

  it('resetting the factors keeps the site values (U19)', () => {
    const site = { ...DEFAULT_ANCHORING, depth: 7, seabed: 'silt' as const, windSpeed: 30, waveLineLoad: 3, slopeDeg: 4, chainSafetyFactor: 5, unevenFactor: 1.3 };
    const reset = resetAnchoringFactors(site);
    expect(reset).toMatchObject({ depth: 7, seabed: 'silt', windSpeed: 30, waveLineLoad: 3, slopeDeg: 4, chainSafetyFactor: 3, unevenFactor: 1 });
  });

  it('chain length: factor × depth at high water, at least depth + 1 m', () => {
    expect(chainLengthFor(5.5, DEFAULT_ANCHORING)).toBeCloseTo(27.5, 9);
    expect(chainLengthFor(5.5, { ...DEFAULT_ANCHORING, chainLengthFactor: 1 })).toBeCloseTo(6.5, 9);
  });
});

describe('a main pier', () => {
  const r = plan({ seabed: 'gravelCoarseSand', windSpeed: 15, waveMin: 0.5 });
  const seabed = r.lines.filter((l) => l.fixing === 'seabed');

  it('loads of the spec (AS 3962) for the pier and its boats: four main directions', () => {
    const expected = environmentalLoads(
      { length: 30, width: 3, freeboard: 0.5, draft: 0.5, type: 'walkway' },
      { sideA: [0, 1, 2, 3].map(() => ({ loa: 10, type: 'motor' as const })), sideB: [] },
      { windSpeed: 15, waveLineLoad: 0, currentSpeed: 0, waterDensity: 1025, iceLineLoad: 0, extraStatic_kN: 0, winterInWater: true },
      { leewardFactor: 0.2, waveMin: 0.5 },
    );
    expect(r.loads).toHaveLength(1);
    expect(r.loads[0]!.cases).toEqual(expected.cases);
    // Across with the boats' side (left, +y local) to windward: 0.135 kPa · 1.1 · 4 · 7 m² + 0.135 · 2 · 30 · 0.5 + 1.5 · 0.5 · 30.
    const q = windPressure(15);
    const towardsRight = r.loads[0]!.cases.find((c) => c.id === 'perp-')!;
    expect(towardsRight.F_uls).toBeCloseTo(q * 1.1 * 4 * 7 + q * 2 * 30 * 0.5 + 1.5 * 0.5 * 30, 9);
    expect(codes(r)).toContain('WAVE_MIN_BELOW_AS3962');
  });

  it('10 crossed legs: an X at every joint, towards the head at the shore end (D46)', () => {
    // No module lengths: joints every 12 m (12 and 24 m); 2 + 2 · 4 = 10 legs at ±45° and ±135°.
    expect(seabed).toHaveLength(10);
    expect(seabed.filter((l) => l.splay === 'head')).toHaveLength(6);
    expect(seabed.filter((l) => l.splay === 'shore')).toHaveLength(4);
    expect([...new Set(seabed.map((l) => Math.round(l.dirDeg)))].sort((a, b) => a - b)).toEqual([-135, -45, 45, 135]);
    expect(evenJoints(30, 12)).toEqual([12, 24]);
  });

  it('every case is shared by the legs anchored opposite the load (spec §4)', () => {
    for (const c of r.loads[0]!.cases) {
      const d = distributeToLegs(c.F_uls, c.dir, seabed.map((l) => ({ dirDeg: l.dirDeg })));
      if (!d.ok) throw new Error(d.error);
      seabed.forEach((l, i) => {
        const own = l.loadCases.find((x) => x.case === c.id && x.waterLevel === 'HW');
        if (d.Th[i]! > 0) expect(own!.Th, `${l.id} ${c.id}`).toBeCloseTo(d.Th[i]!, 9);
        else expect(own).toBeUndefined();
      });
    }
    for (const l of seabed) expect(l.horizontalKn).toBeCloseTo(Math.max(...l.loadCases.map((x) => x.Th)), 9);
  });

  it('chain: the cheapest with factor of safety ≥ 3 at low and high water, 5 × the depth at high water', () => {
    for (const l of seabed) {
      expect(l.chainLength).toBeCloseTo(5 * (4 + 1.5), 9);
      expect(l.chainFoS!).toBeGreaterThanOrEqual(3 - 1e-9);
      expect(new Set(l.loadCases.map((x) => x.waterLevel))).toEqual(new Set(['LW', 'HW']));
      const d = LIST.products.find((p) => p.id === l.chainId)!.chainDiameterMm!;
      // No cheaper chain of the list would hold: a smaller diameter fails somewhere.
      if (d > 13) expect(l.chainFoS! < 3 * (190 / 98.1)).toBe(true);
    }
    expect(codes(r)).not.toContain('CHAIN_BELOW_5_DEPTHS');
  });

  it('anchor: concrete blocks of at least the required dry mass of the spec (5.4)', () => {
    for (const l of seabed) {
      const req = Math.max(...l.loadCases.map((x) => requiredAnchorMassFriction(x.Th, x.Fv, 0.55, 1.5, 2400, 1025)));
      expect(l.requiredAnchorKg).toBeCloseTo(req, 6);
      expect(l).toMatchObject({ status: 'OK', anchorKind: 'block', anchorCount: 1, pileReason: null });
      expect(LIST.products.find((p) => p.id === l.anchorId)!.anchorMassKg!).toBeGreaterThanOrEqual(req);
      expect(l.governing!.anchorFoS!).toBeGreaterThanOrEqual(1.5 - 1e-9);
    }
    expect(anchoringStatus(r.lines, r.piles)).toEqual({ ok: 10, piles: 0, insufficient: 0, insufficientIds: [], guide: 0, guided: [] });
    expect(anchoringStatusText(anchoringStatus(r.lines))).toBe('10 lines with concrete anchors, 0 lines with pile anchors');
  });

  it('heavier needs than 5 t (D75): chains stay at the joints and the lines that do not hold are insufficient, not priced', () => {
    // The spec's defaults with the base stations only: every line would need 18–28 t, 2 × 5 t do not hold.
    const clay = plan(SPEC);
    const sb = clay.lines.filter((l) => l.fixing === 'seabed');
    expect(sb).toHaveLength(10);
    expect(clay.piles).toEqual([]);
    const short = sb.filter((l) => l.status === 'INSUFFICIENT');
    expect(short.length).toBeGreaterThan(0);
    expect(short.every((l) => l.anchorKind === 'block' && l.anchorId === null && l.anchorCount === 1 && l.requiredAnchorKg > 10000)).toBe(true);
    expect(sb.some((l) => l.anchorKind === 'pile')).toBe(false);
    expect(clay.issues.find((i) => i.code === 'CHAIN_INSUFFICIENT')!.message).toMatch(
      /^P1: chains with concrete anchors do not hold \d+ of its 10 lines by the friction model and 2 anchors of 5 000 kg in tandem on each line \(worst P1-A\d+: needs [\d  ]+ kg at the module joints; about [\d.]+ t of anchors per metre of pontoon; ULS [\d.]+ kN\)\. Its anchoring needs a mooring design/,
    );
    expect(codes(clay)).not.toContain('GUIDE_PILES');
    expect(codes(clay)).not.toContain('PILE_ANCHORS');
    expect(anchoringStatusText(anchoringStatus(clay.lines, clay.piles))).toBe(`${10 - short.length} lines with concrete anchors, 0 lines with pile anchors; ${short.length} lines insufficient (P1)`);
  });

  it('guide piles where the chains do not hold, when chosen (D72, D75)', () => {
    const clay = plan({ ...SPEC, anchorSystem: 'chainOrPiles' });
    expect(clay.lines.filter((l) => l.fixing === 'seabed')).toEqual([]);
    expect(clay.lines.some((l) => l.anchorKind === 'pile')).toBe(false);
    const guide = clay.piles.filter((x) => x.kind === 'guide');
    // ULS across 107.7 kN on Marinetek's strongest standard guide (70 kN): two piles, one on each side.
    expect(guide).toHaveLength(2);
    expect(guide.map((x) => Math.sign(x.at.x))).toEqual([-1, 1]);
    expect(guide.every((x) => Math.abs(Math.abs(x.at.x) - (1.5 + PILE_GUIDE_OFFSET)) < 1e-9 && x.guide === 'G700' && x.placement === 'side')).toBe(true);
    const F = Math.max(...clay.loads[0]!.cases.map((c) => c.F_uls));
    expect(guide[0]!.loadKn).toBeCloseTo(F / 2, 9);
    expect(clay.issues.find((i) => i.code === 'GUIDE_PILES')!.message).toMatch(/^P1: no concrete anchor of at most 5 000 kg holds its chains and 2 in tandem \(worst P1-A\d+: block: needs [\d  ]+ kg, max product 2 × 5 000 kg\)\. It is held by 2 guide piles in pile guides on its sides instead of chains/);
    expect(anchoringStatusText(anchoringStatus(clay.lines, clay.piles))).toBe('0 lines with concrete anchors, 0 lines with pile anchors; 2 guide piles hold P1');
    // Through mooring wells along the middle when chosen.
    expect(plan({ ...SPEC, anchorSystem: 'chainOrPiles', pilePlacement: 'centre' }).piles.every((x) => Math.abs(x.at.x) < 1e-9)).toBe(true);
    expect(pileProduct(LIST, 25.5)).toBeNull();
  });

  it('guide piles for every pontoon when they are the chosen anchor system (D75)', () => {
    const r = plan({ anchorSystem: 'piles' });
    expect(r.lines.filter((l) => l.holdsId === 'P1')).toEqual([]);
    expect(r.piles.filter((x) => x.kind === 'guide').length).toBeGreaterThanOrEqual(2);
    expect(r.issues.find((i) => i.code === 'GUIDE_PILES')!.message).toMatch(/^P1: guide piles are the chosen anchor system\. It is held by \d+ guide piles/);
    expect(r.loads).toHaveLength(1);
  });

  it('a guide pile on a side with fingers stands beside a finger’s root, not in the middle of a berth (D72)', () => {
    // Fingers on the left side (−x) of P1, 0.5 m wide, at y 7–7.5, 14–14.5 and 21–21.5.
    const fingers = [7, 14, 21].map((y, i) => ({ id: `F${i + 1}`, pierId: 'P1', shape: [{ x: -1.5, y }, { x: -6.5, y }, { x: -6.5, y: y + 0.5 }, { x: -1.5, y: y + 0.5 }] }));
    const r = plan({ ...SPEC, anchorSystem: 'chainOrPiles' }, { layout: { piers: [pier], berths, fingers } });
    const guide = r.piles.filter((x) => x.kind === 'guide');
    expect(guide).toHaveLength(2);
    // Left: the even position 7.5 m moves to the nearest finger edge + 0.6 m (8.1 m); right (no fingers): 22.5 m.
    expect(guide[0]!.at.x).toBeCloseTo(-(1.5 + PILE_GUIDE_OFFSET), 9);
    expect(guide[0]!.at.y).toBeCloseTo(7.5 + PILE_GUIDE_OFFSET, 9);
    expect(guide[1]!.at.x).toBeCloseTo(1.5 + PILE_GUIDE_OFFSET, 9);
    expect(guide[1]!.at.y).toBeCloseTo(22.5, 9);
  });

  it('more lines between the joints until every concrete anchor is at most 5 t, never closer than the minimum spacing (D72)', () => {
    // Stiff clay, 18 m/s: 10 lines at the joints need more than 5 t; 42 lines at about 3 m hold with 5 t.
    const few = plan({ seabed: 'stiffClay', windSpeed: 18, waveMin: 2, maxAnchorsPerLine: 1, anchorSystem: 'chainOrPiles' });
    expect(few.piles.filter((x) => x.kind === 'guide')).toHaveLength(2);
    // Without the D76 clearance between the anchors (packed as in D72).
    const more = plan({ seabed: 'stiffClay', windSpeed: 18, waveMin: 2, autoLineCount: true, minAnchorClearance: 0 });
    const sb = more.lines.filter((l) => l.fixing === 'seabed');
    expect(sb.length).toBeGreaterThan(10);
    expect(sb.every((l) => l.status === 'OK' && l.anchorKind === 'block' && l.requiredAnchorKg <= 5000)).toBe(true);
    expect(more.piles).toEqual([]);
    expect(more.issues.find((i) => i.code === 'LINES_ADDED')!.message).toMatch(new RegExp(`^P1: ${sb.length} anchor lines from \\d+ stations about [\\d.]+ m apart`));
    // No two stations closer than the minimum spacing.
    const t = [...new Set(sb.map((l) => Math.round(l.fix.y * 1000) / 1000))].sort((a, b) => a - b);
    for (let i = 1; i < t.length; i++) expect(t[i]! - t[i - 1]!).toBeGreaterThanOrEqual(2 - 1e-6);
    // The spec's defaults: even every 2 m a line would need just over 5 t: guide piles.
    expect(plan({ ...SPEC, autoLineCount: true, maxAnchorsPerLine: 1, anchorSystem: 'chainOrPiles', minAnchorClearance: 0 }).issues.find((i) => i.code === 'GUIDE_PILES')!.message).toContain('even with more stations (at least 2.0 m apart, 0.0 m between concrete anchors)');
  });

  it('concrete anchors at least 2 m apart, concrete to concrete: rows on each side, tandems along the chain (owner, D76)', () => {
    const o = { seabed: 'stiffClay', windSpeed: 18, waveMin: 2, autoLineCount: true } as const;
    const packed = plan({ ...o, minAnchorClearance: 0 });
    const spaced = plan(o);
    const sb = (r: ReturnType<typeof plan>) => r.lines.filter((l) => l.fixing === 'seabed');
    // Fewer stations than packed: on each side the anchors fit in a row, 1.41 m wide 5 t blocks + 2 m.
    expect(sb(spaced).length).toBeLessThan(sb(packed).length);
    expect(sb(spaced).every((l) => l.status === 'OK')).toBe(true);
    for (const side of [1, -1]) {
      const row = sb(spaced).filter((l) => Math.sign(l.anchor.x) === side);
      const ts = row.map((l) => l.anchor.y);
      const width = row.map((l) => blockPlanSizeM(LIST.products.find((x) => x.id === l.anchorId)!).width);
      expect(width.reduce((a, w) => a + w + 2, 0) - 2).toBeLessThanOrEqual(Math.max(...ts) - Math.min(...ts) + Math.max(...width) + 1e-6);
    }
    // Tandem: the second anchor further out on the same chain, 2 m concrete to concrete, chain added.
    const t = plan({ seabed: 'stiffClay', windSpeed: 12, waveMin: 0.5, maxAnchorMass: 3000 });
    const pair = t.lines.find((l) => l.anchorCount === 2)!;
    const size = blockPlanSizeM(LIST.products.find((x) => x.id === pair.anchorId)!);
    expect(distance(pair.anchor, pair.tandem!)).toBeCloseTo(size.length + 2, 9);
    expect(distance(pair.fix, pair.tandem!)).toBeCloseTo(distance(pair.fix, pair.anchor) + size.length + 2, 9);
    const single = plan({ seabed: 'stiffClay', windSpeed: 12, waveMin: 0.5, maxAnchorMass: 3000, maxAnchorsPerLine: 1 }).lines.find((l) => l.id === pair.id)!;
    expect(pair.chainLength).toBeCloseTo(Math.round((single.chainLength + size.length + 2) * 10) / 10, 9);
    expect(t.issues.find((i) => i.code === 'TANDEM_ANCHORS')!.message).toContain('They lie 2.0 m apart concrete to concrete along the chain (owner, D76).');
  });

  it('the plan size of a concrete anchor: the price list’s, else Savorak’s 3 t block scaled by mass (D76)', () => {
    expect(blockPlanSizeM({ lengthM: 2.0, widthM: 1.2, anchorMassKg: 3000 })).toEqual({ length: 2.0, width: 1.2 });
    const s5 = blockPlanSizeM({ lengthM: null, widthM: null, anchorMassKg: 5000 });
    expect(s5.length).toBeCloseTo(2.39 * Math.cbrt(5 / 3), 9);
    expect(s5.width).toBeCloseTo(1.19 * Math.cbrt(5 / 3), 9);
    expect(blockPlanSizeM({ lengthM: null, widthM: null, anchorMassKg: 3000 })).toEqual({ length: 2.39, width: 1.19 });
  });

  it('a superstructure on the pier adds its height to the wind area (D72)', () => {
    const plain = plan();
    const built = plan({}, { layout: { piers: [{ ...pier, superstructureHeight: 3 }], berths } });
    const across = (r: typeof plain) => r.loads[0]!.cases.find((c) => c.id === 'perp+')!.wind;
    // q · Cd(2.0) · 30 m · 3 m more across.
    expect(across(built) - across(plain)).toBeCloseTo(windPressure(15) * 2 * 30 * 3, 6);
  });

  it('soft clay / mud: no friction model, pile anchors until the cohesive model is given', () => {
    const mud = plan({ seabed: 'softClayMud' });
    expect(mud.lines.filter((l) => l.fixing === 'seabed').every((l) => l.status === 'PILE' && Number.isNaN(l.requiredAnchorKg))).toBe(true);
    expect(codes(mud)).toContain('NO_FRICTION_MODEL');
    // Cohesive model (spec 5.3) of a 3 t block: 20 · 3 + (2 · 10 · 0.5 + ½ · 6 · 0.25) · 1.5 = 76.1 kN.
    const cohesive = { Su_z: 20, Su_a: 10, A: 3, B: 1.5, z: 0.5, gammaB: 6, massDryKg: 3000 };
    const held = plan({ seabed: 'softClayMud', cohesive, windSpeed: 15, waveMin: 0.5 });
    for (const l of held.lines.filter((x) => x.fixing === 'seabed')) {
      expect(l).toMatchObject({ status: 'OK', anchorId: 'a3000' });
      expect(l.governing!.anchorCapacity).toBeCloseTo(76.125, 9);
    }
    expect(codes(held)).not.toContain('NO_FRICTION_MODEL');
  });

  it('a capacity factor above 1 needs a documented basis; it divides the required mass', () => {
    const cf = plan({ seabed: 'gravelCoarseSand', windSpeed: 15, waveMin: 0.5, capacityFactor: 2 });
    expect(codes(cf)).toContain('CAPACITY_FACTOR_WITHOUT_SOURCE');
    expect(codes(plan({ seabed: 'gravelCoarseSand', capacityFactor: 2, capacityFactorSource: 'pull test 2026' }))).not.toContain('CAPACITY_FACTOR_WITHOUT_SOURCE');
    const l1 = seabed[0]!;
    const l2 = cf.lines.find((l) => l.id === l1.id)!;
    expect(l2.requiredAnchorKg).toBeLessThan(l1.requiredAnchorKg);
  });

  it('two blocks in tandem only as the last resort, after more lines; never with one per line chosen (D75)', () => {
    // 3 t pieces, base stations only: one does not hold, two in tandem do.
    const t = plan({ seabed: 'stiffClay', windSpeed: 12, waveMin: 0.5, maxAnchorMass: 3000 });
    const pairs = t.lines.filter((l) => l.anchorCount === 2);
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.every((l) => l.status === 'OK' && l.anchorKind === 'block')).toBe(true);
    expect(t.issues.find((i) => i.code === 'TANDEM_ANCHORS')!.message).toMatch(/^\d+ lines have 2 anchors in tandem, joined by chain, where one anchor of at most 3 000 kg does not hold even at the minimum line spacing \(D75; /);
    expect(codes(plan({ seabed: 'stiffClay', windSpeed: 12, waveMin: 0.5, maxAnchorMass: 3000, maxAnchorsPerLine: 1 }))).not.toContain('TANDEM_ANCHORS');
    // With more lines allowed, one 3 t anchor per line holds at a closer spacing first: no tandem.
    const more = plan({ seabed: 'stiffClay', windSpeed: 12, waveMin: 0.5, maxAnchorMass: 3000, autoLineCount: true });
    expect(more.lines.filter((l) => l.fixing === 'seabed').every((l) => l.status === 'OK' && l.anchorCount === 1)).toBe(true);
    expect(codes(more)).toContain('LINES_ADDED');
    expect(codes(more)).not.toContain('TANDEM_ANCHORS');
  });

  it('the thinnest chain of the pontoons: 20 mm by default (owner, D75)', () => {
    const thick = plan({ minChainDiameter: 20 });
    const ids = new Set(thick.lines.filter((l) => l.fixing === 'seabed').map((l) => l.chainId));
    expect([...ids]).toEqual(['c22']);
    expect(new Set(seabed.map((l) => l.chainId)).has('c22')).toBe(false);
  });

  it('D84: a complete screening sets the anchoring’s wave load: none up to 0.3 m, linear to 2 kN/m at 0.6 m, in proportion above', () => {
    const perp = (r: ReturnType<typeof plan>) => r.loads[0]!.cases.find((c) => c.id === 'perp+')!.wave;
    const at = (hs50: number, over: Partial<AnchoringParams> = {}, complete = true) => plan({ waveMin: 2, ...over }, { waves: { exceeding: [], hs50, complete } });
    expect(perp(at(0.25))).toBe(0);
    expect(perp(at(0.3))).toBe(0);
    expect(perp(at(0.45))).toBeCloseTo(1 * 30, 9);
    expect(perp(at(0.6))).toBeCloseTo(2 * 30, 9);
    expect(perp(at(0.9))).toBeCloseTo(3 * 30, 9);
    // No AS 3962 minimum warning: the load is the screening's, not a value entered below 2 kN/m.
    expect(codes(at(0.25))).toContain('WAVE_LOAD_FROM_SCREENING');
    expect(codes(at(0.25))).not.toContain('WAVE_MIN_BELOW_AS3962');
    expect(at(0.25).issues.find((i) => i.code === 'WAVE_LOAD_FROM_SCREENING')!.message).toBe(
      'Wave line load on the anchoring 0.00 kN/m from the wave screening: largest 50-year Hm0 0.25 m, at most 0.30 m: no wave load on the anchoring (UFC 4-152-07 6-3.4.7.2: waves of 1 ft or less are generally not significant; UFC 4-159-03 Table 3-9: waves neglected in quasi-static mooring design). The 2 kN/m of AS 3962:2020 4.8.2.3 still applies to the pontoons and their connections; the static wave load here is not a dynamic analysis (mean drift and wave-frequency forces) and a wave analysis should set it.',
    );
    expect(at(0.45).issues.find((i) => i.code === 'WAVE_LOAD_FROM_SCREENING')!.message).toContain('2.0 kN/m × (0.45 − 0.30) / (0.60 − 0.30), linear (D84, an assumption)');
    // UFC 4-159-03 Table 3-10: special analysis above 0.46 m for small craft.
    expect(codes(at(0.45))).not.toContain('WAVE_DYNAMIC_ANALYSIS');
    expect(codes(at(0.5))).toContain('WAVE_DYNAMIC_ANALYSIS');
    // 'minimum' keeps D76; an incomplete screening falls back to it, with a note.
    expect(perp(at(0.25, { anchorWaveLoad: 'minimum' }))).toBeCloseTo(2 * 30, 9);
    expect(codes(at(0.25, { anchorWaveLoad: 'minimum' }))).not.toContain('WAVE_LOAD_MINIMUM_USED');
    expect(perp(at(0.25, {}, false))).toBeCloseTo(2 * 30, 9);
    expect(codes(at(0.25, {}, false))).toContain('WAVE_LOAD_MINIMUM_USED');
    expect(codes(plan({ waveMin: 2 }))).toContain('WAVE_LOAD_MINIMUM_USED');
    // A minimum entered below 2 kN/m is a wave analysis: used as given; a wave analysis' line load counts.
    expect(perp(at(0.25, { waveMin: 0.5 }))).toBeCloseTo(0.5 * 30, 9);
    expect(perp(at(0.25, { waveLineLoad: 1.2 }))).toBeCloseTo(1.2 * 30, 9);
    // Another zero point.
    expect(perp(at(0.25, { waveLoadZeroHs: 0.15 }))).toBeCloseTo(((2 * 0.1) / 0.45) * 30, 9);
  });

  it('D84: screeningWaveLoad', () => {
    expect(screeningWaveLoad(0.3, 2, 0.3, 0.6)).toBe(0);
    expect(screeningWaveLoad(0.4, 2, 0.3, 0.6)).toBeCloseTo(2 / 3, 12);
    expect(screeningWaveLoad(1.2, 2, 0.3, 0.6)).toBeCloseTo(4, 12);
    // Zero point at or above the full one: none up to it, then the D76 proportion (at least the minimum).
    expect(screeningWaveLoad(0.5, 2, 0.6, 0.6)).toBe(0);
    expect(screeningWaveLoad(0.7, 2, 0.6, 0.6)).toBeCloseTo((2 * 0.7) / 0.6, 12);
    expect(screeningWaveLoad(0.7, 2, 0.3, 0)).toBe(2);
  });

  it('the wave minimum is never below 2 kN/m and grows with the screening’s 50-year wave above 0.6 m (AS 3962:2020 4.8.2.3, D76)', () => {
    const perp = (r: ReturnType<typeof plan>) => r.loads[0]!.cases.find((c) => c.id === 'perp+')!.wave;
    const at = (hs50: number | null, over: Partial<AnchoringParams> = {}) => plan({ waveMin: 2, ...over }, { waves: { exceeding: [], hs50 } });
    expect(perp(at(0.15))).toBeCloseTo(2 * 30, 9);
    expect(perp(at(0.6))).toBeCloseTo(2 * 30, 9);
    expect(perp(at(null))).toBeCloseTo(2 * 30, 9);
    expect(perp(at(0.9))).toBeCloseTo(3 * 30, 9);
    expect(perp(at(1.2))).toBeCloseTo(4 * 30, 9);
    expect(perp(at(0.9, { waveLoadFullHs: 0 }))).toBeCloseTo(2 * 30, 9);
    expect(codes(at(0.3))).not.toContain('WAVE_LOAD_FROM_SCREENING');
    const high = at(0.9);
    expect(high.issues.find((i) => i.code === 'WAVE_LOAD_FROM_SCREENING')!.message).toBe(
      "Wave line load at least 3.00 kN/m: 2.0 kN/m × 0.90 m / 0.60 m. The screening's largest 50-year wave is above the 0.60 m of AS 3962:2020 Table 4.2, for which the 2 kN/m minimum is given; the minimum is raised in proportion to the wave height (D76, an assumption). A wave analysis should set the wave load.",
    );
    // A minimum below 2 kN/m from a more specific analysis is used as given (and warned), not raised.
    const analysed = plan({ waveMin: 0.5 }, { waves: { exceeding: [], hs50: 0.9 } });
    expect(perp(analysed)).toBeCloseTo(0.5 * 30, 9);
    expect(codes(analysed)).toContain('WAVE_MIN_BELOW_AS3962');
    // A wave analysis' own line load still counts when larger.
    expect(perp(plan({ waveMin: 2, waveLineLoad: 3.5 }, { waves: { exceeding: [], hs50: 0.9 } }))).toBeCloseTo(3.5 * 30, 9);
  });


  it('square legs (0°) leave the load along the pier unresisted: an error', () => {
    const square = plan({ splayAngle: 0, windSpeed: 8 });
    const errs = square.issues.filter((i) => i.code === 'NO_LEG_FOR_DIRECTION');
    expect(errs.map((e) => e.severity)).toEqual(['error', 'error']);
    expect(errs.map((e) => e.message.slice(0, 7))).toEqual(['P1 par+', 'P1 par-']);
  });

  it('a 4 × depth chain is flagged against the FCG / Top Marine rule', () => {
    expect(codes(plan({ chainLengthFactor: 4.5 }))).toContain('CHAIN_BELOW_5_DEPTHS');
    expect(codes(plan({ chainLengthFactor: 3 }))).toContain('CHAIN_BELOW_4_DEPTHS');
  });

  it('warnings: winter use (D17), boats outside Table 4.4, over 25 m, waves above the criteria', () => {
    expect(codes(r)).toContain('WINTER_IN_WATER');
    expect(codes(plan({ winterInWater: false }))).not.toContain('WINTER_IN_WATER');
    // D81: without an ice thickness the D17 case asks for one; with one the ice data names the 30 m pier.
    expect(codes(r)).toContain('ICE_THICKNESS_NOT_GIVEN');
    expect(codes(plan({ winterInWater: false }))).not.toContain('ICE_THICKNESS_NOT_GIVEN');
    const ice = plan({ iceThickness: 0.4 }).issues.filter((i) => i.code.startsWith('ICE_'));
    expect(ice.map((i) => i.code)).toEqual(['ICE_DATA']);
    expect(ice[0]!.message).toContain('h² MN = 160 kN');
    expect(ice[0]!.message).toContain('1500–3000 kN along the longest pontoon (P1, 30.0 m)');
    expect(plan({ iceThickness: 0.4, anchorSystem: 'piles' }).issues.find((i) => i.code === 'ICE_DATA')!.message).toMatch(/the plan has \d+ piles/);
    expect(DEFAULT_ANCHORING.iceThickness).toBe(0);
    const small = { ...boat, length: 6 };
    expect(codes(plan({}, { classes: [small] }))).toContain('VESSEL_OUTSIDE_TABLE_4_4');
    expect(codes(plan({}, { classes: [{ ...boat, length: 30 }] }))).toContain('VESSEL_OVER_25M_TODO');
    expect(plan({}, { waves: { exceeding: ['E'] } }).issues.find((i) => i.code === 'WAVE_LOAD_ABOVE_CRITERIA')!.message).toMatch(/^The waves from E exceed/);
  });

  it('the spec’s required text and notes', () => {
    expect(MOORING_DISCLAIMER).toBe("Preliminary sizing. Does not replace the designer's calculation, a geotechnical survey or the manufacturer's (e.g. Seaflex/JFlex) design. Ice loads are not designed.");
    const text = MOORING_NOTES.map((n) => n.text).join(' ');
    for (const s of ['lower-bound estimate', 'OTC 6033', 'several small anchors', 'Tobiasson & Kollmeyer', 'Parainen', 'JFlex', 'TODO']) expect(text).toContain(s);
  });

  it('is deterministic', () => {
    expect(plan()).toEqual(plan());
  });
});

describe('the layout of other legs', () => {
  it('tip chains: a pier of 10 m or more gets two crossed chains at its head, splayed outwards (D30)', () => {
    const r = plan({ tipAnchorMinLength: 10 });
    const tips = r.lines.filter((l) => l.role === 'tip');
    expect(tips.map((l) => l.id)).toEqual(['P1-T1', 'P1-T2']);
    expect(tips.every((l) => l.splay === 'head' && l.fix.y === 30)).toBe(true);
  });

  it('a pier reached by a gangway: two shore chains crossed under it to the wall (D49), holding it towards the head', () => {
    const near: Site = { ...site, shoreline: [{ x: -100, y: -4 }, { x: 100, y: -4 }] };
    const r = plan({ landAnchors: 'wall' }, { site: near });
    const shore = r.lines.filter((l) => l.role === 'shore');
    expect(shore.map((l) => l.id)).toEqual(['P1-S1', 'P1-S2']);
    // D66: the chains of the first joint splayed towards the shore would reach land: to the wall too.
    expect(r.lines.filter((l) => l.landed === 'wall').map((l) => l.id)).toEqual(['P1-A5', 'P1-A6']);
    expect(r.lines.filter((l) => l.landed).every((l) => Math.abs(l.anchor.y + 4) < 1e-6)).toBe(true);
    for (const l of shore) {
      expect(l.anchorKind).toBeNull();
      expect(l.chainLength).toBeCloseTo(4 / Math.SQRT1_2 + 1.5 + 0.9, 9);
      // They hold the pier towards its head (par+) and, splayed, one side each; never towards the shore.
      expect(l.loadCases.some((c) => c.case === 'par+')).toBe(true);
      expect(l.loadCases.some((c) => c.case === 'par-')).toBe(false);
    }
    expect(new Set(shore.flatMap((l) => l.loadCases.map((c) => c.case)))).toEqual(new Set(['par+', 'perp+', 'perp-']));
  });

  it('an access pontoon in front of the wall without piers: chains of its own on the water side and shore chains at its gangway (D28)', () => {
    const wall: Site = { ...site, shoreline: [{ x: -100, y: 0 }, { x: 100, y: 0 }], accessPontoons: [{ id: 'AP1', start: { x: -20, y: 2 }, end: { x: 20, y: 2 }, width: 3 }] };
    const r = anchoringPlan({ ...base(), layout: { piers: [], berths: [] }, site: wall, classes: [] });
    const own = r.lines.filter((l) => l.holdsId === 'AP1');
    const water = own.filter((l) => l.fixing === 'seabed');
    expect(water.length).toBeGreaterThan(0);
    // The water side is +y; every seabed leg points there.
    expect(water.every((l) => l.anchor.y > l.fix.y)).toBe(true);
    expect(own.filter((l) => l.fixing === 'wall')).toHaveLength(2);
    expect(codes(r)).toContain('ACCESS_PONTOON_SHORE_CHAINS');
    const alone = anchoringPlan({ ...base(), layout: { piers: [], berths: [] }, site: { ...wall, shoreline: [] }, classes: [] });
    expect(alone.lines.some((l) => l.anchor.y < l.fix.y)).toBe(true);
    expect(alone.issues.map((i) => i.code)).toContain('ACCESS_PONTOON_NO_SHORE');
  });

  it('tributary lengths: half-way to the neighbours, the ends to the member ends, shared at one position (I122)', () => {
    expect(tributaryLengths([10, 20, 30], 40)).toEqual([15, 10, 15]);
    expect(tributaryLengths([20, 10, 10], 40)).toEqual([25, 7.5, 7.5]);
    expect(tributaryLengths([50], 40)).toEqual([40]);
  });

  it('an access pontoon with piers attached to it: held by them and its shore chains, no chains of its own into the berths (D28, I122)', () => {
    // AP1 0 … 40 m along x, wall-side edge at y 0.5 (wall at y 0), water-side edge at y 3.5; PA and PB start from it.
    const wall: Site = { ...site, shoreline: [{ x: -100, y: 0 }, { x: 100, y: 0 }], accessPontoons: [{ id: 'AP1', start: { x: -20, y: 2 }, end: { x: 20, y: 2 }, width: 3 }] };
    const pa: MainPier = { id: 'PA', start: { x: -10, y: 3.5 }, end: { x: -10, y: 33.5 }, width: 3, locked: false, origin: 'manual' };
    const pb: MainPier = { ...pa, id: 'PB', start: { x: 10, y: 3.5 }, end: { x: 10, y: 33.5 } };
    const r = anchoringPlan({ ...base(), layout: { piers: [pa, pb], berths: [] }, site: wall, classes: [] });
    const own = r.lines.filter((l) => l.holdsId === 'AP1');
    expect(own.map((l) => [l.id, l.fixing])).toEqual([
      ['AP1-S1', 'wall'],
      ['AP1-S2', 'wall'],
    ]);
    const ap = r.loads.find((l) => l.id === 'AP1')!;
    const F = ap.cases.find((c) => c.id === 'perp+')!.F_uls;
    expect(ap.cases.find((c) => c.id === 'perp-')!.F_uls).toBeCloseTo(F, 9);
    // Off the wall (+y): PA 0–15 m, the gangway (middle) 15–25 m, PB 25–40 m; towards the wall: PA and PB 20 m each.
    expect(ap.transfers.map((x) => [x.case, x.to, x.toCase, x.kN / F])).toEqual([
      ['perp+', 'PA', 'par+', 15 / 40],
      ['perp+', 'PB', 'par+', 15 / 40],
      ['perp-', 'PA', 'par-', 0.5],
      ['perp-', 'PB', 'par-', 0.5],
    ]);
    // The shore chains hold the gangway's quarter off the wall (both active: cos 45° each) and never towards the wall.
    for (const l of own) {
      const off = l.loadCases.find((c) => c.case === 'perp+' && c.waterLevel === 'HW')!;
      expect(off.Th).toBeCloseTo((0.25 * F * DEFAULT_ANCHORING.unevenFactor) / (2 * Math.SQRT1_2), 6);
      expect(l.loadCases.some((c) => c.case === 'perp-')).toBe(false);
    }
    // The piers carry it with their own legs: their along cases are larger than without the access pontoon.
    const alone = anchoringPlan({ ...base(), layout: { piers: [pa, pb], berths: [] }, site: { ...site, shoreline: [{ x: -100, y: 0 }, { x: 100, y: 0 }] }, classes: [] });
    const peak = (res: typeof r, c: string) => Math.max(...res.lines.filter((l) => l.holdsId === 'PA').flatMap((l) => l.loadCases.filter((x) => x.case === c).map((x) => x.Th)));
    expect(peak(r, 'par+')).toBeGreaterThan(peak(alone, 'par+'));
    expect(peak(r, 'par-')).toBeGreaterThan(peak(alone, 'par-'));
    expect(r.issues.find((i) => i.code === 'ACCESS_PONTOON_SHORE_CHAINS')!.message).toContain('by the piers attached to it (PA, PB)');
  });

  it('a breakwater: outward pairs at both ends, sized as a wave attenuator with the FCG 2022 rules (D58)', () => {
    const bw: Site = { ...site, breakwaters: [{ id: 'BW1', start: { x: -40, y: 80 }, end: { x: 40, y: 80 }, product: '4300K' }] };
    const r = anchoringPlan({ ...base({ autoLineCount: true }), layout: { piers: [], berths: [] }, site: bw, classes: [] });
    const own = r.lines.filter((l) => l.holdsId === 'BW1');
    expect(own.filter((l) => l.role === 'tip')).toHaveLength(4);
    expect(r.loads[0]!.kind).toBe('breakwater');
    // D72: with the lines added for 5 t anchors the FCG anchor mass per metre is met.
    expect(r.issues.map((i) => i.code)).toEqual(expect.arrayContaining(['BREAKWATER_ANCHORING', 'FCG_CHAIN', 'LINES_ADDED']));
    expect(r.issues.map((i) => i.code)).not.toContain('FCG_ANCHOR_MASS_PER_METRE');
  });

  it('a finger longer than the limit gets an end pile: half the full broadside wind of its boats (D31)', () => {
    // A thin finger between P1-L1 (ends at y 5) and P1-L2 (starts at y 5).
    const finger = { id: 'F1', pierId: 'P1', shape: [{ x: -1.5, y: 5 }, { x: -1.5, y: 5.02 }, { x: -15, y: 5.02 }, { x: -15, y: 5 }] };
    const big = { ...boat, length: 14 };
    const r = plan({ windSpeed: 22, autoLineCount: true }, { layout: { piers: [pier], berths, fingers: [finger] }, classes: [big] });
    expect(r.piles.filter((x) => x.kind !== 'guide')).toHaveLength(1);
    // The berths each side of the finger (P1-L1 ends at y 5, P1-L2 starts at 5): 2 boats.
    const q = windPressure(22);
    expect(r.piles[0]!.loadKn).toBeCloseTo((2 * q * 1.1 * vesselWindArea('motor', 14).beam) / 2, 9);
    expect(choosePileGuide(15)).toBe('G200');
    expect(choosePileGuide(71)).toBeNull();
  });

  it('anchors outside the water area are reported', () => {
    const tight: Site = { ...site, water: [{ x: -5, y: -40 }, { x: 5, y: -40 }, { x: 5, y: 100 }, { x: -5, y: 100 }] };
    expect(codes(plan({}, { site: tight }))).toContain('ANCHOR_OUTSIDE_WATER');
  });
});

describe('the block of one line (D62, D64)', () => {
  const opts = { maxPerLine: 1, maxBlockMassKg: 5000, seabed: 'mediumClay' };
  it('the cheapest block heavy enough, one per line; never several; none above the limit', () => {
    expect(chooseBlock(900, opts, LIST, 25.5)).toEqual({ pick: { product: LIST.products[4], count: 1, cost: 300 }, heaviestKg: 5000, reason: null });
    expect(chooseBlock(4000, opts, LIST, 25.5).pick!.product.id).toBe('a5000');
    expect(chooseBlock(8737, opts, LIST, 25.5)).toEqual({ pick: null, heaviestKg: 5000, reason: 'block: needs 8 737 kg, max product 5 000 kg' });
    expect(chooseBlock(8737, { ...opts, maxPerLine: 2 }, LIST, 25.5).pick).toMatchObject({ product: { id: 'a5000' }, count: 2 });
    expect(chooseBlock(12000, { ...opts, maxPerLine: 2 }, LIST, 25.5).reason).toBe('block: needs 12 000 kg, max product 2 × 5 000 kg');
    expect(chooseBlock(Infinity, opts, LIST, 25.5).reason).toBe('block: no friction capacity (the seabed slope leaves none)');
  });

  it('a block without a price only when no priced block holds', () => {
    const withUnpriced: PriceList = { ...LIST, products: [...LIST.products, product({ id: 'a4000-noprice', category: 'anchor', price: null, anchorMassKg: 4000 })] };
    expect(chooseBlock(3500, opts, withUnpriced, 25.5).pick!.product.id).toBe('a5000');
    const onlyUnpriced: PriceList = { ...LIST, products: LIST.products.filter((p) => p.category !== 'anchor').concat(product({ id: 'u', category: 'anchor', price: null, anchorMassKg: 4000 })) };
    expect(chooseBlock(3500, opts, onlyUnpriced, 25.5).pick).toEqual({ product: onlyUnpriced.products.at(-1), count: 1, cost: null });
  });

  it('the cost compared includes the installation when the price is the supply price', () => {
    const rates: PriceList = {
      ...LIST,
      products: [...LIST.products, product({ id: 'rate-diving-team', category: 'labour', unit: 'h', price: 180 }), product({ id: 'rate-work-boat', category: 'plant', unit: 'day', price: 800 })],
      parameters: [
        { key: 'diver_h_per_anchor', value: 1, unit: 'h', description: '', source: 'Assumption.' },
        { key: 'diver_h_per_tonne', value: 0.5, unit: 'h', description: '', source: 'Assumption.' },
        { key: 'anchors_per_boat_day', value: 8, unit: 'pcs', description: '', source: 'Assumption.' },
      ],
    };
    // 700 € + (1 h + 0.5 h/t · 3 t) · 180 €/h + 800 € / 8 = 1 250 €.
    expect(anchorPieceCost(LIST.products[6]!, rates, 25.5)).toBeCloseTo(1250, 9);
    expect(anchorPieceCost({ ...LIST.products[6]!, installedPrice: 999 }, rates, 25.5)).toBe(999);
  });

  it('older price lists: the per-line installation keys stand in', () => {
    const old: PriceList = { ...LIST, parameters: [{ key: 'diver_h_per_anchor_line', value: 2, unit: 'h', description: '', source: '' }, { key: 'boat_days_per_10_anchor_lines', value: 2, unit: 'day', description: '', source: '' }] };
    expect(installParams(old)).toEqual({ diverHoursPerAnchor: 2, diverHoursPerTonne: 0, anchorsPerBoatDay: 5, workBoatMaxLiftKg: 3000, legacyKeys: ['diver_h_per_anchor_line', 'boat_days_per_10_anchor_lines'] });
  });
});

describe('friction sensitivity (D62)', () => {
  it('block masses for μ 0.2 / 0.3 / 0.5 over every load case of each line', () => {
    const r = plan({ seabed: 'mediumClay', windSpeed: 12, autoLineCount: true });
    const s = frictionSensitivity(r.lines, DEFAULT_ANCHORING, LIST);
    expect(s.rows.map((x) => [x.friction, x.current])).toEqual([
      [0.2, false],
      [0.3, true],
      [0.5, false],
    ]);
    const mid = s.rows[1]!;
    expect(mid.maxKg).toBeCloseTo(Math.max(...r.lines.filter((l) => l.fixing === 'seabed').map((l) => l.requiredAnchorKg)), 6);
    expect(s.rows[0]!.maxKg).toBeGreaterThan(mid.maxKg);
    expect(s.rows[2]!.maxKg).toBeLessThan(mid.maxKg);
    expect(s.heaviestBlockKg).toBe(5000);
    expect(SOFT_CLAY_NOTE).toBe('Gravity block capacity in soft clay is highly uncertain; requires geotechnical data.');
  });
});

describe('anchors never on land (D66)', () => {
  // A shore wall 10 m east of the pier's centreline: the legs anchored on its right side (east) reach it.
  const wallSite: Site = { ...site, shoreline: [{ x: 10, y: -40 }, { x: 10, y: 100 }] };
  // The legs are crossed under the pier: those pointing east are fixed on its west edge.
  const eastIds = new Set(plan().lines.filter((l) => l.anchor.x > l.fix.x).map((l) => l.id));
  const east = (r: ReturnType<typeof plan>) => r.lines.filter((l) => eastIds.has(l.id));
  const west = (r: ReturnType<typeof plan>) => r.lines.filter((l) => !eastIds.has(l.id));

  it('the plan distance to the first shoreline or island edge along a chain', () => {
    const s = { shoreline: [{ x: 10, y: -10 }, { x: 10, y: 10 }], obstacles: [] };
    expect(landDistance(s, { x: 0, y: 0 }, { x: 1, y: 0 }, 30)).toBeCloseTo(10, 9);
    expect(landDistance(s, { x: 0, y: 0 }, { x: 1, y: 0 }, 9)).toBeNull();
    expect(landDistance(s, { x: 0, y: 0 }, { x: -1, y: 0 }, 30)).toBeNull();
    const island = { shoreline: [], obstacles: [{ id: 'i', kind: 'island' as const, shape: [{ x: 5, y: -2 }, { x: 8, y: -2 }, { x: 8, y: 2 }, { x: 5, y: 2 }] }] };
    expect(landDistance(island, { x: 0, y: 0 }, { x: 1, y: 0 }, 30)).toBeCloseTo(5, 9);
    // A rock is not land.
    expect(landDistance({ ...island, obstacles: [{ ...island.obstacles[0]!, kind: 'rock' as const }] }, { x: 0, y: 0 }, { x: 1, y: 0 }, 30)).toBeNull();
  });

  it('without land in the way nothing changes', () => {
    expect(plan().lines.some((l) => l.landed)).toBe(false);
    // The owner's choice (2026-11-24): a concrete block at the foot of the wall.
    expect(DEFAULT_ANCHORING.landAnchors).toBe('blockAtWall');
  });

  it('a chain that would reach land can be fixed to the wall where it meets it', () => {
    const free = plan();
    const r = plan({ landAnchors: 'wall' }, { site: wallSite });
    expect(east(free).every((l) => l.anchor.x > 10)).toBe(true);
    for (const l of east(r)) {
      expect([l.landed, l.fixing, l.anchorCount, l.anchorKind]).toEqual(['wall', 'wall', 0, null]);
      expect(l.anchor.x).toBeCloseTo(10, 6);
      // Straight on in the same direction as before.
      expect(l.dirDeg).toBeCloseTo(free.lines.find((x) => x.id === l.id)!.dirDeg, 9);
    }
    // The other side is left as it was.
    expect(west(r).map((l) => [l.fixing, l.anchor.x])).toEqual(west(free).map((l) => [l.fixing, l.anchor.x]));
    expect(codes(r)).toContain('ANCHOR_ON_LAND_TO_WALL');
    expect(r.lines.every((l) => l.anchor.x <= 10 + 1e-6)).toBe(true);
  });

  it('default: to a concrete block at the foot of the wall on a shortened chain', () => {
    const r = plan({}, { site: wallSite });
    const nominal = chainLengthFor(DEFAULT_ANCHORING.depth + DEFAULT_ANCHORING.highWater, DEFAULT_ANCHORING);
    for (const l of east(r)) {
      expect([l.landed, l.fixing]).toEqual(['blockAtWall', 'seabed']);
      expect(l.anchorCount + (l.status === 'PILE' ? 1 : 0)).toBeGreaterThan(0);
      // The block lies 1 m from the wall along the chain, in the water.
      const toWall = (10 - l.fix.x) / Math.cos((45 * Math.PI) / 180);
      expect(Math.hypot(l.anchor.x - l.fix.x, l.anchor.y - l.fix.y)).toBeCloseTo(toWall - 1, 6);
      expect(l.anchor.x).toBeLessThan(10);
      expect(l.chainLength).toBeLessThan(nominal);
    }
    expect(codes(r)).toContain('ANCHOR_ON_LAND_TO_BLOCK');
  });

  it('an anchor beyond another edge of the water area is kept, with a warning to draw the shoreline', () => {
    expect(codes(plan())).not.toContain('ANCHOR_OUTSIDE_WATER_AREA');
    const narrow: Site = { ...site, water: [{ x: -8, y: -40 }, { x: 8, y: -40 }, { x: 8, y: 100 }, { x: -8, y: 100 }] };
    const r = plan({}, { site: narrow });
    expect(r.lines.some((l) => l.landed)).toBe(false);
    expect(codes(r)).toContain('ANCHOR_OUTSIDE_WATER_AREA');
  });

  it('an anchor on an island is moved too', () => {
    const islandSite: Site = { ...site, obstacles: [{ id: 'isle', kind: 'island', shape: [{ x: 6, y: -40 }, { x: 60, y: -40 }, { x: 60, y: 100 }, { x: 6, y: 100 }] }] };
    const r = plan({ landAnchors: 'wall' }, { site: islandSite });
    expect(east(r).every((l) => l.landed === 'wall' && Math.abs(l.anchor.x - 6) < 1e-6)).toBe(true);
    // By default a block 1 m off the island's edge, in the water.
    const block = plan({}, { site: islandSite });
    expect(east(block).every((l) => l.landed === 'blockAtWall' && l.anchor.x < 6)).toBe(true);
  });
});
