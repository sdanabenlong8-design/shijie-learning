import { BUNDLES, KNOWLEDGE_POINTS, KP_MAP, BANK_MAP, getKp, getKpLabel, getSubjectKpsInOrder, stageOfKp, getStageKpCount, getAllKpsInOrder } from '../src/data/curriculum'
import { generateQuestions, recommendedCount } from '../src/lib/generator'
import { isAnswerCorrect } from '../src/lib/grading'
import { parseBatchText, BATCH_EXAMPLE, suggestKp, detectSubject, parseOptionsText, parseWrongBlock } from '../src/lib/matcher'
import { cleanText, groupQuestionBlocks } from '../src/lib/textLayout'
import { computeKpStat, computeSubjectStat, getLevelInfo, getXp, getBadges, getUpcomingReviews } from '../src/lib/analytics'
import { buildReviewConfig, buildSingleKpConfig, restartConfig, buildRetryConfig } from '../src/lib/practice'
import { computeWeeklyReport } from '../src/lib/weekly'
import { findDuplicateWrong, stemSimilarity } from '../src/lib/dedupe'
import { buildWorksheetHtml } from '../src/lib/worksheet'
import { createSeedState, createEmptyState } from '../src/lib/seed'
import { SUBJECT_ORDER, ERROR_REASONS, modulesOfStage } from '../src/data/subjects'
import type { Stage } from '../src/types'

let failures = 0
const fail = (msg: string) => { failures++; console.log('FAIL | ' + msg) }
const ok = (msg: string) => console.log('ok   | ' + msg)

// 1. Curriculum integrity
const primaryCount = BUNDLES.filter((b) => (b.kp.stage ?? 'primary') === 'primary').length
const seniorCount = BUNDLES.filter((b) => b.kp.stage === 'senior').length
if (primaryCount !== 18) fail(`expected 18 primary kps, got ${primaryCount}`)
if (seniorCount !== 25) fail(`expected 25 senior kps, got ${seniorCount}`)
if (getStageKpCount('primary') !== primaryCount || getStageKpCount('senior') !== seniorCount) fail('stage kp count mismatch')
if (new Set(KNOWLEDGE_POINTS.map((k) => k.id)).size !== KNOWLEDGE_POINTS.length) fail('duplicate kp ids')
for (const kp of KNOWLEDGE_POINTS) {
  const bank = BANK_MAP[kp.id]
  const stage: Stage = kp.stage ?? 'primary'
  if (!bank || bank.length < 3) fail(`${kp.id} bank too small`)
  if (!kp.knowledge.core.length || !kp.knowledge.method.length || !kp.knowledge.pitfalls.length || !kp.knowledge.tip) fail(`${kp.id} knowledge incomplete`)
  if (!kp.example.steps.length || !kp.example.answer) fail(`${kp.id} example incomplete`)
  if (!getSubjectKpsInOrder(kp.subject, stage).some((k) => k.id === kp.id)) fail(`${kp.id} missing from subject order`)
  if (!modulesOfStage(kp.subject, stage).includes(kp.module)) fail(`${kp.id} module ${kp.module} not in stage module list`)
  if (stageOfKp(kp.id) !== stage) fail(`${kp.id} stageOfKp mismatch`)
}
ok(`curriculum integrity checked (primary ${primaryCount}, senior ${seniorCount})`)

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

