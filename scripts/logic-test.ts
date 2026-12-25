import { BUNDLES, KNOWLEDGE_POINTS, KP_MAP, BANK_MAP, getKp, getKpLabel, getSubjectKpsInOrder, stageOfKp, getStageKpCount, getAllKpsInOrder } from '../src/data/curriculum'
import { generateQuestions, recommendedCount } from '../src/lib/generator'
import { isAnswerCorrect } from '../src/lib/grading'
import { parseBatchText, BATCH_EXAMPLE, suggestKp, detectSubject, parseOptionsText, parseWrongBlock } from '../src/lib/matcher'
import { cleanText, groupQuestionBlocks } from '../src/lib/textLayout'
import { computeKpStat, computeSubjectStat, computeAllSubjectStats, getLevelInfo, getXp, getBadges, getUpcomingReviews } from '../src/lib/analytics'
import { buildReviewConfig, buildSingleKpConfig, restartConfig, buildRetryConfig, buildCustomQuizConfig } from '../src/lib/practice'
import { computeWeeklyReport } from '../src/lib/weekly'
import { findDuplicateWrong, stemSimilarity } from '../src/lib/dedupe'
import { buildWorksheetHtml } from '../src/lib/worksheet'
import { buildWrongsCsv } from '../src/lib/csv'
import { createSeedState, createEmptyState } from '../src/lib/seed'
import { SUBJECT_ORDER, ERROR_REASONS, modulesOfStage } from '../src/data/subjects'

let failures = 0
const fail = (msg: string) => { failures++; console.log('FAIL | ' + msg) }
const ok = (msg: string) => console.log('ok   | ' + msg)

// 1. Curriculum integrity (Senior 6 subjects: math 10, chinese 7, english 8, physics 10, chemistry 5, biology 5 = 45)
const seniorCount = BUNDLES.filter((b) => b.kp.stage === 'senior').length
if (seniorCount !== 45) fail(`expected 45 senior kps, got ${seniorCount}`)
if (getStageKpCount('senior') !== seniorCount) fail('stage kp count mismatch')
if (new Set(KNOWLEDGE_POINTS.map((k) => k.id)).size !== KNOWLEDGE_POINTS.length) fail('duplicate kp ids')
const bySubject = Object.fromEntries(SUBJECT_ORDER.map((s) => [s, KNOWLEDGE_POINTS.filter((k) => k.subject === s).length]))
if (
  bySubject.math !== 10 ||
  bySubject.chinese !== 7 ||
  bySubject.english !== 8 ||
  bySubject.physics !== 10 ||
  bySubject.chemistry !== 5 ||
  bySubject.biology !== 5
) {
  fail(`unexpected subject counts: ${JSON.stringify(bySubject)}`)
}
for (const kp of KNOWLEDGE_POINTS) {
  const bank = BANK_MAP[kp.id]
  if (kp.stage !== 'senior') fail(`${kp.id} stage should be senior, got ${kp.stage}`)
  if (!bank || bank.length < 3) fail(`${kp.id} bank too small (${bank?.length})`)
  if (!kp.knowledge.core.length || !kp.knowledge.method.length || !kp.knowledge.pitfalls.length || !kp.knowledge.tip) fail(`${kp.id} knowledge incomplete`)
  if (!kp.example.steps.length || !kp.example.answer) fail(`${kp.id} example incomplete`)
  if (!getSubjectKpsInOrder(kp.subject, 'senior').some((k) => k.id === kp.id)) fail(`${kp.id} missing from subject order`)
  if (!modulesOfStage(kp.subject, 'senior').includes(kp.module)) fail(`${kp.id} module ${kp.module} not in module list`)
  if (stageOfKp(kp.id) !== 'senior') fail(`${kp.id} stageOfKp mismatch`)
}
ok(`curriculum integrity checked (${seniorCount} kps: math ${bySubject.math}, chinese ${bySubject.chinese}, english ${bySubject.english}, physics ${bySubject.physics}, chemistry ${bySubject.chemistry}, biology ${bySubject.biology})`)

