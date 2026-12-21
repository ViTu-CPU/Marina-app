import { describe, expect, it } from 'vitest';
import { IRREGULAR_BAY_SITE } from '../../engine/demos';
import { parseProject, serializeProject } from '../projectFile';
import { createAppStore, emptyProject, engineParams, HISTORY_LIMIT, inputFingerprint, needsRegeneration, LAYER_IDS, presetOf } from '../store';

const demoStore = () => {
  const store = createAppStore();
  store.getState().loadDemo('rectBasin');
  return store;
};

describe('undo / redo (SPEC §2: immutable snapshots)', () => {
  it('undo restores the previous project and redo brings the change back', () => {
    const store = demoStore();
    const before = store.getState().project;
    store.getState().setParams({ fairwayMin: 10 });
    const after = store.getState().project;
    expect(after.params.fairwayMin).toBe(10);
    expect(before.params.fairwayMin).toBe(8); // the old snapshot is untouched

    store.getState().undo();
    expect(store.getState().project).toBe(before);
    store.getState().redo();
    expect(store.getState().project).toBe(after);
  });

  it('a new change clears the redo stack', () => {
    const store = demoStore();
    store.getState().setParams({ fairwayMin: 10 });
    store.getState().undo();
    store.getState().setParams({ fairwayMin: 12 });
    expect(store.getState().future).toEqual([]);
    store.getState().redo();
    expect(store.getState().project.params.fairwayMin).toBe(12);
  });

  it('undo and redo do nothing at the ends of the history', () => {
    const store = demoStore();
    const project = store.getState().project;
    store.getState().undo();
    store.getState().redo();
    expect(store.getState().project).toBe(project);
  });

  it('commits with the same coalesce key form one undo step', () => {
    const store = demoStore();
    for (const name of ['M', 'Ma', 'Mar']) store.getState().setProjectName(name);
    expect(store.getState().past).toHaveLength(1);
    store.getState().undo();
    expect(store.getState().project.name).toBe('Rectangular basin');
    // After endCoalescing the same key starts a new step.
    store.getState().setProjectName('A');
    store.getState().endCoalescing();
    store.getState().setProjectName('AB');
    expect(store.getState().past).toHaveLength(2);
  });

  it('a commit that changes nothing adds no undo step', () => {
    const store = demoStore();
    store.getState().commit((p) => p);
    store.getState().updateSite((s) => s);
    expect(store.getState().past).toEqual([]);
  });

  it('the history is capped', () => {
    const store = demoStore();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) store.getState().setParams({ shoreOffset: i });
    expect(store.getState().past).toHaveLength(HISTORY_LIMIT);
  });

  it('session state is not undoable', () => {
    const store = demoStore();
    store.getState().setTool('measure');
    store.getState().toggleLayer('boats');
    expect(store.getState().past).toEqual([]);
    expect(store.getState().layers.boats).toBe(false);
  });

  it('layer presets (UI_REVIEW 10) follow the results tab and the wave panel (UI_REVIEW 8, 4)', () => {
    const store = demoStore();
    const on = () => LAYER_IDS.filter((id) => store.getState().layers[id]);
    // The default is the layout view: no anchoring lines, equipment or fetch rays.
    expect(presetOf(store.getState().layers)).toBe('layout');
    expect(on()).not.toContain('anchoring');
    store.getState().setResultsTab('cost');
    expect(presetOf(store.getState().layers)).toBe('anchoring');
    expect(on()).toEqual(expect.arrayContaining(['anchoring', 'equipment', 'piers']));
    expect(on()).not.toContain('boats');
    store.getState().setWaveToolOpen(true);
    expect(presetOf(store.getState().layers)).toBe('waves');
    store.getState().setWaveToolOpen(false);
    // Closing the wave panel gives back the layers of the open tab.
    expect(presetOf(store.getState().layers)).toBe('anchoring');
    store.getState().toggleLayer('grid');
    expect(presetOf(store.getState().layers)).toBeNull();
    store.getState().setLayerPreset('all');
    expect(on()).toEqual([...LAYER_IDS]);
    expect(store.getState().past).toEqual([]);
  });
});

