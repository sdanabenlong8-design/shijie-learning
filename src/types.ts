export type SubjectId = 'math' | 'chinese' | 'english' | 'physics' | 'chemistry' | 'biology'

/** 学段：当前专注高中（保留字段兼容旧版备份） */
export type Stage = 'senior'

export type ErrorReason =
  | '概念不清'
  | '审题失误'
  | '计算粗心'
  | '方法不当'
  | '记忆不牢'
  | '表达不规范'

export const ERROR_REASONS: ErrorReason[] = [
  '概念不清',
  '审题失误',
  '计算粗心',
  '方法不当',
  '记忆不牢',
  '表达不规范',
]

export type QuestionType = 'choice' | 'fill' | 'solution'
export type WrongStatus = 'pending' | 'reviewing' | 'mastered'
export type Difficulty = 1 | 2 | 3
export type PracticeMode = 'review' | 'weakness' | 'similar' | 'lesson' | 'practice'
export type ViewId = 'dashboard' | 'wrongs' | 'insights' | 'lessons' | 'growth'
export type LessonTab = 'knowledge' | 'example' | 'practice'

export interface SubjectMeta {
  id: SubjectId
  name: string
  shortName: string
  color: string
  soft: string
  ink: string
  tagline: string
}

export interface KnowledgeStep {
  title: string
  detail: string
}

export interface KnowledgePoint {
  id: string
  subject: SubjectId
  stage?: Stage
  module: string
  name: string
  summary: string
  keywords: string[]
  knowledge: {
    core: string[]
    method: KnowledgeStep[]
    pitfalls: string[]
    tip: string
  }
  example: {
    stem: string
    steps: { title: string; content: string }[]
    answer: string
  }
}

export interface SolutionStep {
  title: string
  content: string
}

export interface PracticeQuestion {
  id: string
  kpId: string
  subject: SubjectId
  type: 'choice' | 'fill'
  stem: string
  options?: string[]
  answer: string
  accepted?: string[]
  hints: string[]
  steps: SolutionStep[]
  explanation: string
  errorType: ErrorReason
  difficulty: Difficulty
  passage?: string
  inputHint?: string
  unit?: string
  numeric?: boolean
  source: 'bank' | 'generated'
  originWrongId?: string
}

export type QuestionDraft = Omit<PracticeQuestion, 'id' | 'kpId' | 'subject' | 'source'>

export interface KpBundle {
  kp: KnowledgePoint
  bank: QuestionDraft[]
}

export interface WrongQuestion {
  id: string
  subject: SubjectId
  kpId: string
  stem: string
  type: QuestionType
  options?: string[]
  passage?: string
  studentAnswer: string
  correctAnswer: string
  analysis?: string
  /** 孩子自己的反思笔记（如“下次先画线段图再列式”） */
  reflection?: string
  /** 自定义标签（如“期中”“一模”“压轴题”） */
  tags?: string[]
  errorReasons: ErrorReason[]
  difficulty: Difficulty
  status: WrongStatus
  source?: string
  imageDataUrl?: string
  createdAt: number
  updatedAt: number
  reviewCount: number
  lastReviewedAt?: number
  nextReviewAt?: number
}

export interface Attempt {
  id: string
  kpId: string
  subject: SubjectId
  questionId: string
  stem: string
  given: string
  correct: boolean
  firstTry: boolean
  hintUsed: boolean
  skipped: boolean
  durationSec: number
  mode: PracticeMode
  timestamp: number
}

export interface SessionSummary {
  id: string
  subject: SubjectId | 'mixed'
  kpId: string
  title: string
  mode: PracticeMode
  total: number
  correct: number
  firstTryCorrect: number
  durationSec: number
  createdAt: number
}

export interface Profile {
  childName: string
  grade: string
  stage?: Stage
}

export interface AppState {
  version: number
  profile: Profile
  wrongs: WrongQuestion[]
  attempts: Attempt[]
  sessions: SessionSummary[]
  seededAt?: number
}

/** 导出/导入的备份文件结构 */
export interface BackupFile {
  app: 'shijie-learning'
  version: number
  exportedAt: string
  data: AppState
}

export interface PracticeConfig {
  mode: PracticeMode
  title: string
  subject: SubjectId | 'mixed'
  kpId: string
  sourceWrongId?: string
  count: number
  questions?: PracticeQuestion[]
  /** Used by the review mode to map each question back to its original wrong question. */
  reviewWrongIds?: string[]
  /** 错题重练：记录参与重练的错题 id，便于「再来一组」时按同一批错题重新出题 */
  retryWrongIds?: string[]
  /** 限时小测 / 自主组卷：倒计时上限（秒）；不设则为自由计时 */
  timeLimitSec?: number
  /** 自主组卷：记录组卷条件，便于「再来一组」按相同规格重新抽题 */
  quizSpec?: {
    subject: 'all' | SubjectId
    count: number
    difficulty: 0 | Difficulty
    timeLimitMin: number
  }
}

export interface PracticeResultItem {
  question: PracticeQuestion
  finalCorrect: boolean
  firstTryCorrect: boolean
  skipped: boolean
  given: string
  attempts: number
  hintUsed: boolean
}
