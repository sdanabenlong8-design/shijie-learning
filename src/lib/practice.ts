import type { AppState, PracticeConfig, PracticeMode, PracticeQuestion, WrongQuestion } from '../types'
import { getKp, getKpLabel, getAllKpsInOrder, stageOfKp } from '../data/curriculum'
import { generateQuestions, recommendedCount } from './generator'
import { getDueWrongs, getOverallWeakest } from './analytics'

export function buildSingleKpConfig(
  _data: AppState,
  kpId: string,
  mode: Extract<PracticeMode, 'weakness' | 'similar' | 'lesson'>,
  sourceWrongId?: string,
): PracticeConfig {
  const kp = getKp(kpId)
  const sourceWrong = sourceWrongId ? _data.wrongs.find((w) => w.id === sourceWrongId) : undefined
  const count = recommendedCount(kpId)
  const excludeStems = sourceWrong ? [sourceWrong.stem] : []
  const questions = generateQuestions(kpId, count, { excludeStems })
  let title = `${kp.name} · 专项练习`
  if (mode === 'similar') title = `${kp.name} · 同类题巩固`
  if (mode === 'lesson') title = `${kp.name} · 引导练习`
  return {
    mode,
    title,
    subject: kp.subject,
    kpId,
    sourceWrongId,
    count: questions.length,
    questions,
  }
}

export function buildReviewConfig(data: AppState): PracticeConfig | null {
  const due = getDueWrongs(data).slice(0, 5)
  if (!due.length) return null
  const questions: PracticeQuestion[] = []
  const seenByKp = new Map<string, string[]>()
  for (const wrong of due) {
    const existing = seenByKp.get(wrong.kpId) ?? []
    const generated = generateQuestions(wrong.kpId, 1, { excludeStems: [wrong.stem, ...existing] })
    const question = generated[0]
    if (!question) continue
    const withOrigin: PracticeQuestion = { ...question, originWrongId: wrong.id }
    questions.push(withOrigin)
    seenByKp.set(wrong.kpId, [...existing, question.stem])
  }
  if (!questions.length) return null
  const subjects = new Set(questions.map((q) => q.subject))
  return {
    mode: 'review',
    title: `今日错题复习 · ${questions.length} 道`,
    subject: subjects.size === 1 ? questions[0].subject : 'mixed',
    kpId: questions[0].kpId,
    count: questions.length,
    questions,
  }
}

export function restartConfig(data: AppState, config: PracticeConfig): PracticeConfig {
  if (config.mode === 'review') {
    if (config.retryWrongIds?.length) {
      const list = data.wrongs.filter((wrong) => config.retryWrongIds?.includes(wrong.id))
      const retry = buildRetryConfig(data, list)
      if (retry) return retry
    }
    const next = buildReviewConfig(data)
    if (next) return next
    const stage = stageOfKp(config.kpId)
    const weakest = getOverallWeakest(data, stage)
    return buildSingleKpConfig(data, weakest?.kp.id ?? getAllKpsInOrder(stage)[0]?.id ?? 'math-word', 'weakness')
  }
  const mode = config.mode === 'lesson' ? 'lesson' : config.mode === 'similar' ? 'similar' : 'weakness'
  return buildSingleKpConfig(data, config.kpId, mode, config.sourceWrongId)
}

/** 错题重练：按传入的错题（通常是错题本当前筛选结果）每题生成一道同类题 */
export function buildRetryConfig(_data: AppState, wrongs: WrongQuestion[]): PracticeConfig | null {
  const list = wrongs.slice(0, 8)
  if (!list.length) return null
  const questions: PracticeQuestion[] = []
  const seenByKp = new Map<string, string[]>()
  for (const wrong of list) {
    const existing = seenByKp.get(wrong.kpId) ?? []
    const generated = generateQuestions(wrong.kpId, 1, { excludeStems: [wrong.stem, ...existing] })
    const question = generated[0]
    if (!question) continue
    questions.push({ ...question, originWrongId: wrong.id })
    seenByKp.set(wrong.kpId, [...existing, question.stem])
  }
  if (!questions.length) return null
  const subjects = new Set(questions.map((q) => q.subject))
  return {
    mode: 'review',
    title: `错题重练 · ${questions.length} 道`,
    subject: subjects.size === 1 ? questions[0].subject : 'mixed',
    kpId: questions[0].kpId,
    count: questions.length,
    questions,
    retryWrongIds: list.map((wrong) => wrong.id),
  }
}

export function configForWrong(data: AppState, wrong: WrongQuestion): PracticeConfig {
  return buildSingleKpConfig(data, wrong.kpId, 'similar', wrong.id)
}

export function modeLabel(mode: PracticeMode): string {
  if (mode === 'review') return '错题复习'
  if (mode === 'similar') return '同类题巩固'
  if (mode === 'lesson') return '引导练习'
  return '专项练习'
}

export function configSubtitle(config: PracticeConfig): string {
  if (config.mode === 'review') {
    if (config.retryWrongIds?.length) return '每题都来自你筛选出的错题，答对后自动更新复习计划'
    return '每题都来自到期错题，答对后自动更新复习计划'
  }
  if (config.mode === 'similar') return '围绕同一考点换数字、换情境，检验是不是真的会了'
  if (config.mode === 'lesson') return '先想再答，卡住时用提示搭个台阶'
  return `针对「${getKpLabel(config.kpId)}」的巩固练习`
}
