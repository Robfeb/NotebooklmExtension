import { beforeEach, describe, expect, it } from 'vitest';
import { h } from 'preact';
import renderToString from 'preact-render-to-string';
import { NotebookList } from '../src/ui/NotebookList';
import type { NotebookListItem } from '../src/ui/notebookListModel';
import { AppearanceRoot } from '../src/ui/AppearanceRoot';
import { AppearanceModal } from '../src/ui/AppearanceModal';
import { RulesModal } from '../src/ui/RulesModal';
import { TagsModal } from '../src/ui/TagsModal';
import { DEFAULT_APPEARANCE } from '../src/domain/appearance';
import { emptyStorageData } from '../src/types/models';
import type { StorageService } from '../src/storage/storageService';
import { setLocale } from '../src/i18n';

const storage = {} as StorageService;
const noop = (): void => undefined;

beforeEach(() => setLocale('en'));

describe('UI component rendering', () => {
  it('renders notebook selection labels, tags and missing status', () => {
    const item: NotebookListItem = {
      id: 'n1',
      title: 'Alpha',
      url: 'https://notebook.google.com/notebook/n1',
      folderId: null,
      folderName: null,
      pinned: false,
      tags: ['work'],
      inDom: false,
    };
    const html = renderToString(
      h(NotebookList, {
        items: [item],
        bulkMode: true,
        selected: new Set(['n1']),
        onToggleSelect: noop,
        onOpen: noop,
        emptyMessage: 'Empty',
      }),
    );
    expect(html).toContain('aria-label="Select Alpha"');
    expect(html).toContain('work');
    expect(html).toContain('missing');
    expect(html).toContain('type="checkbox"');
  });

  it('applies theme, density and panel-side classes at the appearance root', () => {
    const html = renderToString(
      h(
        AppearanceRoot,
        {
          appearance: {
            ...DEFAULT_APPEARANCE,
            theme: 'dark',
            density: 'compact',
            panelSide: 'left',
          },
        },
        h('span', null, 'Content'),
      ),
    );
    expect(html).toContain('nlf-theme-dark');
    expect(html).toContain('nlf-density-compact');
    expect(html).toContain('nlf-panel-left');
    expect(html).toContain('color-scheme:dark');
    expect(html).toContain('Content');
  });

  it('renders accessible appearance controls and current values', () => {
    const data = {
      ...emptyStorageData(),
      appearance: {
        ...DEFAULT_APPEARANCE,
        theme: 'dark' as const,
        density: 'compact' as const,
        panelSide: 'left' as const,
      },
    };
    const html = renderToString(
      h(AppearanceModal, { data, storage, onClose: noop }),
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Custom color');
    expect(html).toContain('Reset defaults');
    expect(html).toContain('Brave controls the native side panel');
  });

  it('renders the rule dry-run trigger without applying changes', () => {
    const data = emptyStorageData();
    const html = renderToString(
      h(RulesModal, { data, storage, onNotify: noop, onClose: noop }),
    );
    expect(html).toContain('Auto-categorization rules');
    expect(html).toContain('Preview');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('Dry-run:');
  });

  it('renders tag usage and management actions', () => {
    const data = emptyStorageData();
    data.assignments.n1 = {
      notebookId: 'n1',
      lastKnownTitle: 'One',
      lastKnownUrl: 'u1',
      folderId: null,
      tags: ['work'],
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    data.rules = [
      {
        id: 'r1',
        pattern: 'one',
        mode: 'contains',
        targetFolderId: 'f1',
        tagsToAdd: ['work'],
        enabled: true,
      },
    ];
    const html = renderToString(
      h(TagsModal, { data, storage, onNotify: noop, onClose: noop }),
    );
    expect(html).toContain('Tag management');
    expect(html).toContain('1 notebooks · 1 rules');
    expect(html).toContain('Rename tag');
    expect(html).toContain('Delete tag');
  });
});
