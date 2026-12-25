import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePriceListFile } from '../../catalog/priceList';
import { DEMO_PROJECTS } from '../../engine/demos';
import { generateLayouts } from '../../engine/generate';
import { rankLayouts } from '../../engine/score';
import { computeCostModel } from '../costModel';
import { designBasis, solutionReasons } from './reportReasons';

const parsed = parsePriceListFile(readFileSync('data/hinnasto.xlsx'), 'hinnasto.xlsx');
if (!parsed.ok) throw new Error(parsed.errors.join());
const project = DEMO_PROJECTS[0]!.create();
project.layouts = rankLayouts(generateLayouts({ site: project.site, boatClasses: project.boatClasses, params: project.params, objective: project.objective }).layouts, project.objective);
const second = project.layouts[1]!;
const model = computeCostModel(project, second, parsed.priceList)!;
const DECISIONS = readFileSync('docs/DECISIONS.md', 'utf8');
const CLAIMS = /\b(complies|compliant|compliance with|meets the (standard|requirement)|is safe|certified)\b/i;

const allText = (m: typeof model | null) => {
  const reasons = solutionReasons(project, second, m, 'en');
  const basis = designBasis(project, second, m, 'en');
  return {
    texts: [...reasons.map((r) => r.text), ...basis.flatMap((b) => b.rows.flatMap((r) => [r.item, r.value, r.reason]))],
    sources: [...reasons.flatMap((r) => r.sources), ...basis.flatMap((b) => b.rows.map((r) => r.source))],
  };
};

describe('reasons and design basis (U46)', () => {
  it('every decision id cited exists in DECISIONS.md', () => {
    for (const m of [model, null]) {
      const ids = allText(m).sources.flatMap((s) => s.match(/\b[DIU]\d+\b/g) ?? []);
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) expect(DECISIONS, id).toContain(`| ${id} |`);
    }
  });

  it('makes no compliance claims', () => {
    for (const m of [model, null]) for (const text of allText(m).texts) expect(text).not.toMatch(CLAIMS);
  });

  it('says the alternative was chosen by the user, or its rank by the objective', () => {
    expect(solutionReasons(project, second, model, 'en')[0]!.text).toContain('ranked 2 of');
    expect(solutionReasons({ ...project, preferredLayoutId: second.id }, second, model, 'en')[0]!.text).toContain('chosen by the user');
  });

  it('without a price list: no equipment or cost basis, and the reasons say the cost is not estimated', () => {
    expect(designBasis(project, second, null, 'en').map((b) => b.topic)).not.toContain('equipment');
    expect(designBasis(project, second, null, 'en').map((b) => b.topic)).not.toContain('cost');
    expect(solutionReasons(project, second, null, 'en').map((r) => r.text).join(' ')).toContain('No price list');
  });

  it('gives lengths with one decimal', () => {
    const fairway = designBasis(project, second, model, 'en').find((b) => b.topic === 'layout')!.rows.find((r) => r.item === 'Fairway width')!;
    expect(fairway.value).toMatch(/^\d+\.\d m$/);
  });
});
