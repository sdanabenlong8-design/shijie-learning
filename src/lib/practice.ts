import type { AppState, Difficulty, PracticeConfig, PracticeMode, PracticeQuestion, SubjectId, WrongQuestion } from '../types'
import { SUBJECTS, SUBJECT_ORDER } from '../data/subjects'
import { getKp, getKpLabel, getAllKpsInOrder, getSubjectKpsInOrder, stageOfKp } from '../data/curriculum'
import { generateQuestions, recommendedCount } from './generator'
import { getDueWrongs, getOverallWeakest, computeKpStat } from './analytics'
import { shuffle } from './mathHelpers'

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
  if (config.quizSpec) {
    return buildCustomQuizConfig(data, config.quizSpec)
  }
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

export interface CustomQuizOptions {
  subject: 'all' | SubjectId
  count: number
  difficulty: 0 | Difficulty
  timeLimitMin: number
}

/** 自主组卷 / 限时小测：从对应学科考点池均衡抽取题目，可按难度倾向优先筛选 */
export function buildCustomQuizConfig(_data: AppState, opts: CustomQuizOptions): PracticeConfig {
  const targetCount = Math.max(1, Math.min(30, opts.count || 10))
  const poolKps = (() => {
    if (opts.subject !== 'all') return shuffle(getSubjectKpsInOrder(opts.subject, 'senior'))
    // 六科综合时按学科轮询交错排布，保证任意题量都能均衡覆盖数/语/英/物/化/生
    const buckets = SUBJECT_ORDER.map((id) => shuffle(getSubjectKpsInOrder(id, 'senior')))
    const maxLen = Math.max(...buckets.map((b) => b.length))
    const interleaved = []
    for (let i = 0; i < maxLen; i += 1) {
      for (const bucket of buckets) {
        if (bucket[i]) interleaved.push(bucket[i])
      }
    }
    return interleaved
  })()

  const seen = new Set<string>()
  const picked: PracticeQuestion[] = []

  // 第一轮：优先从各考点轮流抽取符合目标难度的题目，保证覆盖面均衡
  const perKpTry = opts.difficulty === 0 ? 1 : 4
  let guard = 0
  while (picked.length < targetCount && guard < 4) {
    guard += 1
    for (const kp of poolKps) {
      if (picked.length >= targetCount) break
      const candidates = generateQuestions(kp.id, perKpTry, {
        excludeStems: Array.from(seen),
      })
      const preferred =
        opts.difficulty === 0
          ? candidates
          : candidates.filter((q) => q.difficulty === opts.difficulty)
      const chosen = preferred[0] ?? (guard >= 2 ? candidates[0] : undefined)
      if (chosen && !seen.has(chosen.stem.trim())) {
        seen.add(chosen.stem.trim())
        picked.push(chosen)
      }
    }
  }

  const label = opts.subject === 'all' ? '六科综合' : `高中${SUBJECTS[opts.subject].name}`
  const timeSuffix = opts.timeLimitMin > 0 ? ` · ${opts.timeLimitMin} 分钟` : ''
  return {
    mode: 'practice',
    title: `${label}小测 · ${picked.length} 道${timeSuffix}`,
    subject: opts.subject === 'all' ? 'mixed' : opts.subject,
    kpId: picked[0]?.kpId ?? poolKps[0]?.id ?? 'smath-func',
    count: picked.length,
    questions: picked,
    timeLimitSec: opts.timeLimitMin > 0 ? opts.timeLimitMin * 60 : undefined,
    quizSpec: { ...opts },
  }
}

export function configForWrong(data: AppState, wrong: WrongQuestion): PracticeConfig {
  return buildSingleKpConfig(data, wrong.kpId, 'similar', wrong.id)
}

export function modeLabel(mode: PracticeMode): string {
  if (mode === 'review') return '错题复习'
  if (mode === 'similar') return '同类题巩固'
  if (mode === 'lesson') return '引导练习'
  if (mode === 'practice') return '随堂小测'
  return '专项练习'
}

export function configSubtitle(config: PracticeConfig): string {
  if (config.mode === 'review') {
    if (config.retryWrongIds?.length) return '每题都来自你筛选出的错题，答对后自动更新复习计划'
    return '每题都来自到期错题，答对后自动更新复习计划'
  }
  if (config.mode === 'practice') {
    if (config.timeLimitSec && config.timeLimitSec > 0) {
      return `限时 ${Math.round(config.timeLimitSec / 60)} 分钟模拟小测，到时自动交卷结算`
    }
    return '跨考点自主组卷练习，检验综合掌握情况'
  }
  if (config.mode === 'similar') return '围绕同一考点换数字、换情境，检验是不是真的会了'
  if (config.mode === 'lesson') return '先想再答，卡住时用提示搭个台阶'
  return `针对「${getKpLabel(config.kpId)}」的巩固练习`
}

