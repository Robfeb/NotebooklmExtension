// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { findNotebookCard, findNotebookListContainer } from '../src/adapter/cardLocator';
import type { DetectedNotebook } from '../src/adapter/notebookDomAdapter';
import { PageCardFilter } from '../src/ui/PageCardFilter';
import { PageFilterBarHost } from '../src/ui/PageFilterBarHost';
import { PageFilterBar } from '../src/ui/PageFilterBar';
import { DEFAULT_APPEARANCE } from '../src/domain/appearance';
import { setLocale } from '../src/i18n';
import type { FolderNode } from '../src/types/models';
import type { NotebookListItem } from '../src/ui/notebookListModel';

function makeDetected(id: string, title: string, anchor: HTMLAnchorElement): DetectedNotebook {
  return {
    id,
    title,
    url: anchor.href,
    element: anchor,
  };
}

function buildGridFixture(): {
  main: HTMLElement;
  grid: HTMLElement;
  cards: HTMLElement[];
  notebooks: DetectedNotebook[];
} {
  const main = document.createElement('main');
  const grid = document.createElement('div');
  grid.className = 'grid';

  const makeCard = (id: string, title: string) => {
    const card = document.createElement('div');
    const inner = document.createElement('div');
    const anchor = document.createElement('a');
    anchor.href = `https://notebooklm.google.com/notebook/${id}`;
    anchor.textContent = title;
    const menuBtn = document.createElement('button');
    menuBtn.textContent = '...';
    inner.appendChild(anchor);
    card.appendChild(inner);
    card.appendChild(menuBtn);
    grid.appendChild(card);
    return { card, notebook: makeDetected(id, title, anchor) };
  };

  const a = makeCard('nb-one', 'Alpha');
  const b = makeCard('nb-two', 'Beta');
  const c = makeCard('nb-three', 'Gamma');
  main.appendChild(grid);
  document.body.appendChild(main);

  return {
    main,
    grid,
    cards: [a.card, b.card, c.card],
    notebooks: [a.notebook, b.notebook, c.notebook],
  };
}

describe('cardLocator', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('finds the enclosing card without crossing into a multi-card grid', () => {
    const { cards, notebooks } = buildGridFixture();
    expect(findNotebookCard(notebooks[0].element)).toBe(cards[0]);
    expect(findNotebookCard(notebooks[1].element)).toBe(cards[1]);
    expect(findNotebookCard(notebooks[2].element)).toBe(cards[2]);
  });

  it('stops at semantic card elements and never climbs into structural containers', () => {
    const main = document.createElement('main');
    const ul = document.createElement('ul');
    const li = document.createElement('li');
    const wrap = document.createElement('div');
    const anchor = document.createElement('a');
    anchor.href = 'https://notebooklm.google.com/notebook/solo1';
    anchor.textContent = 'Solo';
    wrap.appendChild(anchor);
    li.appendChild(wrap);
    ul.appendChild(li);
    main.appendChild(ul);
    document.body.appendChild(main);

    expect(findNotebookCard(anchor)).toBe(li);
  });

  it('returns the anchor itself when anchors are direct children of the grid', () => {
    const grid = document.createElement('div');
    const a1 = document.createElement('a');
    a1.href = 'https://notebooklm.google.com/notebook/dir1';
    const a2 = document.createElement('a');
    a2.href = 'https://notebooklm.google.com/notebook/dir2';
    grid.appendChild(a1);
    grid.appendChild(a2);
    document.body.appendChild(grid);

    expect(findNotebookCard(a1)).toBe(a1);
    expect(findNotebookCard(a2)).toBe(a2);
  });

  it('computes the lowest common list container and avoids document.body', () => {
    const { grid, cards } = buildGridFixture();
    expect(findNotebookListContainer(cards)).toBe(grid);

    document.body.innerHTML = '';
    const d1 = document.createElement('div');
    const d2 = document.createElement('div');
    document.body.appendChild(d1);
    document.body.appendChild(d2);
    expect(findNotebookListContainer([d1, d2])).toBeNull();
  });
});

describe('PageCardFilter', () => {
  let filter: PageCardFilter;

  beforeEach(() => {
    filter = new PageCardFilter();
  });

  afterEach(() => {
    filter.destroy();
    document.body.innerHTML = '';
  });

  it('hides non-matching cards reversibly and updates on filter change', () => {
    const { cards, notebooks } = buildGridFixture();

    const first = filter.apply(notebooks, new Set(['nb-one']));
    expect(first).toEqual({ total: 3, matched: 1, hidden: 2, unresolved: 0 });
    expect(cards[0].hasAttribute('data-nlf-hidden')).toBe(false);
    expect(cards[1].getAttribute('data-nlf-hidden')).toBe('true');
    expect(cards[2].getAttribute('data-nlf-hidden')).toBe('true');
    expect(document.getElementById('nlf-card-filter-style')).not.toBeNull();

    const second = filter.apply(notebooks, new Set(['nb-two', 'nb-three']));
    expect(second).toEqual({ total: 3, matched: 2, hidden: 1, unresolved: 0 });
    expect(cards[0].getAttribute('data-nlf-hidden')).toBe('true');
    expect(cards[1].hasAttribute('data-nlf-hidden')).toBe(false);
    expect(cards[2].hasAttribute('data-nlf-hidden')).toBe(false);

    const cleared = filter.apply(notebooks, null);
    expect(cleared).toEqual({ total: 3, matched: 3, hidden: 0, unresolved: 0 });
    expect(cards.every((c) => !c.hasAttribute('data-nlf-hidden'))).toBe(true);

    filter.destroy();
    expect(document.getElementById('nlf-card-filter-style')).toBeNull();
  });
});