// 2. Bank questions: answers grade as correct, hints/steps present
let bankCount = 0
for (const kp of KNOWLEDGE_POINTS) {
  for (const q of BANK_MAP[kp.id]!) {
    bankCount++
    if (!q.hints || q.hints.length < 3) fail(`bank ${q.id} hints<3`)
    if (!q.steps || q.steps.length < 2) fail(`bank ${q.id} steps<2`)
    if (!q.explanation) fail(`bank ${q.id} no explanation`)
    if (!ERROR_REASONS.includes(q.errorType)) fail(`bank ${q.id} bad errorType ${q.errorType}`)
    if (q.type === 'choice') {
      if (!q.options || q.options.length < 2) fail(`bank ${q.id} choice without options`)
      const idx = q.answer.trim().toUpperCase().charCodeAt(0) - 65
      if (!q.options || idx < 0 || idx >= q.options.length) fail(`bank ${q.id} answer ${q.answer} out of range (${q.options?.length} options)`)
    }
    if (!isAnswerCorrect(q, q.answer)) fail(`bank ${q.id} own answer not accepted: ${q.answer}`)
    if (q.accepted) for (const a of q.accepted) if (!isAnswerCorrect(q, a)) fail(`bank ${q.id} accepted variant rejected: ${a}`)
    if (q.type === 'choice' && q.options) {
      q.options.forEach((_, i) => {
        const letter = String.fromCharCode(65 + i)
        if (letter !== q.answer.trim().toUpperCase() && isAnswerCorrect(q, letter)) fail(`bank ${q.id} wrong option ${letter} accepted`)
      })
    }
  }
}
ok(`bank questions checked: ${bankCount}`)

// 3. Generated questions (all 45 KPs including physics, chemistry, biology)
let genCount = 0
for (const kp of KNOWLEDGE_POINTS) {
  const rec = recommendedCount(kp.id)
  if (rec < 1) fail(`${kp.id} recommendedCount=${rec}`)
  const list = generateQuestions(kp.id, Math.max(rec, 6))
  if (list.length < 3) fail(`${kp.id} generated only ${list.length}`)
  const stems = new Set<string>()
  for (const q of list) {
    genCount++
    if (stems.has(q.stem)) fail(`${kp.id} duplicate stem: ${q.stem.slice(0, 30)}`)
    stems.add(q.stem)
    if (q.kpId !== kp.id) fail(`${kp.id} question has kpId ${q.kpId}`)
    if (!q.stem || !q.answer) fail(`${kp.id} empty stem/answer`)
    if (!q.hints || q.hints.length < 2 || q.hints.some((h) => !h)) fail(`${kp.id} bad hints in "${q.stem.slice(0, 26)}"`)
    if (!q.steps || q.steps.length < 2 || q.steps.some((s) => !s.title || !s.content)) fail(`${kp.id} bad steps in "${q.stem.slice(0, 26)}"`)
    if (!q.explanation) fail(`${kp.id} no explanation in "${q.stem.slice(0, 26)}"`)
    if (/NaN|undefined|Infinity/.test(JSON.stringify(q))) fail(`${kp.id} bad number in "${q.stem.slice(0, 30)}"`)
    const dump = JSON.stringify(q)
    if (/＝-\d|×-\d|÷-\d|＋-\d/.test(dump)) fail(`${kp.id} negative number in explanation: ${q.stem.slice(0, 30)}`)
    if (!isAnswerCorrect(q, q.answer)) fail(`${kp.id} generated own answer rejected: ${q.answer} :: ${q.stem}`)
    if (q.accepted) for (const a of q.accepted) if (!isAnswerCorrect(q, a)) fail(`${kp.id} generated accepted rejected: ${a} :: ${q.stem}`)
    if (q.type === 'choice') {
      const idx = q.answer.trim().toUpperCase().charCodeAt(0) - 65
      if (!q.options || idx < 0 || idx >= q.options.length) fail(`${kp.id} generated choice answer out of range: ${q.answer} :: ${q.stem}`)
      else {
        q.options.forEach((_, i) => {
          const letter = String.fromCharCode(65 + i)
          if (letter !== q.answer.trim().toUpperCase() && isAnswerCorrect(q, letter)) fail(`${kp.id} generated wrong option ${letter} accepted :: ${q.stem}`)
        })
        const opts = q.options.map((o) => o.trim())
        if (new Set(opts).size !== opts.length) fail(`${kp.id} duplicate options :: ${q.stem} :: ${opts.join(' | ')}`)
      }
    }
    if (q.type === 'fill' && q.numeric) {
      const num = Number(q.answer)
      if (!Number.isFinite(num) && !/^-?\d+\/\d+$/.test(q.answer)) {
        fail(`${kp.id} numeric fill with non numeric answer: ${q.answer} :: ${q.stem}`)
      }
    }
  }
}
ok(`generated questions checked: ${genCount}`)

