/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the built SPA works from any static host or subpath
// (GitHub Pages project page, Netlify, plain file server). See DECISIONS.md.
export default defineConfig({
  base: './',
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test-setup.ts'],
    coverage: {
      include: ['src/domain/**', 'src/store/**', 'src/persistence/**'],
    },
  },
});
