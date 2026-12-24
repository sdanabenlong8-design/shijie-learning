import type { Difficulty, ErrorReason, QuestionType, Stage, SubjectId } from '../types'
import { parseWrongBlock, suggestKp, toChoiceLetter } from './matcher'
import { uid } from './utils'
import {
  cleanText,
  groupQuestionBlocks,
  textToLines,
  type BBox,
  type QuestionBlock,
  type TextLine,
} from './textLayout'
import { recognizeCanvas } from './ocr'
import { openPdf } from './pdf'
import { extractDocxLines } from './docx'
import { enhanceForOcr } from './imageEnhance'

export type FileKind = 'image' | 'pdf' | 'docx' | 'doc' | 'text' | 'unknown'

export interface FileDraft {
  id: string
  subject: SubjectId
  kpId: string
  type: QuestionType
  stem: string
  /** 固定 4 个位置，未填的为空字符串 */
  options: string[]
  studentAnswer: string
  correctAnswer: string
  errorReasons: ErrorReason[]
  difficulty: Difficulty
  analysis?: string
  source: string
  imageDataUrl?: string
  errors: string[]
  fromFile: string
  page?: number
}

export interface FileProgress {
  fileName: string
  stage: string
  /** 0–1；null 表示无法估计进度 */
  progress: number | null
}

export interface FileImportResult {
  kind: FileKind
  drafts: FileDraft[]
  notes: string[]
}

export function detectFileKind(file: File): FileKind {
  const name = file.name.toLowerCase()
  const type = (file.type || '').toLowerCase()
  if (type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif|heic)$/i.test(name)) return 'image'
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (name.endsWith('.docx')) return 'docx'
  if (name.endsWith('.doc')) return 'doc'
  if (type.startsWith('text/') || /\.(txt|md)$/i.test(name)) return 'text'
  return 'unknown'
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D']

export function padOptions(options?: string[]): string[] {
  return OPTION_LETTERS.map((_, index) => options?.[index] ?? '')
}

export function filledOptionCount(options: string[]): number {
  let last = -1
  options.forEach((option, index) => {
    if (option.trim()) last = index
  })
  return last + 1
}

export function validateDraft(draft: Pick<FileDraft, 'stem' | 'correctAnswer' | 'type' | 'options'>): string[] {
  const errors: string[] = []
  if (!draft.stem.trim()) errors.push('缺少题目内容')
  if (!draft.correctAnswer.trim()) errors.push('缺少正确答案')
  if (draft.type === 'choice') {
    const count = filledOptionCount(draft.options)
    if (count < 2) errors.push('选择题至少保留 A、B 两个选项')
    for (let i = 0; i < count; i += 1) {
      if (!draft.options[i]?.trim()) errors.push(`选项 ${OPTION_LETTERS[i]} 不能留空`)
    }
    const answer = draft.correctAnswer.trim()
    if (answer && !/^[A-D]$/.test(answer)) errors.push('选择题的正确答案请填 A、B、C 或 D')
    if (/^[A-D]$/.test(answer) && answer.charCodeAt(0) - 65 >= Math.max(2, count)) errors.push('正确答案超出了已填写的选项范围')
  }
  return errors
}

/* --------------------------------- 图片处理 --------------------------------- */

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('无法读取这张图片。请换成 JPG 或 PNG 图片；如果是 iPhone 的 HEIC 照片，请先在相册里导出为 JPG 再导入。'))
    img.src = url
  })
}

