/// <reference types="vitest" />
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// The content script must be a single classic script (MV3 content scripts
// cannot be ES modules), so we build an IIFE bundle with everything inlined.
// Styles are injected as strings into the Shadow DOM, so no CSS file is emitted.
export default defineConfig({
  plugins: [preact()],
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    lib: {
      entry: 'src/entrypoints/content.ts',
      formats: ['iife'],
      name: 'NotebookLMFolders',
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
