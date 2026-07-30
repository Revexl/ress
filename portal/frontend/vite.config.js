import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Portal frontend runs on :5173 in dev; the Portal API runs on :5000.
// Proxy /api/* to the API server so a browser request from the frontend
// looks single-origin (no CORS pain).
export default defineConfig({
    plugins: [react()],
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://localhost:5000',
                changeOrigin: true,
            },
        },
    },
    build: {
        outDir: 'dist',
    },
});
