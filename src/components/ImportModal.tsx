import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  FileUp,
  ImagePlus,
  Info,
  MapPin,
  PencilLine,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import type { Difficulty, ErrorReason, QuestionType, SubjectId, WrongQuestion } from '../types'
import { ERROR_REASONS } from '../types'
import { REGION, SENIOR_TEXTBOOKS, SUBJECTS, SUBJECT_ORDER, stageLabel } from '../data/subjects'
import { getKp, getKpLabel, getSubjectKpsInOrder } from '../data/curriculum'
import { findDuplicateWrong } from '../lib/dedupe'
import { BATCH_EXAMPLE, detectSubject, parseBatchText, suggestKp, toChoiceLetter, type ParsedWrongDraft } from '../lib/matcher'
import { compressImage, formatDate, formatFileSize, truncate } from '../lib/utils'
import { useApp, type NewWrongInput } from '../state/AppContext'
import BatchMetaBar, { PRESET_TAGS } from './BatchMetaBar'
import FileImportPanel from './FileImportPanel'
import SymbolBar, { insertSymbolAtCursor } from './SymbolBar'
import { Modal, ReasonChip, SubjectBadge } from './ui'

interface ImportModalProps {
  onClose: () => void
  editing?: WrongQuestion | null
  initial?: { subject?: SubjectId; kpId?: string; stem?: string }
  onImported?: (created: WrongQuestion[], meta: { subject?: SubjectId }) => void
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D']

function padOptions(options?: string[]): string[] {
  return [0, 1, 2, 3].map((i) => options?.[i] ?? '')
}

function TypeButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className={`seg-btn ${active ? 'is-active' : ''}`} onClick={onClick}>
      {children}
    </button>
  )
}