describe('generation and the Regenerate hint (SPEC §8)', () => {
  it('generate fills the alternatives, selects the best and is one undo step', () => {
    const store = demoStore();
    store.getState().generate();
    const { project, selectedLayoutId, diagnostics } = store.getState();
    expect(project.layouts.length).toBeGreaterThanOrEqual(3);
    expect(selectedLayoutId).toBe(project.layouts[0]!.id);
    expect(diagnostics).toEqual([]);
    expect(needsRegeneration(project)).toBe(false);
    store.getState().undo();
    expect(store.getState().project.layouts).toEqual([]);
  });

  it('inputs of the generator raise the hint; undoing them clears it', () => {
    const store = demoStore();
    store.getState().generate();
    store.getState().setParams({ fairwayMin: 9 });
    expect(needsRegeneration(store.getState().project)).toBe(true);
    store.getState().undo();
    expect(needsRegeneration(store.getState().project)).toBe(false);

    store.getState().updateSite((s) => ({ ...s, obstacles: [] }));
    expect(needsRegeneration(store.getState().project)).toBe(true);
    store.getState().undo();

    const classes = store.getState().project.boatClasses;
    store.getState().setBoatClasses(classes.map((c) => (c.id === 'c5' ? { ...c, beam: 2.2 } : c)));
    expect(needsRegeneration(store.getState().project)).toBe(true);
  });

  it('names, colours and the objective do not require regeneration', () => {
    const store = demoStore();
    store.getState().generate();
    const classes = store.getState().project.boatClasses;
    store.getState().setBoatClasses(classes.map((c) => ({ ...c, name: `${c.name}!`, color: '#000000' })));
    store.getState().setProjectName('Renamed');
    store.getState().setObjective({ id: 'minInfrastructure', targetBerths: 100 });
    expect(needsRegeneration(store.getState().project)).toBe(false);
  });

  it('changing the objective re-ranks the existing alternatives at once', () => {
    const store = demoStore();
    store.getState().generate();
    const byCapacity = store.getState().project.layouts.map((l) => l.id);
    store.getState().setObjective({ id: 'minInfrastructure', targetBerths: 0 });
    const layouts = store.getState().project.layouts;
    expect(layouts.map((l) => l.id).sort()).toEqual([...byCapacity].sort());
    const perBerth = layouts.map((l) => l.stats.pontoonPerBerth);
    expect(perBerth).toEqual([...perBerth].sort((a, b) => a - b));
    expect(layouts[0]!.score).toBeCloseTo(-perBerth[0]!, 9);
  });

  it('an empty project gives a diagnostic instead of layouts', () => {
    const store = createAppStore();
    store.getState().generate();
    expect(store.getState().project.layouts).toEqual([]);
    expect(store.getState().diagnostics.map((d) => d.code)).toEqual(['NO_WATER_AREA']);
    expect(needsRegeneration(store.getState().project)).toBe(false);
  });

  it('the fingerprint depends on the site, class sizes and parameters only', () => {
    const a = emptyProject();
    expect(inputFingerprint(a)).toBe(inputFingerprint({ ...a, name: 'x' } as typeof a));
    expect(inputFingerprint(a)).not.toBe(inputFingerprint({ ...a, site: IRREGULAR_BAY_SITE }));
    expect(inputFingerprint(a)).toMatch(/^[0-9a-f]{8}$/);
  });

  it('the design depth counts for stern-buoy berths only, and reaches the engine (D35)', () => {
    const a = emptyProject();
    const deeper = { ...a, anchoring: { ...a.anchoring, depth: a.anchoring.depth + 2 } };
    expect(inputFingerprint(deeper)).toBe(inputFingerprint(a));
    const buoys = { ...a, params: { ...a.params, berthType: 'sternBuoy' as const } };
    expect(inputFingerprint({ ...buoys, anchoring: deeper.anchoring })).not.toBe(inputFingerprint(buoys));
    expect(engineParams(deeper).waterDepth).toBe(a.anchoring.depth + 2);
    expect('waterDepth' in a.params).toBe(false);
  });

  it('a boat weight (D36) needs no regeneration; the buoy distance factor does', () => {
    const a = { ...emptyProject(), params: { ...emptyProject().params, berthType: 'sternBuoy' as const } };
    const heavier = { ...a, boatClasses: a.boatClasses.map((c) => ({ ...c, weight: 3 })) };
    expect(inputFingerprint(heavier)).toBe(inputFingerprint(a));
    expect(inputFingerprint({ ...a, params: { ...a.params, buoyDepthFactor: 3 } })).not.toBe(inputFingerprint(a));
  });
});

