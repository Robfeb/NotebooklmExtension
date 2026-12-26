# Rob NotebookLM

Extensión de Chromium (Manifest V3) para **Brave** que añade un sistema de carpetas anidadas sobre NotebookLM (`notebooklm.google.com` y `notebook.google.com`): categorización, búsqueda, reglas automáticas, backup local y side panel nativo. 100% client-side: sin backend, sin analítica, sin CDNs de terceros. Permisos: `storage` y `sidePanel`, más el acceso a esos dos dominios.

## Estado actual: Fase 4

**Fase 1 (MVP):** árbol de carpetas anidadas en rail inyectado (Shadow DOM), crear/renombrar/eliminar (reasignación segura)/colapsar, anidamiento por menú contextual y drag & drop, badge por notebook con selector de carpeta y fijado, contadores recursivos, persistencia versionada en `chrome.storage.local`, i18n es/en, `NotebookDomAdapter` con MutationObserver + debounce e IDs por href con fallback a hash de título.

**Fase 2:** vistas virtuales (Todos, Fijados, Sin categorizar, Ausentes, por carpeta), búsqueda instantánea (título/carpeta/etiqueta), selección múltiple (mover/etiquetar/fijar en lote), reglas de autocategorización (contiene/regex + etiquetas, solo tocan notebooks sin carpeta), backup JSON con validación estricta en modos Combinar (gana el `updatedAt` más reciente) y Reemplazar (con confirmación), toasts.

**Fase 3:**
- **Side panel nativo** del navegador: misma UI que el rail (componente `PanelApp` compartido), sincronizado en vivo vía `chrome.storage.onChanged`. Se abre haciendo clic en el icono de la extensión en la barra de herramientas (service worker mínimo con `openPanelOnActionClick`). Navegar a un notebook desde el panel abre la URL en la pestaña activa.
- **Presencia compartida**: el content script (único contexto que ve el DOM) publica snapshots efímeros con los notebooks detectados y el estado del adapter; el rail y el side panel los leen. No forman parte del backup.
- **Drawer de diagnóstico**: estado del adapter (activo, última reconciliación, último error), notebooks detectados, IDs por fallback de título, conteos (carpetas/notebooks/reglas/ausentes), uso de storage y botón **Copiar snapshot de debug** con opción de ocultar títulos y URLs.
- **Guarda de cuota**: barra de uso de `chrome.storage.local` sobre el límite de 10 MB, con aviso al 80% y crítico al 95%.
- **Resiliencia SPA**: además de MutationObserver + popstate/hashchange, el adapter hace polling de la URL (pushState/replaceState no emiten eventos observables desde el content script) y el entrypoint re-engancha el host Shadow DOM si NotebookLM lo desmonta.

**Cierre de huecos de la spec:**
- **Reordenar hermanos**: acciones "Subir"/"Bajar" en el menú contextual de cada carpeta (con estado deshabilitado en los límites).
- **Colores de carpeta**: paleta de 8 colores en el menú contextual; tiñe el icono en el árbol y el badge del notebook. El color se valida en la importación de backups (formato hex).
- **Limpieza de ausentes**: botón "Limpiar ausentes" en la vista Ausentes y borrado de seleccionados en la barra de selección múltiple (ambos con confirmación en dos pasos).
- **Merge con prompt por conflicto**: opción "Preguntar en conflictos" al importar en modo Combinar; cada conflicto se resuelve con "Actual"/"Importado" (sin resolver, gana el `updatedAt` más reciente).
- **Iconos de la extensión**: PNG 16/32/48/128 generados por `scripts/generate-icons.mjs` (`npm run icons`, sin dependencias, encoder PNG propio).
- **Abrir menú nativo** (barra de selección múltiple, solo rail): con exactamente un cuaderno seleccionado, hace clic en el botón "..." nativo de su card para que pulses Eliminar (o cualquier acción) con la confirmación normal de NotebookLM. La extensión **no automatiza el borrado**. La detección del botón usa heurísticas ARIA (nunca clases obscuras) y se niega a actuar si el contenedor parece una lista (riesgo de abrir el menú de otro cuaderno); si no encuentra el botón, avisa con un toast. El side panel no puede tocar el DOM de la página, así que el botón solo aparece en el rail.

