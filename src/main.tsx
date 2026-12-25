import { createRoot } from 'react-dom/client'
import App from './App'
import { registerServiceWorker } from './lib/swUpdate'
import './styles.css'

createRoot(document.getElementById('root')!).render(<App />)

// 注册 Service Worker：让页面可以安装到手机桌面，在弱网或离线时从缓存打开，并在有新版本时给出刷新提示
registerServiceWorker()