describe('PageFilterBarHost', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('inserts the Shadow bar inline before the notebook grid, never inside it', () => {
    const { main, grid, cards } = buildGridFixture();
    const host = new PageFilterBarHost();
    const result = host.ensure(cards);

    expect(result.placement).toBe('inline');
    expect(main.firstElementChild?.id).toBe('nlf-page-filter-bar');
    expect(main.firstElementChild?.nextElementSibling).toBe(grid);
    expect(grid.contains(main.firstElementChild)).toBe(false);

    host.remove();
    expect(document.getElementById('nlf-page-filter-bar')).toBeNull();
  });

  it('falls back to floating placement when no safe container is found', () => {
    const host = new PageFilterBarHost();
    const result = host.ensure([]);
    expect(result.placement).toBe('floating');
    host.remove();
  });
});

describe('PageFilterBar', () => {
  let mount: HTMLDivElement;

  const folders: FolderNode[] = [
    { id: 'f1', name: 'Work', parentId: null, order: 0, color: '#0b57d0' },
    { id: 'f2', name: 'Sub', parentId: 'f1', order: 0 },
    { id: 'f3', name: 'Other', parentId: null, order: 1 },
  ];

  const items: NotebookListItem[] = [
    {
      id: 'n1',
      title: 'Alpha',
      url: 'https://notebooklm.google.com/notebook/n1',
      folderId: 'f1',
      folderName: 'Work',
      pinned: true,
      tags: [],
      inDom: true,
    },
    {
      id: 'n2',
      title: 'Beta',
      url: 'https://notebooklm.google.com/notebook/n2',
      folderId: 'f2',
      folderName: 'Sub',
      pinned: false,
      tags: [],
      inDom: true,
    },
    {
      id: 'n3',
      title: 'Gamma',
      url: 'https://notebooklm.google.com/notebook/n3',
      folderId: null,
      folderName: null,
      pinned: false,
      tags: [],
      inDom: true,
    },
  ];

  beforeEach(() => {
    setLocale('en');
    mount = document.createElement('div');
    document.body.appendChild(mount);
  });

  afterEach(() => {
    render(null, mount);
    document.body.innerHTML = '';
  });

  it('renders folder chips with live counts and handles selection, subfolders and empty state', async () => {
    const onSelectView = vi.fn();
    const onQueryChange = vi.fn();
    const onToggleFilter = vi.fn();
    const onHideBar = vi.fn();

    await act(() => {
      render(
        h(PageFilterBar, {
          appearance: DEFAULT_APPEARANCE,
          folders,
          detectedItems: items,
          view: { kind: 'all' },
          query: '',
          filterEnabled: true,
          shownCount: 3,
          onSelectView,
          onQueryChange,
          onToggleFilter,
          onHideBar,
        }),
        mount,
      );
    });

    const buttons = [...mount.querySelectorAll('button')];
    const workBtn = buttons.find((b) => b.textContent?.includes('Work'));
    expect(workBtn?.textContent).toContain('2'); // n1 + descendant n2
    await act(() => {
      workBtn?.click();
    });
    expect(onSelectView).toHaveBeenCalledWith({ kind: 'folder', folderId: 'f1' });

    await act(() => {
      render(
        h(PageFilterBar, {
          appearance: DEFAULT_APPEARANCE,
          folders,
          detectedItems: items,
          view: { kind: 'folder', folderId: 'f1' },
          query: '',
          filterEnabled: true,
          shownCount: 0,
          onSelectView,
          onQueryChange,
          onToggleFilter,
          onHideBar,
        }),
        mount,
      );
    });

    expect(mount.textContent).toContain('Sub');
    expect(mount.textContent).toContain('No visible notebooks match this filter.');

    const showAllBtn = [...mount.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Show all'),
    );
    await act(() => {
      showAllBtn?.click();
    });
    expect(onSelectView).toHaveBeenLastCalledWith({ kind: 'all' });
    expect(onQueryChange).toHaveBeenLastCalledWith('');

    const toggleBtn = mount.querySelector<HTMLButtonElement>(
      'button[aria-label="Filtering page cards (click to pause)"]',
    );
    const hideBtn = mount.querySelector<HTMLButtonElement>(
      'button[aria-label="Hide filter bar (re-enable in Appearance)"]',
    );
    await act(() => {
      toggleBtn?.click();
      hideBtn?.click();
    });
    expect(onToggleFilter).toHaveBeenCalledTimes(1);
    expect(onHideBar).toHaveBeenCalledTimes(1);
  });
});
