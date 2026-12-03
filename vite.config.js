import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The PHP API runs separately during development; the dev server proxies API
// and uploaded images so the browser sees a single origin (cookies work
// without any CORS configuration).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: false,
      },
      '/uploads': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: false,
      },
    },
  },
})
