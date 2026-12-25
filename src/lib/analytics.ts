import type {
  AppState,
  Attempt,
  Difficulty,
  ErrorReason,
  KnowledgePoint,
  SessionSummary,
  Stage,
  SubjectId,
  WrongQuestion,
} from '../types'
import { ERROR_REASON_ADVICE, ERROR_REASONS, SUBJECTS, SUBJECT_ORDER } from '../data/subjects'
import { getSubjectKpsInOrder, stageOfKp } from '../data/curriculum'
import { clamp, dayOffset, endOfDay, startOfDay, weekdayShort } from './utils'

/** 过滤为当前高中六科数据 */
export function scopeDataByStage(data: AppState, stage: Stage = 'senior'): AppState {
  const wrongs = data.wrongs.filter((w) => stageOfKp(w.kpId) === stage)
  const attempts = data.attempts.filter((a) => stageOfKp(a.kpId) === stage)
  const sessions = data.sessions.filter((s) => s.kpId === 'mixed' || stageOfKp(s.kpId) === stage)
  if (wrongs.length === data.wrongs.length && attempts.length === data.attempts.length && sessions.length === data.sessions.length) {
    return data
  }
  return { ...data, wrongs, attempts, sessions }
}

export type MasteryTone = 'coral' | 'sun' | 'blue' | 'green' | 'muted'

export interface MasteryLevel {
  key: 'none' | 'urgent' | 'weak' | 'steady' | 'strong'
  label: string
  tone: MasteryTone
}

export function masteryLevel(score: number | null, hasData: boolean): MasteryLevel {
  if (!hasData || score === null) return { key: 'none', label: '尚未检测', tone: 'muted' }
  if (score < 60) return { key: 'urgent', label: '急需突破', tone: 'coral' }
  if (score < 75) return { key: 'weak', label: '需要巩固', tone: 'sun' }
  if (score < 88) return { key: 'steady', label: '基本掌握', tone: 'blue' }
  return { key: 'strong', label: '掌握扎实', tone: 'green' }
}

export interface KpStat {
  kp: KnowledgePoint
  score: number
  base: number
  practiceScore: number | null
  accuracy: number | null
  attemptsCount: number
  wrongCount: number
  pendingCount: number
  reviewingCount: number
  masteredCount: number
  hasData: boolean
  level: MasteryLevel
  trend: number
  errorReasons: ErrorReason[]
  lastActivityAt: number | null
}

function firstAttemptsOf(attempts: Attempt[], kpId?: string, subject?: SubjectId): Attempt[] {
  return attempts
    .filter((a) => a.firstTry)
    .filter((a) => (kpId ? a.kpId === kpId : true))
    .filter((a) => (subject ? a.subject === subject : true))
    .sort((a, b) => a.timestamp - b.timestamp)
}

function accuracyOf(list: Attempt[]): number | null {
  if (!list.length) return null
  return Math.round((list.filter((a) => a.correct).length / list.length) * 100)
}

function weightedPracticeScore(list: Attempt[]): number | null {
  if (!list.length) return null
  const recent = list.slice(-8)
  let weightSum = 0
  let scoreSum = 0
  recent.forEach((attempt, index) => {
    const weight = index + 1
    weightSum += weight
    scoreSum += weight * (attempt.correct ? 100 : 0)
  })
  return Math.round(scoreSum / weightSum)
}

function trendOf(list: Attempt[]): number {
  if (list.length < 2) return 0
  const split = Math.floor(list.length / 2)
  const earlier = list.slice(0, split)
  const recent = list.slice(list.length - split)
  const a = accuracyOf(earlier) ?? 0
  const b = accuracyOf(recent) ?? 0
  return b - a
}

function wrongPenalty(difficulty: Difficulty, status: WrongQuestion['status']): number {
  if (status === 'mastered') return 0
  if (status === 'reviewing') return 5 + 2 * difficulty
  return 12 + 3 * difficulty
}

