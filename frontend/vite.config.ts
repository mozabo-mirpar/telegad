import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  logLevel: 'info',
  server: {
    port: 5471,
    host: '0.0.0.0',
    allowedHosts: ['app-telegad.paytopedia.top'],
  },
  plugins: [react()],
});
