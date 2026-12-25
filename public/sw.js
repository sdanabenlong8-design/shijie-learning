/* 拾阶错题本 Service Worker
 * 策略：同源 GET 请求网络优先，成功后写入缓存；断网时回退缓存，保证离线也能打开。
 * 更新：新版本装好后进入 waiting，不主动抢控制权；页面提示用户后发送 SKIP_WAITING 才切换，
 *       避免学到一半页面被打断。首次安装（此前没有控制器）则直接 claim，首次访问即可离线。
 * 缓存：首页等在 install 时预缓存；OCR / PDF 等大件在首次联网打开后由页面发 WARM_CACHE 后台预热，
 *       不占用安装阶段，也不影响首屏。
 * 分享链接的 sharecode 通过 SW 脚本 URL 传入，用于从桌面图标打开（地址不带 sharecode）时自动补全。
 */
const CACHE = 'shijie-shell-v1'
const SHARE_QUERY = self.location.search || ''
// 离线预热清单（相对路径）：OCR 识别与 PDF 解析脚本，体积较大，有空再缓存
const WARM_FILES = ['ocr/ocr-core.js', 'ocr/ocr-worker.js', 'ocr/ocr-chi_sim.js', 'pdf/pdf.worker.min.js']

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
  if (data.type === 'WARM_CACHE') event.waitUntil(warmCache())
})

/** 离线预热：把尚未缓存的按需脚本在后台补进缓存，已缓存的直接跳过 */
async function warmCache() {
  try {
    const cache = await caches.open(CACHE)
    await Promise.all(
      WARM_FILES.map(async (path) => {
        const url = withShareQuery(new URL(path, self.location.origin).href)
        if (await cache.match(url)) return
        const response = await fetch(url)
        if (response && response.ok && !response.redirected) await cache.put(url, response)
      }),
    )
  } catch {
    // 预热门失败无所谓，用到时会再按需缓存
  }
}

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
          cache.put(target, response.clone()).catch(() => {})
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
