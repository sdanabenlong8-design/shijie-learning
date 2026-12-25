import type { Difficulty, QuestionDraft } from '../types'
import { formatNumber, pickOne, randInt, shuffle } from './mathHelpers'

type Generator = () => QuestionDraft

function numDraft(
  stem: string,
  answer: string,
  hints: string[],
  steps: { title: string; content: string }[],
  explanation: string,
  errorType: QuestionDraft['errorType'],
  difficulty: Difficulty,
  extra: Partial<QuestionDraft> = {},
): QuestionDraft {
  return {
    type: 'fill',
    stem,
    answer,
    accepted: [answer],
    hints,
    steps,
    explanation,
    errorType,
    difficulty,
    numeric: true,
    ...extra,
  }
}

function choiceDraft(
  stem: string,
  correct: string,
  wrongs: string[],
  hints: string[],
  steps: { title: string; content: string }[],
  explanation: string,
  errorType: QuestionDraft['errorType'],
  difficulty: Difficulty,
): QuestionDraft {
  const options = shuffle([correct, ...wrongs])
  const answer = String.fromCharCode(65 + options.indexOf(correct))
  return {
    type: 'choice',
    stem,
    options,
    answer,
    hints,
    steps,
    explanation,
    errorType,
    difficulty,
  }
}

/* ------------------------------- Chemistry ------------------------------- */

function genMoleVolume(): QuestionDraft {
  const gas = pickOne(['CO₂', 'O₂', 'N₂', 'CH₄', 'H₂'])
  const mult = pickOne([0.25, 0.5, 0.75, 1, 1.5, 2, 2.5])
  const vol = formatNumber(mult * 22.4, 2)
  const ans = formatNumber(mult, 2)
  return numDraft(
    `标准状况下，${vol} L ${gas} 气体的物质的量为 ____ mol。`,
    ans,
    [
      '先确认气体在标准状况下满足 Vₘ = 22.4 L/mol。',
      `列出公式 n = V / Vₘ，代入 V = ${vol} L。`,
      `计算 ${vol} ÷ 22.4 即可。`,
    ],
    [
      { title: '确认条件', content: `标准状况下 ${gas} 为气体，Vₘ = 22.4 L/mol。` },
      { title: '代入计算', content: `n = ${vol} / 22.4 = ${ans} mol。` },
    ],
    '标准状况下气体物质的量 n = V / 22.4。',
    '计算粗心',
    1,
    { unit: 'mol' },
  )
}

function genDilution(): QuestionDraft {
  const c1 = pickOne([2, 3, 4, 5, 6])
  const v1 = pickOne([50, 100, 150, 200])
  const factor = pickOne([2, 4, 5, 10])
  const v2 = v1 * factor
  const c2 = formatNumber(c1 / factor, 3)
  return numDraft(
    `将 ${v1} mL ${c1} mol/L 的 NaCl 溶液加水稀释至 ${v2} mL，稀释后浓度为 ____ mol/L。`,
    c2,
    [
      '稀释前后溶质的物质的量守恒：c₁V₁ = c₂V₂。',
      `两端体积单位都是 mL，可以直接代入：${c1} × ${v1} = c₂ × ${v2}。`,
      `计算 c₂ = ${c1} ÷ ${factor}。`,
    ],
    [
      { title: '列稀释守恒式', content: `c₁V₁ = c₂V₂ → ${c1} × ${v1} = c₂ × ${v2}。` },
      { title: '求解 c₂', content: `c₂ = ${c1} / ${factor} = ${c2} mol/L。` },
    ],
    '稀释溶液时体积扩大几倍，浓度就变为原来的几分之一。',
    '计算粗心',
    1,
    { unit: 'mol/L' },
  )
}