// 4. Matcher (batch example includes physics, math, english, chinese)
const parsed = parseBatchText(BATCH_EXAMPLE)
if (parsed.length !== 4) fail(`batch example expected 4 items, got ${parsed.length}`)
for (const p of parsed) {
  if (!p.kpId || !Boolean(KP_MAP[p.kpId])) fail(`batch item has invalid kpId: ${p.kpId}`)
  if (!p.stem) fail('batch item empty stem')
  if (!p.correctAnswer) fail(`batch item missing correct answer: ${p.stem.slice(0, 20)}`)
  console.log(`      parsed [${p.subject}] ${getKpLabel(p.kpId)} | ${p.stem.slice(0, 30)} | ans=${p.correctAnswer} | type=${p.type}`)
}
if (!parsed.some((p) => p.subject === 'physics')) fail('batch example missing physics item')
ok(`batch example parsed ${parsed.length} items`)

// 5. Analytics & seed (6 subjects)
const seed = createSeedState()
if (seed.wrongs.length !== 18) fail(`seed wrongs expected 18, got ${seed.wrongs.length}`)
if (seed.attempts.length !== 31) fail(`seed attempts expected 31, got ${seed.attempts.length}`)
for (const w of seed.wrongs) {
  if (!Boolean(KP_MAP[w.kpId])) fail(`seed wrong ${w.id} bad kpId ${w.kpId}`)
  if (KP_MAP[w.kpId]!.subject !== w.subject) fail(`seed wrong ${w.id} subject mismatch`)
}
for (const a of seed.attempts) if (!Boolean(KP_MAP[a.kpId])) fail(`seed attempt ${a.id} bad kpId ${a.kpId}`)
const allStats = computeAllSubjectStats(seed, 'senior')
for (const s of SUBJECT_ORDER) {
  const st = allStats[s]
  if (st.score === null || st.score < 0 || st.score > 100) fail(`subject ${s} score ${st.score}`)
  for (const k of st.kps) {
    if (!Number.isFinite(k.score) || k.score < 0 || k.score > 100) fail(`kp ${k.kp.id} score ${k.score}`)
  }
}
const empty = createEmptyState({ childName: '测试', grade: '高一', stage: 'senior' })
for (const s of SUBJECT_ORDER) {
  const st = computeSubjectStat(empty, s)
  if (st.score !== null) fail(`empty subject ${s} score should be null, got ${st.score}`)
  for (const k of st.kps) if (k.hasData) fail(`empty kp ${k.kp.id} hasData true`)
}
const phyStat = computeKpStat(seed, getKp('sphy-kinematics'))
console.log(`      sphy-kinematics score=${phyStat.score} level=${phyStat.level.label} wrong=${phyStat.wrongCount} pending=${phyStat.pendingCount}`)
const lvl = getLevelInfo(getXp(seed))
console.log(`      seed xp=${getXp(seed)} ${lvl.name} progress=${lvl.progress}%`)
const badges = getBadges(seed)
const allSubBadge = badges.find((b) => b.id === 'allSubjects')
if (!allSubBadge?.earned) fail('seed should earn allSubjects badge with 6 subjects practiced')
console.log(`      seed badges earned=${badges.filter((b) => b.earned).length}/${badges.length}`)
const upcoming = getUpcomingReviews(seed.wrongs)
console.log(`      upcoming due=${upcoming.due.length} tomorrow=${upcoming.tomorrow.length} later=${upcoming.later.length} mastered=${upcoming.mastered.length}`)
const rev = buildReviewConfig(seed)
if (!rev) fail('buildReviewConfig(seed) returned null')
else {
  console.log(`      review config: ${rev.questions?.length} questions, subjects=${rev.subject}, wrongIds=${rev.reviewWrongIds?.length}`)
  for (const q of rev.questions ?? []) {
    if (!isAnswerCorrect(q, q.answer)) fail(`review question answer rejected: ${q.stem.slice(0, 30)}`)
  }
}
const singlePhy = buildSingleKpConfig(empty, 'sphy-force', 'lesson')
if (!singlePhy.questions?.length) fail('physics lesson config empty')