export async function fileToCanvas(file: File, maxSide = 1800): Promise<HTMLCanvasElement> {
  if (detectFileKind(file) !== 'image') throw new Error('请选择图片文件（JPG、PNG、WebP）')
  if (file.size > 15 * 1024 * 1024) throw new Error('图片不能超过 15MB，请裁剪或压缩后再导入。')
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImageFromUrl(url)
    const width = img.naturalWidth || img.width
    const height = img.naturalHeight || img.height
    if (!width || !height) throw new Error('无法读取这张图片的尺寸，请换一张图片试试。')
    const scale = Math.min(1, maxSide / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('当前浏览器无法处理图片')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** 把 canvas 的某个区域（按题目位置裁剪）压成 JPEG dataURL，作为原题附件保存 */
function canvasRegionToDataUrl(source: HTMLCanvasElement, box: BBox | undefined, maxWidth = 900, quality = 0.7): string {
  const pad = 16
  let sx = 0
  let sy = 0
  let sw = source.width
  let sh = source.height
  if (box) {
    const x0 = Math.max(0, Math.floor(box.x0 - pad))
    const y0 = Math.max(0, Math.floor(box.y0 - pad))
    const x1 = Math.min(source.width, Math.ceil(box.x1 + pad))
    const y1 = Math.min(source.height, Math.ceil(box.y1 + pad))
    if (x1 - x0 > 24 && y1 - y0 > 16) {
      sx = x0
      sy = y0
      sw = x1 - x0
      sh = y1 - y0
    }
  }
  const scale = Math.min(1, maxWidth / Math.max(1, sw))
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(sw * scale))
  out.height = Math.max(1, Math.round(sh * scale))
  const ctx = out.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, out.width, out.height)
  return out.toDataURL('image/jpeg', quality)
}

/* --------------------------------- 文字 → 草稿 --------------------------------- */

const TAG_SPLIT = /【\s*(答案|参考答案|正确答案|解析|详解|分析|考点|专题|知识点|来源|难度|题型)\s*】/g
const ANSWER_LINE = /^(?:【\s*(?:参考|正确)?答案\s*】\s*[:：]?|(?:参考|正确)?答案\s*[:：])\s*(.*)$/
const ANALYSIS_LINE = /^(?:【\s*(?:解析|详解|分析)\s*】\s*[:：]?|(?:解析|详解|分析)\s*[:：])\s*(.*)$/
const TAG_ONLY_LINE = /^【\s*(?:考点|专题|知识点|来源|难度|题型)\s*】/
const CHOSEN_ANSWER = /(?:(?:故|所以|因此|应)\s*选|答案(?:是|为|选)?)\s*[:：]?\s*([A-D])(?![A-Za-z])/

function splitRecognizedText(text: string): string[] {
  return text
    .replace(/([）)。])\s*(答案|解析|详解)\s*[:：]/g, '$1\n$2：')
    .replace(TAG_SPLIT, '\n【$1】')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function buildDraft(
  block: QuestionBlock,
  ctx: { stage: Stage; index: number; source: string; imageDataUrl?: string; page?: number },
): FileDraft {
  const stemLines: string[] = []
  let correct = ''
  let analysis = ''
  let inAnalysis = false
  let pendingAnswer = false

  for (const line of splitRecognizedText(block.text)) {
    if (pendingAnswer) {
      if (!correct) correct = line.trim()
      pendingAnswer = false
      continue
    }
    const answerMatch = ANSWER_LINE.exec(line)
    if (answerMatch) {
      const value = answerMatch[1].trim()
      if (value) {
        if (!correct) correct = value
      } else {
        pendingAnswer = true
      }
      continue
    }
    const analysisMatch = ANALYSIS_LINE.exec(line)
    if (analysisMatch) {
      inAnalysis = true
      if (analysisMatch[1].trim()) analysis += (analysis ? '\n' : '') + analysisMatch[1].trim()
      continue
    }
    if (TAG_ONLY_LINE.test(line)) continue
    if (inAnalysis) {
      analysis += (analysis ? '\n' : '') + line
      continue
    }
    stemLines.push(line)
  }

  let stemText = stemLines.join('\n').trim()
  const chosen = CHOSEN_ANSWER.exec(stemText)
  if (chosen) {
    if (!correct) correct = chosen[1]
    stemText = stemText.replace(/(?:(?:故|所以|因此|应)\s*选|答案(?:是|为|选)?)\s*[:：]?\s*[A-D](?![A-Za-z])\s*[。.]?/g, '').trim()
  }

  const parsed = parseWrongBlock(stemText, ctx.index, ctx.stage)
  const type: QuestionType = parsed.type
  const options = type === 'choice' ? padOptions(parsed.options) : padOptions([])
  let answer = correct.trim()
  if (type === 'choice' && answer) answer = toChoiceLetter(answer, options)

  const draft: FileDraft = {
    id: uid('draft'),
    subject: parsed.subject,
    kpId: parsed.kpId,
    type,
    stem: stemText ? parsed.stem : '',
    options,
    studentAnswer: '',
    correctAnswer: answer,
    errorReasons: [],
    difficulty: parsed.difficulty,
    analysis: analysis.trim() || undefined,
    source: ctx.source,
    imageDataUrl: ctx.imageDataUrl,
    errors: [],
    fromFile: ctx.source,
    page: ctx.page,
  }
  draft.errors = validateDraft(draft)
  return draft
}

