import { describe, expect, it } from 'vitest';
import { translate } from './index';

describe('i18n', () => {
  it('returns the English string for a known key', () => {
    expect(translate('en', 'app.title')).toBe('Marina Layout Planner');
  });
});
