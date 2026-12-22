import { describe, expect, it } from 'vitest';
import { DEMO_PROJECTS } from '../../engine/demos';
import { pierDraftPoint } from './pierSnap';

describe('pier tool snapping (D73, D86)', () => {
  it('D86: the length snaps to the module lengths given for the new pier, not the project series', () => {
    const project = DEMO_PROJECTS[0]!.create();
    const start = project.site.shoreline[0]!;
    const cursor = { x: start.x, y: start.y + 9.5 };
    const own = pierDraftPoint(project, null, [start], cursor, 0, [4]).end!;
    expect(own.length).toBeCloseTo(8, 9);
    expect(own.modules).toEqual([4, 4]);
    const projectSeries = pierDraftPoint(project, null, [start], cursor, 0, project.params.pierModuleLengths).end!;
    expect(projectSeries.length).not.toBeCloseTo(8, 1);
  });
});
