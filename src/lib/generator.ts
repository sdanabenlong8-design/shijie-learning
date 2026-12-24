import type { Difficulty, PracticeQuestion, QuestionDraft } from '../types'
import { BANK_MAP, KP_MAP } from '../data/curriculum'
import { draftToQuestion } from '../data/curriculum'
import { formatNumber, gcdNumber, lcmNumber, pickOne, randInt, shuffle } from './mathHelpers'

type Generator = () => QuestionDraft

function numericDraft(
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

function fractionText(num: number, den: number): string {
  const g = gcdNumber(num, den)
  const n = num / g
  const d = den / g
  return d === 1 ? String(n) : `${n}/${d}`
}

function decimalIfTerminating(num: number, den: number): string | null {
  let d = den / gcdNumber(num, den)
  while (d % 2 === 0) d /= 2
  while (d % 5 === 0) d /= 5
  if (d !== 1) return null
  return formatNumber(num / den, 6)
}

function fractionAccepted(num: number, den: number): string[] {
  const list = [fractionText(num, den)]
  const dec = decimalIfTerminating(num, den)
  if (dec && !list.includes(dec)) list.push(dec)
  return list
}

/* ------------------------------- Math generators ------------------------------- */

const mathCalcGens: Generator[] = [
  () => {
    const a = pickOne([24, 37, 46, 58, 63, 72])
    return numericDraft(
      `用简便方法计算：${a}×99＋${a}＝____`,
      String(a * 100),
      [
        '99 离 100 只差 1，能不能把 99 改写成 100－1？',
        `也可以把最后一个 ${a} 看成 ${a}×1，再用乘法分配律。`,
        `提取公因数 ${a}，括号里正好凑成 100。`,
      ],
      [
        { title: '变形', content: `原式＝${a}×99＋${a}×1。` },
        { title: '提取公因数', content: `＝${a}×（99＋1）＝${a}×100。` },
        { title: '得数', content: `＝${a * 100}。` },
      ],
      '把最后一个加数看成“它本身×1”，再用乘法分配律提取公因数，是简便计算的常用方法。',
      '方法不当',
      1,
    )
  },
  () => {
    const a = pickOne([26, 38, 47, 54, 68, 73])
    return numericDraft(
      `用简便方法计算：${a}×101－${a}＝____`,
      String(a * 100),
      [
        `${a}×101 可以看成 ${a}×100 再加一个 ${a}。`,
        `把最后的 ${a} 看成 ${a}×1，原式＝${a}×101－${a}×1。`,
        `提取 ${a} 后，括号里是 101－1。`,
      ],
      [
        { title: '变形', content: `原式＝${a}×101－${a}×1。` },
        { title: '提取公因数', content: `＝${a}×（101－1）＝${a}×100。` },
        { title: '得数', content: `＝${a * 100}。` },
      ],
      '两个乘积中都有相同的因数，可以用乘法分配律的逆运算提取公因数。',
      '方法不当',
      2,
    )
  },
  () => {
    const b = pickOne([16, 24, 32, 48])
    return numericDraft(
      `用简便方法计算：125×${b}×8＝____`,
      String(1000 * b),
      [
        '125 的好朋友是 8，先算 125×8 会怎样？',
        '乘法可以交换位置：125×8×' + b + '。',
        '125×8＝1000，再用 1000 乘 ' + b + '。',
      ],
      [
        { title: '交换位置', content: `原式＝125×8×${b}。` },
        { title: '凑整', content: '125×8＝1000。' },
        { title: '得数', content: `1000×${b}＝${1000 * b}。` },
      ],
      '看到 125 就找 8，利用乘法交换律先凑成 1000。',
      '方法不当',
      1,
    )
  },
  () => {
    const a = pickOne([25, 125])
    const b = pickOne([40, 80])
    const c = pickOne([4, 8])
    return numericDraft(
      `用简便方法计算：${a}×（${b}＋${c}）＝____`,
      String(a * (b + c)),
      [
        '括号外的数要分别和括号里的两个数相乘。',
        `用乘法分配律：${a}×${b}＋${a}×${c}。`,
        `${a}×${b} 和 ${a}×${c} 都能口算，再把积相加。`,
      ],
      [
        { title: '用分配律展开', content: `${a}×（${b}＋${c}）＝${a}×${b}＋${a}×${c}。` },
        { title: '分别计算', content: `${a}×${b}＝${a * b}，${a}×${c}＝${a * c}。` },
        { title: '相加', content: `${a * b}＋${a * c}＝${a * (b + c)}。` },
      ],
      '乘法分配律：a×(b＋c)＝a×b＋a×c，注意不要漏乘括号里的第二项。',
      '方法不当',
      1,
    )
  },
]

function makeFractionAdd(): QuestionDraft {
  const [b, d] = pickOne([
    [2, 3],
    [3, 4],
    [4, 5],
    [3, 5],
    [2, 5],
    [4, 6],
    [6, 8],
  ])
  const a = randInt(1, b - 1)
  const c = randInt(1, d - 1)
  const g = gcdNumber(b, d)
  const l = lcmNumber(b, d)
  const n1 = (a * d) / g
  const n2 = (c * b) / g
  const rawNum = n1 + n2
  const answer = fractionText(rawNum, l)
  return {
    type: 'fill',
    stem: `计算：${a}/${b}＋${c}/${d}＝____（结果化成最简分数）`,
    answer,
    accepted: fractionAccepted(rawNum, l),
    numeric: true,
    inputHint: '如 3/4',
    hints: [
      `分母 ${b} 和 ${d} 不同，能直接相加吗？先找它们的最小公倍数。`,
      `通分：${a}/${b}＝${n1}/${l}，${c}/${d}＝${n2}/${l}。`,
      `分子相加：${n1}＋${n2}＝${rawNum}，分母不变；最后看能不能约分。`,
    ],
    steps: [
      { title: '通分', content: `${b} 和 ${d} 的最小公倍数是 ${l}：${a}/${b}＝${n1}/${l}，${c}/${d}＝${n2}/${l}。` },
      { title: '相加', content: `${n1}/${l}＋${n2}/${l}＝${rawNum}/${l}。` },
      {
        title: '化简',
        content: answer === `${rawNum}/${l}` ? `${answer} 已经是最简分数。` : `${rawNum}/${l} 约分后得 ${answer}。`,
      },
    ],
    explanation: '异分母分数相加，先通分变成同分母分数，再分子相加、分母不变，结果要约成最简分数。',
    errorType: '概念不清',
    difficulty: 1,
  }
}

function makeFractionSub(): QuestionDraft {
  const [b0, d0] = pickOne([
    [2, 3],
    [3, 4],
    [4, 5],
    [3, 5],
    [2, 5],
    [4, 6],
    [6, 8],
  ])
  let b = b0
  let d = d0
  let a = randInt(1, b - 1)
  let c = randInt(1, d - 1)
  if (a / b < c / d) {
    ;[a, b, c, d] = [c, d, a, b]
  }
  if (a / b === c / d) c = Math.max(1, c - 1)
  if (a / b < c / d) {
    ;[a, b, c, d] = [c, d, a, b]
  }
  const g = gcdNumber(b, d)
  const l = lcmNumber(b, d)
  const n1 = (a * d) / g
  const n2 = (c * b) / g
  const rawNum = n1 - n2
  const answer = fractionText(rawNum, l)
  return {
    type: 'fill',
    stem: `计算：${a}/${b}－${c}/${d}＝____（结果化成最简分数）`,
    answer,
    accepted: fractionAccepted(rawNum, l),
    numeric: true,
    inputHint: '如 3/4',
    hints: [
      `分母 ${b} 和 ${d} 不同，先通分再相减。`,
      `通分：${a}/${b}＝${n1}/${l}，${c}/${d}＝${n2}/${l}。`,
      `分子相减：${n1}－${n2}＝${rawNum}，分母不变，最后检查是否最简。`,
    ],
    steps: [
      { title: '通分', content: `${b} 和 ${d} 的最小公倍数是 ${l}：${a}/${b}＝${n1}/${l}，${c}/${d}＝${n2}/${l}。` },
      { title: '相减', content: `${n1}/${l}－${n2}/${l}＝${rawNum}/${l}。` },
      {
        title: '化简',
        content: answer === `${rawNum}/${l}` ? `${answer} 已经是最简分数。` : `${rawNum}/${l} 约分后得 ${answer}。`,
      },
    ],
    explanation: '异分母分数相减，先通分，再分子相减、分母不变，最后化成最简分数。',
    errorType: '计算粗心',
    difficulty: 1,
  }
}

function makeFractionMul(): QuestionDraft {
  const b = randInt(2, 9)
  const d = randInt(2, 9)
  const a = randInt(1, b - 1)
  const c = randInt(1, d - 1)
  const g1 = gcdNumber(a, d)
  const g2 = gcdNumber(c, b)
  const ra = a / g1
  const rd = d / g1
  const rc = c / g2
  const rb = b / g2
  const rawNum = a * c
  const rawDen = b * d
  const answer = fractionText(rawNum, rawDen)
  return {
    type: 'fill',
    stem: `计算：${a}/${b}×${c}/${d}＝____（结果化成最简分数）`,
    answer,
    accepted: fractionAccepted(rawNum, rawDen),
    numeric: true,
    inputHint: '如 3/4',
    hints: [
      '分数乘法：分子乘分子，分母乘分母。先别急着乘，看看能不能先约分。',
      g1 > 1 || g2 > 1
        ? `可以交叉约分：${a} 和 ${d} 同时除以 ${g1}，${c} 和 ${b} 同时除以 ${g2}。`
        : '这道题不能交叉约分，直接把分子相乘、分母相乘。',
      `约分后是 ${ra}/${rb}×${rc}/${rd}，再把分子、分母分别相乘。`,
    ],
    steps: [
      {
        title: '先约分',
        content:
          g1 > 1 || g2 > 1
            ? `${a} 和 ${d} 同时除以 ${g1}，${c} 和 ${b} 同时除以 ${g2}，得 ${ra}/${rb}×${rc}/${rd}。`
            : '分子和分母没有公因数，可以直接相乘。',
      },
      { title: '再相乘', content: `${ra}×${rc}＝${rawNum / (g1 * g2)}，${rb}×${rd}＝${rawDen / (g1 * g2)}。` },
      { title: '结果', content: `得 ${answer}，已经是最简分数。` },
    ],
    explanation: '分数乘法能约分的先约分，再分子乘分子、分母乘分母，结果更简单。',
    errorType: '计算粗心',
    difficulty: 1,
  }
}

function makeFractionDiv(): QuestionDraft {
  const b = randInt(2, 9)
  const d = randInt(2, 9)
  const a = randInt(1, b - 1)
  const c = randInt(1, d - 1)
  const rawNum = a * d
  const rawDen = b * c
  const answer = fractionText(rawNum, rawDen)
  return {
    type: 'fill',
    stem: `计算：${a}/${b}÷${c}/${d}＝____（结果化成最简分数）`,
    answer,
    accepted: fractionAccepted(rawNum, rawDen),
    numeric: true,
    inputHint: '如 3/4',
    hints: [
      '除以一个分数，等于乘它的什么？',
      `把 ÷${c}/${d} 变成 ×${d}/${c}。`,
      `原式＝${a}/${b}×${d}/${c}，先约分再计算。`,
    ],
    steps: [
      { title: '变倒数', content: `${a}/${b}÷${c}/${d}＝${a}/${b}×${d}/${c}。` },
      { title: '相乘并约分', content: `分子 ${a}×${d}＝${rawNum}，分母 ${b}×${c}＝${rawDen}，约分后得 ${answer}。` },
    ],
    explanation: '分数除法：除以一个不为 0 的数，等于乘这个数的倒数，结果要约成最简分数。',
    errorType: '方法不当',
    difficulty: 2,
  }
}

const mathFractionGens: Generator[] = [makeFractionAdd, makeFractionSub, makeFractionMul, makeFractionDiv]

const mathDecimalGens: Generator[] = [
  () => {
    let p = randInt(12, 48)
    let q = randInt(11, 36)
    while (p % 10 === 0) p = randInt(12, 48)
    while (q % 10 === 0) q = randInt(11, 36)
    const a = p / 10
    const b = q / 10
    const product = p * q
    const answer = formatNumber(product / 100, 2)
    return numericDraft(
      `计算：${a}×${b}＝____`,
      answer,
      [
        `先把它当成整数乘法：${p}×${q} 等于多少？`,
        `${p}×${q}＝${product}。两个因数一共有两位小数。`,
        `从 ${product} 的右边起数两位点上小数点，末尾的 0 可以去掉。`,
      ],
      [
        { title: '按整数相乘', content: `${p}×${q}＝${product}。` },
        { title: '数小数位数', content: `${a} 有一位小数，${b} 有一位小数，一共两位。` },
        { title: '点小数点', content: `${product} 从右边起数两位点上小数点，得 ${answer}。` },
      ],
      '小数乘法先按整数算，再看因数一共有几位小数，就从积的右边起数出几位点上小数点。',
      '计算粗心',
      1,
    )
  },
  () => {
    const ctx = pickOne([
      { thing: '图书', part: '科普书', unit: '本', place: '学校图书馆有' },
      { thing: '果树', part: '苹果树', unit: '棵', place: '果园里有' },
      { thing: '学生', part: '女生', unit: '名', place: '学校有' },
      { thing: '树苗', part: '松树苗', unit: '棵', place: '林场有' },
    ])
    const total = pickOne([80, 120, 160, 200, 240, 300, 400])
    const pct = pickOne([20, 25, 40, 60, 75])
    const ans = (total * pct) / 100
    return numericDraft(
      `${ctx.place} ${total} ${ctx.unit}${ctx.thing}，其中 ${pct}% 是${ctx.part}。${ctx.part}有多少${ctx.unit}？`,
      String(ans),
      [
        `“其中 ${pct}% 是${ctx.part}”是把谁看作单位“1”？`,
        `单位“1”是${ctx.thing}总数 ${total} ${ctx.unit}，已知，用乘法。`,
        `列式：${total}×${pct}%＝${total}×${pct / 100}。`,
      ],
      [
        { title: '找单位“1”', content: `${ctx.thing}总数 ${total} ${ctx.unit}是单位“1”，已知。` },
        { title: '列式', content: `求 ${total} 的 ${pct}% 是多少：${total}×${pct}%。` },
        { title: '计算', content: `${total}×${pct / 100}＝${ans}（${ctx.unit}）。` },
      ],
      '求一个数的百分之几是多少，用这个数乘百分数；把百分数化成小数再计算。',
      '概念不清',
      1,
      { unit: ctx.unit },
    )
  },
  () => {
    const price = randInt(12, 48) * 10
    const discount = pickOne([
      { cn: '七', value: 7 },
      { cn: '八', value: 8 },
      { cn: '九', value: 9 },
    ])
    const ans = (price * discount.value) / 10
    return numericDraft(
      `一套运动服原价 ${price} 元，现在打${discount.cn}折出售，现价是多少元？`,
      String(ans),
      [
        `“打${discount.cn}折”表示现价是原价的百分之几？`,
        `${discount.cn}折＝${discount.value * 10}%＝0.${discount.value}。`,
        `原价 ${price} 元是单位“1”，用 ${price}×0.${discount.value}。`,
      ],
      [
        { title: '转化折扣', content: `${discount.cn}折＝${discount.value * 10}%＝0.${discount.value}。` },
        { title: '列式', content: `现价＝原价×${discount.value * 10}%＝${price}×0.${discount.value}。` },
        { title: '计算', content: `${price}×0.${discount.value}＝${ans}（元）。` },
      ],
      '几折就是原价的百分之几十，求现价用原价乘这个百分数。',
      '概念不清',
      2,
      { unit: '元' },
    )
  },
  () => {
    const divisor = pickOne([0.4, 0.5, 0.6, 0.8])
    const quotient = randInt(6, 30)
    const dividend = formatNumber(divisor * quotient, 2)
    return numericDraft(
      `计算：${dividend}÷${divisor}＝____`,
      String(quotient),
      [
        '除数是小数，先把它变成整数。',
        `把 ${divisor} 扩大到原来的 10 倍变成 ${Math.round(divisor * 10)}，被除数也要同时扩大 10 倍。`,
        `原式变成 ${Math.round(Number(dividend) * 10)}÷${Math.round(divisor * 10)}。`,
      ],
      [
        { title: '转化除数', content: `把 ${divisor} 扩大到原来的 10 倍变成 ${Math.round(divisor * 10)}，被除数 ${dividend} 也扩大到原来的 10 倍，变成 ${Math.round(Number(dividend) * 10)}。` },
        { title: '计算', content: `${Math.round(Number(dividend) * 10)}÷${Math.round(divisor * 10)}＝${quotient}。` },
      ],
      '除数是小数的除法，先把除数转化成整数，被除数和除数同时扩大相同的倍数，商不变。',
      '计算粗心',
      2,
    )
  },
]

const mathAreaGens: Generator[] = [
  () => {
    const base = randInt(3, 10) * 2
    const height = randInt(4, 16)
    const ans = (base * height) / 2
    return numericDraft(
      `一个三角形的底是 ${base} 厘米，高是 ${height} 厘米，面积是多少平方厘米？`,
      String(ans),
      [
        '三角形的面积公式是什么？',
        '面积＝底×高÷2，底是 ' + base + '，高是 ' + height + '。',
        `先算 ${base}×${height}，别忘了再除以 2。`,
      ],
      [
        { title: '选公式', content: 'S＝ah÷2。' },
        { title: '代入', content: `${base}×${height}÷2。` },
        { title: '计算', content: `${base * height}÷2＝${ans}（平方厘米）。` },
      ],
      '三角形面积＝底×高÷2，计算时不要漏掉“÷2”。',
      '概念不清',
      1,
      { unit: '平方厘米' },
    )
  },
  () => {
    const base = randInt(5, 18)
    const height = randInt(4, 12)
    const ans = base * height
    return numericDraft(
      `一个平行四边形的底是 ${base} 厘米，高是 ${height} 厘米，面积是多少平方厘米？`,
      String(ans),
      [
        '平行四边形的面积公式是什么？',
        '面积＝底×高，对应的底是 ' + base + '，高是 ' + height + '。',
        `直接计算 ${base}×${height}。`,
      ],
      [
        { title: '选公式', content: 'S＝ah。' },
        { title: '计算', content: `${base}×${height}＝${ans}（平方厘米）。` },
      ],
      '平行四边形面积＝底×高，注意底和高要对应。',
      '概念不清',
      1,
      { unit: '平方厘米' },
    )
  },
  () => {
    const a = pickOne([4, 6, 8, 10])
    const b = pickOne([6, 8, 10, 12, 14])
    const h = pickOne([4, 5, 6, 8, 10])
    const sum = a + b
    const ans = (sum * h) / 2
    return numericDraft(
      `一个梯形的上底是 ${a} 米，下底是 ${b} 米，高是 ${h} 米，面积是多少平方米？`,
      String(ans),
      [
        '梯形面积公式是（上底＋下底）×高÷2。',
        `先把上底和下底相加：${a}＋${b}＝${sum}。`,
        `再算 ${sum}×${h}÷2。`,
      ],
      [
        { title: '选公式', content: 'S＝（a＋b）h÷2。' },
        { title: '代入', content: `（${a}＋${b}）×${h}÷2。` },
        { title: '计算', content: `${sum}×${h}÷2＝${ans}（平方米）。` },
      ],
      '梯形面积先把上底和下底相加，再乘高、除以 2。',
      '计算粗心',
      1,
      { unit: '平方米' },
    )
  },
  () => {
    const r = pickOne([2, 3, 4, 5, 6, 10])
    const ans = formatNumber(3.14 * r * r, 2)
    return numericDraft(
      `一个圆的半径是 ${r} 厘米，它的面积是多少平方厘米？（π 取 3.14）`,
      ans,
      [
        '圆的面积公式是 S＝πr²。',
        `这里给的是半径 r＝${r}，先算 ${r}²。`,
        `${r}²＝${r * r}，再用 3.14×${r * r}。`,
      ],
      [
        { title: '选公式', content: 'S＝πr²。' },
        { title: '先算平方', content: `r²＝${r}×${r}＝${r * r}。` },
        { title: '再乘 π', content: `3.14×${r * r}＝${ans}（平方厘米）。` },
      ],
      '圆的面积＝π×半径的平方，先算平方，再乘 3.14。',
      '概念不清',
      2,
      { unit: '平方厘米' },
    )
  },
  () => {
    const base = randInt(3, 10) * 2
    const height = randInt(4, 16)
    const area = (base * height) / 2
    return numericDraft(
      `一个三角形的面积是 ${area} 平方厘米，底是 ${base} 厘米，高是多少厘米？`,
      String(height),
      [
        '已知三角形的面积和底，怎样求高？',
        '由 S＝ah÷2 可以推出 h＝2S÷a。',
        `列式：${area}×2÷${base}。`,
      ],
      [
        { title: '逆用公式', content: '由 S＝ah÷2 得 h＝2S÷a。' },
        { title: '代入', content: `${area}×2÷${base}＝${area * 2}÷${base}＝${height}（厘米）。` },
        { title: '检验', content: `${base}×${height}÷2＝${area}，与已知面积一致。` },
      ],
      '已知三角形的面积和底求高，用“面积×2÷底”；已知面积和高求底，用“面积×2÷高”。',
      '方法不当',
      2,
      { unit: '厘米' },
    )
  },
]

const mathSolidGens: Generator[] = [
  () => {
    const l = randInt(4, 12)
    const w = randInt(3, 9)
    const h = randInt(2, 8)
    const ans = l * w * h
    return numericDraft(
      `一个长方体木箱，长 ${l} 分米，宽 ${w} 分米，高 ${h} 分米，它的体积是多少立方分米？`,
      String(ans),
      [
        '求体积还是表面积？题目问的是“体积”。',
        '长方体体积公式是 V＝abh。',
        `把长、宽、高相乘：${l}×${w}×${h}。`,
      ],
      [
        { title: '选公式', content: 'V＝abh。' },
        { title: '计算', content: `${l}×${w}×${h}＝${ans}（立方分米）。` },
      ],
      '长方体体积＝长×宽×高，注意体积单位是立方单位。',
      '概念不清',
      1,
      { unit: '立方分米' },
    )
  },
  () => {
    const a = randInt(2, 12)
    const ans = 6 * a * a
    return numericDraft(
      `一个正方体的棱长是 ${a} 分米，它的表面积是多少平方分米？`,
      String(ans),
      [
        '正方体有几个面？每个面是什么图形？',
        `每个面的面积是 ${a}×${a}＝${a * a}。`,
        `6 个面：${a * a}×6。`,
      ],
      [
        { title: '求一个面', content: `${a}×${a}＝${a * a}（平方分米）。` },
        { title: '求六个面', content: `${a * a}×6＝${ans}（平方分米）。` },
      ],
      '正方体表面积＝棱长×棱长×6。',
      '概念不清',
      1,
      { unit: '平方分米' },
    )
  },
  () => {
    const l = randInt(4, 12)
    const w = randInt(3, 9)
    const h = randInt(2, 8)
    const lw = l * w
    const lh = l * h
    const wh = w * h
    const ans = 2 * (lw + lh + wh)
    return numericDraft(
      `一个长方体包装盒，长 ${l} 厘米，宽 ${w} 厘米，高 ${h} 厘米。做这个盒子至少需要多少平方厘米硬纸板？（不计接头）`,
      String(ans),
      [
        '做盒子用硬纸板，求的是表面积。',
        '先算三个不同的面：长×宽、长×高、宽×高。',
        `三组面分别是 ${lw}、${lh}、${wh}，相加后再乘 2。`,
      ],
      [
        { title: '算三个面', content: `${l}×${w}＝${lw}，${l}×${h}＝${lh}，${w}×${h}＝${wh}。` },
        { title: '相加', content: `${lw}＋${lh}＋${wh}＝${lw + lh + wh}。` },
        { title: '乘 2', content: `${lw + lh + wh}×2＝${ans}（平方厘米）。` },
      ],
      '长方体表面积＝（长×宽＋长×高＋宽×高）×2。',
      '概念不清',
      2,
      { unit: '平方厘米' },
    )
  },
  () => {
    const l = randInt(4, 12)
    const w = randInt(3, 9)
    const h = randInt(2, 8)
    const ans = 4 * (l + w + h)
    return numericDraft(
      `用一根铁丝正好做一个长 ${l} 厘米、宽 ${w} 厘米、高 ${h} 厘米的长方体框架，这根铁丝长多少厘米？`,
      String(ans),
      [
        '做框架用的是棱长总和，不是表面积。',
        '长方体有 4 条长、4 条宽、4 条高。',
        `先算 ${l}＋${w}＋${h}，再乘 4。`,
      ],
      [
        { title: '判断求什么', content: '做框架求棱长总和。' },
        { title: '选公式', content: '棱长总和＝（长＋宽＋高）×4。' },
        { title: '计算', content: `（${l}＋${w}＋${h}）×4＝${l + w + h}×4＝${ans}（厘米）。` },
      ],
      '长方体棱长总和＝（长＋宽＋高）×4，注意和表面积区分。',
      '审题失误',
      2,
      { unit: '厘米' },
    )
  },
  () => {
    const l = randInt(5, 12)
    const w = randInt(3, 8)
    const h = randInt(4, 9)
    const bottom = l * w
    const sides = 2 * (l * h + w * h)
    const ans = bottom + sides
    return numericDraft(
      `一个无盖长方体鱼缸，长 ${l} 分米，宽 ${w} 分米，高 ${h} 分米，做这个鱼缸至少需要玻璃多少平方分米？`,
      String(ans),
      [
        '鱼缸没有盖，需要算几个面？',
        '无盖鱼缸有 1 个底面和 4 个侧面，一共 5 个面。',
        `底面 ${l}×${w}，四个侧面是 2×（${l}×${h}＋${w}×${h}）。`,
      ],
      [
        { title: '判断面数', content: '无盖鱼缸有 1 个底面和 4 个侧面，共 5 个面。' },
        { title: '算底面', content: `${l}×${w}＝${bottom}（平方分米）。` },
        { title: '算四个侧面', content: `2×（${l}×${h}＋${w}×${h}）＝2×（${l * h}＋${w * h}）＝${sides}。` },
        { title: '合计', content: `${bottom}＋${sides}＝${ans}（平方分米）。` },
      ],
      '解决表面积问题要先想清楚需要算几个面：无盖鱼缸 5 个面，通风管 4 个面。',
      '审题失误',
      2,
      { unit: '平方分米' },
    )
  },
]

const mathTravelGens: Generator[] = [
  () => {
    const speed = pickOne([45, 50, 55, 60, 65, 70, 75, 80])
    const time = randInt(2, 8)
    const distance = speed * time
    return numericDraft(
      `一辆汽车每小时行 ${speed} 千米，行驶 ${distance} 千米需要几小时？`,
      String(time),
      [
        '已知路程和速度，求时间，用哪个数量关系？',
        '时间＝路程÷速度。',
        `列式：${distance}÷${speed}。`,
      ],
      [
        { title: '选数量关系', content: '时间＝路程÷速度。' },
        { title: '计算', content: `${distance}÷${speed}＝${time}（小时）。` },
      ],
      '速度×时间＝路程，反过来路程÷速度＝时间。',
      '概念不清',
      1,
      { unit: '小时' },
    )
  },
  () => {
    const v1 = pickOne([55, 60, 65, 70, 75])
    const v2 = pickOne([45, 50, 55, 60, 65])
    const time = randInt(2, 6)
    const total = (v1 + v2) * time
    return numericDraft(
      `甲、乙两地相距 ${total} 千米，两辆汽车同时从两地相对开出，速度分别是 ${v1} 千米/时和 ${v2} 千米/时，几小时后相遇？`,
      String(time),
      [
        '两车同时相对开出，是相遇问题。',
        `先求速度和：${v1}＋${v2}＝${v1 + v2}（千米/时）。`,
        `再用路程÷速度和：${total}÷${v1 + v2}。`,
      ],
      [
        { title: '求速度和', content: `${v1}＋${v2}＝${v1 + v2}（千米/时）。` },
        { title: '求相遇时间', content: `${total}÷${v1 + v2}＝${time}（小时）。` },
        { title: '检验', content: `${v1 + v2}×${time}＝${total}，正好是全程。` },
      ],
      '相遇问题：路程和＝速度和×相遇时间，所以相遇时间＝路程和÷速度和。',
      '方法不当',
      2,
      { unit: '小时' },
    )
  },
  () => {
    const v1 = pickOne([60, 65, 70, 75, 80])
    const v2 = pickOne([45, 50, 55, 60, 65])
    const time = randInt(2, 5)
    const total = (v1 + v2) * time
    return numericDraft(
      `两辆汽车同时从相距 ${total} 千米的两地相对开出，甲车每小时行 ${v1} 千米，乙车每小时行 ${v2} 千米，几小时后两车相遇？`,
      String(time),
      [
        '先想：两车每小时一共靠近多少千米？',
        `速度和＝${v1}＋${v2}＝${v1 + v2}（千米/时）。`,
        `相遇时间＝总路程÷速度和。`,
      ],
      [
        { title: '求速度和', content: `${v1}＋${v2}＝${v1 + v2}（千米/时）。` },
        { title: '求相遇时间', content: `${total}÷${v1 + v2}＝${time}（小时）。` },
      ],
      '相遇时间＝路程和÷速度和。',
      '方法不当',
      2,
      { unit: '小时' },
    )
  },
  () => {
    const pair = pickOne([
      [6, 12],
      [10, 15],
      [12, 24],
      [20, 30],
      [15, 30],
      [8, 24],
      [12, 6],
    ])
    const a = pair[0]
    const b = pair[1]
    const ans = (a * b) / (a + b)
    return numericDraft(
      `一项工程，甲队单独做 ${a} 天完成，乙队单独做 ${b} 天完成，两队合作几天完成？`,
      String(ans),
      [
        '把这项工程的总量看作单位“1”。',
        `甲的工作效率是 1/${a}，乙的工作效率是 1/${b}。`,
        `合作时间＝1÷（1/${a}＋1/${b}）。`,
      ],
      [
        { title: '设总量', content: '把工作总量看作单位“1”。' },
        { title: '求效率和', content: `甲效率 1/${a}，乙效率 1/${b}，效率和＝1/${a}＋1/${b}＝${fractionText(a + b, a * b)}。` },
        { title: '求合作时间', content: `1÷${fractionText(a + b, a * b)}＝${ans}（天）。` },
      ],
      '工程问题把工作总量看作单位“1”，合作时间＝1÷效率和。',
      '方法不当',
      2,
      { unit: '天' },
    )
  },
  () => {
    const v1 = pickOne([60, 65, 70, 75])
    const v2 = pickOne([45, 50, 55, 60])
    const time = randInt(2, 5)
    const total = (v1 + v2) * time
    return numericDraft(
      `甲、乙两车同时从相距 ${total} 千米的两地相向而行，${time} 小时后相遇。甲车每小时行 ${v1} 千米，乙车每小时行多少千米？`,
      String(v2),
      [
        '先求两车的速度和：路程÷相遇时间。',
        `速度和＝${total}÷${time}＝${v1 + v2}（千米/时）。`,
        `乙车速度＝速度和－甲车速度。`,
      ],
      [
        { title: '求速度和', content: `${total}÷${time}＝${v1 + v2}（千米/时）。` },
        { title: '求乙车速度', content: `${v1 + v2}－${v1}＝${v2}（千米/时）。` },
      ],
      '相遇问题中，速度和＝路程和÷相遇时间，再用速度和减去已知速度。',
      '方法不当',
      3,
      { unit: '千米/时' },
    )
  },
]

const mathWordGens: Generator[] = [
  () => {
    const total = pickOne([80, 100, 120, 160, 180, 200])
    const n = pickOne([4, 5])
    const first = (total * 1) / n
    const extra = randInt(2, 8) * 5
    const remain = total - first - extra
    return numericDraft(
      `一本故事书有 ${total} 页，小明第一天看了全书的 1/${n}，第二天看了 ${extra} 页，还剩多少页没看？`,
      String(remain),
      [
        '“全书的 1/' + n + '”是把谁看作单位“1”？',
        `第一天看了 ${total}×1/${n}＝${first} 页。`,
        `两天一共看了 ${first}＋${extra} 页，再用总页数减去它。`,
      ],
      [
        { title: '找单位“1”', content: `全书 ${total} 页是单位“1”，已知。` },
        { title: '求第一天看的', content: `${total}×1/${n}＝${first}（页）。` },
        { title: '求两天共看的', content: `${first}＋${extra}＝${first + extra}（页）。` },
        { title: '求还剩的', content: `${total}－${first + extra}＝${remain}（页）。` },
      ],
      '先求第一天看了多少页，再减去两天一共看的页数；注意题目问的是“还剩多少页”。',
      '审题失误',
      2,
      { unit: '页' },
    )
  },
  () => {
    const n = pickOne([3, 4, 5])
    const boys = n * randInt(5, 10)
    const ans = (boys * (n + 1)) / n
    return numericDraft(
      `六年级（1）班有男生 ${boys} 人，女生人数比男生多 1/${n}，女生有多少人？`,
      String(ans),
      [
        `“女生人数比男生多 1/${n}”，单位“1”是谁？`,
        '单位“1”是男生人数，已知，女生人数是男生的（1＋1/' + n + '）。',
        `列式：${boys}×（1＋1/${n}）。`,
      ],
      [
        { title: '找单位“1”', content: `男生 ${boys} 人是单位“1”，已知。` },
        { title: '确定分率', content: `女生人数是男生的 1＋1/${n}＝${n + 1}/${n}。` },
        { title: '计算', content: `${boys}×${n + 1}/${n}＝${ans}（人）。` },
      ],
      '“比……多几分之几”表示是单位“1”的（1＋几分之几），用乘法计算。',
      '概念不清',
      2,
      { unit: '人' },
    )
  },
  () => {
    const price = randInt(15, 60) * 10
    const saved = price * 0.2
    return numericDraft(
      `一件衣服原价 ${price} 元，现在打八折出售，比原价便宜多少元？`,
      String(saved),
      [
        '打八折表示现价是原价的 80%。',
        `先求现价：${price}×80%＝${price - saved} 元。`,
        `再求便宜了多少：${price}－${price - saved}。`,
      ],
      [
        { title: '求现价', content: `${price}×80%＝${price - saved}（元）。` },
        { title: '求便宜的钱', content: `${price}－${price - saved}＝${saved}（元）。` },
      ],
      '先根据折扣求出现价，再和原价相减；也可以直接求原价的（1－80%）。',
      '审题失误',
      2,
      { unit: '元' },
    )
  },
  () => {
    // 每组都保证“女生人数”是整数，避免出现半个人
    const [b, pct] = pickOne([
      [20, 20],
      [20, 25],
      [20, 50],
      [25, 20],
      [25, 40],
      [40, 25],
      [40, 50],
      [50, 20],
      [50, 40],
    ])
    const a = (b * (100 + pct)) / 100
    return numericDraft(
      `学校合唱队有男生 ${b} 人，女生 ${a} 人。女生人数比男生多百分之几？`,
      String(pct),
      [
        '“女生比男生多百分之几”是把谁看作单位“1”？',
        '单位“1”是男生人数；先求女生比男生多多少人。',
        `多百分之几＝（${a}－${b}）÷${b}。`,
      ],
      [
        { title: '找单位“1”', content: `男生 ${b} 人是单位“1”。` },
        { title: '求多的量', content: `${a}－${b}＝${a - b}（人）。` },
        { title: '求百分之几', content: `${a - b}÷${b}＝${pct / 100}＝${pct}%。` },
      ],
      '求甲比乙多百分之几：（甲－乙）÷乙，乙是单位“1”。',
      '方法不当',
      3,
      { unit: '%' },
    )
  },
  () => {
    const n = pickOne([2, 3, 4])
    const m = pickOne([3, 4, 6])
    const common = lcmNumber(n, m)
    const remNum = common - common / n - common / m
    const total = common * randInt(2, 6)
    const remain = (total * remNum) / common
    const remFraction = fractionText(remNum, common)
    return numericDraft(
      `一根绳子长 ${total} 米，第一次用去全长的 1/${n}，第二次用去全长的 1/${m}，还剩多少米？`,
      formatNumber(remain, 2),
      [
        '两次用去的都是“全长的几分之几”，单位“1”都是绳子全长。',
        `第一次用去 ${total}×1/${n} 米，第二次用去 ${total}×1/${m} 米。`,
        `也可以用剩下的分率：1－1/${n}－1/${m}，再乘全长。`,
      ],
      [
        { title: '找单位“1”', content: `绳子全长 ${total} 米是单位“1”。` },
        { title: '求剩下分率', content: `1－1/${n}－1/${m}＝${common}/${common}－${common / n}/${common}－${common / m}/${common}＝${remFraction}。` },
        { title: '求剩下长度', content: `${total}×${remFraction}＝${formatNumber(remain, 2)}（米）。` },
      ],
      '连续用去全长的几分之几，可以先求剩下的分率，再用全长乘剩下的分率。',
      '方法不当',
      3,
      { unit: '米' },
    )
  },
]

/* ------------------------------ English generators ------------------------------ */

const presentThird = [
  { subj: 'My father', base: 'go', third: 'goes', rest: 'to work by bus', marker: 'every day' },
  { subj: 'Lily', base: 'watch', third: 'watches', rest: 'TV after dinner', marker: 'every evening' },
  { subj: 'Tom', base: 'study', third: 'studies', rest: 'English hard', marker: 'every day' },
  { subj: 'My mother', base: 'have', third: 'has', rest: 'breakfast at home', marker: 'every morning' },
  { subj: 'He', base: 'play', third: 'plays', rest: 'basketball with his friends', marker: 'after school' },
  { subj: 'She', base: 'do', third: 'does', rest: 'her homework at home', marker: 'every evening' },
  { subj: 'My sister', base: 'fly', third: 'flies', rest: 'kites in the park', marker: 'on Sundays' },
  { subj: 'The boy', base: 'brush', third: 'brushes', rest: 'his teeth twice a day', marker: 'every day' },
]

const presentContinuous = [
  { subj: 'The children', be: 'are', base: 'play', ing: 'playing', rest: 'football on the playground', marker: 'Look!' },
  { subj: 'My mother', be: 'is', base: 'cook', ing: 'cooking', rest: 'dinner in the kitchen', marker: 'now' },
  { subj: 'The boys', be: 'are', base: 'run', ing: 'running', rest: 'on the playground', marker: 'Look!' },
  { subj: 'I', be: 'am', base: 'write', ing: 'writing', rest: 'a letter to my pen pal', marker: 'now' },
  { subj: 'She', be: 'is', base: 'read', ing: 'reading', rest: 'a storybook in her room', marker: 'now' },
  { subj: 'They', be: 'are', base: 'swim', ing: 'swimming', rest: 'in the river', marker: 'Look!' },
  { subj: 'The baby', be: 'is', base: 'sleep', ing: 'sleeping', rest: 'in the bedroom', marker: 'now' },
  { subj: 'The girls', be: 'are', base: 'dance', ing: 'dancing', rest: 'in the music room', marker: 'Listen!' },
]

const engPresentGens: Generator[] = [
  () => {
    const item = pickOne(presentThird)
    const ans = item.third
    return {
      type: 'fill',
      stem: `${item.subj} ____ (${item.base}) ${item.rest} ${item.marker}.`,
      answer: ans,
      accepted: [ans],
      inputHint: '填写正确的动词形式',
      hints: [
        `句中有 ${item.marker}，表示经常发生，用一般现在时。`,
        `主语 ${item.subj} 是第三人称单数，动词要变成三单形式。`,
        `${item.base} 的三单形式是 ${item.third}。`,
      ],
      steps: [
        { title: '找标志', content: `${item.marker} → 一般现在时。` },
        { title: '看主语', content: `${item.subj} 是第三人称单数，动词要变三单。` },
        { title: '变形式', content: `${item.base}→${item.third}，填 ${item.third}。` },
      ],
      explanation: '一般现在时中，第三人称单数主语后面的动词要加 -s/-es，特殊变化要熟记。',
      errorType: '概念不清',
      difficulty: 1,
    }
  },
  () => {
    const item = pickOne(presentContinuous)
    const ans = `${item.be} ${item.ing}`
    const sentence = item.marker === 'now' ? `${item.subj} ____ (${item.base}) ${item.rest} now.` : `${item.marker} ${item.subj} ____ (${item.base}) ${item.rest}.`
    return {
      type: 'fill',
      stem: sentence,
      answer: ans,
      accepted: [ans],
      inputHint: '填写正确的动词形式',
      hints: [
        `${item.marker === 'now' ? 'now' : item.marker} 提示动作正在发生，用现在进行时。`,
        `现在进行时的结构是 be＋动词-ing；主语 ${item.subj} 对应的 be 动词是 ${item.be}。`,
        `${item.base} 的 -ing 形式是 ${item.ing}，所以填 ${ans}。`,
      ],
      steps: [
        { title: '找标志', content: `${item.marker} → 现在进行时。` },
        { title: '定 be 动词', content: `主语 ${item.subj} 对应的 be 动词是 ${item.be}。` },
        { title: '变 -ing', content: `${item.base}→${item.ing}，填 ${ans}。` },
      ],
      explanation: '现在进行时＝be（am/is/are）＋动词-ing，注意主语和 be 动词的搭配。',
      errorType: '概念不清',
      difficulty: 1,
    }
  },
]

const pastRegular = [
  { subj: 'Tom', base: 'play', past: 'played', rest: 'football with his friends', time: 'yesterday afternoon' },
  { subj: 'We', base: 'visit', past: 'visited', rest: 'the science museum', time: 'last Sunday' },
  { subj: 'She', base: 'clean', past: 'cleaned', rest: 'her room', time: 'yesterday morning' },
  { subj: 'They', base: 'watch', past: 'watched', rest: 'a football match', time: 'last night' },
  { subj: 'I', base: 'study', past: 'studied', rest: 'for the English test', time: 'two days ago' },
  { subj: 'The children', base: 'stop', past: 'stopped', rest: 'talking and looked at the teacher', time: 'yesterday' },
  { subj: 'My father', base: 'wash', past: 'washed', rest: 'his car', time: 'last weekend' },
]

const pastIrregular = [
  { subj: 'I', base: 'go', past: 'went', rest: 'to the park with my parents', time: 'last weekend' },
  { subj: 'She', base: 'see', past: 'saw', rest: 'a funny movie', time: 'yesterday evening' },
  { subj: 'He', base: 'buy', past: 'bought', rest: 'a new pen', time: 'two days ago' },
  { subj: 'They', base: 'eat', past: 'ate', rest: 'noodles for lunch', time: 'yesterday' },
  { subj: 'Tom', base: 'take', past: 'took', rest: 'many photos in the zoo', time: 'last Sunday' },
  { subj: 'My sister', base: 'write', past: 'wrote', rest: 'a letter to her friend', time: 'last week' },
  { subj: 'We', base: 'have', past: 'had', rest: 'a good time at the party', time: 'last night' },
  { subj: 'Lucy', base: 'read', past: 'read', rest: 'a storybook', time: 'yesterday evening' },
  { subj: 'Jack', base: 'come', past: 'came', rest: 'to school by bike', time: 'yesterday morning' },
]

const pastBe = [
  { subj: 'My sister', be: 'was', rest: 'ill yesterday, so she didn\'t go to school', time: '' },
  { subj: 'We', be: 'were', rest: 'very happy at the party', time: 'last night' },
  { subj: 'The weather', be: 'was', rest: 'fine', time: 'last Sunday' },
  { subj: 'You', be: 'were', rest: 'late for school', time: 'yesterday morning' },
  { subj: 'The books', be: 'were', rest: 'on the desk', time: 'just now' },
  { subj: 'I', be: 'was', rest: 'at home', time: 'yesterday evening' },
]

const engPastGens: Generator[] = [
  () => {
    const item = pickOne(pastRegular)
    return {
      type: 'fill',
      stem: `${item.subj} ____ (${item.base}) ${item.rest} ${item.time}.`,
      answer: item.past,
      accepted: [item.past],
      inputHint: '填写动词的过去式',
      hints: [
        `${item.time} 是过去时间，用一般过去时。`,
        `${item.base} 是规则动词，过去式在词尾加 -ed。`,
        `注意拼写：${item.base}→${item.past}。`,
      ],
      steps: [
        { title: '找标志', content: `${item.time} → 一般过去时。` },
        { title: '变过去式', content: `${item.base}→${item.past}。` },
        { title: '填答案', content: `填 ${item.past}。` },
      ],
      explanation: '一般过去时表示过去发生的动作，规则动词的过去式一般加 -ed，注意 study→studied、stop→stopped。',
      errorType: '记忆不牢',
      difficulty: 1,
    }
  },
  () => {
    const item = pickOne(pastIrregular)
    return {
      type: 'fill',
      stem: `${item.subj} ____ (${item.base}) ${item.rest} ${item.time}.`,
      answer: item.past,
      accepted: [item.past],
      inputHint: '填写动词的过去式',
      hints: [
        `${item.time} 是过去时间，用一般过去时。`,
        `${item.base} 是不规则动词，过去式不能直接加 -ed。`,
        `${item.base} 的过去式是 ${item.past}。`,
      ],
      steps: [
        { title: '找标志', content: `${item.time} → 一般过去时。` },
        { title: '回忆不规则变化', content: `${item.base}→${item.past}。` },
        { title: '填答案', content: `填 ${item.past}。` },
      ],
      explanation: '不规则动词的过去式需要成组记忆：go→went, see→saw, buy→bought, eat→ate, take→took, write→wrote, have→had, read→read。',
      errorType: '记忆不牢',
      difficulty: 2,
    }
  },
  () => {
    const item = pickOne(pastBe)
    const singular = item.be === 'was'
    return {
      type: 'fill',
      stem: `${item.subj} ____ (be) ${item.rest}${item.time ? ` ${item.time}` : ''}.`,
      answer: item.be,
      accepted: [item.be],
      inputHint: '填写 be 动词的过去式',
      hints: [
        'be 动词的过去式：am/is→was，are→were。',
        `主语 ${item.subj} 是${singular ? '单数' : '复数'}，be 动词用 ${item.be}。`,
        `填 ${item.be}。`,
      ],
      steps: [
        { title: '定时态', content: '由时间状语可知用一般过去时。' },
        { title: '定 be 动词', content: `${item.subj} 是${singular ? '单数' : '复数'}，用 ${item.be}。` },
      ],
      explanation: '一般过去时中，am/is 变为 was，are 变为 were。',
      errorType: '记忆不牢',
      difficulty: 1,
    }
  },
]

const yesNoItems = [
  { statement: 'Tom plays basketball every day.', question: 'Does Tom play basketball every day?', verbThird: 'plays', base: 'play' },
  { statement: 'Lucy likes reading stories.', question: 'Does Lucy like reading stories?', verbThird: 'likes', base: 'like' },
  { statement: 'Jack goes to school by bike.', question: 'Does Jack go to school by bike?', verbThird: 'goes', base: 'go' },
  { statement: 'Mary watches TV after dinner.', question: 'Does Mary watch TV after dinner?', verbThird: 'watches', base: 'watch' },
  { statement: 'Mike studies English hard.', question: 'Does Mike study English hard?', verbThird: 'studies', base: 'study' },
  { statement: 'She has lunch at school.', question: 'Does she have lunch at school?', verbThird: 'has', base: 'have' },
]

const negativePastItems = [
  { statement: 'Tom watched TV last night.', negative: "Tom didn't watch TV last night.", full: 'Tom did not watch TV last night.', verbPast: 'watched', base: 'watch' },
  { statement: 'She went to the park yesterday.', negative: "She didn't go to the park yesterday.", full: 'She did not go to the park yesterday.', verbPast: 'went', base: 'go' },
  { statement: 'They played football after school.', negative: "They didn't play football after school.", full: 'They did not play football after school.', verbPast: 'played', base: 'play' },
  { statement: 'He saw a film last weekend.', negative: "He didn't see a film last weekend.", full: 'He did not see a film last weekend.', verbPast: 'saw', base: 'see' },
  { statement: 'I bought a new book yesterday.', negative: "I didn't buy a new book yesterday.", full: 'I did not buy a new book yesterday.', verbPast: 'bought', base: 'buy' },
]

const beCanItems = [
  { statement: 'Tom can swim very well.', question: 'Can Tom swim very well?', negative: "Tom can't swim very well.", full: 'Tom cannot swim very well.', focus: 'can' },
  { statement: 'They are in the classroom.', question: 'Are they in the classroom?', negative: "They aren't in the classroom.", full: 'They are not in the classroom.', focus: 'are' },
  { statement: 'The book is on the desk.', question: 'Is the book on the desk?', negative: "The book isn't on the desk.", full: 'The book is not on the desk.', focus: 'is' },
  { statement: 'She can play the piano.', question: 'Can she play the piano?', negative: "She can't play the piano.", full: 'She cannot play the piano.', focus: 'can' },
  { statement: 'He is good at maths.', question: 'Is he good at maths?', negative: "He isn't good at maths.", full: 'He is not good at maths.', focus: 'is' },
]

const engSentenceGens: Generator[] = [
  () => {
    const item = pickOne(yesNoItems)
    return {
      type: 'fill',
      stem: `${item.statement}（改为一般疑问句）`,
      answer: item.question,
      accepted: [item.question],
      inputHint: '注意大小写和标点',
      hints: [
        `句中有实义动词 ${item.verbThird}，主语是第三人称单数，变疑问句要借助 Does。`,
        `Does 后面的动词要还原成原形 ${item.base}。`,
        '把 Does 放在句首，其他成分照写，句末加问号。',
      ],
      steps: [
        { title: '借助动词', content: '主语是第三人称单数，句首加 Does。' },
        { title: '还原动词', content: `${item.verbThird}→${item.base}，其余部分不变。` },
        { title: '写出句子', content: item.question },
      ],
      explanation: '一般现在时第三人称单数的一般疑问句：Does＋主语＋动词原形＋其他？',
      errorType: '表达不规范',
      difficulty: 2,
    }
  },
  () => {
    const item = pickOne(negativePastItems)
    return {
      type: 'fill',
      stem: `${item.statement}（改为否定句）`,
      answer: item.negative,
      accepted: [item.negative, item.full],
      inputHint: '注意大小写和标点',
      hints: [
        `${item.verbPast} 是实义动词过去式，否定句要借助 did。`,
        `didn't 后面的 ${item.verbPast} 要还原成 ${item.base}。`,
        '其余部分照写，句末加句号。',
      ],
      steps: [
        { title: '借助动词', content: '一般过去时否定句用 didn\'t（did not）。' },
        { title: '还原动词', content: `${item.verbPast}→${item.base}。` },
        { title: '写出句子', content: item.negative },
      ],
      explanation: '一般过去时否定句：主语＋didn\'t＋动词原形＋其他。',
      errorType: '表达不规范',
      difficulty: 2,
    }
  },
  () => {
    const item = pickOne(beCanItems)
    const askQuestion = Math.random() < 0.5
    if (askQuestion) {
      return {
        type: 'fill',
        stem: `${item.statement}（改为一般疑问句）`,
        answer: item.question,
        accepted: [item.question],
        inputHint: '注意大小写和标点',
        hints: [
          `句中有 ${item.focus}，变一般疑问句时把它提到句首。`,
          '其余部分照写，句末加问号。',
          `第一人称 I/we 要改成 you（本题不涉及）。`,
        ],
        steps: [
          { title: '找动词', content: `句中有 ${item.focus}，可以直接提前。` },
          { title: '提前并改标点', content: item.question },
        ],
        explanation: '含 be 动词或情态动词 can 的句子，变一般疑问句时直接把 be/can 提到句首。',
        errorType: '表达不规范',
        difficulty: 1,
      }
    }
    return {
      type: 'fill',
      stem: `${item.statement}（改为否定句）`,
      answer: item.negative,
      accepted: [item.negative, item.full],
      inputHint: '注意大小写和标点',
      hints: [
        `句中有 ${item.focus}，否定句直接在它后面加 not。`,
        `可以缩写成 ${item.negative.split(' ')[1]}，也可以写成 ${item.full}。`,
        `其余部分照写，得 ${item.negative}`,
      ],
      steps: [
        { title: '找动词', content: `句中有 ${item.focus}，否定直接在它后面加 not。` },
        { title: '写出句子', content: item.negative },
      ],
      explanation: '含 be 动词或情态动词 can 的否定句，直接在 be/can 后加 not（可缩写）。',
      errorType: '表达不规范',
      difficulty: 1,
    }
  },
]

/* ------------------------------- Senior generators ------------------------------- */

const negText = (n: number): string => String(n).replace('-', '－')

function choiceDraft(
  stem: string,
  correct: string,
  wrongs: string[],
  hints: string[],
  steps: { title: string; content: string }[],
  explanation: string,
  errorType: QuestionDraft['errorType'],
  difficulty: Difficulty,
  extra: Partial<QuestionDraft> = {},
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
    ...extra,
  }
}

