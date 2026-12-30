import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'זלקניות',
        short_name: 'זלקניות',
        lang: 'he',
        dir: 'rtl',
        id: '/',
        scope: '/',
        description: 'Shared family shopping list',
        theme_color: '#1f7a4d',
        background_color: '#f4f6f4',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the app shell so it opens offline; the list itself is kept by src/lib/offline.ts.
        navigateFallbackDenylist: [/^\/auth/, /^\/api\//, /\.html$/],
      },
    }),
  ],
})
