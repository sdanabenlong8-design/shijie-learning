import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Lightbulb,
  Plus,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import type { LessonTab, PracticeConfig, SubjectId } from '../types'
import { ERROR_REASON_ADVICE, ERROR_REASON_COLORS, REGION, SUBJECTS, SUBJECT_ORDER, modulesOfStage } from '../data/subjects'
import { getKp, getSubjectKpsInOrder } from '../data/curriculum'
import {
  computeAllSubjectStats,
  diagnoseKp,
  getDailyStats,
  getStreak,
  type KpStat,
  type SubjectStat,
} from '../lib/analytics'
import { recommendedCount } from '../lib/generator'
import { buildReviewConfig, buildSingleKpConfig } from '../lib/practice'
import { formatDate } from '../lib/utils'
import { useApp } from '../state/AppContext'
import { TrendChart } from '../components/charts'
import { EmptyState, MasteryBadge, ProgressRing, ReasonChip, SubjectBadge, ToneBadge } from '../components/ui'

interface InsightsProps {
  subject: SubjectId
  onSubjectChange: (subject: SubjectId) => void
  onOpenLesson: (kpId: string, tab?: LessonTab) => void
  onStartPractice: (config: PracticeConfig) => void
  onOpenImport: () => void
}

function toneColor(tone: string): string {
  if (tone === 'coral') return '#c25c3b'
  if (tone === 'sun') return '#d18a2f'
  if (tone === 'blue') return '#3d6f9e'
  if (tone === 'green') return '#2f6b4f'
  return '#c8c3b6'
}

function moduleAverages(stat: SubjectStat, stage: 'primary' | 'senior'): { module: string; score: number | null; count: number }[] {
  return modulesOfStage(stat.subject, stage).map((module) => {
    const list = stat.kps.filter((k) => k.kp.module === module && k.hasData)
    return {
      module,
      score: list.length ? Math.round(list.reduce((sum, k) => sum + k.score, 0) / list.length) : null,
      count: list.length,
    }
  })
}

function subjectNarrative(stat: SubjectStat): string {
  if (!stat.weakest) return '还没有足够的练习数据，导入错题或完成一组练习后就能生成诊断。'
  const weakest = stat.weakest
  const second = stat.weakList[1]
  if (stat.assessedCount > 0 && weakest.score >= 88) {
    return `各板块发展比较均衡，「${weakest.kp.name}」相对最弱但也有 ${weakest.score} 分，保持复习节奏即可。`
  }
  if (weakest.score < 75) {
    return `当前最该先补「${weakest.kp.name}」（${weakest.score} 分）${second && second.score < 80 ? `，其次是「${second.kp.name}」（${second.score} 分）` : ''}。先补最弱的一块，提分最明显。`
  }
  return `整体比较稳，「${weakest.kp.name}」相对最弱（${weakest.score} 分），再练几轮就能站稳。`
}

