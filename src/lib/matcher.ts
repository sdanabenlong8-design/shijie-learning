import type { Difficulty, ErrorReason, QuestionType, Stage, SubjectId } from '../types'
import { ERROR_REASONS } from '../types'
import { getSubjectKpsInOrder, KNOWLEDGE_POINTS } from '../data/curriculum'
import { SUBJECTS } from '../data/subjects'
import { normalizeAnswer, uid } from './utils'

export function detectSubject(text: string): SubjectId {
  const zh = (text.match(/[\u4e00-\u9fa5]/g) || []).length
  const en = (text.match(/[A-Za-z]{2,}/g) || []).length
  const chemistrySignals = (
    text.match(
      /物质的量|摩尔|阿伏伽德罗|标准状况|标况|氧化还原|化合价|氧化剂|还原剂|离子方程式|电子转移|周期律|周期表|原子半径|金属性|非金属性|离子键|共价键|氢键|化学平衡|反应速率|平衡常数|勒夏特列|原电池|电解池|阳极|阴极|官能团|羟基|羧基|酯基|酯化|乙醇|乙酸|乙烯|苯环|mol\/L|L\/mol|Nₐ|NA|NaOH|NaCl|HCl|H₂SO₄|CO₂|SO₂|NH₃|CH₄|CaCO₃|Na₂O₂|KMnO₄|NaHCO₃/g,
    ) || []
  ).length
  const biologySignals = (
    text.match(
      /细胞器|核糖体|线粒体|叶绿体|高尔基体|溶酶体|跨膜运输|自由扩散|协助扩散|主动运输|胞吞|胞吐|质壁分离|ATP|活化能|光合作用|细胞呼吸|有氧呼吸|无氧呼吸|光反应|暗反应|净光合|总光合|有丝分裂|减数分裂|染色体|染色单体|同源染色体|四分体|着丝粒|联会|孟德尔|分离定律|自由组合|杂合子|纯合子|伴X|红绿色盲|系谱图|神经元|突触|神经递质|动作电位|静息电位|激素|反馈调节|体液免疫|细胞免疫|浆细胞|生态系统|食物链|营养级|能量流动|同化量|传递效率/g,
    ) || []
  ).length
  const physicsSignals = (
    text.match(
      /加速度|匀变速|自由落体|位移|平均速度|瞬时速度|初速度|末速度|v-t|x-t|受力|合力|分力|弹力|静摩擦|滑动摩擦|动摩擦|摩擦力|重力|牛顿|超重|失重|平抛|圆周运动|向心力|向心加速度|万有引力|轨道半径|第一宇宙速度|线速度|角速度|做功|功率|动能|重力势能|弹性势能|机械能|动能定理|动量|冲量|碰撞|反冲|电场强度|电势|电势差|电场力|库仑|点电荷|电容|平行板|匀强电场|电动势|内阻|路端电压|闭合电路|焦耳|伏安|分压|限流|磁感应强度|安培力|洛伦兹力|匀强磁场|磁通量|法拉第|感应电动势|感应电流|楞次|变压器|打点计时器|多用电表|欧姆表|游标卡尺|螺旋测微器|光电效应|遏止电压|逸出功|理想气体|等温|等压|等容|折射率|全反射|m\/s²|m\/s|kg·m|J\/C|N\/C|Wb|Hz|Ω/g,
    ) || []
  ).length
  const mathSignals = (
    text.match(
      /[×÷＋+－=＝<>]|集合|交集|并集|不等式|函数|定义域|值域|单调|奇偶|对数|log|lg\b|ln\b|导数|切线|极值|sin|cos|tan|向量|复数|数列|等差|等比|椭圆|双曲线|抛物线|离心率|概率|排列|组合|二项式|体积|表面积|面积|方程/g,
    ) || []
  ).length

  if (biologySignals >= 1 && zh >= 2) return 'biology'
  if (chemistrySignals >= 1 && (zh >= 2 || /mol|NaCl|HCl|SO₂|CO₂|NH₃/.test(text))) return 'chemistry'
  if (physicsSignals >= 1 && (zh >= 2 || /m\/s|Ω|Wb|N\/C|Hz/.test(text))) {
    // 排除纯数学里偶发的“速度/距离/功率”等弱词：已有强物理信号直接判为物理
    return 'physics'
  }
  // 中文题干里出现较多数学符号（如“已知集合 A＝{x|x＞1}，则 A∩B＝”），优先判为数学
  if (zh >= 2 && mathSignals >= 2) return 'math'
  if (en >= 3 && zh <= 12) return 'english'
  if (en >= 2 && zh === 0) return 'english'
  if (mathSignals >= 2 && /[0-9]/.test(text)) return 'math'
  if (/[0-9]/.test(text) && /[×÷=＝/]/.test(text)) return 'math'
  if (/(yesterday|last weekend|last night|two days ago|every day|does|did|was|were)/i.test(text) && en >= 1) return 'english'
  return 'chinese'
}

