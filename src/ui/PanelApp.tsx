import { useEffect, useRef, useState } from 'preact/hooks';
import type { StorageService } from '../storage/storageService';
import { STORAGE_KEY } from '../storage/storageService';
import type { StorageData } from '../types/models';
import type { NotebookRef } from '../adapter/notebookId';
import type { PresenceData } from '../storage/presenceService';
import { FolderTree } from './FolderTree';
import { NotebookList } from './NotebookList';
import { BackupModal } from './BackupModal';
import { RulesModal } from './RulesModal';
import { DiagnosticsDrawer } from './DiagnosticsDrawer';
import { AppearanceModal } from './AppearanceModal';
import { TagsModal } from './TagsModal';
import { buildNotebookList, selectItems } from './notebookListModel';
import type { NotebookListItem, ViewState } from './notebookListModel';
import { buildTree, flattenTree } from '../domain/folderTree';
import { t } from '../i18n';

export interface PanelAppProps {
  storage: StorageService;
  /** Notebooks detected right now (plain refs; the rail passes live data,
   *  the side panel passes the presence snapshot). */
  notebooks: NotebookRef[];
  presence: PresenceData;
  onRefreshPresence: () => void;
  onOpenNotebook: (item: NotebookListItem) => void;
  /** Rail only: opens the notebook's native "..." menu in the page DOM.
   *  Returns whether a safe menu button was found and clicked. */
  onOpenNativeMenu?: (item: NotebookListItem) => boolean;
  /** Rail only: closes the injected panel. */
  onClose?: () => void;
  /** Rail only: notified whenever the user switches view or types a search query. */
  onFilterChange?: (view: ViewState, query: string) => void;
}

type ModalKind = 'backup' | 'rules' | 'diagnostics' | 'appearance' | 'tags';

const TAB_KINDS = ['folders', 'all', 'pinned', 'uncategorized', 'missing'] as const;
type TabKind = (typeof TAB_KINDS)[number];

/**
 * The shared panel UI (header, search, tabs, tree/lists, bulk bar, footer,
 * modals, toast). Rendered inside the injected rail's Shadow DOM and inside
 * the native side panel page. Navigation is delegated to the host via
 * onOpenNotebook because only the rail can click native DOM elements.
 */
