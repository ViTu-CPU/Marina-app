/**
 * D75, D76: the screening's largest 50-year wave, which raises the minimum wave line load where it is
 * above 0.6 m (waveMin × Hs50 / waveLoadFullHs; never below waveMin). largestFiftyYearWave gives the
 * largest over the directions with a 50-year estimate, or null when none has one.
 */
import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../engine/demos';
import type { Project } from '../../engine/model';
import { waveAssessment } from '../../engine/waves';
import { largestFiftyYearWave } from '../costModel';

const FETCHES = [1200, 3000, 800, 0, 0, 0, 400, 2500];
function project(wind1: number | null, wind50: number | null, fetches = FETCHES): Project {
  const p = DEMO_PROJECTS[0]!.create();
  p.waves = { ...p.waves, wind1, wind50, sectors: p.waves.sectors.map((s, k) => ({ ...s, fetch: fetches[k]!, wind1: null, wind50: null })) };
  return p;
}
const hs50 = (p: Project) => largestFiftyYearWave(p.waves, waveAssessment(p.waves, p.anchoring.depth, []));

describe('largestFiftyYearWave (D75)', () => {
  it('is the largest 50-year Hm0 over the directions with a fetch', () => {
    const p = project(14, 20);
    const a = waveAssessment(p.waves, p.anchoring.depth, [])!;
    const heights = a.sectors.map((x) => x.events.find((e) => e.event === 'fiftyYear')!.waves.hm0);
    expect(heights).toHaveLength(FETCHES.filter((f) => f > 0).length);
    expect(hs50(p)).toBe(Math.max(...heights));
    expect(hs50(p)).toBeGreaterThan(0);
  });

  it('a longer fetch gives a larger wave', () => {
    expect(hs50(project(14, 20, FETCHES.map((f) => f * 2)))!).toBeGreaterThan(hs50(project(14, 20))!);
  });

  it('is null without a 50-year wind (no estimate: the full minimum applies)', () => {
    expect(hs50(project(14, null))).toBeNull();
  });

  it('is null without any fetch', () => {
    expect(hs50(project(14, 20, FETCHES.map(() => 0)))).toBeNull();
  });
});
