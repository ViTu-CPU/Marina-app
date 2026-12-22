import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../engine/demos';
import { changedInputs, snapshotInputs } from '../inputChanges';

const demo = () => DEMO_PROJECTS[0]!.create();

describe('changedInputs (proposal B11)', () => {
  it('lists nothing when the inputs are those of the snapshot', () => {
    const p = demo();
    expect(changedInputs(snapshotInputs(p), p)).toEqual([]);
  });

  it('names the changed parts of the site, the boat classes and each changed parameter', () => {
    const p = demo();
    const before = snapshotInputs(p);
    const changed = {
      ...p,
      site: { ...p.site, obstacles: [...p.site.obstacles, { id: 'o9', kind: 'other' as const, shape: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }] }] },
      boatClasses: p.boatClasses.map((c, i) => (i === 0 ? { ...c, share: c.share + 1 } : c)),
      params: { ...p.params, fairwayMin: p.params.fairwayMin + 1, shoreGap: p.params.shoreGap + 1 },
    };
    expect(changedInputs(before, changed)).toEqual(['site.obstacles', 'boatClasses', 'params.fairwayMin', 'params.shoreGap']);
  });

  it('counts the design depth only for stern buoys, as the fingerprint does (D35)', () => {
    const p = demo();
    const deeper = { ...p, anchoring: { ...p.anchoring, depth: p.anchoring.depth + 1 } };
    expect(changedInputs(snapshotInputs(p), deeper)).toEqual([]);
    const buoys = { ...p, params: { ...p.params, berthType: 'sternBuoy' as const } };
    expect(changedInputs(snapshotInputs(buoys), { ...buoys, anchoring: deeper.anchoring })).toEqual(['depth']);
  });
});
