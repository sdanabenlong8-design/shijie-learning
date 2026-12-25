import type { ErrorReason, Stage, SubjectId, SubjectMeta, WrongStatus } from '../types'

export const SUBJECTS: Record<SubjectId, SubjectMeta> = {
  math: {
    id: 'math',
    name: '数学',
    shortName: '数',
    color: '#2f6b4f',
    soft: '#e3efe7',
    ink: '#1f4a36',
    tagline: '把每一步推导想清楚，压轴也能拆解',
  },
  chinese: {
    id: 'chinese',
    name: '语文',
    shortName: '语',
    color: '#c25c3b',
    soft: '#f8e6dc',
    ink: '#8d3d24',
    tagline: '读懂文本逻辑与语境，表达更有条理',
  },
  english: {
    id: 'english',
    name: '英语',
    shortName: '英',
    color: '#3d6f9e',
    soft: '#e3edf6',
    ink: '#2a5076',
    tagline: '抓结构、记搭配，把长难句读透写准',
  },
  physics: {
    id: 'physics',
    name: '物理',
    shortName: '物',
    color: '#6f4e9c',
    soft: '#ede6f7',
    ink: '#4d3273',
    tagline: '画受力、析过程，用定律把现象讲透',
  },
  chemistry: {
    id: 'chemistry',
    name: '化学',
    shortName: '化',
    color: '#b86f1e',
    soft: '#faeedb',
    ink: '#7d4910',
    tagline: '配方程、看守恒，用微观解释宏观变化',
  },
  biology: {
    id: 'biology',
    name: '生物',
    shortName: '生',
    color: '#2d8a68',
    soft: '#e1f4ec',
    ink: '#1b5e46',
    tagline: '抓结构、理代谢，用因果串起生命规律',
  },
}

export const SUBJECT_ORDER: SubjectId[] = ['math', 'chinese', 'english', 'physics', 'chemistry', 'biology']

/** 高中各学科的模块顺序（用于学情分析与专项突破排序） */
export const SENIOR_MODULES: Record<SubjectId, string[]> = {
  math: ['集合与逻辑', '函数与不等式', '三角与向量', '数列', '立体几何', '解析几何', '概率统计', '导数'],
  chinese: ['现代文阅读', '古诗文阅读', '语言文字运用', '写作'],
  english: ['动词与时态', '从句与非谓语', '阅读与七选五', '语法填空与写作'],
  physics: ['运动与力学', '曲线与天体', '功、能与动量', '静电场与电路', '磁场与电磁感应', '热光原与实验'],
  chemistry: ['物质与计量', '结构与元素', '化学反应原理', '电化学与有机'],
  biology: ['细胞与分子', '细胞代谢', '遗传与进化', '稳态与生态'],
}

export const SUBJECT_MODULES: Record<SubjectId, string[]> = SENIOR_MODULES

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
  概念不清: '先回到知识卡，把概念、公式和适用条件用自己的话讲一遍，再做 2 道基础题。',
  审题失误: '读题时先圈出已知条件、隐含条件和所求量，把过程画出来再列式。',
  计算粗心: '每道题留出 30 秒复核，重点检查正负号、单位换算、移项和边界端点。',
  方法不当: '不要急着套公式，先判断属于哪类模型、选用哪条规律，再分步求解。',
  记忆不牢: '把易错定理、公式、实词或固定搭配做成小卡片，隔天回顾一次更牢固。',
  表达不规范: '按“规律依据＋关键步骤＋结果（带单位）”的格式规范作答，不跳步。',
}

export const ERROR_REASON_COLORS: Record<ErrorReason, string> = {
  概念不清: '#c25c3b',
  审题失误: '#d18a2f',
  计算粗心: '#3d6f9e',
  方法不当: '#7b5ea7',
  记忆不牢: '#2f6b4f',
  表达不规范: '#a05a6b',
}

export const SENIOR_GRADES = ['高一', '高二', '高三']
export const GRADES = SENIOR_GRADES

export function normalizeProfileGrade(_stage: Stage, grade: string): string {
  return SENIOR_GRADES.includes(grade) ? grade : SENIOR_GRADES[0]
}

export function stageLabel(_stage?: Stage): string {
  return '高中'
}

/** 所在地区与高考/教材信息（当前按江苏南京配置） */
export const REGION = {
  province: '江苏',
  city: '南京',
  label: '江苏 · 南京',
  examMode: '江苏新高考（3+1+2）物化生',
  examPaper: '语数英使用新课标 I 卷，物化生由江苏省自主命题',
  seniorNote:
    '南京高中高一至高三（物化生组合）适用；数学/化学苏教版（2019）、语文统编版（2019）、英语译林版（2019）、物理/生物人教版（2019）。',
}

export const SENIOR_TEXTBOOKS: Record<SubjectId, string> = {
  math: '苏教版（2019）',
  chinese: '统编版（2019）',
  english: '译林版（2019）',
  physics: '人教版（2019）',
  chemistry: '苏教版（2019）',
  biology: '人教版（2019）',
}

export function modulesOfStage(subject: SubjectId, _stage?: Stage): string[] {
  return SENIOR_MODULES[subject]
}