function genRedoxElectron(): QuestionDraft {
  const item = pickOne([
    { eq: 'Fe + Cu²⁺ ＝ Fe²⁺ + Cu', product: 'Cu', perMol: 2 },
    { eq: 'Zn + 2H⁺ ＝ Zn²⁺ + H₂↑', product: 'H₂', perMol: 2 },
    { eq: '2Na₂O₂ + 2H₂O ＝ 4NaOH + O₂↑', product: 'O₂', perMol: 2 },
    { eq: 'Mg + 2Ag⁺ ＝ Mg²⁺ + 2Ag', product: 'Ag', perMol: 1 },
  ])
  const n = randInt(1, 4)
  const ans = String(n * item.perMol)
  return numDraft(
    `在反应 ${item.eq} 中，每生成 ${n} mol ${item.product}，转移电子的物质的量为 ____ mol。`,
    ans,
    [
      '先判断生成该产物时对应元素的化合价变化。',
      `每生成 1 mol ${item.product} 转移 ${item.perMol} mol 电子。`,
      `乘以生成的物质的量 ${n} mol 即可。`,
    ],
    [
      { title: '找变价电子数', content: `每生成 1 mol ${item.product} 转移 ${item.perMol} mol 电子。` },
      { title: '按比例放大', content: `${n} × ${item.perMol} = ${ans} mol 电子。` },
    ],
    '电子转移只算“得”或“失”其中一侧，切忌两边重复相加。',
    '方法不当',
    2,
    { unit: 'mol' },
  )
}

function genRedoxRole(): QuestionDraft {
  const cases = [
    { stem: '下列关于氧化剂的说法正确的是（  ）', ok: '化合价降低，得到电子，发生还原反应', bad: ['化合价升高，失去电子', '本身被氧化', '在反应中起还原作用'] },
    { stem: '下列关于还原剂的说法正确的是（  ）', ok: '化合价升高，失去电子，发生氧化反应', bad: ['化合价降低，得到电子', '本身被还原', '在反应中起氧化作用'] },
  ]
  const c = pickOne(cases)
  return choiceDraft(
    c.stem,
    c.ok,
    c.bad,
    [
      '回忆口诀：“升失氧还原剂，降得还氧化剂”。',
      '氧化剂使对方被氧化，自己被还原（得电子）。',
      '还原剂使对方被还原，自己被氧化（失电子）。',
    ],
    [
      { title: '对照口诀', content: '升失氧作还原剂；降得还作氧化剂。' },
      { title: '锁定答案', content: `正确表述为「${c.ok}」。` },
    ],
    '牢记“升失氧、降得还”，概念题即可秒答。',
    '概念不清',
    1,
  )
}

function genPeriodicRadius(): QuestionDraft {
  const group = pickOne([
    { list: 'O²⁻、F⁻、Na⁺、Mg²⁺', big: 'O²⁻', others: ['F⁻', 'Na⁺', 'Mg²⁺'], z: 'O(8) < F(9) < Na(11) < Mg(12)', e: 10 },
    { list: 'S²⁻、Cl⁻、K⁺、Ca²⁺', big: 'S²⁻', others: ['Cl⁻', 'K⁺', 'Ca²⁺'], z: 'S(16) < Cl(17) < K(19) < Ca(20)', e: 18 },
    { list: 'N³⁻、O²⁻、F⁻、Na⁺', big: 'N³⁻', others: ['O²⁻', 'F⁻', 'Na⁺'], z: 'N(7) < O(8) < F(9) < Na(11)', e: 10 },
  ])
  return choiceDraft(
    `下列 ${group.e} 电子微粒（${group.list}）中，半径最大的是（  ）`,
    group.big,
    group.others,
    [
      `这四种微粒核外电子数均为 ${group.e}，电子层结构相同。`,
      '电子层数相同时适用“序大径小”规律。',
      '原子序数越小，核对电子的吸引越弱，半径越大。',
    ],
    [
      { title: '比较核电荷数', content: `${group.z}。` },
      { title: '序大径小', content: `${group.big} 核电荷数最小，故半径最大。` },
    ],
    '等电子微粒，核电荷数越小，半径越大。',
    '概念不清',
    1,
  )
}

