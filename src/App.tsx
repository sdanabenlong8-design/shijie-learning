import { useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ChevronRight,
  LayoutDashboard,
  MapPin,
  NotebookTabs,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserRound,
} from 'lucide-react'
import type { LessonTab, PracticeConfig, Stage, SubjectId, ViewId, WrongQuestion } from './types'
import { REGION, STAGES, SUBJECTS, normalizeProfileGrade, stageLabel } from './data/subjects'
import { getAllKpsInOrder, stageOfKp } from './data/curriculum'
import { getOverallWeakest, getDueWrongs } from './lib/analytics'
import { configForWrong, restartConfig } from './lib/practice'
import { formatDate } from './lib/utils'
import { AppProvider, useApp } from './state/AppContext'
import Dashboard from './views/Dashboard'
import WrongBook from './views/WrongBook'
import Insights from './views/Insights'
import Lessons from './views/Lessons'
import Growth from './views/Growth'
import PracticeSession from './components/PracticeSession'
import ImportModal from './components/ImportModal'
import WrongDetailModal from './components/WrongDetailModal'
import ProfileModal from './components/ProfileModal'
import { ToastHost } from './components/ui'

const NAV_ITEMS: { id: ViewId; label: string; short: string; icon: typeof LayoutDashboard; hint: string }[] = [
  { id: 'dashboard', label: '总览', short: '总览', icon: LayoutDashboard, hint: '今天从哪里开始' },
  { id: 'wrongs', label: '错题本', short: '错题', icon: NotebookTabs, hint: '导入、查看和练同类题' },
  { id: 'insights', label: '学情分析', short: '学情', icon: BarChart3, hint: '看清板块强弱' },
  { id: 'lessons', label: '专项突破', short: '突破', icon: BookOpen, hint: '知识、例题与引导练习' },
  { id: 'growth', label: '成长记录', short: '成长', icon: Trophy, hint: '坚持与进步' },
]

const VIEW_META: Record<ViewId, { title: string; sub: string }> = {
  dashboard: { title: '总览', sub: '今天，从最值得的一小步开始' },
  wrongs: { title: '错题本', sub: '把错题收好，把方法练会' },
  insights: { title: '学情分析', sub: '看清板块强弱，精准发力' },
  lessons: { title: '专项突破', sub: '一次只攻一个考点' },
  growth: { title: '成长记录', sub: '每一次认真订正都算数' },
}

interface ImportState {
  editing?: WrongQuestion | null
  initial?: { subject?: SubjectId; kpId?: string; stem?: string }
}

