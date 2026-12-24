import type { Difficulty, ErrorReason, QuestionType, Stage, SubjectId } from '../types'
import { ERROR_REASONS } from '../types'
import { getSubjectKpsInOrder, KNOWLEDGE_POINTS } from '../data/curriculum'
import { SUBJECTS } from '../data/subjects'
import { normalizeAnswer, uid } from './utils'

export function detectSubject(text: string): SubjectId {
  const zh = (text.match(/[\u4e00-\u9fa5]/g) || []).length
  const en = (text.match(/[A-Za-z]{2,}/g) || []).length
  const mathSignals = (
    text.match(
      /[×÷＋+－=＝<>]|计算|简便|面积|体积|表面积|分数|小数|百分数|方程|多少|千米|厘米|分米|平方米|平方厘米|立方|页|小时|分钟|还剩|原价|折/g,
    ) || []
  ).length
  // 中文题干里出现较多数学符号（如“已知集合 A＝{x|x＞1}，则 A∩B＝”），优先判为数学
  if (zh >= 2 && mathSignals >= 2) return 'math'
  if (en >= 3 && zh <= 12) return 'english'
  if (en >= 2 && zh === 0) return 'english'
  if (mathSignals >= 2 && /[0-9]/.test(text)) return 'math'
  if (/[0-9]/.test(text) && /[×÷=＝/]/.test(text)) return 'math'
  if (/(yesterday|last weekend|last night|two days ago|every day|does|did|was|were)/i.test(text) && en >= 1) return 'english'
  return 'chinese'
}

