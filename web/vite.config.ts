import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  // all100 05.12: hex hashes, so every file name carries a visible version (base64 hashes like "hykmby_n" read as plain names)
  build: { target: 'es2020', sourcemap: false, rollupOptions: { output: { hashCharacters: 'hex' } } },
});
