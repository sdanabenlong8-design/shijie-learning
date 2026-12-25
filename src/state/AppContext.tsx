import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { AppState, Attempt, BackupFile, Profile, SessionSummary, Stage, WrongQuestion } from '../types'
import { createSeedState } from '../lib/seed'
import { scopeDataByStage } from '../lib/analytics'
import { normalizeProfileGrade } from '../data/subjects'
import { KP_MAP } from '../data/curriculum'
import { clearImages, getAllImages, removeImages, saveImage } from '../lib/imageStore'
import { getSwUpdateState, subscribeSwUpdate } from '../lib/swUpdate'
import { dayOffset, uid } from '../lib/utils'

const STORAGE_KEY = 'shijie-learning-state-v1'

export type ToastTone = 'success' | 'info' | 'warn' | 'error'

export interface ToastMessage {
  id: string
  message: string
  tone: ToastTone
}

export type NewWrongInput = Pick<
  WrongQuestion,
  'subject' | 'kpId' | 'stem' | 'studentAnswer' | 'correctAnswer' | 'errorReasons' | 'difficulty' | 'type'
> &
  Partial<Pick<WrongQuestion, 'options' | 'passage' | 'analysis' | 'reflection' | 'tags' | 'source' | 'imageDataUrl'>>

interface AppContextValue {
  /** 当前高中六科学习数据 */
  data: AppState
  /** 当前学段（固定为高中） */
  stage: Stage
  addWrongs: (inputs: NewWrongInput[]) => WrongQuestion[]
  updateWrong: (id: string, patch: Partial<WrongQuestion>) => void
  updateWrongsBatch: (ids: string[], patch: Partial<WrongQuestion>) => void
  deleteWrong: (id: string) => void
  deleteWrongsBatch: (ids: string[]) => void
  recordAttempt: (attempt: Omit<Attempt, 'id'>) => void
  completeSession: (
    session: Omit<SessionSummary, 'id'>,
    wrongUpdates?: { id: string; patch: Partial<WrongQuestion> }[],
  ) => void
  updateProfile: (profile: Profile) => void
  resetSeed: () => void
  clearAll: () => void
  /** 导出全部学习数据（含错题图片） */
  exportBackup: () => Promise<BackupFile>
  /** 从备份文件恢复，覆盖当前全部数据 */
  importBackup: (payload: unknown) => Promise<{ ok: boolean; message: string }>
  toast: ToastMessage | null
  notify: (message: string, tone?: ToastTone) => void
  dismissToast: () => void
  /** Service Worker 新版本是否已就绪 */
  update: { needRefresh: boolean }
  /** 让等待中的新版本立即接管（之后调用方刷新页面） */
  applyUpdate: () => void
}

const AppContext = createContext<AppContextValue | null>(null)

function normalizeProfile(profile?: Partial<Profile>): Profile {
  const childName = (profile?.childName ?? '').trim() || '小树'
  const grade = normalizeProfileGrade('senior', profile?.grade ?? '')
  return { childName, grade, stage: 'senior' }
}

/** 过滤已移除的小学考点数据，保留所有有效高中六科记录 */
function migrateToSenior(parsed: {
  profile?: Partial<Profile>
  wrongs: WrongQuestion[]
  attempts: Attempt[]
  sessions: SessionSummary[]
  seededAt?: number
}): AppState {
  const wrongs = parsed.wrongs.filter((w) => w && Boolean(KP_MAP[w.kpId]))
  const attempts = parsed.attempts.filter((a) => a && Boolean(KP_MAP[a.kpId]))
  const sessions = parsed.sessions.filter((s) => s && (s.kpId === 'mixed' || Boolean(KP_MAP[s.kpId])))
  const hadLegacy =
    wrongs.length !== parsed.wrongs.length ||
    attempts.length !== parsed.attempts.length ||
    sessions.length !== parsed.sessions.length
  const profile = normalizeProfile(parsed.profile)
  // 若旧存档里全是已移除的小学示例数据，平滑切到高中六科示例并保留昵称
  if (hadLegacy && !wrongs.length && !attempts.length && parsed.wrongs.length > 0) {
    const seed = createSeedState()
    return { ...seed, profile }
  }
  return {
    version: 1,
    profile,
    wrongs,
    attempts,
    sessions,
    seededAt: parsed.seededAt,
  }
}

/** 写入 localStorage 前把图片剥离出去（图片单独存 IndexedDB） */
function stripImages(data: AppState): AppState {
  let hasImage = false
  const wrongs = data.wrongs.map((wrong) => {
    if (!wrong.imageDataUrl) return wrong
    hasImage = true
    const rest = { ...wrong }
    delete rest.imageDataUrl
    return rest
  })
  return hasImage ? { ...data, wrongs } : data
}

