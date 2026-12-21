/**
 * Anchoring plan and cost estimate of the selected alternative (D23, D24), derived from
 * the project and the price list. Like fairways and issues, nothing here is stored.
 */
import { useMemo } from 'react';
import { anchoringPlan, anchoringStatus, type AnchoringResult } from '../engine/anchoring';
import { costEstimate, resolveChoices, type CostEstimate, type ResolvedChoices } from '../engine/bom';
import { DEFAULT_VAT_PCT, parameter, type PriceList } from '../engine/catalog';
import type { Layout, Project } from '../engine/model';
import { pierAxis } from '../engine/rows';
import { bearingOf, WAVE_SECTORS, waveAssessment } from '../engine/waves';
import type { Language } from '../i18n';
import type { StringKey } from '../i18n';
import { useAppStore } from '../state/store';
import { formatCount } from './format';

export interface CostModel {
  priceList: PriceList;
  /** True when the project carries an imported price list instead of the built-in one. */
  imported: boolean;
  vatPct: number;
  choices: ResolvedChoices;
  anchoring: AnchoringResult;
  estimate: CostEstimate;
}

/**
 * D45, D64: the sectors of the wave screening whose waves exceed its criteria. Since D64 the wave
 * load of the anchoring is max(wave line load, 2 kN/m) on every pontoon (spec §3.4); the screening
 * only tells where the minimum is not enough.
 */
export function waveInput(project: Project, layout: Layout): { exceeding: string[]; hs50: number | null; complete: boolean } {
  const assessment = waveAssessment(project.waves, project.anchoring.depth, layout.piers.map((p) => ({ id: p.id, bearing: bearingOf(pierAxis(p).along) })));
  return { exceeding: (assessment?.bad ?? []).map((k) => WAVE_SECTORS[k]!), hs50: largestFiftyYearWave(project.waves, assessment), complete: screeningComplete(assessment) };
}

/**
 * D84: every direction with a fetch has a 50-year estimate, so the screening's largest 50-year Hm0 can
 * set the anchoring's wave load. A direction without a fetch (0) is taken as closed by land.
 */
export function screeningComplete(assessment: ReturnType<typeof waveAssessment>): boolean {
  return !!assessment && assessment.sectors.length > 0 && assessment.sectors.every((x) => x.events.some((e) => e.event === 'fiftyYear'));
}

/**
 * D75, D76: the largest 50-year Hm0 of the screening, m, over the directions that have a 50-year
 * estimate; null when none has. Without a complete screening (D84) it only ever raises the minimum
 * wave load (D76), so a direction without an estimate does not hold the others back.
 */
export function largestFiftyYearWave(_settings: Project['waves'], assessment: ReturnType<typeof waveAssessment>): number | null {
  if (!assessment) return null;
  const heights = assessment.sectors.flatMap((x) => x.events.filter((e) => e.event === 'fiftyYear').map((e) => e.waves.hm0));
  return heights.length > 0 ? Math.max(...heights) : null;
}

/** D62: " (excludes 3 unpriced items, see list)" after a total's label, or "". */
export function excludesLabel(t: (key: StringKey) => string, unpriced: number): string {
  if (unpriced === 0) return '';
  return ` ${unpriced === 1 ? t('cost.excludesOne') : t('cost.excludes').replace('{n}', String(unpriced))}`;
}

/** D64: "12 lines with concrete anchors, 140 with pile anchors" in the language of `t`. */
export function anchoringStatusLabel(t: (key: StringKey) => string, anchoring: Pick<AnchoringResult, 'lines' | 'piles'>, language: Language): string {
  const s = anchoringStatus(anchoring.lines, anchoring.piles);
  const base = t('anchoring.statusValue').replace('{ok}', formatCount(s.ok, language)).replace('{bad}', formatCount(s.piles, language));
  const short = s.insufficient > 0 ? t('anchoring.statusInsufficient').replace('{n}', formatCount(s.insufficient, language)).replace('{ids}', s.insufficientIds.join(', ')) : '';
  return s.guide > 0 ? `${base}${short}${t('anchoring.statusGuide').replace('{n}', formatCount(s.guide, language)).replace('{ids}', s.guided.join(', '))}` : `${base}${short}`;
}

/** The price list in use: the project's imported one, else the built-in one. */
export const priceListOf = (project: Project, builtIn: PriceList | null): PriceList | null => project.cost.priceList ?? builtIn;

export function computeCostModel(project: Project, layout: Layout, builtIn: PriceList | null): CostModel | null {
  const priceList = priceListOf(project, builtIn);
  if (!priceList) return null;
  const vatPct = parameter(priceList, 'vat_pct', DEFAULT_VAT_PCT);
  const choices = resolveChoices(priceList, project.cost, project.params);
  const anchoring = anchoringPlan({
    layout,
    site: project.site,
    classes: project.boatClasses,
    params: project.anchoring,
    priceList,
    vatPct,
    pierFreeboard: choices.pontoonFreeboard,
    buoyDepthFactor: project.params.buoyDepthFactor,
    moduleLengths: project.params.pierModuleLengths,
    gangwayReach: project.params.gangwayLength,
    // D45: the directions whose waves exceed the criteria (a warning).
    waves: waveInput(project, layout),
  });
  const estimate = costEstimate({ layout, site: project.site, priceList, choices, anchoring });
  return { priceList, imported: project.cost.priceList !== null, vatPct, choices, anchoring, estimate };
}

/** Cost model of the selected alternative, or null (no alternative, or no price list yet). */
export function useCostModel(): CostModel | null {
  const project = useAppStore((s) => s.project);
  const selectedId = useAppStore((s) => s.selectedLayoutId);
  const builtIn = useAppStore((s) => s.builtInPriceList);
  const layout = project.layouts.find((l) => l.id === selectedId) ?? null;
  const { site, boatClasses, params, anchoring, cost } = project;
  return useMemo(
    () => (layout ? computeCostModel({ ...project, site, boatClasses, params, anchoring, cost }, layout, builtIn) : null),
    // The model depends only on these parts of the project (not on its name or view state).
    [layout, site, boatClasses, params, anchoring, cost, builtIn],
  );
}