export function suggestKp(subject: SubjectId, rawText: string, stage: Stage = 'primary'): string {
  const text = rawText.toLowerCase()
  const kps = getSubjectKpsInOrder(subject, stage)
  const has = (pattern: RegExp) => pattern.test(text)

  if (stage === 'senior') {
    if (subject === 'math') {
      if (has(/集合|交集|并集|补集|子集|充分|必要条件|充要|命题|量词|全称|存在量词/)) return 'smath-set'
      if (has(/基本不等式|不等式|恒成立|解集|最大值|最小值|当且仅当/)) return 'smath-ineq'
      if (has(/导数|切线|极值|极大值|极小值|单调区间|f′|f'|递增区间|递减区间/)) return 'smath-deriv'
      if (has(/定义域|值域|奇函数|偶函数|奇偶|单调递增|单调递减|指数函数|对数|log|lg\b|ln\b|幂函数|分段函数|f\(/)) return 'smath-func'
      if (has(/sin|cos|tan|正弦|余弦|正切|三角|象限|诱导公式|周期|弧度|△|余弦定理|正弦定理|解三角形/)) return 'smath-trig'
      if (has(/向量|复数|共轭|虚数|虚部|实部|数量积|垂直|平行|\|z\||模/)) return 'smath-vector'
      if (has(/数列|等差|等比|公差|公比|通项|前.*项和|中项/)) return 'smath-seq'
      if (has(/圆柱|圆锥|球面|球|棱柱|棱锥|棱台|体积|表面积|侧面积|平面|线面|面面|异面/)) return 'smath-solid'
      if (has(/椭圆|双曲线|抛物线|离心率|焦点|准线|渐近线|圆心|半径|直线.*圆|弦长|距离/)) return 'smath-conic'
      if (has(/概率|排列|组合|二项式|展开式|系数|期望|方差|分布列|随机变量|基本事件/)) return 'smath-prob'
      // 关键词没有命中时，按高中考点关键词打分，兜底到函数板块（不能落到小学考点）
      let bestSenior = 'smath-func'
      let bestSeniorScore = 0
      for (const kp of kps) {
        let score = 0
        for (const keyword of kp.keywords) {
          if (text.includes(keyword.toLowerCase())) score += keyword.length >= 3 ? 3 : 2
        }
        if (score > bestSeniorScore) {
          bestSeniorScore = score
          bestSenior = kp.id
        }
      }
      return bestSenior
    }
    if (subject === 'chinese') {
      if (has(/信息类|论述类|论证|论点|论据|材料.*理解|概括|筛选|整合/)) return 'schn-info'
      if (has(/小说|散文|人物形象|情节|环境描写|线索|伏笔|照应|赏析.*句|标题.*作用/)) return 'schn-lit'
      if (has(/文言|实词|虚词|断句|翻译|句式|加点词|之乎者也|师说|劝学|赤壁赋/)) return 'schn-classic'
      if (has(/诗歌|古诗|宋词|元曲|意象|意境|炼字|颔联|颈联|表达技巧|抒情/)) return 'schn-poem'
      if (has(/默写|名句|名篇|补写出|空缺部分|情境默写/)) return 'schn-dictation'
      if (has(/成语|病句|语病|补写|语句衔接|修辞|得体|压缩语段|仿写/)) return 'schn-lang'
      if (has(/作文|立意|议论文|写作|材料作文|任务驱动/)) return 'schn-writing'
      return rawText.length > 80 ? 'schn-info' : 'schn-lang'
    }
    if (subject === 'english') {
      if (has(/定语从句|关系词|关系代词|关系副词|先行词|whose|非限制性/)) return 'seng-clause'
      if (has(/名词性从句|主语从句|宾语从句|表语从句|同位语从句|whether|连接词/)) return 'seng-nounclause'
      if (has(/非谓语|分词|动名词|不定式|doing|done|过去分词|现在分词|独立主格/)) return 'seng-nonfinite'
      if (has(/时态|完成时|进行时|被动语态|语态|has been|have been|had been/)) return 'seng-tense'
      if (has(/情态动词|虚拟语气|wish|would have|should have|must have|if i were/)) return 'seng-modal'
      if (has(/七选五|阅读理解|main idea|according to|passage|infer|probably means|title/)) return 'seng-reading'
      if (has(/语法填空|词性转换|适当形式|\([a-z]+\)|固定搭配|填入/)) return 'seng-grammarfill'
      if (has(/建议信|邀请信|感谢信|道歉信|申请信|写作|作文|letter|li hua/)) return 'seng-writing'
      return /\([a-z]+\)|_{2,}/.test(text) ? 'seng-grammarfill' : 'seng-reading'
    }
  }

  if (subject === 'math') {
    if (has(/长方体|正方体|体积|表面积|棱长|无盖|鱼缸|硬纸板|立方厘米|立方分米|框架/)) return 'math-solid'
    if (has(/三角形|平行四边形|梯形|圆形|圆的面积|半径|直径|平方厘米|平方米/)) return 'math-area'
    if (has(/分数|分母|分子|通分|约分|倒数|几分之几|最简分数/) && !has(/还剩|剩下|比.*多|比.*少|单位|原价|现价|百分/)) {
      return 'math-fraction'
    }
    if (has(/小数|百分数|百分率|折扣|打[七八九]折|百分之|%|小数点/)) {
      if (has(/还剩|剩下|比.*多|比.*少|女生|男生|原价.*便宜|单位/)) return 'math-word'
      return 'math-decimal'
    }
    if (has(/速度|路程|相遇|相向|相对开出|同时.*出发|千米\/时|千米\/小时|工程|工作效率|合作|几小时|几分钟/)) {
      return 'math-travel'
    }
    if (has(/分数应用题|单位“1”|单位1|比.*多|比.*少|还剩|剩下|原价|现价|实际|计划|全书的|全长的/)) return 'math-word'
    if (has(/简便|运算定律|分配律|混合运算|脱式|递等式|括号/)) return 'math-calc'
  }

  if (subject === 'chinese') {
    if (has(/病句|修改病句|语病|句式|反问句|陈述句|把字句|被字句|缩句|扩句|成分残缺|搭配不当|语序不当/)) return 'chn-sentence'
    if (has(/修辞|比喻|拟人|排比|夸张|仿写|表达效果/)) return 'chn-rhetoric'
    if (has(/概括|主要内容|段意|中心思想|拟.*标题|标题|主要写了什么|主要告诉我们/)) return 'chn-reading'
    if (has(/情感|心情|体会|感受|品质|赏析|描写.*作用|思念/)) return 'chn-emotion'
    if (has(/古诗|诗句|诗人|默写|石灰吟|泊船瓜洲|思想感情|意象/)) return 'chn-poem'
    if (has(/读音|字音|拼音|多音|字形|错别字|形近字|词语|成语|搭配有误|填入.*词语/)) return 'chn-words'
    if (rawText.length > 90) return 'chn-reading'
  }

  if (subject === 'english') {
    if (has(/改为|一般疑问句|否定句|对.*提问|句型转换|划线/)) return 'eng-sentence'
    if (has(/yesterday|last night|last weekend|last sunday|last week|two days ago|ago\b|just now|过去/)) return 'eng-past'
    if (has(/every day|every morning|every evening|usually|often|always|on sundays|now\b|look!|listen!|一般现在|现在进行/)) return 'eng-present'
    if (rawText.length > 150 && has(/passage|according|what|why|which|title|learn about/)) return 'eng-reading'
    if (has(/look after|look for|look at|look up|interested in|good at|by bus|on foot|固定搭配|词义|辨析/)) return 'eng-vocab'
    if (rawText.length > 140) return 'eng-reading'
  }

  let bestId = kps[0]?.id ?? KNOWLEDGE_POINTS[0].id
  let bestScore = 0
  for (const kp of kps) {
    let score = 0
    for (const keyword of kp.keywords) {
      if (text.includes(keyword.toLowerCase())) score += keyword.length >= 3 ? 3 : 2
    }
    if (score > bestScore) {
      bestScore = score
      bestId = kp.id
    }
  }
  if (bestScore > 0) return bestId

  // 高中阶段不能落到小学考点的兜底
  if (stage === 'senior') {
    if (subject === 'math') return 'smath-func'
    if (subject === 'chinese') return rawText.length > 70 ? 'schn-info' : 'schn-lang'
    return 'seng-reading'
  }

  if (subject === 'math') return /多少|还剩|一共|几/.test(text) ? 'math-word' : 'math-calc'
  if (subject === 'chinese') return rawText.length > 70 ? 'chn-reading' : 'chn-words'
  if (has(/yesterday|last |ago/)) return 'eng-past'
  return 'eng-vocab'
}

const SUBJECT_NAME_MAP: Record<string, SubjectId> = {
  数学: 'math',
  语文: 'chinese',
  英语: 'english',
  english: 'english',
  math: 'math',
  chinese: 'chinese',
}

export function subjectFromName(name: string): SubjectId | null {
  const key = name.trim().toLowerCase()
  return SUBJECT_NAME_MAP[key] ?? SUBJECT_NAME_MAP[key.replace(/[（(].*$/, '')] ?? null
}

function parseReasons(raw: string): ErrorReason[] {
  if (!raw.trim()) return []
  const parts = raw.split(/[、,，;；\s]+/).filter(Boolean)
  const found: ErrorReason[] = []
  const aliases: { key: string; reason: ErrorReason }[] = [
    { key: '概念', reason: '概念不清' },
    { key: '审题', reason: '审题失误' },
    { key: '粗心', reason: '计算粗心' },
    { key: '计算', reason: '计算粗心' },
    { key: '方法', reason: '方法不当' },
    { key: '记忆', reason: '记忆不牢' },
    { key: '表达', reason: '表达不规范' },
    { key: '规范', reason: '表达不规范' },
  ]
  for (const part of parts) {
    const direct = ERROR_REASONS.find((reason) => reason === part || part.includes(reason))
    if (direct) {
      if (!found.includes(direct)) found.push(direct)
      continue
    }
    const alias = aliases.find((item) => part.includes(item.key))
    if (alias && !found.includes(alias.reason)) found.push(alias.reason)
  }
  return found
}

export function parseOptionsText(raw: string): string[] | null {
  // OCR / 复制文本里选项常常挤在同一行，如“……努力。B．通过……”，在句末标点后强制断行
  const text = raw
    .replace(/\r/g, '')
    .replace(/([。？！?!；;）)])\s*(?=[A-D][.．、)）])/g, '$1\n')
    .trim()
  if (!text) return null
  const chunks = text.split(/\s+(?=[A-D][.．、)])|\n+(?=[A-D][.．、)])/).filter((part) => part.trim())
  const options: string[] = []
  for (const chunk of chunks) {
    const match = /^([A-D])[.．、)]\s*(.+)$/s.exec(chunk.trim())
    if (match) {
      const idx = match[1].charCodeAt(0) - 65
      options[idx] = match[2].trim().replace(/\s+/g, ' ')
    }
  }
  const compact = options.filter(Boolean)
  return compact.length >= 2 ? compact : null
}

