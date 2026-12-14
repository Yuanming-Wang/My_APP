import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

/**
 * `vite build`            → dist       本地 Express（/api）
 * `vite build --mode sites` → dist-sites Qoder Sites（/functions/v1/app/api）
 * 后端形态在构建期固定，产物里不混用两套地址。
 */
export default defineConfig(({ mode }) => {
  const isSites = mode === 'sites'

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src'),
      },
    },
    define: {
      'import.meta.env.VITE_BACKEND': JSON.stringify(isSites ? 'sites' : 'server'),
      'import.meta.env.VITE_API_BASE': JSON.stringify(isSites ? '/functions/v1/app/api' : '/api'),
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: process.env.VITE_API_TARGET || 'http://127.0.0.1:3001',
          changeOrigin: true,
        },
        '/uploads': process.env.VITE_API_TARGET || 'http://127.0.0.1:3001',
      },
    },
    build: {
      outDir: isSites ? 'dist-sites' : 'dist',
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            const path = id.replace(/\\/g, '/')
            if (!path.includes('/node_modules/')) return
            if (
              path.includes('/node_modules/react/') ||
              path.includes('/node_modules/react-dom/') ||
              path.includes('/node_modules/scheduler/')
            ) {
              return 'vendor'
            }
          },
        },
      },
    },
  }
})