describe('layout edits through the store (SPEC §8)', () => {
  const generated = () => {
    const store = demoStore();
    store.getState().generate();
    return store;
  };

  it('removing and restoring a berth updates the stats and marks the layout as edited', () => {
    const store = generated();
    const layout = store.getState().project.layouts[0]!;
    const berth = layout.berths[0]!;
    store.getState().setBerthRemoved(layout.id, berth.id, true);
    let edited = store.getState().project.layouts[0]!;
    expect(edited.stats.totalBerths).toBe(layout.stats.totalBerths - 1);
    expect(edited.modified).toBe(true);
    expect(edited.score).toBe(edited.stats.totalBerths); // max capacity objective
    expect(needsRegeneration(store.getState().project)).toBe(false);

    store.getState().setBerthRemoved(layout.id, berth.id, false);
    edited = store.getState().project.layouts[0]!;
    expect(edited.stats.totalBerths).toBe(layout.stats.totalBerths);
    expect(edited.modified).toBe(true);

    store.getState().undo();
    store.getState().undo();
    expect(store.getState().project.layouts[0]).toBe(layout);
  });

  it('a drag is one undo step when its moves share a coalesce key', () => {
    const store = generated();
    const layout = store.getState().project.layouts[0]!;
    const pier = layout.piers[1]!;
    const steps = store.getState().past.length;
    for (let i = 0; i < 5; i++) store.getState().movePier(layout.id, pier.id, { x: 1, y: 0 }, { coalesce: `drag:${pier.id}` });
    store.getState().endCoalescing();
    expect(store.getState().past).toHaveLength(steps + 1);
    const moved = store.getState().project.layouts[0]!.piers[1]!;
    expect(moved.start.x).toBeCloseTo(pier.start.x + 5, 6);
    // 5 m off the design pitch: the fairway on one side is now too narrow.
    expect(store.getState().project.layouts[0]!.stats.issueCounts.warning).toBeGreaterThan(0);
    store.getState().undo();
    expect(store.getState().project.layouts[0]).toBe(layout);
  });

  it('a locked pier does not move', () => {
    const store = generated();
    const layout = store.getState().project.layouts[0]!;
    const pier = layout.piers[0]!;
    store.getState().setPierLocked(layout.id, pier.id, true);
    const locked = store.getState().project.layouts[0]!;
    expect(locked.piers[0]!.locked).toBe(true);
    expect(locked.modified).toBe(false);
    store.getState().movePier(layout.id, pier.id, { x: 3, y: 0 });
    expect(store.getState().project.layouts[0]).toBe(locked);
  });

  it('preferred layout is part of the document', () => {
    const store = generated();
    const id = store.getState().project.layouts[1]!.id;
    store.getState().setPreferredLayout(id);
    expect(store.getState().project.preferredLayoutId).toBe(id);
    store.getState().undo();
    expect(store.getState().project.preferredLayoutId).toBeNull();
  });
});

describe('breakwaters (D58)', () => {
  it('two clicks with the breakwater tool add one of the proposed type (else the lightest); it can be moved, retyped, saved and deleted', async () => {
    const { deleteSiteObject, moveVertex } = await import('../../ui/tools/sitePaths');
    const { parseProject, serializeProject } = await import('../projectFile');
    const store = createAppStore();
    store.getState().loadDemo('rectBasin');
    // No wave screening entered: the lightest type.
    store.getState().setTool('breakwater');
    store.getState().addDraftPoint({ x: 20, y: 135 }, 1);
    store.getState().addDraftPoint({ x: 120, y: 135 }, 1);
    expect(store.getState().project.site.breakwaters).toEqual([{ id: 'breakwater-1', start: { x: 20, y: 135 }, end: { x: 120, y: 135 }, product: '3300BR' }]);
    expect(store.getState().draft).toEqual([]);

    // With waves that exceed the criteria the screening's proposal is used.
    store.getState().setWaves({ wind1: 15, wind50: 22, sectors: store.getState().project.waves.sectors.map((x, k) => ({ ...x, fetch: k === 0 ? 1500 : 0 })) });
    store.getState().addDraftPoint({ x: 130, y: 135 }, 1);
    store.getState().addDraftPoint({ x: 200, y: 135 }, 1);
    const second = store.getState().project.site.breakwaters![1]!;
    expect(second.id).toBe('breakwater-2');
    expect(second.product).not.toBe('');

    store.getState().updateSite((site) => moveVertex(site, 'breakwater:breakwater-1', 1, { x: 110, y: 135 }));
    store.getState().updateSite((site) => ({ ...site, breakwaters: site.breakwaters!.map((b) => (b.id === 'breakwater-1' ? { ...b, product: '4300K' } : b)) }));
    expect(store.getState().project.site.breakwaters![0]).toMatchObject({ end: { x: 110, y: 135 }, product: '4300K' });

    const reopened = parseProject(serializeProject(store.getState().project));
    expect(reopened.ok && reopened.project.site.breakwaters).toEqual(store.getState().project.site.breakwaters);

    store.getState().updateSite((site) => deleteSiteObject(site, 'breakwater:breakwater-1'));
    expect(store.getState().project.site.breakwaters!.map((b) => b.id)).toEqual(['breakwater-2']);
  });
});

