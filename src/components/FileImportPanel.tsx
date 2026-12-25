import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Crop,
  FileText,
  FileUp,
  ImagePlus,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import type { Stage, SubjectId, WrongQuestion } from '../types'
import { REGION, SUBJECTS, SUBJECT_ORDER, stageLabel } from '../data/subjects'
import { getSubjectKpsInOrder } from '../data/curriculum'
import { findDuplicateWrong } from '../lib/dedupe'
import { toChoiceLetter } from '../lib/matcher'
import {
  detectFileKind,
  filledOptionCount,
  importFile,
  padOptions,
  suggestDraftKp,
  validateDraft,
  type FileDraft,
  type FileProgress,
} from '../lib/fileImport'
import { truncate } from '../lib/utils'
import { useApp, type NewWrongInput } from '../state/AppContext'
import BatchMetaBar from './BatchMetaBar'
import ImageCropper from './ImageCropper'

interface FileImportPanelProps {
  stage: Stage
  onClose: () => void
  onImported?: (created: WrongQuestion[], meta: { subject?: SubjectId }) => void
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D']

function withErrors(draft: FileDraft): FileDraft {
  return { ...draft, errors: validateDraft(draft) }
}

export default function FileImportPanel({ stage, onClose, onImported }: FileImportPanelProps) {
  const { data, addWrongs, notify } = useApp()
  const [drafts, setDrafts] = useState<FileDraft[]>([])
  const [notes, setNotes] = useState<string[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<FileProgress | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [zoomId, setZoomId] = useState<string | null>(null)
  const [cropBeforeOcr, setCropBeforeOcr] = useState(false)
  const [croppingFile, setCroppingFile] = useState<File | null>(null)
  const [batchSource, setBatchSource] = useState('')
  const [batchTags, setBatchTags] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  /** 最近一次导入的原始图片文件，用于「重新识别」和「裁剪/旋转重识别」 */
  const lastImageRef = useRef<File[]>([])

  const runImportFiles = useCallback(
    async (files: File[], keepAsOriginals = true) => {
      if (busyRef.current || !files.length) return
      busyRef.current = true
      setBusy(true)
      setErrors([])
      setSubmitted(false)
      if (keepAsOriginals) {
        const imageFiles = files.filter((file) => detectFileKind(file) === 'image')
        if (imageFiles.length) lastImageRef.current = imageFiles
      }
      try {
        for (const file of files) {
          setProgress({ fileName: file.name, stage: '准备读取', progress: null })
          try {
            const result = await importFile(file, {
              stage,
              onProgress: (next) => setProgress(next),
            })
            if (result.drafts.length) {
              setDrafts((prev) => [...prev, ...result.drafts])
              setNotes((prev) => [...prev, ...result.notes])
            } else {
              setNotes((prev) => [...prev, ...(result.notes.length ? result.notes : [`「${file.name}」里没有找到可导入的题目。`])])
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error)
            setErrors((prev) => [...prev, `「${file.name}」${message}`])
          }
        }
      } finally {
        busyRef.current = false
        setBusy(false)
        setProgress(null)
      }
    },
    [stage],
  )

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      if (busyRef.current) return
      const files = Array.from(fileList).filter((file) => file.size > 0)
      if (!files.length) return
      // 勾选「上传前先裁剪/旋转」且本次选了单张图片时，先进入裁剪面板
      if (cropBeforeOcr && files.length === 1 && detectFileKind(files[0]) === 'image') {
        lastImageRef.current = [files[0]]
        setCroppingFile(files[0])
        return
      }
      await runImportFiles(files, true)
    },
    [cropBeforeOcr, runImportFiles],
  )

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (busyRef.current) return
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'))
      if (!files.length) return
      event.preventDefault()
      void handleFiles(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [handleFiles])

  const updateDraft = (id: string, patch: Partial<FileDraft>) => {
    setDrafts((prev) => prev.map((draft) => (draft.id === id ? withErrors({ ...draft, ...patch }) : draft)))
  }

  const removeDraft = (id: string) => {
    setDrafts((prev) => prev.filter((draft) => draft.id !== id))
    setZoomId((prev) => (prev === id ? null : prev))
  }

  const clearDrafts = () => {
    setDrafts([])
    setNotes([])
    setErrors([])
    setSubmitted(false)
    setZoomId(null)
  }

