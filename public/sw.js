/* 拾阶错题本 Service Worker
 * 策略：同源 GET 请求网络优先，成功后写入缓存；断网时回退缓存，保证离线也能打开。
 * 分享链接的 sharecode 通过 SW 脚本 URL 传入，用于从桌面图标打开（地址不带 sharecode）时自动补全。
 */
const CACHE = 'shijie-shell-v1'
const SHARE_QUERY = self.location.search || ''

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // 预缓存首页与基础资源，保证首次访问后即可离线打开
      const cache = await caches.open(CACHE)
      const core = ['./', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png']
      await Promise.all(
        core.map(async (path) => {
          const url = withShareQuery(new URL(path, self.location.origin).href)
          try {
            const response = await fetch(url)
            if (response && response.ok && !response.redirected) await cache.put(url, response)
          } catch {
            // 预缓存失败不影响安装，后续访问时会按需缓存
          }
        }),
      )
      await self.skipWaiting()
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

function withShareQuery(rawUrl) {
  const url = new URL(rawUrl)
  if (SHARE_QUERY && !url.search) url.search = SHARE_QUERY
  return url.href
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // 从桌面图标打开时地址可能不带 sharecode，补上后再访问，避免被分享网关拦截
  if (request.mode === 'navigate' && SHARE_QUERY && !url.search) {
    event.respondWith(Response.redirect(withShareQuery(url.href), 302))
    return
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const target = withShareQuery(request.url)
      try {
        const response = await fetch(target)
        if (response && response.ok && response.type === 'basic') {
          cache.put(request, response.clone()).catch(() => {})
        }
        return response
      } catch (error) {
        const cached = await cache.match(request)
        if (cached) return cached
        if (request.mode === 'navigate') {
          const fallback =
            (await cache.match(withShareQuery(new URL('./', self.location.origin).href))) ||
            (await cache.match(new URL('./', self.location.origin).href))
          if (fallback) return fallback
        }
        throw error
      }
    })(),
  )
})
