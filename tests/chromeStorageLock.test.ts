import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChromeStorageBackend, StorageService } from '../src/storage/storageService';

type Listener = (message?: unknown) => void;

class FakeEndpoint {
  readonly name = 'rob-notebooklm:storage-lock';
  peer: FakeEndpoint | null = null;
  connected = true;
  beforePost: ((message: unknown) => boolean) | null = null;
  private readonly messageListeners = new Set<Listener>();
  private readonly disconnectListeners = new Set<Listener>();
  readonly onMessage = {
    addListener: (listener: Listener) => this.messageListeners.add(listener),
    removeListener: (listener: Listener) => this.messageListeners.delete(listener),
  };
  readonly onDisconnect = {
    addListener: (listener: Listener) => this.disconnectListeners.add(listener),
    removeListener: (listener: Listener) => this.disconnectListeners.delete(listener),
  };

  postMessage(message: unknown): void {
    if (this.beforePost?.(message) === false) return;
    if (!this.connected || !this.peer?.connected) throw new Error('Port disconnected');
    const peer = this.peer;
    queueMicrotask(() => {
      if (peer.connected) peer.emitMessage(message);
    });
  }

  disconnect(): void {
    if (!this.connected) return;
    const peer = this.peer;
    this.connected = false;
    if (peer) peer.connected = false;
    queueMicrotask(() => {
      this.emitDisconnect();
      peer?.emitDisconnect();
    });
  }

  private emitMessage(message: unknown): void {
    for (const listener of this.messageListeners) listener(message);
  }

  private emitDisconnect(): void {
    for (const listener of this.disconnectListeners) listener();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('ChromeStorageBackend lock protocol', () => {
  it('serializes real client operations through the actual worker listener', async () => {
    let onConnect: ((port: FakeEndpoint) => void) | undefined;
    vi.stubGlobal('chrome', {
      runtime: {
        connect: vi.fn(() => {
          const client = new FakeEndpoint();
          const worker = new FakeEndpoint();
          client.peer = worker;
          worker.peer = client;
          onConnect?.(worker);
          return client;
        }),
        onConnect: {
          addListener: vi.fn((listener: (port: FakeEndpoint) => void) => {
            onConnect = listener;
          }),
        },
        onMessage: { addListener: vi.fn() },
        onStartup: { addListener: vi.fn() },
        onInstalled: { addListener: vi.fn() },
      },
      storage: { local: { get: vi.fn(), remove: vi.fn() } },
      sidePanel: { setPanelBehavior: vi.fn() },
    });
    // @ts-ignore The classic MV3 worker is plain JavaScript without declarations.
    await import('../public/background.js');
    const backend = new ChromeStorageBackend();
    const order: string[] = [];

    await Promise.all([
      backend.runExclusive(async () => {
        order.push('first:start');
        await new Promise((resolve) => setTimeout(resolve, 10));
        order.push('first:end');
      }),
      backend.runExclusive(async () => {
        order.push('second:start');
        order.push('second:end');
      }),
    ]);

    expect(order).toEqual(['first:start', 'first:end', 'second:start', 'second:end']);
  });

  it('does not duplicate a mutation when its confirmation is lost', async () => {
    const values: Record<string, unknown> = {};
    let onConnect: ((port: FakeEndpoint) => void) | undefined;
    let dropNextSetResult = false;
    const set = vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(values, items);
    });
    vi.stubGlobal('chrome', {
      runtime: {
        connect: vi.fn(() => {
          const client = new FakeEndpoint();
          const worker = new FakeEndpoint();
          client.peer = worker;
          worker.peer = client;
          worker.beforePost = (message) => {
            if (dropNextSetResult && (message as { type?: string }).type === 'setResult') {
              dropNextSetResult = false;
              queueMicrotask(() => worker.disconnect());
              return false;
            }
            return true;
          };
          onConnect?.(worker);
          return client;
        }),
        onConnect: {
          addListener: vi.fn((listener: (port: FakeEndpoint) => void) => {
            onConnect = listener;
          }),
        },
        onMessage: { addListener: vi.fn() },
        onStartup: { addListener: vi.fn() },
        onInstalled: { addListener: vi.fn() },
      },
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: values[key] })),
          set,
          remove: vi.fn(),
        },
      },
      sidePanel: { setPanelBehavior: vi.fn() },
    });
    // @ts-ignore The classic MV3 worker is plain JavaScript without declarations.
    await import('../public/background.js');
    const service = new StorageService(new ChromeStorageBackend());
    await service.init();
    dropNextSetResult = true;

    await service.createFolder('Only once');

    expect(service.getState().folders.map((folder) => folder.name)).toEqual(['Only once']);
    expect(set).toHaveBeenCalledTimes(2); // init + the successful mutation, no duplicate retry
  });

  it('retries a disconnect before write without duplicating returned ids', async () => {
    const values: Record<string, unknown> = {};
    let onConnect: ((port: FakeEndpoint) => void) | undefined;
    let dropNextSet = false;
    const set = vi.fn(async (items: Record<string, unknown>) => {
      Object.assign(values, items);
    });
    vi.stubGlobal('chrome', {
      runtime: {
        connect: vi.fn(() => {
          const client = new FakeEndpoint();
          const worker = new FakeEndpoint();
          client.peer = worker;
          worker.peer = client;
          client.beforePost = (message) => {
            if (dropNextSet && (message as { type?: string }).type === 'set') {
              dropNextSet = false;
              queueMicrotask(() => client.disconnect());
              return false;
            }
            return true;
          };
          onConnect?.(worker);
          return client;
        }),
        onConnect: {
          addListener: vi.fn((listener: (port: FakeEndpoint) => void) => {
            onConnect = listener;
          }),
        },
        onMessage: { addListener: vi.fn() },
        onStartup: { addListener: vi.fn() },
        onInstalled: { addListener: vi.fn() },
      },
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: values[key] })),
          set,
          remove: vi.fn(),
        },
      },
      sidePanel: { setPanelBehavior: vi.fn() },
    });
    // @ts-ignore The classic MV3 worker is plain JavaScript without declarations.
    await import('../public/background.js');
    const service = new StorageService(new ChromeStorageBackend());
    await service.init();
    dropNextSet = true;

    const ids = await service.ensureAssignments([{ id: 'n1', title: 'One', url: 'u1' }]);

    expect(ids).toEqual(['n1']);
    expect(Object.keys(service.getState().assignments)).toEqual(['n1']);
    expect(set).toHaveBeenCalledTimes(2); // init + successful retry; dropped set never landed
  });
});
