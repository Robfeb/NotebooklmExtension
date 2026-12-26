import { h, render } from 'preact';
import { ChromeStorageBackend, StorageService } from '../storage/storageService';
import { NotebookDomAdapter } from '../adapter/notebookDomAdapter';
import type { DetectedNotebook } from '../adapter/notebookDomAdapter';
import { ShadowHostManager } from '../ui/ShadowHostManager';
import { NotebookBadgeManager } from '../ui/NotebookBadges';
import {
  EMPTY_PRESENCE,
  removePresence,
  writePresence,
} from '../storage/presenceService';
import type { PresenceData } from '../storage/presenceService';
import { App } from '../ui/app';
import type { AppProps } from '../ui/app';

const PRESENCE_CAP = 500;
const PRESENCE_HEARTBEAT_MS = 10_000;

async function requestTabId(): Promise<number | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = (await chrome.runtime.sendMessage({
        type: 'rob-notebooklm:get-tab-id',
      })) as { tabId?: unknown } | undefined;
      if (typeof response?.tabId === 'number') return response.tabId;
    } catch {
      // Transient during extension reload; retry below and on later heartbeats.
    }
    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 200 * (attempt + 1)));
    }
  }
  return null;
}

async function bootstrap(): Promise<void> {
  let tabId = await requestTabId();
  let tabIdPending = false;
  let stopped = false;
  const storage = new StorageService(new ChromeStorageBackend());
  await storage.init();

  const hosts = new ShadowHostManager();
  const badges = new NotebookBadgeManager();
  const presenceBackend = new ChromeStorageBackend();
  let notebooks: DetectedNotebook[] = [];
  let presence: PresenceData = EMPTY_PRESENCE;

  function renderApp(): void {
    // ensure() re-attaches the Shadow host if NotebookLM unmounted it during
    // SPA navigation, so the UI survives route changes.
    const { mountPoint } = hosts.ensure();
    const props: AppProps = {
      storage,
      notebooks,
      badges,
      presence,
      onRefreshPresence: refreshPresence,
    };
    render(h(App, props), mountPoint);
  }

  const adapter = new NotebookDomAdapter((detected) => {
    notebooks = detected;
    void (async () => {
      const newIds = await storage.ensureAssignments(
        detected.map(({ id, title, url }) => ({ id, title, url })),
      );
      // Auto-categorization: rules only touch notebooks with no folder yet.
      if (newIds.length > 0) await storage.applyRulesTo(newIds);
      publishPresence();
      renderApp();
    })().catch((err) => {
      console.error('[NotebookLM Folders] synchronization failed', err);
      publishPresence();
      renderApp();
    });
  });

  function writeCurrentPresence(id: number): void {
    void writePresence(presence, presenceBackend, id)
      .then(() =>
        chrome.runtime.sendMessage({ type: 'rob-notebooklm:presence-heartbeat', tabId: id }),
      )
      .catch((err) => {
        console.warn('[NotebookLM Folders] presence write failed', err);
      });
  }

  function publishPresence(): void {
    const status = adapter.getStatus();
    presence = {
      notebooks: notebooks
        .slice(0, PRESENCE_CAP)
        .map(({ id, title, url }) => ({ id, title, url })),
      detectedCount: status.detectedCount,
      fallbackIdCount: status.fallbackIdCount,
      lastReconcileAt: status.lastReconcileAt,
      lastError: status.lastError,
      adapterRunning: status.running,
      pageOrigin: location.origin,
      updatedAt: new Date().toISOString(),
    };
    if (tabId !== null) {
      writeCurrentPresence(tabId);
      return;
    }
    if (tabIdPending) return;
    tabIdPending = true;
    void requestTabId()
      .then((id) => {
        if (stopped || id === null) return;
        tabId = id;
        writeCurrentPresence(id);
      })
      .finally(() => {
        tabIdPending = false;
      });
  }

  function refreshPresence(): void {
    publishPresence();
    renderApp();
  }

  adapter.start();
  publishPresence();
  renderApp();

  // Re-attach the Shadow host if NotebookLM unmounts it mid-session.
  setInterval(() => {
    if (!hosts.isConnected()) renderApp();
  }, 1500);

  // Heartbeat lets readers expire snapshots and the worker prune stale keys.
  setInterval(refreshPresence, PRESENCE_HEARTBEAT_MS);

  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    stopped = true;
    adapter.stop();
    if (tabId !== null) {
      void removePresence(presenceBackend, tabId).catch(() => undefined);
    }
  });
}

void bootstrap().catch((err) => {
  console.error('[NotebookLM Folders] bootstrap failed', err);
});
