import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  base: '/LaPreviaMunoz/',
  build: { outDir: 'docs', emptyOutDir: true }, // GitHub Pages sirve desde /docs
  plugins: [react()],
})
