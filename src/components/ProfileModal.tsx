import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { AlertTriangle, Database, Download, MapPin, RotateCcw, Save, ShieldCheck, Trash2, Upload, UserRound } from 'lucide-react'
import type { AppState } from '../types'
import { REGION, SENIOR_GRADES } from '../data/subjects'
import { getStageKpCount } from '../data/curriculum'
import { formatDate } from '../lib/utils'
import { useApp } from '../state/AppContext'
import { Modal } from './ui'

const BACKUP_AT_KEY = 'shijie-last-backup-at'

interface PendingImport {
  payload: unknown
  summary: string
}

export default function ProfileModal({ onClose }: { onClose: () => void }) {
  const { data, updateProfile, resetSeed, clearAll, exportBackup, importBackup, notify } = useApp()
  const [childName, setChildName] = useState(data.profile.childName)
  const [grade, setGrade] = useState(data.profile.grade)
  const [error, setError] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [backupError, setBackupError] = useState('')
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null)
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() => {
    try {
      const raw = window.localStorage.getItem(BACKUP_AT_KEY)
      return raw ? Number(raw) || null : null
    } catch {
      return null
    }
  })
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const save = () => {
    const name = childName.trim()
    if (!name) {
      setError('请填写孩子的称呼，比如“小树”。')
      return
    }
    if (name.length > 12) {
      setError('称呼最多 12 个字。')
      return
    }
    updateProfile({ childName: name, grade, stage: 'senior' })
    notify('孩子档案已更新。', 'success')
    onClose()
  }

  const gradeOptions = SENIOR_GRADES

  const handleExport = async () => {
    setBackupError('')
    setExporting(true)
    try {
      const backup = await exportBackup()
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const now = new Date()
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
      link.href = url
      link.download = `拾阶错题本备份-${stamp}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      try {
        window.localStorage.setItem(BACKUP_AT_KEY, String(Date.now()))
      } catch {
        // 忽略存储失败
      }
      setLastBackupAt(Date.now())
      notify(`已导出备份文件（${backup.data.wrongs.length} 道错题）。`, 'success')
    } catch (err) {
      setBackupError(`导出失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setExporting(false)
    }
  }

  const handleFilePick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBackupError('')
    setPendingImport(null)
    try {
      const text = await file.text()
      const parsed: unknown = JSON.parse(text)
      const raw = (
        parsed && typeof parsed === 'object' && 'data' in (parsed as Record<string, unknown>)
          ? (parsed as { data?: unknown }).data
          : parsed
      ) as Partial<AppState> | undefined
      if (!raw || !Array.isArray(raw.wrongs) || !Array.isArray(raw.attempts) || !Array.isArray(raw.sessions)) {
        setBackupError('这个文件不是有效的拾阶错题本备份。')
        return
      }
      const imageCount = raw.wrongs.filter(
        (wrong) => wrong && typeof wrong === 'object' && Boolean((wrong as { imageDataUrl?: string }).imageDataUrl),
      ).length
      setPendingImport({
        payload: parsed,
        summary: `${raw.wrongs.length} 道错题（含 ${imageCount} 张题图）、${raw.attempts.length} 条练习记录、${raw.sessions.length} 次练习`,
      })
    } catch {
      setBackupError('无法读取这个文件，请确认它是有效的 JSON 备份。')
    }
  }

  const confirmImport = async () => {
    if (!pendingImport) return
    setImporting(true)
    setBackupError('')
    try {
      const result = await importBackup(pendingImport.payload)
      setPendingImport(null)
      if (!result.ok) {
        setBackupError(result.message)
        return
      }
      notify(result.message, 'success')
      onClose()
    } catch (err) {
      setBackupError(`导入失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setImporting(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="孩子档案与数据"
      subtitle="档案只用于页面上的称呼和年级展示，所有数据都保存在本机浏览器。"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>关闭</button>
          <button type="button" className="btn btn-primary" onClick={save}><Save size={16} /> 保存档案</button>
        </>
      }
    >
      <div className="profile-form">
        <div className="form-row two">
          <div className="field">
            <label className="label" htmlFor="profile-name"><UserRound size={14} /> 孩子的称呼</label>
            <input
              id="profile-name"
              className="input"
              value={childName}
              maxLength={12}
              onChange={(event) => { setChildName(event.target.value); setError('') }}
              placeholder="如：小树"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="profile-grade">年级</label>
            <select id="profile-grade" className="select" value={grade} onChange={(event) => setGrade(event.target.value)}>
              {gradeOptions.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>
        </div>
        {error && <p className="field-error">{error}</p>}

        <div className="region-card">
          <MapPin size={18} />
          <div>
            <strong>{REGION.label} · 高中</strong>
            <p>{REGION.examMode}，{REGION.examPaper}。</p>
            <p>{REGION.seniorNote}</p>
          </div>
        </div>

        <div className="info-banner">
          <ShieldCheck size={20} />
          <div>
            <strong>本地离线版 · 数据只在这台设备</strong>
            <p>错题、练习记录和成长记录保存在当前浏览器里，不会上传服务器。清除浏览器缓存或换一台设备，数据不会跟着走，建议用下方「导出备份」留一份。</p>
            <p>
              学情分析、同类题、批改和思路引导由内置题库与规则引擎完成，不调用大模型；当前内置高中数学、语文、英语、物理、化学、生物六科共 {getStageKpCount('senior')} 个核心考点（江苏南京）。
            </p>
          </div>
        </div>

        <div className="backup-zone">
          <div className="danger-title"><Download size={16} /> 备份与迁移</div>

          <div className="danger-row">
            <div>
              <strong>导出备份</strong>
              <p>把全部错题（含题图）、练习记录和成长记录导出为一个 JSON 文件，方便换设备或留档保存。</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExport} disabled={exporting}>
              <Download size={15} /> {exporting ? '导出中…' : '导出备份'}
            </button>
          </div>

          <div className="danger-row">
            <div>
              <strong>从备份恢复</strong>
              <p>选择之前导出的备份文件，恢复后会覆盖当前全部数据。</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
            >
              <Upload size={15} /> 导入备份
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleFilePick}
            />
          </div>

          {backupError && <p className="danger-warn"><AlertTriangle size={14} /> {backupError}</p>}
          <p className="backup-tip">
            {lastBackupAt ? `上次导出：${formatDate(lastBackupAt)}` : '还没有导出过备份'} · 换设备迁移：旧设备「导出备份」→ 把 JSON 文件发到新设备 → 新设备「导入备份」。
          </p>
          {pendingImport && (
            <div className="backup-confirm">
              <p>备份文件包含 {pendingImport.summary}。恢复后将覆盖当前全部数据，确认导入吗？</p>
              <div className="danger-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPendingImport(null)}>取消</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={confirmImport} disabled={importing}>
                  {importing ? '恢复中…' : '确认恢复'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="danger-zone">
          <div className="danger-title"><Database size={16} /> 数据管理</div>

          <div className="danger-row">
            <div>
              <strong>恢复为示例学习档案</strong>
              <p>用内置的“小树 · 高一”六科示例错题、练习记录和成长记录覆盖当前全部数据，方便重新体验完整流程。</p>
            </div>
            {confirmReset ? (
              <div className="danger-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmReset(false)}>取消</button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    resetSeed()
                    onClose()
                  }}
                >
                  确认覆盖
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setConfirmReset(true); setConfirmClear(false) }}>
                <RotateCcw size={15} /> 恢复示例
              </button>
            )}
          </div>

          <div className="danger-row">
            <div>
              <strong>清空全部学习数据</strong>
              <p>删除全部错题、练习记录、成长记录和徽章，只保留孩子称呼和年级。此操作无法撤销。</p>
            </div>
            {confirmClear ? (
              <div className="danger-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>取消</button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    clearAll()
                    onClose()
                  }}
                >
                  <Trash2 size={14} /> 确认清空
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={() => { setConfirmClear(true); setConfirmReset(false) }}>
                <Trash2 size={15} /> 清空数据
              </button>
            )}
          </div>
          {(confirmReset || confirmClear) && (
            <p className="danger-warn"><AlertTriangle size={14} /> 请再次确认：覆盖或清空后无法恢复。</p>
          )}
        </div>
      </div>
    </Modal>
  )
}
