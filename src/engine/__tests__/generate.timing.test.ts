import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../demos';
import { generateLayouts } from '../generate';

/**
 * SPEC §10: both demos generate in under 2 s on a normal laptop. One wall-clock run is not a measure
 * of the code when other test files share the CPU, so the fastest of up to three runs is compared
 * (I133): the limit itself is not raised. CI runs this file alone after the other tests, which run
 * in parallel (proposal A2); the browser e2e measures the same in a Web Worker.
 */
describe('generation time (SPEC §10)', () => {
  for (const demo of DEMO_PROJECTS) {
    it(`${demo.id} runs in under 2 seconds`, () => {
      const project = demo.create();
      const input = { site: project.site, boatClasses: project.boatClasses, params: project.params, objective: project.objective };
      let fastest = Infinity;
      for (let run = 0; run < 3 && fastest >= 2000; run++) {
        const t0 = performance.now();
        generateLayouts(input);
        fastest = Math.min(fastest, performance.now() - t0);
      }
      expect(fastest).toBeLessThan(2000);
    }, 20_000);
  }
});
