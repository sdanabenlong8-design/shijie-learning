/* 拾阶错题本 Service Worker
 * 策略：同源 GET 请求采用缓存优先（秒开）：
 *   - 首页 / 静态资源：有缓存立即返回（Stale-While-Revalidate），并在后台静默拉取最新版更新缓存；
 *   - OCR / PDF 等按需大文件（/ocr/、/pdf/）：命中缓存后直接复用，不再重复消耗流量下载。
 * 更新：新版本装好后进入 waiting，不主动抢控制权；页面提示用户后发送 SKIP_WAITING 才切换。
 * 首次安装（此前没有控制器）直接 claim，首次访问即可离线。
 * 分享链接的 sharecode 通过 SW 脚本 URL 传入，用于从桌面图标打开（地址不带 sharecode）时自动补全。
 */
const CACHE = 'shijie-shell-v2'
const SHARE_QUERY = self.location.search || ''
const HEAVY_PREFIXES = ['/ocr/', '/pdf/']

function isHeavyAsset(pathname) {
  return HEAVY_PREFIXES.some((prefix) => pathname.includes(prefix))
}

function isSwScript(pathname) {
  return pathname.endsWith('/sw.js') || pathname === '/sw.js'
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // 预缓存首页与基础资源，保证首次访问后即可离线打开
      const cache = await caches.open(CACHE)
      const core = [
        './',
        './manifest.json',
        './icons/icon-192.png',
        './icons/icon-512.png',
        './icons/apple-touch-icon.png',
      ]
      await Promise.all(
        core.map(async (path) => {
          const url = withShareQuery(new URL(path, self.location.origin).href)
          try {
            const response = await fetch(url, { cache: 'reload' })
            if (response && response.ok && !response.redirected) await cache.put(url, response)
          } catch {
            // 预缓存失败不影响安装，后续访问时会按需缓存
          }
        }),
      )
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      // 首次安装（此前没有控制器）：直接接管，首次访问就能离线；
      // 更新：页面先提示“发现新版本”，用户点刷新后发送 SKIP_WAITING，此时才接管页面
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  const data = event.data || {}
  if (data.type === 'SKIP_WAITING') self.skipWaiting()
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
  if (isSwScript(url.pathname)) return

  // 从桌面图标打开时地址可能不带 sharecode，补上后再访问，避免被分享网关拦截
  if (request.mode === 'navigate' && SHARE_QUERY && !url.search) {
    event.respondWith(Response.redirect(withShareQuery(url.href), 302))
    return
  }

  const target = withShareQuery(request.url)
  const heavy = isHeavyAsset(url.pathname)

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const cached =
        (await cache.match(request)) ||
        (await cache.match(target)) ||
        (request.mode === 'navigate'
          ? (await cache.match(withShareQuery(new URL('./', self.location.origin).href))) ||
            (await cache.match(new URL('./', self.location.origin).href))
          : undefined)

      const fetchAndStore = async () => {
        const response = await fetch(target)
        if (response && response.ok && response.type === 'basic' && !response.redirected) {
          cache.put(request, response.clone()).catch(() => {})
          cache.put(target, response.clone()).catch(() => {})
        }
        return response
      }

      if (cached) {
        // 大文件（OCR/PDF）命中缓存直接复用；页面等小文件后台静默更新
        if (!heavy) {
          event.waitUntil(fetchAndStore().catch(() => {}))
        }
        return cached
      }

      return fetchAndStore()
    })(),
  )
})
