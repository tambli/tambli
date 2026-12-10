import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'
import { vitePluginUnifiedProducts } from '../../packages/core/src/data/vitePluginUnifiedProducts.ts'

export default defineConfig({
  plugins: [
    vitePluginUnifiedProducts(),
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@tambli/core': path.resolve(import.meta.dirname, '../../packages/core/src'),
      '@tambli/notifications': path.resolve(import.meta.dirname, '../../packages/notifications/src'),
      '@teknix/notifications': path.resolve(import.meta.dirname, '../../packages/notifications/src'),
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        bypass(req) {
          if (req.url && req.url.startsWith('/api/unified-products')) {
            return req.url
          }
        },
      },
    },
  },
})
