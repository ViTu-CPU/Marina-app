// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

// The tiles: the second layer (the detailed plan) fails when its URL says so.
vi.mock('./waveMap', async (orig) => ({
  ...(await orig<typeof import('./waveMap')>()),
  loadTile: vi.fn(async (url: string) => (url.startsWith('fail') ? null : ({} as HTMLImageElement))),
}));

import { renderSiteMap, type SiteMapPlan } from './siteMap';

const plan: SiteMapPlan = {
  width: 512,
  height: 512,
  zoom: 15,
  tiles: [{ z: 15, x: 1, y: 1, left: 0, top: 0 }],
  outlines: [],
  marker: { x: 256, y: 256 },
  scale: { metres: 100, pixels: 80 },
};

describe('site map rendering (U46 review)', () => {
  afterEach(() => vi.restoreAllMocks());
  const fakeCanvas = () => {
    const ctx = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => undefined), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,X');
  };

  it('draws when every layer has tiles', async () => {
    fakeCanvas();
    expect(await renderSiteMap(plan, [() => 'base', () => 'plan'], ['©'])).toBe('data:image/png;base64,X');
  });

  it('a detailed plan whose plan layer did not load is no figure (not a base map titled "Detailed plan")', async () => {
    fakeCanvas();
    expect(await renderSiteMap(plan, [() => 'base', () => 'fail-plan'], ['©'])).toBeNull();
  });
});
