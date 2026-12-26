import { afterEach, describe, expect, it, vi } from 'vitest';

type MessageListener = (
  message: { type?: string },
  sender: { tab?: { id?: number } },
  sendResponse: (response: unknown) => void,
) => void;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('background presence cleanup', () => {
  it('prunes stale and corrupt tab keys without touching fresh data or state', async () => {
    const now = Date.now();
    const values: Record<string, unknown> = {
      'notebooklm-folders:state': { folders: ['keep'] },
      'notebooklm-folders:presence': { updatedAt: 'legacy' },
      'notebooklm-folders:presence:tab:1': {
        updatedAt: new Date(now - 60_000).toISOString(),
      },
      'notebooklm-folders:presence:tab:2': {
        updatedAt: new Date(now).toISOString(),
      },
      'notebooklm-folders:presence:tab:3': { updatedAt: 'corrupt' },
    };
    let onMessage: MessageListener | undefined;
    const remove = vi.fn(async (keys: string | string[]) => {
      for (const key of Array.isArray(keys) ? keys : [keys]) delete values[key];
    });
    vi.stubGlobal('chrome', {
      runtime: {
        onMessage: {
          addListener: vi.fn((listener: MessageListener) => {
            onMessage = listener;
          }),
        },
        onStartup: { addListener: vi.fn() },
        onInstalled: { addListener: vi.fn() },
        onConnect: { addListener: vi.fn() },
      },
      storage: {
        local: {
          get: vi.fn(async () => ({ ...values })),
          remove,
        },
      },
      sidePanel: { setPanelBehavior: vi.fn(async () => undefined) },
    });

    // @ts-ignore The classic MV3 worker is plain JavaScript without declarations.
    await import('../public/background.js');
    expect(onMessage).toBeDefined();
    onMessage!({ type: 'rob-notebooklm:presence-heartbeat' }, {}, vi.fn());
    await vi.waitFor(() => expect(remove).toHaveBeenCalled());

    const removed = remove.mock.calls[0][0];
    expect(removed).toEqual([
      'notebooklm-folders:presence:tab:1',
      'notebooklm-folders:presence:tab:3',
    ]);
    expect(values['notebooklm-folders:presence:tab:2']).toBeDefined();
    expect(values['notebooklm-folders:state']).toBeDefined();
    expect(values['notebooklm-folders:presence']).toBeDefined();
  });
});