// 5b. Senior 6-subject matcher checks
const seniorCases: [string, string, string][] = [
  ['math', '已知集合 A＝{1,2}，B＝{2,3}，求 A∩B 以及充分必要条件', 'smath-set'],
  ['math', '求函数 f(x)＝x³－3x 的导数与单调区间、极值', 'smath-deriv'],
  ['math', '已知椭圆 x²/25＋y²/9＝1，求离心率', 'smath-conic'],
  ['math', '在△ABC 中，已知 a＝3，b＝5，C＝120°，求 c', 'smath-trig'],
  ['chinese', '补写出下列名篇名句中的空缺部分', 'schn-dictation'],
  ['chinese', '阅读下面的材料，自选角度，写一篇议论文，明确立意', 'schn-writing'],
  ['chinese', '下列各句中，加点的成语使用不正确的一项是', 'schn-lang'],
  ['chinese', '把下面的文言句子翻译成现代汉语，注意实词与断句', 'schn-classic'],
  ['chinese', '赏析这首诗的意象、意境与表达技巧', 'schn-poem'],
  ['english', 'The book which I borrowed yesterday is interesting. 定语从句关系词', 'seng-clause'],
  ['english', '语法填空：用括号中单词的适当形式填空', 'seng-grammarfill'],
  ['english', '阅读短文，选择最佳标题 main idea', 'seng-reading'],
  ['english', 'If I were you, I would accept the offer. 虚拟语气', 'seng-modal'],
  ['physics', '汽车以 10 m/s 刹车做匀减速直线运动，求位移', 'sphy-kinematics'],
  ['physics', '木块放在水平面上，求静摩擦力与动摩擦因数', 'sphy-force'],
  ['physics', '连接体整体法与隔离法求加速度和牛顿第二定律', 'sphy-newton'],
  ['physics', '平抛运动的水平射程与匀速圆周运动向心力', 'sphy-curve'],
  ['physics', '由动能定理和机械能守恒求落地动能', 'sphy-energy'],
  ['physics', '完全非弹性碰撞动量守恒与冲量计算', 'sphy-momentum'],
  ['physics', '平行板电容器断开电源增大板距场强变化', 'sphy-field'],
  ['physics', '闭合电路欧姆定律求电源电动势与路端电压', 'sphy-circuit'],
  ['physics', '导体棒垂直切割磁感线求感应电动势与变压器', 'sphy-em'],
  ['physics', '打点计时器纸带逐差法与伏安法测电阻外接法', 'sphy-exp'],
  ['chemistry', '标准状况下 11.2 L CO₂ 的物质的量与阿伏加德罗常数 NA 计算', 'schem-mole'],
  ['chemistry', '配平该氧化还原反应方程式，指出还原剂与转移电子数', 'schem-redox'],
  ['chemistry', '短周期元素在元素周期表中原子半径与金属性比较', 'schem-periodic'],
  ['chemistry', '可逆反应达到化学平衡后，增大压强平衡常数与转化率变化', 'schem-equilibrium'],
  ['chemistry', '锌铜原电池负极电极反应式与电解池阳极放电顺序', 'schem-electro'],
  ['biology', '比较蓝细菌（原核细胞）与洋葱表皮细胞在核糖体和细胞壁上的区别', 'sbio-cell'],
  ['biology', '探究光合作用光反应与暗反应中净光合速率与细胞呼吸速率', 'sbio-metabolism'],
  ['biology', '观察有丝分裂后期与减数第一次分裂同源染色体分离', 'sbio-division'],
  ['biology', '根据遗传系谱图与孟德尔分离定律计算患病概率和自由组合比例', 'sbio-genetics'],
  ['biology', '人体血糖调节中胰岛素与胰高血糖素的拮抗及神经体液调节', 'sbio-regulation'],
]
for (const [subject, text, expected] of seniorCases) {
  const got = suggestKp(subject as 'math' | 'chinese' | 'english' | 'physics' | 'chemistry' | 'biology', text, 'senior')
  if (got !== expected) fail(`senior matcher [${subject}] "${text.slice(0, 16)}" → ${got}, expected ${expected}`)
}
const seniorKps = getAllKpsInOrder('senior')
if (seniorKps.length !== 45) fail(`getAllKpsInOrder('senior') = ${seniorKps.length}`)
for (const kp of seniorKps) {
  const cfg = buildSingleKpConfig(empty, kp.id, 'lesson')
  if (!cfg.questions || cfg.questions.length < 3) fail(`senior lesson config ${kp.id} only ${cfg.questions?.length} questions`)
  for (const q of cfg.questions ?? []) {
    if (q.kpId !== kp.id) fail(`senior lesson question kp mismatch ${q.kpId}`)
    if (!isAnswerCorrect(q, q.answer)) fail(`senior lesson answer rejected: ${q.stem.slice(0, 30)}`)
  }
}
const restartedSenior = restartConfig(empty, { mode: 'review', title: 't', subject: 'mixed', kpId: 'sphy-force', count: 0 })
if (stageOfKp(restartedSenior.kpId) !== 'senior') fail(`restartConfig review fallback wrong: ${restartedSenior.kpId}`)