export type NextStepKind = 'review' | 'next-kp' | 'same-kp' | 'rest'

export interface NextStep {
  kind: NextStepKind
  title: string
  detail: string
  /** 建议主按钮的文字 */
  actionLabel: string
  /** 该建议对应的下组练习（可直接开始） */
  config: PracticeConfig | null
  /** 需要跳转到的视图（无 config 时使用） */
  view?: 'lessons' | 'wrongs' | 'insights' | 'dashboard'
  kpId?: string
}

/** 结果页的下一步建议：按本组表现与该考点的当前掌握度给出具体去处 */
export function nextStepSuggestion(
  data: AppState,
  config: PracticeConfig,
  kpIds: string[],
  finalAccuracy: number,
  firstTryAccuracy: number,
): NextStep {
  const stage = stageOfKp(kpIds[0] ?? config.kpId)
  const scores = kpIds.map((id) => ({ id, score: computeKpStat(data, getKp(id)).score }))
  const lowest = scores.length ? scores.reduce((a, b) => (b.score < a.score ? b : a)) : { id: config.kpId, score: 0 }
  const weakId = lowest.id
  const safeId = kpIds.includes(config.kpId) ? config.kpId : weakId

  // 1) 仍没站稳：低于 60 分优先回看知识锦囊，再练同类题
  if (lowest.score < 60 || finalAccuracy < 60) {
    const name = getKpLabel(weakId)
    return {
      kind: 'same-kp',
      title: `「${name}」还没站稳，先看方法再来练`,
      detail: `这个考点当前掌握度 ${lowest.score} 分，本组答对率 ${finalAccuracy}%。先把知识锦囊和例题拆解过一遍，再回来做 3–5 道同类题，会顺很多。`,
      actionLabel: '先看知识锦囊',
      config: null,
      view: 'lessons',
      kpId: weakId,
    }
  }

  // 2) 一次答对率高且掌握度扎实：升级到下一个薄弱考点
  if (finalAccuracy >= 90 && firstTryAccuracy >= 80 && lowest.score >= 80) {
    const weakest = getOverallWeakest(data, stage)
    const next = weakest && !kpIds.includes(weakest.kp.id) ? weakest : null
    if (next) {
      return {
        kind: 'next-kp',
        title: `本关稳了，下一站去补「${next.kp.name}」`,
        detail: `这个考点掌握度已到 ${lowest.score} 分。当前最该补的是「${next.kp.name}」（掌握度 ${next.score} 分），趁手感热乎换一块板，效率最高。`,
        actionLabel: '去练下一个薄弱点',
        config: buildSingleKpConfig(data, next.kp.id, 'weakness'),
        view: 'lessons',
        kpId: next.kp.id,
      }
    }
    return {
      kind: 'rest',
      title: '今天这块板已经很稳了，可以收工',
      detail: `当前学段没有比它更弱的考点了，掌握度 ${lowest.score} 分。可以翻翻错题本，或看看学情分析里有没有新的变化。`,
      actionLabel: '去错题本逛逛',
      config: null,
      view: 'wrongs',
    }
  }

  // 3) 中等偏上但还不够扎实：再来一组同类题
  if (finalAccuracy >= 60) {
    const name = getKpLabel(safeId)
    return {
      kind: 'same-kp',
      title: `趁热再来一组「${name}」`,
      detail: `本组答对率 ${finalAccuracy}%，考点掌握度 ${lowest.score} 分。同样的思路再走一遍，就能从“会一点”变成“稳得住”。`,
      actionLabel: '再练一组同类题',
      config: buildSingleKpConfig(data, safeId, 'similar', config.sourceWrongId),
      view: 'lessons',
      kpId: safeId,
    }
  }

  // 4) 其他情况：回看错题本
  return {
    kind: 'review',
    title: '把这几道错题再过一遍',
    detail: '回到错题本，点开刚才答错或跳过的题，把错因和关键步骤看清楚。',
    actionLabel: '去错题本',
    config: null,
    view: 'wrongs',
  }
}