export default function ImportModal({ onClose, editing, initial, onImported }: ImportModalProps) {
  const { data, stage, addWrongs, updateWrong, notify } = useApp()
  const isEditing = Boolean(editing)
  const [tab, setTab] = useState<'single' | 'batch' | 'file'>('single')

  /* ---------------- Single form state ---------------- */
  const startSubject: SubjectId = editing?.subject ?? initial?.subject ?? 'math'
  const startStem = editing?.stem ?? initial?.stem ?? ''
  const [subject, setSubject] = useState<SubjectId>(startSubject)
  const [subjectTouched, setSubjectTouched] = useState<boolean>(Boolean(editing?.subject || initial?.subject))
  const [autoSubjectHint, setAutoSubjectHint] = useState<boolean>(false)
  const [kpId, setKpId] = useState<string>(editing?.kpId ?? initial?.kpId ?? suggestKp(startSubject, startStem, stage))
  const [kpTouched, setKpTouched] = useState<boolean>(Boolean(editing?.kpId || initial?.kpId))
  const [type, setType] = useState<QuestionType>(editing?.type ?? 'fill')
  const [passage, setPassage] = useState(editing?.passage ?? '')
  const [stem, setStem] = useState(startStem)
  const [options, setOptions] = useState<string[]>(padOptions(editing?.options))
  const [studentAnswer, setStudentAnswer] = useState(editing?.studentAnswer ?? '')
  const [correctAnswer, setCorrectAnswer] = useState(editing?.correctAnswer ?? '')
  const [errorReasons, setErrorReasons] = useState<ErrorReason[]>(editing?.errorReasons ?? [])
  const [difficulty, setDifficulty] = useState<Difficulty>(editing?.difficulty ?? 2)
  const [source, setSource] = useState(editing?.source ?? '')
  const [analysis, setAnalysis] = useState(editing?.analysis ?? '')
  const [reflection, setReflection] = useState(editing?.reflection ?? '')
  const [tags, setTags] = useState<string[]>(editing?.tags ?? [])
  const [tagDraft, setTagDraft] = useState('')
  const [imageDataUrl, setImageDataUrl] = useState(editing?.imageDataUrl ?? '')
  const [imageBusy, setImageBusy] = useState(false)
  const [imageError, setImageError] = useState('')
  const [formErrors, setFormErrors] = useState<string[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  const stemRef = useRef<HTMLTextAreaElement>(null)
  const studentAnsRef = useRef<HTMLTextAreaElement>(null)
  const correctAnsRef = useRef<HTMLTextAreaElement>(null)
  const activeFieldRef = useRef<'stem' | 'student' | 'correct'>('stem')

  const singleDuplicate = useMemo(
    () => findDuplicateWrong(stem, data.wrongs, editing?.id),
    [stem, data.wrongs, editing?.id],
  )

  /* ---------------- Batch state ---------------- */
  const [batchText, setBatchText] = useState('')
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set())
  const [overrides, setOverrides] = useState<Record<string, { subject?: SubjectId; kpId?: string }>>({})
  const [batchSubmitted, setBatchSubmitted] = useState(false)
  const [batchSource, setBatchSource] = useState('')
  const [batchTags, setBatchTags] = useState<string[]>([])

  const parsed = useMemo(() => parseBatchText(batchText, stage), [batchText, stage])
  const effectiveItems: ParsedWrongDraft[] = useMemo(
    () =>
      parsed
        .filter((item) => !removedIds.has(item.tempId))
        .map((item) => {
          const override = overrides[item.tempId]
          if (!override) return item
          const nextSubject = override.subject ?? item.subject
          const nextKpId = override.kpId ?? (override.subject ? suggestKp(nextSubject, `${item.stem}\n${item.options?.join(' ') ?? ''}`, stage) : item.kpId)
          return { ...item, subject: nextSubject, kpId: nextKpId }
        }),
    [parsed, removedIds, overrides, stage],
  )
  const batchDuplicates = useMemo(() => {
    const map = new Map<string, ReturnType<typeof findDuplicateWrong>>()
    for (const item of effectiveItems) {
      const match = findDuplicateWrong(item.stem, data.wrongs)
      if (match) map.set(item.tempId, match)
    }
    return map
  }, [effectiveItems, data.wrongs])
  const validItems = effectiveItems.filter((item) => item.errors.length === 0)
  const skipBatchDuplicates = () => {
    if (!batchDuplicates.size) return
    setRemovedIds((prev) => {
      const next = new Set(prev)
      for (const id of batchDuplicates.keys()) next.add(id)
      return next
    })
  }

  /* ---------------- Helpers ---------------- */
  const kpGroups = useMemo(() => {
    const kps = getSubjectKpsInOrder(subject, stage)
    const groups = new Map<string, typeof kps>()
    for (const kp of kps) {
      groups.set(kp.module, [...(groups.get(kp.module) ?? []), kp])
    }
    return Array.from(groups.entries())
  }, [subject, stage])

  const changeSubject = (next: SubjectId) => {
    setSubject(next)
    setSubjectTouched(true)
    setAutoSubjectHint(false)
    const current = getKp(kpId)
    if (!kpTouched || current.subject !== next) {
      setKpId(suggestKp(next, `${stem}\n${correctAnswer}`, 'senior'))
    }
  }

  const handleStemChange = (value: string) => {
    setStem(value)
    if (isEditing) return
    const trimmed = value.trim()
    let activeSubject = subject
    if (!subjectTouched && trimmed.length >= 4) {
      const detected = detectSubject(trimmed)
      const confident =
        detected === 'physics' ||
        detected === 'chemistry' ||
        detected === 'biology' ||
        (detected === 'math' && trimmed.length >= 5) ||
        (detected === 'english' && (trimmed.match(/[A-Za-z]{2,}/g) || []).length >= 3) ||
        (detected === 'chinese' && trimmed.length >= 10)
      if (confident && detected !== subject) {
        activeSubject = detected
        setSubject(detected)
        setAutoSubjectHint(true)
      }
    }
    if (!kpTouched) {
      setKpId(suggestKp(activeSubject, `${value}\n${correctAnswer}`, stage))
    }
  }

  const changeType = (next: QuestionType) => {
    if (next === type) return
    setType(next)
    if (next === 'choice') {
      if (!/^[A-D]$/.test(correctAnswer.trim())) setCorrectAnswer('')
      if (studentAnswer && !/^[A-D]$/.test(studentAnswer.trim()) && studentAnswer !== '未作答') setStudentAnswer('')
    }
    setFormErrors([])
  }

  const toggleReason = (reason: ErrorReason) => {
    setErrorReasons((prev) => (prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]))
  }

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, '').slice(0, 12)
    if (!clean) return
    setTags((prev) => (prev.includes(clean) || prev.length >= 8 ? prev : [...prev, clean]))
    setTagDraft('')
  }
  const removeTag = (target: string) => setTags((prev) => prev.filter((t) => t !== target))

  const onPickImage = async (file: File | undefined) => {
    if (!file) return
    setImageError('')
    setImageBusy(true)
    try {
      const compressed = await compressImage(file)
      setImageDataUrl(compressed)
    } catch (error) {
      setImageError(error instanceof Error ? error.message : '图片处理失败')
    } finally {
      setImageBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const filledOptionCount = (() => {
    let last = -1
    options.forEach((option, index) => {
      if (option.trim()) last = index
    })
    return last + 1
  })()

  const saveSingle = () => {
    const errs: string[] = []
    const trimmedStem = stem.trim()
    if (!trimmedStem) errs.push('请填写题目内容')
    if (type === 'choice') {
      const trimmed = options.map((option) => option.trim())
      if (!trimmed[0] || !trimmed[1]) errs.push('选择题至少填写 A、B 两个选项')
      for (let i = 0; i < filledOptionCount; i += 1) {
        if (!trimmed[i]) errs.push(`选项 ${OPTION_LETTERS[i]} 不能留空`)
      }
      if (!correctAnswer) errs.push('请选择正确答案')
      if (!studentAnswer) errs.push('请选择孩子的答案，没写可选“未作答”')
    } else {
      if (!studentAnswer.trim()) errs.push('请填写孩子的答案，没写可填“未作答”')
      if (!correctAnswer.trim()) errs.push('请填写正确答案')
    }
    if (errs.length) {
      setFormErrors(Array.from(new Set(errs)))
      return
    }
    setFormErrors([])
    const cleanOptions = type === 'choice' ? options.slice(0, filledOptionCount).map((option) => option.trim()) : undefined
    const payload: NewWrongInput = {
      subject,
      kpId,
      type,
      passage: passage.trim() || undefined,
      stem: trimmedStem,
      options: cleanOptions,
      studentAnswer: studentAnswer.trim(),
      correctAnswer: correctAnswer.trim(),
      errorReasons,
      difficulty,
      source: source.trim() || (isEditing ? editing?.source : '手动录入') || '手动录入',
      analysis: analysis.trim() || undefined,
      reflection: reflection.trim() || undefined,
      tags: tags.length ? tags : undefined,
      imageDataUrl: imageDataUrl || undefined,
    }
    if (isEditing && editing) {
      updateWrong(editing.id, payload)
      notify('错题已更新，学情分析已同步刷新。', 'success')
      onClose()
      onImported?.([], { subject })
      return
    }
    const created = addWrongs([payload])
    notify(`已录入 1 道${SUBJECTS[subject].name}错题，学情分析已更新。`, 'success')
    onClose()
    onImported?.(created, { subject })
  }

  const importBatch = () => {
    setBatchSubmitted(true)
    if (!validItems.length) return
    const inputs: NewWrongInput[] = validItems.map((item) => ({
      subject: item.subject,
      kpId: item.kpId,
      type: item.type,
      options: item.options,
      stem: item.stem,
      studentAnswer: item.studentAnswer,
      correctAnswer: item.correctAnswer,
      errorReasons: item.errorReasons,
      difficulty: item.difficulty,
      source: batchSource.trim() || item.source || '批量导入',
      tags: batchTags.length ? batchTags : undefined,
      analysis: item.analysis,
    }))
    const created = addWrongs(inputs)
    const subjectSet = new Set(validItems.map((item) => item.subject))
    notify(`已导入 ${created.length} 道错题，学情分析已更新。`, 'success')
    onClose()
    onImported?.(created, { subject: subjectSet.size === 1 ? validItems[0].subject : undefined })
  }

  const previewKp = getKp(kpId)
  const previewStem = stem.trim() || '题目内容会显示在这里，录入后自动匹配考点并分析薄弱板块。'

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={isEditing ? '编辑错题' : '导入错题'}
      subtitle={isEditing ? '修改后，学情分析和复习计划会一起更新。' : '把做错的题记下来，拾阶会帮孩子找到卡住的那一级台阶。'}
    >
      {!isEditing && (
        <div className="import-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'single'} className={`import-tab ${tab === 'single' ? 'is-active' : ''}`} onClick={() => setTab('single')}>
            <PencilLine size={17} /> 逐题录入
          </button>
          <button type="button" role="tab" aria-selected={tab === 'batch'} className={`import-tab ${tab === 'batch' ? 'is-active' : ''}`} onClick={() => setTab('batch')}>
            <ClipboardPaste size={17} /> 批量粘贴
            <span className="tab-hint">一次导入多道</span>
          </button>
          <button type="button" role="tab" aria-selected={tab === 'file'} className={`import-tab ${tab === 'file' ? 'is-active' : ''}`} onClick={() => setTab('file')}>
            <FileUp size={17} /> 图片 / 文件
            <span className="tab-hint">拍照 · PDF · Word</span>
          </button>
        </div>
      )}

      <div className="import-stage-note">
        <MapPin size={14} />
        <span>
          当前适用：<strong>{stageLabel(stage)}六科</strong> · {REGION.label} · {REGION.examMode}
          <small>智能匹配与考点下拉覆盖高中数学、语文、英语、物理、化学、生物六科；{REGION.examPaper}。</small>
        </span>
      </div>

      {tab === 'file' && !isEditing ? (
        <FileImportPanel stage={stage} onClose={onClose} onImported={onImported} />
      ) : (
        <>
      {tab === 'single' || isEditing ? (
        <div className="import-single">
          <div className="import-form">
            <div className="form-section">
              <div className="form-row two">
                <div className="field">
                  <label className="label">
                    学科{autoSubjectHint && <span className="label-soft">已自动识别，可修改</span>}
                  </label>
                  <div className="segmented">
                    {SUBJECT_ORDER.map((id) => (
                      <TypeButton key={id} active={subject === id} onClick={() => changeSubject(id)}>
                        {SUBJECTS[id].name}
                      </TypeButton>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label className="label" htmlFor="import-kp">考点板块 <span className="label-soft">已智能匹配，可修改</span></label>
                  <select
                    id="import-kp"
                    className="select"
                    value={kpId}
                    onChange={(event) => {
                      setKpId(event.target.value)
                      setKpTouched(true)
                    }}
                  >
                    {kpGroups.map(([module, kps]) => (
                      <optgroup key={module} label={module}>
                        {kps.map((kp) => (
                          <option key={kp.id} value={kp.id}>{kp.name}</option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="form-section">
              <div className="form-row two">
                <div className="field">
                  <label className="label">题型</label>
                  <div className="segmented">
                    <TypeButton active={type === 'fill'} onClick={() => changeType('fill')}>填空题</TypeButton>
                    <TypeButton active={type === 'choice'} onClick={() => changeType('choice')}>选择题</TypeButton>
                    <TypeButton active={type === 'solution'} onClick={() => changeType('solution')}>解答题</TypeButton>
                  </div>
                </div>
                <div className="field">
                  <label className="label">难度</label>
                  <div className="difficulty-picker">
                    {([1, 2, 3] as Difficulty[]).map((level) => (
                      <button
                        key={level}
                        type="button"
                        className={`diff-btn ${difficulty === level ? 'is-active' : ''}`}
                        onClick={() => setDifficulty(level)}
                      >
                        {'★'.repeat(level)}
                        <span>{level === 1 ? '基础' : level === 2 ? '进阶' : '挑战'}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {(type === 'choice' || ['现代文阅读', '古诗文阅读', '阅读与七选五'].includes(getKp(kpId).module)) && (
              <div className="field">
                <label className="label" htmlFor="import-passage">阅读材料 / 短文 <span className="label-soft">选择题和阅读题可填</span></label>
                <textarea
                  id="import-passage"
                  className="textarea"
                  rows={3}
                  value={passage}
                  onChange={(event) => setPassage(event.target.value)}
                  placeholder="如果题目有短文或阅读材料，贴在这里；没有可以留空。"
                />
              </div>
            )}

            <div className="field">
              <label className="label" htmlFor="import-stem">题目内容 <span className="label-required">必填</span></label>
              <textarea
                ref={stemRef}
                id="import-stem"
                className="textarea"
                rows={3}
                value={stem}
                onFocus={() => { activeFieldRef.current = 'stem' }}
                onChange={(event) => handleStemChange(event.target.value)}
                placeholder="例如：一物体从静止开始做匀加速直线运动，a＝2 m/s²，3 s 后的位移为多少？"
              />
              {(subject === 'math' || subject === 'physics' || subject === 'chemistry' || subject === 'biology') && (
                <SymbolBar
                  compact
                  subject={subject}
                  onInsert={(sym) => {
                    if (activeFieldRef.current === 'student') {
                      insertSymbolAtCursor(studentAnsRef.current, studentAnswer, sym, setStudentAnswer)
                    } else if (activeFieldRef.current === 'correct') {
                      insertSymbolAtCursor(correctAnsRef.current, correctAnswer, sym, setCorrectAnswer)
                    } else {
                      insertSymbolAtCursor(stemRef.current, stem, sym, handleStemChange)
                    }
                  }}
                />
              )}
              {singleDuplicate && (
                <div className="dup-alert" role="status">
                  <AlertTriangle size={15} />
                  <div>
                    <strong>疑似重复（相似度 {Math.round(singleDuplicate.similarity * 100)}%）</strong>
                    <p>
                      错题本里已有相似题（{formatDate(singleDuplicate.wrong.createdAt)} 录入）：「{truncate(singleDuplicate.wrong.stem, 56)}」
                    </p>
                  </div>
                </div>
              )}
            </div>

            {type === 'choice' && (
              <div className="field">
                <label className="label">选项 <span className="label-soft">至少填写 A、B 两项</span></label>
                <div className="option-inputs">
                  {OPTION_LETTERS.map((letter, index) => (
                    <div className="option-input-row" key={letter}>
                      <span className="option-letter static">{letter}</span>
                      <input
                        className="input"
                        value={options[index]}
                        onChange={(event) => {
                          const next = [...options]
                          next[index] = event.target.value
                          setOptions(next)
                        }}
                        placeholder={index < 2 ? `选项 ${letter} 的内容` : `选项 ${letter}（可留空）`}
                        aria-label={`选项 ${letter}`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="form-row two">
              {type === 'choice' ? (
                <>
                  <div className="field">
                    <label className="label" htmlFor="import-student-choice">孩子的答案 <span className="label-required">必填</span></label>
                    <select id="import-student-choice" className="select" value={studentAnswer} onChange={(event) => setStudentAnswer(event.target.value)}>
                      <option value="">请选择</option>
                      {OPTION_LETTERS.slice(0, Math.max(2, filledOptionCount)).map((letter, index) => (
                        <option key={letter} value={letter}>{letter}{options[index]?.trim() ? `．${options[index].trim()}` : ''}</option>
                      ))}
                      <option value="未作答">未作答</option>
                    </select>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="import-correct-choice">正确答案 <span className="label-required">必填</span></label>
                    <select id="import-correct-choice" className="select" value={correctAnswer} onChange={(event) => setCorrectAnswer(event.target.value)}>
                      <option value="">请选择</option>
                      {OPTION_LETTERS.slice(0, Math.max(2, filledOptionCount)).map((letter, index) => (
                        <option key={letter} value={letter}>{letter}{options[index]?.trim() ? `．${options[index].trim()}` : ''}</option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div className="field">
                    <label className="label" htmlFor="import-student">孩子的答案 <span className="label-required">必填</span></label>
                    <textarea
                      ref={studentAnsRef}
                      id="import-student"
                      className="textarea"
                      rows={type === 'solution' ? 3 : 2}
                      value={studentAnswer}
                      onFocus={() => { activeFieldRef.current = 'student' }}
                      onChange={(event) => setStudentAnswer(event.target.value)}
                      placeholder="孩子当时写的答案；没写可以填“未作答”。"
                    />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="import-correct">正确答案 <span className="label-required">必填</span></label>
                    <textarea
                      ref={correctAnsRef}
                      id="import-correct"
                      className="textarea"
                      rows={type === 'solution' ? 3 : 2}
                      value={correctAnswer}
                      onFocus={() => { activeFieldRef.current = 'correct' }}
                      onChange={(event) => setCorrectAnswer(event.target.value)}
                      placeholder="正确答案或关键步骤。"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="field">
              <label className="label">错误原因 <span className="label-soft">可多选，帮孩子找到真正的卡点</span></label>
              <div className="chip-wrap">
                {ERROR_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    className={`chip ${errorReasons.includes(reason) ? 'is-active' : ''}`}
                    onClick={() => toggleReason(reason)}
                  >
                    {errorReasons.includes(reason) && <Check size={14} />}
                    {reason}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-row two">
              <div className="field">
                <label className="label" htmlFor="import-source">题目来源 <span className="label-soft">选填</span></label>
                <input id="import-source" className="input" value={source} onChange={(event) => setSource(event.target.value)} placeholder="如：周末练习卷、单元测试、口算本" />
              </div>
              <div className="field">
                <label className="label">原题图片 <span className="label-soft">选填</span></label>
                <input ref={fileRef} type="file" accept="image/*" className="visually-hidden" onChange={(event) => onPickImage(event.target.files?.[0])} />
                {imageDataUrl ? (
                  <div className="image-attached">
                    <img src={imageDataUrl} alt="原题图片预览" />
                    <div>
                      <span className="image-ok">已添加原题图片</span>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>更换</button>
                      <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={() => setImageDataUrl('')}><Trash2 size={14} /> 移除</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="upload-btn" onClick={() => fileRef.current?.click()} disabled={imageBusy}>
                    <ImagePlus size={18} />
                    <span>{imageBusy ? '正在处理图片…' : '上传原题照片（可选）'}</span>
                  </button>
                )}
                <p className="field-note"><Info size={13} /> 图片只作为原题附件保存；想拍照自动识别文字，请用上方「图片 / 文件」导入。</p>
                {imageError && <p className="field-error">{imageError}</p>}
              </div>
            </div>

            <div className="field">
              <label className="label" htmlFor="import-analysis">当时的错因分析 <span className="label-soft">选填</span></label>
              <textarea
                id="import-analysis"
                className="textarea"
                rows={2}
                value={analysis}
                onChange={(event) => setAnalysis(event.target.value)}
                placeholder="例如：只算了刹车公式，忘记先判断停止时间 t₀＝v₀/a。"
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="import-reflection">我的反思笔记 <span className="label-soft">选填 · 下次怎么避坑</span></label>
              <textarea
                id="import-reflection"
                className="textarea"
                rows={2}
                value={reflection}
                onChange={(event) => setReflection(event.target.value)}
                placeholder="例如：刹车题先算 t₀；函数求值先看定义域和单调区间。"
              />
            </div>

            <div className="field">
              <label className="label" htmlFor="import-tag-input">自定义标签 <span className="label-soft">选填 · 最多 8 个，回车添加</span></label>
              <div className="tag-editor">
                <div className="tag-editor-row">
                  <input
                    id="import-tag-input"
                    className="input input-sm"
                    value={tagDraft}
                    onChange={(event) => setTagDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if ((event.key === 'Enter' || event.key === ',' || event.key === '，') && !event.nativeEvent.isComposing) {
                        event.preventDefault()
                        addTag(tagDraft)
                      }
                    }}
                    placeholder="如：期中、一模、压轴题"
                    maxLength={12}
                  />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => addTag(tagDraft)} disabled={!tagDraft.trim()}>
                    <Plus size={14} /> 添加
                  </button>
                </div>
                <div className="chip-wrap">
                  {PRESET_TAGS.map((preset) => {
                    const active = tags.includes(preset)
                    return (
                      <button
                        key={preset}
                        type="button"
                        className={`chip chip-sm ${active ? 'is-active' : ''}`}
                        onClick={() => (active ? removeTag(preset) : addTag(preset))}
                      >
                        #{preset}
                      </button>
                    )
                  })}
                  {tags
                    .filter((t) => !PRESET_TAGS.includes(t))
                    .map((custom) => (
                      <button key={custom} type="button" className="chip chip-sm is-active" onClick={() => removeTag(custom)}>
                        #{custom} <X size={12} />
                      </button>
                    ))}
                </div>
              </div>
            </div>

            {formErrors.length > 0 && (
              <div className="form-errors" role="alert">
                <strong>还差一点，请检查：</strong>
                <ul>
                  {formErrors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <aside className="import-preview">
            <div className="preview-label"><Sparkles size={14} /> 录入预览</div>
            <div className="preview-card">
              <div className="preview-card-top">
                <SubjectBadge subject={subject} size="sm" />
                <span className="meta-kp">{previewKp.module} · {previewKp.name}</span>
              </div>
              {passage.trim() && <p className="preview-passage">{passage.trim()}</p>}
              <p className={`preview-stem ${!stem.trim() ? 'is-placeholder' : ''}`}>{previewStem}</p>
              {type === 'choice' && options.some((option) => option.trim()) && (
                <div className="preview-options">
                  {OPTION_LETTERS.map((letter, index) =>
                    options[index]?.trim() ? (
                      <span key={letter} className={correctAnswer === letter ? 'is-correct' : studentAnswer === letter ? 'is-wrong' : ''}>
                        {letter}. {options[index].trim()}
                      </span>
                    ) : null,
                  )}
                </div>
              )}
              <div className="preview-answers">
                <div><span>孩子的答案</span><strong>{studentAnswer || '—'}</strong></div>
                <div><span>正确答案</span><strong className="right-text">{correctAnswer || '—'}</strong></div>
              </div>
              {errorReasons.length > 0 && (
                <div className="preview-reasons">
                  {errorReasons.map((reason) => (
                    <ReasonChip key={reason} reason={reason} />
                  ))}
                </div>
              )}
            </div>
            <div className="preview-tip">
              <div className="preview-tip-icon"><Sparkles size={16} /></div>
              <p>保存后，拾阶会把这道题计入「{previewKp.module}」板块的学情分析，并安排 1 天后的首次复习。</p>
            </div>
            <div className="preview-tip soft">
              <div className="preview-tip-icon"><Info size={16} /></div>
              <p>数据只保存在这台设备的浏览器里。建议定期在「孩子档案」中重置示例或备份重要错题。</p>
            </div>
          </aside>
        </div>
      ) : (
        <div className="import-batch">
          <div className="batch-head">
            <div>
              <h4>把多道错题按格式粘贴进来</h4>
              <p>每道题之间用 <code>---</code> 或空行隔开。学科、考点、题型和错误原因会自动识别；识别不准的地方可以在下方修改。</p>
            </div>
            <div className="batch-head-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setBatchText(BATCH_EXAMPLE); setRemovedIds(new Set()); setOverrides({}); setBatchSubmitted(false) }}>
                <Sparkles size={14} /> 填入示例
              </button>
              {batchText && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setBatchText(''); setRemovedIds(new Set()); setOverrides({}); setBatchSubmitted(false) }}>
                  清空
                </button>
              )}
            </div>
          </div>

          <BatchMetaBar
            idPrefix="batch"
            source={batchSource}
            onSourceChange={setBatchSource}
            tags={batchTags}
            onTagsChange={setBatchTags}
          />

          <div className="batch-grid">
            <div className="field">
              <label className="label" htmlFor="batch-text">粘贴错题</label>
              <textarea
                id="batch-text"
                className="textarea batch-textarea"
                value={batchText}
                onChange={(event) => { setBatchText(event.target.value); setBatchSubmitted(false) }}
                placeholder={`【数学】题目内容\n我的答案：……\n正确答案：……\n错误原因：审题失误、方法不当\n来源：周末练习卷\n---\n【英语】题目内容……`}
              />
              <p className="field-note">支持标签：题目、选项、我的答案、正确答案、错误原因、解析、来源、难度。没有写“正确答案”的题目会提示补充。</p>
            </div>
            <div className="batch-preview">
              <div className="batch-preview-head">
                <strong>识别预览</strong>
                {batchText.trim() && (
                  <div className="batch-preview-meta">
                    <span className="batch-summary">
                      识别 {effectiveItems.length} 道 · 可导入 <b>{validItems.length}</b> 道
                      {batchDuplicates.size > 0 ? ` · 疑似重复 ${batchDuplicates.size} 道` : ''}
                    </span>
                    {batchDuplicates.size > 0 && (
                      <button type="button" className="btn btn-ghost btn-sm dup-skip-btn" onClick={skipBatchDuplicates}>
                        一键跳过重复
                      </button>
                    )}
                  </div>
                )}
              </div>
              {!batchText.trim() && (
                <div className="batch-empty">
                  <ClipboardPaste size={26} />
                  <p>粘贴内容后，这里会实时显示识别结果。</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setBatchText(BATCH_EXAMPLE); setBatchSubmitted(false) }}>
                    先用示例看看效果
                  </button>
                </div>
              )}
              {batchText.trim() && effectiveItems.length === 0 && (
                <div className="batch-empty">
                  <p>没有识别到错题内容，请检查格式。</p>
                </div>
              )}
              {effectiveItems.length > 0 && (
                <div className="batch-items">
                  {effectiveItems.map((item, index) => {
                    const subjectOptions = getSubjectKpsInOrder(item.subject, stage)
                    const groups = new Map<string, typeof subjectOptions>()
                    for (const kp of subjectOptions) groups.set(kp.module, [...(groups.get(kp.module) ?? []), kp])
                    const dup = batchDuplicates.get(item.tempId)
                    return (
                      <div className={`batch-item ${item.errors.length ? 'has-error' : ''} ${dup ? 'is-dup' : ''}`} key={item.tempId}>
                        <div className="batch-item-top">
                          <span className="batch-index">{index + 1}</span>
                          <select
                            className="select select-sm"
                            value={item.subject}
                            aria-label="学科"
                            onChange={(event) => {
                              const nextSubject = event.target.value as SubjectId
                              setOverrides((prev) => ({ ...prev, [item.tempId]: { subject: nextSubject, kpId: suggestKp(nextSubject, `${item.stem}\n${item.options?.join(' ') ?? ''}`, stage) } }))
                            }}
                          >
                            {SUBJECT_ORDER.map((id) => (
                              <option key={id} value={id}>{SUBJECTS[id].name}</option>
                            ))}
                          </select>
                          <select
                            className="select select-sm"
                            value={item.kpId}
                            aria-label="考点"
                            onChange={(event) => setOverrides((prev) => ({ ...prev, [item.tempId]: { subject: item.subject, kpId: event.target.value } }))}
                          >
                            {Array.from(groups.entries()).map(([module, kps]) => (
                              <optgroup key={module} label={module}>
                                {kps.map((kp) => (
                                  <option key={kp.id} value={kp.id}>{kp.name}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          <span className="batch-type">{item.type === 'choice' ? '选择题' : '填空/解答'}</span>
                          <button type="button" className="icon-btn subtle" aria-label="移除这道题" onClick={() => setRemovedIds((prev) => new Set(prev).add(item.tempId))}>
                            <X size={16} />
                          </button>
                        </div>
                        <p className="batch-stem">{item.stem || '（缺少题目内容）'}</p>
                        {dup && (
                          <div className="dup-chip">
                            <AlertTriangle size={13} />
                            <span>疑似重复（{Math.round(dup.similarity * 100)}%）· 已有「{truncate(dup.wrong.stem, 28)}」</span>
                          </div>
                        )}
                        <div className="batch-answers">
                          <span>孩子：<b>{item.studentAnswer}</b></span>
                          <span>正确：<b className="right-text">{item.correctAnswer || '—'}</b></span>
                          {item.errorReasons.map((reason) => (
                            <ReasonChip key={reason} reason={reason} />
                          ))}
                        </div>
                        {item.errors.length > 0 && (
                          <div className="batch-item-errors">
                            {item.errors.map((error) => (
                              <span key={error}>{error}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
              {batchSubmitted && validItems.length === 0 && (
                <p className="field-error batch-error-tip">还没有可导入的错题。请根据上面的提示补充内容，或先移除有问题的题目。</p>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="import-footer">
        <button type="button" className="btn btn-ghost" onClick={onClose}>取消</button>
        {tab === 'single' || isEditing ? (
          <button type="button" className="btn btn-primary btn-lg" onClick={saveSingle} disabled={imageBusy}>
            {isEditing ? '保存修改' : '保存并分析'} <Upload size={17} />
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-lg" onClick={importBatch} disabled={!validItems.length}>
            <Plus size={17} /> 导入 {validItems.length || ''} 道错题
          </button>
        )}
      </div>
        </>
      )}
    </Modal>
  )
}
