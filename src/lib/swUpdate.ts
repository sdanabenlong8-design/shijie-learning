/** Service Worker 新版本提示：有新版就绪（waiting）时通知界面，让用户点一下刷新 */

type Listener = (needRefresh: boolean) => void

let needRefresh = false
const listeners = new Set<Listener>()

function setNeedRefresh(value: boolean) {
  if (needRefresh === value) return
  needRefresh = value
  listeners.forEach((listener) => listener(needRefresh))
}

export function subscribeSwUpdate(listener: Listener): () => void {
  listeners.add(listener)
  listener(needRefresh)
  return () => {
    listeners.delete(listener)
  }
}

export function getSwUpdateState(): { needRefresh: boolean } {
  return { needRefresh }
}

/**
 * 注册并监听更新：
 * - 首次安装：没有旧版在控制页面，新的 SW 会直接接管，不提示；
 * - 已有旧版在控制页面：新版装好后处于 installed / waiting，此时提示“发现新版本”，
 *   用户点刷新后才发送 SKIP_WAITING，让新版接管并重载页面。
 */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  const { protocol, hostname } = window.location
  if (protocol !== 'https:' && hostname !== 'localhost' && hostname !== '127.0.0.1') return

  window.addEventListener('load', () => {
    const swUrl = new URL('sw.js', document.baseURI)
    swUrl.search = window.location.search || ''
    navigator.serviceWorker
      .register(swUrl.href)
      .then((registration) => {
        // 首次注册：SW 激活后会 claim，页面自动切到被控制状态，但这不是“新版本”
        let hadController = Boolean(navigator.serviceWorker.controller)
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!hadController) {
            hadController = true
            return
          }
          setNeedRefresh(true)
        })

        const watchWorker = (worker: ServiceWorker | null) => {
          if (!worker) return
          worker.addEventListener('statechange', () => {
            // 只有页面已被旧版控制时，新装好的 SW 才是“新版本”，需要提示刷新
            if (worker.state === 'installed' && hadController) {
              setNeedRefresh(true)
            }
          })
        }

        if (registration.waiting && hadController) setNeedRefresh(true)
        watchWorker(registration.installing)
        registration.addEventListener('updatefound', () => watchWorker(registration.installing))

        // 从桌面切回时顺便检查一次更新
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => {})
        })

        // 离线预热：页面加载完成后，让 SW 在后台把 OCR / PDF 等按需脚本补进缓存
        const warm = () => {
          const target = registration.active || navigator.serviceWorker.controller
          target?.postMessage({ type: 'WARM_CACHE' })
        }
        if (document.readyState === 'complete') window.setTimeout(warm, 2500)
        else window.addEventListener('load', () => window.setTimeout(warm, 2500), { once: true })
      })
      .catch(() => {
        // 浏览器不支持或禁用了 Service Worker 时忽略，不影响正常使用
      })
  })
}