export function PanelApp({
  storage,
  notebooks,
  presence,
  onRefreshPresence,
  onOpenNotebook,
  onOpenNativeMenu,
  onClose,
  onFilterChange,
}: PanelAppProps) {
  const [data, setData] = useState<StorageData>(() => storage.getState());
  const [view, setView] = useState<ViewState>({ kind: 'folders' });
  const [query, setQuery] = useState('');
  const [bulkMode, setBulkMode] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [modal, setModal] = useState<ModalKind | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmClearMissing, setConfirmClearMissing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => storage.subscribe(setData), [storage]);

  // Cross-context data sync. Presence is supplied by the host so each tab can
  // use its own snapshot instead of sharing a last-writer-wins global key.
  useEffect(() => {
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      area: string,
    ): void => {
      if (area === 'local' && changes[STORAGE_KEY]) void storage.reload();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, [storage]);

  const notify = (message: string): void => {
    setToast(message);
    if (toastTimer.current !== null) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };

  const items = buildNotebookList(data.assignments, data.folders, notebooks);
  const searching = query.trim().length > 0;
  const showTree = view.kind === 'folders' && !searching;
  const visibleItems = showTree ? [] : selectItems(items, view, query, data.folders);
  const folderOptions = flattenTree(buildTree(data.folders));
  const currentFolderName =
    view.kind === 'folder'
      ? data.folders.find((f) => f.id === view.folderId)?.name ?? ''
      : '';

  const switchView = (next: ViewState): void => {
    setView(next);
    setBulkMode(false);
    setSelected(new Set());
    setConfirmBulkDelete(false);
    setConfirmClearMissing(false);
    onFilterChange?.(next, query);
  };

  const toggleSelect = (id: string): void => {
    setConfirmBulkDelete(false);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const tabClass = (kind: TabKind): string =>
    `nlf-tab${view.kind === kind && !searching ? ' active' : ''}`;
  const tabbableKind = TAB_KINDS.includes(view.kind as TabKind)
    ? (view.kind as TabKind)
    : 'folders';
  const tabA11y = (kind: TabKind) => ({
    role: 'tab' as const,
    'data-tab': kind,
    'aria-selected': view.kind === kind,
    'aria-controls': 'nlf-panel-body',
    tabIndex: tabbableKind === kind ? 0 : -1,
  });
  const handleTabKeyDown = (event: KeyboardEvent): void => {
    const current = (event.target as HTMLElement | null)?.dataset.tab as TabKind | undefined;
    if (!current || !TAB_KINDS.includes(current)) return;
    const index = TAB_KINDS.indexOf(current);
    let nextIndex: number;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TAB_KINDS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TAB_KINDS.length) % TAB_KINDS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TAB_KINDS.length - 1;
    else return;
    event.preventDefault();
    const next = TAB_KINDS[nextIndex];
    switchView({ kind: next });
    (event.currentTarget as HTMLElement)
      .querySelector<HTMLElement>(`[data-tab="${next}"]`)
      ?.focus();
  };

  const selectedIds = [...selected];

  return (
    <>
      <header class="nlf-header">
        <span>{t('appName')}</span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title={t('closePanel')}
            aria-label={t('closePanel')}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        )}
      </header>
      <div class="nlf-searchwrap">
        <input
          type="search"
          class="nlf-search"
          aria-label={t('searchLabel')}
          placeholder={t('searchPlaceholder')}
          value={query}
          onInput={(e) => {
            const nextQuery = e.currentTarget.value;
            setQuery(nextQuery);
            onFilterChange?.(view, nextQuery);
          }}
        />
      </div>
      <nav
        class="nlf-tabs"
        role="tablist"
        aria-label={t('tabsLabel')}
        onKeyDown={handleTabKeyDown}
      >
        <button {...tabA11y('folders')} type="button" class={tabClass('folders')} onClick={() => switchView({ kind: 'folders' })}>
          {t('tabFolders')}
        </button>
        <button {...tabA11y('all')} type="button" class={tabClass('all')} onClick={() => switchView({ kind: 'all' })}>
          {t('tabAll')}
        </button>
        <button {...tabA11y('pinned')} type="button" class={tabClass('pinned')} onClick={() => switchView({ kind: 'pinned' })}>
          {t('tabPinned')}
        </button>
        <button
          {...tabA11y('uncategorized')}
          type="button"
          class={tabClass('uncategorized')}
          onClick={() => switchView({ kind: 'uncategorized' })}
        >
          {t('tabUncategorized')}
        </button>
        <button {...tabA11y('missing')} type="button" class={tabClass('missing')} onClick={() => switchView({ kind: 'missing' })}>
          {t('tabMissing')}
        </button>
      </nav>
      {view.kind === 'folder' && !searching && (
        <div class="nlf-viewheader">
          <button type="button" onClick={() => switchView({ kind: 'folders' })}>
            {t('back')}
          </button>
          <span class="nlf-viewheader-name">{currentFolderName}</span>
        </div>
      )}
      <div id="nlf-panel-body" class="nlf-body" role="tabpanel">
        {showTree ? (
          <FolderTree
            storage={storage}
            data={data}
            onOpenFolder={(folderId) => switchView({ kind: 'folder', folderId })}
          />
        ) : (
          <div class="nlf-listview">
            <div class="nlf-listbar">
              {view.kind === 'missing' && !searching && (
                <button
                  type="button"
                  class="nlf-smallbutton nlf-danger-text"
                  onClick={() => setConfirmClearMissing(true)}
                >
                  {t('clearMissing')}
                </button>
              )}
              <button
                type="button"
                class="nlf-smallbutton"
                onClick={() => {
                  setBulkMode((v) => !v);
                  setSelected(new Set());
                  setConfirmBulkDelete(false);
                  setConfirmClearMissing(false);
                }}
              >
                {bulkMode ? t('done') : t('select')}
              </button>
            </div>
            {confirmClearMissing && (
              <div class="nlf-confirm" style={{ margin: '4px 8px' }}>
                <p>{t('confirmClearMissing')}</p>
                <div class="nlf-confirm-actions">
                  <button
                    type="button"
                    class="nlf-danger"
                    onClick={() => {
                      const missingIds = items
                        .filter((i) => !i.inDom)
                        .map((i) => i.id);
                      void storage.removeAssignments(missingIds).then((count) => {
                        notify(t('removedCount', { count }));
                        setConfirmClearMissing(false);
                      });
                    }}
                  >
                    {t('confirm')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearMissing(false)}
                  >
                    {t('cancel')}
                  </button>
                </div>
              </div>
            )}
            <NotebookList
              items={visibleItems}
              bulkMode={bulkMode}
              selected={selected}
              onToggleSelect={toggleSelect}
              onOpen={onOpenNotebook}
              emptyMessage={
                searching ? t('noResults', { query: query.trim() }) : t('noNotebooks')
              }
            />
          </div>
        )}
      </div>
      {bulkMode && !showTree && (
        <div class="nlf-bulkbar">
          <span class="nlf-selected-count">{t('selectedCount', { count: selected.size })}</span>
          <select
            class="nlf-select"
            aria-label={t('moveToFolder')}
            value=""
            onChange={(e) => {
              const value = e.currentTarget.value;
              e.currentTarget.value = '';
              if (!value || selected.size === 0) return;
              void storage.bulkAssign(selectedIds, value === '__null__' ? null : value);
            }}
          >
            <option value="">{t('moveToFolder')}</option>
            <option value="__null__">{t('uncategorized')}</option>
            {folderOptions.map(({ folder, depth }) => (
              <option key={folder.id} value={folder.id}>
                {'\u00A0'.repeat(depth * 2)}
                {folder.name}
              </option>
            ))}
          </select>
          <input
            class="nlf-taginput"
            aria-label={t('tagPlaceholder')}
            placeholder={t('tagPlaceholder')}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              const input = e.currentTarget;
              if (input.value.trim() && selected.size > 0) {
                void storage.bulkAddTag(selectedIds, input.value);
                input.value = '';
              }
            }}
          />
          <button
            type="button"
            class="nlf-smallbutton"
            disabled={selected.size === 0}
            onClick={() => void storage.bulkSetPinned(selectedIds, true)}
          >
            {t('pin')}
          </button>
          <button
            type="button"
            class="nlf-smallbutton"
            disabled={selected.size === 0}
            onClick={() => void storage.bulkSetPinned(selectedIds, false)}
          >
            {t('unpin')}
          </button>
          {onOpenNativeMenu && (
            <button
              type="button"
              class="nlf-smallbutton"
              disabled={selected.size !== 1}
              title={selected.size === 1 ? t('nativeMenu') : t('selectOneForMenu')}
              onClick={() => {
                if (selected.size !== 1) {
                  notify(t('selectOneForMenu'));
                  return;
                }
                const item = items.find((i) => i.id === selectedIds[0]);
                if (!item) return;
                const ok = onOpenNativeMenu(item);
                notify(ok ? t('nativeMenuOpened') : t('nativeMenuNotFound'));
              }}
            >
              {t('nativeMenu')}
            </button>
          )}
          {confirmBulkDelete ? (
            <>
              <button
                type="button"
                class="nlf-smallbutton nlf-danger-text"
                disabled={selected.size === 0}
                onClick={() => {
                  void storage.removeAssignments(selectedIds).then((count) => {
                    notify(t('removedCount', { count }));
                    setSelected(new Set());
                    setConfirmBulkDelete(false);
                  });
                }}
              >
                {t('confirm')}
              </button>
              <button
                type="button"
                class="nlf-smallbutton"
                onClick={() => setConfirmBulkDelete(false)}
              >
                {t('cancel')}
              </button>
            </>
          ) : (
            <button
              type="button"
              class="nlf-smallbutton nlf-danger-text"
              disabled={selected.size === 0}
              onClick={() => setConfirmBulkDelete(true)}
            >
              {t('delete')}
            </button>
          )}
        </div>
      )}
      <footer class="nlf-footer">
        <button type="button" class="nlf-smallbutton" onClick={() => setModal('backup')}>
          {t('backup')}
        </button>
        <button type="button" class="nlf-smallbutton" onClick={() => setModal('rules')}>
          {t('rules')}
        </button>
        <button type="button" class="nlf-smallbutton" onClick={() => setModal('appearance')}>
          {t('appearance')}
        </button>
        <button type="button" class="nlf-smallbutton" onClick={() => setModal('tags')}>
          {t('tags')}
        </button>
        <button type="button" class="nlf-smallbutton" onClick={() => setModal('diagnostics')}>
          {t('diagnostics')}
        </button>
      </footer>
      {modal === 'backup' && (
        <BackupModal
          data={data}
          storage={storage}
          onNotify={notify}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'rules' && (
        <RulesModal
          data={data}
          storage={storage}
          onNotify={notify}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'appearance' && (
        <AppearanceModal data={data} storage={storage} onClose={() => setModal(null)} />
      )}
      {modal === 'tags' && (
        <TagsModal
          data={data}
          storage={storage}
          onNotify={notify}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'diagnostics' && (
        <DiagnosticsDrawer
          data={data}
          presence={presence}
          onNotify={notify}
          onRefresh={onRefreshPresence}
          onClose={() => setModal(null)}
        />
      )}
      {toast && (
        <div class="nlf-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}
