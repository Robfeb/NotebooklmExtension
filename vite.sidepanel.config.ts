import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Second build pass for the side panel. Unlike content scripts, extension
// pages can load ES modules, so this bundle uses the "es" format and is
// referenced from sidepanel.html with <script type="module">.
// emptyOutDir stays false so it does not wipe the content-script build.
export default defineConfig({
  plugins: [preact()],
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/entrypoints/sidepanel.ts',
      formats: ['es'],
      fileName: () => 'sidepanel.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