function genPeriodicShell(): QuestionDraft {
  const ratio = pickOne([
    { name: '氧（O）', z: 8, k: 2, desc: '最外层电子数是次外层电子数的 3 倍' },
    { name: '碳（C）', z: 6, k: 2, desc: '最外层电子数是次外层电子数的 2 倍' },
    { name: '硫（S）', z: 16, k: 8, desc: '有 3 个电子层且最外层电子数为 6' },
    { name: '镁（Mg）', z: 12, k: 8, desc: '有 3 个电子层且最外层电子数为 2' },
    { name: '磷（P）', z: 15, k: 8, desc: '有 3 个电子层且最外层电子数为 5' },
  ])
  return numDraft(
    `某短周期元素 ${ratio.desc}，则该元素的原子序数为 ____。`,
    String(ratio.z),
    [
      '先写出该元素各电子层的电子排布。',
      `第一层为 2，若三层则第二层为 8。`,
      `把各层电子数相加即可得出原子序数 ${ratio.z}。`,
    ],
    [
      { title: '推出排布', content: `结合条件确定其为 ${ratio.name}。` },
      { title: '求和得序数', content: `核外电子总数等于质子数（原子序数）＝ ${ratio.z}。` },
    ],
    '原子中：原子序数＝核电荷数＝质子数＝核外电子数。',
    '记忆不牢',
    1,
  )
}

function genReactionRate(): QuestionDraft {
  const vL = pickOne([2, 4, 5])
  const dt = pickOne([2, 4, 5])
  const rate = pickOne([0.1, 0.2, 0.25, 0.4, 0.5])
  const dn = formatNumber(rate * vL * dt, 2)
  const ans = formatNumber(rate, 2)
  return numDraft(
    `在 ${vL} L 恒容密闭容器中，某气体在 ${dt} min 内物质的量减少 ${dn} mol，则其平均反应速率为 ____ mol/(L·min)。`,
    ans,
    [
      '套用反应速率公式 v = Δc / Δt = Δn / (V·Δt)。',
      `先算浓度变化 Δc = ${dn} / ${vL} mol/L。`,
      `再除以时间 ${dt} min。`,
    ],
    [
      { title: '计算 Δc', content: `Δc = ${dn} / ${vL} = ${formatNumber(Number(dn) / vL, 3)} mol/L。` },
      { title: '计算速率 v', content: `v = Δc / ${dt} = ${ans} mol/(L·min)。` },
    ],
    '计算速率时切记先除容器体积 V 再除时间 Δt。',
    '计算粗心',
    1,
    { unit: 'mol/(L·min)' },
  )
}

function genRateRatio(): QuestionDraft {
  const c1 = pickOne([1, 2])
  const c2 = pickOne([3, 4])
  const v1 = pickOne([0.1, 0.2, 0.3])
  const v2 = formatNumber((v1 * c2) / c1, 2)
  return numDraft(
    `在可逆反应 ${c1 === 1 ? '' : c1}A(g) + B(g) ⇌ ${c2}C(g) 中，测得 v(A) ＝ ${v1} mol/(L·s)，则 v(C) ＝ ____ mol/(L·s)。`,
    v2,
    [
      '同一反应中，各物质的反应速率之比等于化学计量数之比。',
      `v(A) : v(C) = ${c1} : ${c2}。`,
      `计算 v(C) = ${v1} × ${c2} / ${c1}。`,
    ],
    [
      { title: '列计量数比例', content: `v(C) / v(A) = ${c2} / ${c1}。` },
      { title: '求解 v(C)', content: `v(C) = ${v1} × (${c2}/${c1}) = ${v2} mol/(L·s)。` },
    ],
    '比较同一反应在不同条件下的快慢时，应折算为同一物质并统一单位。',
    '计算粗心',
    1,
    { unit: 'mol/(L·s)' },
  )
}