function loadInitialState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return createSeedState()
    const parsed = JSON.parse(raw) as Partial<AppState>
    if (!parsed || !Array.isArray(parsed.wrongs) || !Array.isArray(parsed.attempts) || !Array.isArray(parsed.sessions)) {
      return createSeedState()
    }
    return migrateToSenior({
      profile: parsed.profile,
      wrongs: parsed.wrongs,
      attempts: parsed.attempts,
      sessions: parsed.sessions,
      seededAt: parsed.seededAt,
    })
  } catch {
    return createSeedState()
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [fullData, setData] = useState<AppState>(loadInitialState)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const stage: Stage = 'senior'
  const data = useMemo(() => scopeDataByStage(fullData, stage), [fullData, stage])
  const storageWarned = useRef(false)
  const savedImages = useRef<Map<string, string>>(new Map())

  useEffect(() => {
    let cancelled = false
    getAllImages()
      .then((images) => {
        if (cancelled) return
        if (!Object.keys(images).length) return
        setData((prev) => {
          let changed = false
          const wrongs = prev.wrongs.map((wrong) => {
            if (!wrong.imageDataUrl && images[wrong.id]) {
              changed = true
              return { ...wrong, imageDataUrl: images[wrong.id] }
            }
            return wrong
          })
          return changed ? { ...prev, wrongs } : prev
        })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stripImages(fullData)))
    } catch {
      if (!storageWarned.current) {
        storageWarned.current = true
        setToast({
          id: uid('toast'),
          message: '本地存储空间不足，请删除部分带图片的错题后再试。',
          tone: 'warn',
        })
      }
    }

    const saved = savedImages.current
    const present = new Set<string>()
    for (const wrong of fullData.wrongs) {
      if (!wrong.imageDataUrl) continue
      present.add(wrong.id)
      if (saved.get(wrong.id) !== wrong.imageDataUrl) {
        saved.set(wrong.id, wrong.imageDataUrl)
        void saveImage(wrong.id, wrong.imageDataUrl).catch(() => {
          if (!storageWarned.current) {
            storageWarned.current = true
            setToast({
              id: uid('toast'),
              message: '错题图片保存失败，请检查浏览器存储空间是否充足。',
              tone: 'warn',
            })
          }
        })
      }
    }
    const removed: string[] = []
    for (const id of Array.from(saved.keys())) {
      if (!present.has(id)) {
        saved.delete(id)
        removed.push(id)
      }
    }
    if (removed.length) void removeImages(removed).catch(() => {})
  }, [fullData])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  const notify = useCallback((message: string, tone: ToastTone = 'success') => {
    setToast({ id: uid('toast'), message, tone })
  }, [])

  const dismissToast = useCallback(() => setToast(null), [])

  const [needRefresh, setNeedRefresh] = useState(false)
  useEffect(() => subscribeSwUpdate(setNeedRefresh), [])
  const update = useMemo(() => getSwUpdateState(), [needRefresh])
  const applyUpdate = useCallback(() => {
    const reg = navigator.serviceWorker?.getRegistration()
    if (!reg) return
    reg
      .then((registration) => {
        registration?.waiting?.postMessage({ type: 'SKIP_WAITING' })
      })
      .catch(() => {})
  }, [])

  const addWrongs = useCallback((inputs: NewWrongInput[]): WrongQuestion[] => {
    const now = Date.now()
    const created: WrongQuestion[] = inputs.map((input) => ({
      ...input,
      id: uid('wrong'),
      status: 'pending',
      reviewCount: 0,
      createdAt: now,
      updatedAt: now,
      nextReviewAt: dayOffset(1, 9),
      source: input.source || '手动录入',
    }))
    setData((prev) => ({ ...prev, wrongs: [...created, ...prev.wrongs] }))
    return created
  }, [])

  const updateWrong = useCallback((id: string, patch: Partial<WrongQuestion>) => {
    setData((prev) => ({
      ...prev,
      wrongs: prev.wrongs.map((wrong) =>
        wrong.id === id ? { ...wrong, ...patch, id: wrong.id, updatedAt: Date.now() } : wrong,
      ),
    }))
  }, [])

  const updateWrongsBatch = useCallback((ids: string[], patch: Partial<WrongQuestion>) => {
    if (!ids.length) return
    const idSet = new Set(ids)
    const now = Date.now()
    setData((prev) => ({
      ...prev,
      wrongs: prev.wrongs.map((wrong) =>
        idSet.has(wrong.id) ? { ...wrong, ...patch, id: wrong.id, updatedAt: now } : wrong,
      ),
    }))
  }, [])

  const deleteWrong = useCallback((id: string) => {
    setData((prev) => ({ ...prev, wrongs: prev.wrongs.filter((wrong) => wrong.id !== id) }))
  }, [])

  const deleteWrongsBatch = useCallback((ids: string[]) => {
    if (!ids.length) return
    const idSet = new Set(ids)
    setData((prev) => ({ ...prev, wrongs: prev.wrongs.filter((wrong) => !idSet.has(wrong.id)) }))
  }, [])

  const recordAttempt = useCallback((attempt: Omit<Attempt, 'id'>) => {
    setData((prev) => ({ ...prev, attempts: [...prev.attempts, { ...attempt, id: uid('attempt') }] }))
  }, [])

  const completeSession = useCallback(
    (session: Omit<SessionSummary, 'id'>, wrongUpdates: { id: string; patch: Partial<WrongQuestion> }[] = []) => {
      const now = Date.now()
      setData((prev) => {
        const updateMap = new Map(wrongUpdates.map((item) => [item.id, item.patch]))
        return {
          ...prev,
          wrongs: prev.wrongs.map((wrong) => {
            const patch = updateMap.get(wrong.id)
            return patch ? { ...wrong, ...patch, updatedAt: now } : wrong
          }),
          sessions: [...prev.sessions, { ...session, id: uid('session') }],
        }
      })
    },
    [],
  )

  const updateProfile = useCallback((profile: Profile) => {
    setData((prev) => ({ ...prev, profile: normalizeProfile(profile) }))
  }, [])

  const resetSeed = useCallback(() => {
    setData(createSeedState())
    setToast({ id: uid('toast'), message: '已恢复为“小树 · 高一”六科示例学习档案。', tone: 'info' })
  }, [])

  const clearAll = useCallback(() => {
    setData((prev) => ({
      ...prev,
      wrongs: [],
      attempts: [],
      sessions: [],
    }))
    setToast({ id: uid('toast'), message: '已清空学习数据，可以从第一道错题开始。', tone: 'info' })
  }, [])

  const exportBackup = useCallback(async (): Promise<BackupFile> => {
    const images = await getAllImages().catch(() => ({}) as Record<string, string>)
    const wrongs = fullData.wrongs.map((wrong) => {
      if (wrong.imageDataUrl) return wrong
      const image = images[wrong.id]
      return image ? { ...wrong, imageDataUrl: image } : wrong
    })
    return {
      app: 'shijie-learning',
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { ...fullData, wrongs },
    }
  }, [fullData])

  const importBackup = useCallback(async (payload: unknown): Promise<{ ok: boolean; message: string }> => {
    const candidate = (
      payload && typeof payload === 'object' && 'data' in (payload as Record<string, unknown>)
        ? (payload as { data?: unknown }).data
        : payload
    ) as Partial<AppState> | undefined
    if (
      !candidate ||
      !Array.isArray(candidate.wrongs) ||
      !Array.isArray(candidate.attempts) ||
      !Array.isArray(candidate.sessions)
    ) {
      return { ok: false, message: '备份文件格式不正确，无法导入。' }
    }
    const next = migrateToSenior({
      profile: candidate.profile,
      wrongs: candidate.wrongs,
      attempts: candidate.attempts,
      sessions: candidate.sessions,
      seededAt: candidate.seededAt,
    })
    const entries = next.wrongs.filter((wrong) => wrong.imageDataUrl)
    try {
      await clearImages()
      for (const wrong of entries) await saveImage(wrong.id, wrong.imageDataUrl as string)
      savedImages.current = new Map(entries.map((wrong) => [wrong.id, wrong.imageDataUrl as string]))
    } catch {
      // 图片写入失败不阻断文字数据恢复
    }
    storageWarned.current = false
    setData(next)
    return {
      ok: true,
      message: `已从备份恢复 ${next.wrongs.length} 道错题、${next.attempts.length} 条练习记录和 ${next.sessions.length} 次练习。`,
    }
  }, [])

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      stage,
      addWrongs,
      updateWrong,
      updateWrongsBatch,
      deleteWrong,
      deleteWrongsBatch,
      recordAttempt,
      completeSession,
      updateProfile,
      resetSeed,
      clearAll,
      exportBackup,
      importBackup,
      toast,
      notify,
      dismissToast,
      update,
      applyUpdate,
    }),
    [
      data,
      stage,
      addWrongs,
      updateWrong,
      updateWrongsBatch,
      deleteWrong,
      deleteWrongsBatch,
      recordAttempt,
      completeSession,
      updateProfile,
      resetSeed,
      clearAll,
      exportBackup,
      importBackup,
      toast,
      notify,
      dismissToast,
      update,
      applyUpdate,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
