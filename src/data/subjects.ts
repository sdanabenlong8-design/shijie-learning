import type { ErrorReason, Stage, SubjectId, SubjectMeta, WrongStatus } from '../types'

export const SUBJECTS: Record<SubjectId, SubjectMeta> = {
  math: {
    id: 'math',
    name: '数学',
    shortName: '数',
    color: '#2f6b4f',
    soft: '#e3efe7',
    ink: '#1f4a36',
    tagline: '把每一步想清楚，计算自然稳',
  },
  chinese: {
    id: 'chinese',
    name: '语文',
    shortName: '语',
    color: '#c25c3b',
    soft: '#f8e6dc',
    ink: '#8d3d24',
    tagline: '读懂文字背后的意思，表达更有条理',
  },
  english: {
    id: 'english',
    name: '英语',
    shortName: '英',
    color: '#3d6f9e',
    soft: '#e3edf6',
    ink: '#2a5076',
    tagline: '抓标志、记搭配，把句子说准确',
  },
}

export const SUBJECT_ORDER: SubjectId[] = ['math', 'chinese', 'english']

export const SUBJECT_MODULES: Record<SubjectId, string[]> = {
  math: ['数与运算', '分数与小数', '图形与几何', '应用题'],
  chinese: ['字词基础', '句子与修辞', '阅读理解', '古诗文'],
  english: ['词汇与短语', '语法时态', '句型转换', '阅读与表达'],
}

export const STATUS_META: Record<
  WrongStatus,
  { label: string; tone: 'coral' | 'sun' | 'green'; description: string }
> = {
  pending: { label: '待复习', tone: 'coral', description: '还没有完成订正巩固' },
  reviewing: { label: '巩固中', tone: 'sun', description: '已经练过，需要再复习一轮' },
  mastered: { label: '已掌握', tone: 'green', description: '同类题已经能独立做对' },
}

export const ERROR_REASONS: ErrorReason[] = [
  '概念不清',
  '审题失误',
  '计算粗心',
  '方法不当',
  '记忆不牢',
  '表达不规范',
]

export const ERROR_REASON_ADVICE: Record<ErrorReason, string> = {
  概念不清: '先回到知识卡，把概念、公式用自己的话讲一遍，再做 2 道基础题。',
  审题失误: '读题时先圈出关键词和问题，用自己的话复述一遍题意，再动笔。',
  计算粗心: '每道题留出 30 秒检查，重点看进位、符号、小数点或拼写。',
  方法不当: '不要急着算，先说出“第一步求什么”，把数量关系画出来再列式。',
  记忆不牢: '把易错点做成小卡片，隔天回顾一次，比一次背很多更有效。',
  表达不规范: '按“观点＋文中依据＋结论”的格式完整作答，不省略关键步骤。',
}

export const ERROR_REASON_COLORS: Record<ErrorReason, string> = {
  概念不清: '#c25c3b',
  审题失误: '#d18a2f',
  计算粗心: '#3d6f9e',
  方法不当: '#7b5ea7',
  记忆不牢: '#2f6b4f',
  表达不规范: '#a05a6b',
}

export const GRADES = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '高一', '高二', '高三']

export const SENIOR_GRADES = ['高一', '高二', '高三']

export const STAGES: { id: Stage; label: string; grades: string[]; hint: string }[] = [
  { id: 'primary', label: '小学', grades: ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级'], hint: '小学高年级语数英基础' },
  { id: 'senior', label: '高中', grades: SENIOR_GRADES, hint: '江苏新高考 · 南京高中语数英' },
]

export function stageOfGrade(grade: string): Stage {
  return SENIOR_GRADES.includes(grade) ? 'senior' : 'primary'
}

export function gradesOfStage(stage: Stage): string[] {
  return STAGES.find((item) => item.id === stage)?.grades ?? STAGES[0].grades
}

export function normalizeProfileGrade(stage: Stage, grade: string): string {
  const list = gradesOfStage(stage)
  return list.includes(grade) ? grade : list[stage === 'senior' ? 0 : 4]
}

export function stageLabel(stage: Stage): string {
  return stage === 'senior' ? '高中' : '小学'
}

/** 所在地区与高考/教材信息（当前按江苏南京配置） */
export const REGION = {
  province: '江苏',
  city: '南京',
  label: '江苏 · 南京',
  examMode: '江苏新高考（3+1+2）',
  examPaper: '语文、数学、英语使用新课标 I 卷',
  seniorNote: '南京高中高一至高三适用；数学苏教版（2019）、语文统编版（2019）、英语译林版（2019）。',
}

export const SENIOR_TEXTBOOKS: Record<SubjectId, string> = {
  math: '苏教版（2019）',
  chinese: '统编版（2019）',
  english: '译林版（2019）',
}

/** 高中各学科的模块顺序（用于学情分析与专项突破排序） */
export const SENIOR_MODULES: Record<SubjectId, string[]> = {
  math: ['集合与逻辑', '函数与不等式', '三角与向量', '数列', '立体几何', '解析几何', '概率统计', '导数'],
  chinese: ['现代文阅读', '古诗文阅读', '语言文字运用', '写作'],
  english: ['动词与时态', '从句与非谓语', '阅读与七选五', '语法填空与写作'],
}

export function modulesOfStage(subject: SubjectId, stage: Stage): string[] {
  return stage === 'senior' ? SENIOR_MODULES[subject] : SUBJECT_MODULES[subject]
}