function genAlcoholNa(): QuestionDraft {
  const nMol = pickOne([1, 2, 3, 4])
  const ans = formatNumber(nMol * 0.5, 1)
  return numDraft(
    `将 ${nMol} mol 乙醇（C₂H₅OH）与足量金属钠充分反应，标准状态下生成 H₂ 的物质的量为 ____ mol。`,
    ans,
    [
      '回忆醇羟基与钠的反应：2C₂H₅OH + 2Na → 2C₂H₅ONa + H₂↑。',
      '定量关系：2 mol –OH 生成 1 mol H₂。',
      `计算 ${nMol} ÷ 2 即可。`,
    ],
    [
      { title: '确立比例', content: '2 mol –OH ~ 1 mol H₂。' },
      { title: '代入计算', content: `n(H₂) = ${nMol} / 2 = ${ans} mol。` },
    ],
    '无论是醇羟基还是羧基，每 2 mol 与足量 Na 反应生成 1 mol H₂。',
    '计算粗心',
    1,
    { unit: 'mol' },
  )
}

function genElectroRole(): QuestionDraft {
  const pair = pickOne([
    { cell: 'Zn–Cu–稀硫酸', neg: 'Zn', pos: 'Cu' },
    { cell: 'Fe–Cu–稀硫酸', neg: 'Fe', pos: 'Cu' },
    { cell: 'Mg–Al–稀盐酸', neg: 'Mg', pos: 'Al' },
  ])
  return choiceDraft(
    `在 ${pair.cell} 原电池工作时，下列判断正确的是（  ）`,
    `电子经外电路由 ${pair.neg} 片流向 ${pair.pos} 片`,
    [
      `${pair.pos} 片是负极，发生氧化反应`,
      `溶液中 H⁺ 向 ${pair.neg} 片移动`,
      `${pair.neg} 片质量逐渐增加`,
    ],
    [
      `比较两种金属的活泼性：${pair.neg} > ${pair.pos}。`,
      `活泼金属（${pair.neg}）作负极，失电子质量减小。`,
      '外电路电子从负极流向正极，溶液阳离子移向正极。',
    ],
    [
      { title: '确定正负极', content: `${pair.neg} 更活泼作负极，${pair.pos} 作正极。` },
      { title: '判定流向', content: `电子由 ${pair.neg} → 外电路 → ${pair.pos}，H⁺ 移向 ${pair.pos}。` },
    ],
    '原电池中：电子外电路负→正，阳离子内电路奔正极。',
    '概念不清',
    1,
  )
}

/* -------------------------------- Biology -------------------------------- */

function genAtpBonds(): QuestionDraft {
  const n = randInt(2, 6)
  return numDraft(
    `1 个 ATP 分子含有 2 个特殊的化学键（高能磷酸键），则 ${n} 个 ATP 分子共含有 ____ 个特殊的化学键。`,
    String(n * 2),
    [
      '回忆 ATP 的结构简式：A–P～P～P。',
      '每个 ATP 含有 2 个“～”特殊化学键。',
      `用 ${n} × 2 即可得出总数。`,
    ],
    [
      { title: '单分子计数', content: '1 个 ATP 含 2 个特殊化学键（1 个普通键 A–P）。' },
      { title: '乘法计算', content: `${n} × 2 = ${n * 2} 个。` },
    ],
    'ATP 是细胞生命活动的直接能源物质，结构简式 A–P～P～P。',
    '记忆不牢',
    1,
  )
}

