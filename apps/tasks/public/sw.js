const CACHE_VERSION = "tasks-pwa-v2"
const STATIC_CACHE = `${CACHE_VERSION}-static`
const PAGE_CACHE = `${CACHE_VERSION}-pages`

const PRECACHE_URLS = ["/manifest.webmanifest", "/icons/tasks-192.png", "/icons/tasks-512.png"]

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE && key !== PAGE_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

function isImmutableAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/favicon.ico"
  )
}

function shouldBypass(url, request) {
  if (request.method !== "GET") return true
  if (url.origin !== self.location.origin) return true
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return true
  if (url.pathname === "/sw.js") return true
  return false
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url)
  if (shouldBypass(url, event.request)) return

  if (isImmutableAsset(url)) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached
        return fetch(event.request).then((response) => {
          if (response.ok) {
            const copy = response.clone()
            void caches.open(STATIC_CACHE).then((cache) => cache.put(event.request, copy))
          }
          return response
        })
      }),
    )
    return
  }

  // Stale-while-revalidate for navigation requests (instant PWA cold start),
  // network-first with cache fallback for other GET requests.
  if (event.request.mode === "navigate") {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((response) => {
            if (response.ok && !response.redirected) {
              const copy = response.clone()
              void caches.open(PAGE_CACHE).then((cache) => cache.put(event.request, copy))
            }
            return response
          })
          .catch(async () => {
            if (cached) return cached
            const fallback = (await caches.match("/today")) || (await caches.match("/"))
            if (fallback) return fallback
            return new Response("Offline", { status: 503, statusText: "Offline" })
          })
        return cached || networkFetch
      }),
    )
    return
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok && !response.redirected) {
          const copy = response.clone()
          void caches.open(PAGE_CACHE).then((cache) => cache.put(event.request, copy))
        }
        return response
      })
      .catch(async () => {
        const cached = await caches.match(event.request)
        if (cached) return cached
        return new Response("Offline", { status: 503, statusText: "Offline" })
      }),
  )
})
