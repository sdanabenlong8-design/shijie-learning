import { useMemo } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  BookMarked,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  Flame,
  GraduationCap,
  Layers,
  Lightbulb,
  MapPin,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
} from 'lucide-react'
import type { PracticeConfig, SubjectId, ViewId } from '../types'
import { REGION, SUBJECTS, SUBJECT_ORDER } from '../data/subjects'
import { getKp } from '../data/curriculum'
import {
  computeAllSubjectStats,
  computeKpStat,
  diagnoseKp,
  getDailyStats,
  getDueWrongs,
  getOverallWeakest,
  getStreak,
  getTodayKpAttempts,
  getTodayReviewCount,
} from '../lib/analytics'
import { recommendedCount } from '../lib/generator'
import { buildReviewConfig, buildSingleKpConfig } from '../lib/practice'
import { formatDate, greeting, relativeDate, truncate } from '../lib/utils'
import { useApp } from '../state/AppContext'
import { WeeklyBars } from '../components/charts'
import { MasteryBadge, ProgressRing, SubjectBadge, StatusBadge } from '../components/ui'

interface DashboardProps {
  onNavigate: (view: ViewId, param?: string) => void
  onOpenImport: () => void
  onOpenWrong: (id: string) => void
  onStartPractice: (config: PracticeConfig) => void
  onOpenProfile: () => void
  onOpenFlashcards: (subject?: 'all' | SubjectId) => void
  onOpenCustomQuiz: (subject?: 'all' | SubjectId) => void
}

function StaircaseArt() {
  return (
    <svg className="hero-art" viewBox="0 0 380 250" role="img" aria-label="一步一步向上的台阶插画">
      <circle cx="305" cy="72" r="92" fill="rgba(255,246,225,0.08)" />
      <circle cx="62" cy="52" r="34" fill="rgba(242,181,68,0.16)" />
      <circle cx="345" cy="186" r="46" fill="rgba(255,246,225,0.06)" />
      <path d="M28 218 C 95 218, 118 186, 142 154 S 214 120, 236 88 S 300 42, 334 36" fill="none" stroke="rgba(255,246,225,0.45)" strokeWidth="2" strokeDasharray="5 7" strokeLinecap="round" />
      <path d="M326 34 L 338 34 L 336 44" fill="none" stroke="rgba(255,246,225,0.65)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="34" y="186" width="68" height="38" rx="10" fill="#f5e9cf" />
      <rect x="102" y="152" width="68" height="72" rx="10" fill="#f2b544" />
      <rect x="170" y="118" width="68" height="106" rx="10" fill="#e98b63" />
      <rect x="238" y="82" width="94" height="142" rx="12" fill="#fbf5e8" />
      <rect x="34" y="224" width="298" height="8" rx="4" fill="rgba(12,34,25,0.28)" />
      <text x="68" y="211" textAnchor="middle" fontSize="17" fontWeight="700" fill="#2f6b4f">1</text>
      <text x="136" y="190" textAnchor="middle" fontSize="17" fontWeight="700" fill="#6b4a12">2</text>
      <text x="204" y="156" textAnchor="middle" fontSize="17" fontWeight="700" fill="#fff8ee">3</text>
      <circle cx="285" cy="132" r="20" fill="#2f6b4f" />
      <path d="M276 132 L 283 139 L 295 125" fill="none" stroke="#fff8ee" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="308" y1="82" x2="308" y2="38" stroke="#234d3b" strokeWidth="3" strokeLinecap="round" />
      <path d="M308 40 L 336 48 L 308 58 Z" fill="#e86a4a" />
      <g transform="translate(54 128)">
        <path d="M0 24 C 0 8, 10 0, 22 0 C 22 14, 12 24, 0 24 Z" fill="#a8d5b5" />
        <path d="M0 24 C -2 12, -10 6, -20 6 C -20 18, -10 24, 0 24 Z" fill="#6fae86" />
        <line x1="0" y1="24" x2="0" y2="36" stroke="#f5e9cf" strokeWidth="2" strokeLinecap="round" />
      </g>
      <g fill="#f2b544">
        <path d="M158 50 l 3 8 l 8 3 l -8 3 l -3 8 l -3 -8 l -8 -3 l 8 -3 z" />
        <path d="M352 112 l 2 6 l 6 2 l -6 2 l -2 6 l -2 -6 l -6 -2 l 6 -2 z" fill="#f5e9cf" opacity="0.85" />
      </g>
    </svg>
  )
}

