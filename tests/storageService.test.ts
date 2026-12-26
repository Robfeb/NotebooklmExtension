import { describe, expect, it } from 'vitest';
import {
  InMemoryStorageBackend,
  STORAGE_KEY,
  StorageService,
} from '../src/storage/storageService';
import { emptyStorageData } from '../src/types/models';
import type { StorageData } from '../src/types/models';

async function makeService(): Promise<{
  backend: InMemoryStorageBackend;
  service: StorageService;
}> {
  const backend = new InMemoryStorageBackend();
  const service = new StorageService(backend);
  await service.init();
  return { backend, service };
}

describe('init', () => {
  it('initializes an empty schema v1 state', async () => {
    const { service } = await makeService();
    const state = service.getState();
    expect(state.schemaVersion).toBe(1);
    expect(state.folders).toEqual([]);
    expect(state.assignments).toEqual({});
    expect(state.rules).toEqual([]);
  });

  it('persists across service instances (simulated reload)', async () => {
    const { backend, service } = await makeService();
    await service.createFolder('Work');
    await service.assignNotebook({
      notebookId: 'n1',
      title: 'Notebook 1',
      url: 'https://notebooklm.google.com/notebook/n1',
      folderId: null,
    });

    const reloaded = new StorageService(backend);
    await reloaded.init();
    expect(reloaded.getState().folders.map((f) => f.name)).toEqual(['Work']);
    expect(reloaded.getState().assignments.n1.lastKnownTitle).toBe('Notebook 1');
  });

  it('repairs orphan folders found in storage', async () => {
    const backend = new InMemoryStorageBackend();
    await backend.set(STORAGE_KEY, {
      schemaVersion: 1,
      folders: [
        { id: 'a', name: 'A', parentId: null, order: 0 },
        { id: 'b', name: 'B', parentId: 'ghost', order: 0 },
      ],
      assignments: {},
      rules: [],
    });
    const service = new StorageService(backend);
    await service.init();
    expect(service.getState().folders.find((f) => f.id === 'b')?.parentId).toBeNull();
  });
});

describe('folders', () => {
  it('creates, renames, nests and deletes with reassignment', async () => {
    const { service } = await makeService();
    const a = await service.createFolder('A');
    const b = await service.createFolder('B', a.id);
    expect(b.parentId).toBe(a.id);

    await service.renameFolder(b.id, 'B2');
    expect(service.getState().folders.find((f) => f.id === b.id)?.name).toBe('B2');

    await service.assignNotebook({
      notebookId: 'n1',
      title: 'N1',
      url: 'u',
      folderId: b.id,
    });
    await service.deleteFolder(b.id);

    const state = service.getState();
    expect(state.folders.some((f) => f.id === b.id)).toBe(false);
    expect(state.assignments.n1.folderId).toBe(a.id);
  });

  it('ignores empty renames', async () => {
    const { service } = await makeService();
    const a = await service.createFolder('A');
    await service.renameFolder(a.id, '   ');
    expect(service.getState().folders.find((f) => f.id === a.id)?.name).toBe('A');
  });

  it('rejects moves that would create a cycle', async () => {
    const { service } = await makeService();
    const a = await service.createFolder('A');
    const b = await service.createFolder('B', a.id);

    const ok = await service.moveFolder(a.id, b.id);
    expect(ok).toBe(false);
    expect(service.getState().folders.find((f) => f.id === a.id)?.parentId).toBeNull();
  });

  it('allows valid moves and persists them', async () => {
    const { backend, service } = await makeService();
    const a = await service.createFolder('A');
    const b = await service.createFolder('B');
    const ok = await service.moveFolder(b.id, a.id);
    expect(ok).toBe(true);

    const reloaded = new StorageService(backend);
    await reloaded.init();
    expect(reloaded.getState().folders.find((f) => f.id === b.id)?.parentId).toBe(a.id);
  });

  it('toggles collapsed state', async () => {
    const { service } = await makeService();
    const a = await service.createFolder('A');
    await service.toggleFolderCollapsed(a.id);
    expect(service.getState().folders.find((f) => f.id === a.id)?.collapsed).toBe(true);
    await service.toggleFolderCollapsed(a.id);
    expect(service.getState().folders.find((f) => f.id === a.id)?.collapsed).toBe(false);
  });
});

