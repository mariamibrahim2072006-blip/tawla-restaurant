import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // Two apps: the staff POS at /, the customer storefront at /site.
      input: {
        main: resolve(__dirname, 'index.html'),
        site: resolve(__dirname, 'site.html'),
      },
    },
  },
  server: {
    proxy: { '/api': 'http://localhost:8888' },
  },
});