  /** 对最近一次导入的图片重新做识别（会替换掉该图片之前生成的草稿） */
  const retryImage = useCallback(() => {
    const files = lastImageRef.current
    if (!files.length || busyRef.current) return
    const names = new Set(files.map((file) => `图片识别 · ${file.name}`))
    setDrafts((prev) => prev.filter((draft) => !names.has(draft.source)))
    setNotes([])
    setErrors([])
    setSubmitted(false)
    setZoomId(null)
    void runImportFiles(files, false)
  }, [runImportFiles])

  /** 打开裁剪/旋转面板处理最近一张图片，确认后替换旧草稿并重跑 OCR */
  const openCropLastImage = () => {
    const file = lastImageRef.current[0]
    if (!file || busyRef.current) return
    setCroppingFile(file)
  }

  const handleCropConfirm = (croppedFile: File) => {
    setCroppingFile(null)
    const targetSource = `图片识别 · ${croppedFile.name}`
    setDrafts((prev) => prev.filter((draft) => draft.source !== targetSource))
    setNotes([])
    setErrors([])
    setSubmitted(false)
    setZoomId(null)
    void runImportFiles([croppedFile], false)
  }

  const draftDuplicates = useMemo(() => {
    const map = new Map<string, ReturnType<typeof findDuplicateWrong>>()
    for (const draft of drafts) {
      const match = findDuplicateWrong(draft.stem, data.wrongs)
      if (match) map.set(draft.id, match)
    }
    return map
  }, [drafts, data.wrongs])

  const skipDuplicateDrafts = () => {
    if (!draftDuplicates.size) return
    setDrafts((prev) => prev.filter((draft) => !draftDuplicates.has(draft.id)))
  }

  const changeSubject = (draft: FileDraft, next: SubjectId) => {
    updateDraft(draft.id, { subject: next, kpId: suggestDraftKp(draft, next, stage) })
  }

  const toggleType = (draft: FileDraft) => {
    if (draft.type === 'choice') {
      updateDraft(draft.id, { type: 'fill', options: padOptions([]) })
    } else {
      const options = draft.options.some((option) => option.trim()) ? draft.options : padOptions([])
      updateDraft(draft.id, { type: 'choice', options, correctAnswer: toChoiceLetter(draft.correctAnswer, options) })
    }
  }

  const validDrafts = drafts.filter((draft) => draft.errors.length === 0)

  const importAll = () => {
    setSubmitted(true)
    if (!validDrafts.length) return
    const inputs: NewWrongInput[] = validDrafts.map((draft) => {
      const count = filledOptionCount(draft.options)
      return {
        subject: draft.subject,
        kpId: draft.kpId,
        type: draft.type,
        options: draft.type === 'choice' ? draft.options.slice(0, count).map((option) => option.trim()) : undefined,
        stem: draft.stem.trim(),
        studentAnswer: draft.studentAnswer.trim() || '未作答',
        correctAnswer: draft.correctAnswer.trim(),
        errorReasons: draft.errorReasons,
        difficulty: draft.difficulty,
        source: batchSource.trim() || draft.source,
        tags: batchTags.length ? batchTags : undefined,
        analysis: draft.analysis?.trim() || undefined,
        imageDataUrl: draft.imageDataUrl,
      }
    })
    const created = addWrongs(inputs)
    const subjectSet = new Set(validDrafts.map((draft) => draft.subject))
    notify(`已从文件中导入 ${created.length} 道错题，学情分析已更新。`, 'success')
    onClose()
    onImported?.(created, { subject: subjectSet.size === 1 ? validDrafts[0].subject : undefined })
  }

  const invalidCount = drafts.length - validDrafts.length
  const kpCache = new Map<SubjectId, ReturnType<typeof getSubjectKpsInOrder>>()

