import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// RTP frontend on :3300, proxies /api to the RTP API on :5002.
export default defineConfig({
    plugins: [react()],
    server: {
        port: 3300,
        proxy: {
            '/api': { target: 'http://localhost:5002', changeOrigin: true },
        },
    },
    build: { outDir: 'dist' },
});