**Fase 4 (apariencia y mejoras menores):**
- **Panel de apariencia**: color de acento predefinido o personalizado, tema claro/oscuro/sistema, densidad cómoda/compacta y lado del rail flotante. Se aplica también a los badges y al side panel, persiste en `chrome.storage.local` y mantiene contraste legible. El lado no cambia la posición del side panel nativo, que controla Brave. La apariencia es local al perfil y no se incluye en backups.
- **Presencia por pestaña**: cada content script escribe `notebooklm-folders:presence:tab:<id>` usando el `tabId` real proporcionado por el service worker, sin permiso `tabs` adicional. El side panel solo lee la pestaña activa; hay latido cada 10 s, expiración a los 30 s, limpieza al cerrar y barrido del service worker como máximo una vez por minuto (también al instalar/arrancar). Se acabó la condición «último escritor gana» entre pestañas.
- **Dry-run de reglas**: «Vista previa» muestra qué notebooks sin categorizar cambiarían, a qué carpeta y con qué etiquetas, usando el mismo motor que la aplicación real y sin escribir datos.
- **Gestión de etiquetas**: el pie incluye «Etiquetas» para ver usos, renombrar y eliminar; los cambios se aplican a notebooks y reglas, deduplicando colisiones.
- **Accesibilidad de teclado**: foco visible, diálogo con foco atrapado/restaurado y Escape, menús con flechas/Home/End, tabs con flechas y nombres ARIA en controles de icono, búsqueda y selección.
- **Escrituras serializadas**: cola local y lock efímero por `runtime.connect` en el service worker para que rail y side panel lean-modifiquen-escriban sin perder actualizaciones simultáneas. El worker ejecuta y confirma cada `set` antes de ceder el lock; los reintentos usan `mutationId` para no duplicar mutaciones si se pierde la confirmación.
- **Tests de componentes e interacción**: render con `preact-render-to-string` y pruebas DOM con `happy-dom` (solo desarrollo), además de tests puros, de almacenamiento, concurrencia y del service worker.

## Requisitos

- Node.js 20+ para build y tests (desarrollado con Node 26; `happy-dom` 21 lo requiere).
- Brave/Chromium 116+ (para `sidePanel`).

## Construcción

```bash
npm install
npm run build   # typecheck + bundle content.js (IIFE) + bundle sidepanel.js (ESM)
npm test        # tests unitarios y de componentes con Vitest (157 tests)
```

El build genera en `dist/`: `content.js`, `sidepanel.js`, `manifest.json`, `sidepanel.html` y `background.js`.

## Cargar en Brave

1. Ejecuta `npm run build`.
2. Abre `brave://extensions`.
3. Activa **Modo de desarrollador**.
4. Pulsa **Cargar descomprimida** y selecciona la carpeta `dist/`.
5. Abre o recarga `https://notebooklm.google.com` o `https://notebook.google.com`: aparecerá el botón flotante de carpetas abajo a la derecha.
6. **Side panel**: haz clic en el icono de la extensión en la barra de herramientas (o fíjalo y usa el icono).

Tras cambios en el código: `npm run build`, recarga la extensión en `brave://extensions` y recarga la pestaña. Si cambian permisos o manifest, quita y vuelve a cargar la extensión.

## Uso

- **Botón flotante** (en la página): abre/cierra el rail inyectado.
- **Icono de la extensión** (barra de herramientas): abre el side panel nativo.
- **Tabs**: Carpetas (árbol), Todos, Fijados, Sin cat. y Ausentes. **Buscador**: filtra por título, carpeta o etiqueta.
- **Árbol**: clic en el nombre abre la vista de la carpeta; clic derecho (o tres puntos) para renombrar, subcarpeta, mover a... y eliminar; drag & drop para anidar.
- **Listas**: clic en un notebook navega a él; **Seleccionar** activa checkboxes para operaciones en lote.
- **Badge junto a cada notebook** (solo rail): selector de carpeta + fijar/desfijar.
- **Pie del panel**: Backup (exportar/importar JSON), Reglas (autocategorización y vista previa), Apariencia, Etiquetas y Diagnóstico (estado, cuota y snapshot de debug).
- **Teclado**: flechas para cambiar de tab o recorrer menús, Home/End en menús, Escape para cerrar diálogos y menús; los nombres de carpeta son botones accesibles.