function buildDrafts(
  blocks: QuestionBlock[],
  ctx: { stage: Stage; source: string; page?: number; imageFor?: (block: QuestionBlock) => string | undefined },
): FileDraft[] {
  return blocks.map((block, index) =>
    buildDraft(block, {
      stage: ctx.stage,
      index,
      source: ctx.source,
      page: ctx.page,
      imageDataUrl: ctx.imageFor ? ctx.imageFor(block) : undefined,
    }),
  )
}

/* --------------------------------- 各类文件 --------------------------------- */

async function handleImage(file: File, stage: Stage, onProgress: (p: FileProgress) => void): Promise<FileImportResult> {
  onProgress({ fileName: file.name, stage: '正在读取图片', progress: null })
  const canvas = await fileToCanvas(file, 1800)
  onProgress({ fileName: file.name, stage: '正在增强图片清晰度', progress: null })
  // 识别前先做灰度、去阴影和对比度增强，提高拍照/截图的识别率；保存的原题图仍用彩色原图
  const enhanced = enhanceForOcr(canvas)
  const ocr = await recognizeCanvas(enhanced, (stageLabel, progress) => {
    onProgress({ fileName: file.name, stage: stageLabel, progress })
  })
  const blocks = groupQuestionBlocks(ocr.lines)
  if (!blocks.length) {
    return {
      kind: 'image',
      drafts: [],
      notes: [`「${file.name}」里没有识别到文字。请换一张光线充足、正对题目、文字清晰的照片再试。`],
    }
  }
  const drafts = buildDrafts(blocks, {
    stage,
    source: `图片识别 · ${file.name}`,
    imageFor: (block) => canvasRegionToDataUrl(canvas, block.bbox),
  })
  return { kind: 'image', drafts, notes: [] }
}

const MAX_PDF_PAGES = 30
const MAX_OCR_PAGES = 8

