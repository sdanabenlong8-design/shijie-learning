import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(<App />)

// 注册 Service Worker：让页面可以安装到手机桌面，并在弱网或离线时从缓存打开
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    const swUrl = new URL('sw.js', document.baseURI)
    swUrl.search = window.location.search || ''
    navigator.serviceWorker.register(swUrl.href).catch(() => {
      // 浏览器不支持或禁用了 Service Worker 时忽略，不影响正常使用
    })
  })
}
