import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Flag,
  Lightbulb,
  LogOut,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Route,
  Sparkles,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react'
import type { AppState, PracticeConfig, PracticeQuestion, PracticeResultItem, SessionSummary } from '../types'
import { ERROR_REASON_ADVICE, SUBJECTS } from '../data/subjects'
import { getKp, getKpLabel } from '../data/curriculum'
import { computeKpStat } from '../lib/analytics'
import { describeAnswer, describeGiven, isAnswerCorrect, normalizeUserAnswer } from '../lib/grading'
import { generateQuestions } from '../lib/generator'
import { configSubtitle, modeLabel, nextStepSuggestion } from '../lib/practice'
import { dayOffset, extractChoiceLetter, formatDuration, uid } from '../lib/utils'
import { useApp } from '../state/AppContext'
import Scratchpad from './Scratchpad'
import RichText from './RichText'
import SymbolBar, { insertSymbolAtCursor } from './SymbolBar'
import { Modal, ProgressRing, Stars, SubjectBadge, ToneBadge } from './ui'

function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** 练习类型标签：错题重练单独显示，其余沿用 modeLabel */
function practiceLabel(config: PracticeConfig): string {
  return config.retryWrongIds?.length ? '错题重练' : modeLabel(config.mode)
}

interface PracticeSessionProps {
  config: PracticeConfig
  onExit: () => void
  onRestart: (nextConfig?: PracticeConfig, fallback?: PracticeConfig) => void
  onNavigate: (view: 'dashboard' | 'wrongs' | 'insights' | 'lessons' | 'growth', kpId?: string) => void
}

type Phase = 'answering' | 'retry' | 'correct' | 'reviewed' | 'done'

function computeWrongUpdates(
  config: PracticeConfig,
  results: PracticeResultItem[],
  data: AppState,
  now: number,
): { id: string; patch: Partial<import('../types').WrongQuestion> }[] {
  const updates: { id: string; patch: Partial<import('../types').WrongQuestion> }[] = []
  if (config.mode === 'review') {
    const grouped = new Map<string, PracticeResultItem[]>()
    for (const result of results) {
      const wrongId = result.question.originWrongId
      if (!wrongId) continue
      grouped.set(wrongId, [...(grouped.get(wrongId) ?? []), result])
    }
    for (const [wrongId, items] of grouped) {
      const wrong = data.wrongs.find((w) => w.id === wrongId)
      if (!wrong) continue
      const firstTryCorrect = items.every((item) => item.firstTryCorrect)
      const finalCorrect = items.every((item) => item.finalCorrect)
      if (firstTryCorrect) {
        const reviewCount = wrong.reviewCount + 1
        const mastered = reviewCount >= 2
        updates.push({
          id: wrongId,
          patch: {
            reviewCount,
            status: mastered ? 'mastered' : 'reviewing',
            lastReviewedAt: now,
            nextReviewAt: dayOffset(mastered ? 7 : 3, 9),
          },
        })
      } else if (finalCorrect) {
        updates.push({
          id: wrongId,
          patch: {
            status: wrong.status === 'mastered' ? 'mastered' : 'reviewing',
            lastReviewedAt: now,
            nextReviewAt: dayOffset(2, 9),
          },
        })
      } else {
        updates.push({
          id: wrongId,
          patch: {
            status: wrong.status === 'mastered' ? 'reviewing' : wrong.status,
            lastReviewedAt: now,
            nextReviewAt: dayOffset(1, 9),
          },
        })
      }
    }
    return updates
  }

  if (config.mode === 'similar' && config.sourceWrongId) {
    const wrong = data.wrongs.find((w) => w.id === config.sourceWrongId)
    if (!wrong || !results.length) return updates
    const firstTryCorrect = results.filter((r) => r.firstTryCorrect).length
    const rate = firstTryCorrect / results.length
    if (rate >= 0.6) {
      const reviewCount = wrong.reviewCount + 1
      const mastered = reviewCount >= 2 || rate >= 0.8
      updates.push({
        id: wrong.id,
        patch: {
          reviewCount,
          status: mastered ? 'mastered' : 'reviewing',
          lastReviewedAt: now,
          nextReviewAt: dayOffset(mastered ? 7 : 3, 9),
        },
      })
    } else {
      updates.push({
        id: wrong.id,
        patch: {
          status: wrong.status === 'mastered' ? 'reviewing' : wrong.status,
          lastReviewedAt: now,
          nextReviewAt: dayOffset(1, 9),
        },
      })
    }
  }
  return updates
}

