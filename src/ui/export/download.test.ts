import { describe, expect, it } from 'vitest';
import { EXPORT_ONLY, stageImage } from './download';

describe('stageImage (UI_REVIEW 11)', () => {
  it('shows the export-only nodes for the snapshot only', () => {
    const node = { visible: false, show() { this.visible = true; }, hide() { this.visible = false; } };
    let visibleInSnapshot: boolean | null = null;
    let selector = '';
    const stage = {
      find: (s: string) => { selector = s; return [node]; },
      toDataURL: () => { visibleInSnapshot = node.visible; return 'data:image/png;base64,'; },
    };
    expect(stageImage(stage as never)).toBe('data:image/png;base64,');
    expect(selector).toBe(`.${EXPORT_ONLY}`);
    expect(visibleInSnapshot).toBe(true);
    expect(node.visible).toBe(false);
  });
});