// 3. Generated questions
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
    if (!q.hints || q.hints.length < 3 || q.hints.some((h) => !h)) fail(`${kp.id} bad hints in "${q.stem.slice(0, 26)}"`)
    if (!q.steps || q.steps.length < 2 || q.steps.some((s) => !s.title || !s.content)) fail(`${kp.id} bad steps in "${q.stem.slice(0, 26)}"`)
    if (!q.explanation) fail(`${kp.id} no explanation in "${q.stem.slice(0, 26)}"`)
    if (/NaN|undefined|Infinity/.test(JSON.stringify(q))) fail(`${kp.id} bad number in "${q.stem.slice(0, 30)}"`)
    const dump = JSON.stringify(q)
    if (/＝-\d|×-\d|÷-\d|＋-\d/.test(dump)) fail(`${kp.id} negative number in explanation: ${q.stem.slice(0, 30)}`)
    if (kp.subject === 'math' && /\d+\.\d+\s*(人|页|本|棵|名|个|张|支|条)/.test(q.stem + dump)) fail(`${kp.id} non-integer count: ${q.stem}`)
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
      if (!Number.isFinite(num)) {
        // fraction answer allowed
        if (!/^-?\d+\/\d+$/.test(q.answer)) fail(`${kp.id} numeric fill with non numeric answer: ${q.answer} :: ${q.stem}`)
      }
    }
  }
}
ok(`generated questions checked: ${genCount}`)

// 4. Matcher
const parsed = parseBatchText(BATCH_EXAMPLE)
if (parsed.length < 2) fail(`batch example parsed only ${parsed.length}`)
for (const p of parsed) {
  if (!p.kpId || !Boolean(KP_MAP[p.kpId])) fail(`batch item has invalid kpId: ${p.kpId}`)
  if (!p.stem) fail('batch item empty stem')
  if (!p.correctAnswer) fail(`batch item missing correct answer: ${p.stem.slice(0, 20)}`)
  console.log(`      parsed [${p.subject}] ${getKpLabel(p.kpId)} | ${p.stem.slice(0, 30)} | ans=${p.correctAnswer} | type=${p.type}`)
}
ok(`batch example parsed ${parsed.length} items`)

// 5. Analytics & seed
const seed = createSeedState()
if (seed.wrongs.length !== 13) fail(`seed wrongs ${seed.wrongs.length}`)
for (const w of seed.wrongs) {
  if (!Boolean(KP_MAP[w.kpId])) fail(`seed wrong ${w.id} bad kpId ${w.kpId}`)
  if (KP_MAP[w.kpId]!.subject !== w.subject) fail(`seed wrong ${w.id} subject mismatch`)
}
for (const a of seed.attempts) if (!Boolean(KP_MAP[a.kpId])) fail(`seed attempt ${a.id} bad kpId ${a.kpId}`)
for (const s of SUBJECT_ORDER) {
  const st = computeSubjectStat(seed, s)
  if (st.score === null || st.score < 0 || st.score > 100) fail(`subject ${s} score ${st.score}`)
  for (const k of st.kps) {
    if (!Number.isFinite(k.score) || k.score < 0 || k.score > 100) fail(`kp ${k.kp.id} score ${k.score}`)
  }
}
const empty = createEmptyState({ childName: '测试', grade: '五年级' })
for (const s of SUBJECT_ORDER) {
  const st = computeSubjectStat(empty, s)
  if (st.score !== null) fail(`empty subject ${s} score should be null, got ${st.score}`)
  for (const k of st.kps) if (k.hasData) fail(`empty kp ${k.kp.id} hasData true`)
}
const kpStat = computeKpStat(seed, getKp('math-word'))
console.log(`      math-word score=${kpStat.score} level=${kpStat.level.label} wrong=${kpStat.wrongCount} pending=${kpStat.pendingCount}`)
const lvl = getLevelInfo(getXp(seed))
console.log(`      seed xp=${getXp(seed)} ${lvl.name} progress=${lvl.progress}%`)
const badges = getBadges(seed)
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
const single = buildSingleKpConfig(empty, 'math-word', 'lesson')
if (!single.questions?.length) fail('lesson config empty')
// 5b. Senior stage: matcher, isolation, practice configs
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
]
for (const [subject, text, expected] of seniorCases) {
  const got = suggestKp(subject as 'math' | 'chinese' | 'english', text, 'senior')
  if (got !== expected) fail(`senior matcher [${subject}] "${text.slice(0, 16)}" → ${got}, expected ${expected}`)
}
const seniorKps = getAllKpsInOrder('senior')
if (seniorKps.length !== 25) fail(`getAllKpsInOrder('senior') = ${seniorKps.length}`)
const emptySenior = createEmptyState({ childName: '测试', grade: '高一', stage: 'senior' })
for (const s of SUBJECT_ORDER) {
  const st = computeSubjectStat(emptySenior, s, 'senior')
  if (st.score !== null) fail(`empty senior ${s} score should be null`)
  const prim = computeSubjectStat(seed, s, 'senior')
  if (prim.score !== null) fail(`primary seed leaked into senior ${s}: score=${prim.score}`)
  if (!st.kps.length) fail(`senior ${s} has no kps`)
}
for (const kp of seniorKps) {
  const cfg = buildSingleKpConfig(emptySenior, kp.id, 'lesson')
  if (!cfg.questions || cfg.questions.length < 3) fail(`senior lesson config ${kp.id} only ${cfg.questions?.length} questions`)
  for (const q of cfg.questions ?? []) {
    if (q.kpId !== kp.id) fail(`senior lesson question kp mismatch ${q.kpId}`)
    if (!isAnswerCorrect(q, q.answer)) fail(`senior lesson answer rejected: ${q.stem.slice(0, 30)}`)
  }
}
const restartedSenior = restartConfig(emptySenior, { mode: 'review', title: 't', subject: 'mixed', kpId: 'smath-set', count: 0 })
if (stageOfKp(restartedSenior.kpId) !== 'senior') fail(`restartConfig review fallback left senior stage: ${restartedSenior.kpId}`)
const restartedPrimary = restartConfig(empty, { mode: 'review', title: 't', subject: 'mixed', kpId: 'math-word', count: 0 })
if (stageOfKp(restartedPrimary.kpId) !== 'primary') fail(`restartConfig review fallback left primary stage: ${restartedPrimary.kpId}`)

