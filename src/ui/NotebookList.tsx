import type { NotebookListItem } from './notebookListModel';
import { t } from '../i18n';

function PinIcon() {
  return (
    <svg
      class="nlf-pin-icon"
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2.5"
      stroke-linecap="round"
    >
      <circle cx="12" cy="8" r="4" fill="currentColor" stroke="none" />
      <path d="M12 12v9" />
    </svg>
  );
}

interface NotebookListProps {
  items: NotebookListItem[];
  bulkMode: boolean;
  selected: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  onOpen: (item: NotebookListItem) => void;
  emptyMessage: string;
}

/** Notebook rows for the list views (All / Pinned / Uncategorized / Missing /
 *  folder / search results). Click navigates; checkboxes appear in bulk mode. */
export function NotebookList({
  items,
  bulkMode,
  selected,
  onToggleSelect,
  onOpen,
  emptyMessage,
}: NotebookListProps) {
  if (items.length === 0) {
    return <p class="nlf-empty">{emptyMessage}</p>;
  }
  return (
    <div class="nlf-list">
      {items.map((item) => (
        <div key={item.id} class="nlf-item">
          {bulkMode && (
            <input
              type="checkbox"
              class="nlf-checkbox"
              aria-label={t('selectNotebook', { title: item.title || t('untitled') })}
              checked={selected.has(item.id)}
              onChange={() => onToggleSelect(item.id)}
            />
          )}
          <button
            type="button"
            class="nlf-item-main"
            onClick={() => onOpen(item)}
            title={item.url}
          >
            <span class="nlf-item-title">{item.title || t('untitled')}</span>
            <span class="nlf-item-meta">
              {item.pinned && <PinIcon />}
              <span class="nlf-item-folder">{item.folderName ?? t('uncategorized')}</span>
              {!item.inDom && <span class="nlf-missing-badge">{t('missingBadge')}</span>}
              {item.tags.length > 0 && (
                <span class="nlf-item-tags">{item.tags.join(', ')}</span>
              )}
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}
