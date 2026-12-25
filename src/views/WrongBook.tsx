import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  FileSpreadsheet,
  Filter,
  Inbox,
  NotebookPen,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react'
import type { Difficulty, ErrorReason, PracticeConfig, SubjectId, WrongQuestion, WrongStatus } from '../types'
import { ERROR_REASONS } from '../types'
import { SUBJECTS, SUBJECT_ORDER } from '../data/subjects'
import { getKp, getKpLabel, getSubjectKpsInOrder } from '../data/curriculum'
import { getDueWrongs, isDue } from '../lib/analytics'
import { configForWrong, buildReviewConfig, buildRetryConfig } from '../lib/practice'
import { openWorksheet } from '../lib/worksheet'
import { downloadWrongsCsv } from '../lib/csv'
import { dayOffset, formatDate, truncate } from '../lib/utils'
import { useApp } from '../state/AppContext'
import { EmptyState, ReasonChip, Stars, StatusBadge, SubjectBadge } from '../components/ui'

interface WrongBookProps {
  onOpenImport: () => void
  onOpenDetail: (id: string) => void
  onStartPractice: (config: PracticeConfig) => void
}

type SubjectFilter = 'all' | SubjectId
type StatusFilter = 'all' | WrongStatus
type ReasonFilter = 'all' | 'none' | ErrorReason
type DifficultyFilter = 'all' | `${Difficulty}`
type SortKey = 'newest' | 'review-urgent' | 'difficulty-desc'

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'pending', label: '待复习' },
  { value: 'reviewing', label: '巩固中' },
  { value: 'mastered', label: '已掌握' },
]

function reviewUrgencyRank(wrong: WrongQuestion): number {
  if (wrong.status === 'mastered') return 3
  if (isDue(wrong)) return 0
  return wrong.status === 'pending' ? 1 : 2
}

