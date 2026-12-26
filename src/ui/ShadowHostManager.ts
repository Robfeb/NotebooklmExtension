import { APP_CSS, RESET_CSS } from './styles';

const HOST_ID = 'notebooklm-folders-extension';
const MOUNT_ID = 'nlf-app';

/**
 * Owns the Shadow DOM host that carries the whole extension UI. NotebookLM is
 * an SPA that can unmount foreign nodes on navigation, so callers re-check
 * isConnected() on every reconciliation and call ensure() again to re-attach.
 */
export class ShadowHostManager {
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;

  ensure(): { shadow: ShadowRoot; mountPoint: HTMLElement } {
    if (this.host?.isConnected && this.shadow) {
      return { shadow: this.shadow, mountPoint: this.mustMountPoint(this.shadow) };
    }
    const host = document.createElement('div');
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = RESET_CSS + APP_CSS;
    shadow.appendChild(style);
    const mountPoint = document.createElement('div');
    mountPoint.id = MOUNT_ID;
    shadow.appendChild(mountPoint);
    (document.body ?? document.documentElement).appendChild(host);
    this.host = host;
    this.shadow = shadow;
    return { shadow, mountPoint };
  }

  isConnected(): boolean {
    return Boolean(this.host?.isConnected);
  }

  private mustMountPoint(shadow: ShadowRoot): HTMLElement {
    const el = shadow.getElementById(MOUNT_ID);
    if (!el) throw new Error('[NotebookLM Folders] mount point missing');
    return el;
  }
}
