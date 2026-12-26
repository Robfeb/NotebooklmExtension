import { describe, expect, it } from 'vitest';
import {
  InMemoryStorageBackend,
  StorageService,
} from '../src/storage/storageService';

async function makeService(backend = new InMemoryStorageBackend()): Promise<StorageService> {
  const service = new StorageService(backend);
  await service.init();
  return service;
}

describe('StorageService concurrency regressions', () => {
  it('does not lose overlapping discoveries and returns each new id once', async () => {
    const service = await makeService();
    const [first, second] = await Promise.all([
      service.ensureAssignments([{ id: 'n1', title: 'One', url: 'u1' }]),
      service.ensureAssignments([{ id: 'n2', title: 'Two', url: 'u2' }]),
    ]);
    expect(Object.keys(service.getState().assignments).sort()).toEqual(['n1', 'n2']);
    expect([...first, ...second].sort()).toEqual(['n1', 'n2']);
  });

  it('deduplicates simultaneous discovery of the same notebook', async () => {
    const service = await makeService();
    const notebook = { id: 'n1', title: 'One', url: 'u1' };
    const results = await Promise.all([
      service.ensureAssignments([notebook]),
      service.ensureAssignments([notebook]),
    ]);
    expect(results.filter((ids) => ids.length > 0)).toHaveLength(1);
    expect(Object.keys(service.getState().assignments)).toEqual(['n1']);
  });

  it('assigns distinct sibling orders to concurrent folder creation', async () => {
    const service = await makeService();
    await Promise.all([
      service.createFolder('A'),
      service.createFolder('B'),
      service.createFolder('C'),
    ]);
    const orders = service.getState().folders.map((folder) => folder.order).sort();
    expect(orders).toEqual([0, 1, 2]);
  });

  it('re-bases a stale service on completed writes from another context', async () => {
    const backend = new InMemoryStorageBackend();
    const first = await makeService(backend);
    const stale = await makeService(backend);
    await first.createFolder('First');
    await stale.createFolder('Second');
    expect(stale.getState().folders.map((folder) => folder.name).sort()).toEqual([
      'First',
      'Second',
    ]);
  });

  it('serializes simultaneous writers from two service instances', async () => {
    const backend = new InMemoryStorageBackend();
    const first = await makeService(backend);
    const second = await makeService(backend);
    const writes = Array.from({ length: 10 }, (_, index) =>
      (index % 2 === 0 ? first : second).ensureAssignments([
        { id: `n${index}`, title: `Notebook ${index}`, url: `u${index}` },
      ]),
    );
    await Promise.all(writes);
    await first.reload();
    expect(Object.keys(first.getState().assignments)).toHaveLength(10);
    expect(Object.keys(first.getState().assignments).sort()).toEqual(
      Array.from({ length: 10 }, (_, index) => `n${index}`).sort(),
    );
  });
});