export default function WrongBook({ onOpenImport, onOpenDetail, onStartPractice }: WrongBookProps) {
  const { data, stage, notify, updateWrongsBatch, deleteWrongsBatch } = useApp()
  const { wrongs } = data
  const [subject, setSubject] = useState<SubjectFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [kpFilter, setKpFilter] = useState('all')
  const [reasonFilter, setReasonFilter] = useState<ReasonFilter>('all')
  const [diffFilter, setDiffFilter] = useState<DifficultyFilter>('all')
  const [tagFilter, setTagFilter] = useState('all')
  const [sortBy, setSortBy] = useState<SortKey>('newest')
  const [search, setSearch] = useState('')
  const [visibleCount, setVisibleCount] = useState(8)
  const [bulkMode, setBulkMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false)

  useEffect(() => {
    setVisibleCount(8)
  }, [subject, status, kpFilter, reasonFilter, diffFilter, tagFilter, sortBy, search])

  useEffect(() => {
    setKpFilter('all')
  }, [subject, stage])

  useEffect(() => {
    // 重置筛选维度时退出批量模式并清空选择
    setBulkMode(false)
    setSelectedIds(new Set())
    setConfirmBulkDelete(false)
  }, [stage])

  const allTags = useMemo(() => {
    const counts = new Map<string, number>()
    for (const w of wrongs) {
      for (const t of w.tags ?? []) {
        counts.set(t, (counts.get(t) ?? 0) + 1)
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
      .map(([tag]) => tag)
  }, [wrongs])

  const dueWrongs = useMemo(() => getDueWrongs(data), [data])

  const statusCounts = useMemo(() => {
    const scoped = subject === 'all' ? wrongs : wrongs.filter((w) => w.subject === subject)
    return {
      all: scoped.length,
      pending: scoped.filter((w) => w.status === 'pending').length,
      reviewing: scoped.filter((w) => w.status === 'reviewing').length,
      mastered: scoped.filter((w) => w.status === 'mastered').length,
    }
  }, [wrongs, subject])

  const kpOptions = useMemo(() => {
    if (subject === 'all') return []
    const groups = new Map<string, ReturnType<typeof getSubjectKpsInOrder>>()
    for (const kp of getSubjectKpsInOrder(subject, stage)) {
      groups.set(kp.module, [...(groups.get(kp.module) ?? []), kp])
    }
    return Array.from(groups.entries())
  }, [subject, stage])

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    const list = wrongs
      .filter((w) => (subject === 'all' ? true : w.subject === subject))
      .filter((w) => (status === 'all' ? true : w.status === status))
      .filter((w) => (kpFilter === 'all' ? true : w.kpId === kpFilter))
      .filter((w) => {
        if (reasonFilter === 'all') return true
        if (reasonFilter === 'none') return w.errorReasons.length === 0
        return w.errorReasons.includes(reasonFilter)
      })
      .filter((w) => (diffFilter === 'all' ? true : String(w.difficulty) === diffFilter))
      .filter((w) => (tagFilter === 'all' ? true : (w.tags ?? []).includes(tagFilter)))
      .filter((w) => {
        if (!keyword) return true
        const haystack = `${w.stem} ${w.analysis ?? ''} ${w.reflection ?? ''} ${(w.tags ?? []).join(' ')} ${w.source ?? ''} ${getKpLabel(w.kpId)} ${w.studentAnswer} ${w.correctAnswer}`.toLowerCase()
        return haystack.includes(keyword)
      })

    if (sortBy === 'review-urgent') {
      return [...list].sort((a, b) => {
        const rankDiff = reviewUrgencyRank(a) - reviewUrgencyRank(b)
        if (rankDiff !== 0) return rankDiff
        const aDue = a.nextReviewAt ?? a.lastReviewedAt ?? a.createdAt
        const bDue = b.nextReviewAt ?? b.lastReviewedAt ?? b.createdAt
        if (aDue !== bDue) return aDue - bDue
        return b.createdAt - a.createdAt
      })
    }
    if (sortBy === 'difficulty-desc') {
      return [...list].sort((a, b) => b.difficulty - a.difficulty || b.createdAt - a.createdAt)
    }
    return [...list].sort((a, b) => b.createdAt - a.createdAt)
  }, [wrongs, subject, status, kpFilter, reasonFilter, diffFilter, tagFilter, sortBy, search])

  const selectedWrongs = useMemo(
    () => filtered.filter((w) => selectedIds.has(w.id)),
    [filtered, selectedIds],
  )
  const allFilteredSelected = filtered.length > 0 && selectedWrongs.length === filtered.length

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    setConfirmBulkDelete(false)
  }

  const toggleSelectAll = () => {
    setConfirmBulkDelete(false)
    if (allFilteredSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filtered.map((w) => w.id)))
    }
  }

  const exitBulkMode = () => {
    setBulkMode(false)
    setSelectedIds(new Set())
    setConfirmBulkDelete(false)
  }

  const bulkMarkMastered = () => {
    const ids = selectedWrongs.map((w) => w.id)
    if (!ids.length) return
    updateWrongsBatch(ids, {
      status: 'mastered',
      lastReviewedAt: Date.now(),
      nextReviewAt: dayOffset(7, 9),
    })
    notify(`已将 ${ids.length} 道错题标记为“已掌握”，7 天后安排回顾。`, 'success')
    exitBulkMode()
  }

  const bulkRequeueReview = () => {
    const ids = selectedWrongs.map((w) => w.id)
    if (!ids.length) return
    updateWrongsBatch(ids, {
      status: 'reviewing',
      lastReviewedAt: Date.now(),
      nextReviewAt: dayOffset(1, 9),
    })
    notify(`已将 ${ids.length} 道错题重新加入复习计划（明天到期）。`, 'info')
    exitBulkMode()
  }

  const bulkRetry = () => {
    if (!selectedWrongs.length) return
    const config = buildRetryConfig(data, selectedWrongs)
    if (config) onStartPractice(config)
    else notify('选中的错题暂时无法生成重练。', 'info')
  }

  const bulkWorksheet = () => {
    if (!selectedWrongs.length) return
    const opened = openWorksheet(selectedWrongs, { stage, subject })
    if (opened) notify(`已按选中的 ${selectedWrongs.length} 道错题生成练习卷。`, 'success')
    else notify('浏览器拦截了新窗口，已改为下载练习卷文件。', 'info')
  }

  const bulkCsv = () => {
    if (!selectedWrongs.length) return
    downloadWrongsCsv(selectedWrongs)
    notify(`已导出 ${selectedWrongs.length} 道错题的 CSV 台账。`, 'success')
  }

  const exportCsv = () => {
    if (!filtered.length) return
    downloadWrongsCsv(filtered)
    notify(`已导出 ${filtered.length} 道错题的 CSV 台账（可用 Excel 直接打开）。`, 'success')
  }

  const bulkDelete = () => {
    const ids = selectedWrongs.map((w) => w.id)
    if (!ids.length) return
    deleteWrongsBatch(ids)
    notify(`已删除 ${ids.length} 道错题。`, 'info')
    exitBulkMode()
  }

  const hasActiveFilters =
    subject !== 'all' ||
    status !== 'all' ||
    kpFilter !== 'all' ||
    reasonFilter !== 'all' ||
    diffFilter !== 'all' ||
    tagFilter !== 'all' ||
    sortBy !== 'newest' ||
    search.trim() !== ''
  const clearFilters = () => {
    setSubject('all')
    setStatus('all')
    setKpFilter('all')
    setReasonFilter('all')
    setDiffFilter('all')
    setTagFilter('all')
    setSortBy('newest')
    setSearch('')
  }

  const startReview = () => {
    const config = buildReviewConfig(data)
    if (config) onStartPractice(config)
    else notify('今天没有到期的错题。', 'info')
  }

  const exportWorksheet = () => {
    if (!filtered.length) return
    const opened = openWorksheet(filtered, { stage, subject })
    if (opened) notify(`已生成练习卷（${filtered.length} 道题），可在新窗口中打印或另存为 PDF。`, 'success')
    else notify('浏览器拦截了新窗口，已改为下载练习卷文件。', 'info')
  }

  const startRetry = () => {
    const config = buildRetryConfig(data, filtered)
    if (config) onStartPractice(config)
    else notify('当前筛选下没有可以重练的错题。', 'info')
  }

  return (
    <div className="page wrongbook-page">
      <div className="page-intro-row">
        <div>
          <span className="eyebrow">错题本</span>
          <h1>把每一道错题，变成会做的题</h1>
          <p>按学科、状态和考点筛选；点开任意一题，可以看错因、学思路，或直接练一组同类题。</p>
        </div>
        <button type="button" className="btn btn-primary btn-lg" onClick={onOpenImport}>
          <Plus size={18} /> 导入错题
        </button>
      </div>

      {wrongs.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Inbox size={28} />}
            title="错题本还是空的"
            description="把最近做错的题录进来吧。可以逐题录入、一次粘贴多道题，也可以直接拍照或上传 PDF、Word 自动识别。"
            action={
              <button type="button" className="btn btn-primary" onClick={onOpenImport}>
                <Plus size={17} /> 导入第一道错题
              </button>
            }
          />
        </div>
      ) : (
        <>
          {dueWrongs.length > 0 && (
            <div className="due-banner">
              <div className="due-banner-left">
                <span className="due-icon"><CalendarClock size={20} /></span>
                <div>
                  <strong>今天有 {dueWrongs.length} 道错题到期，该复习啦</strong>
                  <p>每次最多复习 5 道，答对后自动更新下一次复习时间，不用死记硬背。</p>
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={startReview}>
                开始复习 <ArrowRight size={16} />
              </button>
            </div>
          )}

          <section className="filter-card card">
            <div className="filter-row">
              <div className="filter-tabs" role="tablist" aria-label="按状态筛选">
                {STATUS_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    role="tab"
                    aria-selected={status === tab.value}
                    className={`filter-tab ${status === tab.value ? 'is-active' : ''}`}
                    onClick={() => setStatus(tab.value)}
                  >
                    {tab.label}
                    <span>{statusCounts[tab.value]}</span>
                  </button>
                ))}
              </div>
              <div className="search-box">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="搜索题目、考点或来源"
                  aria-label="搜索错题"
                />
                {search && (
                  <button type="button" className="search-clear" onClick={() => setSearch('')} aria-label="清空搜索">
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>
            <div className="filter-row second">
              <div className="filter-pills" role="group" aria-label="按学科筛选">
                <button
                  type="button"
                  className={`filter-pill ${subject === 'all' ? 'is-active' : ''}`}
                  onClick={() => setSubject('all')}
                >
                  全部学科
                </button>
                {SUBJECT_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`filter-pill subject-pill ${subject === id ? 'is-active' : ''}`}
                    style={{ ['--subject-color' as string]: SUBJECTS[id].color, ['--subject-soft' as string]: SUBJECTS[id].soft }}
                    onClick={() => setSubject(id)}
                  >
                    <span className="pill-dot" />
                    {SUBJECTS[id].name}
                  </button>
                ))}
              </div>
              <div className="filter-right">
                {subject !== 'all' && (
                  <div className="select-with-icon">
                    <SlidersHorizontal size={15} />
                    <select className="select select-sm" value={kpFilter} onChange={(event) => setKpFilter(event.target.value)} aria-label="按考点筛选">
                      <option value="all">全部考点</option>
                      {kpOptions.map(([module, kps]) => (
                        <optgroup key={module} label={module}>
                          {kps.map((kp) => (
                            <option key={kp.id} value={kp.id}>{kp.name}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                )}
                <select
                  className="select select-sm"
                  value={reasonFilter}
                  onChange={(event) => setReasonFilter(event.target.value as ReasonFilter)}
                  aria-label="按错因筛选"
                >
                  <option value="all">全部错因</option>
                  {ERROR_REASONS.map((reason) => (
                    <option key={reason} value={reason}>{reason}</option>
                  ))}
                  <option value="none">未标注错因</option>
                </select>
                <select
                  className="select select-sm"
                  value={diffFilter}
                  onChange={(event) => setDiffFilter(event.target.value as DifficultyFilter)}
                  aria-label="按难度筛选"
                >
                  <option value="all">全部难度</option>
                  <option value="1">★ 基础</option>
                  <option value="2">★★ 进阶</option>
                  <option value="3">★★★ 挑战</option>
                </select>
                {allTags.length > 0 && (
                  <select
                    className="select select-sm"
                    value={tagFilter}
                    onChange={(event) => setTagFilter(event.target.value)}
                    aria-label="按标签筛选"
                  >
                    <option value="all">全部标签</option>
                    {allTags.map((tag) => (
                      <option key={tag} value={tag}>#{tag}</option>
                    ))}
                  </select>
                )}
                <div className="select-with-icon">
                  <ArrowUpDown size={14} />
                  <select
                    className="select select-sm"
                    value={sortBy}
                    onChange={(event) => setSortBy(event.target.value as SortKey)}
                    aria-label="排序方式"
                  >
                    <option value="newest">最新录入</option>
                    <option value="review-urgent">优先复习</option>
                    <option value="difficulty-desc">难度从高到低</option>
                  </select>
                </div>
                {hasActiveFilters && (
                  <button type="button" className="text-link muted" onClick={clearFilters}>
                    <X size={14} /> 清除筛选
                  </button>
                )}
                <span className="filter-count">共 {filtered.length} 道</span>
                <button
                  type="button"
                  className={`btn btn-sm ${bulkMode ? 'btn-secondary is-bulk-active' : 'btn-ghost'}`}
                  onClick={() => (bulkMode ? exitBulkMode() : setBulkMode(true))}
                  disabled={!filtered.length && !bulkMode}
                >
                  <CheckSquare size={15} /> {bulkMode ? '退出批量' : '批量管理'}
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={startRetry} disabled={!filtered.length}>
                  <RotateCcw size={15} /> 重练错题
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={exportWorksheet} disabled={!filtered.length}>
                  <Printer size={15} /> 导出练习卷
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={!filtered.length}>
                  <FileSpreadsheet size={15} /> 导出 CSV
                </button>
              </div>
            </div>
          </section>

          {bulkMode && (
            <section className="bulk-bar card" role="region" aria-label="批量操作">
              <div className="bulk-bar-left">
                <button type="button" className="btn btn-ghost btn-sm" onClick={toggleSelectAll} disabled={!filtered.length}>
                  <CheckSquare size={15} /> {allFilteredSelected ? '取消全选' : `全选当前（${filtered.length}）`}
                </button>
                <span className="bulk-count">已选 <b>{selectedWrongs.length}</b> 道</span>
              </div>
              <div className="bulk-bar-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={bulkMarkMastered} disabled={!selectedWrongs.length}>
                  <CheckCircle2 size={15} /> 标记已掌握
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={bulkRequeueReview} disabled={!selectedWrongs.length}>
                  <RefreshCw size={15} /> 加入复习
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={bulkRetry} disabled={!selectedWrongs.length}>
                  <RotateCcw size={15} /> 重练选中
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={bulkWorksheet} disabled={!selectedWrongs.length}>
                  <Printer size={15} /> 导出选中
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={bulkCsv} disabled={!selectedWrongs.length}>
                  <FileSpreadsheet size={15} /> 导出 CSV
                </button>
                {confirmBulkDelete ? (
                  <span className="bulk-delete-confirm">
                    <button type="button" className="btn btn-danger btn-sm" onClick={bulkDelete}>
                      确认删 {selectedWrongs.length} 道
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmBulkDelete(false)}>
                      取消
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm danger-text"
                    onClick={() => setConfirmBulkDelete(true)}
                    disabled={!selectedWrongs.length}
                  >
                    <Trash2 size={15} /> 删除
                  </button>
                )}
              </div>
            </section>
          )}

          {filtered.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<Filter size={26} />}
                title="没有找到符合条件的错题"
                description="换一个筛选条件或搜索关键词试试。"
                action={
                  <button type="button" className="btn btn-secondary" onClick={clearFilters}>清除全部筛选</button>
                }
              />
            </div>
          ) : (
            <>
              <div className="wrong-list">
                {filtered.slice(0, visibleCount).map((wrong) => {
                  const kp = getKp(wrong.kpId)
                  const subjectMeta = SUBJECTS[wrong.subject]
                  const due = isDue(wrong)
                  const isSelected = bulkMode && selectedIds.has(wrong.id)
                  const handleCardClick = () => {
                    if (bulkMode) toggleSelect(wrong.id)
                    else onOpenDetail(wrong.id)
                  }
                  return (
                    <article
                      key={wrong.id}
                      className={`wrong-card card ${isSelected ? 'is-selected' : ''} ${bulkMode ? 'is-bulk' : ''}`}
                      style={{ ['--subject-color' as string]: subjectMeta.color, ['--subject-soft' as string]: subjectMeta.soft }}
                      onClick={handleCardClick}
                      role="button"
                      tabIndex={0}
                      aria-pressed={bulkMode ? isSelected : undefined}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          handleCardClick()
                        }
                      }}
                    >
                      <div className="wrong-card-top">
                        <div className="wrong-card-tags">
                          {bulkMode && (
                            <span className={`bulk-checkbox ${isSelected ? 'is-checked' : ''}`} aria-hidden="true">
                              {isSelected && <Check size={13} />}
                            </span>
                          )}
                          <SubjectBadge subject={wrong.subject} size="sm" />
                          <span className="meta-kp">{kp.module} · {kp.name}</span>
                          <StatusBadge status={wrong.status} />
                          {due && <span className="due-tag"><CalendarClock size={12} /> 今日到期</span>}
                        </div>
                        <span className="wrong-date">{formatDate(wrong.createdAt)}</span>
                      </div>
                      <div className="wrong-card-body">
                        {wrong.passage && <span className="passage-tag"><BookOpen size={13} /> 含阅读材料</span>}
                        <p className="wrong-stem">{truncate(wrong.stem, 118)}</p>
                        {wrong.reflection && (
                          <p className="wrong-reflection">
                            <NotebookPen size={13} /> {truncate(wrong.reflection, 72)}
                          </p>
                        )}
                      </div>
                      <div className="wrong-card-foot">
                        <div className="wrong-card-meta">
                          {wrong.errorReasons.slice(0, 3).map((reason) => (
                            <ReasonChip key={reason} reason={reason} />
                          ))}
                          {wrong.errorReasons.length === 0 && <span className="muted-text small">未标注错因</span>}
                          <Stars value={wrong.difficulty} />
                          {(wrong.tags ?? []).slice(0, 3).map((tag) => (
                            <span key={tag} className="wrong-tag-chip">#{tag}</span>
                          ))}
                          {wrong.source && <span className="wrong-source">{wrong.source}</span>}
                        </div>
                        <div className="wrong-card-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={(event) => {
                              event.stopPropagation()
                              onStartPractice(configForWrong(data, wrong))
                            }}
                          >
                            练同类题 <ArrowRight size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={(event) => {
                              event.stopPropagation()
                              onOpenDetail(wrong.id)
                            }}
                          >
                            查看 <ChevronDown size={14} className="rotate-minus-90" />
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
              {visibleCount < filtered.length && (
                <div className="load-more">
                  <button type="button" className="btn btn-secondary" onClick={() => setVisibleCount((count) => count + 8)}>
                    再显示 {Math.min(8, filtered.length - visibleCount)} 道 <ChevronDown size={16} />
                  </button>
                  <span>已显示 {Math.min(visibleCount, filtered.length)} / {filtered.length} 道</span>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
