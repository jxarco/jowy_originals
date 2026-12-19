import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  // 5174 para no chocar con otros proyectos en 5173
  // fs.allow: los datos maestros (data/*.xlsx) están en la raíz del repo, compartidos con la app actual
  server: { port: 5174, strictPort: true, fs: { allow: [path.resolve(__dirname, '../..')] } },
})