export function extractInlineOptions(text: string): { stem: string; options: string[] | null } {
  const match = /(?:^|\s)(A[.．、)]\s*)/.exec(text)
  if (!match || match.index === undefined) return { stem: text, options: null }
  const before = text.slice(0, match.index).trim()
  const rest = text.slice(match.index).trim()
  const options = parseOptionsText(rest)
  if (!options || options.length < 2) return { stem: text, options: null }
  return { stem: before || text, options }
}

export function toChoiceLetter(answer: string, options: string[] | undefined): string {
  const trimmed = answer.trim()
  if (/^[A-Da-d]$/.test(trimmed)) return trimmed.toUpperCase()
  if (!options?.length) return trimmed
  const normalized = normalizeAnswer(trimmed)
  const idx = options.findIndex((option) => {
    const n = normalizeAnswer(option)
    return n === normalized || n.includes(normalized) || normalized.includes(n)
  })
  if (idx >= 0 && idx < 4) return String.fromCharCode(65 + idx)
  return trimmed
}

export interface ParsedWrongDraft {
  tempId: string
  subject: SubjectId
  kpId: string
  stem: string
  type: QuestionType
  options?: string[]
  studentAnswer: string
  correctAnswer: string
  errorReasons: ErrorReason[]
  analysis?: string
  difficulty: Difficulty
  source?: string
  errors: string[]
}

