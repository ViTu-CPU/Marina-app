import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_START_MAP } from '../../engine/defaults';
import { DEMO_PROJECTS } from '../../engine/demos';
import type { Project } from '../../engine/model';
import type { AutoFetch } from '../../engine/waves';
import { prepareReportFigures, reportPosition, type FigureDeps } from './reportFigures';

const base = (): Project => {
  const p = DEMO_PROJECTS[0]!.create();
  return { ...p, map: { provider: 'osm', lat: 60.15, lon: 24.95, opacity: 1 }, waves: { ...p.waves, location: null, autoFetch: null } };
};
const layoutOf = (p: Project) => ({ ...p.layouts[0]!, piers: [] }) as never;
const deps = (over: Partial<FigureDeps> = {}): FigureDeps => ({
  renderSite: vi.fn(async (kind: 'location' | 'plan') => (kind === 'location' ? 'data:L' : 'data:P')),
  renderWaves: vi.fn(async () => 'data:W'),
  lookupPlan: vi.fn(async () => [{}]),
  ...over,
});

describe('report figures (U46)', () => {
  it('start map without water gives no position and no map calls', async () => {
    const p: Project = { ...base(), map: { ...DEFAULT_START_MAP, startMap: true }, site: { ...base().site, water: [] } };
    expect(reportPosition(p).position).toBeNull();
    const d = deps();
    const f = await prepareReportFigures(p, layoutOf(p), d);
    expect(f.location).toEqual({ missing: 'noPosition' });
    expect(f.plan).toEqual({ missing: 'noPosition' });
    expect(d.renderSite).not.toHaveBeenCalled();
  });

  it('placed map: location image and a plan when a plan area is found', async () => {
    const p = base();
    const d = deps();
    const f = await prepareReportFigures(p, layoutOf(p), d);
    expect(f.location).toEqual({ image: 'data:L' });
    expect(f.plan).toEqual({ image: 'data:P' });
    expect(vi.mocked(d.renderSite).mock.calls[0]![4]).toEqual(p.map);
  });

  it('outside Helsinki: no plan image', async () => {
    const p = base();
    const d = deps({ lookupPlan: vi.fn(async () => []) });
    const f = await prepareReportFigures(p, layoutOf(p), d);
    expect(f.plan).toEqual({ missing: 'outsideHelsinki' });
    expect(vi.mocked(d.renderSite).mock.calls.map((c) => c[0])).toEqual(['location']);
  });

  it('a lookup or a render that fails gives "no answer"', async () => {
    const p = base();
    const f = await prepareReportFigures(p, layoutOf(p), deps({ lookupPlan: vi.fn(async () => Promise.reject(new Error('x'))), renderSite: vi.fn(async () => null) }));
    expect(f.plan).toEqual({ missing: 'noAnswer' });
    expect(f.location).toEqual({ missing: 'noAnswer' });
  });

  it('waves: only with a map lookup of the fetches', async () => {
    const p = base();
    const d = deps();
    expect((await prepareReportFigures(p, layoutOf(p), d)).waves).toEqual({ missing: 'noFetches' });
    expect(d.renderWaves).not.toHaveBeenCalled();
    const af = { source: 'x', position: { lat: 60.15, lon: 24.95 }, radius: 5000, stepDeg: 5, distances: [] } as unknown as AutoFetch;
    const withFetch: Project = { ...p, waves: { ...p.waves, autoFetch: af } };
    expect((await prepareReportFigures(withFetch, layoutOf(withFetch), d)).waves).toEqual({ image: 'data:W' });
  });

  it('a wave position only: a position without an origin', () => {
    const p: Project = { ...base(), map: null, waves: { ...base().waves, location: { lat: 61, lon: 25 } } };
    expect(reportPosition(p)).toEqual({ position: { lat: 61, lon: 25 }, origin: null });
  });
});
