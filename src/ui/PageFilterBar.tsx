import { Fragment } from 'preact';
import type { FolderNode } from '../types/models';
import type { AppearanceSettings } from '../domain/appearance';
import { getChildren, getDescendantIds } from '../domain/folderTree';
import type { NotebookListItem } from './notebookListModel';
import { AppearanceRoot } from './AppearanceRoot';
import { t } from '../i18n';

export type PageFilterView =
  | { kind: 'all' }
  | { kind: 'pinned' }
  | { kind: 'uncategorized' }
  | { kind: 'folder'; folderId: string };

export interface PageFilterBarProps {
  appearance: AppearanceSettings;
  folders: FolderNode[];
  detectedItems: NotebookListItem[];
  view: PageFilterView;
  query: string;
  filterEnabled: boolean;
  shownCount: number;
  onSelectView: (view: PageFilterView) => void;
  onQueryChange: (query: string) => void;
  onToggleFilter: () => void;
  onHideBar: () => void;
}

function getFolderPath(folders: FolderNode[], folderId: string): FolderNode[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: FolderNode[] = [];
  const seen = new Set<string>();
  let current = byId.get(folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return path;
}

function countForFolder(
  folders: FolderNode[],
  detectedItems: NotebookListItem[],
  folderId: string,
): number {
  const ids = getDescendantIds(folders, folderId);
  ids.add(folderId);
  return detectedItems.filter((item) => item.folderId !== null && ids.has(item.folderId)).length;
}

/**
 * Compact Shadow-DOM filter bar rendered above NotebookLM's notebook list.
 * Displays folder chips (with color + live DOM counts), quick views, optional
 * inline search and a pause/resume toggle for hiding cards outside the filter.
 */
export function PageFilterBar({
  appearance,
  folders,
  detectedItems,
  view,
  query,
  filterEnabled,
  shownCount,
  onSelectView,
  onQueryChange,
  onToggleFilter,
  onHideBar,
}: PageFilterBarProps) {
  const searching = query.trim().length > 0;
  const filterActive = view.kind !== 'all' || searching;
  const rootFolders = getChildren(folders, null);
  const pinnedCount = detectedItems.filter((item) => item.pinned).length;
  const uncatCount = detectedItems.filter((item) => item.folderId === null).length;

  const folderPath = view.kind === 'folder' ? getFolderPath(folders, view.folderId) : [];
  const childFolders = view.kind === 'folder' ? getChildren(folders, view.folderId) : [];
  const activeRootId = folderPath[0]?.id ?? null;

  const resetAll = (): void => {
    onSelectView({ kind: 'all' });
    onQueryChange('');
  };

  return (
    <AppearanceRoot appearance={appearance}>
      <div
        class="nlf-bar-root"
        data-density={appearance.density}
        role="region"
        aria-label={t('pageFilterBarAria')}
      >
        <div class="nlf-bar-row">
          <div class="nlf-bar-chips">
            <button
              type="button"
              class={`nlf-chip${view.kind === 'all' && !searching ? ' active' : ''}`}
              aria-pressed={view.kind === 'all' && !searching}
              onClick={() => onSelectView({ kind: 'all' })}
            >
              <span class="nlf-chip-label">{t('tabAll')}</span>
              <span class="nlf-chip-count">{detectedItems.length}</span>
            </button>
            <button
              type="button"
              class={`nlf-chip${view.kind === 'pinned' && !searching ? ' active' : ''}`}
              aria-pressed={view.kind === 'pinned' && !searching}
              onClick={() => onSelectView({ kind: 'pinned' })}
            >
              <span class="nlf-chip-label">{t('tabPinned')}</span>
              <span class="nlf-chip-count">{pinnedCount}</span>
            </button>
            <button
              type="button"
              class={`nlf-chip${view.kind === 'uncategorized' && !searching ? ' active' : ''}`}
              aria-pressed={view.kind === 'uncategorized' && !searching}
              onClick={() => onSelectView({ kind: 'uncategorized' })}
            >
              <span class="nlf-chip-label">{t('tabUncategorized')}</span>
              <span class="nlf-chip-count">{uncatCount}</span>
            </button>
            {rootFolders.map((folder) => {
              const count = countForFolder(folders, detectedItems, folder.id);
              const active = !searching && (activeRootId === folder.id);
              return (
                <button
                  key={folder.id}
                  type="button"
                  class={`nlf-chip${active ? ' active' : ''}`}
                  aria-pressed={active}
                  title={folder.name}
                  onClick={() => onSelectView({ kind: 'folder', folderId: folder.id })}
                >
                  {folder.color && (
                    <span
                      class="nlf-chip-dot"
                      style={{ background: active ? 'currentColor' : folder.color }}
                      aria-hidden="true"
                    />
                  )}
                  <span class="nlf-chip-label">{folder.name}</span>
                  <span class="nlf-chip-count">{count}</span>
                </button>
              );
            })}
          </div>
          <div class="nlf-bar-controls">
            {filterActive && filterEnabled && (
              <span class="nlf-bar-meta">
                {t('pageFilterVisibleCount', { shown: shownCount, total: detectedItems.length })}
              </span>
            )}
            <input
              type="search"
              class="nlf-bar-search"
              aria-label={t('searchLabel')}
              placeholder={t('pageFilterSearchPlaceholder')}
              value={query}
              onInput={(e) => onQueryChange(e.currentTarget.value)}
            />
            {filterActive && (
              <button
                type="button"
                class="nlf-bar-iconbtn"
                title={t('pageFilterClearSearch')}
                aria-label={t('pageFilterClearSearch')}
                onClick={resetAll}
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
            <button
              type="button"
              class={`nlf-bar-iconbtn${filterEnabled ? ' active' : ''}`}
              aria-pressed={filterEnabled}
              title={filterEnabled ? t('pageFilterToggleOn') : t('pageFilterToggleOff')}
              aria-label={filterEnabled ? t('pageFilterToggleOn') : t('pageFilterToggleOff')}
              onClick={onToggleFilter}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                {filterEnabled ? (
                  <>
                    <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" />
                  </>
                ) : (
                  <>
                    <path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3z" opacity="0.45" />
                    <path d="M3 3l18 18" />
                  </>
                )}
              </svg>
            </button>
            <button
              type="button"
              class="nlf-bar-iconbtn"
              title={t('pageFilterHideBar')}
              aria-label={t('pageFilterHideBar')}
              onClick={onHideBar}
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
                <path d="M5 12h14" />
              </svg>
            </button>
          </div>
        </div>
        {view.kind === 'folder' && !searching && (folderPath.length > 1 || childFolders.length > 0) && (
          <div class="nlf-bar-subrow">
            {folderPath.length > 1 && (
              <>
                <button
                  type="button"
                  class="nlf-chip"
                  onClick={() => onSelectView({ kind: 'all' })}
                >
                  {t('pageFilterRoot')}
                </button>
                {folderPath.map((node, idx) => {
                  const isCurrent = idx === folderPath.length - 1;
                  return (
                    <Fragment key={node.id}>
                      <span class="nlf-bar-crumb-sep" aria-hidden="true">/</span>
                      <button
                        type="button"
                        class={`nlf-chip${isCurrent ? ' active' : ''}`}
                        aria-pressed={isCurrent}
                        onClick={() => onSelectView({ kind: 'folder', folderId: node.id })}
                      >
                        <span class="nlf-chip-label">{node.name}</span>
                      </button>
                    </Fragment>
                  );
                })}
              </>
            )}
            {childFolders.map((child) => (
              <button
                key={child.id}
                type="button"
                class="nlf-chip"
                title={child.name}
                onClick={() => onSelectView({ kind: 'folder', folderId: child.id })}
              >
                {child.color && (
                  <span
                    class="nlf-chip-dot"
                    style={{ background: child.color }}
                    aria-hidden="true"
                  />
                )}
                <span class="nlf-chip-label">{child.name}</span>
                <span class="nlf-chip-count">
                  {countForFolder(folders, detectedItems, child.id)}
                </span>
              </button>
            ))}
          </div>
        )}
        {filterActive && filterEnabled && shownCount === 0 && (
          <div class="nlf-bar-empty">
            <span>{t('pageFilterEmpty')}</span>
            <button type="button" class="nlf-chip" onClick={resetAll}>
              {t('pageFilterShowAll')}
            </button>
          </div>
        )}
      </div>
    </AppearanceRoot>
  );
}