function parseDifficulty(raw: string): Difficulty {
  if (/易|简单|1/.test(raw)) return 1
  if (/难|3/.test(raw)) return 3
  return 2
}

export function parseWrongBlock(block: string, index: number, stage: Stage = 'primary'): ParsedWrongDraft {
  const raw = block.replace(/\r\n/g, '\n').trim()
  let subject: SubjectId | null = null
  let stem = ''
  let optionsRaw = ''
  let studentAnswer = ''
  let correctAnswer = ''
  let reasonsRaw = ''
  let analysis = ''
  let source = ''
  let difficultyRaw = ''
  type BlockKey = 'stem' | 'options' | 'student' | 'correct' | 'reasons' | 'analysis' | 'source' | 'difficulty'
  let current: BlockKey | null = 'stem'
  let sawLabel = false

  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean)
  for (const line of lines) {
    const prefix = /^【(数学|语文|英语|English|Math|Chinese)】\s*(.*)$/i.exec(line)
    if (prefix) {
      subject = subjectFromName(prefix[1]) ?? subject
      sawLabel = true
      current = 'stem'
      if (prefix[2]) stem += (stem ? '\n' : '') + prefix[2]
      continue
    }
    const labelPatterns: { key: BlockKey; regex: RegExp }[] = [
      { key: 'student', regex: /^(?:我的答案|学生答案|孩子答案|错误答案|作答|学生作答)[:：]\s*(.*)$/ },
      { key: 'correct', regex: /^(?:正确答案|参考答案|正确)[:：]\s*(.*)$/ },
      { key: 'reasons', regex: /^(?:错误原因|错因|原因)[:：]\s*(.*)$/ },
      { key: 'analysis', regex: /^(?:解析|分析|错因分析|讲解)[:：]\s*(.*)$/ },
      { key: 'source', regex: /^(?:来源|出处)[:：]\s*(.*)$/ },
      { key: 'difficulty', regex: /^(?:难度)[:：]\s*(.*)$/ },
      { key: 'options', regex: /^(?:选项)[:：]\s*(.*)$/ },
      { key: 'stem', regex: /^(?:题目|题干|错题|问题)[:：]\s*(.*)$/ },
      { key: 'student', regex: /^(?:答案)[:：]\s*(.*)$/ },
    ]
    const subjectLabel = /^(?:学科|科目)[:：]\s*(.+)$/.exec(line)
    if (subjectLabel) {
      subject = subjectFromName(subjectLabel[1]) ?? subject
      sawLabel = true
      continue
    }
    let matched = false
    for (const item of labelPatterns) {
      const m = item.regex.exec(line)
      if (m) {
        matched = true
        sawLabel = true
        current = item.key
        const value = m[1].trim()
        if (item.key === 'stem') stem += (stem ? '\n' : '') + value
        if (item.key === 'options') optionsRaw += (optionsRaw ? ' ' : '') + value
        if (item.key === 'student') studentAnswer += (studentAnswer ? ' ' : '') + value
        if (item.key === 'correct') correctAnswer += (correctAnswer ? ' ' : '') + value
        if (item.key === 'reasons') reasonsRaw += (reasonsRaw ? '、' : '') + value
        if (item.key === 'analysis') analysis += (analysis ? '\n' : '') + value
        if (item.key === 'source') source += value
        if (item.key === 'difficulty') difficultyRaw += value
        break
      }
    }
    if (matched) continue
    if (!current) current = 'stem'
    if (current === 'stem') stem += (stem ? '\n' : '') + line
    else if (current === 'options') optionsRaw += (optionsRaw ? ' ' : '') + line
    else if (current === 'student') studentAnswer += (studentAnswer ? ' ' : '') + line
    else if (current === 'correct') correctAnswer += (correctAnswer ? ' ' : '') + line
    else if (current === 'reasons') reasonsRaw += (reasonsRaw ? '、' : '') + line
    else if (current === 'analysis') analysis += (analysis ? '\n' : '') + line
    else if (current === 'source') source += line
    else if (current === 'difficulty') difficultyRaw += line
  }

  const errors: string[] = []
  let options = parseOptionsText(optionsRaw)
  if (!options) {
    const inline = extractInlineOptions(stem)
    if (inline.options) {
      stem = inline.stem
      options = inline.options
    }
  }
  stem = stem.trim()
  if (!stem) errors.push('缺少题目内容')
  if (!correctAnswer.trim()) errors.push('缺少正确答案')
  if (!sawLabel && raw && !options) {
    // A bare block with no labels: treat all text as the stem and flag the missing answer.
    stem = raw
  }

  const detected = subject ?? detectSubject(`${stem}\n${correctAnswer}\n${studentAnswer}`)
  const finalSubject = subject ?? detected
  const type: QuestionType = options && options.length >= 2 ? 'choice' : 'fill'
  let finalCorrect = correctAnswer.trim()
  let finalStudent = studentAnswer.trim() || '未作答'
  if (type === 'choice') {
    finalCorrect = toChoiceLetter(finalCorrect, options ?? undefined)
    finalStudent = toChoiceLetter(finalStudent, options ?? undefined)
    if (!/^[A-D]$/.test(finalCorrect)) {
      errors.push('选择题的正确答案请写成 A、B、C 或 D')
    }
  }
  const errorReasons = parseReasons(reasonsRaw)
  if (!errorReasons.length && reasonsRaw.trim()) {
    errors.push('错误原因未识别，请用“概念不清、审题失误、计算粗心、方法不当、记忆不牢、表达不规范”')
  }

  return {
    tempId: uid('parse'),
    subject: finalSubject,
    kpId: suggestKp(finalSubject, `${stem}\n${options?.join(' ') ?? ''}\n${analysis}`, stage),
    stem,
    type,
    options: options ?? undefined,
    studentAnswer: finalStudent,
    correctAnswer: finalCorrect,
    errorReasons,
    analysis: analysis.trim() || undefined,
    difficulty: parseDifficulty(difficultyRaw),
    source: source.trim() || '批量导入',
    errors,
  }
}

