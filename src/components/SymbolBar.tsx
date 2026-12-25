import type { SubjectId } from '../types'

const MATH_SYMBOLS = ['²', '³', '√', 'π', '∈', '∅', '≤', '≥', '≠', '±', '×', '÷', '∞', '°']
const PHYSICS_SYMBOLS = ['²', '³', '√', 'π', 'θ', 'Δ', 'Ω', 'μ', 'λ', '°', '±', '×', '÷', '₀']
const CHEMISTRY_SYMBOLS = ['→', '⇌', '↑', '↓', '⁺', '⁻', '₂', '₃', '₄', '·', 'Δ', '℃', '＝', '±']
const BIOLOGY_SYMBOLS = ['×', '→', '♀', '♂', '₁', '₂', '⁺', '⁻', '％', '～', '：', '≤', '≥']
const ALL_SYMBOLS = ['²', '³', '√', 'π', 'θ', 'Δ', 'Ω', '°', '→', '⇌', '↑', '↓', '⁺', '⁻', '≤', '≥', '±', '×', '÷']

/** 在输入框/文本域当前光标处插入符号，并恢复光标位置 */
export function insertSymbolAtCursor(
  el: HTMLInputElement | HTMLTextAreaElement | null,
  currentValue: string,
  symbol: string,
  setValue: (next: string) => void,
) {
  if (!el) {
    setValue(currentValue + symbol)
    return
  }
  const start = el.selectionStart ?? currentValue.length
  const end = el.selectionEnd ?? currentValue.length
  const next = currentValue.slice(0, start) + symbol + currentValue.slice(end)
  setValue(next)
  const cursor = start + symbol.length
  requestAnimationFrame(() => {
    el.focus()
    try {
      el.setSelectionRange(cursor, cursor)
    } catch {
      // 忽略不支持 selectionRange 的输入类型
    }
  })
}

export default function SymbolBar({
  subject,
  onInsert,
  compact = false,
}: {
  subject?: SubjectId
  onInsert: (symbol: string) => void
  compact?: boolean
}) {
  const symbols =
    subject === 'physics'
      ? PHYSICS_SYMBOLS
      : subject === 'math'
        ? MATH_SYMBOLS
        : subject === 'chemistry'
          ? CHEMISTRY_SYMBOLS
          : subject === 'biology'
            ? BIOLOGY_SYMBOLS
            : ALL_SYMBOLS
  return (
    <div className={`symbol-bar ${compact ? 'is-compact' : ''}`} role="toolbar" aria-label="常用符号快捷输入">
      <span className="symbol-bar-label">符号</span>
      <div className="symbol-bar-list">
        {symbols.map((sym) => (
          <button
            key={sym}
            type="button"
            className="symbol-btn"
            aria-label={`插入符号 ${sym}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onInsert(sym)}
          >
            {sym}
          </button>
        ))}
      </div>
    </div>
  )
}
