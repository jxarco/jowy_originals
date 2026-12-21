import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  // 5174 para no chocar con otros proyectos en 5173
  // fs.allow: los datos maestros (app/data/*.xlsx) están fuera de web/
  // proxy: la API (/api) la sirve `wrangler dev` desde app/ (puerto 8787). Sin él, el historial sale "sin conexión".
  server: {
    port: 5174,
    strictPort: true,
    fs: { allow: [path.resolve(__dirname, '..')] },
    proxy: { '/api': 'http://127.0.0.1:8787' },
  },
})