function genTransportType(): QuestionDraft {
  const q = pickOne([
    { sub: 'O₂ 进入肺泡上皮细胞', ans: '自由扩散', bad: ['协助扩散', '主动运输', '胞吞'] },
    { sub: '葡萄糖进入哺乳动物成熟红细胞', ans: '协助扩散', bad: ['自由扩散', '主动运输', '胞吐'] },
    { sub: '小肠上皮细胞逆浓度吸收 K⁺', ans: '主动运输', bad: ['自由扩散', '协助扩散', '胞吞'] },
    { sub: '胰岛 B 细胞分泌胰岛素', ans: '胞吐', bad: ['自由扩散', '协助扩散', '主动运输'] },
  ])
  return choiceDraft(
    `「${q.sub}」对应的物质跨膜/进出细胞方式是（  ）`,
    q.ans,
    q.bad,
    [
      '先判断是否是大分子分泌/摄入（若是则为胞吞或胞吐）。',
      '再判断是否需要消耗 ATP 或逆浓度运输（若是则为主动运输）。',
      '顺浓度不耗能：需蛋白为协助扩散，无蛋白为自由扩散。',
    ],
    [
      { title: '判定依据', content: `结合物质大小、浓度梯度及是否耗能判断。` },
      { title: '得出方式', content: `${q.sub} 属于「${q.ans}」。` },
    ],
    '红细胞吸收葡萄糖是协助扩散，分泌蛋白出细胞是胞吐，这都是高频考点。',
    '概念不清',
    1,
  )
}

function genPhotosynthesisTotal(): QuestionDraft {
  const resp = randInt(2, 6)
  const net = randInt(5, 14)
  return numDraft(
    `某植物黑暗中每小时释放 CO₂ ${resp} mg，光照下每小时从外界吸收 CO₂ ${net} mg，则其总光合速率为 ____ mg/h（以 CO₂ 计）。`,
    String(resp + net),
    [
      `黑暗中释放 CO₂ 速率代表呼吸速率（${resp} mg/h）。`,
      `光照下从外界吸收 CO₂ 速率代表净光合速率（${net} mg/h）。`,
      '总光合速率 ＝ 净光合速率 ＋ 呼吸速率。',
    ],
    [
      { title: '明确关系式', content: '总光合速率 ＝ 净光合速率 ＋ 呼吸速率。' },
      { title: '代入求和', content: `${net} + ${resp} = ${resp + net} mg/h。` },
    ],
    '看题干关键词：“吸收/释放/积累”为净光合，“制造/产生/固定”为总光合。',
    '审题失误',
    1,
    { unit: 'mg/h' },
  )
}

function genLightDarkShift(): QuestionDraft {
  const item = pickOne([
    { cond: '突然停止光照，而 CO₂ 供应不变', ans: 'C₃ 增多，C₅ 减少', bad: ['C₃ 减少，C₅ 增多', '两者同时增多', '两者同时减少'] },
    { cond: '突然降低 CO₂ 浓度，而光照强度不变', ans: 'C₃ 减少，C₅ 增多', bad: ['C₃ 增多，C₅ 减少', '两者同时增多', '两者同时减少'] },
  ])
  return choiceDraft(
    `正在正常进行光合作用的绿叶，若${item.cond}，短时间内叶绿体中 C₃ 与 C₅ 的含量变化是（  ）`,
    item.ans,
    item.bad,
    [
      '先判断光反应（ATP/NADPH）受阻还是 CO₂ 固定受阻。',
      '停光 → C₃ 还原受阻 → C₃ 积累、C₅ 再生受阻。',
      '断碳 → CO₂ 固定受阻 → C₃ 生成减少、C₅ 消耗减少。',
    ],
    [
      { title: '抓受阻环节', content: `分析「${item.cond}」直接影响暗反应哪一步。` },
      { title: '得出变化', content: `故短时间内 ${item.ans}。` },
    ],
    '口诀：停光三升五降，断碳三降五升。',
    '方法不当',
    2,
  )
}

