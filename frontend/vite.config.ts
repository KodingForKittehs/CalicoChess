import { createHash } from 'node:crypto'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function offlineSupport(): Plugin {
  let indexHtml = ''

  return {
    name: 'offline-support',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        indexHtml = html
      },
    },
    generateBundle(_, bundle) {
      const files = [...new Set(['index.html', ...Object.keys(bundle)])].sort()
      const revisionHash = createHash('sha256')

      for (const file of files) {
        revisionHash.update(file)
        if (file === 'index.html') {
          revisionHash.update(indexHtml)
        } else {
          const output = bundle[file]
          revisionHash.update(output.type === 'chunk' ? output.code : output.source)
        }
      }

      const revision = revisionHash.digest('hex').slice(0, 12)
      const serviceWorker = `
const CACHE_NAME = 'calico-chess-${revision}'
const APP_SHELL = new URL('index.html', self.registration.scope).href
const PRECACHE_URLS = ${JSON.stringify(files)}.map((file) =>
  new URL(file, self.registration.scope).href
)

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('calico-chess-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const requestUrl = new URL(request.url)

  if (request.method !== 'GET' || requestUrl.origin !== self.location.origin) {
    return
  }

  event.respondWith((async () => {
    const cachedResponse = await caches.match(request, { ignoreVary: true })
    if (cachedResponse) {
      return cachedResponse
    }

    try {
      const response = await fetch(request)
      if (response.ok && response.type === 'basic') {
        const cache = await caches.open(CACHE_NAME)
        await cache.put(request, response.clone())
      }
      return response
    } catch (error) {
      if (request.mode === 'navigate') {
        const appShell = await caches.match(APP_SHELL)
        if (appShell) {
          return appShell
        }
      }
      throw error
    }
  })())
})
`

      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: serviceWorker,
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offlineSupport()],
  base: '/CalicoChess/',
})
