/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  css: { modules: { localsConvention: 'camelCaseOnly' } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
    // The mock database seeds are heavy; with a worker per core the workers starve each other and time out.
    maxWorkers: 3,
    // The mock database is big and the longest suites (applications, fees) keep many of them alive: 4 GB is no longer enough.
    poolOptions: { forks: { execArgv: ['--max-old-space-size=6144'] } },
  },
});
