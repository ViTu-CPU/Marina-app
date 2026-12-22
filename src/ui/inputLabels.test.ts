import { describe, expect, it } from 'vitest';
import { isStringKey, translate } from '../i18n';
import { changedList, inputLabel } from './inputLabels';

const t = (k: Parameters<typeof translate>[1]) => translate('en', k);

describe('changed-input labels (proposal B11)', () => {
  it('uses the site, parameter and own labels, and the key when there is none', () => {
    expect(inputLabel('site.obstacles', t, isStringKey)).toBe('Obstacles');
    expect(inputLabel('params.fairwayMin', t, isStringKey)).toBe('Min fairway width (m)');
    expect(inputLabel('depth', t, isStringKey)).toBe('Design water depth (m)');
    expect(inputLabel('params.somethingNew', t, isStringKey)).toBe('params.somethingNew');
  });

  it('lists at most four, the rest as "n more"', () => {
    const more = (n: number) => `${n} more`;
    expect(changedList(['a', 'b', 'c', 'd'], more)).toBe('a, b, c, d');
    expect(changedList(['a', 'b', 'c', 'd', 'e', 'f'], more)).toBe('a, b, c, 3 more');
  });
});
