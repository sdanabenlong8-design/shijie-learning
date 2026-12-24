import { unzipSync } from 'fflate'
import { cleanText, type TextLine } from './textLayout'

/**
 * 从 .docx（Word 2007+）中提取正文文字。
 * .docx 本质是一个 zip 包，正文在 word/document.xml 里，直接在浏览器本地解压读取。
 */

function paragraphText(paragraph: Element): string {
  let text = ''
  const nodes = paragraph.getElementsByTagName('*')
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i]
    const tag = node.tagName
    if (tag === 'w:t') text += node.textContent ?? ''
    else if (tag === 'w:tab') text += ' '
    else if (tag === 'w:br' || tag === 'w:cr') text += ' '
  }
  return text
}

function walkBlocks(node: Element, lines: TextLine[]) {
  const children = Array.from(node.children)
  for (const child of children) {
    const tag = child.tagName
    if (tag === 'w:p') {
      const text = cleanText(paragraphText(child))
      if (text) lines.push({ text })
    } else if (tag === 'w:tbl') {
      for (const row of Array.from(child.children)) {
        if (row.tagName !== 'w:tr') continue
        const cells: string[] = []
        for (const cell of Array.from(row.children)) {
          if (cell.tagName !== 'w:tc') continue
          const cellText = Array.from(cell.getElementsByTagName('w:p'))
            .map((p) => paragraphText(p).trim())
            .filter(Boolean)
            .join(' ')
          if (cellText) cells.push(cellText)
        }
        if (cells.length) lines.push({ text: cleanText(cells.join('  ')) })
      }
    } else if (tag === 'w:sdt') {
      const content = child.getElementsByTagName('w:sdtContent')[0]
      if (content) walkBlocks(content, lines)
    }
  }
}

export function extractDocxLines(buffer: ArrayBuffer): TextLine[] {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(new Uint8Array(buffer))
  } catch {
    throw new Error('无法打开这个 Word 文件，请确认它是 .docx 格式且没有损坏。')
  }
  const entry = files['word/document.xml']
  if (!entry) {
    throw new Error('没有在文件里找到 Word 正文，请确认文件是 .docx 格式（旧版 .doc 请先另存为 .docx）。')
  }
  const xml = new TextDecoder('utf-8').decode(entry)
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) {
    throw new Error('Word 文件内容解析失败，请尝试另存为新的 .docx 后再导入。')
  }
  const body = doc.getElementsByTagName('w:body')[0] ?? doc.documentElement
  const lines: TextLine[] = []
  walkBlocks(body, lines)
  return lines
}