function textDraft(
  stem: string,
  answer: string,
  accepted: string[],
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
    accepted,
    hints,
    steps,
    explanation,
    errorType,
    difficulty,
    ...extra,
  }
}

const factorText = (r: number): string => (r >= 0 ? `(x－${r})` : `(x＋${-r})`)

const quadExpr = (r1: number, r2: number): string => {
  const s = r1 + r2
  const p = r1 * r2
  let sPart = ''
  if (s === 1) sPart = '－x'
  else if (s > 0) sPart = `－${s}x`
  else if (s === -1) sPart = '＋x'
  else if (s < 0) sPart = `＋${-s}x`
  let pPart = ''
  if (p > 0) pPart = `＋${p}`
  else if (p < 0) pPart = `－${-p}`
  return `x²${sPart}${pPart}`
}

const smathSetGens: Generator[] = [
  () => {
    const pool = [1, 2, 3, 4, 5, 6, 7, 8]
    const A = shuffle(pool).slice(0, 4).sort((x, y) => x - y)
    const B = shuffle(pool).slice(0, 4).sort((x, y) => x - y)
    const inter = A.filter((x) => B.includes(x))
    const union = Array.from(new Set([...A, ...B])).sort((x, y) => x - y)
    const askInter = inter.length >= 2
    const list = askInter ? inter : union
    const ans = list.length
    const label = askInter ? 'A∩B' : 'A∪B'
    return numericDraft(
      `已知集合 A＝{${A.join(',')}}，B＝{${B.join(',')}}，则 ${label} 中元素的个数为____`,
      String(ans),
      [
        askInter ? '交集就是同时属于 A 和 B 的元素。' : '并集就是把 A 和 B 的元素合在一起，重复的只算一次。',
        `A＝{${A.join(',')}}，B＝{${B.join(',')}}。`,
        askInter ? '找出两个集合都有的元素，再数一数个数。' : '合在一起后去掉重复元素，再数一数个数。',
      ],
      [
        { title: '列举元素', content: `${label}＝{${list.join(',')}}。` },
        { title: '数个数', content: `共有 ${ans} 个元素。` },
      ],
      askInter
        ? '交集取两个集合的公共元素，重复元素只算一个。'
        : '并集取两个集合的所有元素，重复元素只写一次。',
      '概念不清',
      1,
    )
  },
  () => {
    const small = randInt(1, 4)
    const big = small + randInt(1, 4)
    const askSufficient = Math.random() < 0.5
    const stem = askSufficient
      ? `“x＞${big}”是“x＞${small}”的（  ）`
      : `“x＞${small}”是“x＞${big}”的（  ）`
    const correct = askSufficient ? '充分不必要条件' : '必要不充分条件'
    const wrongs = ['充分不必要条件', '必要不充分条件', '充要条件', '既不充分也不必要条件'].filter(
      (item) => item !== correct,
    )
    return choiceDraft(
      stem,
      correct,
      wrongs,
      [
        '分别判断两个方向能否推出：正向成立吗？反向成立吗？',
        `若 x＞${big}，则一定有 x＞${small}；反过来取 x＝${big}，满足 x＞${small} 但不满足 x＞${big}。`,
        '小范围可以推出大范围，所以小范围是大范围的充分不必要条件。',
      ],
      [
        { title: '正向判断', content: `x＞${big} 一定能推出 x＞${small}。` },
        { title: '反向举反例', content: `取 x＝${big}，满足 x＞${small}，但不满足 x＞${big}，所以 x＞${small} 推不出 x＞${big}。` },
        { title: '下结论', content: askSufficient ? `“x＞${big}”是“x＞${small}”的充分不必要条件。` : `“x＞${small}”是“x＞${big}”的必要不充分条件。` },
      ],
      '判断充分必要条件时，小范围推出大范围：小范围是大范围的充分条件，大范围是小范围的必要条件。',
      '概念不清',
      1,
    )
  },
]

