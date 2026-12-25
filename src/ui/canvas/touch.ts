/**
 * U47: two-finger pinch on the map. The world point under the fingers' midpoint follows the
 * midpoint (a pan), and the zoom changes by the ratio of the finger distances.
 */
import type { Vec2 } from '../../engine/model';
import { panBy, zoomAt, type Size, type View } from '../../state/view';

const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** The view after moving two fingers from `from` to `to` (screen pixels). */
export function pinchView(view: View, viewport: Size, from: [Vec2, Vec2], to: [Vec2, Vec2]): View {
  const m0 = mid(...from);
  const m1 = mid(...to);
  const d0 = dist(...from);
  const d1 = dist(...to);
  const factor = d0 > 1e-6 && d1 > 1e-6 ? d1 / d0 : 1;
  const zoomed = factor === 1 ? view : zoomAt(view, viewport, m0, factor);
  return m1.x === m0.x && m1.y === m0.y ? zoomed : panBy(zoomed, m1.x - m0.x, m1.y - m0.y);
}