// Retry & weekly report
const retryCfg = buildRetryConfig(seed, seed.wrongs.slice(0, 3))
if (!retryCfg) fail('buildRetryConfig(seed) returned null')
else {
  if (retryCfg.mode !== 'review') fail('retry config mode should be review')
  if (!retryCfg.questions?.length) fail('retry config has no questions')
  if (!retryCfg.questions?.every((q) => Boolean(q.originWrongId))) fail('retry questions missing originWrongId')
  if (retryCfg.retryWrongIds?.length !== 3) fail('retryWrongIds mismatch')
  const retryRestart = restartConfig(seed, retryCfg)
  if (!retryRestart.retryWrongIds?.length) fail('restartConfig should keep retry config')
}
const weekly = computeWeeklyReport(seed)
if (weekly.attempts < 0 || (weekly.accuracy !== null && (weekly.accuracy < 0 || weekly.accuracy > 100))) fail('weekly accuracy out of range')
if (!weekly.advice.length) fail('weekly advice empty')
ok('senior 6-subject matcher / practice configs / weekly report checked')

// 5c. File import text pipeline
const cleanedCjk = cleanText('三 、 解 答题 (本 题 共 10 分 )')
if (cleanedCjk !== '三、解答题(本题共10分)') fail(`cleanText CJK spacing → "${cleanedCjk}"`)
if (cleanText('My sister (buy) a new dress two days ago.') !== 'My sister (buy) a new dress two days ago.') fail('cleanText broke English spacing')
const ocrLines = [
  { text: '三 、 解 答题 (本 题 共 10 分 )' },
  { text: '1. 已 知 集合 A={x|xz -3x-4<0)，B={x|x>1)则 AnB= ()' },
  { text: 'A.(14) B.(-14) C. (+cl) D(-1， +oco)' },
  { text: '2. 质量为 2 kg 的物体做匀加速直线运动，加速度为 3 m/s²，合力多大？' },
  { text: '二 、 填 空 题' },
  { text: '3. My sister (buy) a new dress two days ago.' },
  { text: '1. A 2. B 3. C 4. D' },
]
const blocks = groupQuestionBlocks(ocrLines)
if (blocks.length !== 3) fail(`groupQuestionBlocks expected 3 blocks, got ${blocks.length}`)
const merged = parseOptionsText('A.能否取得好成绩，关键在于努力。B.通过这次实践活动，让我增长了见识。C.我们要养成认真思考的好习惯。D.他大约花了整整两个小时才完成作业。')
if (!merged || merged.length !== 4) fail(`parseOptionsText merged options → ${merged?.length}`)
const bare = parseWrongBlock('下列句子没有语病的一项是( )\nA.能否取得好成绩，关键在于努力。B.通过这次实践活动，让我增长了见识。', 0, 'senior')
if (bare.type !== 'choice' || bare.options?.length !== 2 || bare.stem.includes('A.')) fail(`bare choice block wrong`)
if (detectSubject('已知集合A={x|xz -3x-4<0)，B={x|x>1)则AnB= ()') !== 'math') fail('detectSubject misclassified math')
if (detectSubject('下列句子没有语病的一项是( )\nA.能否取得好成绩，关键在于努力。') !== 'chinese') fail('detectSubject misclassified chinese')
if (detectSubject('一物体以 4 m/s 的初速度做匀加速直线运动，加速度 2 m/s²，求 3 s 后位移') !== 'physics') fail('detectSubject misclassified physics')
if (detectSubject('电源电动势 12 V、内阻 2 Ω，外接电阻 4 Ω，求路端电压') !== 'physics') fail('detectSubject misclassified physics circuit')
if (detectSubject('标准状况下 11.2 L NH₃ 的物质的量是多少？涉及氧化还原转移电子数') !== 'chemistry') fail('detectSubject misclassified chemistry')
if (detectSubject('某二倍体生物减数分裂产生配子时同源染色体分离，符合孟德尔遗传定律') !== 'biology') fail('detectSubject misclassified biology')
const plainBlocks = groupQuestionBlocks([{ text: '没有题号的一段文字，只有一道题。' }])
if (plainBlocks.length !== 1) fail(`unnumbered text should be one block`)
ok('file-import text pipeline checked (incl. physics, chemistry, biology detection)')