function ResultView({
  config,
  questions,
  results,
  summary,
  startScores,
  data,
  timedOut,
  onRestart,
  onExit,
  onNavigate,
}: {
  config: PracticeConfig
  questions: PracticeQuestion[]
  results: PracticeResultItem[]
  summary: SessionSummary
  startScores: Record<string, number>
  data: AppState
  timedOut?: boolean
  onRestart: (nextConfig?: PracticeConfig) => void
  onExit: () => void
  onNavigate: PracticeSessionProps['onNavigate']
}) {
  const [expanded, setExpanded] = useState<number | null>(null)
  const total = results.length || 1
  const correctCount = results.filter((r) => r.finalCorrect).length
  const firstTryCount = results.filter((r) => r.firstTryCorrect).length
  const finalAccuracy = Math.round((correctCount / total) * 100)
  const firstTryAccuracy = Math.round((firstTryCount / total) * 100)
  const needsReview = results.filter((r) => !r.firstTryCorrect)

  const kpIds = Array.from(new Set(questions.map((q) => q.kpId)))
  const beforeAvg = kpIds.length ? kpIds.reduce((sum, id) => sum + (startScores[id] ?? 0), 0) / kpIds.length : 0
  const afterAvg = kpIds.length ? kpIds.reduce((sum, id) => sum + computeKpStat(data, getKp(id)).score, 0) / kpIds.length : 0
  const delta = Math.round(afterAvg - beforeAvg)
  const nextStep = nextStepSuggestion(data, config, kpIds, finalAccuracy, firstTryAccuracy)

  const navigateAfterExit = (view: 'dashboard' | 'wrongs' | 'insights' | 'lessons' | 'growth', kpId?: string) => {
    onExit()
    onNavigate(view, kpId)
  }

  const goNextStep = () => {
    if (nextStep.config) {
      onRestart(nextStep.config)
      return
    }
    if (nextStep.view) navigateAfterExit(nextStep.view, nextStep.kpId)
  }

  let title = '别着急，我们找到了要补的地方'
  let subtitle = '把刚才的错题再跟着步骤走一遍，下一次就会更顺。'
  if (finalAccuracy >= 90 && firstTryAccuracy >= 80) {
    title = '太棒了，这一关稳稳通过！'
    subtitle = '一次答对率很高，说明方法已经真正装进脑子里了。'
  } else if (finalAccuracy >= 80) {
    title = '不错！大部分题目已经拿下'
    subtitle = '把没一次答对的题再看一眼，思路会更完整。'
  } else if (finalAccuracy >= 60) {
    title = '进步正在发生，再巩固一轮'
    subtitle = '你已经订正了一部分题，趁热打铁再练一组同类题。'
  }
  if (timedOut) {
    subtitle = `时间到已自动交卷，共完成 ${results.filter((r) => !r.skipped || r.attempts > 0).length} / ${total} 题。${subtitle}`
  }

  return (
    <main className="result-wrap">
      <section className="result-hero card">
        <div className="result-hero-text">
          <span className="eyebrow">{practiceLabel(config)} · 完成</span>
          <h1>{title}</h1>
          <p>{subtitle}</p>
          <div className="result-tags">
            <span className="meta-kp">{config.title}</span>
            <span className="meta-kp">
              {config.mode === 'review'
                ? '综合复习 · 多考点'
                : config.mode === 'practice' && config.subject === 'mixed'
                  ? '六科综合 · 自主组卷'
                  : `${config.subject === 'mixed' ? '综合' : SUBJECTS[config.subject].name} · ${config.quizSpec ? '多考点小测' : getKpLabel(config.kpId)}`}
            </span>
          </div>
        </div>
        <div className="result-ring-wrap">
          <ProgressRing value={finalAccuracy} size={148} stroke={12} color="var(--forest)">
            <div className="result-ring-value">
              <strong>{finalAccuracy}%</strong>
              <span>最终答对率</span>
            </div>
          </ProgressRing>
        </div>
      </section>

      <section className="result-stats">
        <div className="stat-tile card">
          <span className="stat-icon green"><CheckCircle2 size={18} /></span>
          <div>
            <span className="stat-label">答对题数</span>
            <strong>{correctCount}<small> / {total} 题</small></strong>
          </div>
        </div>
        <div className="stat-tile card">
          <span className="stat-icon sun"><Target size={18} /></span>
          <div>
            <span className="stat-label">一次答对</span>
            <strong>{firstTryCount}<small> / {total} 题</small></strong>
          </div>
        </div>
        <div className="stat-tile card">
          <span className="stat-icon blue"><Clock3 size={18} /></span>
          <div>
            <span className="stat-label">本组用时</span>
            <strong>{formatDuration(summary.durationSec)}</strong>
          </div>
        </div>
        <div className="stat-tile card">
          <span className="stat-icon coral"><TrendingUp size={18} /></span>
          <div>
            <span className="stat-label">掌握度变化</span>
            <strong>{Math.round(beforeAvg)}<small> → </small>{Math.round(afterAvg)}<small className={delta >= 0 ? 'delta-up' : 'delta-down'}>{delta >= 0 ? ` +${delta}` : ` ${delta}`}</small></strong>
          </div>
        </div>
      </section>

      <section className="result-review card">
        <div className="section-head compact">
          <div>
            <h3>值得再看一眼的题</h3>
            <p>{needsReview.length ? '这些题第一次没答对，点开“看思路”再走一遍，比只记答案更有用。' : '这一组全部一次答对，思路很稳。可以挑战下一组同类题。'}</p>
          </div>
          {needsReview.length > 0 && <span className="count-pill">{needsReview.length} 道</span>}
        </div>
        {needsReview.length === 0 ? (
          <div className="all-clear">
            <Sparkles size={20} />
            <span>全部一次答对！继续保持这样的审题和检查习惯。</span>
          </div>
        ) : (
          <div className="review-list">
            {needsReview.map((item, index) => {
              const isOpen = expanded === index
              const q = item.question
              return (
                <div className={`review-item ${isOpen ? 'is-open' : ''}`} key={`${q.id}-${index}`}>
                  <div className="review-item-head">
                    <div className="review-item-main">
                      <div className="review-item-tags">
                        <SubjectBadge subject={q.subject} size="sm" />
                        <span className="meta-kp">{getKpLabel(q.kpId)}</span>
                        <ToneBadge tone={item.finalCorrect ? 'green' : 'coral'}>{item.finalCorrect ? '订正正确' : item.skipped ? '看了解析' : '需要再练'}</ToneBadge>
                      </div>
                      <p className="review-stem"><RichText text={q.stem} /></p>
                      <div className="review-answers">
                        <span>你的答案：<strong className={item.finalCorrect ? '' : 'wrong-text'}>{describeGiven(q, item.given)}</strong></span>
                        <span>正确答案：<strong className="right-text">{describeAnswer(q)}</strong></span>
                      </div>
                    </div>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setExpanded(isOpen ? null : index)}>
                      {isOpen ? '收起' : '看思路'}
                      {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </div>
                  {isOpen && (
                    <div className="review-item-body">
                      {q.passage && <div className="passage-card small"><p>{q.passage}</p></div>}
                      <ol className="solution-steps compact">
                        {q.steps.map((step, stepIndex) => (
                          <li key={stepIndex}>
                            <span className="step-num">{stepIndex + 1}</span>
                            <div>
                              <strong>{step.title}</strong>
                              <p><RichText text={step.content} /></p>
                            </div>
                          </li>
                        ))}
                      </ol>
                      <div className="method-note">
                        <Lightbulb size={16} />
                        <div>
                          <strong>方法小结</strong>
                          <p><RichText text={q.explanation} /></p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="result-next card">
        <div className="result-next-icon">
          <Route size={20} />
        </div>
        <div className="result-next-body">
          <span className="eyebrow">下一步建议</span>
          <h3>{nextStep.title}</h3>
          <p>{nextStep.detail}</p>
        </div>
        <button type="button" className="btn btn-primary result-next-btn" onClick={goNextStep}>
          {nextStep.actionLabel} <ArrowRight size={16} />
        </button>
      </section>

      <section className="result-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={() => onRestart()}>
          <RotateCcw size={18} /> 再练一组
        </button>
        {config.mode === 'review' || config.mode === 'similar' ? (
          <>
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => navigateAfterExit('wrongs')}>
              回到错题本
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => navigateAfterExit('insights', config.subject === 'mixed' ? undefined : config.subject)}>
              查看学情分析
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-secondary btn-lg" onClick={() => navigateAfterExit('lessons', config.kpId)}>
              回到专项突破
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => navigateAfterExit('insights', config.subject === 'mixed' ? undefined : config.subject)}>
              查看学情分析
            </button>
          </>
        )}
      </section>
    </main>
  )
}

export default function PracticeSession({ config, onExit, onRestart, onNavigate }: PracticeSessionProps) {
  const { data, recordAttempt, completeSession, notify } = useApp()
  const [questions] = useState<PracticeQuestion[]>(() => {
    if (config.questions && config.questions.length) return config.questions
    return generateQuestions(config.kpId, config.count || 5)
  })
  const [index, setIndex] = useState(0)
  const [input, setInput] = useState('')
  const [phase, setPhase] = useState<Phase>('answering')
  const [attemptsOnCurrent, setAttemptsOnCurrent] = useState(0)
  const [hintLevel, setHintLevel] = useState(0)
  const [results, setResults] = useState<PracticeResultItem[]>([])
  const [summary, setSummary] = useState<SessionSummary | null>(null)
  const [lastResult, setLastResult] = useState<PracticeResultItem | null>(null)
  const [firstWrongGiven, setFirstWrongGiven] = useState<string | null>(null)
  const [showExit, setShowExit] = useState(false)
  const [showScratchpad, setShowScratchpad] = useState(false)
  const [paused, setPaused] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [timedOut, setTimedOut] = useState(false)
  const startedAtRef = useRef(Date.now())
  const answerInputRef = useRef<HTMLInputElement | null>(null)
  const questionStartRef = useRef(Date.now())
  const pausedAtRef = useRef<number | null>(null)
  const totalPausedMsRef = useRef(0)
  const questionPausedMsRef = useRef(0)
  const finishedRef = useRef(false)
  const resultsRef = useRef<PracticeResultItem[]>([])
  const startScoresRef = useRef<Record<string, number> | null>(null)
  const timeLimitSec = config.timeLimitSec && config.timeLimitSec > 0 ? config.timeLimitSec : null
  const remainingSec = timeLimitSec !== null ? Math.max(0, timeLimitSec - elapsedSec) : null
  const isUrgentTime = remainingSec !== null && remainingSec <= 60

  useEffect(() => {
    resultsRef.current = results
  }, [results])

  const getActiveMs = (startMs: number, pausedMs: number, now = Date.now()) => {
    const ongoingPause = pausedAtRef.current != null ? now - pausedAtRef.current : 0
    return Math.max(0, now - startMs - pausedMs - ongoingPause)
  }

  const togglePause = () => {
    if (phase === 'done') return
    const now = Date.now()
    if (paused) {
      if (pausedAtRef.current != null) {
        const delta = now - pausedAtRef.current
        totalPausedMsRef.current += delta
        questionPausedMsRef.current += delta
        pausedAtRef.current = null
      }
      setPaused(false)
    } else {
      pausedAtRef.current = now
      setPaused(true)
    }
  }

  useEffect(() => {
    if (phase === 'done' || paused) return
    const sync = () => {
      const elapsed = Math.floor(getActiveMs(startedAtRef.current, totalPausedMsRef.current) / 1000)
      setElapsedSec(elapsed)
      if (timeLimitSec !== null && elapsed >= timeLimitSec && !finishedRef.current) {
        setTimedOut(true)
        const existing = resultsRef.current
        const doneIds = new Set(existing.map((r) => r.question.id))
        const remaining: PracticeResultItem[] = questions
          .filter((item) => !doneIds.has(item.id))
          .map((item) => ({
            question: item,
            finalCorrect: false,
            firstTryCorrect: false,
            skipped: true,
            given: '',
            attempts: 0,
            hintUsed: false,
          }))
        finish([...existing, ...remaining])
      }
    }
    sync()
    const timer = window.setInterval(sync, 1000)
    return () => window.clearInterval(timer)
  }, [phase, paused, timeLimitSec])

  if (!startScoresRef.current) {
    const map: Record<string, number> = {}
    for (const q of questions) {
      if (!(q.kpId in map)) map[q.kpId] = computeKpStat(data, getKp(q.kpId)).score
    }
    startScoresRef.current = map
  }

  const q = questions[index]

  const finish = (finalResults: PracticeResultItem[]) => {
    if (finishedRef.current) return
    finishedRef.current = true
    const now = Date.now()
    const rawDuration = Math.max(1, Math.round(getActiveMs(startedAtRef.current, totalPausedMsRef.current, now) / 1000))
    const durationSec = timeLimitSec !== null ? Math.min(timeLimitSec, rawDuration) : rawDuration
    const session: SessionSummary = {
      id: uid('session'),
      subject: config.subject,
      kpId: config.kpId,
      title: config.title,
      mode: config.mode,
      total: finalResults.length,
      correct: finalResults.filter((r) => r.finalCorrect).length,
      firstTryCorrect: finalResults.filter((r) => r.firstTryCorrect).length,
      durationSec,
      createdAt: now,
    }
    const updates = computeWrongUpdates(config, finalResults, data, now)
    completeSession(session, updates)
    setSummary(session)
    setResults(finalResults)
    setPhase('done')
    if (updates.length) notify('练习完成，已更新错题的复习进度。', 'success')
    else notify('练习完成，学情分析已更新。', 'success')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const submit = () => {
    if (!q) return
    const value = input.trim()
    if (!value || (phase !== 'answering' && phase !== 'retry')) return
    const now = Date.now()
    const correct = isAnswerCorrect(q, value)
    const firstTry = attemptsOnCurrent === 0
    const normalized = normalizeUserAnswer(q, value)
    recordAttempt({
      kpId: q.kpId,
      subject: q.subject,
      questionId: q.id,
      stem: q.stem,
      given: normalized,
      correct,
      firstTry,
      hintUsed: hintLevel > 0,
      skipped: false,
      durationSec: Math.max(1, Math.round(getActiveMs(questionStartRef.current, questionPausedMsRef.current, now) / 1000)),
      mode: config.mode,
      timestamp: now,
    })
    if (correct) {
      const result: PracticeResultItem = {
        question: q,
        finalCorrect: true,
        firstTryCorrect: firstTry,
        skipped: false,
        given: normalized,
        attempts: attemptsOnCurrent + 1,
        hintUsed: hintLevel > 0,
      }
      setLastResult(result)
      setResults((prev) => [...prev, result])
      setPhase('correct')
      return
    }
    if (firstTry) {
      setFirstWrongGiven(normalized)
      setAttemptsOnCurrent(1)
      setHintLevel((level) => Math.max(level, 1))
      setPhase('retry')
    } else {
      const result: PracticeResultItem = {
        question: q,
        finalCorrect: false,
        firstTryCorrect: false,
        skipped: false,
        given: normalized,
        attempts: attemptsOnCurrent + 1,
        hintUsed: hintLevel > 0,
      }
      setAttemptsOnCurrent((n) => n + 1)
      setLastResult(result)
      setResults((prev) => [...prev, result])
      setPhase('reviewed')
    }
  }

  const skip = () => {
    if (!q) return
    if (phase !== 'answering' && phase !== 'retry') return
    const now = Date.now()
    const value = input.trim()
    if (attemptsOnCurrent === 0) {
      recordAttempt({
        kpId: q.kpId,
        subject: q.subject,
        questionId: q.id,
        stem: q.stem,
        given: normalizeUserAnswer(q, value),
        correct: false,
        firstTry: true,
        hintUsed: hintLevel > 0,
        skipped: true,
        durationSec: Math.max(1, Math.round(getActiveMs(questionStartRef.current, questionPausedMsRef.current, now) / 1000)),
        mode: config.mode,
        timestamp: now,
      })
    }
    const result: PracticeResultItem = {
      question: q,
      finalCorrect: false,
      firstTryCorrect: false,
      skipped: true,
      given: firstWrongGiven ?? normalizeUserAnswer(q, value),
      attempts: Math.max(1, attemptsOnCurrent),
      hintUsed: hintLevel > 0,
    }
    setLastResult(result)
    setResults((prev) => [...prev, result])
    setPhase('reviewed')
  }

  const next = () => {
    if (index + 1 >= questions.length) {
      finish(results)
      return
    }
    setIndex((i) => i + 1)
    setInput('')
    setPhase('answering')
    setAttemptsOnCurrent(0)
    setHintLevel(0)
    setFirstWrongGiven(null)
    setLastResult(null)
    questionStartRef.current = Date.now()
    questionPausedMsRef.current = 0
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const requestExit = () => {
    if (phase === 'done') {
      onExit()
      return
    }
    if (results.length > 0 || attemptsOnCurrent > 0) {
      setShowExit(true)
    } else {
      onExit()
    }
  }

  const revealHint = () => setHintLevel((level) => Math.min(3, level + 1))

  // 键盘快捷作答（仅电脑端）：选择题 A–D / 1–4 选选项，Enter 提交 / 进入下一题，H 看提示
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (showExit || paused || phase === 'done' || !q) return
      const target = event.target as HTMLElement | null
      const isTextField = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      const isButton = !!target && target.tagName === 'BUTTON'
      // 正在用中文输入法组字时不拦截按键；带修饰键的组合键留给浏览器
      if (event.isComposing || event.keyCode === 229) return
      if (event.ctrlKey || event.metaKey || event.altKey) return

      if (phase === 'answering' || phase === 'retry') {
        if (q.type === 'choice' && q.options) {
          // 选择题：按字母或数字直接选中选项（焦点在按钮上时不抢，交给按钮自己的键盘行为）
          if (!isButton) {
            const key = event.key.toUpperCase()
            let pick = -1
            if (key >= 'A' && key <= 'D') pick = key.charCodeAt(0) - 65
            else if (key >= '1' && key <= '4') pick = Number(key) - 1
            if (pick >= 0 && pick < q.options.length) {
              event.preventDefault()
              setInput(String.fromCharCode(65 + pick))
              return
            }
          }
          // Enter：已选选项时提交；提交按钮获得焦点时只处理不重复按下的那一次
          if (
            event.key === 'Enter' &&
            input.trim() &&
            (!isButton || (target?.classList.contains('answer-submit') && !event.repeat))
          ) {
            event.preventDefault()
            submit()
          }
          return
        }
        // 填空题：输入框里 Enter 由输入框自己提交，其他位置按 H 看提示
        if (event.key.toLowerCase() === 'h' && !isTextField) {
          event.preventDefault()
          revealHint()
        }
        return
      }

      // 已出结果：Enter 进入下一题 / 完成（焦点在按钮上时让按钮自己响应，避免触发两次）
      if (event.key === 'Enter' && !isButton) {
        event.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (!questions.length || !q) {
    return (
      <div className="practice-screen">
        <div className="practice-empty">
          <h2>暂时没有可用的题目</h2>
          <p>可以先回到错题本导入错题，再生成同类题。</p>
          <button type="button" className="btn btn-primary" onClick={onExit}>
            返回
          </button>
        </div>
      </div>
    )
  }

  const isLast = index + 1 >= questions.length
  const answeredCount = phase === 'correct' || phase === 'reviewed' || phase === 'done' ? index + 1 : index
  const progress = phase === 'done' ? 100 : Math.round(((index + (phase === 'correct' || phase === 'reviewed' ? 1 : 0)) / questions.length) * 100)
  const showAnswerArea = phase === 'answering' || phase === 'retry'
  const isCorrectPhase = phase === 'correct'
  const finalGiven = lastResult?.given ?? input
  const choiceCorrectLetter = q.type === 'choice' ? extractChoiceLetter(q.answer) : ''
  const choiceGivenLetter = q.type === 'choice' ? extractChoiceLetter(finalGiven) : ''

  return (
    <div className="practice-screen">
      <header className="practice-top">
        <div className="practice-brand">
          <span className="brand-mark brand-mark-sm">阶</span>
          <div>
            <strong>拾阶</strong>
            <span>{practiceLabel(config)}</span>
          </div>
        </div>
        <div className="practice-progress">
          <div className="practice-progress-label">
            <span>{phase === 'done' ? '练习完成' : `第 ${index + 1} / ${questions.length} 题`}</span>
            <span>{config.mode === 'review' ? '答对后自动更新复习计划' : '先想清楚，再落笔'}</span>
          </div>
          <div className="progress-bar">
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>
        <div className="practice-top-actions">
          {phase !== 'done' && (
            <>
              <button
                type="button"
                className={`btn btn-ghost btn-sm practice-tool-btn ${showScratchpad ? 'is-active' : ''}`}
                onClick={() => setShowScratchpad((prev) => !prev)}
                aria-pressed={showScratchpad}
              >
                <PenTool size={15} /> 草稿纸
              </button>
              <button
                type="button"
                className={`btn btn-ghost btn-sm practice-timer-btn ${paused ? 'is-paused' : ''} ${isUrgentTime ? 'is-urgent' : ''}`}
                onClick={togglePause}
                aria-pressed={paused}
                title={
                  paused
                    ? '继续练习并恢复计时'
                    : timeLimitSec !== null
                      ? '倒计时进行中，点击可暂停'
                      : '暂停练习并暂停计时'
                }
              >
                {paused ? <Play size={14} /> : <Pause size={14} />}
                <span>{remainingSec !== null ? `剩 ${formatClock(remainingSec)}` : formatClock(elapsedSec)}</span>
              </button>
            </>
          )}
          <button type="button" className="btn btn-ghost btn-sm practice-exit" onClick={requestExit}>
            {phase === 'done' ? <ArrowLeft size={16} /> : <LogOut size={16} />}
            {phase === 'done' ? '返回' : '退出'}
          </button>
        </div>
      </header>

      {phase === 'done' && summary ? (
        <ResultView
          config={config}
          questions={questions}
          results={results}
          summary={summary}
          startScores={startScoresRef.current ?? {}}
          data={data}
          timedOut={timedOut}
          onRestart={(nextConfig) => onRestart(nextConfig, config)}
          onExit={onExit}
          onNavigate={onNavigate}
        />
      ) : (
        <main className="practice-main">
          <div className="practice-intro">
            <span className="eyebrow">{practiceLabel(config)}</span>
            <h1>{config.title}</h1>
            <p>{configSubtitle(config)}</p>
          </div>

          <section className="practice-card card">
            {paused ? (
              <div className="practice-paused" role="status">
                <div className="practice-paused-icon"><Pause size={26} /></div>
                <h2>练习已暂停</h2>
                <p>
                  {remainingSec !== null
                    ? `倒计时已冻结（剩余 ${formatClock(remainingSec)}），休息一下或喝口水再回来，进度和已填答案都会保留。`
                    : `计时已停止（当前有效用时 ${formatClock(elapsedSec)}），休息一下或喝口水再回来，进度和已填答案都会保留。`}
                </p>
                <button type="button" className="btn btn-primary btn-lg" onClick={togglePause}>
                  <Play size={17} /> 继续练习
                </button>
              </div>
            ) : (
            <>
            <div className="practice-meta">
              <SubjectBadge subject={q.subject} />
              <span className="meta-kp">{getKpLabel(q.kpId)}</span>
              <Stars value={q.difficulty} />
              {q.originWrongId && (
                <span className="meta-origin">
                  <Flag size={13} /> {config.retryWrongIds?.length ? '来自错题重练' : '来自错题复习'}
                </span>
              )}
              <span className="meta-counter">第 {index + 1} 题 / 共 {questions.length} 题</span>
            </div>

            {q.passage && (
              <div className="passage-card">
                <div className="passage-label"><BookOpen size={14} /> 阅读材料</div>
                <p>{q.passage}</p>
              </div>
            )}

            <div className="question-stem"><RichText text={q.stem} /></div>

            {q.type === 'choice' && q.options && (
              <div className={`option-list ${showAnswerArea ? '' : 'is-locked'}`} role="radiogroup" aria-label="选项">
                {q.options.map((option, optionIndex) => {
                  const letter = String.fromCharCode(65 + optionIndex)
                  const selected = input === letter
                  let extraClass = ''
                  if (!showAnswerArea) {
                    if (letter === choiceCorrectLetter) extraClass = 'is-correct'
                    else if (letter === choiceGivenLetter) extraClass = 'is-wrong'
                  }
                  return (
                    <button
                      key={letter}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={!showAnswerArea}
                      className={`option-item ${selected && showAnswerArea ? 'is-selected' : ''} ${extraClass}`}
                      onClick={() => setInput(letter)}
                    >
                      <span className="option-letter">{letter}</span>
                      <span className="option-text">{option}</span>
                      {showAnswerArea && optionIndex < 4 && <span className="kbd option-key" aria-hidden="true">{optionIndex + 1}</span>}
                      {!showAnswerArea && letter === choiceCorrectLetter && <CheckCircle2 size={18} className="option-mark correct" />}
                      {!showAnswerArea && letter === choiceGivenLetter && letter !== choiceCorrectLetter && <XCircle size={18} className="option-mark wrong" />}
                    </button>
                  )
                })}
              </div>
            )}

            {showAnswerArea && (
              <>
                {phase === 'retry' && (
                  <div className="retry-box">
                    <div className="retry-icon"><Lightbulb size={20} /></div>
                    <div>
                      <strong>还差一点，先别急着看答案</strong>
                      <p>{ERROR_REASON_ADVICE[q.errorType]} 看看下面的提示，再试一次。</p>
                    </div>
                  </div>
                )}

                {q.type === 'fill' && (
                  <>
                    <div className="answer-row">
                      <input
                        ref={answerInputRef}
                        className="answer-input"
                        value={input}
                        onChange={(event) => setInput(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                            event.preventDefault()
                            submit()
                          }
                        }}
                        placeholder={q.inputHint || '在这里写下你的答案'}
                        aria-label="你的答案"
                        autoFocus
                        autoComplete="off"
                        spellCheck={false}
                      />
                      {q.unit && <span className="unit-box">{q.unit}</span>}
                    </div>
                    {(q.subject === 'math' || q.subject === 'physics' || q.subject === 'chemistry' || q.subject === 'biology') && (
                      <SymbolBar
                        subject={q.subject}
                        onInsert={(sym) => insertSymbolAtCursor(answerInputRef.current, input, sym, setInput)}
                      />
                    )}
                  </>
                )}

                <div className="hint-area">
                  {hintLevel === 0 ? (
                    <button type="button" className="btn btn-ghost hint-trigger" onClick={revealHint}>
                      <Lightbulb size={16} /> 需要一点提示？ <span className="kbd hint-key">H</span>
                    </button>
                  ) : (
                    <div className="hint-box">
                      <div className="hint-head">
                        <span><Lightbulb size={16} /> 思路提示</span>
                        <span className="hint-count">{hintLevel} / 3</span>
                      </div>
                      {q.hints.slice(0, hintLevel).map((hint, hintIndex) => (
                        <div className="hint-item" key={hintIndex}>
                          <span className="hint-num">提示 {hintIndex + 1}</span>
                          <p>{hint}</p>
                        </div>
                      ))}
                      {hintLevel < 3 && (
                        <button type="button" className="btn btn-ghost btn-sm hint-more" onClick={revealHint}>
                          再提示一点 <ArrowRight size={14} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="answer-actions">
                  <button type="button" className="btn btn-primary btn-lg answer-submit" onClick={submit} disabled={!input.trim()}>
                    {phase === 'retry' ? '再试一次' : '提交批改'} <ArrowRight size={18} />
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={skip}>
                    我卡住了，看解析
                  </button>
                </div>

                <div className="shortcut-bar" aria-hidden="true">
                  <span className="shortcut-title">键盘快捷作答</span>
                  {q.type === 'choice' && q.options ? (
                    <>
                      <span><span className="kbd">A</span>–<span className="kbd">D</span> / <span className="kbd">1</span>–<span className="kbd">4</span> 选选项</span>
                      <span><span className="kbd">Enter</span> 提交</span>
                    </>
                  ) : (
                    <span><span className="kbd">Enter</span> 提交答案</span>
                  )}
                  <span><span className="kbd">H</span> 提示</span>
                </div>
              </>
            )}

            {showScratchpad && (
              <Scratchpad questionKey={`${index}-${q.id}`} onClose={() => setShowScratchpad(false)} />
            )}

            {!showAnswerArea && (
              <div className={`feedback-panel ${isCorrectPhase ? 'is-correct' : 'is-reviewed'}`}>
                <div className="feedback-head">
                  <div className="feedback-icon">
                    {isCorrectPhase ? <CheckCircle2 size={26} /> : <BookOpen size={26} />}
                  </div>
                  <div>
                    <h3>
                      {isCorrectPhase
                        ? lastResult?.firstTryCorrect
                          ? '批改正确！一次就答对'
                          : '订正正确！你抓住了关键'
                        : lastResult?.skipped
                          ? '这道题我们先跟着步骤走一遍'
                          : '这道题先放慢脚步，一起拆解'}
                    </h3>
                    <p>
                      {isCorrectPhase
                        ? lastResult?.firstTryCorrect
                          ? '审题和思路都在线，继续保持。再看看下面的步骤，把方法说清楚。'
                          : '第一次偏了一点，第二次调整得很棒。看看哪一步是关键。'
                        : lastResult?.skipped
                          ? '看懂每一步“为什么这样想”，比只记住答案更重要。'
                          : '已经认真试了两次，现在跟着拆解走一遍，会记得更牢。'}
                    </p>
                  </div>
                </div>

                <div className="answer-compare">
                  <div className={`compare-item ${isCorrectPhase ? 'right' : 'wrong'}`}>
                    <span>{isCorrectPhase && !lastResult?.firstTryCorrect ? '最终答案' : '你的答案'}</span>
                    <strong>{describeGiven(q, finalGiven)}</strong>
                    {!lastResult?.firstTryCorrect && firstWrongGiven && firstWrongGiven !== finalGiven && (
                      <em>第一次：{describeGiven(q, firstWrongGiven)}</em>
                    )}
                  </div>
                  <div className="compare-item right">
                    <span>正确答案</span>
                    <strong>{describeAnswer(q)}</strong>
                  </div>
                </div>

                {!lastResult?.firstTryCorrect && (
                  <div className="error-tip">
                    <strong>错因提示 · {q.errorType}</strong>
                    <p>{ERROR_REASON_ADVICE[q.errorType]}</p>
                  </div>
                )}

                <div className="solution-block">
                  <h4><Route size={17} /> 思路拆解</h4>
                  <ol className="solution-steps">
                    {q.steps.map((step, stepIndex) => (
                      <li key={stepIndex}>
                        <span className="step-num">{stepIndex + 1}</span>
                        <div>
                          <strong>{step.title}</strong>
                          <p><RichText text={step.content} /></p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="method-note">
                  <Lightbulb size={17} />
                  <div>
                    <strong>方法小结</strong>
                    <p><RichText text={q.explanation} /></p>
                  </div>
                </div>

                <div className="feedback-actions">
                  <button type="button" className="btn btn-primary btn-lg" onClick={next}>
                    {isLast ? '完成练习' : '下一题'} <ArrowRight size={18} />
                  </button>
                  <span className="feedback-hint">
                    <span className="kbd feedback-key">Enter</span>
                    {!isLast && <> 继续 · 已答 {answeredCount} / {questions.length} 题</>}
                  </span>
                </div>
              </div>
            )}
            </>
            )}
          </section>
        </main>
      )}

      <Modal
        open={showExit}
        onClose={() => setShowExit(false)}
        title="暂时离开这组练习？"
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setShowExit(false)}>继续练习</button>
            <button type="button" className="btn btn-danger" onClick={() => { setShowExit(false); onExit() }}>离开练习</button>
          </>
        }
      >
        <p className="modal-text">已经提交的题目会保留在练习记录里，但本组尚未完成的进度不会保存。要不要再坚持一下？</p>
      </Modal>
    </div>
  )
}