function genTetradCount(): QuestionDraft {
  const pairs = pickOne([4, 6, 8, 10, 12, 23])
  const total = pairs * 2
  return numDraft(
    `某二倍体生物的体细胞中有 ${total} 条染色体，则其减数分裂Ⅰ前期可形成 ____ 个四分体。`,
    String(pairs),
    [
      '1 个四分体由 1 对同源染色体联会形成。',
      `体细胞 ${total} 条染色体共构成 ${total} ÷ 2 对同源染色体。`,
      '因此四分体数目等于同源染色体对数。',
    ],
    [
      { title: '求同源染色体对数', content: `${total} ÷ 2 = ${pairs} 对。` },
      { title: '一一对应四分体', content: `共形成 ${pairs} 个四分体。` },
    ],
    '公式：四分体数＝同源染色体对数＝½ 体细胞染色体数。',
    '计算粗心',
    1,
  )
}

function genDivisionDna(): QuestionDraft {
  const t = randInt(2, 6)
  return numDraft(
    `已知 1 个四分体含 4 个核 DNA 分子，则在某次减数分裂Ⅰ前期视野中有 ${t} 个四分体，它们共含 ____ 个核 DNA 分子。`,
    String(t * 4),
    [
      '1 个四分体 ＝ 2 条染色体 ＝ 4 条染色单体 ＝ 4 个核 DNA。',
      `题目给出有 ${t} 个四分体。`,
      `用 ${t} × 4 计算核 DNA 总数。`,
    ],
    [
      { title: '明确对应关系', content: '1 个四分体含 4 条染色单体，即 4 个核 DNA。' },
      { title: '代入计算', content: `${t} × 4 = ${t * 4} 个。` },
    ],
    '四分体时期染色体已完成复制，存在染色单体时 DNA 数＝单体数。',
    '记忆不牢',
    1,
  )
}

function genSelfingHet(): QuestionDraft {
  const n = randInt(1, 4)
  const den = 2 ** n
  const ans = `1/${den}`
  return numDraft(
    `基因型为 Aa 的植物连续自交 ${n} 代（不淘汰），F${n} 中杂合子 Aa 所占的比例为 ____（写分数）。`,
    ans,
    [
      '只有杂合子自交才能产生杂合子，且每代杂合子比例减半。',
      '连续自交 n 代杂合子占比公式为 (1/2)ⁿ。',
      `代入 n = ${n}，分母 2^${n} = ${den}。`,
    ],
    [
      { title: '套用公式', content: `Aa 连续自交 n 代，杂合子比例 = (1/2)ⁿ。` },
      { title: '代入计算', content: `(1/2)^${n} = ${ans}。` },
    ],
    '杂合子连续自交 n 代：杂合子 (½)ⁿ，纯合子 1 − (½)ⁿ，AA 与 aa 各占 ½[1 − (½)ⁿ]。',
    '计算粗心',
    2,
    { accepted: [ans, formatNumber(1 / den, 4)] },
  )
}

function genCrossRatio(): QuestionDraft {
  const item = pickOne([
    { cross: 'AaBb × AaBb（自交）', ans: '9 : 3 : 3 : 1', bad: ['1 : 1 : 1 : 1', '3 : 1', '1 : 2 : 1'] },
    { cross: 'AaBb × aabb（测交）', ans: '1 : 1 : 1 : 1', bad: ['9 : 3 : 3 : 1', '3 : 1', '1 : 2 : 1'] },
    { cross: 'Aa × Aa（自交）', ans: '3 : 1', bad: ['1 : 1', '1 : 2 : 1', '9 : 3 : 3 : 1'] },
    { cross: 'Aa × aa（测交）', ans: '1 : 1', bad: ['3 : 1', '1 : 2 : 1', '1 : 1 : 1 : 1'] },
  ])
  return choiceDraft(
    `在完全显性且基因独立遗传的情况下，杂交组合 ${item.cross} 的后代表型比例为（  ）`,
    item.ans,
    item.bad,
    [
      '先判断是一对基因还是两对基因，是自交还是测交。',
      '用拆分法分别计算每对性状的比例，再按乘法原理组合。',
      `自交（Aa×Aa）表型 3:1，测交（Aa×aa）表型 1:1。`,
    ],
    [
      { title: '拆分计算', content: `结合 ${item.cross} 的遗传方式展开计算。` },
      { title: '得出表型比', content: `后代表型比例为 ${item.ans}。` },
    ],
    '区分“表型比”与“基因型比”：Aa 自交基因型 1:2:1，表型 3:1。',
    '概念不清',
    1,
  )
}

