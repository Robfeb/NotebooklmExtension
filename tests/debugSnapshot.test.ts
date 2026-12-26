import { describe, expect, it } from 'vitest';
import { buildDebugSnapshot } from '../src/domain/debugSnapshot';
import { EMPTY_PRESENCE } from '../src/storage/presenceService';
import type { PresenceData } from '../src/storage/presenceService';
import { emptyStorageData } from '../src/types/models';
import type { StorageData } from '../src/types/models';

function makeData(): StorageData {
  return {
    ...emptyStorageData(),
    folders: [{ id: 'f1', name: 'F', parentId: null, order: 0 }],
    assignments: {
      n1: {
        notebookId: 'n1',
        lastKnownTitle: 'One',
        lastKnownUrl: 'u1',
        folderId: 'f1',
        tags: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      n2: {
        notebookId: 'n2',
        lastKnownTitle: 'Two',
        lastKnownUrl: 'u2',
        folderId: null,
        tags: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    },
    rules: [{ id: 'r1', pattern: 'x', mode: 'contains', targetFolderId: 'f1', enabled: true }],
  };
}

function makePresence(): PresenceData {
  return {
    ...EMPTY_PRESENCE,
    notebooks: [
      { id: 'n1', title: 'Secret Title', url: 'https://notebook.google.com/notebook/n1' },
    ],
    detectedCount: 1,
    adapterRunning: true,
    pageOrigin: 'https://notebook.google.com',
    lastReconcileAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('buildDebugSnapshot', () => {
  it('includes counts, adapter status and storage quota', () => {
    const snapshot = JSON.parse(
      buildDebugSnapshot({
        generatedAt: '2026-01-02T00:00:00.000Z',
        data: makeData(),
        presence: makePresence(),
        bytesUsed: 1024,
        redactTitles: false,
      }),
    );
    expect(snapshot.counts).toEqual({
      folders: 1,
      assignments: 2,
      rules: 1,
      detected: 1,
      missingFromDom: 1,
    });
    expect(snapshot.adapter.running).toBe(true);
    expect(snapshot.adapter.lastReconcileAt).toBe('2026-01-01T00:00:00.000Z');
    expect(snapshot.storage.level).toBe('ok');
    expect(snapshot.pageOrigin).toBe('https://notebook.google.com');
    expect(snapshot.notebooks[0].title).toBe('Secret Title');
  });

  it('redacts titles and urls when requested', () => {
    const text = buildDebugSnapshot({
      generatedAt: '2026-01-02T00:00:00.000Z',
      data: makeData(),
      presence: makePresence(),
      bytesUsed: null,
      redactTitles: true,
    });
    const snapshot = JSON.parse(text);
    expect(snapshot.notebooks[0].title).toBe('[redacted]');
    expect(snapshot.notebooks[0].url).toBe('[redacted]');
    expect(snapshot.notebooks[0].id).toBe('n1');
    expect(snapshot.storage).toBeNull();
    expect(text).not.toContain('Secret Title');
  });
});