export function suggestKp(subject: SubjectId, rawText: string, _stage: Stage = 'senior'): string {
  const text = rawText.toLowerCase()
  const kps = getSubjectKpsInOrder(subject, 'senior')
  const has = (pattern: RegExp) => pattern.test(text)

  if (subject === 'physics') {
    if (has(/打点计时器|逐差法|纸带|游标卡尺|螺旋测微器|多用电表|欧姆表|伏安法|分压|限流|内接|外接|半偏法|光电效应|遏止电压|逸出功|理想气体|等温|等压|等容|折射率|全反射|双缝干涉|简谐|机械波|氢原子|能级|半衰期|核反应/)) {
      return 'sphy-exp'
    }
    if (has(/磁感应强度|安培力|洛伦兹力|匀强磁场|磁通量|法拉第|感应电动势|感应电流|楞次|左手定则|右手定则|右手螺旋|交变电流|交流电|变压器|切割磁感线|电磁感应|圆弧轨迹/)) {
      return 'sphy-em'
    }
    if (has(/电动势|内阻|路端电压|闭合电路|欧姆定律|电阻率|串联|并联|串反并同|输出功率|电源效率|非纯电阻|焦耳|电热|热功率/)) {
      return 'sphy-circuit'
    }
    if (has(/库仑|点电荷|电场强度|电势|电势能|电势差|等势面|电场线|电容|平行板|匀强电场|带电粒子.*偏转|偏转角/)) {
      return 'sphy-field'
    }
    if (has(/动量|冲量|动量定理|动量守恒|完全非弹性|弹性碰撞|碰撞|反冲|人船|爆炸|合冲量/)) {
      return 'sphy-momentum'
    }
    if (has(/动能定理|机械能守恒|重力势能|弹性势能|功能关系|摩擦力生热|相对位移|机车启动|额定功率|平均功率|瞬时功率|做功|动能/)) {
      return 'sphy-energy'
    }
    if (has(/平抛|斜抛|运动的合成|小船渡河|圆周|向心力|向心加速度|线速度|角速度|周期|转速|万有引力|开普勒|第一宇宙速度|同步卫星|双星|中心天体|黄金代换|轨道/)) {
      return 'sphy-curve'
    }
    if (has(/牛顿|超重|失重|连接体|整体法|隔离法|加速度.*力|力.*加速度|临界|传送带|板块|瞬时加速度|弹簧剪断/)) {
      return 'sphy-newton'
    }
    if (has(/受力|平衡|共点力|摩擦力|静摩擦|滑动摩擦|动摩擦|弹力|胡克|动态平衡|矢量三角形|正交分解|力的合成|力的分解|支持力|拉力/)) {
      return 'sphy-force'
    }
    if (has(/匀变速|自由落体|竖直上抛|初速度|末速度|平均速度|瞬时速度|位移|v-t|x-t|追及|相遇|刹车|加速度|打点/)) {
      return 'sphy-kinematics'
    }
    let best = 'sphy-kinematics'
    let bestScore = 0
    for (const kp of kps) {
      let score = 0
      for (const keyword of kp.keywords) {
        if (text.includes(keyword.toLowerCase())) score += keyword.length >= 3 ? 3 : 2
      }
      if (score > bestScore) {
        bestScore = score
        best = kp.id
      }
    }
    return best
  }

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
    let best = 'smath-func'
    let bestScore = 0
    for (const kp of kps) {
      let score = 0
      for (const keyword of kp.keywords) {
        if (text.includes(keyword.toLowerCase())) score += keyword.length >= 3 ? 3 : 2
      }
      if (score > bestScore) {
        bestScore = score
        best = kp.id
      }
    }
    return best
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

  if (subject === 'chemistry') {
    if (has(/原电池|电解池|正极|负极|阳极|阴极|官能团|羟基|羧基|酯基|酯化|乙醇|乙酸|乙烯|苯环|溴水/)) return 'schem-electro'
    if (has(/化学平衡|反应速率|平衡常数|勒夏特列|转化率|催化剂|正逆反应/)) return 'schem-equilibrium'
    if (has(/周期律|周期表|原子半径|离子半径|金属性|非金属性|离子键|共价键|氢键|最外层|次外层/)) return 'schem-periodic'
    if (has(/氧化还原|化合价|氧化剂|还原剂|离子方程式|电子转移|歧化|双线桥/)) return 'schem-redox'
    if (has(/物质的量|摩尔|阿伏伽德罗|标准状况|标况|稀释|定容|容量瓶|mol/)) return 'schem-mole'
    return 'schem-mole'
  }

  if (subject === 'biology') {
    if (has(/神经元|突触|神经递质|静息电位|动作电位|神经调节|体液调节|激素|胰岛素|胰高血糖素|血糖|稳态|内环境|反馈调节|拮抗|免疫|浆细胞|抗体|生态系统|食物链|营养级|能量流动|同化量|传递效率/)) return 'sbio-regulation'
    if (has(/孟德尔|分离定律|自由组合|杂合子|纯合子|伴x|红绿色盲|系谱图|自交|测交|9\s*:\s*3\s*:\s*3\s*:\s*1/)) return 'sbio-genetics'
    if (has(/有丝分裂|减数分裂|染色体|染色单体|同源染色体|四分体|着丝粒|联会|次级精母|初级精母/)) return 'sbio-division'
    if (has(/光合作用|细胞呼吸|有氧呼吸|无氧呼吸|光反应|暗反应|净光合|总光合|c₃|c₅|c3|c5|乳酸/)) return 'sbio-metabolism'
    if (has(/细胞器|核糖体|线粒体|叶绿体|高尔基体|溶酶体|跨膜|自由扩散|协助扩散|主动运输|胞吞|胞吐|质壁分离|酶|atp/)) return 'sbio-cell'
    return 'sbio-cell'
  }

  return kps[0]?.id ?? KNOWLEDGE_POINTS[0].id
}