export function computeKpStat(data: AppState, kp: KnowledgePoint): KpStat {
  const wrongs = data.wrongs.filter((w) => w.kpId === kp.id)
  const firstAttempts = firstAttemptsOf(data.attempts, kp.id)
  const pendingCount = wrongs.filter((w) => w.status === 'pending').length
  const reviewingCount = wrongs.filter((w) => w.status === 'reviewing').length
  const masteredCount = wrongs.filter((w) => w.status === 'mastered').length
  const hasData = wrongs.length > 0 || firstAttempts.length > 0
  const penalty = wrongs.reduce((sum, w) => sum + wrongPenalty(w.difficulty, w.status), 0)
  const base = clamp(97 - penalty, 35, 97)
  const practiceScore = weightedPracticeScore(firstAttempts)
  let score = base
  if (hasData) {
    if (practiceScore !== null) score = Math.round(base * 0.6 + practiceScore * 0.4)
    if (pendingCount >= 1) score = Math.min(score, 86 - 4 * (pendingCount - 1))
    else if (reviewingCount >= 1) score = Math.min(score, 92)
    score = clamp(score, 30, 98)
  } else {
    score = 0
  }
  const errorReasons = Array.from(new Set(wrongs.flatMap((w) => w.errorReasons)))
  const lastAttempt = firstAttempts[firstAttempts.length - 1]?.timestamp ?? null
  const lastWrong = wrongs.reduce((max, w) => Math.max(max, w.updatedAt), 0) || null
  return {
    kp,
    score,
    base,
    practiceScore,
    accuracy: accuracyOf(firstAttempts),
    attemptsCount: firstAttempts.length,
    wrongCount: wrongs.length,
    pendingCount,
    reviewingCount,
    masteredCount,
    hasData,
    level: masteryLevel(score, hasData),
    trend: trendOf(firstAttempts),
    errorReasons,
    lastActivityAt: Math.max(lastAttempt ?? 0, lastWrong ?? 0) || null,
  }
}

export interface SubjectStat {
  subject: SubjectId
  score: number | null
  level: MasteryLevel
  kps: KpStat[]
  assessedCount: number
  totalKps: number
  wrongCount: number
  pendingCount: number
  reviewingCount: number
  masteredCount: number
  dueCount: number
  accuracy: number | null
  attemptsCount: number
  trend: number
  weakest: KpStat | null
  strongest: KpStat | null
  weakList: KpStat[]
  errorCounts: { reason: ErrorReason; count: number }[]
}

export function isDue(wrong: WrongQuestion, now = Date.now()): boolean {
  if (wrong.status === 'mastered') return false
  if (!wrong.nextReviewAt) return wrong.status === 'pending'
  return wrong.nextReviewAt <= endOfDay(now)
}