export default function Insights({ subject, onSubjectChange, onOpenLesson, onStartPractice, onOpenImport }: InsightsProps) {
  const { data, stage } = useApp()
  const subjectStats = useMemo(() => computeAllSubjectStats(data, stage), [data, stage])
  const stat = subjectStats[subject]
  const meta = SUBJECTS[subject]
  const [selectedKpId, setSelectedKpId] = useState<string>(() => stat.weakest?.kp.id ?? getSubjectKpsInOrder(subject, stage)[0].id)
  const [range, setRange] = useState<7 | 14>(7)

  useEffect(() => {
    const next = computeAllSubjectStats(data, stage)[subject].weakest?.kp.id ?? getSubjectKpsInOrder(subject, stage)[0].id
    setSelectedKpId(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, stage])

  const selectedStat: KpStat = stat.kps.find((k) => k.kp.id === selectedKpId) ?? stat.kps[0]
  const diagnosis = diagnoseKp(selectedStat)
  const narrative = subjectNarrative(stat)
  const modules = moduleAverages(stat, stage)
  const daily = useMemo(() => getDailyStats(data.attempts, range, subject), [data.attempts, range, subject])
  const trendPoints = daily.map((day) => ({
    label: range === 7 ? day.label : `${new Date(day.date).getMonth() + 1}/${new Date(day.date).getDate()}`,
    value: day.accuracy,
  }))
  const rangeTotal = daily.reduce((sum, d) => sum + d.total, 0)
  const rangeCorrect = daily.reduce((sum, d) => sum + d.correct, 0)
  const rangeAccuracy = rangeTotal ? Math.round((rangeCorrect / rangeTotal) * 100) : null
  const maxErrorCount = Math.max(1, ...stat.errorCounts.map((item) => item.count))
  const topError = stat.errorCounts[0] ?? null
  const strengths = [...stat.kps].filter((k) => k.hasData).sort((a, b) => b.score - a.score).slice(0, 2)
  const weaknesses = stat.weakList.slice(0, 2)
  const weakestId = stat.weakest?.kp.id ?? null
  const dueCount = stat.dueCount
  const streak = getStreak(data.attempts)

  const selectKp = (kpId: string) => setSelectedKpId(kpId)

  return (
    <div className="page insights-page">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">学情分析</span>
          <h1>看清板块强弱，把力气花在刀刃上</h1>
          <p>
            掌握度综合了错题状态、难度和近期练习表现；每做一组题，分析都会跟着更新。
            {stage === 'senior' && <> 当前：高中 · {REGION.label} · {REGION.examMode}，{REGION.examPaper}。</>}
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onOpenImport}>
          <Plus size={17} /> 补充错题
        </button>
      </div>

      <div className="subject-tabs" role="tablist" aria-label="选择学科">
        {SUBJECT_ORDER.map((id) => {
          const s = subjectStats[id]
          const m = SUBJECTS[id]
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subject === id}
              className={`subject-tab ${subject === id ? 'is-active' : ''}`}
              style={{ ['--subject-color' as string]: m.color, ['--subject-soft' as string]: m.soft }}
              onClick={() => onSubjectChange(id)}
            >
              <span className="subject-tab-dot">{m.shortName}</span>
              <span className="subject-tab-text">
                <strong>{m.name}</strong>
                <small>{s.score === null ? '暂无数据' : `${s.score} 分 · ${s.level.label}`}</small>
              </span>
              <span className="subject-tab-score" style={{ color: m.color }}>{s.score ?? '—'}</span>
            </button>
          )
        })}
      </div>

      {stat.score === null ? (
        <div className="card">
          <EmptyState
            icon={<BarChart3 size={28} />}
            title={`${meta.name}还没有可分析的数据`}
            description={`导入几道${meta.name}错题，或直接做一组摸底练习，拾阶就能帮您找出薄弱板块。`}
            action={
              <div className="empty-action-row">
                <button type="button" className="btn btn-primary" onClick={onOpenImport}><Plus size={17} /> 导入{meta.name}错题</button>
                <button type="button" className="btn btn-secondary" onClick={() => onStartPractice(buildSingleKpConfig(data, getSubjectKpsInOrder(subject, stage)[0].id, 'weakness'))}>
                  做一组摸底练习
                </button>
              </div>
            }
          />
        </div>
      ) : (
        <>
          <section className="insight-hero card" style={{ ['--subject-color' as string]: meta.color, ['--subject-soft' as string]: meta.soft, ['--subject-ink' as string]: meta.ink }}>
            <div className="insight-hero-main">
              <ProgressRing value={stat.score ?? 0} size={132} stroke={11} color={meta.color}>
                <div className="insight-ring">
                  <strong>{stat.score}</strong>
                  <span>掌握度</span>
                </div>
              </ProgressRing>
              <div className="insight-hero-copy">
                <div className="insight-title-row">
                  <h2>{meta.name} · {stat.level.label}</h2>
                  {stat.trend !== 0 && (
                    <span className={`trend-chip ${stat.trend > 0 ? 'up' : 'down'}`}>
                      {stat.trend > 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                      较前半段 {stat.trend > 0 ? '+' : ''}{stat.trend}%
                    </span>
                  )}
                </div>
                <p>{narrative}</p>
                <div className="insight-hero-tags">
                  <MasteryBadge level={stat.level} />
                  <span>已评估 {stat.assessedCount} / {stat.totalKps} 个考点</span>
                  <span>连续练习 {streak} 天</span>
                </div>
              </div>
            </div>
            <div className="insight-hero-stats">
              <div><span>错题总数</span><strong>{stat.wrongCount}<small> 道</small></strong></div>
              <div><span>一次答对率</span><strong>{stat.accuracy === null ? '—' : `${stat.accuracy}%`}</strong></div>
              <div><span>练习题数</span><strong>{stat.attemptsCount}<small> 道</small></strong></div>
              <div><span>今日待复习</span><strong>{dueCount}<small> 道</small></strong></div>
            </div>
          </section>

          <div className="insight-layout">
            <div className="insight-main">
              <section className="card map-card">
                <div className="section-head">
                  <div>
                    <span className="eyebrow">板块掌握地图</span>
                    <h2>点击任意考点，查看诊断与提升方案</h2>
                  </div>
                  <div className="map-legend">
                    <span><i className="legend-dot urgent" /> 急需突破</span>
                    <span><i className="legend-dot weak" /> 需要巩固</span>
                    <span><i className="legend-dot steady" /> 基本掌握</span>
                    <span><i className="legend-dot strong" /> 掌握扎实</span>
                  </div>
                </div>

                <div className="module-chips">
                  {modules.map((item) => (
                    <div className="module-chip" key={item.module}>
                      <span>{item.module}</span>
                      <strong style={{ color: item.score === null ? 'var(--ink-3)' : toneColor(item.score < 60 ? 'coral' : item.score < 75 ? 'sun' : item.score < 88 ? 'blue' : 'green') }}>
                        {item.score ?? '—'}
                      </strong>
                    </div>
                  ))}
                </div>

                <div className="kp-map">
                  {stat.kps.map((item) => {
                    const selected = item.kp.id === selectedStat.kp.id
                    const color = toneColor(item.level.tone)
                    return (
                      <button
                        type="button"
                        key={item.kp.id}
                        className={`kp-row ${selected ? 'is-selected' : ''} ${!item.hasData ? 'is-empty' : ''}`}
                        onClick={() => selectKp(item.kp.id)}
                      >
                        <div className="kp-row-name">
                          <span className="kp-module">{item.kp.module}</span>
                          <strong>{item.kp.name}</strong>
                          {weakestId === item.kp.id && <span className="weakest-tag">最该先补</span>}
                        </div>
                        <div className="kp-row-bar">
                          <div className="bar-track">
                            <span style={{ width: `${item.hasData ? item.score : 0}%`, background: color }} />
                          </div>
                        </div>
                        <div className="kp-row-score">
                          <strong style={{ color }}>{item.hasData ? item.score : '—'}</strong>
                          <ToneBadge tone={item.level.tone}>{item.level.label}</ToneBadge>
                        </div>
                        <div className="kp-row-meta">
                          {item.hasData ? (
                            <>
                              <span>{item.wrongCount} 错题</span>
                              <span>{item.attemptsCount} 练习</span>
                              {item.trend !== 0 && (
                                <span className={item.trend > 0 ? 'trend-up' : 'trend-down'}>
                                  {item.trend > 0 ? <ArrowUpRight size={13} /> : <TrendingDown size={13} />}
                                  {Math.abs(item.trend)}%
                                </span>
                              )}
                            </>
                          ) : (
                            <span>尚未检测</span>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </div>

                <div className="strength-grid">
                  <div className="strength-box good">
                    <div className="strength-title"><CheckCircle2 size={16} /> 优势板块</div>
                    {strengths.length ? (
                      strengths.map((item) => (
                        <button type="button" key={item.kp.id} className="strength-item" onClick={() => selectKp(item.kp.id)}>
                          <span>{item.kp.name}</span>
                          <strong>{item.score} 分</strong>
                        </button>
                      ))
                    ) : (
                      <p className="muted-text small">还没有优势板块数据</p>
                    )}
                  </div>
                  <div className="strength-box weak">
                    <div className="strength-title"><Target size={16} /> 待加强板块</div>
                    {weaknesses.length ? (
                      weaknesses.map((item) => (
                        <button type="button" key={item.kp.id} className="strength-item" onClick={() => selectKp(item.kp.id)}>
                          <span>{item.kp.name}</span>
                          <strong>{item.score} 分</strong>
                        </button>
                      ))
                    ) : (
                      <p className="muted-text small">还没有待加强板块</p>
                    )}
                  </div>
                </div>
              </section>

              <section className="card trend-card">
                <div className="section-head">
                  <div>
                    <span className="eyebrow">进步曲线</span>
                    <h2>{meta.name}一次答对率变化</h2>
                  </div>
                  <div className="segmented small">
                    <button type="button" className={`seg-btn ${range === 7 ? 'is-active' : ''}`} onClick={() => setRange(7)}>近 7 天</button>
                    <button type="button" className={`seg-btn ${range === 14 ? 'is-active' : ''}`} onClick={() => setRange(14)}>近 14 天</button>
                  </div>
                </div>
                <TrendChart points={trendPoints} color={meta.color} />
                <div className="trend-summary">
                  <div><span>区间练习题数</span><strong>{rangeTotal} 道</strong></div>
                  <div><span>区间一次答对率</span><strong>{rangeAccuracy === null ? '—' : `${rangeAccuracy}%`}</strong></div>
                  <div>
                    <span>近期趋势</span>
                    <strong className={stat.trend > 0 ? 'trend-up' : stat.trend < 0 ? 'trend-down' : ''}>
                      {stat.trend > 0 ? `上升 ${stat.trend}%` : stat.trend < 0 ? `下降 ${Math.abs(stat.trend)}%` : '暂时持平'}
                    </strong>
                  </div>
                  <div><span>统计截至</span><strong>{formatDate(Date.now())}</strong></div>
                </div>
              </section>
            </div>

            <aside className="insight-side">
              <section className="card kp-detail-card" style={{ ['--subject-color' as string]: meta.color, ['--subject-soft' as string]: meta.soft }}>
                <div className="kp-detail-head">
                  <div className="kp-detail-title">
                    <span className="eyebrow">考点诊断</span>
                    <h3>{selectedStat.kp.name}</h3>
                    <div className="kp-detail-badges">
                      <SubjectBadge subject={subject} size="sm" />
                      <span className="meta-kp">{selectedStat.kp.module}</span>
                      <MasteryBadge level={selectedStat.level} />
                    </div>
                  </div>
                  <ProgressRing value={selectedStat.hasData ? selectedStat.score : 0} size={84} stroke={8} color={meta.color}>
                    <div className="ring-score small">
                      <strong>{selectedStat.hasData ? selectedStat.score : '—'}</strong>
                      <span>掌握度</span>
                    </div>
                  </ProgressRing>
                </div>

                <div className="diagnosis-block">
                  <h4><Sparkles size={16} /> 诊断结论</h4>
                  <p className="diagnosis-headline">{diagnosis.headline}</p>
                  <p className="diagnosis-evidence">{diagnosis.evidence}</p>
                </div>

                {selectedStat.hasData && (
                  <div className="evidence-grid">
                    <div><span>相关错题</span><strong>{selectedStat.wrongCount} 道</strong></div>
                    <div><span>一次答对率</span><strong>{selectedStat.accuracy === null ? '—' : `${selectedStat.accuracy}%`}</strong></div>
                    <div><span>待复习</span><strong>{selectedStat.pendingCount} 道</strong></div>
                    <div><span>已掌握</span><strong>{selectedStat.masteredCount} 道</strong></div>
                  </div>
                )}

                {selectedStat.errorReasons.length > 0 && (
                  <div className="diagnosis-reasons">
                    <span className="mini-label">主要错因</span>
                    <div className="reason-row">
                      {selectedStat.errorReasons.map((reason) => (
                        <ReasonChip key={reason} reason={reason} />
                      ))}
                    </div>
                  </div>
                )}

                <div className="plan-block">
                  <h4><Lightbulb size={16} /> 建议这样补</h4>
                  <ol className="plan-steps">
                    {diagnosis.steps.map((step, index) => (
                      <li key={index}>
                        <span className="step-num">{index + 1}</span>
                        <p>{step}</p>
                      </li>
                    ))}
                  </ol>
                  <p className="plan-advice">{diagnosis.patternAdvice}</p>
                </div>

                <div className="kp-detail-actions">
                  <button type="button" className="btn btn-primary" onClick={() => onOpenLesson(selectedStat.kp.id, 'knowledge')}>
                    <BookOpen size={16} /> 专项突破
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => onStartPractice(buildSingleKpConfig(data, selectedStat.kp.id, 'weakness'))}
                  >
                    直接练 {recommendedCount(selectedStat.kp.id)} 道 <ArrowRight size={15} />
                  </button>
                </div>
              </section>

              <section className="card error-card">
                <div className="section-head compact">
                  <div>
                    <span className="eyebrow">错误归因</span>
                    <h2>孩子主要卡在哪一步</h2>
                  </div>
                </div>
                {stat.errorCounts.length === 0 ? (
                  <p className="muted-text">还没有标注错误原因。导入或编辑错题时选上错因，这里就能看出孩子的失分习惯。</p>
                ) : (
                  <>
                    <div className="error-bars">
                      {stat.errorCounts.map((item) => (
                        <div className="error-bar-row" key={item.reason}>
                          <span className="error-bar-label">{item.reason}</span>
                          <div className="error-bar-track">
                            <span style={{ width: `${(item.count / maxErrorCount) * 100}%`, background: ERROR_REASON_COLORS[item.reason] }} />
                          </div>
                          <strong>{item.count}</strong>
                        </div>
                      ))}
                    </div>
                    {topError && (
                      <div className="error-advice">
                        <Lightbulb size={16} />
                        <div>
                          <strong>最需要先改的习惯：{topError.reason}</strong>
                          <p>{ERROR_REASON_ADVICE[topError.reason]}</p>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>

              {dueCount > 0 && (
                <section className="side-cta card">
                  <CalendarClock size={22} />
                  <div>
                    <strong>{meta.name}有 {dueCount} 道错题今天到期</strong>
                    <p>趁热打铁复习一组，把刚补的方法稳住。</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const config = buildReviewConfig(data)
                      if (config) onStartPractice(config)
                    }}
                  >
                    复习到期错题
                  </button>
                </section>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
