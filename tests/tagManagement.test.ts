import { describe, expect, it } from 'vitest';
import { collectTags } from '../src/domain/tags';
import { emptyStorageData } from '../src/types/models';
import {
  InMemoryStorageBackend,
  StorageService,
} from '../src/storage/storageService';

describe('collectTags', () => {
  it('counts notebooks and rules, including rule-only tags', () => {
    const data = emptyStorageData();
    data.assignments = {
      n1: {
        notebookId: 'n1',
        lastKnownTitle: 'One',
        lastKnownUrl: 'u1',
        folderId: null,
        tags: ['work', 'work', 'shared'],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      n2: {
        notebookId: 'n2',
        lastKnownTitle: 'Two',
        lastKnownUrl: 'u2',
        folderId: null,
        tags: ['work'],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    };
    data.rules = [
      {
        id: 'r1',
        pattern: 'x',
        mode: 'contains',
        targetFolderId: 'f1',
        tagsToAdd: ['work', 'rule-only'],
        enabled: true,
      },
    ];
    expect(collectTags(data)).toEqual([
      { name: 'rule-only', notebookCount: 0, ruleCount: 1 },
      { name: 'shared', notebookCount: 1, ruleCount: 0 },
      { name: 'work', notebookCount: 2, ruleCount: 1 },
    ]);
  });
});

describe('tag storage operations', () => {
  async function makeService(): Promise<StorageService> {
    const service = new StorageService(new InMemoryStorageBackend());
    await service.init();
    const folder = await service.createFolder('Folder');
    await service.ensureAssignments([
      { id: 'n1', title: 'One', url: 'u1' },
      { id: 'n2', title: 'Two', url: 'u2' },
    ]);
    await service.bulkAddTag(['n1'], 'old');
    await service.bulkAddTag(['n1'], 'new');
    await service.bulkAddTag(['n2'], 'old');
    await service.addRule({
      pattern: 'one',
      mode: 'contains',
      targetFolderId: folder.id,
      tagsToAdd: ['old', 'new'],
    });
    return service;
  }

  it('renames tags in notebooks and rules while deduplicating collisions', async () => {
    const service = await makeService();
    expect(await service.renameTag('old', 'new')).toBe(2);
    const state = service.getState();
    expect(state.assignments.n1.tags).toEqual(['new']);
    expect(state.assignments.n2.tags).toEqual(['new']);
    expect(state.rules[0].tagsToAdd).toEqual(['new']);
  });

  it('deletes tags everywhere and returns the affected notebook count', async () => {
    const service = await makeService();
    expect(await service.deleteTag('old')).toBe(2);
    const state = service.getState();
    expect(state.assignments.n1.tags).toEqual(['new']);
    expect(state.assignments.n2.tags).toEqual([]);
    expect(state.rules[0].tagsToAdd).toEqual(['new']);
    expect(await service.deleteTag('missing')).toBe(0);
  });
});