const smathIneqGens: Generator[] = [
  () => {
    const r1 = randInt(-3, 2)
    const r2 = r1 + randInt(2, 5)
    const R1 = negText(r1)
    const R2 = negText(r2)
    const gt = Math.random() < 0.5
    const sym = gt ? '＞' : '＜'
    const correct = gt ? `(－∞,${R1})∪(${R2},＋∞)` : `(${R1},${R2})`
    const wrongs = gt
      ? [`(${R1},${R2})`, `(－∞,${R1}]∪[${R2},＋∞)`, `[${R1},${R2}]`]
      : [`(－∞,${R1})∪(${R2},＋∞)`, `(${R1},${R2}]`, `(－∞,${R1}]∪[${R2},＋∞)`]
    return choiceDraft(
      `不等式 ${quadExpr(r1, r2)}${sym}0 的解集为（  ）`,
      correct,
      wrongs,
      [
        '先把二次式因式分解，求出对应方程的两个根。',
        `${quadExpr(r1, r2)}＝${factorText(r1)}${factorText(r2)}，两根为 ${R1} 和 ${R2}。`,
        gt ? '二次项系数为正，大于 0 取“两边”。' : '二次项系数为正，小于 0 取“中间”。',
      ],
      [
        { title: '求根', content: `令 ${quadExpr(r1, r2)}＝0，得 x₁＝${R1}，x₂＝${R2}。` },
        { title: '定解集', content: gt ? '大于取两边，解集为两根之外。' : '小于取中间，解集为两根之间。' },
        { title: '写答案', content: `解集为 ${correct}。` },
      ],
      `解一元二次不等式先因式分解求根，再按“大于取两边、小于取中间”写解集；注意端点是空心还是实心（本题不含等号，用圆括号）。`,
      '概念不清',
      1,
    )
  },
  () => {
    const a = pickOne([4, 9, 16, 25, 36, 49, 64, 81])
    const root = Math.sqrt(a)
    const ans = 2 * root
    return numericDraft(
      `已知 x＞0，则 x＋${a}/x 的最小值为____`,
      String(ans),
      [
        `两项 x 与 ${a}/x 都是正数，且它们的乘积是定值 ${a}。`,
        '可以用基本不等式 a＋b≥2√(ab) 求最小值。',
        `当且仅当 x＝${a}/x，即 x＝${root} 时取等号。`,
      ],
      [
        { title: '验证条件', content: `x＞0，${a}/x＞0，两项乘积 x·(${a}/x)＝${a} 为定值。` },
        { title: '套用公式', content: `x＋${a}/x≥2√${a}＝${ans}。` },
        { title: '验证等号', content: `当 x＝${root} 时取等号，所以最小值为 ${ans}。` },
      ],
      '基本不等式求最值要满足“一正、二定、三相等”：两项乘积为定值时，和的最小值为 2√(ab)。',
      '方法不当',
      1,
    )
  },
]

