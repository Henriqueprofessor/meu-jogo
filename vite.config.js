import { defineConfig } from 'vite';

export default defineConfig({
    root: '.',
    server: {
        port: 3000,
        open: true,
        hmr: {
            overlay: false  // ← DESATIVA O OVERLAY
        }
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true
    },
    publicDir: 'src/public'
});