// 5d. Dedupe & reflection worksheet
const sampleWrong = seed.wrongs[0]
const exactDup = findDuplicateWrong(`1. ${sampleWrong.stem}`, seed.wrongs)
if (!exactDup || exactDup.wrong.id !== sampleWrong.id || exactDup.similarity < 0.95) {
  fail(`findDuplicateWrong failed on exact stem: ${exactDup?.similarity}`)
}
const selfExcluded = findDuplicateWrong(sampleWrong.stem, seed.wrongs, sampleWrong.id)
if (selfExcluded && selfExcluded.wrong.id === sampleWrong.id) fail('findDuplicateWrong failed to exclude self id')
const ocrNoisySim = stemSimilarity(
  '汽车以 10 m/s 的初速度刹车，加速度大小为 2 m/s²，位移是多少？',
  '1. 汽车以10m/s的初速度刹车，加速度大小为2m/s²，位移是多少',
)
if (ocrNoisySim < 0.9) fail(`stemSimilarity too low: ${ocrNoisySim}`)
const unrelatedDup = findDuplicateWrong('求函数 f(x) = ln x + x² 在 x=1 处的切线方程。', seed.wrongs)
if (unrelatedDup) fail(`findDuplicateWrong false positive: ${unrelatedDup.similarity}`)
const wsWithRefl = buildWorksheetHtml([{ ...sampleWrong, reflection: '下次一定先圈出单位' }], { stage: 'senior', subject: 'all' })
if (!wsWithRefl.includes('toggle-reflections') || !wsWithRefl.includes('下次一定先圈出单位')) {
  fail('worksheet missing reflection toggle/text')
}
const wsNoRefl = buildWorksheetHtml([{ ...sampleWrong, reflection: undefined }], { stage: 'senior', subject: 'all' })
if (wsNoRefl.includes('id="toggle-reflections"')) fail('worksheet showed reflection toggle when no reflection exists')

