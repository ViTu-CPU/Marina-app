/**
 * I102, D64: the anchor model against the owner's reference drawing (Iisalmen sataman aallonmurtaja,
 * asennuspiirustus 23.1.2023, D46): 100 m of 20 m pontoons, chains from the joints at about 45° to
 * 20 anchors of 3 200 kg, 22 mm Grade 40 chains of 30 m. Its design depth, loads and seabed are not
 * known (D56), so the case uses the defaults (design depth 4 m, Assumption) with Porovesi's water
 * levels (SYKE 0406100: high and low water 1.4 m, I95) and the built-in price list.
 *
 * Since D64 the sizing is the owner's specification: the minimum wave line load of 2 kN/m (× 1.5)
 * applies to every pontoon and the anchor holds by friction only. The friction model asks for many
 * times the drawing's 3 200 kg, as the spec's own Appendix B note says for 10 t anchors ("the tool
 * does not hide this difference"). Since D72 the tool adds lines (blocks of at most 5 t) instead of
 * heavier anchors, and with the line count fixed holds the pontoon by guide piles. Since D75 guide piles
 * come only when the user allows them (Anchoring system); by default the failing lines are marked insufficient.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePriceListFile } from '../../catalog/priceList';
import { anchoringPlan, DEFAULT_ANCHORING, type AnchoringInput, type AnchoringParams } from '../anchoring';
import type { PriceList } from '../catalog';
import type { MainPier, Site } from '../model';

const parsed = parsePriceListFile(readFileSync('data/hinnasto.xlsx'), 'hinnasto.xlsx');
if (!parsed.ok) throw new Error(parsed.errors.join('; '));
const LIST: PriceList = parsed.priceList;

// 5 × 19.90 m Premier 2700 modules (D44), the shore 30 m away (no shore chains).
const pier: MainPier = { id: 'P1', start: { x: 0, y: 0 }, end: { x: 0, y: 99.5 }, width: 2.7, locked: false, origin: 'manual' };
const site: Site = {
  water: [{ x: -300, y: -30 }, { x: 300, y: -30 }, { x: 300, y: 300 }, { x: -300, y: 300 }],
  shoreline: [{ x: -300, y: -30 }, { x: 300, y: -30 }],
  entrance: { a: { x: -300, y: 300 }, b: { x: 300, y: 300 } },
  obstacles: [],
  zones: [],
};
const plan = (over: Partial<AnchoringParams> = {}, waves?: AnchoringInput['waves']) =>
  anchoringPlan({
    layout: { piers: [pier], berths: [] },
    site,
    classes: [],
    params: { ...DEFAULT_ANCHORING, highWater: 1.4, lowWater: 1.4, ...over },
    priceList: LIST,
    vatPct: 25.5,
    pierFreeboard: 0.56,
    moduleLengths: [19.9, 16.05, 12.2],
    ...(waves ? { waves } : {}),
  });

const seabedLines = (p: ReturnType<typeof plan>) => p.lines.filter((l) => l.fixing === 'seabed');
const totalMass = (p: ReturnType<typeof plan>) => seabedLines(p).reduce((a, l) => a + l.requiredAnchorKg, 0);
/** The drawing: 20 anchors of 3 200 kg. */
const DRAWING_KG = 20 * 3200;