describe('access pontoons (D21)', () => {
  it('two clicks with the access tool add a pontoon with the main pier width; it can be moved, saved and deleted', async () => {
    const { deleteSiteObject, moveVertex } = await import('../../ui/tools/sitePaths');
    const { parseProject, serializeProject } = await import('../projectFile');
    const store = createAppStore();
    store.getState().loadDemo('rectBasin');
    store.getState().setTool('access');
    store.getState().addDraftPoint({ x: 10, y: 2 }, 1);
    store.getState().addDraftPoint({ x: 50, y: 2 }, 1);
    const [pontoon] = store.getState().project.site.accessPontoons ?? [];
    expect(pontoon).toEqual({
      id: 'access-1',
      start: { x: 10, y: 2 },
      end: { x: 50, y: 2 },
      width: store.getState().project.params.mainPierWidth,
    });
    expect(store.getState().draft).toEqual([]);

    store.getState().updateSite((site) => moveVertex(site, 'access:access-1', 1, { x: 60, y: 2 }));
    expect(store.getState().project.site.accessPontoons![0]!.end).toEqual({ x: 60, y: 2 });

    const reopened = parseProject(serializeProject(store.getState().project));
    expect(reopened.ok && reopened.project.site.accessPontoons).toEqual(store.getState().project.site.accessPontoons);

    store.getState().updateSite((site) => deleteSiteObject(site, 'access:access-1'));
    expect(store.getState().project.site.accessPontoons).toEqual([]);
  });

  it('older files without access pontoons open with none', async () => {
    const { parseProject, serializeProject } = await import('../projectFile');
    const file = JSON.parse(serializeProject(emptyProject())) as { project: { site: Record<string, unknown> } };
    delete file.project.site.accessPontoons;
    const parsed = parseProject(JSON.stringify(file));
    expect(parsed.ok && (parsed.project.site.accessPontoons ?? [])).toEqual([]);
  });
});

describe('design depth from the lookup around the site (I121)', () => {
  const result = { depth: 3.64, min: 1.2, max: 6.8, source: 'emodnet' as const, coverage: 0.8, position: { lat: 60.15, lon: 24.95 }, radius: 200, fetchedOn: '2026-11-18' };

  it('a new project follows the lookup; applying it sets the depth to 1 decimal in one undo step', () => {
    const store = createAppStore();
    expect(store.getState().project.siteDepth).toEqual({ auto: true, radius: 200, result: null });
    expect(store.getState().project.anchoring.depth).toBe(4);
    store.getState().applySiteDepth(result);
    expect(store.getState().project.anchoring.depth).toBe(3.6);
    expect(store.getState().project.siteDepth.result).toEqual(result);
    store.getState().undo();
    expect(store.getState().project.anchoring.depth).toBe(4);
    expect(store.getState().project.siteDepth.result).toBeNull();
  });

  it('a depth typed in by hand stops following the lookup', () => {
    const store = createAppStore();
    store.getState().applySiteDepth(result);
    store.getState().setDesignDepth(5.2);
    expect(store.getState().project.anchoring.depth).toBe(5.2);
    expect(store.getState().project.siteDepth).toMatchObject({ auto: false, result });
  });
});

