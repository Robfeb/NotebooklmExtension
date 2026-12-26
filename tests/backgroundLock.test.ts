import { afterEach, describe, expect, it, vi } from 'vitest';

type PortMessageListener = (message: Record<string, unknown>) => void;

class FakePort {
  readonly name = 'rob-notebooklm:storage-lock';
  readonly posted: Array<Record<string, unknown>> = [];
  private readonly messageListeners = new Set<PortMessageListener>();
  private readonly disconnectListeners = new Set<() => void>();
  readonly onMessage = {
    addListener: (listener: PortMessageListener) => this.messageListeners.add(listener),
    removeListener: (listener: PortMessageListener) => this.messageListeners.delete(listener),
  };
  readonly onDisconnect = {
    addListener: (listener: () => void) => this.disconnectListeners.add(listener),
    removeListener: (listener: () => void) => this.disconnectListeners.delete(listener),
  };

  postMessage(message: Record<string, unknown>): void {
    this.posted.push(message);
  }

  emit(message: Record<string, unknown>): void {
    for (const listener of this.messageListeners) listener(message);
  }

  disconnect(): void {
    for (const listener of this.disconnectListeners) listener();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('background storage lock', () => {
  it('grants the lock to one port and hands it off on release or disconnect', async () => {
    let onConnect: ((port: FakePort) => void) | undefined;
    vi.stubGlobal('chrome', {
      runtime: {
        onConnect: {
          addListener: vi.fn((listener: (port: FakePort) => void) => {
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
    const first = new FakePort();
    const second = new FakePort();
    const third = new FakePort();

    onConnect!(first);
    first.emit({ type: 'acquire' });
    expect(first.posted).toContainEqual({ acquired: true });

    onConnect!(second);
    second.emit({ type: 'acquire' });
    expect(second.posted).not.toContainEqual({ acquired: true });
    first.emit({ type: 'release' });
    expect(second.posted).toContainEqual({ acquired: true });

    onConnect!(third);
    third.emit({ type: 'acquire' });
    expect(third.posted).not.toContainEqual({ acquired: true });
    second.disconnect();
    expect(third.posted).toContainEqual({ acquired: true });
  });

  it('does not hand off the lock while a disconnected client has a write pending', async () => {
    let onConnect: ((port: FakePort) => void) | undefined;
    let finishSet!: () => void;
    const set = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishSet = resolve;
        }),
    );
    vi.stubGlobal('chrome', {
      runtime: {
        onConnect: {
          addListener: vi.fn((listener: (port: FakePort) => void) => {
            onConnect = listener;
          }),
        },
        onMessage: { addListener: vi.fn() },
        onStartup: { addListener: vi.fn() },
        onInstalled: { addListener: vi.fn() },
      },
      storage: { local: { get: vi.fn(), remove: vi.fn(), set } },
      sidePanel: { setPanelBehavior: vi.fn() },
    });
    // @ts-ignore The classic MV3 worker is plain JavaScript without declarations.
    await import('../public/background.js');
    const first = new FakePort();
    const second = new FakePort();
    onConnect!(first);
    first.emit({ type: 'acquire' });
    first.emit({ type: 'set', requestId: 1, key: 'key', value: 'value' });
    await vi.waitFor(() => expect(set).toHaveBeenCalled());

    onConnect!(second);
    second.emit({ type: 'acquire' });
    first.disconnect();
    expect(second.posted).not.toContainEqual({ acquired: true });

    finishSet();
    await vi.waitFor(() => expect(second.posted).toContainEqual({ acquired: true }));
  });
});
