import type { BoatClass, Params, Project, Site } from '../engine/model';

/**
 * Proposal B11: the inputs a generation ran with, kept for the session so that the "Regenerate"
 * hint can say what has changed since. The same inputs as `inputFingerprint` (store.ts).
 */
export interface InputSnapshot {
  site: Site;
  boatClasses: BoatClass[];
  params: Params;
  depth: number;
}

export const snapshotInputs = (p: Pick<Project, 'site' | 'boatClasses' | 'params' | 'anchoring'>): InputSnapshot => ({
  site: p.site,
  boatClasses: p.boatClasses,
  params: p.params,
  depth: p.anchoring.depth,
});

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * What changed since the snapshot, in a fixed order: `site.<key>`, `boatClasses`, `params.<key>`
 * and `depth` (only for stern buoys, where the depth places the buoys: D35).
 */
export function changedInputs(before: InputSnapshot, now: Pick<Project, 'site' | 'boatClasses' | 'params' | 'anchoring'>): string[] {
  const keys = <T extends object>(a: T, b: T): (keyof T & string)[] => [...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof T & string)[];
  const changed: string[] = [];
  for (const k of keys(before.site, now.site)) if (!same(before.site[k], now.site[k])) changed.push(`site.${k}`);
  const classes = (c: BoatClass[]) => c.map((x) => [x.id, x.length, x.beam, x.share, x.count]);
  if (!same(classes(before.boatClasses), classes(now.boatClasses))) changed.push('boatClasses');
  for (const k of keys(before.params, now.params)) if (!same(before.params[k], now.params[k])) changed.push(`params.${k}`);
  const buoys = now.params.berthType === 'sternBuoy' || before.params.berthType === 'sternBuoy';
  if (buoys && before.depth !== now.anchoring.depth) changed.push('depth');
  return changed;
}
