import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base relativa: o mesmo build funciona em https://<usuario>.github.io/nossa-rotina/ e em qualquer subpasta (ex.: /v2/)
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Lar em Dia',
        short_name: 'Lar em Dia',
        description: 'Controle financeiro da família Diego & Eliane',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f2f3f7',
        theme_color: '#4f46e5',
        lang: 'pt-BR',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        // segurar o ícone do app instalado mostra este atalho (dá para arrastar para a tela inicial)
        shortcuts: [{ name: 'Novo gasto', short_name: 'Novo gasto', url: './#lancar', icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }] }]
      },
      workbox: {
        // o Firestore tem cache offline próprio; aqui só o "casco" do app fica guardado
        navigateFallback: 'index.html',
        // avisos da agenda (push): public/push-sw.js
        importScripts: ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}']
      }
    })
  ]
});
