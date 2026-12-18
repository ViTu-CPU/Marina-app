/**
 * Manual design, phase 3 (DECISIONS D74): berth arrangements for piers the user has placed. Every
 * side of every pier is filled again, in the order of the piers, with the project's mix limited to
 * the boat classes up to some length; each side takes the limit its rule prefers. Two rules give
 * the alternatives, which are ranked by the project's objective as generated layouts are. The
 * piers themselves are not moved. The alternatives are manual ones (kept when generating again). Pure
 * functions.
 */
import type { EditContext } from './edit';
import { sideFill } from './edit';
import { activeClasses } from './fill';
import { evaluateLayout } from './layout';
import { MANUAL_STRATEGY } from './manual';
import type { Berth, Finger, Layout, ObjectiveSettings, PierSide } from './model';
import { rankLayouts } from './score';
import { mixClasses } from './targets';

/**
 * How the sides choose the longest boat class they take. "Most berths" is not a rule: it would fill
 * every side with the smallest boats only, against the target mix.
 */
export type BerthRule = 'mostBoatMetres' | 'largestFitting';

export const BERTH_RULES: readonly BerthRule[] = ['mostBoatMetres', 'largestFitting'];

/** Names appended to the alternative's name (the layouts carry English names, like the generated ones). */
export const BERTH_RULE_NAME: Record<BerthRule, string> = {
  mostBoatMetres: 'most boat metres',
  largestFitting: 'largest class that fits',
};

export interface BerthPlan {
  rule: BerthRule;
  layout: Layout;
}

interface Elements {
  berths: Berth[];
  fingers: Finger[];
}

/** Berths on one side of one pier and the boat metres they take. */
function sideTally(elements: Elements, pierId: string, side: PierSide, lengthOf: Map<string, number>): { berths: number; metres: number } {
  let berths = 0;
  let metres = 0;
  for (const b of elements.berths) {
    if (b.pierId !== pierId || b.side !== side || b.removed) continue;
    berths++;
    metres += lengthOf.get(b.boatClassId) ?? 0;
  }
  return { berths, metres };
}

/** Metres of boats in all berths. */
const boatMetres = (elements: Elements, lengthOf: Map<string, number>): number => elements.berths.reduce((m, b) => m + (b.removed ? 0 : (lengthOf.get(b.boatClassId) ?? 0)), 0);

/**
 * The berths and fingers of `layout`'s piers filled side by side, in the order of the piers, left
 * side first:
 * - mostBoatMetres: each side takes the limit giving it the most metres of boats (on a tie more
 *   berths); the same with one limit for every side is tried too, and the fill with the most boat
 *   metres in all is kept (a side filled first can take water its facing side would use better);
 * - largestFitting: each side takes the longest class that gets any berth on it.
 * A side where no limit gives a berth stays empty.
 */
export function fillByRule(layout: Pick<Layout, 'piers'>, rule: BerthRule, ctx: EditContext): Elements {
  const classes = activeClasses(mixClasses(ctx.classes, ctx.params));
  const lengthOf = new Map(classes.map((c) => [c.id, c.length]));
  const limits = [...new Set(classes.map((c) => c.length))].sort((a, b) => b - a);
  const greedy = fillSides(layout, rule, limits, lengthOf, ctx);
  if (rule !== 'mostBoatMetres') return greedy;
  const candidates = [greedy, ...limits.map((limit) => fillSides(layout, rule, [limit], lengthOf, ctx))];
  const score = (e: Elements) => boatMetres(e, lengthOf) + e.berths.filter((b) => !b.removed).length * 1e-6;
  return candidates.reduce((best, c) => (score(c) > score(best) + 1e-9 ? c : best));
}

/** Every side filled in turn, each taking the limit of `limits` its rule prefers. */
function fillSides(layout: Pick<Layout, 'piers'>, rule: BerthRule, limits: readonly number[], lengthOf: Map<string, number>, ctx: EditContext): Elements {
  let current: Elements & Pick<Layout, 'piers'> = { piers: layout.piers, berths: [], fingers: [] };
  for (const pier of layout.piers) {
    for (const side of ['left', 'right'] as const) {
      let best: { elements: Elements; berths: number; metres: number } | null = null;
      for (const limit of limits) {
        const filled = sideFill(current, pier.id, side, { classId: null, emptyLength: ctx.params.shoreOffset, maxBoatLength: limit }, ctx);
        if (!filled) continue;
        const t = sideTally(filled, pier.id, side, lengthOf);
        if (t.berths === 0) continue;
        const better = !best || (rule === 'mostBoatMetres' && (t.metres > best.metres + 1e-9 || (Math.abs(t.metres - best.metres) <= 1e-9 && t.berths > best.berths)));
        if (better) best = { elements: filled, ...t };
        // Limits are tried longest first: the first that gets a berth is the largest that fits.
        if (rule === 'largestFitting') break;
      }
      if (best) current = { piers: layout.piers, ...best.elements };
    }
  }
  return { berths: current.berths, fingers: current.fingers };
}

/**
 * The alternatives for `layout`'s piers, one per rule, evaluated and ranked by `objective`; rules
 * that give the same berths as a better-ranked one are left out. Ids and names are set by the
 * caller (`name(rule)`, `id(i)`).
 */
export function optimizeBerths(
  layout: Layout,
  ctx: EditContext,
  objective: ObjectiveSettings,
  ids: (i: number) => string,
  name: (rule: BerthRule) => string,
): BerthPlan[] {
  const plans = BERTH_RULES.map((rule, i) => {
    const elements = fillByRule(layout, rule, ctx);
    const evaluated = evaluateLayout(
      { id: ids(i), name: name(rule), strategy: MANUAL_STRATEGY, piers: layout.piers, ...elements, modified: true },
      ctx.prepared,
      ctx.classes,
      ctx.params,
    );
    return { rule, layout: evaluated };
  });
  const ranked = rankLayouts(
    plans.map((p) => p.layout),
    objective,
  );
  const seen = new Set<string>();
  const out: BerthPlan[] = [];
  for (const l of ranked) {
    const key = l.berths
      .map((b) => `${b.pierId}/${b.side}/${b.boatClassId}`)
      .sort()
      .join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ rule: plans.find((p) => p.layout.id === l.id)!.rule, layout: l });
  }
  return out;
}