describe('manual alternative (D73)', () => {
  it('a new empty alternative is selected with the pier tool; one undo step removes it', () => {
    const store = demoStore();
    expect(store.getState().newManualLayout()).toBe(true);
    const s = store.getState();
    const m = s.project.layouts.find((l) => l.id === 'M1')!;
    expect(m).toMatchObject({ name: 'Manual 1', strategy: 'Manual', piers: [], berths: [] });
    expect(s.selectedLayoutId).toBe('M1');
    expect(s.tool).toBe('pier');
    // A pier drawn into it (the canvas passes the snapped points), then filled.
    s.addDraftPoint({ x: 50, y: 0 }, 0.5);
    store.getState().addDraftPoint({ x: 50, y: 36.1 }, 0.5);
    const drawn = store.getState().project.layouts.find((l) => l.id === 'M1')!;
    expect(drawn.piers).toHaveLength(1);
    expect(drawn.piers[0]).toMatchObject({ id: 'P1', origin: 'manual', start: { x: 50, y: 0 }, end: { x: 50, y: 36.1 } });
    store.getState().undo();
    store.getState().undo();
    expect(store.getState().project.layouts.some((l) => l.id === 'M1')).toBe(false);
  });

  it('D86: a pier drawn with a series for new piers takes it; the pier panel changes it back; undo restores it', () => {
    const store = demoStore();
    store.getState().newManualLayout();
    store.getState().setNewPierSeries({ series: 'custom', width: 20, moduleLengths: [4] });
    store.getState().addDraftPoint({ x: 50, y: 0 }, 0.5);
    store.getState().addDraftPoint({ x: 50, y: 44 }, 0.5);
    const pier = () => store.getState().project.layouts.find((l) => l.id === 'M1')!.piers[0]!;
    expect(pier()).toMatchObject({ width: 20, series: 'custom', moduleLengths: [4] });
    store.getState().setPierSeries('M1', 'P1', null);
    expect(pier()).not.toHaveProperty('series');
    expect(pier().width).toBe(store.getState().project.params.mainPierWidth);
    store.getState().undo();
    expect(pier()).toMatchObject({ width: 20, series: 'custom' });
  });

  it('needs a water area', () => {
    const store = createAppStore();
    expect(store.getState().newManualLayout()).toBe(false);
    expect(store.getState().project.layouts).toEqual([]);
  });

  it('generating again keeps the manual alternatives with their piers', () => {
    const store = demoStore();
    store.getState().newManualLayout();
    store.getState().addDraftPoint({ x: 50, y: 0 }, 0.5);
    store.getState().addDraftPoint({ x: 50, y: 36.1 }, 0.5);
    store.getState().generate();
    const layouts = store.getState().project.layouts;
    expect(layouts.filter((l) => l.strategy !== 'Manual').length).toBeGreaterThan(0);
    const m = layouts.find((l) => l.id === 'M1')!;
    expect(m.piers.map((p) => p.id)).toEqual(['P1']);
    store.getState().newManualLayout();
    expect(store.getState().project.layouts.map((l) => l.id)).toContain('M2');
  });

  it('is saved in the project file and read back', () => {
    const store = demoStore();
    store.getState().newManualLayout();
    store.getState().addDraftPoint({ x: 50, y: 0 }, 0.5);
    store.getState().addDraftPoint({ x: 50, y: 36.1 }, 0.5);
    const back = parseProject(serializeProject(store.getState().project));
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.project.layouts.find((l) => l.id === 'M1')).toMatchObject({ strategy: 'Manual', name: 'Manual 1', piers: [{ id: 'P1' }] });
  });
});

describe('optimize berths (D74)', () => {
  it('adds ranked manual alternatives with the piers of the selected one; one undo step', () => {
    const store = demoStore();
    store.getState().newManualLayout();
    store.getState().addDraftPoint({ x: 50, y: 0 }, 0.5);
    store.getState().addDraftPoint({ x: 50, y: 59.7 }, 0.5);
    store.getState().newManualLayout();
    const before = store.getState().project.layouts.length;
    const n = store.getState().optimizeBerths('M1');
    expect(n).toBeGreaterThan(0);
    const s = store.getState();
    expect(s.project.layouts).toHaveLength(before + n);
    const added = s.project.layouts.filter((l) => l.name.startsWith('Manual 1 · '));
    expect(added).toHaveLength(n);
    expect(added.map((l) => l.id)).not.toContain('M2');
    for (const l of added) {
      expect(l.strategy).toBe('Manual');
      expect(l.piers).toEqual(s.project.layouts.find((x) => x.id === 'M1')!.piers);
      expect(l.stats.totalBerths).toBeGreaterThan(0);
    }
    expect(added.map((l) => l.id)).toContain(s.selectedLayoutId);
    store.getState().undo();
    expect(store.getState().project.layouts).toHaveLength(before);
    // An alternative without piers has nothing to optimize.
    expect(store.getState().optimizeBerths('M2')).toBe(0);
  });
});