describe('reference drawing, Iisalmi (I102, D64, D72, D76)', () => {
  const r = plan();

  it('has as many chains as the drawing where 2 t blocks hold (fixed line count)', () => {
    // Coarse gravel, 10 m/s, an analysed wave below 2 kN/m and a documented capacity factor: no lines added.
    const light = plan({ autoLineCount: false, seabed: 'gravelCoarseSand', windSpeed: 10, waveMin: 0.3, capacityFactor: 2, capacityFactorSource: 'example: measured embedment' });
    expect(seabedLines(light)).toHaveLength(20);
    expect(light.piles).toHaveLength(0);
  });

  it('the spec’s loads: wind on the pontoon and the 2 kN/m minimum wave load × 1.5 across', () => {
    const across = r.loads[0]!.cases.find((c) => c.id === 'perp+')!;
    // qz = 0.0006 · 22² = 0.2904 kPa; 2.0 · 99.5 · 0.56 m² of pontoon side.
    expect(across.wind).toBeCloseTo(0.2904 * 2 * 99.5 * 0.56, 6);
    expect(across.wave).toBeCloseTo(2 * 99.5, 6);
    expect(across.F_uls).toBeCloseTo(across.wind + 1.5 * across.wave, 6);
  });

  it('by friction alone on medium clay no 5 t block holds the drawing’s 20 chains, and the 5 t anchors it would need do not fit 2 m apart: insufficient (D72, D76)', () => {
    expect(seabedLines(r)).toHaveLength(20);
    expect(seabedLines(r).every((l) => l.status === 'INSUFFICIENT')).toBe(true);
    expect(r.issues.find((i) => i.code === 'CHAIN_INSUFFICIENT')!.message).toMatch(/even with more stations \(at least 2\.0 m apart, 2\.0 m between concrete anchors\) and 2 anchors of 5 000 kg in tandem/);
    // Without the clearance (D72): many times the drawing’s anchor mass in lines of at most 5 t.
    const packed = plan({ minAnchorClearance: 0 });
    expect(seabedLines(packed).length).toBeGreaterThan(5 * 20);
    expect(seabedLines(packed).every((l) => l.status === 'OK' && l.requiredAnchorKg <= 5000)).toBe(true);
    expect(totalMass(packed)).toBeGreaterThan(10 * DRAWING_KG);
    expect(packed.issues.map((i) => i.code)).toContain('LINES_ADDED');
  });

  it('with the line count fixed and chains only (default, D75) the failing lines are marked insufficient, not replaced', () => {
    const fixed = plan({ autoLineCount: false });
    expect(fixed.piles).toHaveLength(0);
    expect(seabedLines(fixed)).toHaveLength(20);
    expect(seabedLines(fixed).some((l) => l.status === 'INSUFFICIENT' && l.anchorId === null)).toBe(true);
    expect(fixed.issues.map((i) => i.code)).toContain('CHAIN_INSUFFICIENT');
    expect(fixed.issues.map((i) => i.code)).not.toContain('GUIDE_PILES');
  });

  it('with the line count fixed and guide piles allowed it is held by guide piles on its sides instead of chains (D72, D75)', () => {
    const fixed = plan({ autoLineCount: false, anchorSystem: 'chainOrPiles' });
    expect(seabedLines(fixed)).toHaveLength(0);
    expect(fixed.piles.length).toBeGreaterThanOrEqual(2);
    expect(fixed.piles.every((x) => x.kind === 'guide' && x.placement === 'side' && x.holdsId === 'P1')).toBe(true);
    expect(fixed.issues.map((i) => i.code)).toContain('GUIDE_PILES');
  });

  it('crossed chains of neighbouring joints end close together: reported, not moved (D76)', () => {
    // Wind only (an analysed wave of 0): the drawing’s 20 chains hold; the 45° chains of neighbouring
    // joints, 19.9 m apart, reach nearly the same place on the seabed.
    const wind = plan({ waveMin: 0 });
    expect(seabedLines(wind).every((l) => l.status === 'OK')).toBe(true);
    expect(wind.issues.find((i) => i.code === 'ANCHORS_TOO_CLOSE')!.message).toMatch(/^\d+ pairs of concrete anchors lie closer than 2\.0 m to each other, concrete to concrete \(closest P1-A\d+ and P1-A\d+: [\d.]+ m;/);
    expect(plan({ waveMin: 0, minAnchorClearance: 0 }).issues.map((i) => i.code)).not.toContain('ANCHORS_TOO_CLOSE');
  });

  it('D84: with a complete screening of small waves (50-year Hm0 0.25 m) the drawing’s 20 chains hold', () => {
    // No wave load on the anchoring up to 0.3 m (UFC 4-152-07 6-3.4.7.2); the defaults otherwise
    // (22 m/s, medium clay μ 0.3, factor of safety 1.5, friction only): 20 anchors of about 4.1 t,
    // 1.3 × the drawing's 3 200 kg. The friction-only capacity is the remaining difference.
    const calm = plan({}, { exceeding: [], hs50: 0.25, complete: true });
    expect(seabedLines(calm)).toHaveLength(20);
    expect(seabedLines(calm).every((l) => l.status === 'OK' && l.anchorCount === 1)).toBe(true);
    expect(totalMass(calm) / DRAWING_KG).toBeGreaterThan(1.2);
    expect(totalMass(calm) / DRAWING_KG).toBeLessThan(1.4);
    expect(calm.issues.map((i) => i.code)).not.toContain('WAVE_MIN_BELOW_AS3962');
  });

  it('only a documented capacity factor or a wave analysis brings them down', () => {
    // A wave analysis giving less than 2 kN/m (with its warning) and a measured embedment (capacity factor with a source).
    const analysed = plan({ waveMin: 0.3, capacityFactor: 2, capacityFactorSource: 'example: measured embedment' });
    expect(seabedLines(analysed).every((l) => l.status === 'OK')).toBe(true);
    expect(totalMass(analysed)).toBeLessThan(3 * DRAWING_KG);
    expect(analysed.issues.map((i) => i.code)).toContain('WAVE_MIN_BELOW_AS3962');
    expect(analysed.issues.map((i) => i.code)).not.toContain('CAPACITY_FACTOR_WITHOUT_SOURCE');
  });
});
