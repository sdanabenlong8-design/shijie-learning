import { useMemo } from 'react'
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Flame,
  Layers,
  Lock,
  Medal,
  Printer,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import type { PracticeConfig, ViewId } from '../types'
import { SUBJECTS } from '../data/subjects'
import { getKp } from '../data/curriculum'
import {
  getBadges,
  getDailyStats,
  getLevelInfo,
  getRecentSessions,
  getStreak,
  getUpcomingReviews,
  getXp,
  LEVELS,
  subjectDisplayName,
  type Badge,
} from '../lib/analytics'
import { buildReviewConfig } from '../lib/practice'
import { computeWeeklyReport, openWeeklyReport } from '../lib/weekly'
import { formatDate, formatDateTime, formatDuration, relativeDate, truncate } from '../lib/utils'
import { useApp } from '../state/AppContext'
import { TrendChart } from '../components/charts'
import HeatmapCalendar from '../components/HeatmapCalendar'
import { StatusBadge, SubjectBadge, ToneBadge } from '../components/ui'

interface GrowthProps {
  onStartPractice: (config: PracticeConfig) => void
  onOpenWrong: (id: string) => void
  onNavigate: (view: ViewId, param?: string) => void
}

const BADGE_ICONS: Record<Badge['icon'], typeof Sparkles> = {
  spark: Sparkles,
  flame: Flame,
  target: Target,
  star: Star,
  check: CheckCircle2,
  layers: Layers,
  trophy: Trophy,
}

