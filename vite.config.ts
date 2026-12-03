/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resourceManifest } from './build/resourceManifest';

export default defineConfig({
  plugins: [react(), resourceManifest()],
  build: {
    rollupOptions: {
      input: { main: 'index.html' },
      output: {
        manualChunks: { 'original-data': ['./src/data/generated/baye.ts'] },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