## Estructura

```
public/manifest.json               MV3: storage + sidePanel, 2 dominios, action + background
public/background.js               Side panel, tabId, lock de escritura y limpieza de presencia
public/sidepanel.html              Página del side panel (carga sidepanel.js como módulo)
src/types/models.ts                FolderNode, NotebookAssignment, AutoRule, BackupPayload
src/domain/appearance.ts           Preferencias validadas, paletas y contraste (puro)
src/domain/folderTree.ts           Árboles puros: ciclos, borrado con reasignación, conteos
src/domain/tags.ts                 Inventario de etiquetas en notebooks y reglas (puro)
src/domain/quota.ts                Guarda de cuota de storage (puro)
src/domain/debugSnapshot.ts        Snapshot de debug con redactado (puro)
src/storage/storageService.ts      Persistencia versionada + colas/lock + reglas + bulk
src/storage/backupService.ts       Validación de backups y merge (puro)
src/storage/presenceService.ts     Snapshot efímero entre contextos (content script -> UI)
src/rules/ruleEngine.ts            Motor de reglas (puro)
src/rules/rulePreview.ts           Dry-run de solo lectura sobre el mismo motor
src/adapter/notebookId.ts          Extracción pura de IDs de notebook
src/adapter/notebookDomAdapter.ts  MutationObserver + debounce + polling de URL + status
src/adapter/nativeMenu.ts          Localización segura del botón "..." nativo de una card
src/i18n/                          Diccionarios en/es + detección de idioma
src/ui/PanelApp.tsx                UI compartida rail + side panel
src/ui/AppearanceRoot.tsx          Variables CSS, tema del sistema y densidad
src/ui/AppearanceModal.tsx         Panel de apariencia
src/ui/TagsModal.tsx               Renombrado/borrado global de etiquetas
src/ui/useDialogA11y.ts            Foco de diálogos y navegación de menús
src/ui/app.tsx                     Host del rail (FAB, badges, picker)
src/ui/DiagnosticsDrawer.tsx       Drawer de diagnóstico
src/ui/notebookListModel.ts        Listas y selección por vista/búsqueda (puro)
src/ui/                            ShadowHostManager, estilos, badges, árbol, modales...
src/entrypoints/content.ts         Content script (publica presence, re-attach del host)
src/entrypoints/sidepanel.ts       Entrypoint del side panel
tests/                             Vitest: 157 tests en 22 archivos
```

## Separación de cuentas y roadmap

- La separación por cuenta de Google se delega **exclusivamente a perfiles de Brave**. La extensión no crea espacios separados por cuenta dentro de un mismo perfil.
- Queda como verificación principal probar la interacción real en Brave: ambos dominios, cambio de pestaña con el side panel abierto, foco dentro de Shadow DOM y posición de badges.
- Publicación en Chrome Web Store, solo si se quiere distribuir fuera de carga descomprimida.

## Privacidad

Todos los datos (carpetas, asignaciones, reglas y apariencia) viven en `chrome.storage.local` de tu navegador. La presencia por pestaña es efímera y no se exporta. La extensión no realiza ninguna llamada de red externa.

## Nota sobre `notebook.google.com`

El dominio nuevo está incluido en el manifest, pero su DOM puede diferir del de `notebooklm.google.com` (la detección se basa en anchors con `/notebook/<id>` en el href). Si los badges no aparecen en el dominio nuevo, ejecuta esto en la consola de la página y comparte la salida para ajustar el adapter:

```js
[...document.querySelectorAll('a')]
  .map((a) => a.getAttribute('href'))
  .filter((h) => h && h.includes('notebook'))
  .slice(0, 10);
```
