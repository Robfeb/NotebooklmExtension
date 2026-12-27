# Rob NotebookLM

[Español](#español) · [English](#english)

---

## Español

Extensión de Chromium (Manifest V3) para **Brave** y **Chrome** que añade carpetas anidadas, filtros en la página, búsqueda, reglas automáticas, backups locales y side panel nativo sobre NotebookLM (`notebooklm.google.com` y `notebook.google.com`).

100% local: sin backend, sin analítica y sin CDNs de terceros. Permisos mínimos: `storage` y `sidePanel`, limitados a esos dos dominios.

> Extensión comunitaria no oficial, sin afiliación con Google ni NotebookLM.

### Características

- **Carpetas anidadas y colores:** crea, renombra, reordena, colorea (8 colores), colapsa y elimina carpetas con reasignación segura. Arrastra y suelta para anidar.
- **Barra de carpetas y filtros en la página:** chips compactos encima del listado nativo (`Todos`, `Fijados`, `Sin cat.`, carpetas y subcarpetas con contadores en vivo), buscador y ocultado reversible de tarjetas. Puede pausarse u ocultarse en cualquier momento (reactivable en **Apariencia**).
- **Rail flotante y side panel nativo:** misma interfaz disponible en el panel lateral inyectado y en el side panel del navegador, sincronizados en vivo por pestaña.
- **Badges por notebook:** selector rápido de carpeta y fijado junto a cada cuaderno en la página.
- **Vistas, búsqueda y acciones en lote:** vistas virtuales (`Todos`, `Fijados`, `Sin cat.`, `Ausentes`, por carpeta), búsqueda instantánea por título/carpeta/etiqueta y selección múltiple (mover, etiquetar, fijar o limpiar ausentes).
- **Menú nativo seguro:** con un único cuaderno seleccionado en el rail, abre el menú `"..."` nativo de NotebookLM para confirmar acciones como Eliminar desde la propia página (nunca automatiza el borrado).
- **Reglas de autocategorización con vista previa:** reglas por subcadena o regex que solo actúan sobre cuadernos sin carpeta, con simulación previa (*dry-run*) sin guardar cambios.
- **Gestión de etiquetas:** renombra o elimina etiquetas en todos los notebooks y reglas a la vez.
- **Backups JSON locales:** exportación e importación validada en modo **Combinar** (con opción de resolver conflictos manualmente) o **Reemplazar**.
- **Apariencia y accesibilidad:** color de acento, tema claro/oscuro/sistema, densidad cómoda/compacta, lado del rail flotante y navegación completa por teclado.
- **Diagnóstico y cuota:** estado del detector, uso de `chrome.storage.local` (límite de 10 MB) y snapshot de debug con opción de ocultar títulos y URLs.
- **Idiomas:** español e inglés.

### Instalación (Brave / Chrome)

**Desde GitHub Releases (recomendado):**
1. Descarga `rob-notebooklm-v0.4.0.zip` desde la sección **Releases** y descomprímelo.
2. Abre `brave://extensions` (o `chrome://extensions`).
3. Activa **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y selecciona la carpeta descomprimida.
5. Abre o recarga `https://notebooklm.google.com` o `https://notebook.google.com`.

**Desde el código fuente:**
- Requisitos: Node.js 20+ y Brave/Chromium 116+.
```bash
npm install
npm run build   # genera la extensión en dist/
npm test        # ejecuta 165 tests con Vitest
```
Después carga la carpeta `dist/` con los pasos 2–5. Tras actualizar el código, vuelve a ejecutar `npm run build`, recarga la extensión en `brave://extensions` y recarga la pestaña.

### Uso

- **Barra en la página:** pulsa un chip para filtrar las tarjetas visibles; el icono de filtro pausa/reanuda el ocultado y el de minimizar oculta la barra.
- **Botón flotante** (en la página): abre o cierra el rail.
- **Icono en la barra de herramientas:** abre el side panel nativo.
- **Árbol de carpetas:** clic en el nombre para abrir su vista; clic derecho o `"..."` para opciones; drag & drop para anidar.
- **Listas:** clic en un cuaderno para abrirlo; **Seleccionar** activa acciones en lote.
- **Pie del panel:** Backup, Reglas, Apariencia, Etiquetas y Diagnóstico.
- **Atajos de teclado:** flechas para tabs/menús, `Home`/`End` en menús y `Escape` para cerrar diálogos y menús.

### Privacidad y seguridad

- Todos los datos (carpetas, asignaciones, reglas y apariencia) se guardan en `chrome.storage.local` de tu navegador.
- No hay servidores externos, telemetría ni llamadas de red.
- La separación entre cuentas de Google se delega a **perfiles de Brave/Chrome**.
- Solo se aceptan URLs `https://notebooklm.google.com` y `https://notebook.google.com` (sin credenciales embebidas) en detección, backups y navegación.
- La presencia temporal por pestaña es efímera y no se incluye en los backups.

### Nota sobre `notebook.google.com`

El dominio está soportado, pero su DOM puede variar respecto a `notebooklm.google.com`. Si los badges o filtros no aparecen, ejecuta esto en la consola de la página y comparte la salida para ajustar el adapter:

```js
[...document.querySelectorAll('a')]
  .map((a) => a.getAttribute('href'))
  .filter((h) => h && h.includes('notebook'))
  .slice(0, 10);
```

---

## English

Chromium extension (Manifest V3) for **Brave** and **Chrome** that adds nested folders, in-page filtering, search, auto-categorization rules, local backups, and a native side panel to NotebookLM (`notebooklm.google.com` and `notebook.google.com`).

100% local: no backend, no telemetry, and no third-party CDNs. Minimal permissions: `storage` and `sidePanel`, scoped strictly to those two domains.

> Unofficial community extension, not affiliated with Google or NotebookLM.

### Features

- **Nested folders & colors:** create, rename, reorder, color-code (8 colors), collapse, and delete folders with safe reassignment. Drag and drop to nest.
- **In-page folder filter bar:** compact chip bar above the native notebook list (`All`, `Pinned`, `Uncat.`, folders, and subfolder breadcrumbs with live counts), inline search, and reversible card hiding. Can be paused or hidden anytime (re-enable in **Appearance**).
- **Floating rail & native side panel:** the same interface in both the injected rail and the browser's side panel, synced live per tab.
- **Per-notebook badges:** quick folder picker and pin toggle right next to each notebook on the page.
- **Views, search & bulk actions:** virtual views (`All`, `Pinned`, `Uncat.`, `Missing`, per folder), instant search across title/folder/tags, and multi-select actions (move, tag, pin, or clear missing).
- **Safe native menu trigger:** with a single notebook selected in the rail, opens NotebookLM's native `"..."` menu so you confirm actions like Delete in the page itself (never automates deletion).
- **Auto-categorization rules with preview:** substring or regex rules applied only to uncategorized notebooks, with a read-only dry-run preview.
- **Tag management:** rename or delete tags across all notebooks and rules at once.
- **Local JSON backups:** strictly validated export/import in **Merge** (with optional conflict resolution prompts) or **Replace** mode.
- **Appearance & accessibility:** accent color, light/dark/system theme, comfortable/compact density, floating rail side, and full keyboard navigation.
- **Diagnostics & quota guard:** adapter status, `chrome.storage.local` usage bar (10 MB limit), and debug snapshot with optional title/URL redaction.
- **Languages:** English and Spanish.

### Installation (Brave / Chrome)

**From GitHub Releases (recommended):**
1. Download `rob-notebooklm-v0.4.0.zip` from **Releases** and unzip it.
2. Open `brave://extensions` (or `chrome://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the extracted folder.
5. Open or reload `https://notebooklm.google.com` or `https://notebook.google.com`.

**From source:**
- Requirements: Node.js 20+ and Brave/Chromium 116+.
```bash
npm install
npm run build   # outputs the extension to dist/
npm test        # runs 165 Vitest tests
```
Then load the `dist/` folder following steps 2–5. After code changes, run `npm run build`, reload the extension in `brave://extensions`, and refresh the tab.

### Usage

- **In-page bar:** click a chip to filter visible cards; use the filter icon to pause/resume hiding and the minimize icon to hide the bar.
- **Floating button** (on page): opens or closes the rail.
- **Toolbar icon:** opens the native side panel.
- **Folder tree:** click a name to open its view; right-click or `"..."` for options; drag & drop to nest.
- **Lists:** click a notebook to open it; **Select** enables bulk actions.
- **Panel footer:** Backup, Rules, Appearance, Tags, and Diagnostics.
- **Keyboard:** arrows for tabs/menus, `Home`/`End` in menus, and `Escape` to close dialogs and menus.

### Privacy & security

- All data (folders, assignments, rules, and appearance) is stored locally in your browser's `chrome.storage.local`.
- No external servers, telemetry, or network requests.
- Google account separation is handled exclusively through **Brave/Chrome profiles**.
- Only `https://notebooklm.google.com` and `https://notebook.google.com` URLs (without embedded credentials) are accepted for detection, backups, and navigation.
- Per-tab presence snapshots are ephemeral and excluded from backups.

### Note on `notebook.google.com`

This domain is supported, though its DOM may differ from `notebooklm.google.com`. If badges or filters do not appear, run this in the page console and share the output to adjust the adapter:

```js
[...document.querySelectorAll('a')]
  .map((a) => a.getAttribute('href'))
  .filter((h) => h && h.includes('notebook'))
  .slice(0, 10);
```
