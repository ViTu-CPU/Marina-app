/**
 * D73: the point the pier tool takes for the cursor: the first click snaps to a shoreline or the
 * outer edge of an access pontoon, the second to a module-combination length in a snapped direction.
 */
import { snapPierEnd, snapPierStart, type PierEndSnap } from '../../engine/manual';
import type { Layout, Project, Vec2 } from '../../engine/model';
import { sub } from '../../engine/geometry';

export interface PierDraftPoint {
  point: Vec2;
  /** The pier as it would be drawn (second point only). */
  end: PierEndSnap | null;
}

/** `moduleLengths`: the series of the pier being drawn (D86: the series for new piers, else the project's). */
export function pierDraftPoint(project: Project, layout: Layout | null, draft: readonly Vec2[], cursor: Vec2, tolerance: number, moduleLengths: readonly number[]): PierDraftPoint {
  const site = project.site;
  if (draft.length === 0) return { point: snapPierStart(cursor, site, tolerance).point, end: null };
  const start = draft[0]!;
  const normal = snapPierStart(start, site, 1e-3).normal;
  const end = snapPierEnd(start, cursor, {
    moduleLengths,
    normal,
    directions: (layout?.piers ?? []).map((p) => sub(p.end, p.start)),
  });
  return { point: end?.end ?? cursor, end };
}