function genEnergyFlow(): QuestionDraft {
  const maxMode = Math.random() > 0.5
  const base = pickOne([1000, 2000, 5000])
  const steps = pickOne([2, 3])
  const rate = maxMode ? 0.2 : 0.1
  const ans = formatNumber(base * rate ** steps, 2)
  const chain = steps === 2 ? '草 → 兔 → 狐' : '草 → 鼠 → 蛇 → 鹰'
  const last = steps === 2 ? '狐' : '鹰'
  return numDraft(
    `在食物链「${chain}」中，若草同化能量为 ${base} kJ，则 ${last} ${maxMode ? '最多' : '最少'}能获得 ____ kJ 能量。`,
    ans,
    [
      `求「${maxMode ? '最多' : '最少'}」获得能量时，传递效率取 ${maxMode ? '20%' : '10%'}。`,
      `从草到${last}一共经历了 ${steps} 次能量传递。`,
      `计算 ${base} × (${rate})^${steps}。`,
    ],
    [
      { title: '确定效率与次数', content: `${maxMode ? '最多按 20%' : '最少按 10%'}，共传递 ${steps} 次。` },
      { title: '代入计算', content: `${base} × ${rate ** steps} = ${ans} kJ。` },
    ],
    '相邻营养级间能量传递效率约为 10%～20%：最多取 20%，最少取 10%。',
    '计算粗心',
    1,
    { unit: 'kJ' },
  )
}

function genNeuronConcept(): QuestionDraft {
  const item = pickOne([
    { q: '静息状态时，神经纤维膜内外的电位特征是（  ）', ans: '外正内负（主要由 K⁺ 外流维持）', bad: ['外负内正（主要由 Na⁺ 内流形成）', '外正内正', '外负内负'] },
    { q: '受到适宜刺激产生动作电位时，膜电位的变化主要是因为（  ）', ans: 'Na⁺ 通道开放，Na⁺ 大量内流', bad: ['K⁺ 大量内流', 'Na⁺ 大量外流', 'Cl⁻ 大量外流'] },
  ])
  return choiceDraft(
    item.q,
    item.ans,
    item.bad,
    [
      '回忆口诀：“静息钾外外正负，兴奋钠内外负正”。',
      '静息时 K⁺ 外流使膜外带正电、膜内带负电。',
      '兴奋时 Na⁺ 内流导致膜电位逆转为外负内正。',
    ],
    [
      { title: '对照离子流向', content: '静息靠 K⁺ 外流，动作电位靠 Na⁺ 内流。' },
      { title: '确定选项', content: `故正确选项为「${item.ans}」。` },
    ],
    '区分清楚静息电位（K⁺ 外流）与动作电位（Na⁺ 内流）的离子基础。',
    '记忆不牢',
    1,
  )
}

export const SENIOR_SCI_GENERATORS: Record<string, Generator[]> = {
  'schem-mole': [genMoleVolume, genDilution],
  'schem-redox': [genRedoxElectron, genRedoxRole],
  'schem-periodic': [genPeriodicRadius, genPeriodicShell],
  'schem-equilibrium': [genReactionRate, genRateRatio],
  'schem-electro': [genAlcoholNa, genElectroRole],
  'sbio-cell': [genAtpBonds, genTransportType],
  'sbio-metabolism': [genPhotosynthesisTotal, genLightDarkShift],
  'sbio-division': [genTetradCount, genDivisionDna],
  'sbio-genetics': [genSelfingHet, genCrossRatio],
  'sbio-regulation': [genEnergyFlow, genNeuronConcept],
}