const SUBJECT_NAME_MAP: Record<string, SubjectId> = {
  数学: 'math',
  语文: 'chinese',
  英语: 'english',
  物理: 'physics',
  化学: 'chemistry',
  生物: 'biology',
  english: 'english',
  math: 'math',
  chinese: 'chinese',
  physics: 'physics',
  chemistry: 'chemistry',
  biology: 'biology',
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

export function parseWrongBlock(block: string, _index: number, _stage: Stage = 'senior'): ParsedWrongDraft {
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
    const prefix = /^【(数学|语文|英语|物理|化学|生物|English|Math|Chinese|Physics|Chemistry|Biology)】\s*(.*)$/i.exec(line)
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
    kpId: suggestKp(finalSubject, `${stem}\n${options?.join(' ') ?? ''}\n${analysis}`, 'senior'),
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

export function parseBatchText(text: string, _stage: Stage = 'senior'): ParsedWrongDraft[] {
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
  return blocks.map((block, index) => parseWrongBlock(block, index, 'senior'))
}

export function subjectLabel(subject: SubjectId): string {
  return SUBJECTS[subject].name
}

export const BATCH_EXAMPLE = `【物理】一物体从静止开始做匀加速直线运动，加速度为 2 m/s²，第 3 s 末的速度为多少？
我的答案：4
正确答案：6
错误原因：计算粗心
来源：必修一阶段测
---
【数学】已知集合 A＝{1,2,3}，B＝{2,3,4}，则 A∩B 中元素的个数为多少？
我的答案：3
正确答案：2
错误原因：概念不清
来源：高一月考卷
---
【英语】The old bridge ____ (build) in 1998.
我的答案：built
正确答案：was built
错误原因：概念不清
来源：语法专项练
---
【语文】下列各句中，没有语病的一项是（  ）
A. 能否取得好成绩，关键在于努力。 B. 通过这次实践活动，让我增长了见识。 C. 我们要养成认真思考的好习惯。 D. 他大约花了整整两个小时才完成作业。
我的答案：A
正确答案：C
错误原因：概念不清
来源：单元测试卷`
