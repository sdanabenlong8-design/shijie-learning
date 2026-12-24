import * as pdfjs from 'pdfjs-dist'
import { cleanText, type TextLine } from './textLayout'

/**
 * 读取 PDF：优先提取文字层；扫描版页面（没有文字层）由调用方渲染成图片后交给 OCR。
 * PDF 解析完全在浏览器本地完成，不上传文件。
 */

let workerConfigured = false

function setupWorker() {
  if (workerConfigured) return
  // PDF 解析 worker 体积较大（约 1.4MB），不内嵌进首屏，放在同目录的 pdf/ 下按需加载；
  // 保留当前页面的查询参数（分享链接的 sharecode），否则线上网关会拒绝不带 sharecode 的请求。
  const url = new URL('pdf/pdf.worker.min.js', document.baseURI)
  url.search = window.location.search || ''
  pdfjs.GlobalWorkerOptions.workerSrc = url.href
  workerConfigured = true
}

export interface PdfPageHandle {
  lines: TextLine[]
  charCount: number
  width: number
  height: number
  /** 把这一页渲染成 canvas（最长边不超过 maxWidth），用于扫描页 OCR */
  renderToCanvas: (maxWidth: number) => Promise<HTMLCanvasElement>
}

export interface PdfDocumentHandle {
  numPages: number
  readPage: (pageNumber: number) => Promise<PdfPageHandle>
  close: () => Promise<void>
}

interface RawTextItem {
  str?: string
  transform?: number[]
  width?: number
  height?: number
  hasEOL?: boolean
}

function itemsToLines(items: unknown[]): TextLine[] {
  const rows: { y: number; size: number; parts: { x: number; endX: number; str: string }[] }[] = []
  for (const raw of items) {
    const item = raw as RawTextItem
    if (typeof item.str !== 'string' || !item.transform) continue
    const x = item.transform[4] ?? 0
    const y = item.transform[5] ?? 0
    const size = Math.abs(item.transform[3] ?? item.height ?? 12) || 12
    const str = item.str
    if (!str) continue
    let row = rows[rows.length - 1]
    if (!row || Math.abs(row.y - y) > Math.max(2.5, size * 0.45)) {
      row = { y, size, parts: [] }
      rows.push(row)
    }
    row.parts.push({ x, endX: x + (item.width ?? 0), str })
  }

  const lines: TextLine[] = []
  for (const row of rows) {
    const parts = [...row.parts].sort((a, b) => a.x - b.x)
    let text = ''
    let prevEnd: number | null = null
    for (const part of parts) {
      if (prevEnd !== null) {
        const gap = part.x - prevEnd
        const bothLatin = /[A-Za-z0-9.,;:!?)]$/.test(text) && /^[A-Za-z0-9(]/.test(part.str)
        if (gap > row.size * 0.22 && bothLatin && !/\s$/.test(text) && !/^\s/.test(part.str)) text += ' '
      }
      text += part.str
      prevEnd = part.endX
    }
    const cleaned = cleanText(text)
    if (cleaned) lines.push({ text: cleaned })
  }
  return lines
}

export async function openPdf(file: File): Promise<PdfDocumentHandle> {
  setupWorker()
  const data = new Uint8Array(await file.arrayBuffer())
  const loadingTask = pdfjs.getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: true,
  })
  let doc: pdfjs.PDFDocumentProxy
  try {
    doc = await loadingTask.promise
  } catch (error) {
    const name = (error as { name?: string } | null)?.name
    if (name === 'PasswordException') throw new Error('这个 PDF 设置了打开密码，请先解除密码后再导入。')
    if (name === 'InvalidPDFException') throw new Error('这个 PDF 文件已损坏或格式不正确，无法读取。')
    throw new Error(`PDF 读取失败：${error instanceof Error ? error.message : String(error)}`)
  }

  return {
    numPages: doc.numPages,
    async readPage(pageNumber: number): Promise<PdfPageHandle> {
      const page = await doc.getPage(pageNumber)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const lines = itemsToLines(content.items as unknown[])
      const charCount = lines.reduce((sum, line) => sum + line.text.replace(/\s/g, '').length, 0)
      return {
        lines,
        charCount,
        width: viewport.width,
        height: viewport.height,
        async renderToCanvas(maxWidth: number): Promise<HTMLCanvasElement> {
          const scale = Math.min(2.4, maxWidth / Math.max(1, viewport.width))
          const scaled = page.getViewport({ scale })
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(scaled.width))
          canvas.height = Math.max(1, Math.round(scaled.height))
          const ctx = canvas.getContext('2d')
          if (!ctx) throw new Error('当前浏览器无法渲染 PDF 页面')
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          await page.render({ canvasContext: ctx, viewport: scaled, background: '#ffffff' }).promise
          return canvas
        },
      }
    },
    async close() {
      await doc.destroy()
    },
  }
}
