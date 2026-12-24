export const DAY = 24 * 60 * 60 * 1000

export function startOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

export function endOfDay(ts: number): number {
  const d = new Date(ts)
  d.setHours(23, 59, 59, 999)
  return d.getTime()
}

export function dayOffset(days: number, hour = 0): number {
  const d = new Date()
  d.setHours(hour, 0, 0, 0)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

export function addDays(ts: number, days: number): number {
  const d = new Date(ts)
  d.setDate(d.getDate() + days)
  return d.getTime()
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

export function pickOne<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export function shuffle<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function formatNumber(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits))
  return String(rounded)
}

export function formatDate(ts: number): string {
  const d = new Date(ts)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hh}:${mm}`
}

export function formatClock(ts: number): string {
  const d = new Date(ts)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function relativeDate(ts: number): string {
  const today = startOfDay(Date.now())
  const target = startOfDay(ts)
  const diff = Math.round((target - today) / DAY)
  if (diff === 0) return '今天'
  if (diff === 1) return '明天'
  if (diff === -1) return '昨天'
  if (diff > 1 && diff < 7) return `${diff} 天后`
  if (diff < -1 && diff > -7) return `${-diff} 天前`
  return formatDate(ts)
}

export function weekdayShort(ts: number): string {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(ts).getDay()]
}

export function formatDuration(seconds: number): string {
  const sec = Math.max(0, Math.round(seconds))
  if (sec < 60) return `${sec} 秒`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s === 0 ? `${m} 分钟` : `${m} 分 ${s} 秒`
}

export function greeting(): string {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 11) return '早上好'
  if (h < 13) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
}

export function toHalfWidth(input: string): string {
  return input.replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ')
}

export function normalizeLoose(input: string): string {
  return toHalfWidth(input).trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Strip punctuation and whitespace so sentence-level answers compare cleanly. */
export function normalizeAnswer(input: string): string {
  return normalizeLoose(input)
    .replace(/[.,!?;:'"“”‘’`~·、，。！？；：]/g, '')
    .replace(/\s+/g, '')
}

export function parseNumeric(input: string): number | null {
  const text = toHalfWidth(input)
    .trim()
    .replace(/[,\s]/g, '')
    .replace(/[。]$/, '')
  if (!text) return null
  const percent = /^(-?\d+(?:\.\d+)?)%$/.exec(text)
  if (percent) return Number(percent[1]) / 100
  if (/^-?\d+(?:\.\d+)?$/.test(text)) return Number(text)
  const fraction = /^(-?\d+)\/(\d+)$/.exec(text)
  if (fraction) {
    const den = Number(fraction[2])
    if (den === 0) return null
    return Number(fraction[1]) / den
  }
  const mixed = /^(-?\d+)(\d+)\/(\d+)$/.exec(text)
  if (mixed) {
    const den = Number(mixed[3])
    if (den === 0) return null
    const whole = Number(mixed[1])
    const num = Number(mixed[2])
    return whole < 0 ? whole - num / den : whole + num / den
  }
  return null
}

export function isNumericEqual(a: string, b: string): boolean {
  const na = parseNumeric(a)
  const nb = parseNumeric(b)
  if (na === null || nb === null) return false
  return Math.abs(na - nb) < 1e-6
}

export function extractChoiceLetter(input: string): string {
  const text = toHalfWidth(input).trim().toUpperCase()
  const match = /^[A-D]/.exec(text)
  return match ? match[0] : text
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function compressImage(file: File, maxWidth = 1000, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('请选择图片文件（JPG、PNG、WebP）'))
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('图片不能超过 8MB，请压缩后再上传'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('图片读取失败，请重试'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('无法识别这张图片，请换一张试试'))
      img.onload = () => {
        const scale = Math.min(1, maxWidth / Math.max(img.width, img.height || 1))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('当前浏览器无法处理图片'))
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

export function truncate(text: string, max = 60): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max)}…` : clean
}