const smathFuncGens: Generator[] = [
  () => {
    const n = randInt(2, 6)
    const m = randInt(1, 3)
    const ans = n + m
    return numericDraft(
      `计算：log₂${2 ** n}＋lg${10 ** m}＝____`,
      String(ans),
      [
        `log₂${2 ** n} 表示 2 的多少次方等于 ${2 ** n}。`,
        `lg${10 ** m} 是以 10 为底的对数，表示 10 的多少次方等于 ${10 ** m}。`,
        `分别得到 ${n} 和 ${m}，再相加。`,
      ],
      [
        { title: '算对数', content: `log₂${2 ** n}＝${n}，lg${10 ** m}＝${m}。` },
        { title: '求和', content: `${n}＋${m}＝${ans}。` },
      ],
      '把对数式化成指数形式更容易看清：log₂2ⁿ＝n，lg10ⁿ＝n。',
      '计算粗心',
      1,
    )
  },
  () => {
    const k = randInt(1, 3)
    const b = randInt(1, 4)
    const inner = k * k
    const ans = 2 * inner + b
    return numericDraft(
      `已知函数 f(x)＝{2x＋${b}（x≥0），x²（x＜0）}，则 f(f(－${k}))＝____`,
      String(ans),
      [
        '分段函数求值要由内向外：先算内层的 f(－k)。',
        `－${k}＜0，代入下面一段 f(x)＝x²，得 f(－${k})＝${inner}。`,
        `${inner}≥0，再代入上面一段 f(x)＝2x＋${b}，得 ${ans}。`,
      ],
      [
        { title: '求内层', content: `因为 －${k}＜0，所以 f(－${k})＝(－${k})²＝${inner}。` },
        { title: '求外层', content: `因为 ${inner}≥0，所以 f(${inner})＝2×${inner}＋${b}＝${ans}。` },
      ],
      '分段函数求值的关键是判断自变量落在哪一段，由内向外逐层代入。',
      '方法不当',
      2,
    )
  },
]

const smathTrigGens: Generator[] = [
  () => {
    const item = pickOne([
      { a: 3, b: 8, c: 7, C: 60 },
      { a: 5, b: 8, c: 7, C: 60 },
      { a: 7, b: 15, c: 13, C: 60 },
      { a: 8, b: 15, c: 13, C: 60 },
      { a: 3, b: 5, c: 7, C: 120 },
      { a: 7, b: 8, c: 13, C: 120 },
    ])
    const cosPart = item.C === 60 ? `－${item.a * item.b}` : `＋${item.a * item.b}`
    const sq = item.c * item.c
    return numericDraft(
      `在△ABC 中，a＝${item.a}，b＝${item.b}，C＝${item.C}°，则 c＝____`,
      String(item.c),
      [
        '已知两边及其夹角，求第三边用余弦定理。',
        `c²＝a²＋b²－2ab·cosC，其中 cos${item.C}°＝${item.C === 60 ? '1/2' : '－1/2'}。`,
        `代入得 c²＝${item.a ** 2}＋${item.b ** 2}${cosPart}＝${sq}，再开方。`,
      ],
      [
        { title: '写公式', content: '由余弦定理 c²＝a²＋b²－2ab·cosC。' },
        { title: '代入计算', content: `c²＝${item.a ** 2}＋${item.b ** 2}${cosPart}＝${sq}。` },
        { title: '开方', content: `因为 c＞0，所以 c＝${item.c}。` },
      ],
      '已知两边及夹角求第三边用余弦定理；cos60°＝1/2，cos120°＝－1/2，注意符号。',
      '方法不当',
      1,
    )
  },
  () => {
    const item = pickOne([{ s: 3, c: 4 }, { s: 4, c: 3 }])
    const ans = `-${item.c}/5`
    const ansFull = `－${item.c}/5`
    return numericDraft(
      `已知 sinα＝${item.s}/5，且 α 是第二象限角，则 cosα＝____`,
      ans,
      [
        '利用同角三角函数基本关系 sin²α＋cos²α＝1。',
        `cos²α＝1－sin²α＝1－${item.s ** 2}/25＝${25 - item.s ** 2}/25。`,
        'α 是第二象限角，cosα＜0，所以取负值。',
      ],
      [
        { title: '求平方', content: `cos²α＝1－sin²α＝1－${item.s ** 2}/25＝${25 - item.s ** 2}/25。` },
        { title: '定符号', content: '第二象限角的余弦值为负。' },
        { title: '开方', content: `cosα＝${ansFull}。` },
      ],
      '同角关系 sin²α＋cos²α＝1 求值时，开方后要根据角所在象限确定正负号。',
      '概念不清',
      2,
      { accepted: [ans, ansFull] },
    )
  },
]

const smathVectorGens: Generator[] = [
  () => {
    let x1 = 0
    let y1 = 0
    let x2 = 0
    let y2 = 0
    while (x1 === 0 && y1 === 0) {
      x1 = randInt(-4, 5)
      y1 = randInt(-4, 5)
    }
    while (x2 === 0 && y2 === 0) {
      x2 = randInt(-4, 5)
      y2 = randInt(-4, 5)
    }
    const dot = x1 * x2 + y1 * y2
    return numericDraft(
      `已知向量 a＝(${negText(x1)},${negText(y1)})，b＝(${negText(x2)},${negText(y2)})，则 a·b＝____`,
      String(dot),
      [
        '向量数量积的坐标公式：a·b＝x₁x₂＋y₁y₂。',
        `代入：${negText(x1)}×${negText(x2)}＋${negText(y1)}×${negText(y2)}。`,
        `注意符号，计算结果是 ${negText(dot)}。`,
      ],
      [
        { title: '写公式', content: 'a·b＝x₁x₂＋y₁y₂。' },
        { title: '代入计算', content: `a·b＝${negText(x1)}×${negText(x2)}＋${negText(y1)}×${negText(y2)}＝${negText(dot)}。` },
      ],
      '数量积的坐标运算等于对应坐标乘积之和，计算时先定符号再相乘。',
      '计算粗心',
      1,
      { accepted: [String(dot), negText(dot)] },
    )
  },
  () => {
    const y = randInt(1, 4)
    const ans = -2 * y
    return numericDraft(
      `已知向量 a＝(x,2)，b＝(1,${y})，且 a⊥b，则 x＝____`,
      String(ans),
      [
        '两向量垂直的充要条件是数量积为 0，即 a·b＝0。',
        `由坐标公式：x×1＋2×${y}＝0。`,
        `解得 x＝${negText(ans)}。`,
      ],
      [
        { title: '列方程', content: `a⊥b ⇔ a·b＝x×1＋2×${y}＝0。` },
        { title: '解方程', content: `x＋${2 * y}＝0，所以 x＝${negText(ans)}。` },
      ],
      'a⊥b ⇔ a·b＝0；用坐标表示就是 x₁x₂＋y₁y₂＝0。',
      '概念不清',
      1,
      { accepted: [String(ans), negText(ans)] },
    )
  },
]

const smathSeqGens: Generator[] = [
  () => {
    const a1 = randInt(1, 6)
    const d = randInt(1, 4)
    const n = randInt(5, 9)
    const ans = a1 + (n - 1) * d
    return numericDraft(
      `已知等差数列 {an} 的首项 a₁＝${a1}，公差 d＝${d}，则 a${n}＝____`,
      String(ans),
      [
        '等差数列通项公式：aₙ＝a₁＋(n－1)d。',
        `这里 n＝${n}，所以 a${n}＝${a1}＋(${n}－1)×${d}。`,
        `先算 (${n}－1)×${d}＝${(n - 1) * d}，再加上首项 ${a1}。`,
      ],
      [
        { title: '写通项', content: 'aₙ＝a₁＋(n－1)d。' },
        { title: '代入', content: `a${n}＝${a1}＋${n - 1}×${d}＝${a1}＋${(n - 1) * d}＝${ans}。` },
      ],
      '等差数列通项公式 aₙ＝a₁＋(n－1)d，注意是 (n－1) 个公差。',
      '计算粗心',
      1,
    )
  },
  () => {
    const a1 = randInt(1, 3)
    const q = pickOne([2, 3])
    const n = q === 2 ? 4 : 3
    const qn = q ** n
    const ans = (a1 * (qn - 1)) / (q - 1)
    return numericDraft(
      `已知等比数列 {an} 的首项 a₁＝${a1}，公比 q＝${q}，则前 ${n} 项和 S${n}＝____`,
      String(ans),
      [
        '等比数列前 n 项和公式：Sₙ＝a₁(qⁿ－1)/(q－1)（q≠1）。',
        `这里 qⁿ＝${q}^${n}＝${qn}，所以 S${n}＝${a1}×(${qn}－1)/(${q}－1)。`,
        `先算括号里 ${qn}－1＝${qn - 1}，再乘 ${a1}、除以 ${q - 1}。`,
      ],
      [
        { title: '写公式', content: 'Sₙ＝a₁(qⁿ－1)/(q－1)。' },
        { title: '代入计算', content: `S${n}＝${a1}×(${qn}－1)/(${q}－1)＝${a1}×${qn - 1}/${q - 1}＝${ans}。` },
      ],
      '等比数列求和先判断 q 是否为 1；q≠1 时用 Sₙ＝a₁(qⁿ－1)/(q－1)。',
      '方法不当',
      2,
    )
  },
]

const smathSolidGens: Generator[] = [
  () => {
    const r = randInt(1, 4)
    const h = randInt(2, 8)
    const ans = r * r * h
    return numericDraft(
      `已知圆柱的底面半径 r＝${r}，高 h＝${h}，则它的体积 V＝____π`,
      String(ans),
      [
        '圆柱的体积公式是 V＝πr²h。',
        `先算 r²＝${r}²＝${r * r}。`,
        `再乘高 h＝${h}，得 ${ans}π。`,
      ],
      [
        { title: '写公式', content: 'V＝πr²h。' },
        { title: '代入', content: `V＝π×${r}²×${h}＝${ans}π。` },
      ],
      '圆柱体积 V＝πr²h，注意题目已给出“____π”，横线处只填 π 前面的系数。',
      '记忆不牢',
      1,
    )
  },
  () => {
    const R = randInt(1, 6)
    const ans = 4 * R * R
    return numericDraft(
      `已知球的半径 R＝${R}，则它的表面积 S＝____π`,
      String(ans),
      [
        '球的表面积公式是 S＝4πR²。',
        `先算 R²＝${R}²＝${R * R}。`,
        `再乘 4，得 ${ans}π。`,
      ],
      [
        { title: '写公式', content: 'S＝4πR²。' },
        { title: '代入', content: `S＝4π×${R}²＝${ans}π。` },
      ],
      '球的表面积 S＝4πR²，体积 V＝(4/3)πR³，两个公式不要记混。',
      '记忆不牢',
      1,
    )
  },
  () => {
    const r = randInt(2, 5)
    const l = r + randInt(1, 5)
    const ans = r * l
    return numericDraft(
      `已知圆锥的底面半径 r＝${r}，母线长 l＝${l}，则它的侧面积 S＝____π`,
      String(ans),
      [
        '圆锥的侧面积公式是 S＝πrl（r 为底面半径，l 为母线长）。',
        `代入 r＝${r}，l＝${l}。`,
        `计算 ${r}×${l}＝${ans}，得 ${ans}π。`,
      ],
      [
        { title: '写公式', content: 'S侧＝πrl。' },
        { title: '代入', content: `S＝π×${r}×${l}＝${ans}π。` },
      ],
      '圆锥侧面积 S＝πrl，注意母线 l 不是高 h，不要代错。',
      '记忆不牢',
      1,
    )
  },
]

const smathConicGens: Generator[] = [
  () => {
    const item = pickOne([
      { a: 5, b: 3 },
      { a: 5, b: 4 },
      { a: 10, b: 6 },
      { a: 10, b: 8 },
      { a: 13, b: 5 },
      { a: 13, b: 12 },
      { a: 25, b: 7 },
    ])
    const c = Math.sqrt(item.a ** 2 - item.b ** 2)
    const ans = fractionText(c, item.a)
    return numericDraft(
      `已知椭圆 x²/${item.a ** 2}＋y²/${item.b ** 2}＝1，则它的离心率 e＝____`,
      ans,
      [
        '椭圆中 a²＝b²＋c²，离心率 e＝c/a。',
        `这里 a²＝${item.a ** 2}，b²＝${item.b ** 2}，所以 c²＝${item.a ** 2}－${item.b ** 2}＝${item.a ** 2 - item.b ** 2}。`,
        `得 c＝${c}，所以 e＝${c}/${item.a}。`,
      ],
      [
        { title: '求 c', content: `c²＝a²－b²＝${item.a ** 2}－${item.b ** 2}＝${item.a ** 2 - item.b ** 2}，c＝${c}。` },
        { title: '求离心率', content: `e＝c/a＝${c}/${item.a}。` },
      ],
      '椭圆的离心率 e＝c/a，且 a²＝b²＋c²（a 最大）。',
      '概念不清',
      2,
      { accepted: fractionAccepted(c, item.a) },
    )
  },
  () => {
    const item = pickOne([
      { a: 3, b: 4 },
      { a: 6, b: 8 },
      { a: 5, b: 12 },
      { a: 8, b: 15 },
      { a: 9, b: 12 },
      { a: 7, b: 24 },
    ])
    const c = Math.sqrt(item.a ** 2 + item.b ** 2)
    const ans = fractionText(c, item.a)
    return numericDraft(
      `已知双曲线 x²/${item.a ** 2}－y²/${item.b ** 2}＝1，则它的离心率 e＝____`,
      ans,
      [
        '双曲线中 c²＝a²＋b²，离心率 e＝c/a。',
        `这里 a²＝${item.a ** 2}，b²＝${item.b ** 2}，所以 c²＝${item.a ** 2}＋${item.b ** 2}＝${item.a ** 2 + item.b ** 2}。`,
        `得 c＝${c}，所以 e＝${c}/${item.a}。`,
      ],
      [
        { title: '求 c', content: `c²＝a²＋b²＝${item.a ** 2}＋${item.b ** 2}＝${item.a ** 2 + item.b ** 2}，c＝${c}。` },
        { title: '求离心率', content: `e＝c/a＝${c}/${item.a}。` },
      ],
      '双曲线的离心率 e＝c/a，且 c²＝a²＋b²（c 最大），与椭圆的 a²＝b²＋c² 区分开。',
      '概念不清',
      2,
      { accepted: fractionAccepted(c, item.a) },
    )
  },
]

