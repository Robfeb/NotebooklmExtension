import { h, render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ChromeStorageBackend, StorageService } from '../storage/storageService';
import {
  EMPTY_PRESENCE,
  PRESENCE_TTL_MS,
  presenceKeyForTab,
  readPresence,
} from '../storage/presenceService';
import type { PresenceData } from '../storage/presenceService';
import { PanelApp } from '../ui/PanelApp';
import type { NotebookListItem } from '../ui/notebookListModel';
import { APP_CSS, SIDEPANEL_CSS } from '../ui/styles';
import { AppearanceRoot } from '../ui/AppearanceRoot';
import type { StorageData } from '../types/models';
import { isSafeNotebookUrl } from '../adapter/notebookId';

function SidepanelApp({
  storage,
  presence,
  onRefreshPresence,
  onOpenNotebook,
}: {
  storage: StorageService;
  presence: PresenceData;
  onRefreshPresence: () => void;
  onOpenNotebook: (item: NotebookListItem) => void;
}) {
  const [data, setData] = useState<StorageData>(() => storage.getState());
  useEffect(() => storage.subscribe(setData), [storage]);
  return h(
    AppearanceRoot,
    { appearance: data.appearance, className: 'nlf-sidepanel' },
    h(PanelApp, {
      storage,
      notebooks: presence.notebooks,
      presence,
      onRefreshPresence,
      onOpenNotebook,
    }),
  );
}

/** Native side panel entrypoint, synchronized with the active tab only. */
async function bootstrap(): Promise<void> {
  const style = document.createElement('style');
  style.textContent = APP_CSS + SIDEPANEL_CSS;
  document.head.appendChild(style);

  const storage = new StorageService(new ChromeStorageBackend());
  await storage.init();
  const presenceBackend = new ChromeStorageBackend();
  let presence: PresenceData = EMPTY_PRESENCE;
  let activeTabId: number | null = null;
  let presenceTabId: number | null = null;

  const openInTab = (item: NotebookListItem, targetTabId: number | null): void => {
    if (!isSafeNotebookUrl(item.url)) return;
    if (targetTabId !== null) {
      chrome.tabs.update(targetTabId, { url: item.url }).catch(() => {
        void chrome.tabs.create({ url: item.url });
      });
    } else {
      void chrome.tabs.create({ url: item.url });
    }
  };

  const root = document.getElementById('root');
  if (!root) throw new Error('[NotebookLM Folders] sidepanel root missing');

  const renderApp = (): void => {
    const targetTabId = presenceTabId;
    render(
      h(SidepanelApp, {
        storage,
        presence,
        onRefreshPresence: () => void refreshPresence(),
        onOpenNotebook: (item) => openInTab(item, targetTabId),
      }),
      root,
    );
  };

  const queryActiveTabId = async (): Promise<number | null> => {
    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      return typeof tabs[0]?.id === 'number' ? tabs[0].id : null;
    } catch {
      return null;
    }
  };

  const refreshPresence = async (): Promise<void> => {
    const tabId = activeTabId;
    const next = await readPresence(presenceBackend, tabId, PRESENCE_TTL_MS);
    if (tabId !== activeTabId) return;
    presence = next;
    presenceTabId = next.updatedAt ? tabId : null;
    renderApp();
  };

  const refreshActiveTab = async (): Promise<void> => {
    activeTabId = await queryActiveTabId();
    await refreshPresence();
  };

  await refreshActiveTab();

  const onStorageChanged = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string,
  ): void => {
    if (area !== 'local' || activeTabId === null) return;
    if (changes[presenceKeyForTab(activeTabId)]) void refreshPresence();
  };
  const onTabChanged = (): void => void refreshActiveTab();
  chrome.storage.onChanged.addListener(onStorageChanged);
  chrome.tabs.onActivated.addListener(onTabChanged);
  chrome.tabs.onRemoved.addListener(onTabChanged);
  chrome.windows.onFocusChanged.addListener(onTabChanged);

  // Also re-read periodically so a crashed tab's snapshot expires in the UI.
  const staleTimer = setInterval(() => void refreshPresence(), 15_000);
  window.addEventListener('unload', () => {
    clearInterval(staleTimer);
    chrome.storage.onChanged.removeListener(onStorageChanged);
    chrome.tabs.onActivated.removeListener(onTabChanged);
    chrome.tabs.onRemoved.removeListener(onTabChanged);
    chrome.windows.onFocusChanged.removeListener(onTabChanged);
  });
}

void bootstrap().catch((err) => {
  console.error('[NotebookLM Folders] sidepanel failed', err);
});
