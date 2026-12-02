import { defineConfig } from 'vite';

export default defineConfig({
    base: '/',
    server: { port: 8080, host: true },
    build: {
        rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } },
    },
});
