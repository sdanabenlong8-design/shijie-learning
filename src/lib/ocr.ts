import Tesseract from 'tesseract.js/dist/tesseract.esm.min.js'
import { cleanText, type BBox, type TextLine } from './textLayout'

/**
 * 离线文字识别（OCR）。
 *
 * 识别引擎（tesseract.js 的 worker 与 wasm 内核）和中文识别模型体积较大（约 7.5MB），
 * 不内嵌进首屏页面，而是在第一次用到图片/文件识别时，按需从同目录的 `ocr/` 下加载。
 * 识别过程仍然在浏览器本地完成，不上传图片、不调用外部识别服务。
 */

declare global {
  interface Window {
    __SHIJIE_OCR_CORE__?: string
    __SHIJIE_OCR_WORKER__?: string
    __SHIJIE_OCR_LANG__?: string
  }
}

type WorkerLike = Awaited<ReturnType<typeof Tesseract.createWorker>>

export interface OcrResult {
  lines: TextLine[]
  width: number
  height: number
  text: string
  confidence: number
}

interface OcrAssets {
  core: string
  worker: string
  lang: string
}

let workerPromise: Promise<WorkerLike> | null = null
let assetsPromise: Promise<OcrAssets> | null = null
let progressListener: ((stage: string, progress: number) => void) | null = null

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function stageLabel(status: string): string {
  if (/loading tesseract core|initializing tesseract/i.test(status)) return '正在启动文字识别引擎'
  if (/loading language/i.test(status)) return '正在加载中文识别模型'
  if (/initializing api/i.test(status)) return '正在准备识别'
  if (/recognizing text/i.test(status)) return '正在识别文字'
  return '正在处理'
}

function report(stage: string, progress: number) {
  if (progressListener) progressListener(stage, progress)
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script')
    el.src = src
    el.async = true
    el.onload = () => resolve()
    el.onerror = () => reject(new Error('文字识别资源加载失败，请检查网络后重试。'))
    document.head.appendChild(el)
  })
}

/**
 * 按需加载识别内核、worker 脚本和中文模型。
 * 资源放在与页面同目录的 `ocr/` 下，使用 <script> 加载，这样在线访问和本地双击打开都能工作。
 */
function loadAssets(): Promise<OcrAssets> {
  if (window.__SHIJIE_OCR_CORE__ && window.__SHIJIE_OCR_WORKER__ && window.__SHIJIE_OCR_LANG__) {
    return Promise.resolve({
      core: window.__SHIJIE_OCR_CORE__,
      worker: window.__SHIJIE_OCR_WORKER__,
      lang: window.__SHIJIE_OCR_LANG__,
    })
  }
  if (!assetsPromise) {
    assetsPromise = (async () => {
      // 资源放在与页面同目录的 ocr/ 下；保留当前页面的查询参数（例如分享链接的 sharecode），
      // 否则线上分享网关会拒绝不带 sharecode 的资源请求。
      const search = window.location.search || ''
      const assetUrl = (name: string) => {
        const url = new URL(`ocr/${name}`, document.baseURI)
        url.search = search
        return url.href
      }
      report('正在加载文字识别引擎', 0.08)
      await loadScript(assetUrl('ocr-core.js'))
      report('正在加载文字识别引擎', 0.5)
      await loadScript(assetUrl('ocr-worker.js'))
      report('正在加载中文识别模型', 0.58)
      await loadScript(assetUrl('ocr-chi_sim.js'))
      report('正在加载中文识别模型', 0.92)
      if (!window.__SHIJIE_OCR_CORE__ || !window.__SHIJIE_OCR_WORKER__ || !window.__SHIJIE_OCR_LANG__) {
        throw new Error('文字识别资源不完整，请刷新页面后重试。')
      }
      return {
        core: window.__SHIJIE_OCR_CORE__,
        worker: window.__SHIJIE_OCR_WORKER__,
        lang: window.__SHIJIE_OCR_LANG__,
      }
    })().catch((error) => {
      assetsPromise = null
      throw error
    })
  }
  return assetsPromise
}

/**
 * 把识别内核、识别 worker 和中文模型拼成一个自包含的 worker 脚本（blob URL）。
 * 这样 worker 内部不再需要 importScripts 其他脚本，在 file:// 直接打开页面时也能工作。
 */
