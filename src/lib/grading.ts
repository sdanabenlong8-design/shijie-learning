import type { PracticeQuestion } from '../types'
import { extractChoiceLetter, isNumericEqual, normalizeAnswer } from './utils'

export function isAnswerCorrect(question: PracticeQuestion, rawInput: string): boolean {
  const input = rawInput ?? ''
  if (question.type === 'choice') {
    return extractChoiceLetter(input) === extractChoiceLetter(question.answer)
  }
  if (question.numeric) {
    const candidates = [question.answer, ...(question.accepted ?? [])]
    if (candidates.some((candidate) => isNumericEqual(input, candidate))) return true
  }
  const normalized = normalizeAnswer(input)
  if (!normalized) return false
  const targets = [question.answer, ...(question.accepted ?? [])].map((item) => normalizeAnswer(item))
  return targets.includes(normalized)
}

export function choiceLetter(index: number): string {
  return String.fromCharCode(65 + index)
}

export function choiceIndex(letter: string): number {
  return letter.toUpperCase().charCodeAt(0) - 65
}

export function describeAnswer(question: PracticeQuestion): string {
  if (question.type === 'choice') {
    const letter = extractChoiceLetter(question.answer)
    const idx = letter.charCodeAt(0) - 65
    const option = question.options?.[idx]
    return option ? `${letter}. ${option}` : letter
  }
  return question.unit ? `${question.answer} ${question.unit}` : question.answer
}

export function describeGiven(question: PracticeQuestion, given: string): string {
  const trimmed = given.trim()
  if (!trimmed) return '未作答'
  if (question.type === 'choice') {
    const letter = extractChoiceLetter(trimmed)
    const idx = letter.charCodeAt(0) - 65
    const option = question.options?.[idx]
    return option ? `${letter}. ${option}` : letter
  }
  return trimmed
}

export function normalizeUserAnswer(question: PracticeQuestion, raw: string): string {
  if (question.type === 'choice') return extractChoiceLetter(raw)
  return raw.trim()
}
