import type { ReactNode } from 'react'

const SUP_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
}

const SUB_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
}

/**
 * 轻量数学/物理公式排版组件（零外部依赖）：
 * - 将 Unicode 上下标（如 v₀、x²、10⁻⁶）渲染为清晰的 <sub>/<sup>，避免不同系统字体基线偏移
 * - 将 √(expr) 渲染为带顶横线的根号样式
 */
export default function RichText({ text, className }: { text: string; className?: string }) {
  const nodes: ReactNode[] = []
  let i = 0
  let buf = ''
  const flush = () => {
    if (buf) {
      nodes.push(buf)
      buf = ''
    }
  }

  while (i < text.length) {
    const ch = text[i]
    if (ch === '√' && text[i + 1] === '(') {
      let depth = 1
      let j = i + 2
      while (j < text.length && depth > 0) {
        if (text[j] === '(') depth += 1
        else if (text[j] === ')') depth -= 1
        j += 1
      }
      if (depth === 0) {
        flush()
        const inner = text.slice(i + 2, j - 1)
        nodes.push(
          <span key={`r-${i}`} className="rt-sqrt">
            <span className="rt-sqrt-sign" aria-hidden="true">√</span>
            <span className="rt-sqrt-body">
              <RichText text={inner} />
            </span>
          </span>,
        )
        i = j
        continue
      }
    }
    if (ch in SUP_MAP) {
      flush()
      let exp = ''
      while (i < text.length && text[i] in SUP_MAP) {
        exp += SUP_MAP[text[i]]
        i += 1
      }
      nodes.push(<sup key={`sup-${i}`} className="rt-sup">{exp}</sup>)
      continue
    }
    if (ch in SUB_MAP) {
      flush()
      let sub = ''
      while (i < text.length && text[i] in SUB_MAP) {
        sub += SUB_MAP[text[i]]
        i += 1
      }
      nodes.push(<sub key={`sub-${i}`} className="rt-sub">{sub}</sub>)
      continue
    }
    buf += ch
    i += 1
  }
  flush()

  return className ? <span className={className}>{nodes}</span> : <>{nodes}</>
}
