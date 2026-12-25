import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../engine/demos';
import { generateLayouts } from '../../engine/generate';
import { TILE_PIXELS, WGS84_A } from '../../state/geo';
import { siteMapPlan } from './siteMap';
import { MAX_FIGURE_TILES } from './waveMap';

const project = DEMO_PROJECTS[0]!.create();
const layout = generateLayouts({ site: project.site, boatClasses: project.boatClasses, params: project.params, objective: project.objective }).layouts[0]!;
const position = { lat: 60.16, lon: 24.96 };
const groundWidth = (zoom: number, width: number) => (width * Math.cos((position.lat * Math.PI) / 180) * 2 * Math.PI * WGS84_A) / (TILE_PIXELS * 2 ** zoom);

describe('site map figure (U46)', () => {
  it('centres the marker on the site position', () => {
    const plan = siteMapPlan({ position, origin: position, site: project.site, layout, spanM: 3000 });
    expect(Math.abs(plan.marker.x - plan.width / 2)).toBeLessThan(1);
    expect(Math.abs(plan.marker.y - plan.height / 2)).toBeLessThan(1);
  });

  it('shows at least the span, at the largest zoom that does', () => {
    const plan = siteMapPlan({ position, origin: position, site: project.site, layout, spanM: 3000 });
    expect(groundWidth(plan.zoom, plan.width)).toBeGreaterThanOrEqual(3000);
    expect(groundWidth(plan.zoom + 1, plan.width)).toBeLessThan(3000);
  });

  it('draws the outline only with a map origin', () => {
    expect(siteMapPlan({ position, origin: null, site: project.site, layout, spanM: 3000 }).outlines).toEqual([]);
    const outlines = siteMapPlan({ position, origin: position, site: project.site, layout, spanM: 3000 }).outlines;
    expect(outlines.filter((o) => o.kind === 'water')).toHaveLength(1);
    expect(outlines.filter((o) => o.kind === 'pier')).toHaveLength(layout.piers.length);
    expect(outlines.find((o) => o.kind === 'pier')!.points).toHaveLength(2);
  });

  it('keeps within the tile limit for a large image', () => {
    const plan = siteMapPlan({ position, origin: position, site: project.site, layout, spanM: 50000, width: 4000, height: 4000 });
    expect(plan.tiles.length).toBeLessThanOrEqual(MAX_FIGURE_TILES);
    expect(plan.tiles.every((t) => t.left < plan.width && t.top < plan.height && t.left + TILE_PIXELS > 0 && t.top + TILE_PIXELS > 0)).toBe(true);
  });
});