const smathProbGens: Generator[] = [
  () => {
    const n = randInt(4, 9)
    const ans = (n * (n - 1)) / 2
    return numericDraft(
      `(1＋x)^${n} 的展开式中，x² 的系数为____`,
      String(ans),
      [
        '二项展开式的通项公式：T₍ᵣ₊₁₎＝C(n,r)·xʳ。',
        '要求 x² 的系数，令 r＝2。',
        `所以系数是 C(${n},2)＝${n}×${n - 1}/2。`,
      ],
      [
        { title: '写通项', content: `(1＋x)^${n} 的通项为 C(${n},r)xʳ。` },
        { title: '令 r＝2', content: `x² 的系数为 C(${n},2)＝${n}×${n - 1}/2＝${ans}。` },
      ],
      '(1＋x)ⁿ 展开式中 xʳ 的系数就是组合数 C(n,r)，计算 C(n,2)＝n(n－1)/2。',
      '记忆不牢',
      1,
    )
  },
  () => {
    const b = randInt(2, 4)
    const g = randInt(2, 3)
    const total = ((b + g) * (b + g - 1)) / 2
    const favor = b * g
    const ans = fractionText(favor, total)
    return numericDraft(
      `从 ${b} 名男生和 ${g} 名女生中任选 2 人，恰好选到 1 名男生和 1 名女生的概率为____`,
      ans,
      [
        `从 ${b + g} 人中任选 2 人，总选法有 C(${b + g},2)＝${total} 种。`,
        `恰好 1 男 1 女：男生有 ${b} 种选法，女生有 ${g} 种选法，共 ${b}×${g}＝${favor} 种。`,
        `概率＝${favor}/${total}，约分得 ${ans}。`,
      ],
      [
        { title: '求总选法', content: `总选法 C(${b + g},2)＝${total}。` },
        { title: '求符合条件的选法', content: `1 男 1 女共有 ${b}×${g}＝${favor} 种。` },
        { title: '求概率', content: `P＝${favor}/${total}＝${ans}。` },
      ],
      '古典概型概率＝符合条件的基本事件数 ÷ 基本事件总数；组合数 C(n,2)＝n(n－1)/2。',
      '方法不当',
      2,
      { accepted: fractionAccepted(favor, total) },
    )
  },
]

const smathDerivGens: Generator[] = [
  () => {
    const a = randInt(1, 9)
    const ans = 3 + a
    return numericDraft(
      `已知函数 f(x)＝x³＋${a}x，则 f′(1)＝____`,
      String(ans),
      [
        '先对函数求导：f′(x)＝3x²＋a。',
        '再把 x＝1 代入导函数。',
        `f′(1)＝3×1²＋${a}＝${ans}。`,
      ],
      [
        { title: '求导', content: `f′(x)＝3x²＋${a}。` },
        { title: '代入', content: `f′(1)＝3＋${a}＝${ans}。` },
      ],
      '求某点处的导数值，先求导函数，再把 x 的值代入。',
      '计算粗心',
      1,
    )
  },
  () => {
    const c = randInt(5, 12)
    const ans = c - 4
    return numericDraft(
      `已知函数 f(x)＝x³－3x²＋${c}，则 f(x) 的极小值为____`,
      String(ans),
      [
        '先求导：f′(x)＝3x²－6x＝3x(x－2)。',
        '令 f′(x)＝0，得 x＝0 或 x＝2；在 x＝2 左侧递减、右侧递增，所以 x＝2 处取极小值。',
        `把 x＝2 代入原函数：f(2)＝8－12＋${c}＝${ans}。`,
      ],
      [
        { title: '求导找极值点', content: 'f′(x)＝3x²－6x＝3x(x－2)，令 f′(x)＝0 得 x＝0 或 x＝2。' },
        { title: '判断极小值点', content: '当 0＜x＜2 时 f′(x)＜0，当 x＞2 时 f′(x)＞0，所以 x＝2 是极小值点。' },
        { title: '求极小值', content: `f(2)＝8－12＋${c}＝${ans}。` },
      ],
      '求极值先求导找导数为 0 的点，再判断导数符号变化；极小值是函数值，不是 x 的值。',
      '方法不当',
      2,
    )
  },
]

