import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Compass,
  Layers,
  Lightbulb,
  ListChecks,
  Play,
  RotateCcw,
  Route,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
} from 'lucide-react'
import type { LessonTab, PracticeConfig, SubjectId } from '../types'
import { REGION, SENIOR_TEXTBOOKS, SUBJECTS } from '../data/subjects'
import { getAllKpsInOrder, getKp } from '../data/curriculum'
import { computeKpStat, diagnoseKp } from '../lib/analytics'
import { recommendedCount } from '../lib/generator'
import { buildSingleKpConfig } from '../lib/practice'
import { useApp } from '../state/AppContext'
import PhysicsDiagram from '../components/PhysicsDiagram'
import RichText from '../components/RichText'
import { MasteryBadge, ProgressRing, SubjectBadge, ToneBadge } from '../components/ui'

interface LessonsProps {
  kpId: string
  tab: LessonTab
  onTabChange: (tab: LessonTab) => void
  onSelectKp: (kpId: string) => void
  onStartPractice: (config: PracticeConfig) => void
  onOpenInsights: (subject: SubjectId) => void
  onOpenFlashcards: (subject: SubjectId) => void
  onOpenCustomQuiz: (subject: SubjectId) => void
}

const TABS: { id: LessonTab; label: string; icon: typeof BookOpen; hint: string }[] = [
  { id: 'knowledge', label: '知识锦囊', icon: BookOpen, hint: '3 分钟看懂核心方法' },
  { id: 'example', label: '例题拆解', icon: Route, hint: '一步一步说出思路' },
  { id: 'practice', label: '引导练习', icon: Play, hint: '同类题检验，错了先给提示' },
]