async function handlePdf(file: File, stage: Stage, onProgress: (p: FileProgress) => void): Promise<FileImportResult> {
  if (file.size > 60 * 1024 * 1024) throw new Error('PDF 不能超过 60MB，请拆分后再导入。')
  onProgress({ fileName: file.name, stage: '正在打开 PDF', progress: null })
  const handle = await openPdf(file)
  const notes: string[] = []
  const drafts: FileDraft[] = []
  try {
    const total = Math.min(handle.numPages, MAX_PDF_PAGES)
    if (handle.numPages > MAX_PDF_PAGES) notes.push(`PDF 共 ${handle.numPages} 页，本次只读取了前 ${MAX_PDF_PAGES} 页。`)
    let ocrPages = 0
    let skippedOcrPages = 0
    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      onProgress({ fileName: file.name, stage: `正在读取第 ${pageNumber}/${total} 页`, progress: (pageNumber - 1) / total })
      const page = await handle.readPage(pageNumber)
      let lines: TextLine[] = page.lines
      if (page.charCount < 12) {
        // 扫描版页面：渲染成图片后做文字识别
        if (ocrPages >= MAX_OCR_PAGES) {
          skippedOcrPages += 1
          continue
        }
        ocrPages += 1
        onProgress({ fileName: file.name, stage: `第 ${pageNumber}/${total} 页是扫描图片，准备识别文字`, progress: null })
        const canvas = await page.renderToCanvas(1800)
        const enhanced = enhanceForOcr(canvas)
        const ocr = await recognizeCanvas(enhanced, (stageLabel, progress) => {
          onProgress({ fileName: file.name, stage: `第 ${pageNumber}/${total} 页 · ${stageLabel}`, progress })
        })
        lines = ocr.lines
      }
      const blocks = groupQuestionBlocks(lines)
      drafts.push(...buildDrafts(blocks, { stage, source: `PDF 导入 · ${file.name}`, page: pageNumber }))
    }
    if (ocrPages > 0) notes.push(`有 ${ocrPages} 页是扫描图片，已用文字识别读取；数学公式和符号可能有偏差，请对照原文件核对后再导入。`)
    if (skippedOcrPages > 0) notes.push(`另有 ${skippedOcrPages} 页扫描图片因页数较多未识别，可拆分 PDF 后分批导入。`)
    if (!drafts.length) notes.push(`没有在「${file.name}」里找到可识别的题目文字。如果它是扫描件，请尝试把页面截图后按图片导入。`)
  } finally {
    await handle.close()
  }
  return { kind: 'pdf', drafts, notes }
}

async function handleDocx(file: File, stage: Stage, onProgress: (p: FileProgress) => void): Promise<FileImportResult> {
  if (file.size > 30 * 1024 * 1024) throw new Error('Word 文件不能超过 30MB，请拆分后再导入。')
  onProgress({ fileName: file.name, stage: '正在读取 Word 文档', progress: null })
  const lines = extractDocxLines(await file.arrayBuffer())
  const blocks = groupQuestionBlocks(lines)
  const drafts = buildDrafts(blocks, { stage, source: `Word 导入 · ${file.name}` })
  const notes = drafts.length ? [] : [`没有在「${file.name}」里找到可识别的题目。请确认文档里的题目是可选中的文字（图片形式的题目请截图后按图片导入）。`]
  return { kind: 'docx', drafts, notes }
}

async function handleText(file: File, stage: Stage, onProgress: (p: FileProgress) => void): Promise<FileImportResult> {
  if (file.size > 5 * 1024 * 1024) throw new Error('文本文件不能超过 5MB。')
  onProgress({ fileName: file.name, stage: '正在读取文本', progress: null })
  const lines = textToLines(await file.text())
  const blocks = groupQuestionBlocks(lines)
  const drafts = buildDrafts(blocks, { stage, source: `文本导入 · ${file.name}` })
  const notes = drafts.length ? [] : [`「${file.name}」里没有找到可识别的题目。`]
  return { kind: 'text', drafts, notes }
}

export async function importFile(
  file: File,
  options: { stage: Stage; onProgress?: (progress: FileProgress) => void },
): Promise<FileImportResult> {
  const onProgress = options.onProgress ?? (() => {})
  const kind = detectFileKind(file)
  switch (kind) {
    case 'image':
      return handleImage(file, options.stage, onProgress)
    case 'pdf':
      return handlePdf(file, options.stage, onProgress)
    case 'docx':
      return handleDocx(file, options.stage, onProgress)
    case 'text':
      return handleText(file, options.stage, onProgress)
    case 'doc':
      throw new Error('暂不支持旧版 .doc 文件。请在 Word 中打开后“另存为” .docx 格式，再重新导入。')
    default:
      throw new Error('不支持的文件类型。请选择图片（JPG / PNG / WebP）、PDF、Word（.docx）或 TXT 文件。')
  }
}

/** 在草稿里切换学科时重新匹配考点 */
export function suggestDraftKp(draft: Pick<FileDraft, 'stem' | 'options' | 'analysis'>, subject: SubjectId, stage: Stage): string {
  return suggestKp(subject, `${draft.stem}\n${draft.options.join(' ')}\n${draft.analysis ?? ''}`, stage)
}

export { cleanText }