export default function Dashboard({
  onNavigate,
  onOpenImport,
  onOpenWrong,
  onStartPractice,
  onOpenProfile,
  onOpenFlashcards,
  onOpenCustomQuiz,
}: DashboardProps) {
  const { data, stage, resetSeed, notify } = useApp()
  const { profile, wrongs, attempts } = data
  const subjectStats = useMemo(() => computeAllSubjectStats(data, stage), [data, stage])
  const overallWeakest = useMemo(() => getOverallWeakest(data, stage), [data, stage])
  const dueWrongs = useMemo(() => getDueWrongs(data), [data])
  const daily = useMemo(() => getDailyStats(attempts, 7), [attempts])
  const firsts = useMemo(() => attempts.filter((a) => a.firstTry), [attempts])
  const accuracy = firsts.length ? Math.round((firsts.filter((a) => a.correct).length / firsts.length) * 100) : null
  const masteredCount = wrongs.filter((w) => w.status === 'mastered').length
  const streak = getStreak(attempts)
  const todayReviewDone = getTodayReviewCount(data)
  const isEmpty = wrongs.length === 0 && attempts.length === 0
  const weakCount = overallWeakest ? recommendedCount(overallWeakest.kp.id) : 5
  const weakTodayCount = overallWeakest ? getTodayKpAttempts(data, overallWeakest.kp.id) : 0
  const recentWrongs = [...wrongs].sort((a, b) => b.createdAt - a.createdAt).slice(0, 3)
  const weekTotal = daily.reduce((sum, d) => sum + d.total, 0)
  const weekCorrect = daily.reduce((sum, d) => sum + d.correct, 0)
  const todayLabel = `${formatDate(Date.now())} · ${['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date().getDay()]}`

  const startReview = () => {
    const config = buildReviewConfig(data)
    if (config) onStartPractice(config)
    else notify('今天没有到期的错题，去突破最弱考点吧。', 'info')
  }

  const startWeakness = (kpId?: string) => {
    const target = kpId ?? overallWeakest?.kp.id
    if (!target) {
      onOpenImport()
      return
    }
    onStartPractice(buildSingleKpConfig(data, target, 'weakness'))
  }

  const heroPrimary = () => {
    if (dueWrongs.length > 0) startReview()
    else if (overallWeakest) startWeakness()
    else onOpenImport()
  }

  if (isEmpty) {
    return (
      <div className="page dashboard-page">
        <section className="empty-hero card">
          <div className="empty-hero-copy">
            <span className="eyebrow"><Sparkles size={14} /> 从第一道错题开始</span>
            <h1>{greeting()}，{profile.childName}的错题本还是空的</h1>
            <p>把最近做错的题录进来，拾阶会帮您找出薄弱板块，生成同类题，并在孩子卡住时一步一步引导思路。</p>
            <p className="stage-region-note">
              <MapPin size={14} />
              高中六科 · {REGION.label} · {REGION.examMode}（{REGION.examPaper}）
            </p>
            <div className="empty-hero-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={onOpenImport}><Plus size={18} /> 导入第一道错题</button>
              <button type="button" className="btn btn-secondary btn-lg" onClick={resetSeed}><RotateCcw size={17} /> 先看看示例档案</button>
            </div>
          </div>
          <div className="empty-hero-art">
            <StaircaseArt />
          </div>
        </section>
        <section className="onboarding-grid">
          {[
            { icon: <BookMarked size={20} />, step: '01', title: '导入错题', desc: '逐题录入、批量粘贴，或拍照 / 上传 PDF、Word 自动识别。' },
            { icon: <Target size={20} />, step: '02', title: '看清薄弱板块', desc: '按学科、板块和错因分析，找出最该先补的那一块。' },
            { icon: <Lightbulb size={20} />, step: '03', title: '引导练习与批改', desc: '先看知识卡和例题，再做同类题；答错先给提示，不直接给答案。' },
            { icon: <TrendingUp size={20} />, step: '04', title: '一步步看见进步', desc: '错题按节奏复习，掌握度和成长曲线会随练习更新。' },
          ].map((item) => (
            <div className="onboarding-card card" key={item.step}>
              <div className="onboarding-icon">{item.icon}</div>
              <span className="onboarding-step">{item.step}</span>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
            </div>
          ))}
        </section>
      </div>
    )
  }

  const weakestDiagnosis = overallWeakest ? diagnoseKp(overallWeakest) : null
  const routeDone = (dueWrongs.length === 0 || todayReviewDone > 0 ? 1 : 0) + (weakTodayCount > 0 ? 1 : 0) + (weakTodayCount >= weakCount ? 1 : 0)

  return (
    <div className="page dashboard-page">
      <section className="hero card">
        <div className="hero-copy">
          <span className="eyebrow light"><Sparkles size={14} /> {todayLabel} · 高中六科 · {REGION.label}</span>
          <h1>
            {greeting()}，{profile.childName}家长
            <br />
            {dueWrongs.length > 0 ? (
              <>今天，陪孩子把 <em>{dueWrongs.length}</em> 道错题变成台阶。</>
            ) : (
              <>今天，陪孩子再上一级新台阶。</>
            )}
          </h1>
          <p>
            {overallWeakest
              ? `当前最值得先补的是「${overallWeakest.kp.name}」，掌握度 ${overallWeakest.score} 分。先看懂，再练会，不急着刷题。`
              : '导入错题后，拾阶会帮您找到最值得先补的板块。'}
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-sun btn-lg" onClick={heroPrimary}>
              <Play size={18} fill="currentColor" /> {dueWrongs.length > 0 ? '开始今日复习' : '开始专项突破'}
            </button>
            <button type="button" className="btn btn-outline-light btn-lg" onClick={onOpenImport}>
              <Plus size={18} /> 导入错题
            </button>
            <button type="button" className="hero-link" onClick={onOpenProfile}>
              <GraduationCap size={16} /> {profile.childName} · {profile.grade}
              {stage === 'senior' && <> · {REGION.label}</>}
            </button>
          </div>
        </div>
        <div className="hero-art-wrap">
          <StaircaseArt />
        </div>
      </section>

      <section className="stats-grid">
        <div className="stat-card card">
          <span className="stat-icon coral"><BookMarked size={18} /></span>
          <div className="stat-body">
            <div className="stat-value-row">
              <strong className="stat-big">{wrongs.length}<small> 道</small></strong>
              <span className="stat-trend neutral">错题本</span>
            </div>
            <span className="stat-sub">覆盖 {new Set(wrongs.map((w) => w.kpId)).size} 个考点</span>
          </div>
        </div>
        <div className="stat-card card">
          <span className="stat-icon green"><BadgeCheck size={18} /></span>
          <div className="stat-body">
            <div className="stat-value-row">
              <strong className="stat-big">{masteredCount}<small> 道</small></strong>
              <span className="stat-trend up">{wrongs.length ? Math.round((masteredCount / wrongs.length) * 100) : 0}%</span>
            </div>
            <span className="stat-sub">已练到“已掌握”</span>
          </div>
        </div>
        <div className="stat-card card">
          <span className="stat-icon sun"><CalendarClock size={18} /></span>
          <div className="stat-body">
            <div className="stat-value-row">
              <strong className="stat-big">{dueWrongs.length}<small> 道</small></strong>
              <span className="stat-trend neutral">今日到期</span>
            </div>
            <span className="stat-sub">
              {dueWrongs.length ? `最早 ${relativeDate(dueWrongs[0].nextReviewAt ?? Date.now())} 到期` : '今日暂无到期'}
            </span>
          </div>
        </div>
        <div className="stat-card card">
          <span className="stat-icon blue"><Target size={18} /></span>
          <div className="stat-body">
            <div className="stat-value-row">
              <strong className="stat-big">{accuracy === null ? '—' : `${accuracy}%`}</strong>
              <span className="stat-trend neutral">一次答对</span>
            </div>
            <span className="stat-sub">累计 {firsts.length} 道练习题</span>
          </div>
        </div>
      </section>

      <section className="quick-tools-row">
        <button type="button" className="quick-tool-card card" onClick={() => onOpenFlashcards('all')}>
          <span className="quick-tool-icon purple"><Layers size={20} /></span>
          <span className="quick-tool-text">
            <strong>闪卡速记</strong>
            <small>45 个考点口诀、公式与易错点翻转背诵</small>
          </span>
          <ChevronRight size={17} className="quick-tool-arrow" />
        </button>
        <button type="button" className="quick-tool-card card" onClick={() => onOpenCustomQuiz('all')}>
          <span className="quick-tool-icon sun"><Timer size={20} /></span>
          <span className="quick-tool-text">
            <strong>限时小测 · 自主组卷</strong>
            <small>自选学科、题量、难度与倒计时，到时自动交卷</small>
          </span>
          <ChevronRight size={17} className="quick-tool-arrow" />
        </button>
      </section>

      <div className="dash-layout">
        <div className="dash-main">
          <section className="card route-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">今日学习路线</span>
                <h2>三步走，把“不会”变成“会”</h2>
              </div>
              <span className="progress-chip">已完成 {routeDone} / 3</span>
            </div>
            <div className="route-list">
              <div className={`route-item ${dueWrongs.length === 0 || todayReviewDone > 0 ? 'is-done' : ''}`}>
                <div className="route-index">{dueWrongs.length === 0 || todayReviewDone > 0 ? <Check size={18} strokeWidth={3} /> : '1'}</div>
                <div className="route-body">
                  <div className="route-title-row">
                    <h4>复习到期错题</h4>
                    {dueWrongs.length > 0 && <span className="route-pill">{dueWrongs.length} 道待复习</span>}
                  </div>
                  <p>{dueWrongs.length > 0 ? '先回顾到期的错题，每次最多 5 道；答对后自动拉长复习间隔。' : '今天没有到期错题，可以专注突破薄弱板块。'}</p>
                </div>
                {dueWrongs.length > 0 ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={startReview}>
                    {todayReviewDone > 0 ? '再复习一组' : '开始复习'} <ArrowRight size={15} />
                  </button>
                ) : (
                  <span className="route-done-text"><CheckCircle2 size={16} /> 已完成</span>
                )}
              </div>

              <div className={`route-item ${weakTodayCount > 0 ? 'is-done' : ''}`}>
                <div className="route-index">{weakTodayCount > 0 ? <Check size={18} strokeWidth={3} /> : '2'}</div>
                <div className="route-body">
                  <div className="route-title-row">
                    <h4>专项突破最弱考点</h4>
                    {overallWeakest && <span className="route-pill soft">{SUBJECTS[overallWeakest.kp.subject].name} · {overallWeakest.kp.module}</span>}
                  </div>
                  <p>
                    {overallWeakest
                      ? `先看「${overallWeakest.kp.name}」的知识锦囊和例题拆解，把方法说出来，再动笔。`
                      : '导入错题后，这里会推荐最值得先补的考点。'}
                  </p>
                </div>
                {overallWeakest ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('lessons', overallWeakest.kp.id)}>
                    {weakTodayCount > 0 ? '再看一遍' : '去专项突破'} <ArrowRight size={15} />
                  </button>
                ) : (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenImport}>导入错题</button>
                )}
              </div>

              <div className={`route-item ${weakTodayCount >= weakCount ? 'is-done' : ''}`}>
                <div className="route-index">{weakTodayCount >= weakCount ? <Check size={18} strokeWidth={3} /> : '3'}</div>
                <div className="route-body">
                  <div className="route-title-row">
                    <h4>同类题巩固</h4>
                    <span className="route-pill soft">{weakCount} 道 · 约 {weakCount * 2} 分钟</span>
                  </div>
                  <p>
                    {overallWeakest
                      ? `围绕「${overallWeakest.kp.name}」练一组变式题，检验是不是真的掌握了。`
                      : '完成专项学习后，用一组同类题检验效果。'}
                  </p>
                </div>
                {overallWeakest && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => startWeakness(overallWeakest.kp.id)}>
                    {weakTodayCount >= weakCount ? '再练一组' : '去练习'} <ArrowRight size={15} />
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="card subject-overview-card">
            <div className="section-head">
              <div>
                <span className="eyebrow">学科掌握度</span>
                <h2>六科一眼看清，先补最短的那块板</h2>
              </div>
            </div>
            <div className="subject-cards">
              {SUBJECT_ORDER.map((subject) => {
                const stat = subjectStats[subject]
                const meta = SUBJECTS[subject]
                const weak = stat.weakest
                return (
                  <button
                    key={subject}
                    type="button"
                    className="subject-card"
                    style={{ ['--subject-color' as string]: meta.color, ['--subject-soft' as string]: meta.soft, ['--subject-ink' as string]: meta.ink }}
                    onClick={() => onNavigate('insights', subject)}
                  >
                    <div className="subject-card-head">
                      <SubjectBadge subject={subject} size="sm" />
                      <MasteryBadge level={stat.level} />
                    </div>
                    <div className="subject-card-body">
                      <ProgressRing value={stat.score ?? 0} size={58} stroke={6} color={meta.color}>
                        <div className="ring-score">
                          <strong>{stat.score ?? '—'}</strong>
                          <span>分</span>
                        </div>
                      </ProgressRing>
                      <div className="subject-card-info">
                        <div className="subject-main-line">
                          <span>{stat.wrongCount} 错题</span>
                          <span className="dot-sep" />
                          <span>{stat.attemptsCount} 练习</span>
                        </div>
                        <p title={weak?.kp.name}>
                          {weak ? <>关注：<b>{weak.kp.name}</b></> : '暂无数据'}
                        </p>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        </div>

        <aside className="dash-side">
          <section className="card weekly-card">
            <div className="section-head compact">
              <div>
                <span className="eyebrow">本周练习</span>
                <h2>每天一点点，进步看得见</h2>
              </div>
              <span className="streak-chip"><Flame size={15} /> 连续 {streak} 天</span>
            </div>
            <WeeklyBars days={daily} />
            <div className="weekly-legend">
              <span><i className="legend-dot correct" /> 一次答对 {weekCorrect} 题</span>
              <span><i className="legend-dot wrong" /> 需再巩固 {weekTotal - weekCorrect} 题</span>
            </div>
            <div className="weekly-foot">
              本周共完成 <b>{weekTotal}</b> 道题
              {weekTotal > 0 && <>，一次答对率 <b>{Math.round((weekCorrect / weekTotal) * 100)}%</b></>}
            </div>
          </section>

          {overallWeakest && weakestDiagnosis && (
            <section className="card focus-card" style={{ ['--focus-color' as string]: SUBJECTS[overallWeakest.kp.subject].color, ['--focus-soft' as string]: SUBJECTS[overallWeakest.kp.subject].soft }}>
              <div className="focus-head">
                <span className="eyebrow">最该先补的板块</span>
                <MasteryBadge level={overallWeakest.level} />
              </div>
              <div className="focus-title">
                <div>
                  <SubjectBadge subject={overallWeakest.kp.subject} size="sm" />
                  <h3>{overallWeakest.kp.name}</h3>
                </div>
                <div className="focus-score">
                  <strong>{overallWeakest.score}</strong>
                  <span>分</span>
                </div>
              </div>
              <p className="focus-diagnosis">{weakestDiagnosis.headline}。{weakestDiagnosis.evidence}</p>
              {overallWeakest.errorReasons.length > 0 && (
                <div className="focus-reasons">
                  <span>主要卡点</span>
                  {overallWeakest.errorReasons.slice(0, 3).map((reason) => (
                    <span className="mini-tag" key={reason}>{reason}</span>
                  ))}
                </div>
              )}
              <div className="focus-advice">
                <Lightbulb size={16} />
                <p>{weakestDiagnosis.patternAdvice}</p>
              </div>
              <div className="focus-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('lessons', overallWeakest.kp.id)}>
                  <BookOpen size={15} /> 专项突破
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => startWeakness(overallWeakest.kp.id)}>
                  直接练一组 <ArrowRight size={14} />
                </button>
              </div>
            </section>
          )}
        </aside>
      </div>

      <div className="dash-bottom">
        <section className="card recent-card">
          <div className="section-head compact">
            <div>
              <span className="eyebrow">最近错题</span>
              <h2>新录入的错题</h2>
            </div>
            <button type="button" className="text-link" onClick={() => onNavigate('wrongs')}>
              查看全部 {wrongs.length} 道 <ArrowRight size={15} />
            </button>
          </div>
          <div className="recent-list">
            {recentWrongs.map((wrong) => (
              <button type="button" key={wrong.id} className="recent-item" onClick={() => onOpenWrong(wrong.id)}>
                <span className="recent-dot" style={{ background: SUBJECTS[wrong.subject].color }} />
                <div className="recent-main">
                  <div className="recent-tags">
                    <span className="recent-subject">{SUBJECTS[wrong.subject].name}</span>
                    <span className="recent-kp">{getKp(wrong.kpId).name}</span>
                    <StatusBadge status={wrong.status} />
                  </div>
                  <p>{truncate(wrong.stem, 64)}</p>
                </div>
                <span className="recent-date">{relativeDate(wrong.createdAt)}</span>
                <ChevronRight size={16} className="recent-arrow" />
              </button>
            ))}
          </div>
        </section>

        <section className="parent-note">
          <div className="parent-note-icon"><Lightbulb size={18} /></div>
          <div>
            <span className="eyebrow">给家长的一句话</span>
            <p>陪孩子复盘时，多问“你当时是怎么想的”，少问“这么简单怎么又错了”。找到卡住的那一步，比多刷十道题更有用。</p>
          </div>
        </section>
      </div>
    </div>
  )
}
