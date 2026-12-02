import { describe, expect, it } from 'vitest';
import { RAY_STEP_DEG } from '../../engine/fetchRays';
import type { AutoFetch } from '../../engine/waves';
import { MAX_FIGURE_TILES, waveMapPlan, worldPixel } from './waveMap';

/** Rays every 5° from Helsinki: 2 km everywhere, 5 km towards the east (85–95°), the radius (20 km) south. */
const af: AutoFetch = {
  source: 'test',
  position: { lat: 60.15, lon: 24.95 },
  radius: 20000,
  stepDeg: RAY_STEP_DEG,
  distances: Array.from({ length: 72 }, (_, i) => (i * 5 === 180 ? 20000 : i * 5 >= 85 && i * 5 <= 95 ? 5000 : 2000)),
  fetchedOn: '2026-12-02',
};

describe('wave report map (U37)', () => {
  it('web mercator pixels: the tile grid of OSM', () => {
    // Zoom 0: the whole world is one 256 px tile; (0, 0) in its middle.
    const p = worldPixel(0, 0, 0);
    expect(p.x).toBeCloseTo(128, 9);
    expect(p.y).toBeCloseTo(128, 9);
    expect(worldPixel(0, 180, 1).x).toBeCloseTo(512, 9);
  });

  it('fits every ray end inside the image, picks the tiles under it and a round scale bar', () => {
    const plan = waveMapPlan({ autoFetch: af, result: null, width: 1200, height: 780 });
    for (const r of plan.rays) {
      expect(r.to.x).toBeGreaterThanOrEqual(0);
      expect(r.to.x).toBeLessThanOrEqual(1200);
      expect(r.to.y).toBeGreaterThanOrEqual(0);
      expect(r.to.y).toBeLessThanOrEqual(780);
    }
    // One zoom level more would not fit the 20 km ray south (84 % of the height).
    const south = plan.rays[36]!;
    expect(south.to.y - plan.centre.y).toBeLessThanOrEqual(780 * 0.84);
    expect(south.to.y - plan.centre.y).toBeGreaterThan((780 * 0.84) / 2);
    expect(Math.abs(south.to.x - plan.centre.x)).toBeLessThan(1e-6);
    // The tiles cover the image.
    expect(plan.tiles.length).toBeGreaterThan(0);
    expect(plan.tiles.length).toBeLessThanOrEqual(MAX_FIGURE_TILES);
    expect(Math.min(...plan.tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...plan.tiles.map((t) => t.left + 256))).toBeGreaterThanOrEqual(1200);
    // Scale bar: a round length of about a fifth of the width.
    expect([10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]).toContain(plan.scale.metres);
    expect(plan.scale.pixels).toBeGreaterThan(1200 / 10);
    expect(plan.scale.pixels).toBeLessThan(1200 / 2.5);
  });

  it('labels the longest ray of each sector, marks rays that reached the radius, colours by result', () => {
    const plan = waveMapPlan({ autoFetch: af, result: null });
    const main = plan.rays.filter((r) => r.main);
    // One main ray per sector (ties: the first ray of the sector at that length).
    expect(main.map((r) => r.sector)).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);
    expect(main.find((r) => r.sector === 'E')!.fetch).toBe(5000);
    expect(main.find((r) => r.sector === 'S')!.open).toBe(true);
    expect(plan.rays.every((r) => r.status === 'unknown')).toBe(true);
  });
});
