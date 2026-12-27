import { h, render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { StorageService } from '../storage/storageService';
import type { StorageData } from '../types/models';
import type { PresenceData } from '../storage/presenceService';
import type { DetectedNotebook } from '../adapter/notebookDomAdapter';
import type { NotebookRef } from '../adapter/notebookId';
import { isSafeNotebookUrl } from '../adapter/notebookId';
import { findNotebookCard } from '../adapter/cardLocator';
import type { NotebookBadgeManager } from './NotebookBadges';
import { uiBus } from './uiBus';
import type { PickerRequest } from './uiBus';
import { openNativeMenuForAnchor } from '../adapter/nativeMenu';
import { PanelApp } from './PanelApp';
import { FolderPicker } from './FolderPicker';
import { buildNotebookList, selectItems } from './notebookListModel';
import type { NotebookListItem, ViewState } from './notebookListModel';
import { PageCardFilter } from './PageCardFilter';
import { PageFilterBarHost } from './PageFilterBarHost';
import { PageFilterBar } from './PageFilterBar';
import type { PageFilterView } from './PageFilterBar';
import { t } from '../i18n';
import { AppearanceRoot } from './AppearanceRoot';

export interface AppProps {
  storage: StorageService;
  notebooks: DetectedNotebook[];
  badges: NotebookBadgeManager;
  presence: PresenceData;
  onRefreshPresence: () => void;
}

/**
 * Injected-rail host: floating button + panel chrome + per-card badges +
 * the badge-triggered assignment picker + optional in-page folder filter bar.
 * Everything else lives in PanelApp, which is shared with the native side panel.
 */
export function App({ storage, notebooks, badges, presence, onRefreshPresence }: AppProps) {
  const [open, setOpen] = useState(true);
  const [picker, setPicker] = useState<PickerRequest | null>(null);
  const [data, setData] = useState<StorageData>(() => storage.getState());
  const [pageView, setPageView] = useState<PageFilterView>({ kind: 'all' });
  const [pageQuery, setPageQuery] = useState('');
  const [filterEnabled, setFilterEnabled] = useState(true);
  const cardFilterRef = useRef<PageCardFilter | null>(null);
  const barHostRef = useRef<PageFilterBarHost | null>(null);
  const barMountRef = useRef<HTMLElement | null>(null);

  useEffect(() => storage.subscribe(setData), [storage]);
  useEffect(() => uiBus.onPicker(setPicker), []);

  // Reset folder filter if the selected folder was deleted.
  useEffect(() => {
    if (
      pageView.kind === 'folder' &&
      !data.folders.some((folder) => folder.id === pageView.folderId)
    ) {
      setPageView({ kind: 'all' });
    }
  }, [data.folders, pageView]);

  // Clean up injected DOM nodes/styles if the rail unmounts.
  useEffect(() => {
    return () => {
      if (barMountRef.current) {
        render(null, barMountRef.current);
        barMountRef.current = null;
      }
      barHostRef.current?.remove();
      cardFilterRef.current?.destroy();
    };
  }, []);

  // Badges live in the page DOM (one Shadow root per card); keep them in sync
  // with both the detected notebooks and the persisted assignments.
  useEffect(() => {
    badges.update(notebooks, data.folders, data.assignments, data.appearance);
  }, [notebooks, data, badges]);

  const refs: NotebookRef[] = useMemo(
    () => notebooks.map(({ id, title, url }) => ({ id, title, url })),
    [notebooks],
  );

  const detectedItems = useMemo(
    () => buildNotebookList(data.assignments, data.folders, refs).filter((item) => item.inDom),
    [data.assignments, data.folders, refs],
  );

  const effectivePageView: PageFilterView =
    pageView.kind === 'folder' && !data.folders.some((f) => f.id === pageView.folderId)
      ? { kind: 'all' }
      : pageView;

  const filterActive = effectivePageView.kind !== 'all' || pageQuery.trim().length > 0;
  const barVisible = data.appearance.pageFilterBar && notebooks.length > 0;

  // Apply reversible card filtering + render the in-page folder filter bar.
  useEffect(() => {
    if (!cardFilterRef.current) cardFilterRef.current = new PageCardFilter();
    if (!barHostRef.current) barHostRef.current = new PageFilterBarHost();
    const cardFilter = cardFilterRef.current;
    const barHost = barHostRef.current;

    if (!barVisible) {
      if (barMountRef.current) {
        render(null, barMountRef.current);
        barMountRef.current = null;
      }
      barHost.remove();
      cardFilter.clear();
      return;
    }

    const matchingItems = selectItems(detectedItems, effectivePageView, pageQuery, data.folders);
    const allowedIds =
      filterEnabled && filterActive ? new Set(matchingItems.map((item) => item.id)) : null;
    const stats = cardFilter.apply(notebooks, allowedIds);

    const cards = notebooks
      .map((nb) => findNotebookCard(nb.element))
      .filter((el): el is HTMLElement => el !== null);
    const { mountPoint } = barHost.ensure(cards);
    barMountRef.current = mountPoint;

    render(
      h(PageFilterBar, {
        appearance: data.appearance,
        folders: data.folders,
        detectedItems,
        view: effectivePageView,
        query: pageQuery,
        filterEnabled,
        shownCount: stats.matched,
        onSelectView: setPageView,
        onQueryChange: setPageQuery,
        onToggleFilter: () => setFilterEnabled((v) => !v),
        onHideBar: () => void storage.setAppearance({ pageFilterBar: false }),
      }),
      mountPoint,
    );
  }, [
    barVisible,
    data.appearance,
    data.folders,
    detectedItems,
    effectivePageView,
    filterActive,
    filterEnabled,
    notebooks,
    pageQuery,
    storage,
  ]);

  const handlePanelFilterChange = (nextView: ViewState, nextQuery: string): void => {
    setPageQuery(nextQuery);
    if (
      nextView.kind === 'all' ||
      nextView.kind === 'pinned' ||
      nextView.kind === 'uncategorized' ||
      nextView.kind === 'folder'
    ) {
      setPageView(nextView);
    }
  };

  const openNotebook = (item: NotebookListItem): void => {
    const detected = notebooks.find((n) => n.id === item.id);
    if (detected?.element.isConnected) detected.element.click();
    else if (isSafeNotebookUrl(item.url)) window.location.href = item.url;
  };

  /** Opens the notebook's native "..." menu in the page so the user completes
   *  any destructive action (e.g. Delete) with NotebookLM's own confirmation.
   *  The extension never automates the deletion itself. */
  const openNativeMenu = (item: NotebookListItem): boolean => {
    const detected = notebooks.find((n) => n.id === item.id);
    if (!detected?.element.isConnected) return false;
    const opened = openNativeMenuForAnchor(detected.element);
    if (opened) setOpen(false); // get out of the way of the native menu
    return opened;
  };

  return (
    <AppearanceRoot appearance={data.appearance} className="nlf-rail">
      <button
        type="button"
        class="nlf-fab"
        onClick={() => setOpen((v) => !v)}
        title={open ? t('closePanel') : t('openPanel')}
        aria-label={open ? t('closePanel') : t('openPanel')}
        aria-expanded={open}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        </svg>
      </button>
      {open && (
        <aside class="nlf-panel" aria-label={t('appName')}>
          <PanelApp
            storage={storage}
            notebooks={refs}
            presence={presence}
            onRefreshPresence={onRefreshPresence}
            onOpenNotebook={openNotebook}
            onOpenNativeMenu={openNativeMenu}
            onClose={() => setOpen(false)}
            onFilterChange={handlePanelFilterChange}
          />
        </aside>
      )}
      {picker && (
        <FolderPicker
          request={picker}
          data={data}
          onAssign={(folderId) => {
            void storage.assignNotebook({
              notebookId: picker.notebook.id,
              title: picker.notebook.title,
              url: picker.notebook.url,
              folderId,
            });
            setPicker(null);
          }}
          onTogglePin={() => {
            const current = data.assignments[picker.notebook.id]?.pinned ?? false;
            void storage.setPinned(picker.notebook.id, !current);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </AppearanceRoot>
  );
}
