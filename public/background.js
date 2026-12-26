// Minimal MV3 service worker: side panel, real tab ids, serialized storage
// writes and ephemeral presence cleanup. No extra permissions are required.
const PRESENCE_PREFIX = 'notebooklm-folders:presence:tab:';
const PRESENCE_TTL_MS = 30_000;
const PRUNE_INTERVAL_MS = 60_000;
const LOCK_NAME = 'rob-notebooklm:storage-lock';
let lastPruneAt = 0;

const storageLockQueue = [];
const storageLockStates = new Map();
let storageLockHolder = null;

function lockState(port) {
  let state = storageLockStates.get(port);
  if (!state) {
    state = { pendingWrites: 0, releaseRequested: false };
    storageLockStates.set(port, state);
  }
  return state;
}

function grantStorageLock(port) {
  storageLockHolder = port;
  lockState(port).releaseRequested = false;
  try {
    port.postMessage({ acquired: true });
  } catch {
    releaseStorageLock(port);
  }
}

function releaseStorageLock(port) {
  const queuedIndex = storageLockQueue.indexOf(port);
  if (queuedIndex >= 0) storageLockQueue.splice(queuedIndex, 1);
  if (storageLockHolder !== port) return;
  const state = lockState(port);
  if (state.pendingWrites > 0) {
    state.releaseRequested = true;
    return;
  }
  storageLockStates.delete(port);
  storageLockHolder = null;
  const next = storageLockQueue.shift();
  if (next) grantStorageLock(next);
}

function sendSetResult(port, requestId, ok, error = '', lockLost = false) {
  try {
    port.postMessage({ type: 'setResult', requestId, ok, error, lockLost });
  } catch {
    // The client disconnected; pending-write accounting still releases safely.
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== LOCK_NAME) return;
  port.onMessage.addListener((message) => {
    if (message?.type === 'acquire') {
      if (storageLockHolder === port) return;
      if (storageLockHolder === null) grantStorageLock(port);
      else if (!storageLockQueue.includes(port)) storageLockQueue.push(port);
      return;
    }
    if (message?.type === 'release') {
      releaseStorageLock(port);
      return;
    }
    if (message?.type === 'set') {
      const requestId = message.requestId;
      if (storageLockHolder !== port) {
        sendSetResult(port, requestId, false, 'Storage lock lost', true);
        return;
      }
      const state = lockState(port);
      state.pendingWrites += 1;
      chrome.storage.local
        .set({ [message.key]: message.value })
        .then(
          () => sendSetResult(port, requestId, true),
          (err) => sendSetResult(port, requestId, false, String(err)),
        )
        .finally(() => {
          state.pendingWrites -= 1;
          if (state.pendingWrites === 0 && state.releaseRequested) {
            releaseStorageLock(port);
          }
        });
    }
  });
  port.onDisconnect.addListener(() => releaseStorageLock(port));
});

async function prunePresence(force = false) {
  const now = Date.now();
  if (!force && now - lastPruneAt < PRUNE_INTERVAL_MS) return;
  lastPruneAt = now;
  try {
    const items = await chrome.storage.local.get(null);
    const staleKeys = Object.entries(items)
      .filter(([key, value]) => {
        if (!key.startsWith(PRESENCE_PREFIX)) return false;
        const updatedAt =
          value && typeof value === 'object' ? Date.parse(value.updatedAt) : Number.NaN;
        return !Number.isFinite(updatedAt) || now - updatedAt > PRESENCE_TTL_MS;
      })
      .map(([key]) => key);
    if (staleKeys.length > 0) await chrome.storage.local.remove(staleKeys);
  } catch (err) {
    console.warn('[NotebookLM Folders] presence cleanup failed', err);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'rob-notebooklm:get-tab-id') {
    sendResponse({ tabId: typeof sender.tab?.id === 'number' ? sender.tab.id : null });
    void prunePresence();
  } else if (message?.type === 'rob-notebooklm:presence-heartbeat') {
    sendResponse({ ok: true });
    void prunePresence();
  }
});

chrome.runtime.onStartup.addListener(() => void prunePresence(true));
chrome.runtime.onInstalled.addListener(() => {
  void prunePresence(true);
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err) => {
      console.warn('[NotebookLM Folders] setPanelBehavior failed', err);
    });
});
