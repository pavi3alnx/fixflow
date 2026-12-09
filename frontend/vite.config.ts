import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (
              id.includes('/zod/') ||
              id.includes('/react-hook-form/') ||
              id.includes('/@hookform/')
            )
              return 'forms';
            if (id.includes('/@radix-ui/') || id.includes('/sonner/'))
              return 'primitives';
            return 'vendor';
          }
        },
      },
    },
  },
  test: {
    include: ['src/test/**/*.{test,spec}.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    clearMocks: true,
  },
});