function buildWorkerUrl(assets: OcrAssets): string {
  const decoder = new TextDecoder('utf-8')
  const coreSource = decoder.decode(base64ToBytes(assets.core))
  const workerSource = decoder.decode(base64ToBytes(assets.worker))
  const prefix = `(function () {
  var LANG = ${JSON.stringify(assets.lang)};
  // 识别内核初始化时会打印一些无害的 “Parameter not found” 警告，过滤掉避免干扰控制台
  var nativeError = typeof console !== 'undefined' && console.error ? console.error.bind(console) : function () {};
  var nativeWarn = typeof console !== 'undefined' && console.warn ? console.warn.bind(console) : function () {};
  function filtered(original) {
    return function (message) {
      var text = String(message);
      if (text.indexOf('Parameter not found') !== -1) return;
      original.apply(null, arguments);
    };
  }
  if (typeof console !== 'undefined') { console.error = filtered(nativeError); console.warn = filtered(nativeWarn); }
  var nativeFetch = typeof self.fetch === 'function' ? self.fetch.bind(self) : null;
  self.fetch = function (url, options) {
    var target = String(url);
    if (target.indexOf('chi_sim.traineddata') !== -1) {
      var bin = atob(LANG);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      return Promise.resolve(new Response(bytes, { status: 200 }));
    }
    if (nativeFetch) return nativeFetch(url, options);
    return Promise.reject(new Error('offline'));
  };
})();
`
  return URL.createObjectURL(new Blob([`${prefix}\n${coreSource}\n;\n${workerSource}\n`], { type: 'application/javascript' }))
}

async function createWorker(): Promise<WorkerLike> {
  const assets = await loadAssets()
  const workerUrl = buildWorkerUrl(assets)
  return Tesseract.createWorker('chi_sim', 1, {
    workerPath: workerUrl,
    workerBlobURL: false,
    langPath: 'https://tessdata.offline.local',
    gzip: true,
    cacheMethod: 'none',
    logger: (message: { status?: string; progress?: number }) => {
      if (!progressListener || !message || !message.status) return
      const recognizing = /recognizing text/i.test(message.status)
      progressListener(stageLabel(message.status), recognizing ? Math.max(0, Math.min(1, message.progress ?? 0)) : 0)
    },
    errorHandler: (error: unknown) => {
      // 具体错误会在 recognize 的 Promise 里抛出，这里只做兜底，避免未捕获异常
      console.warn('[ocr]', error)
    },
  })
}

function getWorker(): Promise<WorkerLike> {
  if (!workerPromise) {
    workerPromise = createWorker().catch((error) => {
      workerPromise = null
      throw new Error(`文字识别引擎启动失败：${error instanceof Error ? error.message : String(error)}`)
    })
  }
  return workerPromise
}

interface RawLine {
  text?: string
  bbox?: BBox
}

/** 识别一张图片（canvas），返回按行组织的文字与位置 */
export async function recognizeCanvas(
  canvas: HTMLCanvasElement,
  onProgress?: (stage: string, progress: number) => void,
): Promise<OcrResult> {
  progressListener = onProgress ?? null
  try {
    const worker = await getWorker()
    const { data } = await worker.recognize(canvas, {}, { blocks: true, text: true })
    const lines: TextLine[] = []
    const blocks = (data.blocks as { paragraphs?: { lines?: RawLine[] }[] }[] | undefined) ?? []
    for (const block of blocks) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const line of paragraph.lines ?? []) {
          const text = cleanText(String(line.text ?? '').replace(/\s*\n+\s*/g, ' '))
          if (!text) continue
          const box = line.bbox
          lines.push({
            text,
            bbox: box ? { x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1 } : undefined,
          })
        }
      }
    }
    const rawText = String(data.text ?? '')
    if (!lines.length && rawText.trim()) {
      for (const raw of rawText.split('\n')) {
        const text = cleanText(raw)
        if (text) lines.push({ text })
      }
    }
    return {
      lines,
      width: canvas.width,
      height: canvas.height,
      text: rawText,
      confidence: Number(data.confidence ?? 0),
    }
  } finally {
    progressListener = null
  }
}