// 错题重练 & 学习周报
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
if (weekly.attempts > 0 && weekly.accuracy === null) fail('weekly accuracy missing when attempts exist')
ok('senior stage matcher / isolation / practice configs checked')

// 5c. File import text pipeline (OCR / PDF / Word cleanup, question splitting)
const cleanedCjk = cleanText('三 、 解 答题 (本 题 共 10 分 )')
if (cleanedCjk !== '三、解答题(本题共10分)') fail(`cleanText CJK spacing → "${cleanedCjk}"`)
if (cleanText('My sister (buy) a new dress two days ago.') !== 'My sister (buy) a new dress two days ago.') fail('cleanText broke English spacing')
const ocrLines = [
  { text: '三 、 解 答题 (本 题 共 10 分 )' },
  { text: '1. 已 知 集合 A={x|xz -3x-4<0)，B={x|x>1)则 AnB= ()' },
  { text: 'A.(14) B.(-14) C. (+cl) D(-1， +oco)' },
  { text: '2. 一 根 强 子 长 120 米 ， 第 一 次 用 去 全 长 的 1/3， 还 剩 多 少 米 ?' },
  { text: '二 、 填 空 题' },
  { text: '3. My sister (buy) a new dress two days ago.' },
  { text: '1. A 2. B 3. C 4. D' },
]
const blocks = groupQuestionBlocks(ocrLines)
if (blocks.length !== 3) fail(`groupQuestionBlocks expected 3 blocks, got ${blocks.length}: ${blocks.map((b) => b.text.slice(0, 14)).join(' | ')}`)
if (blocks[0] && (blocks[0].number !== 1 || /解答题/.test(blocks[0].text))) fail(`first block header/num wrong: ${blocks[0].text.slice(0, 30)}`)
if (blocks[1] && /填空题/.test(blocks[1].text)) fail('section header leaked into previous block')
if (blocks[2] && blocks[2].text !== 'My sister (buy) a new dress two days ago.') fail(`third block text: ${blocks[2]?.text}`)
const merged = parseOptionsText('A.能否取得好成绩，关键在于努力。B.通过这次实践活动，让我增长了见识。C.我们要养成认真思考的好习惯。D.他大约花了整整两个小时才完成作业。')
if (!merged || merged.length !== 4) fail(`parseOptionsText merged options → ${merged?.length}`)
const bare = parseWrongBlock('下列句子没有语病的一项是( )\nA.能否取得好成绩，关键在于努力。B.通过这次实践活动，让我增长了见识。', 0, 'senior')
if (bare.type !== 'choice' || bare.options?.length !== 2 || bare.stem.includes('A.')) fail(`bare choice block wrong: type=${bare.type} options=${bare.options?.length} stem=${bare.stem.slice(0, 30)}`)
if (detectSubject('已知集合A={x|xz -3x-4<0)，B={x|x>1)则AnB= ()') !== 'math') fail('detectSubject misclassified math with latin letters')
if (detectSubject('下列句子没有语病的一项是( )\nA.能否取得好成绩，关键在于努力。') !== 'chinese') fail('detectSubject misclassified chinese choice question')
const seniorFallback = suggestKp('math', '一根绳子长 120 米，第一次用去全长的 1/3，还剩多少米？', 'senior')
if (stageOfKp(seniorFallback) !== 'senior') fail(`senior math fallback left senior stage: ${seniorFallback}`)
const plainBlocks = groupQuestionBlocks([{ text: '没有题号的一段文字，只有一道题。' }])
if (plainBlocks.length !== 1) fail(`unnumbered text should be one block, got ${plainBlocks.length}`)
ok('file-import text pipeline checked (cleanup / splitting / merged options / subject detection)')