describe('assignments', () => {
  it('upserts and preserves tags/pin across reassignment', async () => {
    const { service } = await makeService();
    const a = await service.createFolder('A');
    const b = await service.createFolder('B');

    await service.assignNotebook({ notebookId: 'n1', title: 'N1', url: 'u1', folderId: a.id });
    await service.setPinned('n1', true);
    await service.assignNotebook({ notebookId: 'n1', title: 'N1b', url: 'u2', folderId: b.id });

    const n1 = service.getState().assignments.n1;
    expect(n1.folderId).toBe(b.id);
    expect(n1.pinned).toBe(true);
    expect(n1.lastKnownTitle).toBe('N1b');
    expect(n1.lastKnownUrl).toBe('u2');
    expect(n1.tags).toEqual([]);
  });

  it('ensureAssignments adds only new notebooks and refreshes metadata', async () => {
    const { service } = await makeService();
    await service.ensureAssignments([{ id: 'n1', title: 'One', url: 'u1' }]);
    await service.ensureAssignments([
      { id: 'n1', title: 'One v2', url: 'u1' },
      { id: 'n2', title: 'Two', url: 'u2' },
    ]);

    const state = service.getState();
    expect(Object.keys(state.assignments).sort()).toEqual(['n1', 'n2']);
    expect(state.assignments.n1.lastKnownTitle).toBe('One v2');
    expect(state.assignments.n1.folderId).toBeNull();
  });

  it('ensureAssignments is a no-op when nothing changed', async () => {
    const { service } = await makeService();
    await service.ensureAssignments([{ id: 'n1', title: 'One', url: 'u1' }]);
    let calls = 0;
    service.subscribe(() => {
      calls++;
    });
    await service.ensureAssignments([{ id: 'n1', title: 'One', url: 'u1' }]);
    expect(calls).toBe(0);
  });
});

describe('subscribe', () => {
  it('notifies listeners on commit and stops after unsubscribe', async () => {
    const { service } = await makeService();
    let calls = 0;
    const unsubscribe = service.subscribe(() => {
      calls++;
    });
    await service.createFolder('A');
    expect(calls).toBe(1);
    unsubscribe();
    await service.createFolder('B');
    expect(calls).toBe(1);
  });

  it('does not mutate the previously emitted state', async () => {
    const { service } = await makeService();
    const snapshots: number[] = [];
    service.subscribe((state) => {
      snapshots.push(state.folders.length);
    });
    await service.createFolder('A');
    await service.createFolder('B');
    expect(snapshots).toEqual([1, 2]);
  });
});

function makeState(partial: Partial<StorageData>): StorageData {
  return { ...emptyStorageData(), ...partial };
}