const csv = buildWrongsCsv(seed.wrongs)
if (!csv.startsWith('\uFEFF')) fail('csv missing UTF-8 BOM')
if (!csv.includes('自定义标签') || !csv.includes('反思笔记')) fail('csv headers missing tags or reflection')
if (!csv.includes('高频易错') || !csv.includes('期中')) fail('csv missing seed custom tags')
if (!csv.includes('刹车题第一步永远先算')) fail('csv missing reflection note')
ok('dedupe, reflection worksheet & CSV export checked')

// 5e. Custom timed quiz builder
const mixedQuiz = buildCustomQuizConfig(seed, { subject: 'all', count: 10, difficulty: 0, timeLimitMin: 15 })
if (mixedQuiz.mode !== 'practice' || mixedQuiz.subject !== 'mixed') fail(`mixedQuiz meta wrong: ${mixedQuiz.mode}/${mixedQuiz.subject}`)
if ((mixedQuiz.questions?.length ?? 0) !== 10) fail(`mixedQuiz expected 10 questions, got ${mixedQuiz.questions?.length}`)
if (mixedQuiz.timeLimitSec !== 900) fail(`mixedQuiz timeLimitSec wrong: ${mixedQuiz.timeLimitSec}`)
const uniqueQuizSubjects = new Set((mixedQuiz.questions ?? []).map((q) => q.subject))
if (uniqueQuizSubjects.size < 5) fail(`mixedQuiz should cover at least 5 of 6 subjects, got ${Array.from(uniqueQuizSubjects).join(',')}`)
const chemQuiz = buildCustomQuizConfig(seed, { subject: 'chemistry', count: 5, difficulty: 0, timeLimitMin: 10 })
if (chemQuiz.subject !== 'chemistry' || chemQuiz.timeLimitSec !== 600 || !(chemQuiz.questions ?? []).every((q) => q.subject === 'chemistry')) fail('chemQuiz meta/questions wrong')
const bioQuiz = buildCustomQuizConfig(seed, { subject: 'biology', count: 5, difficulty: 0, timeLimitMin: 10 })
if (bioQuiz.subject !== 'biology' || bioQuiz.timeLimitSec !== 600 || !(bioQuiz.questions ?? []).every((q) => q.subject === 'biology')) fail('bioQuiz meta/questions wrong')
const phyQuiz = buildCustomQuizConfig(seed, { subject: 'physics', count: 6, difficulty: 2, timeLimitMin: 0 })
if (phyQuiz.subject !== 'physics' || phyQuiz.timeLimitSec !== undefined) fail('phyQuiz meta wrong')
if ((phyQuiz.questions?.length ?? 0) !== 6) fail(`phyQuiz expected 6 questions, got ${phyQuiz.questions?.length}`)
if (!(phyQuiz.questions ?? []).every((q) => q.subject === 'physics')) fail('phyQuiz leaked non-physics question')
const phyRestart = restartConfig(seed, phyQuiz)
if (phyRestart.quizSpec?.subject !== 'physics' || phyRestart.questions?.length !== 6) fail('restartConfig lost quizSpec')
ok('custom timed quiz builder checked')

console.log(failures ? `\n${failures} FAILURES` : '\nALL LOGIC CHECKS PASSED')
process.exit(failures ? 1 : 0)
