import type { WrongQuestion } from '../types'

/**
 * 错题去重检测：把题干规范化后计算相似度（支持中英文与 OCR 轻微误差），
 * 用来在单题、批量和图片/文件导入时提醒“这道题可能已经录过”。
 */

export interface DuplicateMatch {
  wrong: WrongQuestion
  similarity: number
}

/** 去掉题号、空白、标点与常见占位横线，只保留核心字符用于比对 */
export function normalizeStemForDedupe(raw: string): string {
  return String(raw ?? '')
    .replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toLowerCase()
    .replace(/^\s*(?:第?\s*\d{1,3}\s*[.．、)）]|[（(]\s*\d{1,3}\s*[)）])\s*/, '')
    .replace(/_{2,}/g, '')
    .replace(/[\s\u3000.,，。、;；:：!！?？"'“”‘’()（）[\]【】《》<>·—\-~～/\\|]+/g, '')
    .trim()
}

function toBigrams(text: string): Map<string, number> {
  const map = new Map<string, number>()
  for (let i = 0; i < text.length - 1; i += 1) {
    const gram = text.slice(i, i + 2)
    map.set(gram, (map.get(gram) ?? 0) + 1)
  }
  return map
}

/** 返回 0–1 之间的相似度；1 表示完全一致 */
export function stemSimilarity(a: string, b: string): number {
  const na = normalizeStemForDedupe(a)
  const nb = normalizeStemForDedupe(b)
  if (!na || !nb) return 0
  if (na === nb) return 1
  if (na.length < 4 || nb.length < 4) return 0

  const [shorter, longer] = na.length <= nb.length ? [na, nb] : [nb, na]
  if (shorter.length >= 10 && longer.includes(shorter)) {
    const ratio = shorter.length / longer.length
    if (ratio >= 0.72) return Math.min(0.98, ratio + 0.15)
  }

  const ba = toBigrams(na)
  const bb = toBigrams(nb)
  let shared = 0
  for (const [gram, countA] of ba) {
    const countB = bb.get(gram)
    if (countB) shared += Math.min(countA, countB)
  }
  const total = na.length - 1 + (nb.length - 1)
  return total > 0 ? (2 * shared) / total : 0
}

/**
 * 在已有错题里寻找最相似的一道；相似度达到 threshold（默认 0.72）即视为“疑似重复”。
 */
export function findDuplicateWrong(
  stem: string,
  existing: WrongQuestion[],
  excludeId?: string,
  threshold = 0.72,
): DuplicateMatch | null {
  if (!normalizeStemForDedupe(stem)) return null
  let best: DuplicateMatch | null = null
  for (const wrong of existing) {
    if (excludeId && wrong.id === excludeId) continue
    const sim = stemSimilarity(stem, wrong.stem)
    if (sim >= threshold && (!best || sim > best.similarity)) {
      best = { wrong, similarity: sim }
      if (sim >= 0.999) break
    }
  }
  return best
}
