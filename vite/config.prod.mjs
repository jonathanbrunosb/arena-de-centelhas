import { defineConfig } from 'vite';
import { resolveBase } from './base.mjs';

export default defineConfig({
    base: resolveBase(),
    logLevel: 'warning',
    build: {
        rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } },
        minify: 'terser',
        terserOptions: { compress: { passes: 2 }, mangle: true, format: { comments: false } },
    },
    preview: { port: 4173, host: true },
});
