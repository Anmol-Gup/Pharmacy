import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Local Supabase is reached through the dev server, so a phone on the same Wi-Fi works too.
const proxy = {
  '/supabase': { target: 'http://127.0.0.1:54321', changeOrigin: true, rewrite: (p: string) => p.replace(/^\/supabase/, '') },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5180, strictPort: true, proxy },
  preview: { port: 5180, strictPort: true, proxy },
})