export default function Growth({ onStartPractice, onOpenWrong, onNavigate }: GrowthProps) {
  const { data, stage, notify } = useApp()
  const { wrongs, attempts, sessions, profile } = data
  const weekly = useMemo(() => computeWeeklyReport(data), [data])
  const xp = getXp(data)
  const level = getLevelInfo(xp)
  const streak = getStreak(attempts)
  const badges = getBadges(data)
  const earnedCount = badges.filter((b) => b.earned).length
  const firsts = attempts.filter((a) => a.firstTry)
  const accuracy = firsts.length ? Math.round((firsts.filter((a) => a.correct).length / firsts.length) * 100) : null
  const masteredCount = wrongs.filter((w) => w.status === 'mastered').length
  const dueCount = wrongs.filter((w) => w.status !== 'mastered').length
  const daily14 = useMemo(() => getDailyStats(attempts, 14), [attempts])
  const trendPoints = daily14.map((day) => ({
    label: `${new Date(day.date).getMonth() + 1}/${new Date(day.date).getDate()}`,
    value: day.accuracy,
  }))
  const rangeTotal = daily14.reduce((sum, d) => sum + d.total, 0)
  const rangeCorrect = daily14.reduce((sum, d) => sum + d.correct, 0)
  const bestDay = daily14.filter((d) => d.total > 0).sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0))[0] ?? null
  const reviews = useMemo(() => getUpcomingReviews(wrongs), [wrongs])
  const recentSessions = getRecentSessions(sessions, 6)

  const startReview = () => {
    const config = buildReviewConfig(data)
    if (config) onStartPractice(config)
    else notify('今天没有到期的错题。', 'info')
  }

  const printWeekly = () => {
    const opened = openWeeklyReport(weekly, { childName: profile.childName, stage })
    if (opened) notify('已生成本周学习报告，可在新窗口中打印或另存为 PDF。', 'success')
    else notify('浏览器拦截了新窗口，已改为下载周报文件。', 'info')
  }

  return (
    <div className="page growth-page">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">成长记录</span>
          <h1>每一次认真订正，都算数</h1>
          <p>这里记录 {profile.childName} 的练习节奏、掌握进度和复习安排。不跟别人比，只看自己有没有比昨天更清楚一点。</p>
        </div>
      </div>

      <section className="growth-hero card">
        <div className="growth-hero-left">
          <div className="level-medal">
            <span className="level-medal-ring" />
            <div>
              <small>Lv.{level.index + 1}</small>
              <strong>{level.name}</strong>
            </div>
          </div>
          <div className="level-progress">
            <div className="level-progress-head">
              <span>成长经验值</span>
              <strong>{xp} <small>XP</small></strong>
            </div>
            <div className="level-bar">
              <span style={{ width: `${level.progress}%` }} />
            </div>
            <div className="level-progress-foot">
              <span>{level.name} · {level.levelStart} XP</span>
              <span>{level.nextName ? `还差 ${level.xpToNext} XP 升级到「${level.nextName}」` : '已经到达最高等级'}</span>
            </div>
            <div className="level-path">
              {LEVELS.map((item, index) => (
                <div key={item.name} className={`level-step ${index <= level.index ? 'is-reached' : ''} ${index === level.index ? 'is-current' : ''}`}>
                  <span className="level-step-dot">{index < level.index ? <Check size={11} strokeWidth={3} /> : index + 1}</span>
                  <span className="level-step-name">{item.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="growth-hero-stats">
          <div><span><Flame size={15} /> 连续练习</span><strong>{streak}<small> 天</small></strong></div>
          <div><span><BookOpen size={15} /> 累计练习</span><strong>{firsts.length}<small> 道</small></strong></div>
          <div><span><Medal size={15} /> 已掌握错题</span><strong>{masteredCount}<small> 道</small></strong></div>
          <div><span><Target size={15} /> 一次答对率</span><strong>{accuracy === null ? '—' : `${accuracy}%`}</strong></div>
        </div>
      </section>

      <div className="growth-layout">
        <div className="growth-main">
          <section className="card growth-trend-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">成长曲线</span>
                <h2>近 14 天一次答对率</h2>
              </div>
              <span className="soft-chip">整体趋势</span>
            </div>
            <TrendChart points={trendPoints} color="var(--forest)" />
            <div className="trend-summary">
              <div><span>14 天练习题数</span><strong>{rangeTotal} 道</strong></div>
              <div><span>14 天一次答对率</span><strong>{rangeTotal ? `${Math.round((rangeCorrect / rangeTotal) * 100)}%` : '—'}</strong></div>
              <div><span>最佳单日</span><strong>{bestDay ? `${bestDay.label} · ${bestDay.accuracy}%` : '—'}</strong></div>
              <div><span>当前连续</span><strong>{streak} 天</strong></div>
            </div>
          </section>

          <HeatmapCalendar attempts={attempts} weeks={20} />

          <section className="card weekly-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">本周学习报告</span>
                <h2>这一周，你走了多远</h2>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={printWeekly}>
                <Printer size={15} /> 打印周报
              </button>
            </div>
            <div className="weekly-stats">
              <div><span>本周练习</span><strong>{weekly.attempts}<small> 题</small></strong></div>
              <div><span>一次答对率</span><strong>{weekly.accuracy === null ? '—' : `${weekly.accuracy}%`}</strong></div>
              <div><span>练习次数</span><strong>{weekly.sessions}<small> 次</small></strong></div>
              <div><span>学习时长</span><strong>{weekly.durationMin}<small> 分钟</small></strong></div>
              <div><span>活跃天数</span><strong>{weekly.activeDays}<small> 天</small></strong></div>
            </div>
            <div className="weekly-cols">
              <div>
                <h3>仍需加强</h3>
                {weekly.weakKps.length > 0 ? (
                  <div className="weekly-kps">
                    {weekly.weakKps.map((item) => (
                      <div className="weekly-kp" key={item.kpId}>
                        <span>{item.name}</span>
                        <em>{item.accuracy}%</em>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="weekly-empty">本周没有明显薄弱的考点。</p>
                )}
              </div>
              <div>
                <h3>表现不错</h3>
                {weekly.strongKps.length > 0 ? (
                  <div className="weekly-kps">
                    {weekly.strongKps.map((item) => (
                      <div className="weekly-kp" key={item.kpId}>
                        <span>{item.name}</span>
                        <em>{item.accuracy}%</em>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="weekly-empty">继续积累练习数据。</p>
                )}
              </div>
            </div>
            {weekly.advice.length > 0 && (
              <ul className="weekly-advice">
                {weekly.advice.map((line) => (
                  <li key={line}><Sparkles size={13} /> {line}</li>
                ))}
              </ul>
            )}
          </section>

          <section className="card schedule-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">复习日程</span>
                <h2>按节奏复习，不容易忘</h2>
              </div>
              {reviews.due.length > 0 && (
                <button type="button" className="btn btn-primary btn-sm" onClick={startReview}>
                  <RotateCcw size={15} /> 复习到期错题
                </button>
              )}
            </div>
            {wrongs.length === 0 ? (
              <div className="schedule-empty">
                <CalendarClock size={24} />
                <p>还没有错题复习安排。导入错题后，拾阶会按“1 天 → 3 天 → 7 天”的节奏提醒复习。</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('wrongs')}>去错题本</button>
              </div>
            ) : (
              <div className="schedule-groups">
                {reviews.due.length > 0 && (
                  <div className="schedule-group">
                    <div className="schedule-group-head">
                      <span className="schedule-dot due" />
                      <strong>今天需要复习</strong>
                      <span className="count-pill">{reviews.due.length} 道</span>
                    </div>
                    <div className="schedule-list">
                      {reviews.due.slice(0, 5).map((wrong) => (
                        <button type="button" key={wrong.id} className="schedule-item" onClick={() => onOpenWrong(wrong.id)}>
                          <span className="schedule-subject" style={{ background: SUBJECTS[wrong.subject].soft, color: SUBJECTS[wrong.subject].color }}>
                            {SUBJECTS[wrong.subject].shortName}
                          </span>
                          <span className="schedule-text">
                            <strong>{getKp(wrong.kpId).name}</strong>
                            <small>{truncate(wrong.stem, 52)}</small>
                          </span>
                          <StatusBadge status={wrong.status} />
                          <span className="schedule-date">{relativeDate(wrong.nextReviewAt ?? Date.now())}</span>
                        </button>
                      ))}
                    </div>
                    {reviews.due.length > 5 && <p className="schedule-more">还有 {reviews.due.length - 5} 道到期错题，完成这一组后再继续。</p>}
                  </div>
                )}
                {reviews.tomorrow.length > 0 && (
                  <div className="schedule-group">
                    <div className="schedule-group-head">
                      <span className="schedule-dot tomorrow" />
                      <strong>明天</strong>
                      <span className="count-pill soft">{reviews.tomorrow.length} 道</span>
                    </div>
                    <div className="schedule-list">
                      {reviews.tomorrow.slice(0, 3).map((wrong) => (
                        <button type="button" key={wrong.id} className="schedule-item" onClick={() => onOpenWrong(wrong.id)}>
                          <span className="schedule-subject" style={{ background: SUBJECTS[wrong.subject].soft, color: SUBJECTS[wrong.subject].color }}>
                            {SUBJECTS[wrong.subject].shortName}
                          </span>
                          <span className="schedule-text">
                            <strong>{getKp(wrong.kpId).name}</strong>
                            <small>{truncate(wrong.stem, 52)}</small>
                          </span>
                          <StatusBadge status={wrong.status} />
                          <span className="schedule-date">{relativeDate(wrong.nextReviewAt ?? Date.now())}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {reviews.later.length > 0 && (
                  <div className="schedule-group">
                    <div className="schedule-group-head">
                      <span className="schedule-dot later" />
                      <strong>之后安排</strong>
                      <span className="count-pill soft">{reviews.later.length} 道</span>
                    </div>
                    <div className="schedule-list">
                      {reviews.later.slice(0, 3).map((wrong) => (
                        <button type="button" key={wrong.id} className="schedule-item" onClick={() => onOpenWrong(wrong.id)}>
                          <span className="schedule-subject" style={{ background: SUBJECTS[wrong.subject].soft, color: SUBJECTS[wrong.subject].color }}>
                            {SUBJECTS[wrong.subject].shortName}
                          </span>
                          <span className="schedule-text">
                            <strong>{getKp(wrong.kpId).name}</strong>
                            <small>{truncate(wrong.stem, 52)}</small>
                          </span>
                          <StatusBadge status={wrong.status} />
                          <span className="schedule-date">{relativeDate(wrong.nextReviewAt ?? Date.now())}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {reviews.mastered.length > 0 && (
                  <div className="schedule-group">
                    <div className="schedule-group-head">
                      <span className="schedule-dot mastered" />
                      <strong>已掌握，保持回顾</strong>
                      <span className="count-pill soft">{reviews.mastered.length} 道</span>
                    </div>
                    <div className="schedule-list">
                      {reviews.mastered.slice(0, 3).map((wrong) => (
                        <button type="button" key={wrong.id} className="schedule-item" onClick={() => onOpenWrong(wrong.id)}>
                          <span className="schedule-subject" style={{ background: SUBJECTS[wrong.subject].soft, color: SUBJECTS[wrong.subject].color }}>
                            {SUBJECTS[wrong.subject].shortName}
                          </span>
                          <span className="schedule-text">
                            <strong>{getKp(wrong.kpId).name}</strong>
                            <small>{truncate(wrong.stem, 52)}</small>
                          </span>
                          <StatusBadge status={wrong.status} />
                          <span className="schedule-date">{relativeDate(wrong.nextReviewAt ?? Date.now())}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <section className="card sessions-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">练习记录</span>
                <h2>最近完成的整组练习</h2>
              </div>
              <span className="soft-chip">共 {sessions.length} 组</span>
            </div>
            {recentSessions.length === 0 ? (
              <div className="schedule-empty">
                <Clock3 size={24} />
                <p>还没有完成过整组练习。完成一组后，这里会留下答对情况和用时。</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('lessons')}>去专项突破</button>
              </div>
            ) : (
              <div className="session-list">
                {recentSessions.map((session) => {
                  const rate = session.total ? Math.round((session.correct / session.total) * 100) : 0
                  const subjectColor = session.subject === 'mixed' ? 'var(--forest)' : SUBJECTS[session.subject].color
                  return (
                    <div className="session-item" key={session.id}>
                      <div className="session-badge" style={{ background: session.subject === 'mixed' ? 'var(--forest-soft)' : SUBJECTS[session.subject].soft, color: subjectColor }}>
                        {session.subject === 'mixed' ? <Sparkles size={18} /> : SUBJECTS[session.subject].shortName}
                      </div>
                      <div className="session-main">
                        <div className="session-title-row">
                          <strong>{session.title}</strong>
                          <span className="session-sub">{subjectDisplayName(session.subject)}</span>
                        </div>
                        <div className="session-meta">
                          <span>{formatDateTime(session.createdAt)}</span>
                          <span>答对 {session.correct}/{session.total}</span>
                          <span>一次答对 {session.firstTryCorrect}/{session.total}</span>
                          <span>用时 {formatDuration(session.durationSec)}</span>
                        </div>
                      </div>
                      <div className={`session-rate ${rate >= 80 ? 'good' : rate >= 60 ? 'mid' : 'low'}`}>
                        <strong>{rate}%</strong>
                        <span>答对率</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        <aside className="growth-side">
          <section className="card badges-card">
            <div className="section-head compact">
              <div>
                <span className="eyebrow">成长徽章</span>
                <h2>已经点亮 {earnedCount} / {badges.length} 枚</h2>
              </div>
              <Trophy size={20} className="badge-trophy" />
            </div>
            <div className="badge-grid">
              {badges.map((badge) => {
                const Icon = BADGE_ICONS[badge.icon]
                return (
                  <div className={`badge-item ${badge.earned ? 'is-earned' : 'is-locked'}`} key={badge.id}>
                    <div className="badge-icon">
                      <Icon size={20} />
                      {!badge.earned && <span className="badge-lock"><Lock size={10} /></span>}
                    </div>
                    <strong>{badge.name}</strong>
                    <p>{badge.description}</p>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="card xp-card">
            <div className="section-head compact">
              <div>
                <span className="eyebrow">经验值规则</span>
                <h2>认真过程，也值得被看见</h2>
              </div>
            </div>
            <ul className="xp-rules">
              <li><span className="xp-icon green"><CheckCircle2 size={15} /></span><span>答对一道题</span><strong>+8 XP</strong></li>
              <li><span className="xp-icon sun"><RotateCcw size={15} /></span><span>答错但认真订正</span><strong>+3 XP</strong></li>
              <li><span className="xp-icon coral"><Target size={15} /></span><span>攻克一道错题</span><strong>+20 XP</strong></li>
              <li><span className="xp-icon blue"><Layers size={15} /></span><span>完成一组练习</span><strong>+8 XP</strong></li>
            </ul>
            <p className="xp-note">经验值只记录在这台设备上，用来鼓励孩子和昨天的自己比一比。</p>
          </section>

          <section className="parent-note growth-note">
            <div className="parent-note-icon"><TrendingUp size={18} /></div>
            <div>
              <span className="eyebrow">给家长的一句话</span>
              <p>看到孩子订正正确时，可以具体地夸：“你这次先画了线段图，再列式，思路很清楚。”具体的肯定会比“真棒”更有力量。</p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