// 5d. Dedupe & reflection worksheet
const sampleWrong = seed.wrongs[0]
const exactDup = findDuplicateWrong(`1. ${sampleWrong.stem}`, seed.wrongs)
if (!exactDup || exactDup.wrong.id !== sampleWrong.id || exactDup.similarity < 0.95) {
  fail(`findDuplicateWrong failed on exact stem with number prefix: ${exactDup?.similarity}`)
}
const selfExcluded = findDuplicateWrong(sampleWrong.stem, seed.wrongs, sampleWrong.id)
if (selfExcluded && selfExcluded.wrong.id === sampleWrong.id) fail('findDuplicateWrong failed to exclude self id')
const ocrNoisySim = stemSimilarity(
  '一根绳子长 120 米，第一次用去全长的 1/3，还剩多少米？',
  '1. 一根绳子长120米，第一次用去全长的1/3，还剩多少米',
)
if (ocrNoisySim < 0.9) fail(`stemSimilarity too low for punctuation/space diff: ${ocrNoisySim}`)
const unrelatedDup = findDuplicateWrong('求函数 f(x) = ln x + x² 在 x=1 处的切线方程。', seed.wrongs)
if (unrelatedDup) fail(`findDuplicateWrong false positive: ${unrelatedDup.similarity}`)
const wsWithRefl = buildWorksheetHtml([{ ...sampleWrong, reflection: '下次一定先圈出单位' }], { stage: 'primary', subject: 'all' })
if (!wsWithRefl.includes('toggle-reflections') || !wsWithRefl.includes('下次一定先圈出单位')) {
  fail('worksheet missing reflection toggle/text')
}
const wsNoRefl = buildWorksheetHtml([{ ...sampleWrong, reflection: undefined }], { stage: 'primary', subject: 'all' })
if (wsNoRefl.includes('id="toggle-reflections"')) fail('worksheet showed reflection toggle when no reflection exists')
ok('dedupe & reflection worksheet checked')

ok('analytics / seed / practice configs checked')

console.log(failures ? `\n${failures} FAILURES` : '\nALL LOGIC CHECKS PASSED')
process.exit(failures ? 1 : 0)
