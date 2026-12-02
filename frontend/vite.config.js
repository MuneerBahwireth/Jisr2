import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const allowedHosts = (process.env.ALLOWED_HOSTS || '')
  .split(',')
  .map((h) => h.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: Number(process.env.FRONTEND_PORT || 3000),
    allowedHosts: allowedHosts.length ? allowedHosts : true,
    proxy: {
      '/api': {
        target: process.env.BACKEND_URL || 'http://127.0.0.1:3001',
        changeOrigin: false,
        xfwd: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: Number(process.env.FRONTEND_PORT || 3000),
    allowedHosts: allowedHosts.length ? allowedHosts : true,
  },
});
