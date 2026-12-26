import type { DetectedNotebook } from '../adapter/notebookDomAdapter';
import type { FolderNode, NotebookAssignment } from '../types/models';
import { t } from '../i18n';
import { uiBus } from './uiBus';
import { normalizeAppearance, resolveAppearance } from '../domain/appearance';
import type { AppearanceSettings } from '../domain/appearance';

const BADGE_CSS = `
:host {
  all: initial;
  --nlf-accent: #0b57d0;
  --nlf-accent-text-light: #0b57d0;
  --nlf-accent-text-dark: #8ab4f8;
  --nlf-accent-text: var(--nlf-accent-text-light);
  --nlf-badge-bg: #ffffff;
  --nlf-badge-fg: #5f6368;
  --nlf-badge-border: #dadce0;
  --nlf-badge-hover: #f1f3f4;
  --nlf-badge-font-size: 11px;
  --nlf-badge-padding: 2px 8px;
}
:host(.nlf-badge-dark) {
  --nlf-accent-text: var(--nlf-accent-text-dark);
  --nlf-badge-bg: #202124;
  --nlf-badge-fg: #9aa0a6;
  --nlf-badge-border: #5f6368;
  --nlf-badge-hover: #303134;
}
@media (prefers-color-scheme: dark) {
  :host(.nlf-badge-system) {
    --nlf-accent-text: var(--nlf-accent-text-dark);
    --nlf-badge-bg: #202124;
    --nlf-badge-fg: #9aa0a6;
    --nlf-badge-border: #5f6368;
    --nlf-badge-hover: #303134;
  }
}
button {
  display: inline-flex; align-items: center; gap: 4px;
  font-family: Roboto, Arial, sans-serif; font-size: var(--nlf-badge-font-size); line-height: 1.4;
  padding: var(--nlf-badge-padding); border-radius: 10px; cursor: pointer;
  border: 1px solid var(--nlf-badge-border); background: var(--nlf-badge-bg); color: var(--nlf-badge-fg);
  max-width: 160px;
}
button:hover { background: var(--nlf-badge-hover); color: var(--nlf-accent-text); border-color: var(--nlf-accent); }
button.assigned { color: var(--nlf-accent-text); border-color: var(--nlf-accent); }
button:focus-visible { outline: 2px solid var(--nlf-accent); outline-offset: 2px; }
span.label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
span.label svg { display: block; }
`;

const FOLDER_ICON =
  '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

interface BadgeEntry {
  host: HTMLSpanElement;
  anchor: HTMLAnchorElement;
  button: HTMLButtonElement;
  label: HTMLSpanElement;
}

/**
 * Injects a compact folder badge next to each detected notebook anchor.
 * Each badge gets its own Shadow root so NotebookLM styles cannot leak in and
 * badge styles cannot leak out. The badge is a sibling of the anchor (never a
 * child), so native click/navigation on the card keeps working untouched.
 */
export class NotebookBadgeManager {
  private readonly badges = new Map<string, BadgeEntry>();

  update(
    notebooks: DetectedNotebook[],
    folders: FolderNode[],
    assignments: Record<string, NotebookAssignment>,
    appearance?: AppearanceSettings,
  ): void {
    const seen = new Set<string>();
    for (const notebook of notebooks) {
      seen.add(notebook.id);
      let entry = this.badges.get(notebook.id);
      if (!entry || entry.anchor !== notebook.element || !entry.host.isConnected) {
        entry?.host.remove();
        entry = this.createBadge(notebook);
        this.badges.set(notebook.id, entry);
      }
      this.applyAppearance(entry.host, appearance);
      this.refreshLabel(entry, notebook, folders, assignments);
    }
    for (const [id, entry] of this.badges) {
      if (!seen.has(id)) {
        entry.host.remove();
        this.badges.delete(id);
      }
    }
  }

  private applyAppearance(host: HTMLSpanElement, raw?: AppearanceSettings): void {
    const appearance = normalizeAppearance(raw);
    host.classList.remove('nlf-badge-system', 'nlf-badge-light', 'nlf-badge-dark');
    host.classList.add(`nlf-badge-${appearance.theme}`);
    host.style.setProperty('--nlf-accent', appearance.accentColor);
    host.style.setProperty(
      '--nlf-accent-text-light',
      resolveAppearance(appearance, false).cssVars['--nlf-accent-text'],
    );
    host.style.setProperty(
      '--nlf-accent-text-dark',
      resolveAppearance(appearance, true).cssVars['--nlf-accent-text'],
    );
    host.style.setProperty(
      '--nlf-badge-font-size',
      appearance.density === 'compact' ? '10px' : '11px',
    );
    host.style.setProperty(
      '--nlf-badge-padding',
      appearance.density === 'compact' ? '1px 6px' : '2px 8px',
    );
  }

  private createBadge(notebook: DetectedNotebook): BadgeEntry {
    const host = document.createElement('span');
    host.style.display = 'inline-flex';
    host.style.marginLeft = '6px';
    host.style.verticalAlign = 'middle';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = BADGE_CSS;
    const button = document.createElement('button');
    button.type = 'button';
    const label = document.createElement('span');
    label.className = 'label';
    button.appendChild(label);
    button.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const rect = button.getBoundingClientRect();
      uiBus.requestPicker({
        notebook: { id: notebook.id, title: notebook.title, url: notebook.url },
        x: rect.left,
        y: rect.bottom + 6,
      });
    });
    shadow.appendChild(style);
    shadow.appendChild(button);
    notebook.element.insertAdjacentElement('afterend', host);
    return { host, anchor: notebook.element, button, label };
  }

  private refreshLabel(
    entry: BadgeEntry,
    notebook: DetectedNotebook,
    folders: FolderNode[],
    assignments: Record<string, NotebookAssignment>,
  ): void {
    const assignment = assignments[notebook.id];
    const folder = assignment?.folderId
      ? folders.find((f) => f.id === assignment.folderId)
      : undefined;
    if (folder) {
      entry.label.textContent = folder.name;
      entry.button.classList.add('assigned');
      entry.button.title = `${t('assignTitle')} ${folder.name}`;
      entry.button.setAttribute('aria-label', entry.button.title);
      entry.button.style.color = folder.color ?? '';
      entry.button.style.borderColor = folder.color ?? '';
    } else {
      entry.label.innerHTML = FOLDER_ICON;
      entry.button.classList.remove('assigned');
      entry.button.title = t('badgeAssign');
      entry.button.setAttribute('aria-label', entry.button.title);
      entry.button.style.color = '';
      entry.button.style.borderColor = '';
    }
  }
}
