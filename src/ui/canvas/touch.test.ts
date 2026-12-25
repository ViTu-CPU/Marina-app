import { describe, expect, it } from 'vitest';
import { panBy, screenToWorld, type View } from '../../state/view';
import { pinchView } from './touch';

const view: View = { cx: 10, cy: -5, zoom: 2 };
const size = { width: 400, height: 600 };

describe('pinch zoom (U47)', () => {
  it('spreading two fingers to twice their distance doubles the zoom about the midpoint', () => {
    const mid = { x: 150, y: 250 };
    const before = screenToWorld(view, size, mid);
    const next = pinchView(view, size, [{ x: 130, y: 250 }, { x: 170, y: 250 }], [{ x: 110, y: 250 }, { x: 190, y: 250 }]);
    expect(next.zoom).toBeCloseTo(4, 9);
    const after = screenToWorld(next, size, mid);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
  });

  it('moving both fingers by (30, 10) pans like a one-finger drag of (30, 10)', () => {
    const next = pinchView(view, size, [{ x: 100, y: 100 }, { x: 200, y: 200 }], [{ x: 130, y: 110 }, { x: 230, y: 210 }]);
    const pan = panBy(view, 30, 10);
    expect(next.zoom).toBeCloseTo(view.zoom, 9);
    expect(next.cx).toBeCloseTo(pan.cx, 9);
    expect(next.cy).toBeCloseTo(pan.cy, 9);
  });

  it('fingers on one point (distance 0) leave the zoom unchanged', () => {
    const p = { x: 50, y: 60 };
    expect(pinchView(view, size, [p, p], [p, p])).toEqual(view);
  });
});
