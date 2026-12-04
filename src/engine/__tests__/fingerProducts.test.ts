import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../demos';
import { generateLayouts } from '../generate';
import type { BoatClass } from '../model';
import { fingerSize } from '../rows';

describe('finger products and pontoon fingers in generated layouts (D70)', () => {
  const demo = DEMO_PROJECTS.find((d) => d.id === 'rectBasin')!.create();
  const classes: BoatClass[] = [
    ...demo.boatClasses.map((c) => ({ ...c, share: c.share * 0.8 })),
    { id: 'c20', name: '20 m', length: 20, beam: 5.5, color: '#7c3aed', share: 0.2, count: 0 },
  ];
  const { layouts } = generateLayouts({ site: demo.site, boatClasses: classes, params: demo.params, objective: demo.objective });
  const top = layouts[0]!;

  it('20 m boats lie between pontoon fingers of the pier series; the other fingers are products', () => {
    expect(top.feasibility).not.toBe('geometricFail');
    expect(top.berths.some((b) => b.boatClassId === 'c20' && !b.removed)).toBe(true);
    const pontoons = top.fingers.filter((f) => f.kind === 'pontoon');
    expect(pontoons.length).toBeGreaterThan(0);
    for (const f of pontoons) {
      const size = fingerSize(f, top.piers)!;
      expect(size.width).toBeCloseTo(2.7, 6);
      expect(size.length).toBeCloseTo(16.05, 6);
    }
    // Every other finger has the width of a product of its length.
    const products = demo.params.fingerProducts;
    for (const f of top.fingers.filter((x) => x.kind !== 'pontoon')) {
      const size = fingerSize(f, top.piers)!;
      expect(products.some((p) => Math.abs(p.length - size.length) < 1e-6 && Math.abs(p.width - size.width) < 1e-6)).toBe(true);
    }
  });

  it('no geometric errors where fingers of different widths meet', () => {
    expect(top.issues.filter((i) => i.severity === 'error')).toEqual([]);
  });
});
