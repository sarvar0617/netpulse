import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev mode the dashboard runs on :5173 and forwards /ws and /api to the backend on :8080
export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 800 },
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: 'ws://localhost:8080', ws: true },
      '/api': { target: 'http://localhost:8080' },
    },
  },
});