export function parseBatchText(text: string, stage: Stage = 'primary'): ParsedWrongDraft[] {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  if (!normalized) return []
  let blocks = normalized
    .split(/\n\s*(?:-{3,}|={3,}|—{3,})\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
  if (blocks.length === 1) {
    blocks = normalized
      .split(/\n\s*\n+/)
      .map((block) => block.trim())
      .filter(Boolean)
  }
  return blocks.map((block, index) => parseWrongBlock(block, index, stage))
}

export function subjectLabel(subject: SubjectId): string {
  return SUBJECTS[subject].name
}

export const BATCH_EXAMPLE = `【数学】一根绳子长 120 米，第一次用去全长的 1/3，还剩多少米？
我的答案：40
正确答案：80
错误原因：审题失误、方法不当
来源：周末练习卷
---
【英语】My sister ____ (buy) a new dress two days ago.
我的答案：buyed
正确答案：bought
错误原因：记忆不牢
来源：英语听写本
---
【语文】下列句子没有语病的一项是（  ）
A. 能否取得好成绩，关键在于努力。 B. 通过这次实践活动，让我增长了见识。 C. 我们要养成认真思考的好习惯。 D. 他大约花了整整两个小时才完成作业。
我的答案：A
正确答案：C
错误原因：概念不清
来源：单元测试卷`
