export interface BBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface TextLine {
  text: string
  bbox?: BBox
}

export interface QuestionBlock {
  text: string
  lines: TextLine[]
  bbox?: BBox
  number?: number
}

const CJK = '\\u3000-\\u303f\\u4e00-\\u9fff\\uff00-\\uffef'
const SPACE_BETWEEN_CJK = new RegExp(`([${CJK}])[ \\t]+(?=[${CJK}])`, 'g')
const SPACE_CJK_BEFORE_ALNUM = new RegExp(`([${CJK}])[ \\t]+(?=[0-9A-Za-z])`, 'g')
const SPACE_ALNUM_BEFORE_CJK = new RegExp(`([0-9A-Za-z])[ \\t]+(?=[${CJK}])`, 'g')
const SPACE_CJK_BEFORE_PUNCT = new RegExp(`([${CJK}])[ \\t]+(?=[()\\[\\]{}<>:;,.!?])`, 'g')
const SPACE_PUNCT_BEFORE_CJK = new RegExp(`([()\\[\\]{}<>:;,.!?])[ \\t]+(?=[${CJK}])`, 'g')

/**
 * 清理 OCR / PDF / Word 抽取出来的文字：
 * - 全角字母数字转半角
 * - 去掉汉字之间、汉字与标点之间被识别工具插入的多余空格（“三 、 解 答题” → “三、解答题”）
 * - 保留英文单词之间的空格
 */
export function cleanText(input: string): string {
  let text = String(input ?? '')
    .replace(/\r/g, '')
    .replace(/[\u00a0\u3000]/g, ' ')
    .replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
  for (let round = 0; round < 2; round += 1) {
    text = text
      .replace(SPACE_BETWEEN_CJK, '$1')
      .replace(SPACE_CJK_BEFORE_ALNUM, '$1')
      .replace(SPACE_ALNUM_BEFORE_CJK, '$1')
      .replace(SPACE_CJK_BEFORE_PUNCT, '$1')
      .replace(SPACE_PUNCT_BEFORE_CJK, '$1')
  }
  return text.replace(/[ \t]{2,}/g, ' ').trim()
}

function unionBBox(lines: TextLine[]): BBox | undefined {
  let box: BBox | undefined
  for (const line of lines) {
    if (!line.bbox) continue
    if (!box) {
      box = { ...line.bbox }
    } else {
      box.x0 = Math.min(box.x0, line.bbox.x0)
      box.y0 = Math.min(box.y0, line.bbox.y0)
      box.x1 = Math.max(box.x1, line.bbox.x1)
      box.y1 = Math.max(box.y1, line.bbox.y1)
    }
  }
  return box
}

const QUESTION_START = /^(?:第\s*)?(\d{1,2})\s*[.．、)）]\s*(?!\d)(.*)$/
const PAREN_START = /^[（(]\s*(\d{1,2})\s*[)）]\s*(.*)$/
const SECTION_HEADER = /^[一二三四五六七八九十]+\s*[、.．]/
const OPTION_START = /^[A-D]\s*[.．、)）]\s*/
const ANSWER_KEY = /^\s*(?:\d{1,2}\s*[.．、]?\s*[A-D](?:\s+\d{1,2}\s*[.．、]?\s*[A-D]){2,}|\d{1,2}\s*[-~—]\s*\d{1,2}\s*[A-D]{2,})\s*$/

function matchQuestionStart(text: string): { num: number; rest: string } | null {
  const plain = QUESTION_START.exec(text)
  if (plain) return { num: Number(plain[1]), rest: plain[2].trim() }
  const paren = PAREN_START.exec(text)
  if (paren) return { num: Number(paren[1]), rest: paren[2].trim() }
  return null
}

/** 把同一道题的多行合并成一段文本：选项单独成行，其余按中英文规则拼接。 */
export function joinBlockLines(rawLines: string[]): string {
  const out: string[] = []
  for (const raw of rawLines) {
    const line = raw.trim()
    if (!line) continue
    if (!out.length) {
      out.push(line)
      continue
    }
    const prev = out[out.length - 1]
    if (OPTION_START.test(line) || SECTION_HEADER.test(line) || /[。？！?!：:；;）)]$/.test(prev)) {
      out.push(line)
    } else if (/[\u4e00-\u9fff，、；：]$/.test(prev) && /^[\u4e00-\u9fff，、；：]/.test(line)) {
      out[out.length - 1] = prev + line
    } else {
      out[out.length - 1] = `${prev} ${line}`
    }
  }
  return out.join('\n')
}

/**
 * 把识别出的文字行按题号切分成一道道题。
 * 支持 “1. / 1、 / 1． / 1) / （1）” 等题号；没有题号时整段作为一道题。
 */
export function groupQuestionBlocks(rawLines: TextLine[]): QuestionBlock[] {
  const lines = rawLines
    .map((line) => ({ ...line, text: cleanText(line.text) }))
    .filter((line) => line.text.length > 0 && !ANSWER_KEY.test(line.text))
  if (!lines.length) return []

  const starts: { index: number; num: number; rest: string }[] = []
  let prev = 0
  for (let i = 0; i < lines.length; i += 1) {
    const match = matchQuestionStart(lines[i].text)
    if (!match) continue
    const { num } = match
    const accept = starts.length === 0 ? num >= 1 && num <= 300 : num > prev && num <= prev + 2
    if (!accept) continue
    starts.push({ index: i, num, rest: match.rest })
    prev = num
  }

  if (!starts.length) {
    const text = joinBlockLines(lines.map((line) => line.text))
    if (!text || text.replace(/\s/g, '').length < 2) return []
    return [{ text, lines, bbox: unionBBox(lines) }]
  }

  const leading = lines.slice(0, starts[0].index)
  // 第一题之前通常是大标题 / 章节说明；只有明显像一道题（带括号或问号）时才并入第一题
  const leadingIsContent = leading.some((line) => /[（(]\s*[）)]|[？?]\s*$/.test(line.text))

  const blocks: QuestionBlock[] = []
  for (let k = 0; k < starts.length; k += 1) {
    const start = starts[k]
    const end = k + 1 < starts.length ? starts[k + 1].index : lines.length
    const body: TextLine[] = []
    if (k === 0 && leadingIsContent) body.push(...leading)
    if (start.rest) body.push({ ...lines[start.index], text: start.rest })
    for (const line of lines.slice(start.index + 1, end)) {
      // 章节说明（如“二、填空题（本大题共 4 小题）”）不属于上一题的题干
      if (SECTION_HEADER.test(line.text) && !OPTION_START.test(line.text)) continue
      body.push(line)
    }
    const text = joinBlockLines(body.map((line) => line.text))
    const compact = text.replace(/\s/g, '')
    if (compact.length < 4) continue
    if (ANSWER_KEY.test(text)) continue
    blocks.push({ text, lines: body, bbox: unionBBox(body), number: start.num })
  }
  return blocks
}

/** 从纯文本（txt / 粘贴）按行切题 */
export function textToLines(text: string): TextLine[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => ({ text: line }))
}
