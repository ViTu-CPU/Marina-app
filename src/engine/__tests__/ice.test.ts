/**
 * D81 (B2): ice data of Väylävirasto 86/2023, reported only. Expected values by hand from the
 * report's formulas: P = h² MN (3.1, p. 22), thermal pressure 50–100 kN/m (4.2 p. 49, 4.3 p. 54).
 */
import { describe, expect, it } from 'vitest';
import { iceIssues, pileVerticalIceKn, THERMAL_ICE_REFERENCE_KN_PER_M, WIND_ICE_KN_PER_M_PER_KM } from '../ice';
import { localizeMessage } from '../../ui/fiMessages';

describe('ice data (D81, Väylävirasto 86/2023)', () => {
  it('vertical ice load on a separate pile P = h² MN', () => {
    expect(pileVerticalIceKn(0.4)).toBeCloseTo(160, 9); // 0.4² = 0.16 MN
    expect(pileVerticalIceKn(0.6)).toBeCloseTo(360, 9);
    expect(pileVerticalIceKn(1)).toBe(1000);
    expect(pileVerticalIceKn(0)).toBe(0);
    expect(pileVerticalIceKn(-1)).toBe(0);
    expect(THERMAL_ICE_REFERENCE_KN_PER_M).toEqual([50, 100]);
    expect(WIND_ICE_KN_PER_M_PER_KM).toBe(1);
  });

  it('with a thickness: one warning with the orders of magnitude, the longest pontoon and the piles', () => {
    const [issue, ...rest] = iceIssues({ thickness: 0.4, winterInWater: true, longest: { id: 'P1', length: 30 }, piles: 6 });
    expect(rest).toEqual([]);
    expect(issue!.severity).toBe('warning');
    expect(issue!.code).toBe('ICE_DATA');
    expect(issue!.message).toContain('Ice 0.4 m thick');
    expect(issue!.message).toContain('h² MN = 160 kN');
    expect(issue!.message).toContain('the plan has 6 piles');
    // 50 × 30 = 1 500 kN, 100 × 30 = 3 000 kN.
    expect(issue!.message).toContain('1500–3000 kN along the longest pontoon (P1, 30.0 m)');
    expect(issue!.message).toContain('reported only, not designed');
    expect(issue!.message).toContain('not a value for pontoons');
  });

  it('the same note when the pontoons are lifted for the winter; without piles or pontoons those parts are left out', () => {
    const [issue] = iceIssues({ thickness: 0.6, winterInWater: false, longest: null, piles: 0 });
    expect(issue!.code).toBe('ICE_DATA');
    expect(issue!.message).toContain('h² MN = 360 kN');
    expect(issue!.message).not.toContain('piles (guide');
    expect(issue!.message).not.toContain('longest pontoon');
  });

  it('without a thickness: a request for it only when the pontoons stay in the water over winter (D17)', () => {
    const issues = iceIssues({ thickness: 0, winterInWater: true, longest: { id: 'P1', length: 30 }, piles: 0 });
    expect(issues.map((i) => i.code)).toEqual(['ICE_THICKNESS_NOT_GIVEN']);
    expect(issues[0]!.message).toContain('0.1–0.4 m in the mild winter 2022/23 (FMI)');
    expect(iceIssues({ thickness: 0, winterInWater: false, longest: null, piles: 0 })).toEqual([]);
  });

  it('every variant has its Finnish text', () => {
    const variants = [
      ...iceIssues({ thickness: 0.4, winterInWater: true, longest: { id: 'P1', length: 30 }, piles: 6 }),
      ...iceIssues({ thickness: 0.6, winterInWater: false, longest: null, piles: 0 }),
      ...iceIssues({ thickness: 0, winterInWater: true, longest: null, piles: 0 }),
    ];
    for (const { message } of variants) {
      const fi = localizeMessage(message, 'fi');
      expect(fi, message).not.toBe(message);
      expect(fi).not.toMatch(/\b(the|and|of|is|not|pontoons?)\b/);
    }
    const fi = localizeMessage(variants[0]!.message, 'fi');
    expect(fi).toContain('h² MN = 160 kN');
    expect(fi).toContain('suunnitelmassa on 6 paalua');
    expect(fi).toContain('pisimmän ponttonin (P1, 30.0 m) matkalla 1500–3000 kN');
    const fi2 = localizeMessage(variants[1]!.message, 'fi');
    expect(fi2).not.toContain('paalua (');
    expect(fi2).not.toContain('pisimmän');
  });
});
