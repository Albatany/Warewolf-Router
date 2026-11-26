import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist/public',
    emptyOutDir: true,
    sourcemap: false,
    assetsInlineLimit: 0,
    rollupOptions: { input: { index: 'index.html', operator: 'operator.html' } },
  },
  server: { proxy: { '/socket.io': { target: 'http://127.0.0.1:3210', ws: true }, '/api': 'http://127.0.0.1:3210' } },
});