export default function Lessons({
  kpId,
  tab,
  onTabChange,
  onSelectKp,
  onStartPractice,
  onOpenInsights,
  onOpenFlashcards,
  onOpenCustomQuiz,
}: LessonsProps) {
  const { data, stage, notify } = useApp()
  const kp = getKp(kpId)
  const subject = SUBJECTS[kp.subject]
  const stat = useMemo(() => computeKpStat(data, kp), [data, kp])
  const diagnosis = diagnoseKp(stat)
  const count = recommendedCount(kp.id)
  const [revealed, setRevealed] = useState(0)

  useEffect(() => {
    setRevealed(0)
  }, [kpId])

  const candidates = useMemo(() => {
    const all = getAllKpsInOrder(stage)
    const assessed = all.map((item) => computeKpStat(data, item)).filter((k) => k.hasData)
    const sorted = [...assessed].sort((a, b) => a.score - b.score || b.pendingCount - a.pendingCount)
    const list = sorted.slice(0, 8)
    if (!list.some((k) => k.kp.id === kp.id)) {
      list.unshift(computeKpStat(data, kp))
    }
    for (const item of all) {
      if (list.length >= 9) break
      if (!list.some((k) => k.kp.id === item.id)) list.push(computeKpStat(data, item))
    }
    return list.slice(0, 9)
  }, [data, kp, stage])

  const exampleSteps = kp.example.steps
  const allRevealed = revealed >= exampleSteps.length

  const startLessonPractice = () => {
    onStartPractice(buildSingleKpConfig(data, kp.id, 'lesson'))
  }

  const nextReveal = () => setRevealed((n) => Math.min(exampleSteps.length, n + 1))

  return (
    <div className="page lessons-page">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">专项突破</span>
          <h1>先看懂，再练会，一次只攻一个考点</h1>
          <p>
            左边是按掌握度排出的待突破考点。每个考点都按“知识锦囊 → 例题拆解 → 引导练习”三步走。
            {stage === 'senior' && <> 当前：高中 · {REGION.label}，{REGION.examMode}，{REGION.examPaper}。</>}
          </p>
        </div>
        <div className="page-intro-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenFlashcards(kp.subject)}>
            <Layers size={15} /> {subject.name}闪卡速记
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenCustomQuiz(kp.subject)}>
            <Timer size={15} /> {subject.name}限时小测
          </button>
        </div>
      </div>

      <div className="lesson-layout">
        <aside className="lesson-side card">
          <div className="lesson-side-head">
            <span className="eyebrow">待突破考点</span>
            <h3>从最弱的一块开始</h3>
            <p>掌握度越低排得越靠前，点击切换。</p>
          </div>
          <div className="lesson-candidates">
            {candidates.map((item) => {
              const itemSubject = SUBJECTS[item.kp.subject]
              const active = item.kp.id === kp.id
              return (
                <button
                  type="button"
                  key={item.kp.id}
                  className={`candidate-item ${active ? 'is-active' : ''}`}
                  style={{ ['--subject-color' as string]: itemSubject.color, ['--subject-soft' as string]: itemSubject.soft }}
                  onClick={() => onSelectKp(item.kp.id)}
                >
                  <span className="candidate-dot">{itemSubject.shortName}</span>
                  <span className="candidate-text">
                    <strong>{item.kp.name}</strong>
                    <small>{item.kp.module}</small>
                  </span>
                  <span className="candidate-score">
                    <b>{item.hasData ? item.score : '—'}</b>
                    <ToneBadge tone={item.level.tone}>{item.level.label}</ToneBadge>
                  </span>
                </button>
              )
            })}
          </div>
          <button type="button" className="lesson-side-link" onClick={() => onOpenInsights(kp.subject)}>
            查看{subject.name}完整学情 <ArrowRight size={15} />
          </button>
        </aside>

        <div className="lesson-main">
          <section className="lesson-hero card" style={{ ['--subject-color' as string]: subject.color, ['--subject-soft' as string]: subject.soft, ['--subject-ink' as string]: subject.ink }}>
            <div className="lesson-hero-copy">
              <div className="lesson-hero-tags">
                <SubjectBadge subject={kp.subject} />
                <span className="meta-kp">{kp.module}</span>
                <MasteryBadge level={stat.level} />
              </div>
              <h2>{kp.name}</h2>
              <p>{kp.summary}</p>
              <div className="lesson-hero-meta">
                <span><Target size={14} /> 相关错题 {stat.wrongCount} 道</span>
                <span><TrendingUp size={14} /> 已练习 {stat.attemptsCount} 道</span>
                <span><Lightbulb size={14} /> 主要卡点：{stat.errorReasons[0] ?? '暂无'}</span>
                {stage === 'senior' && <span><BookOpen size={14} /> 教材：{SENIOR_TEXTBOOKS[kp.subject]}</span>}
              </div>
            </div>
            <div className="lesson-hero-score">
              <ProgressRing value={stat.hasData ? stat.score : 0} size={102} stroke={9} color={subject.color}>
                <div className="ring-score">
                  <strong>{stat.hasData ? stat.score : '—'}</strong>
                  <span>掌握度</span>
                </div>
              </ProgressRing>
              <span className="lesson-hero-score-note">
                {stat.hasData ? `目标：练到 85 分以上` : '先做一组摸底练习'}
              </span>
            </div>
          </section>

          <div className="lesson-tabs" role="tablist" aria-label="学习步骤">
            {TABS.map((item, index) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className={`lesson-tab ${tab === item.id ? 'is-active' : ''}`}
                  onClick={() => onTabChange(item.id)}
                >
                  <span className="lesson-tab-index">{index + 1}</span>
                  <Icon size={18} />
                  <span className="lesson-tab-text">
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                </button>
              )
            })}
          </div>

          {tab === 'knowledge' && (
            <div className="knowledge-grid">
              {kp.subject === 'physics' && <PhysicsDiagram kpId={kp.id} />}
              <section className="card knowledge-card">
                <div className="knowledge-head">
                  <span className="knowledge-icon green"><Compass size={19} /></span>
                  <h3>核心概念</h3>
                </div>
                <ul className="concept-list">
                  {kp.knowledge.core.map((line, index) => (
                    <li key={index}>
                      <span className="concept-num">{index + 1}</span>
                      <p><RichText text={line} /></p>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="card knowledge-card">
                <div className="knowledge-head">
                  <span className="knowledge-icon blue"><ListChecks size={19} /></span>
                  <h3>解题方法</h3>
                </div>
                <ol className="method-list">
                  {kp.knowledge.method.map((step, index) => (
                    <li key={index}>
                      <span className="method-num">{index + 1}</span>
                      <div>
                        <strong>{step.title}</strong>
                        <p><RichText text={step.detail} /></p>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="card knowledge-card">
                <div className="knowledge-head">
                  <span className="knowledge-icon coral"><AlertTriangle size={19} /></span>
                  <h3>最容易掉进的坑</h3>
                </div>
                <ul className="pitfall-list">
                  {kp.knowledge.pitfalls.map((line, index) => (
                    <li key={index}>
                      <span className="pitfall-x">×</span>
                      <p><RichText text={line} /></p>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="tip-card">
                <div className="tip-card-icon"><Lightbulb size={22} /></div>
                <div>
                  <span className="eyebrow light">记忆口诀</span>
                  <p>{kp.knowledge.tip}</p>
                  <div className="tip-card-actions">
                    <button type="button" className="btn btn-sun btn-sm" onClick={() => onTabChange('example')}>
                      去拆一道例题 <ArrowRight size={15} />
                    </button>
                  </div>
                </div>
              </section>

              {stat.hasData && (
                <section className="card lesson-diagnosis-strip">
                  <div className="lesson-diagnosis-icon"><Sparkles size={18} /></div>
                  <div>
                    <strong>结合{subject.name}学情的提醒</strong>
                    <p>{diagnosis.evidence} {diagnosis.patternAdvice}</p>
                  </div>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onTabChange('practice')}>
                    学完去练习 <ArrowRight size={14} />
                  </button>
                </section>
              )}
            </div>
          )}

          {tab === 'example' && (
            <section className="card example-card">
              <div className="example-head">
                <div>
                  <span className="eyebrow">例题拆解</span>
                  <h3>先遮住步骤，自己想一想再揭晓</h3>
                  <p>每点一次“下一步”，只看一步。看完试着用自己的话把这一步说出来。</p>
                </div>
                <div className="example-progress">
                  <span>已展开</span>
                  <strong>{Math.min(revealed, exampleSteps.length)} / {exampleSteps.length} 步</strong>
                </div>
              </div>

              <div className="example-stem">
                <span className="example-label">例题</span>
                <p><RichText text={kp.example.stem} /></p>
              </div>

              <div className="example-steps">
                {exampleSteps.map((step, index) => {
                  const visible = index < revealed
                  return (
                    <div className={`example-step ${visible ? 'is-visible' : 'is-hidden'}`} key={index}>
                      <div className="example-step-num">{index + 1}</div>
                      {visible ? (
                        <div className="example-step-body">
                          <span className="example-step-kicker">第 {index + 1} 步</span>
                          <strong>{step.title}</strong>
                          <p><RichText text={step.content} /></p>
                        </div>
                      ) : (
                        <div className="example-step-placeholder">
                          <span className="example-step-kicker">第 {index + 1} 步</span>
                          <span><CircleHelp size={16} /> 先想一想，再揭晓这一步</span>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {allRevealed && (
                <div className="example-answer">
                  <div className="example-answer-icon"><CheckCircle2 size={22} /></div>
                  <div>
                    <span className="eyebrow">答案</span>
                    <p>{kp.example.answer}</p>
                  </div>
                </div>
              )}

              <div className="example-actions">
                {!allRevealed ? (
                  <>
                    <button type="button" className="btn btn-primary btn-lg" onClick={nextReveal}>
                      {revealed === 0 ? '我想好了，看第一步' : `下一步：${exampleSteps[revealed].title}`} <ArrowRight size={18} />
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setRevealed(exampleSteps.length)}>
                      全部展开
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="btn btn-primary btn-lg" onClick={startLessonPractice}>
                      <Play size={17} fill="currentColor" /> 我懂了，去练 {count} 道同类题
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setRevealed(0)}>
                      <RotateCcw size={16} /> 重新拆解
                    </button>
                  </>
                )}
              </div>
            </section>
          )}

          {tab === 'practice' && (
            <section className="card practice-start-card">
              <div className="practice-start-top">
                <div className="practice-start-icon"><Target size={28} /></div>
                <div>
                  <span className="eyebrow">引导练习</span>
                  <h3>{count} 道同类题，检验是不是真的会了</h3>
                  <p>
                    {stat.hasData && stat.score >= 88
                      ? '这个考点已经掌握得不错，可以用一组变式题保持手感、查漏补缺。'
                      : '题目会换数字、换情境，但考的是同一个方法。卡住时先看提示，不急着看答案。'}
                  </p>
                </div>
              </div>

              <div className="practice-start-features">
                <div className="feature-tile">
                  <span className="feature-num">01</span>
                  <Lightbulb size={19} />
                  <strong>三级思路提示</strong>
                  <p>不知道从哪下手时，每次只给一点提示，像搭台阶一样往上走。</p>
                </div>
                <div className="feature-tile">
                  <span className="feature-num">02</span>
                  <RotateCcw size={19} />
                  <strong>答错先不给答案</strong>
                  <p>第一次答错会指出错因、给提示，让孩子自己再试一次；订正正确同样算进步。</p>
                </div>
                <div className="feature-tile">
                  <span className="feature-num">03</span>
                  <Route size={19} />
                  <strong>逐题批改与拆解</strong>
                  <p>每题都有分步思路和方法小结，练完自动更新掌握度和复习计划。</p>
                </div>
              </div>

              <div className="practice-start-plan">
                <div>
                  <span className="mini-label">这组题会用到</span>
                  <div className="plan-chips">
                    {kp.knowledge.method.map((step) => (
                      <span className="plan-chip" key={step.title}><Layers size={14} /> {step.title}：{step.detail.replace(/。$/, '')}</span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="practice-start-actions">
                <button type="button" className="btn btn-primary btn-lg" onClick={startLessonPractice}>
                  <Play size={18} fill="currentColor" /> 开始引导练习
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  onClick={() => {
                    if (stat.hasData) onOpenInsights(kp.subject)
                    else notify('还没有学情数据，先完成这组练习吧。', 'info')
                  }}
                >
                  查看{subject.name}学情 <ChevronRight size={16} />
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