  return (
    <div className="file-import">
      <div
        className={`file-drop ${dragOver ? 'is-over' : ''} ${busy ? 'is-busy' : ''} ${drafts.length ? 'is-compact' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragOver(false)
          void handleFiles(event.dataTransfer.files)
        }}
      >
        <input
          ref={inputRef}
          id="file-import-input"
          type="file"
          className="visually-hidden"
          multiple
          accept="image/*,.pdf,.docx,.doc,.txt"
          onChange={(event) => {
            const files = event.target.files
            if (files?.length) void handleFiles(files)
            event.target.value = ''
          }}
        />
        {!drafts.length && (
          <>
            <div className="file-drop-icon">
              <ImagePlus size={26} />
              <FileText size={18} />
            </div>
            <h4>拍照或上传文件，自动识别成错题</h4>
            <p>
              支持题目照片（JPG / PNG / WebP）、PDF、Word（.docx）和 TXT。也可以把文件拖到这里，或直接按 <kbd>Ctrl</kbd> + <kbd>V</kbd> 粘贴截图。
            </p>
          </>
        )}
        <div className="file-drop-actions">
          <button type="button" className="btn btn-primary" onClick={() => inputRef.current?.click()} disabled={busy}>
            <FileUp size={17} /> {drafts.length ? '继续添加图片 / 文件' : '选择图片 / PDF / Word'}
          </button>
          {drafts.length > 0 && (
            <button type="button" className="btn btn-ghost" onClick={clearDrafts} disabled={busy}>
              <Trash2 size={15} /> 清空列表
            </button>
          )}
          {drafts.some((draft) => lastImageRef.current.some((file) => draft.source === `图片识别 · ${file.name}`)) && (
            <>
              <button type="button" className="btn btn-ghost" onClick={openCropLastImage} disabled={busy}>
                <Crop size={15} /> 裁剪 / 旋转重识别
              </button>
              <button type="button" className="btn btn-ghost" onClick={retryImage} disabled={busy}>
                <RefreshCw size={15} /> 重新识别图片
              </button>
            </>
          )}
        </div>
        <label className="file-crop-toggle">
          <input
            type="checkbox"
            checked={cropBeforeOcr}
            onChange={(event) => setCropBeforeOcr(event.target.checked)}
            disabled={busy}
          />
          <span>传单张图片前先手动裁剪 / 旋转</span>
        </label>
        {!drafts.length && (
          <div className="file-drop-kinds">
            <span><ImagePlus size={13} /> 图片 · 离线识别文字</span>
            <span><FileText size={13} /> PDF · 含扫描件</span>
            <span><FileText size={13} /> Word .docx</span>
          </div>
        )}
      </div>

      {croppingFile && (
        <ImageCropper
          file={croppingFile}
          onCancel={() => setCroppingFile(null)}
          onConfirm={handleCropConfirm}
        />
      )}

      {busy && progress && (
        <div className="file-progress" role="status" aria-live="polite">
          <Loader2 size={17} className="file-spin" />
          <div className="file-progress-text">
            <strong>{progress.fileName}</strong>
            <span>
              {progress.stage}
              {progress.progress != null ? ` · ${Math.round(progress.progress * 100)}%` : '…'}
            </span>
            <div className={`file-progress-bar ${progress.progress == null ? 'is-indeterminate' : ''}`}>
              <span style={{ width: `${Math.round((progress.progress ?? 0.35) * 100)}%` }} />
            </div>
          </div>
        </div>
      )}

      {errors.map((message) => (
        <div className="file-alert is-error" role="alert" key={message}>
          <AlertCircle size={15} />
          <span>{message}</span>
        </div>
      ))}
      {notes.map((message) => (
        <div className="file-alert is-info" key={message}>
          <Info size={15} />
          <span>{message}</span>
        </div>
      ))}

      {!drafts.length && !busy && (
        <div className="file-tips">
          <div className="file-tip">
            <strong>识别效果说明</strong>
            <p>印刷体的中文、英文题目识别较准；手写内容、数学公式和符号（如 x²、∩、∞）可能有偏差，导入前请对照原题核对修改。</p>
          </div>
          <div className="file-tip">
            <strong>答案需要确认</strong>
            <p>如果文件里没有写“答案：B”“故选 B”之类的参考答案，需要在识别结果里手动补上正确答案，才能导入。</p>
          </div>
          <div className="file-tip">
            <strong>全部在本机完成</strong>
            <p>文字识别、PDF 和 Word 解析都在浏览器本地进行，文件不会上传到任何服务器。</p>
          </div>
        </div>
      )}

      {drafts.length > 0 && (
        <>
          <div className="file-summary">
            <div className="file-summary-main">
              <strong>识别结果</strong>
              <span className="file-summary-count">
                共 {drafts.length} 道 · 可导入 <b>{validDrafts.length}</b> 道
                {invalidCount > 0 ? ` · 还有 ${invalidCount} 道待补充` : ''}
                {draftDuplicates.size > 0 ? ` · 疑似重复 ${draftDuplicates.size} 道` : ''}
              </span>
              {draftDuplicates.size > 0 && (
                <button type="button" className="btn btn-ghost btn-sm dup-skip-btn" onClick={skipDuplicateDrafts}>
                  一键跳过重复
                </button>
              )}
            </div>
            <span className="file-summary-hint">
              <Sparkles size={13} /> 已按当前学段（{stageLabel(stage)}{stage === 'senior' ? ` · ${REGION.label}` : ''}）自动匹配学科和考点
            </span>
          </div>

          <BatchMetaBar
            idPrefix="file"
            source={batchSource}
            onSourceChange={setBatchSource}
            tags={batchTags}
            onTagsChange={setBatchTags}
          />

          <div className="file-drafts">
            {drafts.map((draft, index) => {
              let kps = kpCache.get(draft.subject)
              if (!kps) {
                kps = getSubjectKpsInOrder(draft.subject, stage)
                kpCache.set(draft.subject, kps)
              }
              const groups = new Map<string, typeof kps>()
              for (const kp of kps) groups.set(kp.module, [...(groups.get(kp.module) ?? []), kp])
              const answerIsLetter = /^[A-D]$/.test(draft.correctAnswer)
              const optionSlots = Math.max(
                2,
                filledOptionCount(draft.options),
                answerIsLetter ? draft.correctAnswer.charCodeAt(0) - 64 : 0,
              )
              const rows = Math.min(6, Math.max(2, Math.ceil((draft.stem.length + 8) / 40)))
              const zoomed = zoomId === draft.id
              const dup = draftDuplicates.get(draft.id)
              return (
                <article className={`file-draft ${draft.errors.length ? 'has-error' : ''} ${dup ? 'is-dup' : ''}`} key={draft.id}>
                  <div className="file-draft-top">
                    <span className="batch-index">{index + 1}</span>
                    <select
                      className="select select-sm"
                      aria-label="学科"
                      value={draft.subject}
                      onChange={(event) => changeSubject(draft, event.target.value as SubjectId)}
                    >
                      {SUBJECT_ORDER.map((id) => (
                        <option key={id} value={id}>{SUBJECTS[id].name}</option>
                      ))}
                    </select>
                    <select
                      className="select select-sm file-draft-kp"
                      aria-label="考点"
                      value={draft.kpId}
                      onChange={(event) => updateDraft(draft.id, { kpId: event.target.value })}
                    >
                      {Array.from(groups.entries()).map(([module, list]) => (
                        <optgroup key={module} label={module}>
                          {list.map((kp) => (
                            <option key={kp.id} value={kp.id}>{kp.name}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <span className="batch-type">{draft.type === 'choice' ? '选择题' : '填空/解答'}</span>
                    {draft.page ? <span className="file-draft-page">第 {draft.page} 页</span> : null}
                    {draft.errors.length === 0 && (
                      <span className="file-draft-ready"><CheckCircle2 size={13} /> 可导入</span>
                    )}
                    <button
                      type="button"
                      className="icon-btn subtle file-draft-remove"
                      aria-label="移除这道题"
                      onClick={() => removeDraft(draft.id)}
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="file-draft-body">
                    {draft.imageDataUrl && (
                      <button
                        type="button"
                        className="file-draft-thumb"
                        title="点击放大 / 收起原题图片"
                        onClick={() => setZoomId((prev) => (prev === draft.id ? null : draft.id))}
                      >
                        <img src={draft.imageDataUrl} alt="原题图片缩略图" />
                        <span>原图</span>
                      </button>
                    )}
                    <div className="file-draft-fields">
                      <label className="file-draft-label" htmlFor={`file-stem-${draft.id}`}>
                        题目内容 <span>识别结果，可直接修改</span>
                      </label>
                      <textarea
                        id={`file-stem-${draft.id}`}
                        className="textarea"
                        rows={rows}
                        value={draft.stem}
                        onChange={(event) => updateDraft(draft.id, { stem: event.target.value })}
                        placeholder="题目文字会显示在这里"
                      />
                      {dup && (
                        <div className="dup-chip">
                          <AlertTriangle size={13} />
                          <span>疑似重复（{Math.round(dup.similarity * 100)}%）· 已有「{truncate(dup.wrong.stem, 32)}」</span>
                        </div>
                      )}
                      {zoomed && draft.imageDataUrl && (
                        <div className="file-draft-zoom">
                          <img src={draft.imageDataUrl} alt="原题图片" />
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoomId(null)}>收起原图</button>
                        </div>
                      )}

                      {draft.type === 'choice' && (
                        <>
                          <div className="file-draft-options-preview">
                            {OPTION_LETTERS.map((letter, i) =>
                              draft.options[i]?.trim() ? (
                                <span key={letter}><b>{letter}.</b> {draft.options[i].trim()}</span>
                              ) : null,
                            )}
                          </div>
                          <details className="file-draft-options-edit">
                            <summary>修改选项</summary>
                            <div className="file-option-grid">
                              {OPTION_LETTERS.map((letter, i) => (
                                <div className="option-input-row" key={letter}>
                                  <span className="option-letter static">{letter}</span>
                                  <input
                                    className="input"
                                    value={draft.options[i] ?? ''}
                                    aria-label={`选项 ${letter}`}
                                    onChange={(event) => {
                                      const next = [...padOptions(draft.options)]
                                      next[i] = event.target.value
                                      updateDraft(draft.id, { options: next })
                                    }}
                                    placeholder={`选项 ${letter}`}
                                  />
                                </div>
                              ))}
                            </div>
                          </details>
                        </>
                      )}

                      <div className="file-draft-answers">
                        <div className="field">
                          <label className="file-draft-label" htmlFor={`file-student-${draft.id}`}>
                            孩子的答案 <span>没写可留空</span>
                          </label>
                          {draft.type === 'choice' ? (
                            <select
                              id={`file-student-${draft.id}`}
                              className="select"
                              aria-label="孩子的答案"
                              value={draft.studentAnswer}
                              onChange={(event) => updateDraft(draft.id, { studentAnswer: event.target.value })}
                            >
                              <option value="">未作答</option>
                              {OPTION_LETTERS.slice(0, optionSlots).map((letter) => (
                                <option key={letter} value={letter}>{letter}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              id={`file-student-${draft.id}`}
                              className="input"
                              aria-label="孩子的答案"
                              value={draft.studentAnswer}
                              onChange={(event) => updateDraft(draft.id, { studentAnswer: event.target.value })}
                              placeholder="留空按“未作答”处理"
                            />
                          )}
                        </div>
                        <div className="field">
                          <label className="file-draft-label" htmlFor={`file-correct-${draft.id}`}>
                            正确答案 <span className="file-required">必填</span>
                          </label>
                          {draft.type === 'choice' ? (
                            <select
                              id={`file-correct-${draft.id}`}
                              className="select"
                              aria-label="正确答案"
                              value={answerIsLetter ? draft.correctAnswer : ''}
                              onChange={(event) => updateDraft(draft.id, { correctAnswer: event.target.value })}
                            >
                              <option value="">请选择</option>
                              {OPTION_LETTERS.slice(0, optionSlots).map((letter) => (
                                <option key={letter} value={letter}>{letter}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              id={`file-correct-${draft.id}`}
                              className="input"
                              aria-label="正确答案"
                              value={draft.correctAnswer}
                              onChange={(event) => updateDraft(draft.id, { correctAnswer: event.target.value })}
                              placeholder="正确答案或关键步骤"
                            />
                          )}
                        </div>
                      </div>

                      {draft.analysis && (
                        <p className="file-draft-analysis"><b>解析：</b>{draft.analysis}</p>
                      )}

                      <div className="file-draft-tools">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleType(draft)}>
                          {draft.type === 'choice' ? '改为填空 / 解答题' : '改为选择题'}
                        </button>
                        {draft.errors.length > 0 && (
                          <div className="file-draft-errors">
                            {draft.errors.map((error) => (
                              <span key={error}><AlertCircle size={12} /> {error}</span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}

      {submitted && validDrafts.length === 0 && (
        <p className="field-error file-submit-tip">还没有可导入的错题：请补全每道题的正确答案（选择题还需要保留至少 A、B 两个选项）。</p>
      )}

      <div className="import-footer">
        <span className="file-footer-note">识别结果只在点击导入后保存到本机，导入前请核对题目和答案。</span>
        <button type="button" className="btn btn-ghost" onClick={onClose}>取消</button>
        <button type="button" className="btn btn-primary btn-lg" onClick={importAll} disabled={!validDrafts.length || busy}>
          <Upload size={17} /> {validDrafts.length ? `导入 ${validDrafts.length} 道错题` : '导入错题'}
        </button>
      </div>
    </div>
  )
}
