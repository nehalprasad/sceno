import { defineConfig } from 'vite';

// shared/ (one level up) holds the Wedding logic create-wedding.mjs uses too.
export default defineConfig({
  server: { port: 5175, fs: { allow: ['..'] } },
  build: { outDir: 'dist', emptyOutDir: true },
});
