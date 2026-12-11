import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Dev: http://localhost:5173, /api proxied to the NestJS backend (same API as the mobile app).
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@shared': fileURLToPath(new URL('../shared/src', import.meta.url)) } },
  server: {
    port: 5173,
    proxy: { '/api': { target: process.env.ADMIN_API_TARGET ?? 'http://localhost:3000', changeOrigin: true } },
  },
});
