import { rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from "@tailwindcss/vite"
import { personLd, staticPage } from './tools/static-page.js'

// Without the key the contact form has no Turnstile widget and the Worker rejects every message.
const requireTurnstileKey = {
  name: 'require-turnstile-key',
  apply: 'build',
  configResolved({ env, root, build }) {
    if (env.VITE_TURNSTILE_SITE_KEY?.trim()) return
    // an old bundle left here could still be deployed after this failure
    rmSync(resolve(root, build.outDir), { recursive: true, force: true })
    throw new Error('VITE_TURNSTILE_SITE_KEY is missing or empty. Set it in .env or the shell, then build again.')
  },
}

// index.html gets the page's words and who it is about, for crawlers that run no JavaScript (tools/static-page.js).
const staticContent = {
  name: 'static-content',
  transformIndexHtml: (html) => ({
    html: html.replace('<div id="root"></div>', `<div id="root">${staticPage()}</div>`),
    // "<" is escaped so no value can close the script element
    tags: [{ tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(personLd()).replace(/</g, '\\u003c'), injectTo: 'head' }],
  }),
}

export default defineConfig({
  plugins: [requireTurnstileKey, staticContent, react(), tailwindcss()],
  server: {
    proxy: {
      "/api": "http://localhost:8787",
    },
    watch: {
      ignored: ['**/.env', '**/.env.*'],
    },
  },
  optimizeDeps: {
    include: [
      'three',
      '@react-three/fiber',
      '@react-three/drei',
      'framer-motion',
      'react',
      'react-dom',
      'react/jsx-runtime',
      'cobe',
      'maath',
      'react-responsive',
      'lucide-react',
    ],
  },
  build: {
    // fingerprinted output gets its own folder so public/_headers can cache it for a year; public/assets is not fingerprinted
    assetsDir: 'assets/hashed',
    rollupOptions: {
      output: {
        manualChunks: {
          'three-vendor': ['three', '@react-three/fiber', '@react-three/drei', 'maath'],
          'motion-vendor': ['framer-motion'],
          'react-vendor': ['react', 'react-dom'],
        },
      },
    },
  },
})
