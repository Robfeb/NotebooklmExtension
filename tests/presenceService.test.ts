import { describe, expect, it } from 'vitest';
import {
  EMPTY_PRESENCE,
  PRESENCE_KEY,
  presenceKeyForTab,
  readPresence,
  removePresence,
  writePresence,
} from '../src/storage/presenceService';
import type { PresenceData } from '../src/storage/presenceService';
import { InMemoryStorageBackend } from '../src/storage/storageService';

function samplePresence(): PresenceData {
  return {
    notebooks: [
      {
        id: 'abc123',
        title: 'Notebook',
        url: 'https://notebook.google.com/notebook/abc123',
      },
    ],
    detectedCount: 1,
    fallbackIdCount: 0,
    lastReconcileAt: '2026-01-01T00:00:00.000Z',
    lastError: null,
    adapterRunning: true,
    pageOrigin: 'https://notebook.google.com',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('presenceService', () => {
  it('round-trips presence data through the backend', async () => {
    const backend = new InMemoryStorageBackend();
    await writePresence(samplePresence(), backend);
    const read = await readPresence(backend);
    expect(read.detectedCount).toBe(1);
    expect(read.notebooks[0].id).toBe('abc123');
    expect(read.adapterRunning).toBe(true);
    expect(read.pageOrigin).toBe('https://notebook.google.com');
    expect(read.lastReconcileAt).toBe('2026-01-01T00:00:00.000Z');
  });

  it('returns EMPTY_PRESENCE when nothing is stored', async () => {
    expect(await readPresence(new InMemoryStorageBackend())).toEqual(EMPTY_PRESENCE);
  });

  it('returns EMPTY_PRESENCE for corrupt data', async () => {
    const backend = new InMemoryStorageBackend();
    await backend.set(PRESENCE_KEY, 'not-an-object');
    expect(await readPresence(backend)).toEqual(EMPTY_PRESENCE);
  });

  it('tolerates partial data', async () => {
    const backend = new InMemoryStorageBackend();
    await backend.set(PRESENCE_KEY, { detectedCount: 5 });
    const read = await readPresence(backend);
    expect(read.detectedCount).toBe(5);
    expect(read.notebooks).toEqual([]);
    expect(read.adapterRunning).toBe(false);
    expect(read.lastError).toBeNull();
  });

  it('isolates snapshots by real tab id', async () => {
    const backend = new InMemoryStorageBackend();
    const first = { ...samplePresence(), updatedAt: new Date().toISOString() };
    const second = {
      ...samplePresence(),
      notebooks: [{ id: 'second', title: 'Second', url: 'u2' }],
      updatedAt: new Date().toISOString(),
    };
    await writePresence(first, backend, 11);
    await writePresence(second, backend, 22);
    expect((await readPresence(backend, 11)).notebooks[0].id).toBe('abc123');
    expect((await readPresence(backend, 22)).notebooks[0].id).toBe('second');
    expect(presenceKeyForTab(11)).not.toBe(presenceKeyForTab(22));
    expect(await backend.get(PRESENCE_KEY)).toBeUndefined();
  });

  it('removes only the requested tab snapshot', async () => {
    const backend = new InMemoryStorageBackend();
    await writePresence(samplePresence(), backend, 11);
    await writePresence(samplePresence(), backend, 22);
    await removePresence(backend, 11);
    expect(await readPresence(backend, 11)).toEqual(EMPTY_PRESENCE);
    expect((await readPresence(backend, 22)).detectedCount).toBe(1);
  });

  it('expires stale per-tab snapshots only when a max age is supplied', async () => {
    const backend = new InMemoryStorageBackend();
    await writePresence(
      { ...samplePresence(), updatedAt: '2000-01-01T00:00:00.000Z' },
      backend,
      11,
    );
    expect(await readPresence(backend, 11, 1000)).toEqual(EMPTY_PRESENCE);
    expect((await readPresence(backend, 11)).detectedCount).toBe(1);
    expect(await readPresence(backend, null)).toEqual(EMPTY_PRESENCE);
  });
});