describe('backup: replaceAll / mergeFrom', () => {
  it('replaceAll overwrites the whole state atomically', async () => {
    const { service } = await makeService();
    await service.createFolder('Old');
    const incoming = makeState({
      folders: [{ id: 'f1', name: 'New', parentId: null, order: 0 }],
      assignments: {
        n1: {
          notebookId: 'n1',
          lastKnownTitle: 'N1',
          lastKnownUrl: 'u1',
          folderId: 'f1',
          tags: [],
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
    });
    await service.replaceAll(incoming);
    const state = service.getState();
    expect(state.folders.map((f) => f.name)).toEqual(['New']);
    expect(Object.keys(state.assignments)).toEqual(['n1']);
  });

  it('mergeFrom keeps current data and adds incoming data', async () => {
    const { service } = await makeService();
    await service.createFolder('A');
    await service.ensureAssignments([{ id: 'n1', title: 'One', url: 'u1' }]);
    const incoming = makeState({
      folders: [{ id: 'f2', name: 'B', parentId: null, order: 0 }],
      assignments: {
        n2: {
          notebookId: 'n2',
          lastKnownTitle: 'Two',
          lastKnownUrl: 'u2',
          folderId: 'f2',
          tags: [],
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      },
    });
    await service.mergeFrom(incoming);
    const state = service.getState();
    expect(state.folders.map((f) => f.name).sort()).toEqual(['A', 'B']);
    expect(Object.keys(state.assignments).sort()).toEqual(['n1', 'n2']);
    expect(state.assignments.n1.folderId).toBeNull();
    expect(state.assignments.n2.folderId).toBe('f2');
  });
});

describe('rules', () => {
  it('addRule rejects invalid regex and unknown targets', async () => {
    const { service } = await makeService();
    const f = await service.createFolder('F');
    expect(
      await service.addRule({ pattern: '([', mode: 'regex', targetFolderId: f.id }),
    ).toBeNull();
    expect(
      await service.addRule({ pattern: 'x', mode: 'contains', targetFolderId: 'ghost' }),
    ).toBeNull();
    expect(service.getState().rules).toHaveLength(0);
  });

  it('applyRulesTo categorizes only unset notebooks and adds tags', async () => {
    const { service } = await makeService();
    const projects = await service.createFolder('Projects');
    const other = await service.createFolder('Other');
    await service.addRule({
      pattern: 'proyecto',
      mode: 'contains',
      targetFolderId: projects.id,
      tagsToAdd: ['active'],
    });
    await service.ensureAssignments([
      { id: 'n1', title: 'Resumen del Proyecto Alpha', url: 'u1' },
      { id: 'n2', title: 'Notas de Arquitectura Beta', url: 'u2' },
    ]);
    await service.assignNotebook({
      notebookId: 'n2',
      title: 'Notas de Arquitectura Beta',
      url: 'u2',
      folderId: other.id,
    });

    const applied = await service.applyRulesTo(['n1', 'n2']);
    expect(applied).toBe(1);
    const state = service.getState();
    expect(state.assignments.n1.folderId).toBe(projects.id);
    expect(state.assignments.n1.tags).toEqual(['active']);
    expect(state.assignments.n2.folderId).toBe(other.id);
    expect(state.assignments.n2.tags).toEqual([]);
  });

  it('applyRulesToUncategorized applies to every unset notebook', async () => {
    const { service } = await makeService();
    const f = await service.createFolder('F');
    await service.addRule({ pattern: 'demo', mode: 'contains', targetFolderId: f.id });
    await service.ensureAssignments([
      { id: 'n1', title: 'Cuaderno Demo', url: 'u1' },
      { id: 'n2', title: 'Cuaderno Archivo', url: 'u2' },
    ]);
    const applied = await service.applyRulesToUncategorized();
    expect(applied).toBe(1);
    expect(service.getState().assignments.n1.folderId).toBe(f.id);
    expect(service.getState().assignments.n2.folderId).toBeNull();
  });

  it('setRuleEnabled disables matching and deleteRule removes the rule', async () => {
    const { service } = await makeService();
    const f = await service.createFolder('F');
    const rule = await service.addRule({ pattern: 'x', mode: 'contains', targetFolderId: f.id });
    expect(rule).not.toBeNull();
    await service.setRuleEnabled(rule?.id ?? '', false);
    expect(service.getState().rules[0].enabled).toBe(false);
    await service.ensureAssignments([{ id: 'n1', title: 'x ray', url: 'u1' }]);
    expect(await service.applyRulesToUncategorized()).toBe(0);
    await service.deleteRule(rule?.id ?? '');
    expect(service.getState().rules).toHaveLength(0);
  });
});

describe('bulk operations', () => {
  it('assigns, pins and tags many notebooks at once', async () => {
    const { service } = await makeService();
    const f = await service.createFolder('F');
    await service.ensureAssignments([
      { id: 'n1', title: 'A', url: 'u1' },
      { id: 'n2', title: 'B', url: 'u2' },
    ]);
    await service.bulkAssign(['n1', 'n2'], f.id);
    await service.bulkSetPinned(['n1'], true);
    await service.bulkAddTag(['n1', 'n2'], 'work');
    await service.bulkAddTag(['n1'], 'work'); // no duplicates
    const state = service.getState();
    expect(state.assignments.n1.folderId).toBe(f.id);
    expect(state.assignments.n2.folderId).toBe(f.id);
    expect(state.assignments.n1.pinned).toBe(true);
    expect(state.assignments.n2.pinned).toBe(false);
    expect(state.assignments.n1.tags).toEqual(['work']);
    expect(state.assignments.n2.tags).toEqual(['work']);
  });
});

describe('ensureAssignments return value', () => {
  it('returns only newly created ids', async () => {
    const { service } = await makeService();
    expect(await service.ensureAssignments([{ id: 'n1', title: 'One', url: 'u1' }])).toEqual([
      'n1',
    ]);
    expect(
      await service.ensureAssignments([
        { id: 'n1', title: 'One v2', url: 'u1' },
        { id: 'n2', title: 'Two', url: 'u2' },
      ]),
    ).toEqual(['n2']);
    expect(
      await service.ensureAssignments([{ id: 'n1', title: 'One v2', url: 'u1' }]),
    ).toEqual([]);
  });
});

describe('reload', () => {
  it('picks up external writes made by another context', async () => {
    const { backend, service } = await makeService();
    await service.createFolder('A');
    // Simulate another context (e.g. the side panel) writing directly.
    const external = makeState({
      folders: [{ id: 'x', name: 'External', parentId: null, order: 0 }],
    });
    await backend.set(STORAGE_KEY, external);
    await service.reload();
    expect(service.getState().folders.map((f) => f.name)).toEqual(['External']);
  });

  it('resets to empty state when storage was cleared externally', async () => {
    const { backend, service } = await makeService();
    await service.createFolder('A');
    await backend.set(STORAGE_KEY, undefined);
    await service.reload();
    expect(service.getState().folders).toEqual([]);
  });
});

describe('reorder / color / removeAssignments', () => {
  it('reorders siblings and respects boundaries', async () => {
    const { service } = await makeService();
    const a = await service.createFolder('A');
    await service.createFolder('B');
    const c = await service.createFolder('C');
    expect(await service.reorderFolder(a.id, 'up')).toBe(false);
    expect(await service.reorderFolder(c.id, 'down')).toBe(false);
    expect(await service.reorderFolder(a.id, 'down')).toBe(true);
    const names = () =>
      [...service.getState().folders].sort((x, y) => x.order - y.order).map((f) => f.name);
    expect(names()).toEqual(['B', 'A', 'C']);
    expect(await service.reorderFolder(c.id, 'up')).toBe(true);
    expect(names()).toEqual(['B', 'C', 'A']);
  });

  it('sets and clears folder colors', async () => {
    const { service } = await makeService();
    const a = await service.createFolder('A');
    await service.setFolderColor(a.id, '#0b57d0');
    expect(service.getState().folders.find((f) => f.id === a.id)?.color).toBe('#0b57d0');
    await service.setFolderColor(a.id, null);
    expect(service.getState().folders.find((f) => f.id === a.id)?.color).toBeUndefined();
  });

  it('removeAssignments deletes only existing ids and returns the count', async () => {
    const { service } = await makeService();
    await service.ensureAssignments([
      { id: 'n1', title: 'One', url: 'u1' },
      { id: 'n2', title: 'Two', url: 'u2' },
    ]);
    expect(await service.removeAssignments(['n1', 'ghost'])).toBe(1);
    expect(Object.keys(service.getState().assignments)).toEqual(['n2']);
    expect(await service.removeAssignments(['ghost'])).toBe(0);
  });

  it('mergeFrom applies per-conflict resolutions', async () => {
    const { service } = await makeService();
    const a = await service.createFolder('A');
    const b = await service.createFolder('B');
    await service.ensureAssignments([{ id: 'n1', title: 'One', url: 'u1' }]);
    await service.assignNotebook({ notebookId: 'n1', title: 'One', url: 'u1', folderId: a.id });
    const incoming = makeState({
      assignments: {
        n1: {
          notebookId: 'n1',
          lastKnownTitle: 'One',
          lastKnownUrl: 'u1',
          folderId: b.id,
          tags: [],
          updatedAt: '2999-01-01T00:00:00.000Z',
        },
      },
    });
    // Incoming is newer: the default merge would take it; resolutions override.
    await service.mergeFrom(incoming, new Map([['n1', 'current' as const]]));
    expect(service.getState().assignments.n1.folderId).toBe(a.id);
    await service.mergeFrom(incoming, new Map([['n1', 'incoming' as const]]));
    expect(service.getState().assignments.n1.folderId).toBe(b.id);
  });
});