const sengTenseGens: Generator[] = [
  () =>
    textDraft(
      'The old temple ____ (repair) last year.',
      'was repaired',
      ['was repaired'],
      ['last year 表示过去的时间，用一般过去时。', 'temple 与 repair 是被动关系，寺庙是被修缮的。', '一般过去时的被动语态用 was/were＋过去分词。'],
      [
        { title: '定时态', content: 'last year 是一般过去时的标志。' },
        { title: '定语态', content: '主语 The old temple 是动作承受者，用被动 was repaired。' },
      ],
      '一般过去时的被动语态：was/were＋过去分词。',
      '概念不清',
      1,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
  () =>
    textDraft(
      'So far, we ____ (visit) three museums in Nanjing.',
      'have visited',
      ['have visited'],
      ['So far 表示“到目前为止”，是现在完成时的标志。', '主语 we 是复数，助动词用 have。', 'visit 的过去分词是 visited。'],
      [
        { title: '定时态', content: 'So far 用现在完成时。' },
        { title: '定形式', content: '主语 we 用 have＋过去分词 visited。' },
      ],
      'so far、up to now 常与现在完成时连用。',
      '概念不清',
      1,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
  () =>
    textDraft(
      'Look! The children ____ (fly) kites in the park.',
      'are flying',
      ['are flying'],
      ['Look! 提示动作正在发生，用现在进行时。', '主语 The children 是复数，be 动词用 are。', 'fly 的现在分词是 flying。'],
      [
        { title: '定时态', content: 'Look! 用现在进行时。' },
        { title: '定形式', content: '主语 children 是复数，用 are flying。' },
      ],
      '现在进行时结构为 am/is/are＋现在分词，fly 变 flying。',
      '概念不清',
      1,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
  () =>
    textDraft(
      'If it ____ (rain) tomorrow, we will stay at home.',
      'rains',
      ['rains'],
      ['if 引导条件状语从句，主句用一般将来时，从句用一般现在时表将来。', '主语 it 是第三人称单数。', 'rain 的第三人称单数形式是 rains。'],
      [
        { title: '判断句型', content: '主将从现：主句 will stay，从句用一般现在时。' },
        { title: '定形式', content: '主语 it 为三单，用 rains。' },
      ],
      'if 条件状语从句遵循“主将从现”原则。',
      '记忆不牢',
      1,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
  () =>
    textDraft(
      'By the end of last term, he ____ (read) ten English novels.',
      'had read',
      ['had read'],
      ['By the end of last term 表示“到上学期末为止”，是过去完成时的标志。', '“读完十本小说”发生在“上学期末”之前，是“过去的过去”。', 'read 的过去分词形式仍是 read。'],
      [
        { title: '定时态', content: 'By the end of＋过去时间，用过去完成时。' },
        { title: '定形式', content: 'had＋过去分词 read。' },
      ],
      '过去完成时结构为 had＋过去分词，常与 by the end of＋过去时间连用。',
      '概念不清',
      2,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
]

const sengClauseGens: Generator[] = [
  () =>
    textDraft(
      'The man ____ is standing under the tree is my uncle.',
      'who',
      ['who', 'that'],
      ['先行词 The man 指人。', '从句 ____ is standing under the tree 缺少主语。', '指人且作主语，用 who（也可用 that）。'],
      [
        { title: '找先行词', content: '先行词 The man 指人。' },
        { title: '分析成分', content: '从句缺主语，用关系代词 who/that。' },
      ],
      '关系代词 who 指人，在从句中作主语。',
      '概念不清',
      1,
      { inputHint: '填写一个关系词' },
    ),
  () =>
    textDraft(
      'This is the village ____ I spent my childhood.',
      'where',
      ['where', 'in which'],
      ['先行词 the village 表示地点。', '从句 I spent my childhood 中主语、谓语、宾语齐全，缺地点状语。', '缺地点状语用关系副词 where（＝in which）。'],
      [
        { title: '找先行词', content: '先行词 the village 表地点。' },
        { title: '分析成分', content: '从句不缺主宾，缺地点状语，用 where。' },
      ],
      '关系副词 where 在从句中作地点状语，相当于“介词＋which”。',
      '概念不清',
      1,
      { inputHint: '填写一个关系词' },
    ),
  () =>
    textDraft(
      'I have a friend ____ mother is a nurse.',
      'whose',
      ['whose'],
      ['先行词 a friend 指人。', '空格后是名词 mother，表示“朋友的妈妈”，需要作定语的关系代词。', '表示所属关系用 whose。'],
      [
        { title: '找先行词', content: '先行词 a friend 指人。' },
        { title: '分析成分', content: 'mother 前缺定语，表“朋友的”，用 whose。' },
      ],
      'whose 在定语从句中作定语，后接名词。',
      '概念不清',
      1,
      { inputHint: '填写一个关系词' },
    ),
  () =>
    textDraft(
      'The film ____ we saw last night was wonderful.',
      'which',
      ['which', 'that'],
      ['先行词 The film 指物。', '从句 we saw ____ last night 中 saw 缺宾语。', '指物且作宾语，用 which 或 that。'],
      [
        { title: '找先行词', content: '先行词 The film 指物。' },
        { title: '分析成分', content: 'saw 缺宾语，用关系代词 which/that。' },
      ],
      '关系代词 which/that 指物，在从句中作宾语时可以省略。',
      '概念不清',
      1,
      { inputHint: '填写一个关系词' },
    ),
  () =>
    textDraft(
      'Everything ____ he said at the meeting was true.',
      'that',
      ['that'],
      ['先行词是不定代词 Everything。', '先行词为 all、everything、anything、nothing 等不定代词时，关系代词只用 that。', '从句 he said 缺宾语，用 that。'],
      [
        { title: '找先行词', content: '先行词是不定代词 Everything。' },
        { title: '用特殊规则', content: '先行词为不定代词时只用 that。' },
      ],
      '先行词是 all、everything、anything、nothing 等不定代词时，关系代词只用 that。',
      '记忆不牢',
      2,
      { inputHint: '填写一个关系词' },
    ),
]

const sengGrammarfillGens: Generator[] = [
  () =>
    textDraft(
      'The news made everyone ____ (excite).',
      'excited',
      ['excited'],
      ['make sb.＋形容词，表示“使某人处于某种状态”。', 'everyone 指人，表示“感到兴奋的”。', 'excite 的 -ed 形容词是 excited。'],
      [
        { title: '判断形式', content: 'make＋宾语＋形容词作宾补。' },
        { title: '选词', content: '人感到兴奋用 excited。' },
      ],
      'excited 表示“（人）感到兴奋的”，exciting 表示“（事物）令人兴奋的”。',
      '概念不清',
      1,
      { inputHint: '用括号中单词的适当形式填空' },
    ),
  () =>
    textDraft(
      'It is important for students to learn to manage ____ (they) time.',
      'their',
      ['their'],
      ['空格后是名词 time，前面需要形容词性物主代词。', 'they 的形容词性物主代词是 their。', 'their time 表示“他们的时间”。'],
      [
        { title: '判断词性', content: '修饰名词 time 要用形容词性物主代词。' },
        { title: '确定答案', content: 'they → their。' },
      ],
      '形容词性物主代词后面必须接名词，they 的形容词性物主代词是 their。',
      '表达不规范',
      1,
      { inputHint: '用括号中单词的适当形式填空' },
    ),
  () =>
    textDraft(
      'Nanjing is famous for its long history and ____ (beauty) scenery.',
      'beautiful',
      ['beautiful'],
      ['空格后是名词 scenery，需要形容词修饰。', 'beauty 是名词，其形容词形式是 beautiful。', 'beautiful scenery 意为“美丽的风景”。'],
      [
        { title: '判断词性', content: '修饰名词 scenery 用形容词。' },
        { title: '词形转换', content: 'beauty → beautiful。' },
      ],
      'beauty 是名词“美”，beautiful 是形容词“美丽的”，beautifully 是副词。',
      '记忆不牢',
      1,
      { inputHint: '用括号中单词的适当形式填空' },
    ),
  () =>
    textDraft(
      'He spoke so ____ (clear) that everyone understood him.',
      'clearly',
      ['clearly'],
      ['空格在动词 spoke 后，修饰动词要用副词。', 'clear 的副词形式是 clearly。', 'so clearly that... 表示“如此清楚以至于……”。'],
      [
        { title: '判断词性', content: '修饰动词 spoke 用副词。' },
        { title: '词形转换', content: 'clear → clearly。' },
      ],
      '副词修饰动词，形容词变副词一般在词尾加 -ly。',
      '表达不规范',
      1,
      { inputHint: '用括号中单词的适当形式填空' },
    ),
  () =>
    textDraft(
      'The girl was happy ____ (hear) the good news.',
      'to hear',
      ['to hear'],
      ['be happy to do sth. 表示“高兴做某事”。', '空格处用不定式表示高兴的原因。', 'hear 的不定式是 to hear。'],
      [
        { title: '识别搭配', content: 'be happy to do sth. 高兴做某事。' },
        { title: '确定形式', content: '用不定式 to hear。' },
      ],
      '表示情绪的形容词（happy、glad、sorry 等）后常接不定式说明原因。',
      '记忆不牢',
      1,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
]

/* --------------------------- 语文 / 英语 变式题生成器 --------------------------- */

const schnDictationGens: Generator[] = [
  () =>
    textDraft(
      '《师说》中，韩愈用“是故无贵无贱，无长无少，____，____”阐明从师的标准。',
      '道之所存师之所存也',
      ['道之所存，师之所存也', '道之所存师之所存也'],
      ['这句话出自《师说》第一段。', '意思是：道理存在的地方，就是老师存在的地方。', '原文：“是故无贵无贱，无长无少，道之所存，师之所存也。”'],
      [
        { title: '定位原文', content: '《师说》：“是故无贵无贱，无长无少，道之所存，师之所存也。”' },
        { title: '写准句子', content: '“道之所存”与“师之所存”结构相同，注意“存”不要写成“在”。' },
      ],
      '这两句说明从师的标准是“道”之所在，而不是地位高低、年龄大小。',
      '记忆不牢',
      1,
      { inputHint: '填写空缺部分' },
    ),
  () =>
    textDraft(
      '《赤壁赋》中，苏轼用“舞幽壑之潜蛟，____”描写箫声的感染力。',
      '泣孤舟之嫠妇',
      ['泣孤舟之嫠妇'],
      ['这句话出自《赤壁赋》第一段，写客人吹箫。', '“舞”和“泣”都是使动用法，使……起舞、使……哭泣。', '原文：“舞幽壑之潜蛟，泣孤舟之嫠妇。”'],
      [
        { title: '定位原文', content: '《赤壁赋》：“舞幽壑之潜蛟，泣孤舟之嫠妇。”' },
        { title: '写准字形', content: '“嫠”指寡妇，注意字形；“泣”是使动用法。' },
      ],
      '“泣孤舟之嫠妇”意为使孤舟上的寡妇哭泣，极写箫声之悲。',
      '记忆不牢',
      2,
      { inputHint: '填写空缺部分' },
    ),
  () =>
    textDraft(
      '《琵琶行》中，白居易用“同是天涯沦落人，____”表达与琵琶女的同病相怜。',
      '相逢何必曾相识',
      ['相逢何必曾相识'],
      ['这句话出自《琵琶行》结尾部分。', '诗人由琵琶女的身世联想到自己的贬谪遭遇。', '原文：“同是天涯沦落人，相逢何必曾相识！”'],
      [
        { title: '定位原文', content: '《琵琶行》：“同是天涯沦落人，相逢何必曾相识！”' },
        { title: '写准句子', content: '注意“逢”不要写成“缝”，“曾”不要写成“增”。' },
      ],
      '这两句由琵琶女的身世引发诗人对自身遭遇的感慨，成为千古名句。',
      '记忆不牢',
      1,
      { inputHint: '填写空缺部分' },
    ),
  () =>
    textDraft(
      '《念奴娇·赤壁怀古》中，苏轼用“江山如画，____”赞叹赤壁的壮丽景色。',
      '一时多少豪杰',
      ['一时多少豪杰'],
      ['这句话出自《念奴娇·赤壁怀古》上阕结尾。', '上阕写景，由赤壁壮景引出对古代豪杰的追怀。', '原文：“江山如画，一时多少豪杰。”'],
      [
        { title: '定位原文', content: '《念奴娇·赤壁怀古》：“江山如画，一时多少豪杰。”' },
        { title: '写准句子', content: '注意“豪杰”不要写成“豪结”。' },
      ],
      '“江山如画，一时多少豪杰”承上启下，由写景过渡到怀古。',
      '记忆不牢',
      1,
      { inputHint: '填写空缺部分' },
    ),
  () =>
    textDraft(
      '《永遇乐·京口北固亭怀古》中，辛弃疾用“想当年，金戈铁马，____”赞颂刘裕北伐的雄壮气势。',
      '气吞万里如虎',
      ['气吞万里如虎'],
      ['这句话出自《永遇乐·京口北固亭怀古》上阕。', '“金戈铁马”写军队装备精良，“气吞万里如虎”写气势如虎。', '原文：“想当年，金戈铁马，气吞万里如虎。”'],
      [
        { title: '定位原文', content: '《永遇乐·京口北固亭怀古》：“想当年，金戈铁马，气吞万里如虎。”' },
        { title: '写准句子', content: '注意“吞”不要写成“屯”。' },
      ],
      '词人借刘裕北伐的雄壮气势，抒发对英雄的仰慕和收复失地的渴望。',
      '记忆不牢',
      2,
      { inputHint: '填写空缺部分' },
    ),
]

const schnLangGens: Generator[] = [
  () =>
    choiceDraft(
      '下列各句中，没有语病的一项是（  ）',
      '为了防止这类事故再次发生，学校加强了安全教育。',
      [
        '通过这次社会实践活动，使同学们增长了见识。',
        '能否取得好成绩，关键在于平时的努力。',
        '他大约花了整整两个小时才完成作业。',
      ],
      [
        '先看句子成分是否完整，再看前后是否两面对一面、是否自相矛盾。',
        '“通过……使……”会造成主语残缺；“能否”与“努力”两面对一面；“大约”与“整整”自相矛盾。',
        '只有第一项没有语病。',
      ],
      [
        { title: '逐项排查', content: '第二项删去“通过”或“使”；第三项“能否”是两面，应删去；第四项“大约”与“整整”矛盾。' },
        { title: '确认答案', content: '第一项“为了防止这类事故再次发生”搭配得当，句子完整。' },
      ],
      '常见病句类型：成分残缺、两面对一面、自相矛盾。',
      '表达不规范',
      1,
    ),
  () =>
    choiceDraft(
      '下列各句中，加点的成语使用正确的一项是（  ）',
      '他做事一丝不苟，深受老师和同学们的信任。',
      [
        '面对突如其来的困难，他处心积虑地寻找解决办法。',
        '他的演讲夸夸其谈，赢得了阵阵掌声。',
        '这篇文章文不加点，读起来十分吃力。',
      ],
      [
        '先判断成语的褒贬色彩和准确含义。',
        '“处心积虑”“夸夸其谈”是贬义词；“文不加点”指文章一气呵成，不是没有标点。',
        '“一丝不苟”形容做事认真细致，使用正确。',
      ],
      [
        { title: '辨明褒贬', content: '“处心积虑”“夸夸其谈”是贬义词，感情色彩不当。' },
        { title: '理解词义', content: '“文不加点”指文章一气呵成，无需修改；“一丝不苟”使用正确。' },
      ],
      '成语题要注意褒贬色彩和望文生义。',
      '记忆不牢',
      1,
    ),
  () =>
    choiceDraft(
      '下列各句中，表达得体的一项是（  ）',
      '家父最近身体不适，感谢您的垂念。',
      [
        '令尊大人近来可好？我改天一定光临寒舍看望他。',
        '您送我的礼物我已惠存，特此感谢。',
        '这个问题我已请教过您，您就不必不耻下问了。',
      ],
      [
        '谦辞用于自己，敬辞用于对方。',
        '“光临”用于对方来到自己这里，“寒舍”指自己的家，不能用于对方； “惠存”用于请别人保存自己的东西；“不耻下问”指向地位低的人请教。',
        '“家父”“垂念”使用得体。',
      ],
      [
        { title: '辨谦敬', content: '“令尊”是敬辞指对方父亲，“寒舍”是谦辞指自己家，不能连用为“光临寒舍看望他”。' },
        { title: '确认答案', content: '“家父”是谦辞，“垂念”是敬辞，使用得体。' },
      ],
      '语言得体要分清谦辞和敬辞，看对象、看场合。',
      '表达不规范',
      1,
    ),
  () =>
    textDraft(
      '在下面句子横线处补写恰当的关联词语，使语意完整：____ 他年纪不大，但做事很稳重。',
      '虽然',
      ['虽然', '尽管'],
      ['后半句有“但”，表示转折关系。', '前半句说“年纪不大”，与“做事很稳重”形成转折。', '表示让步转折的关联词用“虽然”（或“尽管”）。'],
      [
        { title: '找关联词', content: '“但”提示前后是转折关系。' },
        { title: '填关联词', content: '前半句让步，填“虽然”或“尽管”。' },
      ],
      '“虽然……但……”表示转折关系，前后语义相反或相对。',
      '表达不规范',
      1,
      { inputHint: '填写一个关联词语' },
    ),
  () =>
    choiceDraft(
      '下列句子中，使用的修辞手法与其他三项不同的一项是（  ）',
      '那棵老槐树在风中频频点头，仿佛在欢迎远道而来的客人。',
      ['远处的紫金山像一位沉睡的巨人。', '秦淮河的水，绿得像一块无瑕的翡翠。', '明城墙像一条巨龙，蜿蜒在金陵大地上。'],
      [
        '先判断每个句子用了什么修辞。',
        '“像一位沉睡的巨人”“像一块无瑕的翡翠”“像一条巨龙”都是比喻。',
        '“老槐树频频点头”把树当作人来写，是拟人。',
      ],
      [
        { title: '逐句判断', content: '后三句都有“像……”的比喻词，把事物比作另一事物，是比喻。' },
        { title: '确认答案', content: '第一句“频频点头”赋予老槐树人的动作，是拟人。' },
      ],
      '比喻是打比方，拟人是把物当作人来写，注意区分。',
      '概念不清',
      1,
    ),
]

const schnClassicGens: Generator[] = [
  () =>
    choiceDraft(
      '下列对文言句中词语的解释，不正确的一项是（  ）',
      '《赤壁赋》“而卒莫消长也”的“卒”，意为“士兵”。',
      [
        '《劝学》“虽有槁暴”的“暴”，通“曝”，意为“晒干”。',
        '《师说》“师道之不传也久矣”的“道”，意为“风尚”。',
        '《廉颇蔺相如列传》“拜为上卿”的“拜”，意为“授予官职”。',
      ],
      [
        '“而卒莫消长也”的意思是“而最终也没有增减”。',
        '“卒”在这里是副词，意为“终究、最终”，不是“士兵”。',
        '其他三项的解释都正确。',
      ],
      [
        { title: '逐项辨析', content: '“暴”通“曝”，“道”指风尚，“拜”指授予官职，均正确。' },
        { title: '定位错误', content: '“卒莫消长也”的“卒”是“终究”的意思。' },
      ],
      '文言实词要结合语境推断，“卒”既可指士兵，也可作副词“终究”。',
      '记忆不牢',
      2,
    ),
  () =>
    choiceDraft(
      '下列句中“之”字的意义和用法，与“师道之不传也久矣”中的“之”相同的一项是（  ）',
      '道之所存，师之所存也',
      ['句读之不知', '蚓无爪牙之利', '輮使之然也'],
      [
        '“师道之不传也久矣”中，“之”用在主语和谓语之间，取消句子独立性。',
        '“句读之不知”的“之”是宾语前置的标志；“蚓无爪牙之利”的“之”是定语后置的标志；“輮使之然也”的“之”是代词。',
        '“道之所存”中“之”也是用在主谓之间，取消句子独立性。',
      ],
      [
        { title: '分析原句', content: '“师道之不传也久矣”中“师道不传”本可独立成句，加“之”后作主语，取消句子独立性。' },
        { title: '逐项比对', content: '“道之所存，师之所存也”中的“之”同样用于主谓之间。' },
      ],
      '“之”用在主谓之间，取消句子独立性，不译。',
      '概念不清',
      2,
    ),
  () =>
    choiceDraft(
      '下列对句子的翻译，最恰当的一项是（  ）',
      '君子广泛地学习，而且每天对自己检查反省，就能智慧明达，行为没有过错了。',
      [
        '君子学问渊博，每天参观反省自己，就能知道明白，行为没有过错了。',
        '君子广泛地学习，而且每天参加反省，就能智慧明达，行为没有过错了。',
        '君子广博地学习，而且每天对自己检查反省，就能知道明天的事情，行为没有过错了。',
      ],
      [
        '原句是“君子博学而日参省乎己，则知明而行无过矣”。',
        '“博学”是广泛地学习，“参省乎己”是对自己检查反省，“知明”是智慧明达。',
        '“参省”不是“参观反省”，“知明”不是“知道明白”。',
      ],
      [
        { title: '落实关键词', content: '博学：广泛地学习；参省乎己：对自己检查反省；知明：智慧明达。' },
        { title: '比对译文', content: '第一项译文准确；其余三项分别误译了“参省”“知明”。' },
      ],
      '文言翻译要抓住关键词，做到字字落实、语句通顺。',
      '概念不清',
      1,
    ),
  () =>
    textDraft(
      '用“/”给下面的句子断句（限断一处）：师道之不传也久矣欲人之无惑也难矣',
      '师道之不传也久矣/欲人之无惑也难矣',
      ['师道之不传也久矣/欲人之无惑也难矣', '师道之不传也久矣／欲人之无惑也难矣'],
      [
        '这句话出自《师说》第二段开头。',
        '“师道之不传也久矣”和“欲人之无惑也难矣”是两个结构相似的句子。',
        '应在两个“也”字句之间断开。',
      ],
      [
        { title: '抓句式', content: '“师道之不传也久矣”与“欲人之无惑也难矣”句式相同，各自独立。' },
        { title: '确定断点', content: '在“久矣”后断开，用“/”标出。' },
      ],
      '断句要抓对称句式和句末语气词“矣”，“也”常放在句中表停顿。',
      '记忆不牢',
      1,
      { inputHint: '用“/”标出断句处' },
    ),
  () =>
    choiceDraft(
      '下列对《劝学》有关内容的概括和分析，不正确的一项是（  ）',
      '文章认为人的天资决定一切，后天学习没有作用。',
      [
        '文章开篇提出“学不可以已”，点明中心论点。',
        '文章用“青，取之于蓝，而青于蓝”等比喻，说明学习可以使人提高。',
        '“锲而舍之，朽木不折；锲而不舍，金石可镂”强调学习要坚持不懈。',
      ],
      [
        '《劝学》的中心论点是“学不可以已”，强调学习的意义、作用和方法。',
        '文章大量使用比喻，如“青出于蓝”“锲而不舍”等，都是论证学习的重要性。',
        '荀子强调后天学习的重要性，并非认为天资决定一切。',
      ],
      [
        { title: '回顾原文', content: '文章开篇“学不可以已”，全文围绕学习的意义、作用、态度和方法展开。' },
        { title: '识别错误', content: '荀子主张“学不可以已”，正说明后天学习作用重大，第一项与原文观点相反。' },
      ],
      '《劝学》强调后天学习可以改变人、提高人，而不是天资决定论。',
      '概念不清',
      1,
    ),
]

const sengNounclauseGens: Generator[] = [
  () =>
    textDraft(
      'The news ____ he passed the driving test made his parents happy.',
      'that',
      ['that'],
      ['空格引导同位语从句，解释 news 的具体内容。', '从句 he passed the driving test 成分完整，不缺主语或宾语。', '成分完整时用 that 连接，that 不作成分。'],
      [
        { title: '判断从句', content: '空格后是解释 news 内容的同位语从句。' },
        { title: '分析成分', content: '从句成分完整，用 that。' },
      ],
      '同位语从句解释前面名词的内容，从句成分完整时用 that。',
      '概念不清',
      1,
      { inputHint: '填写一个连接词' },
    ),
  () =>
    textDraft(
      '____ you said at the meeting is quite reasonable.',
      'What',
      ['What', 'what'],
      ['空格引导主语从句，在句首作主语。', 'said 后面缺少宾语，需要能作宾语且表示“……的东西”的连接词。', 'what 在从句中作 said 的宾语，表示“你所说的话”。'],
      [
        { title: '判断从句', content: '空格处在句首，引导主语从句。' },
        { title: '分析成分', content: 'said 缺宾语，用 what 作宾语。' },
      ],
      'what 引导名词性从句时在从句中作主语、宾语或表语，表示“……的东西/事情”。',
      '概念不清',
      1,
      { inputHint: '填写一个连接词' },
    ),
  () =>
    choiceDraft(
      'The question is ____ we can finish the work on time.',
      'whether',
      ['that', 'what', 'which'],
      ['空格引导表语从句，跟在系动词 is 后。', '句意是“问题是我们能否按时完成工作”，表示“是否”。', '表示“是否”用 whether。'],
      [
        { title: '判断从句', content: '空格在 is 后，引导表语从句。' },
        { title: '辨析连词', content: '句意表“是否”，用 whether。' },
      ],
      'whether 表示“是否”，可以引导表语从句；that 表示确定的事实。',
      '概念不清',
      1,
    ),
  () =>
    textDraft(
      'I have no idea ____ he will come back.',
      'whether',
      ['whether'],
      ['空格引导同位语从句，解释 idea 的内容。', '句意是“我不知道他是否会回来”，表示“是否”。', '表示“是否”用 whether。'],
      [
        { title: '判断从句', content: '空格解释 idea 的内容，是同位语从句。' },
        { title: '辨析连词', content: '句意表“是否”，用 whether。' },
      ],
      'idea、question 等名词后的同位语从句表示“是否”时用 whether。',
      '概念不清',
      1,
      { inputHint: '填写一个连接词' },
    ),
  () =>
    choiceDraft(
      'It is said ____ he has gone abroad.',
      'that',
      ['what', 'whether', 'which'],
      ['空格引导主语从句，It 是形式主语。', '从句 he has gone abroad 成分完整，意思确定。', '成分完整、意思确定时用 that。'],
      [
        { title: '判断从句', content: 'It is said that... 是固定句型，It 作形式主语。' },
        { title: '辨析连词', content: '从句成分完整、意思确定，用 that。' },
      ],
      'It is said that... 意为“据说……”，that 引导主语从句，不作成分。',
      '记忆不牢',
      1,
    ),
]

const sengNonfiniteGens: Generator[] = [
  () =>
    choiceDraft(
      '____ (finish) his homework, he went out to play.',
      'Having finished',
      ['Finishing', 'Finished', 'To finish'],
      ['句子主语 he 与 finish 是主动关系，且“完成作业”发生在“出去玩”之前。', '表示主动且先于谓语动作发生，用现在分词的完成式。', 'Having finished his homework 作时间状语。'],
      [
        { title: '判断关系', content: 'he 与 finish 是主动关系，用现在分词。' },
        { title: '判断先后', content: '完成作业在出去玩之前，用完成式 having finished。' },
      ],
      '现在分词的完成式 having done 表示主动且先于谓语动作发生。',
      '概念不清',
      2,
    ),
  () =>
    textDraft(
      'The film is so moving that many people can’t help ____ (cry).',
      'crying',
      ['crying'],
      ['can’t help doing sth. 表示“情不自禁做某事”。', 'help 后接动名词，不接不定式。', 'cry 的动名词是 crying。'],
      [
        { title: '识别搭配', content: 'can’t help doing sth. 情不自禁做某事。' },
        { title: '确定形式', content: 'cry → crying。' },
      ],
      'can’t help doing sth. 意为“情不自禁做某事”，help 后接动名词。',
      '记忆不牢',
      1,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
  () =>
    choiceDraft(
      'I heard my name ____ (call) in the crowd.',
      'called',
      ['calling', 'to call', 'call'],
      ['my name 与 call 是被动关系，名字是“被叫”。', 'hear＋宾语＋过去分词，表示“听到某事被做”。', '所以用过去分词 called 作宾语补足语。'],
      [
        { title: '判断关系', content: 'my name 与 call 是被动关系。' },
        { title: '选择形式', content: 'hear sth. done 表示听到某事被做，用 called。' },
      ],
      'hear/see/find＋宾语＋过去分词，表示宾语与动词之间是被动关系。',
      '概念不清',
      1,
    ),
  () =>
    textDraft(
      'It is important for us ____ (learn) English well.',
      'to learn',
      ['to learn'],
      ['It is＋形容词＋for sb.＋to do sth. 是固定句型。', 'It 是形式主语，真正的主语是后面的不定式。', 'learn 的不定式是 to learn。'],
      [
        { title: '识别句型', content: 'It is important for sb. to do sth. 做某事对某人很重要。' },
        { title: '确定形式', content: '用不定式 to learn。' },
      ],
      'It is＋形容词＋for sb.＋to do sth. 中，It 作形式主语，不定式是真正的主语。',
      '记忆不牢',
      1,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
  () =>
    choiceDraft(
      'The bridge ____ (build) now will open to traffic next year.',
      'being built',
      ['built', 'to build', 'building'],
      ['空格作 bridge 的后置定语，bridge 与 build 是被动关系。', 'now 表示“正在被建造”，要用进行时的被动形式。', '现在分词的被动式 being built 表示“正在被……”。'],
      [
        { title: '判断关系', content: 'bridge 与 build 是被动关系。' },
        { title: '判断时间', content: 'now 表示正在进行，用 being built。' },
      ],
      'being done 表示“正在被……”，可作后置定语；done 表示“已经被……”。',
      '概念不清',
      2,
    ),
]

const sengModalGens: Generator[] = [
  () =>
    choiceDraft(
      'You ____ be tired after such a long journey.',
      'must',
      ['can’t', 'need', 'would'],
      ['句意是“走了这么远的路，你一定累了”。', '表示肯定的推测用 must。', 'can’t 表示否定推测“不可能”，need 表示“需要”，would 表示“会”。'],
      [
        { title: '理解句意', content: '长途旅行后，说话人作出肯定推测。' },
        { title: '辨析情态动词', content: 'must 表示肯定推测“一定”。' },
      ],
      'must 表示肯定推测“一定”，can’t 表示否定推测“不可能”。',
      '概念不清',
      1,
    ),
  () =>
    choiceDraft(
      'If I ____ (be) you, I would apologize to her.',
      'were',
      ['am', 'was', 'be'],
      ['主句用 would apologize，说明是与现在事实相反的虚拟语气。', '与现在事实相反的虚拟条件句，从句谓语用一般过去时。', 'be 动词在虚拟语气中通常用 were。'],
      [
        { title: '判断语气', content: '主句 would＋动词原形，是与现在事实相反的虚拟语气。' },
        { title: '确定形式', content: '从句用过去式，be 动词用 were。' },
      ],
      '与现在事实相反的虚拟语气：If I were you, I would... 是常用句式。',
      '记忆不牢',
      2,
    ),
  () =>
    textDraft(
      'You ____ have studied harder, or you wouldn’t have failed.',
      'should',
      ['should'],
      ['句意是“你本应该更努力学习，否则就不会不及格了”。', '“should have＋过去分词”表示“本应该做而没做”。', '所以填 should。'],
      [
        { title: '理解句意', content: '对过去未做到的事表示责备或遗憾。' },
        { title: '确定情态动词', content: 'should have done 表示“本应该做而没做”。' },
      ],
      'should have done 表示“本应该做而没做”，含有责备或遗憾之意。',
      '概念不清',
      2,
      { inputHint: '填写一个情态动词' },
    ),
  () =>
    choiceDraft(
      '—Must I finish the work today? —No, you ____.',
      'needn’t',
      ['mustn’t', 'can’t', 'shouldn’t'],
      ['Must I...? 的否定回答表示“不必”。', 'must 引导的一般疑问句，否定回答用 needn’t 或 don’t have to。', 'mustn’t 表示“禁止”，can’t 表示“不能”，shouldn’t 表示“不应该”。'],
      [
        { title: '识别句型', content: 'Must I...? 的否定回答用 needn’t。' },
        { title: '辨析选项', content: 'mustn’t 意为“禁止”，不符合“不必”的语境。' },
      ],
      'Must I...? 的否定回答用 No, you needn’t. / No, you don’t have to.',
      '记忆不牢',
      1,
    ),
  () =>
    textDraft(
      'I wish I ____ (have) more time to travel.',
      'had',
      ['had'],
      ['wish 后的宾语从句表示与现在事实相反的愿望时，用一般过去时。', '“我现在没有更多时间旅行”，是与现在事实相反。', 'have 的过去式是 had。'],
      [
        { title: '判断语气', content: 'wish 后表示与现在事实相反的愿望，用虚拟语气。' },
        { title: '确定形式', content: '从句用一般过去时，have → had。' },
      ],
      'wish 后的宾语从句：与现在事实相反用过去式，与过去事实相反用过去完成式。',
      '记忆不牢',
      2,
      { inputHint: '用括号中动词的适当形式填空' },
    ),
]

/* ----------------------- 语文 / 英语 阅读与写作变式题 ----------------------- */

const schnInfoGens: Generator[] = [
  () =>
    choiceDraft(
      '下列关于短视频与深度阅读的理解和分析，正确的一项是（  ）',
      '深度阅读需要连续的注意力，要在上下文中理解概念、跟随作者的论证。',
      [
        '短视频可以完全替代深度阅读。',
        '作者认为应该彻底放弃短视频。',
        '短视频只能带来放松，不能提供任何信息。',
      ],
      [
        '回到原文，找到谈“深度阅读”特点的句子。',
        '原文说真正的深度阅读需要连续的注意力，要在上下文中理解概念、跟随论证并不断提问。',
        '作者主张把短视频和阅读放在不同时间，并不是彻底放弃短视频。',
      ],
      [
        { title: '定位原文', content: '原文第二句指出深度阅读需要连续的注意力，要在上下文中理解概念、跟随论证。' },
        { title: '比对选项', content: '作者主张“用短视频获取线索、放松心情，用整块时间进行深度阅读”，并没有否定短视频。' },
        { title: '得出结论', content: '只有“深度阅读需要连续的注意力……”与原文一致。' },
      ],
      '信息类文本理解题要回到原文比对，警惕“完全替代”“彻底放弃”等绝对化表述。',
      '审题失误',
      1,
      {
        passage:
          '短视频以其碎片化、强刺激的特点，迅速占据了人们的空闲时间。然而，真正的深度阅读需要连续的注意力：读者要在上下文中理解概念、跟随作者的论证，并不断提出疑问。短视频可以带来即时的信息与放松，却很难替代这种沉浸式的思考。因此，与其把短视频和阅读对立起来，不如把二者放在不同的时间里：用短视频获取线索、放松心情，用整块时间进行深度阅读。',
      },
    ),
  () =>
    choiceDraft(
      '下列对原文论证的相关分析，不正确的一项是（  ）',
      '文章认为短视频和阅读只能二选一，必须彻底放弃一个。',
      [
        '文章先指出短视频的特点，再说明深度阅读需要连续注意力，形成对比。',
        '文章用“与其……不如……”提出把短视频和阅读放在不同时间里的主张。',
        '文章结尾给出了平衡使用短视频与深度阅读的建议。',
      ],
      [
        '梳理论证思路：先谈短视频的特点，再谈深度阅读的要求，最后提出主张。',
        '原文说“与其把短视频和阅读对立起来，不如把二者放在不同的时间里”。',
        '作者并不主张二选一，认为二者可以各司其职。',
      ],
      [
        { title: '梳理结构', content: '文章先谈短视频，再谈深度阅读，结尾提出“放在不同时间里”的建议。' },
        { title: '识别设误', content: '“只能二选一，必须彻底放弃一个”与原文“把二者放在不同的时间里”相反。' },
      ],
      '论证分析题要准确把握作者的观点，不能把“各司其职”曲解为“二选一”。',
      '概念不清',
      1,
      {
        passage:
          '短视频以其碎片化、强刺激的特点，迅速占据了人们的空闲时间。然而，真正的深度阅读需要连续的注意力：读者要在上下文中理解概念、跟随作者的论证，并不断提出疑问。短视频可以带来即时的信息与放松，却很难替代这种沉浸式的思考。因此，与其把短视频和阅读对立起来，不如把二者放在不同的时间里：用短视频获取线索、放松心情，用整块时间进行深度阅读。',
      },
    ),
  () =>
    choiceDraft(
      '根据原文，下列关于人工智能与教育的理解，正确的一项是（  ）',
      '人工智能可以批改作业、推送练习，并给出即时反馈。',
      [
        '人工智能将完全取代老师。',
        '老师的工作只是批改作业。',
        '人工智能无法根据答题情况给出反馈。',
      ],
      [
        '找到原文谈人工智能作用的句子。',
        '原文说它可以批改作业、推送练习，还能根据学生的答题情况给出即时反馈。',
        '原文强调技术不能代替老师，老师能察觉困惑、给出鼓励、灵活调整教学。',
      ],
      [
        { title: '定位原文', content: '原文第二句：人工智能可以批改作业、推送练习，并给出即时反馈。' },
        { title: '比对选项', content: '原文明确说“技术并不能代替老师”，老师的作用也不只是批改作业。' },
        { title: '得出结论', content: '“人工智能可以批改作业、推送练习，并给出即时反馈”与原文一致。' },
      ],
      '信息类文本要区分“辅助”和“取代”，原文强调的是人工智能做辅助工作。',
      '审题失误',
      1,
      {
        passage:
          '人工智能正在走进课堂。它可以批改作业、推送练习，还能根据学生的答题情况给出即时反馈。但技术并不能代替老师：老师能从学生的眼神和语气中察觉困惑，能在关键时刻给出鼓励，也能根据课堂的实际情况灵活调整教学。因此，人工智能更适合做重复性、规律性的辅助工作，而把更多时间和精力留给老师去关注每一个学生。',
      },
    ),
  () =>
    choiceDraft(
      '下列对人工智能与教育一文内容的理解和分析，不正确的一项是（  ）',
      '文章认为技术可以完全代替老师在课堂上的作用。',
      [
        '文章认为人工智能适合做重复性、规律性的辅助工作。',
        '文章强调老师能察觉学生的困惑并给出鼓励。',
        '文章主张把更多时间留给老师关注每一个学生。',
      ],
      [
        '原文转折词“但”后面是作者强调的重点。',
        '原文说“技术并不能代替老师”，并列举了老师能察觉困惑、给出鼓励、灵活调整教学。',
        '“完全代替老师”与原文观点相反。',
      ],
      [
        { title: '抓住转折', content: '“但技术并不能代替老师”是全文的关键句。' },
        { title: '识别设误', content: '“完全代替老师”与原文“不能代替”相反。' },
      ],
      '阅读时要注意转折词后的观点，选项与原文观点相反时通常是错误项。',
      '概念不清',
      1,
      {
        passage:
          '人工智能正在走进课堂。它可以批改作业、推送练习，还能根据学生的答题情况给出即时反馈。但技术并不能代替老师：老师能从学生的眼神和语气中察觉困惑，能在关键时刻给出鼓励，也能根据课堂的实际情况灵活调整教学。因此，人工智能更适合做重复性、规律性的辅助工作，而把更多时间和精力留给老师去关注每一个学生。',
      },
    ),
  () =>
    choiceDraft(
      '下列关于博物馆热的理解和分析，正确的一项是（  ）',
      '博物馆通过夜场、文创、互动展览等方式走近公众。',
      [
        '年轻人进博物馆只是为了拍照打卡。',
        '文章认为博物馆不应该改变。',
        '文物与公众的生活没有关系。',
      ],
      [
        '原文说年轻人“不再只是走马观花地拍照打卡”。',
        '原文说“博物馆也在改变：夜场、文创、互动展览层出不穷”。',
        '原文结尾说“当文物以更亲近的方式走近公众，历史便不再只是书本上的年代与名词”。',
      ],
      [
        { title: '定位原文', content: '原文第二句列举了夜场、文创、互动展览等变化。' },
        { title: '比对选项', content: '年轻人不只是拍照打卡；博物馆正在改变；文物以更亲近的方式走近公众。' },
      ],
      '信息类文本要依据原文判断，不能凭生活印象作答。',
      '审题失误',
      1,
      {
        passage:
          '近年来，越来越多的年轻人走进博物馆。他们不再只是走马观花地拍照打卡，而是愿意花时间看展签、听讲解，甚至为了一件文物专程前往另一座城市。博物馆也在改变：夜场、文创、互动展览层出不穷。当文物以更亲近的方式走近公众，历史便不再只是书本上的年代与名词。',
      },
    ),
]

const schnLitGens: Generator[] = [
  () =>
    choiceDraft(
      '下列对小说中老陈形象的分析，不正确的一项是（  ）',
      '“街坊们喝惯了这个味道”说明老陈思想保守、不愿接受任何新事物。',
      [
        '“每天都是这个点起床”表现老陈多年如一日的坚持。',
        '老陈拒绝批量生产，体现他对品质和街坊情谊的珍视。',
        '“照旧”一词写出老陈与街坊之间长期的默契。',
      ],
      [
        '联系老陈三十年如一日早起磨豆浆、拒绝批量生产的行为。',
        '他说“街坊们喝惯了这个味道”，体现的是对品质和街坊的用心，而不是拒绝一切新事物。',
        '“思想保守、不愿接受任何新事物”是对人物形象的曲解。',
      ],
      [
        { title: '分析人物', content: '老陈坚持手工磨浆、拒绝批量生产，是为了街坊熟悉的味道。' },
        { title: '识别设误', content: '“思想保守、不愿接受任何新事物”把人物的用心曲解为守旧。' },
      ],
      '分析人物形象要结合具体言行，不能把“坚持品质”简单等同于“思想保守”。',
      '概念不清',
      1,
      {
        passage:
          '清晨五点，巷口的豆浆铺已经亮起了灯。老陈把泡好的黄豆倒进磨浆机，白色的浆汁顺着出口流进木桶。三十年了，他每天都是这个点起床。有人劝他改用机器批量生产，他摇摇头：“街坊们喝惯了这个味道。”第一锅豆浆煮好时，天边刚泛起鱼肚白，第一位客人推门进来：“老陈，照旧。”',
      },
    ),
  () =>
    choiceDraft(
      '下列对小说结尾的理解，不正确的一项是（  ）',
      '结尾暗示老陈的豆浆铺即将倒闭。',
      [
        '第一位客人说“照旧”，表现街坊与老陈之间的熟悉与信任。',
        '结尾用简洁的对话收束，余味悠长。',
        '结尾与开头“清晨五点”呼应，营造出温暖的生活气息。',
      ],
      [
        '结尾写第一位客人推门进来说“老陈，照旧”，这是熟客的日常。',
        '“照旧”说明客人信任老陈的手艺，也说明豆浆铺生意稳定。',
        '“即将倒闭”在文中没有任何依据。',
      ],
      [
        { title: '理解结尾', content: '“照旧”是熟客的日常招呼，体现默契与信任。' },
        { title: '识别设误', content: '文中没有“倒闭”的暗示，结尾营造的是温暖的生活气息。' },
      ],
      '小说结尾的理解要依据文本，不能凭空推测。',
      '概念不清',
      1,
      {
        passage:
          '清晨五点，巷口的豆浆铺已经亮起了灯。老陈把泡好的黄豆倒进磨浆机，白色的浆汁顺着出口流进木桶。三十年了，他每天都是这个点起床。有人劝他改用机器批量生产，他摇摇头：“街坊们喝惯了这个味道。”第一锅豆浆煮好时，天边刚泛起鱼肚白，第一位客人推门进来：“老陈，照旧。”',
      },
    ),
  () =>
    choiceDraft(
      '下列对文本中外婆形象的分析，不正确的一项是（  ）',
      '外婆“小气”是因为她不舍得给“我”吃丝瓜。',
      [
        '外婆“舍不得摘刚长出来的小丝瓜”，表现她的节俭与耐心。',
        '外婆把老丝瓜晒干做丝瓜络，体现她物尽其用的生活智慧。',
        '“东西长到该用的时候，才不算糟蹋”表现了外婆朴素的生活哲学。',
      ],
      [
        '外婆舍不得摘小丝瓜，是想让它长到该用的时候。',
        '她把老丝瓜晒干做丝瓜络，是物尽其用。',
        '文中“我笑她小气”只是“我”的调侃，外婆的话说明她并非真的小气。',
      ],
      [
        { title: '分析言行', content: '外婆留小丝瓜、晒丝瓜络，体现节俭和物尽其用。' },
        { title: '识别设误', content: '“不舍得给‘我’吃丝瓜”是对“小气”的字面误解，文中没有依据。' },
      ],
      '分析人物要结合全文，不能停留在字面意思。',
      '概念不清',
      1,
      {
        passage:
          '外婆的院子里种着一架丝瓜。夏天，丝瓜藤爬满竹架，开出嫩黄的花。外婆舍不得摘那些刚长出来的小丝瓜，总说“再长长”。等到丝瓜老了，她又把丝瓜络晒干，用来刷碗。我笑她小气，她却说：“东西长到该用的时候，才不算糟蹋。”',
      },
    ),
  () =>
    choiceDraft(
      '下列对文本主旨的理解，最恰当的一项是（  ）',
      '通过丝瓜的故事，表现外婆节俭、物尽其用的生活智慧。',
      [
        '介绍丝瓜的种植方法，普及园艺知识。',
        '批评“我”不懂事，浪费粮食。',
        '说明丝瓜络比洗碗布更好用。',
      ],
      [
        '主旨要结合主要人物和核心事件来概括。',
        '文章主要写外婆留丝瓜、晒丝瓜络，以及她那句“东西长到该用的时候，才不算糟蹋”。',
        '这些内容都指向外婆节俭、物尽其用的生活智慧。',
      ],
      [
        { title: '抓主要事件', content: '外婆留小丝瓜、晒丝瓜络、用丝瓜络刷碗。' },
        { title: '体会主旨', content: '“东西长到该用的时候，才不算糟蹋”点明物尽其用的生活智慧。' },
      ],
      '概括主旨要立足主要人物和主要事件，不能以偏概全。',
      '审题失误',
      1,
      {
        passage:
          '外婆的院子里种着一架丝瓜。夏天，丝瓜藤爬满竹架，开出嫩黄的花。外婆舍不得摘那些刚长出来的小丝瓜，总说“再长长”。等到丝瓜老了，她又把丝瓜络晒干，用来刷碗。我笑她小气，她却说：“东西长到该用的时候，才不算糟蹋。”',
      },
    ),
  () =>
    choiceDraft(
      '下列对文中“我”与外婆对话的理解，不正确的一项是（  ）',
      '说明外婆真的非常小气，连丝瓜都舍不得。',
      [
        '通过“我”和外婆的对话，表现两代人生活观念的差异。',
        '点明外婆节俭背后的生活智慧，深化主旨。',
        '为下文写外婆用丝瓜络刷碗作铺垫。',
      ],
      [
        '“我笑她小气”是“我”的调侃，外婆的回答才是重点。',
        '外婆说“东西长到该用的时候，才不算糟蹋”，这是她的生活智慧，不是真的小气。',
        '对话的作用是点明主旨、表现人物，而不是证明外婆小气。',
      ],
      [
        { title: '理解对话', content: '“我”的调侃与外婆的回答形成对比，突出外婆的生活智慧。' },
        { title: '识别设误', content: '把外婆的话理解为“真的非常小气”是对文本的曲解。' },
      ],
      '理解对话描写要结合人物形象和文章主旨。',
      '概念不清',
      1,
      {
        passage:
          '外婆的院子里种着一架丝瓜。夏天，丝瓜藤爬满竹架，开出嫩黄的花。外婆舍不得摘那些刚长出来的小丝瓜，总说“再长长”。等到丝瓜老了，她又把丝瓜络晒干，用来刷碗。我笑她小气，她却说：“东西长到该用的时候，才不算糟蹋。”',
      },
    ),
]

const schnPoemGens: Generator[] = [
  () =>
    choiceDraft(
      '下列对《蜀相》的理解和赏析，不正确的一项是（  ）',
      '尾联“长使英雄泪满襟”表达诗人对诸葛亮功成名就的羡慕与喜悦。',
      [
        '首联以设问开篇，“柏森森”写出祠堂的肃穆幽深。',
        '颔联“自春色”“空好音”以乐景写哀情，表现祠堂的冷落与诗人的感伤。',
        '颈联概括诸葛亮一生的功业，表达对其才智与忠诚的敬仰。',
      ],
      [
        '尾联写诸葛亮“出师未捷身先死”。',
        '“出师未捷”指北伐未成而身死，表达的是惋惜与悲慨，不是羡慕与喜悦。',
        '“长使英雄泪满襟”写出后世英雄为之落泪。',
      ],
      [
        { title: '理解尾联', content: '诸葛亮出师未捷而身死，诗人与后世英雄都为之落泪。' },
        { title: '识别设误', content: '“羡慕与喜悦”与“泪满襟”的悲慨情感相反。' },
      ],
      '诗歌鉴赏要把握情感基调，尾联的“泪满襟”是惋惜与悲慨。',
      '概念不清',
      1,
      {
        passage:
          '丞相祠堂何处寻，锦官城外柏森森。映阶碧草自春色，隔叶黄鹂空好音。三顾频烦天下计，两朝开济老臣心。出师未捷身先死，长使英雄泪满襟。',
      },
    ),
  () =>
    textDraft(
      '《蜀相》中，杜甫用“____，两朝开济老臣心”概括诸葛亮辅佐两代君主的功业。',
      '三顾频烦天下计',
      ['三顾频烦天下计'],
      ['这句话出自《蜀相》颈联。', '“三顾”指刘备三顾茅庐，“两朝”指刘备、刘禅两代。', '原文：“三顾频烦天下计，两朝开济老臣心。”'],
      [
        { title: '定位原文', content: '《蜀相》：“三顾频烦天下计，两朝开济老臣心。”' },
        { title: '写准字形', content: '“频烦”不要写成“频繁”，“开济”的“济”是三点水。' },
      ],
      '这两句高度概括了诸葛亮一生的功业，表达诗人的敬仰。',
      '记忆不牢',
      1,
      { inputHint: '填写空缺部分' },
    ),
  () =>
    choiceDraft(
      '下列对《山居秋暝》的理解和赏析，不正确的一项是（  ）',
      '尾联表达诗人对官场生活的向往和追求。',
      [
        '首联点明时间、地点和天气，“空山”写出山间的幽静。',
        '颔联“明月松间照，清泉石上流”动静结合，画面清新。',
        '颈联以“竹喧”“莲动”写浣女归来、渔舟顺流，以动衬静。',
      ],
      [
        '尾联是“随意春芳歇，王孙自可留”。',
        '“王孙自可留”化用典故，表达诗人留恋山林、向往归隐的情怀。',
        '“向往官场”与诗意相反。',
      ],
      [
        { title: '理解尾联', content: '“王孙自可留”意为任凭春芳凋谢，山中秋景依然值得留恋。' },
        { title: '识别设误', content: '尾联表达的是归隐山林之意，而非向往官场。' },
      ],
      '理解尾联要结合王维的隐逸情怀，不可把“留”误解为留在官场。',
      '概念不清',
      1,
      {
        passage:
          '空山新雨后，天气晚来秋。明月松间照，清泉石上流。竹喧归浣女，莲动下渔舟。随意春芳歇，王孙自可留。',
      },
    ),
  () =>
    choiceDraft(
      '下列对《山居秋暝》的赏析，不正确的一项是（  ）',
      '全诗格调低沉哀婉，抒发诗人被贬后的孤寂与绝望。',
      [
        '“空山”并非真的空无一物，而是写山林的幽静，人迹罕至。',
        '“明月松间照，清泉石上流”从视觉和听觉角度描绘雨后山景。',
        '“竹喧归浣女，莲动下渔舟”先写声音再写人物，富有生活气息。',
      ],
      [
        '全诗写雨后山景、明月清泉、浣女渔舟，画面清新明快。',
        '诗人以“王孙自可留”表达对山林生活的喜爱与留恋。',
        '“低沉哀婉”“孤寂与绝望”与全诗意境不符。',
      ],
      [
        { title: '把握意境', content: '雨后空山、明月清泉、浣女渔舟，构成清新宁静的画面。' },
        { title: '识别设误', content: '全诗格调清新淡远，并非“低沉哀婉”。' },
      ],
      '鉴赏诗歌要整体把握意境和情感，不能脱离文本随意贴标签。',
      '概念不清',
      1,
      {
        passage:
          '空山新雨后，天气晚来秋。明月松间照，清泉石上流。竹喧归浣女，莲动下渔舟。随意春芳歇，王孙自可留。',
      },
    ),
  () =>
    textDraft(
      '《山居秋暝》中，王维用“明月松间照，____”写出雨后山间的清幽景色。',
      '清泉石上流',
      ['清泉石上流'],
      ['这句话出自《山居秋暝》颔联。', '上句写月光照进松林，下句写泉水从石上流过。', '原文：“明月松间照，清泉石上流。”'],
      [
        { title: '定位原文', content: '《山居秋暝》：“明月松间照，清泉石上流。”' },
        { title: '写准字形', content: '“清泉”的“泉”下面是“水”，“流”不要写成“留”。' },
      ],
      '“明月松间照，清泉石上流”一静一动，写出雨后山间的清幽明净。',
      '记忆不牢',
      1,
      { inputHint: '填写空缺部分' },
    ),
]

const schnWritingGens: Generator[] = [
  () =>
    choiceDraft(
      '阅读下面的材料，下列立意最恰当的一项是（  ）',
      '既要选对方向，也要脚踏实地去走。',
      ['只要努力，就一定能成功。', '方向不重要，走着走着就有了路。', '现在的年轻人都不愿意努力。'],
      [
        '材料给出两种说法：“路是走出来的”强调行动，“方向比努力更重要”强调方向。',
        '最恰当的立意要兼顾二者，而不是只取一端或走极端。',
        '“既要选对方向，也要脚踏实地去走”把两方面统一起来。',
      ],
      [
        { title: '分析材料', content: '两句话分别强调“走”和“方向”，各有道理。' },
        { title: '确定立意', content: '最佳立意应辩证统一：方向与行动缺一不可。' },
      ],
      '多则材料作文要找到材料之间的联系，避免只取一端或绝对化。',
      '审题失误',
      1,
      { passage: '有人说，路是走出来的；也有人说，方向比努力更重要。' },
    ),
  () =>
    choiceDraft(
      '以“读书”为话题写作，下列分论点最适合“层进式”结构的一项是（  ）',
      '读书是什么；为什么要读书；怎样读书。',
      [
        '读书能开阔视野；读书能增长知识；读书能陶冶情操。',
        '古人爱读书；今人爱读书；名人也爱读书。',
        '读书的人能成功；不读书的人会失败。',
      ],
      [
        '层进式结构通常按照“是什么—为什么—怎么做”逐层深入。',
        '“读书是什么；为什么要读书；怎样读书”正是“是什么—为什么—怎么做”的顺序。',
        '其他三项分别是并列式、并列举例和对照式。',
      ],
      [
        { title: '识别结构', content: '层进式的标志是“是什么—为什么—怎么做”的递进关系。' },
        { title: '对应选项', content: '“读书是什么；为什么要读书；怎样读书”符合层进式。' },
      ],
      '议论文分论点常见结构：并列式、层进式、对照式，要能准确区分。',
      '概念不清',
      1,
    ),
  () =>
    choiceDraft(
      '下列关于议论文论据的分析，不正确的一项是（  ）',
      '论据越多越好，可以不加分析地堆砌材料。',
      [
        '事实论据要真实、典型，能支撑论点。',
        '引用名言要准确，不能断章取义。',
        '举例之后要分析材料与论点的关系，不能只摆事实。',
      ],
      [
        '论据是为论点服务的，关键在于“分析”。',
        '只摆事实不讲道理，材料与观点就会脱节。',
        '论据要典型、真实，并非越多越好。',
      ],
      [
        { title: '逐项判断', content: '真实典型、引用准确、叙议结合都是使用论据的基本要求。' },
        { title: '识别错误', content: '“越多越好、不加分析地堆砌”违背议论文写作规律。' },
      ],
      '议论文使用论据要典型、真实，并紧扣论点进行分析。',
      '概念不清',
      1,
    ),
  () =>
    choiceDraft(
      '下列关于议论文开头的说法，不正确的一项是（  ）',
      '开头越长越好，要尽量把想到的内容都写上去。',
      [
        '开头可以引述材料、提出问题，亮明中心论点。',
        '开头要简洁明了，尽快切入主题。',
        '开头可以用设问、引用等方式吸引读者。',
      ],
      [
        '议论文开头的作用是引出话题、亮明观点。',
        '开头应当简洁，尽快切入主题。',
        '“越长越好”会让文章臃肿，中心不突出。',
      ],
      [
        { title: '理解开头作用', content: '开头要引出论点、吸引读者，贵在简洁。' },
        { title: '识别错误', content: '“越长越好”说法错误。' },
      ],
      '议论文开头要简洁明了、快速入题，不能堆砌内容。',
      '概念不清',
      1,
    ),
  () =>
    choiceDraft(
      '下列关于议论文结尾的说法，正确的一项是（  ）',
      '结尾要总结全文、呼应开头，强化中心论点。',
      ['结尾可以随意跑题，不必照应论点。', '结尾必须用名言警句，否则不算结尾。', '结尾越长越好，可以重复开头的内容。'],
      [
        '结尾是议论文的重要组成部分，要收束全文、强化论点。',
        '结尾可以呼应开头，使结构完整。',
        '跑题、重复、必须用名言的说法都不正确。',
      ],
      [
        { title: '理解结尾作用', content: '结尾总结全文、呼应开头、强化中心论点。' },
        { title: '逐项判断', content: '只有“总结全文、呼应开头、强化中心论点”正确。' },
      ],
      '议论文结尾要收束有力、呼应开头，不必拘泥于固定形式。',
      '概念不清',
      1,
    ),
]

const sengReadingGens: Generator[] = [
  () =>
    choiceDraft(
      'What did Class 3 start last month?',
      'A “Green Lunch” project.',
      ['A reading club.', 'A sports meeting.', 'A music festival.'],
      ['题干问的是 Class 3 上个月开始了什么活动。', '回原文第一句：Class 3 started a “Green Lunch” project.', '所以答案是 “A Green Lunch” project.'],
      [
        { title: '圈关键词', content: 'last month 和 start 是定位词。' },
        { title: '回文定位', content: '原文第一句：Last month, Class 3 started a “Green Lunch” project.' },
      ],
      '细节题要回原文定位，答案与原文表述一致。',
      '审题失误',
      1,
      {
        passage:
          'Last month, Class 3 started a “Green Lunch” project. Students were encouraged to bring their own lunch boxes instead of using plastic bags. At first, only a few students joined. But after the class held a short talk about how much plastic waste one school makes in a week, more than half of the class took part. By the end of the month, the project had saved over 500 plastic bags. “It is a small change,” said the class monitor, “but if every class does the same, our school will be much greener.”',
      },
    ),
  () =>
    choiceDraft(
      'Why did more students join the project later?',
      'Because they learned how much plastic waste one school makes in a week.',
      [
        'Because they wanted to get prizes.',
        'Because their parents asked them to.',
        'Because the project was easy to join.',
      ],
      ['题干问的是后来更多同学参加的原因。', '回原文找到 But after the class held a short talk about... 这一句。', '同学们了解到一所学校一周会产生多少塑料垃圾后，才纷纷加入。'],
      [
        { title: '圈关键词', content: 'Why 和 more students join 是定位词。' },
        { title: '回文定位', content: '原文：But after the class held a short talk about how much plastic waste one school makes in a week, more than half of the class took part.' },
      ],
      '因果细节题要找到 because、after 等表示原因或时间的线索。',
      '审题失误',
      1,
      {
        passage:
          'Last month, Class 3 started a “Green Lunch” project. Students were encouraged to bring their own lunch boxes instead of using plastic bags. At first, only a few students joined. But after the class held a short talk about how much plastic waste one school makes in a week, more than half of the class took part. By the end of the month, the project had saved over 500 plastic bags. “It is a small change,” said the class monitor, “but if every class does the same, our school will be much greener.”',
      },
    ),
  () =>
    choiceDraft(
      'What can we learn from the class monitor’s words?',
      'Small changes can make a big difference if everyone takes part.',
      ['The project was not successful.', 'Only Class 3 should care about the environment.', 'Plastic bags are not a problem at all.'],
      ['找到班长说的话：It is a small change, but if every class does the same, our school will be much greener.', '“small change”与“if every class does the same”说明小改变汇聚起来能带来大不同。', '所以选“Small changes can make a big difference if everyone takes part.”'],
      [
        { title: '定位引语', content: '原文最后一句是班长的话。' },
        { title: '理解含义', content: '小改变 + 每个班都这样做 = 学校更绿色。' },
      ],
      '推理题要依据人物原话合理推断，不能过度引申。',
      '概念不清',
      1,
      {
        passage:
          'Last month, Class 3 started a “Green Lunch” project. Students were encouraged to bring their own lunch boxes instead of using plastic bags. At first, only a few students joined. But after the class held a short talk about how much plastic waste one school makes in a week, more than half of the class took part. By the end of the month, the project had saved over 500 plastic bags. “It is a small change,” said the class monitor, “but if every class does the same, our school will be much greener.”',
      },
    ),
  () =>
    choiceDraft(
      'Which sentence best fits in the first blank?',
      'Why is it so important?',
      ['How much sleep do you need?', 'What should you eat?', 'Where should you sleep?'],
      ['空格前说“睡眠对学生很重要”，空格后说好睡眠帮助记忆和心情。', '空格处应是一个承上启下的问句，引出下文的原因。', '“Why is it so important?” 最符合上下文。'],
      [
        { title: '看前后句', content: '前句提出“睡眠很重要”，后句解释睡眠的好处。' },
        { title: '选句子', content: '需要一个引出原因的设问句，选 “Why is it so important?”。' },
      ],
      '七选五/补全句子要看空格前后的逻辑关系，承上启下。',
      '审题失误',
      1,
      {
        passage:
          'Sleep is important for students. ____ A good sleep helps you remember what you have learned and keeps you in a good mood. However, many students stay up late playing games or doing homework. Here are some tips for better sleep. First, try to go to bed at the same time every night. ____ Also, avoid looking at your phone for an hour before bed. Finally, keep your bedroom quiet and dark.',
      },
    ),
  () =>
    choiceDraft(
      'Which sentence best fits in the second blank?',
      'Second, make sure your bed is comfortable.',
      ['First, eat a big dinner.', 'Finally, stay up late on weekends.', 'For example, play games before bed.'],
      ['空格前是 “First, try to go to bed at the same time every night.”', '空格后是 “Also, avoid looking at your phone for an hour before bed.”', '空格处应是第二条建议，用 “Second” 开头，内容与睡眠环境有关。'],
      [
        { title: '看结构', content: '前文用 First，后文用 Also、Finally，空格处应是 Second。' },
        { title: '选句子', content: '“Second, make sure your bed is comfortable.” 与上下文衔接最自然。' },
      ],
      '补全句子要关注序数词和上下文逻辑。',
      '审题失误',
      1,
      {
        passage:
          'Sleep is important for students. ____ A good sleep helps you remember what you have learned and keeps you in a good mood. However, many students stay up late playing games or doing homework. Here are some tips for better sleep. First, try to go to bed at the same time every night. ____ Also, avoid looking at your phone for an hour before bed. Finally, keep your bedroom quiet and dark.',
      },
    ),
]

const sengWritingGens: Generator[] = [
  () =>
    choiceDraft(
      '假定你是李华，你的朋友 Tom 想提高英语听力，请给他写一封建议信。下列开头最恰当的一项是（  ）',
      'I am writing to give you some advice on how to improve your English listening.',
      [
        'I am writing to invite you to my birthday party.',
        'I am sorry to hear that you failed the exam.',
        'Thank you for your help with my homework.',
      ],
      ['题干要求写建议信，开头应点明写信目的——给出建议。', '“I am writing to give you some advice on...” 是建议信的常用句式。', '其他选项分别是邀请信、慰问信和感谢信的内容。'],
      [
        { title: '判断信件类型', content: '建议信开头要说明写信目的：给出建议。' },
        { title: '对应句式', content: 'give you some advice on... 符合建议信要求。' },
      ],
      '建议信常用 I am writing to give you some advice on...。',
      '概念不清',
      1,
    ),
  () =>
    choiceDraft(
      '下列句子中，最适合用作邀请信结尾的一项是（  ）',
      'I hope you can make it. Looking forward to seeing you.',
      ['I am writing to ask for your help.', 'I am sorry for what I said.', 'You must come, or I will be angry.'],
      ['邀请信结尾通常表达期待对方参加或回复。', '“I hope you can make it. Looking forward to seeing you.” 语气礼貌、期待明确。', '其他选项分别是求助信、道歉信和带有威胁意味的表达。'],
      [
        { title: '看信件类型', content: '邀请信结尾应表达期待。' },
        { title: '看语气', content: '“You must come...” 语气生硬，不适合邀请信。' },
      ],
      '邀请信结尾常用 I hope you can make it. / Looking forward to seeing you.',
      '表达不规范',
      1,
    ),
  () =>
    choiceDraft(
      '下列句子中，表达最得体的一项是（  ）',
      'I am terribly sorry that I cannot attend your party because I have to prepare for an exam.',
      ['I don’t want to go to your party at all.', 'Sorry, I forget your party. Never mind.', 'You should not hold the party on that day.'],
      ['道歉信要表达歉意并说明原因。', '“I am terribly sorry that I cannot attend your party because...” 语气真诚、理由清楚。', '其他选项语气生硬或推卸责任，不符合道歉信的得体要求。'],
      [
        { title: '判断信件类型', content: '道歉信要诚恳表达歉意并说明原因。' },
        { title: '比较语气', content: '只有第一项语气真诚得体。' },
      ],
      '道歉信要语气诚恳，说明原因并表示歉意。',
      '表达不规范',
      1,
    ),
  () =>
    choiceDraft(
      '假定你是学生会主席，要写一则通知，告知同学们周五下午举行英语演讲比赛。下列句子最恰当的一项是（  ）',
      'Notice: An English speech contest will be held on Friday afternoon.',
      [
        'I want to hold an English speech contest on Friday afternoon.',
        'Do you know there is an English speech contest?',
        'You must take part in the English speech contest on Friday.',
      ],
      ['通知要用正式、客观的语言说明活动安排。', '“An English speech contest will be held on Friday afternoon.” 用被动语态，客观正式。', '其他选项语气随意、不正式或过于生硬。'],
      [
        { title: '判断文体', content: '通知是正式文体，语言要客观、简洁。' },
        { title: '比较表达', content: '“will be held” 被动语态最符合通知的正式语气。' },
      ],
      '通知常用 Notice: 开头，用被动语态客观说明活动安排。',
      '表达不规范',
      1,
    ),
  () =>
    choiceDraft(
      '下列句子中，语法正确、表达得体的一项是（  ）',
      'I would like to express my sincere thanks for your help with my English.',
      [
        'I would like express my thanks for your help.',
        'Thank you for help me with my English.',
        'I am thank you for your help with my English.',
      ],
      ['“would like to do sth.” 是固定搭配，不能省略 to。', '“Thank you for helping me...” 中介词 for 后应接动名词。', '“I am thank you” 语法错误。'],
      [
        { title: '查搭配', content: 'would like to do sth.；thank you for doing sth.' },
        { title: '确认正确项', content: '只有 “I would like to express my sincere thanks for your help with my English.” 语法正确、表达得体。' },
      ],
      '注意 would like to do sth. 和 thank you for doing sth. 的固定搭配。',
      '表达不规范',
      1,
    ),
]

/* ------------------------------ Registry & factory ------------------------------ */

const GENERATORS: Record<string, Generator[]> = {
  'math-calc': mathCalcGens,
  'math-fraction': mathFractionGens,
  'math-decimal': mathDecimalGens,
  'math-area': mathAreaGens,
  'math-solid': mathSolidGens,
  'math-travel': mathTravelGens,
  'math-word': mathWordGens,
  'eng-present': engPresentGens,
  'eng-past': engPastGens,
  'eng-sentence': engSentenceGens,
  'smath-set': smathSetGens,
  'smath-ineq': smathIneqGens,
  'smath-func': smathFuncGens,
  'smath-trig': smathTrigGens,
  'smath-vector': smathVectorGens,
  'smath-seq': smathSeqGens,
  'smath-solid': smathSolidGens,
  'smath-conic': smathConicGens,
  'smath-prob': smathProbGens,
  'smath-deriv': smathDerivGens,
  'seng-tense': sengTenseGens,
  'seng-clause': sengClauseGens,
  'seng-grammarfill': sengGrammarfillGens,
  'seng-nounclause': sengNounclauseGens,
  'seng-nonfinite': sengNonfiniteGens,
  'seng-modal': sengModalGens,
  'schn-dictation': schnDictationGens,
  'schn-lang': schnLangGens,
  'schn-classic': schnClassicGens,
  'schn-info': schnInfoGens,
  'schn-lit': schnLitGens,
  'schn-poem': schnPoemGens,
  'schn-writing': schnWritingGens,
  'seng-reading': sengReadingGens,
  'seng-writing': sengWritingGens,
}

export function recommendedCount(kpId: string): number {
  const gens = GENERATORS[kpId] ?? []
  const bank = BANK_MAP[kpId] ?? []
  if (gens.length > 0) return 5
  return Math.min(5, bank.length)
}

export function generateQuestions(
  kpId: string,
  count: number,
  options: { excludeStems?: string[]; difficulty?: Difficulty } = {},
): PracticeQuestion[] {
  const kp = KP_MAP[kpId]
  if (!kp) return []
  const gens = GENERATORS[kpId] ?? []
  const bank = BANK_MAP[kpId] ?? []
  const seen = new Set<string>((options.excludeStems ?? []).map((stem) => stem.trim()))
  const result: PracticeQuestion[] = []

  const pushDraft = (draft: QuestionDraft): boolean => {
    const key = draft.stem.trim()
    if (seen.has(key)) return false
    seen.add(key)
    result.push(draftToQuestion(draft, kp.id, kp.subject))
    return true
  }

  if (gens.length > 0) {
    const order = shuffle(gens)
    let guard = 0
    while (result.length < count && guard < count * 30) {
      guard += 1
      const gen = guard <= order.length ? order[guard - 1] : pickOne(gens)
      pushDraft(gen())
    }
  }

  if (result.length < count && bank.length > 0) {
    let guard = 0
    while (result.length < count && guard < count * 12) {
      guard += 1
      const pool = shuffle(bank)
      for (const draft of pool) {
        if (result.length >= count) break
        pushDraft(draft)
      }
    }
  }

  return result
}

export function buildReviewQuestions(wrongIds: string[]): PracticeQuestion[] {
  const questions: PracticeQuestion[] = []
  for (const wrongId of wrongIds) {
    // The caller attaches the question; this helper is kept for future extension.
    void wrongId
  }
  return questions
}