function AppShell() {
  const { data, stage, notify, updateProfile, update, applyUpdate } = useApp()
  const { profile, wrongs } = data
  const [view, setView] = useState<ViewId>('dashboard')
  const [insightsSubject, setInsightsSubject] = useState<SubjectId>('math')
  const [lessonKpId, setLessonKpId] = useState<string | null>(null)
  const [lessonTab, setLessonTab] = useState<LessonTab>('knowledge')
  const [practice, setPractice] = useState<PracticeConfig | null>(null)
  const [sessionKey, setSessionKey] = useState(0)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [importState, setImportState] = useState<ImportState | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)

  const overallWeakest = useMemo(() => getOverallWeakest(data, stage), [data, stage])
  const dueCount = useMemo(() => getDueWrongs(data).length, [data])
  const stageKps = useMemo(() => getAllKpsInOrder(stage), [stage])
  const effectiveLessonKpId =
    lessonKpId && stageOfKp(lessonKpId) === stage
      ? lessonKpId
      : overallWeakest?.kp.id ?? stageKps[0]?.id ?? 'math-word'
  const detailWrong = detailId ? wrongs.find((w) => w.id === detailId) ?? null : null
  const meta = VIEW_META[view]

  useEffect(() => {
    if (detailId && !wrongs.some((w) => w.id === detailId)) setDetailId(null)
  }, [wrongs, detailId])

  const scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  // 用户点击“刷新”后，等待中的新 Service Worker 接管（controllerchange）时自动重载页面
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    let refreshing = false
    const onControllerChange = () => {
      if (refreshing || !update.needRefresh) return
      refreshing = true
      window.location.reload()
    }
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange)
  }, [update.needRefresh])

  const navigate = (nextView: ViewId, param?: string) => {
    if (nextView === 'insights' && param && param in SUBJECTS) {
      setInsightsSubject(param as SubjectId)
    }
    if (nextView === 'lessons') {
      if (param && stageOfKp(param) === stage) setLessonKpId(param)
      setLessonTab('knowledge')
    }
    setView(nextView)
    scrollTop()
  }

  const openLesson = (kpId: string, tab: LessonTab = 'knowledge') => {
    if (stageOfKp(kpId) !== stage) {
      notify(`该考点属于${stageOfKp(kpId) === 'senior' ? '高中' : '小学'}学段，请先切换学段再学习。`, 'info')
      return
    }
    setLessonKpId(kpId)
    setLessonTab(tab)
    setView('lessons')
    scrollTop()
  }

  const switchStage = (nextStage: Stage) => {
    if (nextStage === stage) return
    const grade = normalizeProfileGrade(nextStage, profile.grade)
    updateProfile({ ...profile, stage: nextStage, grade })
    setView('dashboard')
    setLessonKpId(null)
    setInsightsSubject('math')
    setDetailId(null)
    setImportState(null)
    notify(
      nextStage === 'senior'
        ? `已切换到高中 · ${REGION.label}（${REGION.examMode}），小学数据已保留。`
        : '已切换到小学学段，高中数据已保留。',
      'info',
    )
    scrollTop()
  }

  const startPractice = (config: PracticeConfig) => {
    setDetailId(null)
    setImportState(null)
    setPractice(config)
    setSessionKey((key) => key + 1)
    scrollTop()
  }

  const handleRestart = (nextConfig?: PracticeConfig, fallback?: PracticeConfig) => {
    // 传入「下一步建议」的下组练习时直接使用，否则按当前练习重新出题
    const target = nextConfig ?? (fallback ? restartConfig(data, fallback) : null)
    if (!target) return
    setPractice(target)
    setSessionKey((key) => key + 1)
    scrollTop()
  }

  const handleExitPractice = () => {
    setPractice(null)
    scrollTop()
  }

  const openImport = () => setImportState({})

  if (practice) {
    return (
      <>
        <PracticeSession
          key={sessionKey}
          config={practice}
          onExit={handleExitPractice}
          onRestart={handleRestart}
          onNavigate={navigate}
        />
        <ToastHost />
      </>
    )
  }

  const initial = profile.childName.trim().slice(0, 1) || '学'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand" onClick={() => navigate('dashboard')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && navigate('dashboard')}>
          <span className="brand-mark">阶</span>
          <div className="brand-text">
            <strong>拾阶</strong>
            <span>错题变台阶</span>
          </div>
        </div>

        <div className="side-stage" title={stage === 'senior' ? `${REGION.examMode}，${REGION.examPaper}` : '小学高年级语数英（一至六年级）'}>
          <div className="side-stage-head">
            <span>学段</span>
            <small><MapPin size={12} /> {REGION.label}</small>
          </div>
          <div className="segmented small stage-seg" role="group" aria-label="切换学段">
            {STAGES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`seg-btn ${stage === item.id ? 'is-active' : ''}`}
                aria-pressed={stage === item.id}
                onClick={() => switchStage(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="side-stage-hint">
            {stage === 'senior' ? `${REGION.examMode} · 新课标 I 卷` : '小学高年级语数英 · 一至六年级'}
          </p>
        </div>

        <nav className="side-nav" aria-label="主导航">
          <span className="side-nav-label">学习空间</span>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = view === item.id
            return (
              <button
                key={item.id}
                type="button"
                className={`side-nav-item ${active ? 'is-active' : ''}`}
                onClick={() => navigate(item.id)}
                aria-current={active ? 'page' : undefined}
              >
                <span className="side-nav-icon"><Icon size={19} /></span>
                <span className="side-nav-text">
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
                {item.id === 'wrongs' && dueCount > 0 && <span className="side-nav-badge">{dueCount}</span>}
              </button>
            )
          })}
        </nav>

        <div className="side-quick">
          <span className="side-nav-label">快捷操作</span>
          <button type="button" className="side-quick-btn" onClick={openImport}>
            <Plus size={16} /> 导入错题
          </button>
          <button
            type="button"
            className="side-quick-btn"
            onClick={() => {
              if (overallWeakest) openLesson(overallWeakest.kp.id)
              else openImport()
            }}
          >
            <Sparkles size={16} /> 突破最弱考点
          </button>
        </div>

        <div className="side-local-card">
          <div className="side-local-icon"><ShieldCheck size={18} /></div>
          <div>
            <strong>本地离线版</strong>
            <p>学习数据只保存在这台设备，不会上传。</p>
          </div>
          <button type="button" className="side-local-link" onClick={() => setProfileOpen(true)}>
            孩子档案与数据 <ChevronRight size={14} />
          </button>
        </div>
      </aside>

      <div className="app-main">
        {update.needRefresh && (
          <button type="button" className="topbar-update" onClick={() => applyUpdate()}>
            <RefreshCw size={14} /> 发现新版本 · 点此刷新
          </button>
        )}
        <header className="topbar">
          <div className="topbar-title">
            <span className="topbar-crumb">拾阶 · {meta.title}</span>
            <span className="topbar-sub">{meta.sub}</span>
          </div>
          <div className="topbar-right">
            <span className="topbar-region" title={stage === 'senior' ? REGION.seniorNote : '小学学段语数英'}><MapPin size={14} /> {REGION.label} · {stageLabel(stage)}</span>
            <span className="topbar-date"><CalendarDays size={15} /> {formatDate(Date.now())}</span>
            <span className="topbar-local"><ShieldCheck size={15} /> 本地保存</span>
            <button type="button" className="profile-btn" onClick={() => setProfileOpen(true)}>
              <span className="profile-avatar">{initial}</span>
              <span className="profile-text">
                <strong>{profile.childName}</strong>
                <small>{profile.grade}</small>
              </span>
            </button>
          </div>
        </header>

        <div className="mobile-topbar">
          <div className="brand" onClick={() => navigate('dashboard')}>
            <span className="brand-mark brand-mark-sm">阶</span>
            <div className="brand-text">
              <strong>拾阶</strong>
              <span>错题变台阶</span>
            </div>
          </div>
          <div className="mobile-topbar-right">
            <button
              type="button"
              className="mobile-stage-btn"
              onClick={() => switchStage(stage === 'senior' ? 'primary' : 'senior')}
              aria-label="切换学段"
            >
              {stage === 'senior' ? `高中 · ${REGION.city}` : '小学'}
            </button>
            <button type="button" className="profile-btn compact" onClick={() => setProfileOpen(true)} aria-label="孩子档案">
              <span className="profile-avatar">{initial}</span>
              <span className="profile-text">
                <strong>{profile.childName}</strong>
                <small>{profile.grade}</small>
              </span>
            </button>
          </div>
        </div>

        <main className="app-content">
          {view === 'dashboard' && (
            <Dashboard
              onNavigate={navigate}
              onOpenImport={openImport}
              onOpenWrong={setDetailId}
              onStartPractice={startPractice}
              onOpenProfile={() => setProfileOpen(true)}
            />
          )}
          {view === 'wrongs' && (
            <WrongBook onOpenImport={openImport} onOpenDetail={setDetailId} onStartPractice={startPractice} />
          )}
          {view === 'insights' && (
            <Insights
              subject={insightsSubject}
              onSubjectChange={setInsightsSubject}
              onOpenLesson={openLesson}
              onStartPractice={startPractice}
              onOpenImport={openImport}
            />
          )}
          {view === 'lessons' && (
            <Lessons
              kpId={effectiveLessonKpId}
              tab={lessonTab}
              onTabChange={setLessonTab}
              onSelectKp={(kpId) => { setLessonKpId(kpId); scrollTop() }}
              onStartPractice={startPractice}
              onOpenInsights={(subject) => navigate('insights', subject)}
            />
          )}
          {view === 'growth' && (
            <Growth onStartPractice={startPractice} onOpenWrong={setDetailId} onNavigate={navigate} />
          )}
        </main>
      </div>

      <nav className="mobile-tabbar" aria-label="移动端主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = view === item.id
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-tab ${active ? 'is-active' : ''}`}
              onClick={() => navigate(item.id)}
              aria-current={active ? 'page' : undefined}
            >
              <span className="mobile-tab-icon">
                <Icon size={20} />
                {item.id === 'wrongs' && dueCount > 0 && <i>{dueCount > 9 ? '9+' : dueCount}</i>}
              </span>
              <span>{item.short}</span>
            </button>
          )
        })}
      </nav>

      {detailWrong && (
        <WrongDetailModal
          wrong={detailWrong}
          onClose={() => setDetailId(null)}
          onEdit={(wrong) => { setDetailId(null); setImportState({ editing: wrong }) }}
          onStartSimilar={(wrong) => startPractice(configForWrong(data, wrong))}
          onStartLesson={(kpId) => { setDetailId(null); openLesson(kpId, 'knowledge') }}
          onOpenInsights={(wrong) => { setDetailId(null); navigate('insights', wrong.subject) }}
        />
      )}

      {importState && (
        <ImportModal
          editing={importState.editing}
          initial={importState.initial}
          onClose={() => setImportState(null)}
          onImported={(_created, meta) => {
            if (meta.subject) setInsightsSubject(meta.subject)
          }}
        />
      )}

      {profileOpen && <ProfileModal onClose={() => setProfileOpen(false)} />}

      <ToastHost />
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  )
}