export function computeSubjectStat(data: AppState, subject: SubjectId, stage: Stage = 'senior'): SubjectStat {
  const kps = getSubjectKpsInOrder(subject, stage).map((kp) => computeKpStat(data, kp))
  const assessed = kps.filter((k) => k.hasData)
  const wrongs = data.wrongs.filter((w) => w.subject === subject && stageOfKp(w.kpId) === stage)
  const firstAttempts = data.attempts
    .filter((a) => a.firstTry && a.subject === subject && stageOfKp(a.kpId) === stage)
    .sort((a, b) => a.timestamp - b.timestamp)
  const totalWeight = assessed.reduce((sum, k) => sum + 1 + k.wrongCount * 1.2 + k.attemptsCount * 0.4, 0)
  const weighted = assessed.reduce((sum, k) => sum + k.score * (1 + k.wrongCount * 1.2 + k.attemptsCount * 0.4), 0)
  const score = assessed.length ? Math.round(weighted / totalWeight) : null
  const sorted = [...assessed].sort((a, b) => a.score - b.score || b.pendingCount - a.pendingCount || b.wrongCount - a.wrongCount)
  const reasonCounts = new Map<ErrorReason, number>()
  for (const wrong of wrongs) {
    for (const reason of wrong.errorReasons) {
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1)
    }
  }
  const errorCounts = ERROR_REASONS.map((reason) => ({ reason, count: reasonCounts.get(reason) ?? 0 }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
  return {
    subject,
    score,
    level: masteryLevel(score, assessed.length > 0),
    kps,
    assessedCount: assessed.length,
    totalKps: kps.length,
    wrongCount: wrongs.length,
    pendingCount: wrongs.filter((w) => w.status === 'pending').length,
    reviewingCount: wrongs.filter((w) => w.status === 'reviewing').length,
    masteredCount: wrongs.filter((w) => w.status === 'mastered').length,
    dueCount: wrongs.filter((w) => isDue(w)).length,
    accuracy: accuracyOf(firstAttempts),
    attemptsCount: firstAttempts.length,
    trend: trendOf(firstAttempts),
    weakest: sorted[0] ?? null,
    strongest: sorted.length ? sorted[sorted.length - 1] : null,
    weakList: sorted,
    errorCounts,
  }
}

export function computeAllSubjectStats(data: AppState, stage: Stage = 'senior'): Record<SubjectId, SubjectStat> {
  return {
    math: computeSubjectStat(data, 'math', stage),
    chinese: computeSubjectStat(data, 'chinese', stage),
    english: computeSubjectStat(data, 'english', stage),
    physics: computeSubjectStat(data, 'physics', stage),
    chemistry: computeSubjectStat(data, 'chemistry', stage),
    biology: computeSubjectStat(data, 'biology', stage),
  }
}

export function getDueWrongs(data: AppState, subject?: SubjectId): WrongQuestion[] {
  return data.wrongs
    .filter((w) => (subject ? w.subject === subject : true))
    .filter((w) => isDue(w))
    .sort((a, b) => (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0) || a.createdAt - b.createdAt)
}

export function getOverallWeakest(data: AppState, stage: Stage = 'senior'): KpStat | null {
  const all = SUBJECT_ORDER.flatMap((subject) => computeSubjectStat(data, subject, stage).kps).filter((k) => k.hasData)
  if (!all.length) return null
  return [...all].sort((a, b) => a.score - b.score || b.pendingCount - a.pendingCount || b.wrongCount - a.wrongCount)[0]
}

export interface KpDiagnosis {
  headline: string
  evidence: string
  pattern: ErrorReason | null
  patternAdvice: string
  steps: string[]
}

export function diagnoseKp(stat: KpStat): KpDiagnosis {
  const { kp, level, score, wrongCount, pendingCount, attemptsCount, accuracy, errorReasons } = stat
  let headline = `「${kp.name}」还没有足够的练习数据`
  if (stat.hasData) {
    if (level.key === 'urgent') headline = `「${kp.name}」是当前最该先补的一块`
    else if (level.key === 'weak') headline = `「${kp.name}」还需要再练几轮，才能站稳`
    else if (level.key === 'steady') headline = `「${kp.name}」基本掌握，再注意细节就更稳`
    else headline = `「${kp.name}」已经学得比较扎实`
  }
  const parts: string[] = []
  if (wrongCount > 0) parts.push(`${wrongCount} 道错题${pendingCount > 0 ? `（${pendingCount} 道待复习）` : ''}`)
  if (attemptsCount > 0) parts.push(`近阶段 ${attemptsCount} 次练习，一次答对率 ${accuracy ?? 0}%`)
  const evidence = parts.length
    ? `${parts.join('，')}，当前掌握度 ${score} 分。`
    : '还没有错题或练习记录，导入错题或做一组练习后就能生成诊断。'
  const pattern = errorReasons[0] ?? null
  const patternAdvice = pattern ? ERROR_REASON_ADVICE[pattern] : '先从知识卡和例题拆解开始，把思路一步一步理顺。'
  const steps = [
    `看「知识锦囊」，用 3 分钟把核心方法和易错点过一遍`,
    `跟着「例题拆解」一步一步说出思路，再自己复述一次`,
    attemptsCount > 0 ? `完成一组同类题，重点盯住“${pattern ?? '解题步骤'}”` : `完成第一组同类题，检验刚才学到的方法`,
  ]
  return { headline, evidence, pattern, patternAdvice, steps }
}

export interface DailyStat {
  date: number
  label: string
  weekday: string
  total: number
  correct: number
  firstTryCorrect: number
  accuracy: number | null
  isToday: boolean
}

export function getDailyStats(attempts: Attempt[], days = 7, subject?: SubjectId): DailyStat[] {
  const firsts = attempts.filter((a) => a.firstTry && (subject ? a.subject === subject : true))
  const today = startOfDay(Date.now())
  const result: DailyStat[] = []
  for (let offset = -(days - 1); offset <= 0; offset += 1) {
    const date = dayOffset(offset)
    const dayEnd = endOfDay(date)
    const list = firsts.filter((a) => a.timestamp >= date && a.timestamp <= dayEnd)
    const correct = list.filter((a) => a.correct).length
    result.push({
      date,
      label: offset === 0 ? '今天' : weekdayShort(date),
      weekday: weekdayShort(date),
      total: list.length,
      correct,
      firstTryCorrect: correct,
      accuracy: list.length ? Math.round((correct / list.length) * 100) : null,
      isToday: offset === 0,
    })
  }
  return result
}

export function getStreak(attempts: Attempt[], now = Date.now()): number {
  const days = new Set(attempts.map((a) => startOfDay(a.timestamp)))
  if (!days.size) return 0
  let cursor = startOfDay(now)
  if (!days.has(cursor)) cursor = cursor - 24 * 60 * 60 * 1000
  let streak = 0
  while (days.has(cursor)) {
    streak += 1
    cursor -= 24 * 60 * 60 * 1000
  }
  return streak
}

export interface LevelInfo {
  name: string
  index: number
  currentXp: number
  levelStart: number
  levelEnd: number
  progress: number
  xpToNext: number
  nextName: string | null
}

export const LEVELS = [
  { name: '小步启程', min: 0 },
  { name: '稳步向上', min: 120 },
  { name: '拾级而上', min: 320 },
  { name: '突破进阶', min: 600 },
  { name: '登高望远', min: 950 },
  { name: '顶峰相见', min: 1400 },
]

export function getXp(data: AppState): number {
  const attemptXp = data.attempts.reduce((sum, a) => sum + (a.correct ? 8 : 3), 0)
  const mastered = data.wrongs.filter((w) => w.status === 'mastered').length
  return attemptXp + mastered * 20 + data.sessions.length * 8
}

export function getLevelInfo(xp: number): LevelInfo {
  let index = 0
  for (let i = 0; i < LEVELS.length; i += 1) {
    if (xp >= LEVELS[i].min) index = i
  }
  const current = LEVELS[index]
  const next = LEVELS[index + 1] ?? null
  const levelEnd = next ? next.min : current.min + 600
  const progress = next ? Math.round(((xp - current.min) / (next.min - current.min)) * 100) : 100
  return {
    name: current.name,
    index,
    currentXp: xp,
    levelStart: current.min,
    levelEnd,
    progress: clamp(progress, 0, 100),
    xpToNext: next ? Math.max(0, next.min - xp) : 0,
    nextName: next ? next.name : null,
  }
}

export interface Badge {
  id: string
  name: string
  description: string
  earned: boolean
  icon: 'spark' | 'flame' | 'target' | 'star' | 'check' | 'layers' | 'trophy'
}

export function getBadges(data: AppState): Badge[] {
  const firsts = data.attempts.filter((a) => a.firstTry).sort((a, b) => a.timestamp - b.timestamp)
  const accuracy = accuracyOf(firsts) ?? 0
  const streak = getStreak(data.attempts)
  const mastered = data.wrongs.filter((w) => w.status === 'mastered').length
  const pending = data.wrongs.filter((w) => w.status === 'pending').length
  let maxRun = 0
  let run = 0
  for (const attempt of firsts) {
    if (attempt.correct) {
      run += 1
      maxRun = Math.max(maxRun, run)
    } else {
      run = 0
    }
  }
  const subjectSet = new Set(data.attempts.map((a) => a.subject))
  return [
    { id: 'first', name: '第一步', description: '完成第一次练习', earned: firsts.length >= 1, icon: 'spark' },
    { id: 'streak3', name: '坚持三天', description: '连续 3 天有练习记录', earned: streak >= 3, icon: 'flame' },
    { id: 'mastered1', name: '攻克一题', description: '把 1 道错题练到“已掌握”', earned: mastered >= 1, icon: 'target' },
    { id: 'run5', name: '五连对', description: '连续 5 道题一次答对', earned: maxRun >= 5, icon: 'star' },
    { id: 'accuracy', name: '稳稳的', description: '累计 8 道题以上，一次答对率不低于 80%', earned: firsts.length >= 8 && accuracy >= 80, icon: 'check' },
    { id: 'allSubjects', name: '六科齐飞', description: '数、语、英、物、化、生都完成过练习', earned: subjectSet.size >= 6, icon: 'layers' },
    { id: 'clearmaster', name: '错题清零', description: '错题本里没有“待复习”的题', earned: data.wrongs.length > 0 && pending === 0, icon: 'trophy' },
  ]
}

export function getUpcomingReviews(wrongs: WrongQuestion[], now = Date.now()) {
  const todayEnd = endOfDay(now)
  const tomorrowEnd = endOfDay(dayOffset(1))
  const due: WrongQuestion[] = []
  const tomorrow: WrongQuestion[] = []
  const later: WrongQuestion[] = []
  const mastered: WrongQuestion[] = []
  for (const wrong of wrongs) {
    if (wrong.status === 'mastered') {
      mastered.push(wrong)
      continue
    }
    const next = wrong.nextReviewAt ?? now
    if (next <= todayEnd) due.push(wrong)
    else if (next <= tomorrowEnd) tomorrow.push(wrong)
    else later.push(wrong)
  }
  const byNext = (a: WrongQuestion, b: WrongQuestion) => (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0)
  return {
    due: due.sort(byNext),
    tomorrow: tomorrow.sort(byNext),
    later: later.sort(byNext),
    mastered: mastered.sort(byNext),
  }
}

export function getTodayReviewCount(data: AppState): number {
  const today = startOfDay(Date.now())
  return data.attempts.filter((a) => a.firstTry && a.mode === 'review' && a.timestamp >= today).length
}

export function getTodayKpAttempts(data: AppState, kpId: string): number {
  const today = startOfDay(Date.now())
  return data.attempts.filter((a) => a.firstTry && a.kpId === kpId && a.timestamp >= today).length
}

export function subjectDisplayName(subject: SubjectId | 'mixed'): string {
  return subject === 'mixed' ? '综合' : SUBJECTS[subject].name
}

export function getRecentSessions(sessions: SessionSummary[], limit = 6): SessionSummary[] {
  return [...sessions].sort((a, b) => b.createdAt - a.createdAt).slice(0, limit)
}
