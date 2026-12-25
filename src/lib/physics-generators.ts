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

const sphyKinematicsGens: Generator[] = [
  () => {
    const v0 = randInt(2, 8)
    const a = pickOne([2, 3, 4])
    const t = randInt(2, 5)
    const v = v0 + a * t
    const x = v0 * t + 0.5 * a * t * t
    return numDraft(
      `质点以初速度 ${v0} m/s 做匀加速直线运动，加速度为 ${a} m/s²，则经过 ${t} s 后的位移为____ m。`,
      formatNumber(x, 2),
      [
        '已知 v₀、a、t 求位移 x，优先用位移时间公式。',
        `x＝v₀t＋½at²，先算 ${v0}×${t} 与 ½×${a}×${t}²。`,
        `注意末速度为 ${v} m/s，也可以用平均速度公式 x＝(v₀＋v)t/2 复核。`,
      ],
      [
        { title: '选公式', content: '匀变速直线运动位移公式 x＝v₀t＋½at²。' },
        { title: '代入计算', content: `x＝${v0}×${t}＋0.5×${a}×${t}²＝${v0 * t}＋${0.5 * a * t * t}＝${formatNumber(x, 2)} m。` },
      ],
      '匀变速直线运动位移公式 x＝v₀t＋½at²，注意区分初速度与末速度，别漏掉 ½。',
      '计算粗心',
      1,
      { unit: 'm' },
    )
  },
  () => {
    const a = pickOne([2, 4, 5])
    const t = randInt(2, 6)
    const v0 = a * (t + randInt(1, 3))
    const stopT = v0 / a
    const stopX = (v0 * v0) / (2 * a)
    return numDraft(
      `汽车以 ${v0} m/s 的初速度刹车，做加速度大小为 ${a} m/s² 的匀减速直线运动，则刹车后 ${stopT + 2} s 内的位移为____ m。`,
      formatNumber(stopX, 2),
      [
        '刹车类问题必须先求停止时间 t₀＝v₀/a，不能直接代入给定时间。',
        `t₀＝${v0}/${a}＝${stopT} s，小于题目给的 ${stopT + 2} s。`,
        `实际运动时间为 ${stopT} s，用 v₀²＝2ax 求位移。`,
      ],
      [
        { title: '判停止时间', content: `t₀＝v₀/a＝${v0}/${a}＝${stopT} s＜${stopT + 2} s，汽车已停止。` },
        { title: '求位移', content: `x＝v₀²/(2a)＝${v0 * v0}/(2×${a})＝${formatNumber(stopX, 2)} m。` },
      ],
      '刹车问题先算停下所需时间，避免直接套用超过停止时间的 t 造成“倒车”错误。',
      '审题失误',
      2,
      { unit: 'm' },
    )
  },
]

const sphyForceGens: Generator[] = [
  () => {
    const mu = pickOne([0.2, 0.25, 0.3, 0.4, 0.5])
    const m = pickOne([2, 4, 5, 10])
    const g = 10
    const f = mu * m * g
    const pull = randInt(1, Math.max(2, Math.floor(f) - 1))
    const askStatic = Math.random() < 0.5
    if (askStatic) {
      return numDraft(
        `质量为 ${m} kg 的木块放在动摩擦因数为 ${mu} 的水平地面上，用 ${pull} N 的水平力拉木块（最大静摩擦力近似等于滑动摩擦力，g＝10 m/s²），木块受到的摩擦力大小为____ N。`,
        String(pull),
        [
          `先算最大静摩擦力 fmax≈μmg＝${mu}×${m}×10＝${formatNumber(f, 2)} N。`,
          `拉力 ${pull} N 小于最大静摩擦力，木块保持静止。`,
          '静止时受静摩擦力，由二力平衡得 f＝F拉。',
        ],
        [
          { title: '判状态', content: `fmax≈μmg＝${formatNumber(f, 2)} N＞${pull} N，木块静止。` },
          { title: '求摩擦力', content: `静摩擦力与拉力平衡，f＝${pull} N。` },
        ],
        '求摩擦力第一步永远是判断“动还是静”：未滑动时静摩擦力由平衡条件决定，不能套 μN。',
        '概念不清',
        2,
        { unit: 'N' },
      )
    }
    return numDraft(
      `质量为 ${m} kg 的木块在动摩擦因数为 ${mu} 的水平面上向右滑行（g＝10 m/s²），木块受到的滑动摩擦力大小为____ N。`,
      formatNumber(f, 2),
      [
        '木块相对地面滑动，受滑动摩擦力。',
        '水平面无竖直外力时，支持力 N＝mg。',
        `f＝μN＝${mu}×${m}×10。`,
      ],
      [
        { title: '求正压力', content: `N＝mg＝${m}×10＝${m * g} N。` },
        { title: '套公式', content: `f＝μN＝${mu}×${m * g}＝${formatNumber(f, 2)} N。` },
      ],
      '滑动摩擦力公式 f＝μN，其中 N 是接触面间的正压力。',
      '概念不清',
      1,
      { unit: 'N' },
    )
  },
  () => {
    const f1 = pickOne([3, 6, 9, 12])
    const f2 = (f1 * 4) / 3
    const res = (f1 * 5) / 3
    return numDraft(
      `两个共点力大小分别为 ${f1} N 和 ${f2} N，它们的夹角为 90°，则合力的大小为____ N。`,
      String(res),
      [
        '两力相互垂直时，按平行四边形定则构成矩形。',
        '合力大小满足勾股定理 F＝√(F₁²＋F₂²)。',
        `注意这是 3-4-5 勾股数的倍数。`,
      ],
      [
        { title: '列式', content: `F＝√(${f1}²＋${f2}²)＝√${f1 * f1 + f2 * f2}。` },
        { title: '开方', content: `F＝${res} N。` },
      ],
      '相互垂直的两个共点力合成满足勾股定理 F＝√(F₁²＋F₂²)。',
      '计算粗心',
      1,
      { unit: 'N' },
    )
  },
]

const sphyNewtonGens: Generator[] = [
  () => {
    const m = pickOne([2, 4, 5])
    const mu = pickOne([0.2, 0.3, 0.4])
    const g = 10
    const f = mu * m * g
    const a = randInt(1, 5)
    const F = f + m * a
    return numDraft(
      `质量为 ${m} kg 的物块置于水平地面上（μ＝${mu}，g＝10 m/s²），在水平拉力 ${formatNumber(F, 2)} N 作用下向右运动，其加速度大小为____ m/s²。`,
      String(a),
      [
        `先算滑动摩擦力 f＝μmg＝${formatNumber(f, 2)} N。`,
        `水平方向合力 F合＝F－f＝${formatNumber(F - f, 2)} N。`,
        '再用牛顿第二定律 a＝F合/m。',
      ],
      [
        { title: '受力分析', content: `滑动摩擦力 f＝μmg＝${mu}×${m}×10＝${formatNumber(f, 2)} N。` },
        { title: '列牛顿第二定律', content: `a＝(F－f)/m＝(${formatNumber(F, 2)}－${formatNumber(f, 2)})/${m}＝${a} m/s²。` },
      ],
      '牛顿第二定律 F合＝ma，务必先把阻力算准再求合力。',
      '计算粗心',
      1,
      { unit: 'm/s²' },
    )
  },
  () => {
    const m1 = pickOne([1, 2, 3])
    const m2 = pickOne([2, 3, 4])
    const a = randInt(1, 4)
    const F = (m1 + m2) * a
    const T = m2 * a
    return numDraft(
      `光滑水平面上有 A、B 两物体，mA＝${m1} kg，mB＝${m2} kg，中间用轻绳相连。用水平力 F＝${F} N 拉 A 使它们一起加速运动，则轻绳对 B 的拉力大小为____ N。`,
      String(T),
      [
        '连接体问题用“整体法求加速度，隔离法求内力”。',
        `整体：a＝F/(mA＋mB)＝${F}/${m1 + m2}＝${a} m/s²。`,
        `隔离 B：T＝mB·a。`,
      ],
      [
        { title: '整体法', content: `a＝F/(mA＋mB)＝${F}/(${m1}＋${m2})＝${a} m/s²。` },
        { title: '隔离法', content: `对 B 受力分析：T＝mBa＝${m2}×${a}＝${T} N。` },
      ],
      '光滑水平面上连接体求内力记住“先整体、后隔离”，内力按质量比例分配。',
      '方法不当',
      2,
      { unit: 'N' },
    )
  },
]

const sphyCurveGens: Generator[] = [
  () => {
    const h = pickOne([5, 20, 45, 80])
    const t = Math.sqrt((2 * h) / 10)
    const v0 = pickOne([4, 6, 8, 10, 12])
    const x = v0 * t
    return numDraft(
      `将一小球从距地面高 ${h} m 处以 ${v0} m/s 的水平速度抛出（忽略空气阻力，g＝10 m/s²），则小球的水平射程为____ m。`,
      String(x),
      [
        '平抛运动分解为竖直自由落体与水平匀速直线运动。',
        `竖直方向 h＝½gt²，解得 t＝√(2h/g)＝${t} s。`,
        `水平方向 x＝v₀t＝${v0}×${t}。`,
      ],
      [
        { title: '求落地时间', content: `由 h＝½gt² 得 t＝√(2×${h}/10)＝${t} s。` },
        { title: '求水平射程', content: `x＝v₀t＝${v0}×${t}＝${x} m。` },
      ],
      '平抛运动的飞行时间只由下落高度 h 决定，水平射程 x＝v₀√(2h/g)。',
      '方法不当',
      1,
      { unit: 'm' },
    )
  },
  () => {
    const r = pickOne([1, 2, 4, 5])
    const v = r * pickOne([2, 3, 4])
    const an = (v * v) / r
    return numDraft(
      `一质点沿半径为 ${r} m 的圆周做匀速圆周运动，线速度大小为 ${v} m/s，则其向心加速度大小为____ m/s²。`,
      String(an),
      [
        '已知线速度 v 和半径 r，求向心加速度用 a＝v²/r。',
        `先算 v²＝${v}²＝${v * v}，再除以 r＝${r}。`,
      ],
      [
        { title: '选公式', content: '向心加速度 a＝v²/r。' },
        { title: '代入计算', content: `a＝${v}²/${r}＝${v * v}/${r}＝${an} m/s²。` },
      ],
      '向心加速度常用三式：a＝v²/r＝ω²r＝(4π²/T²)r，注意线速度要平方。',
      '计算粗心',
      1,
      { unit: 'm/s²' },
    )
  },
]

const sphyEnergyGens: Generator[] = [
  () => {
    const m = pickOne([1, 2, 4])
    const h = pickOne([5, 10, 20, 45])
    const v = Math.sqrt(20 * h)
    const isClean = Number.isInteger(v)
    if (isClean) {
      return numDraft(
        `质量为 ${m} kg 的小球从高 ${h} m 处由静止自由下落（不计空气阻力，g＝10 m/s²），落地时的速度大小为____ m/s。`,
        String(v),
        [
          '只有重力做功，机械能守恒：mgh＝½mv²。',
          `消去质量 m，得 v＝√(2gh)＝√(2×10×${h})。`,
        ],
        [
          { title: '列守恒式', content: 'mgh＝½mv²。' },
          { title: '求解', content: `v＝√(2gh)＝√${20 * h}＝${v} m/s。` },
        ],
        '机械能守恒时末速度与物体质量无关，v＝√(2gh)。',
        '概念不清',
        1,
        { unit: 'm/s' },
      )
    }
    const ek = m * 10 * h
    return numDraft(
      `质量为 ${m} kg 的小球从高 ${h} m 处由静止自由下落（不计空气阻力，g＝10 m/s²），落地时的动能为____ J。`,
      String(ek),
      [
        '只有重力做功，减少的重力势能全部转化为动能。',
        `Ek＝mgh＝${m}×10×${h}。`,
      ],
      [
        { title: '列动能定理', content: 'mgh＝Ek－0。' },
        { title: '代入计算', content: `Ek＝${m}×10×${h}＝${ek} J。` },
      ],
      '自由下落且不计阻力时，重力做功 mgh 等于物体获得的动能 Ek。',
      '概念不清',
      1,
      { unit: 'J' },
    )
  },
  () => {
    const P = pickOne([20, 40, 60, 80]) * 1000
    const v = pickOne([10, 20, 25])
    const F = P / v
    return numDraft(
      `一辆汽车以额定功率 ${P / 1000} kW 在平直公路上匀速行驶，速度为 ${v} m/s，则此时汽车受到的阻力大小为____ N。`,
      String(F),
      [
        '匀速行驶时，牵引力 F 等于阻力 f。',
        `由 P＝Fv，先把 ${P / 1000} kW 换算成 ${P} W。`,
        `F＝P/v＝${P}/${v}。`,
      ],
      [
        { title: '单位换算', content: `P＝${P / 1000} kW＝${P} W。` },
        { title: '求牵引力', content: `f＝F＝P/v＝${P}/${v}＝${F} N。` },
      ],
      '机车功率公式 P＝Fv 中，功率单位必须是 W（1 kW＝1000 W）。',
      '计算粗心',
      1,
      { unit: 'N' },
    )
  },
]

const sphyMomentumGens: Generator[] = [
  () => {
    const m1 = pickOne([1, 2, 3])
    const m2 = pickOne([1, 2, 3])
    const vCommon = pickOne([2, 3, 4])
    const v1 = ((m1 + m2) * vCommon) / m1
    return numDraft(
      `光滑水平面上，质量为 ${m1} kg 的小球 A 以 ${v1} m/s 的速度向右运动，与静止的质量为 ${m2} kg 的小球 B 发生完全非弹性碰撞后粘在一起，共同速度大小为____ m/s。`,
      String(vCommon),
      [
        '碰撞过程系统水平方向不受外力，动量守恒。',
        `m₁v₁＝(m₁＋m₂)v共。`,
        `代入：${m1}×${v1}＝(${m1}＋${m2})v共。`,
      ],
      [
        { title: '列守恒式', content: 'm₁v₁＝(m₁＋m₂)v共。' },
        { title: '求解', content: `v共＝(${m1}×${v1})/(${m1}＋${m2})＝${m1 * v1}/${m1 + m2}＝${vCommon} m/s。` },
      ],
      '完全非弹性碰撞动量守恒、机械能损失最大，碰后共速 v共＝(m₁v₁＋m₂v₂)/(m₁＋m₂)。',
      '方法不当',
      2,
      { unit: 'm/s' },
    )
  },
  () => {
    const m = pickOne([1, 2, 3])
    const v1 = pickOne([2, 3, 4])
    const v2 = pickOne([2, 4, 5])
    const impulse = m * (v1 + v2)
    return numDraft(
      `质量为 ${m} kg 的小球以 ${v1} m/s 的速度水平向右撞击竖直墙壁，随后以 ${v2} m/s 的速度水平向左反弹，则墙壁对小球的冲量大小为____ N·s。`,
      String(impulse),
      [
        '冲量等于动量的变化量 I＝Δp＝mv₂－mv₁，必须规定正方向！',
        `取向右为正，则 v₁＝＋${v1} m/s，v₂＝－${v2} m/s。`,
        `Δp＝${m}×(－${v2})－${m}×${v1}＝－${impulse} N·s，大小为 ${impulse} N·s。`,
      ],
      [
        { title: '定正方向', content: `取向右为正，v₁＝＋${v1} m/s，v₂＝－${v2} m/s。` },
        { title: '算冲量', content: `I＝m(v₂－v₁)＝${m}×(－${v2}－${v1})＝－${impulse} N·s，大小为 ${impulse} N·s。` },
      ],
      '动量是矢量！遇到反弹必须先选正方向再代符号，切忌直接用速率相减。',
      '审题失误',
      2,
      { unit: 'N·s' },
    )
  },
]

const sphyFieldGens: Generator[] = [
  () => {
    const E = pickOne([200, 400, 500, 800, 1000])
    const dCm = pickOne([2, 4, 5, 10])
    const U = (E * dCm) / 100
    return numDraft(
      `在匀强电场中，场强大小为 ${E} V/m，沿电场线方向相距 ${dCm} cm 的两点间的电势差为____ V。`,
      String(U),
      [
        '匀强电场中 U＝Ed，注意 d 的单位是米（m）。',
        `${dCm} cm＝${dCm / 100} m。`,
        `U＝${E}×${dCm / 100}。`,
      ],
      [
        { title: '单位换算', content: `d＝${dCm} cm＝${dCm / 100} m。` },
        { title: '代公式', content: `U＝Ed＝${E}×${dCm / 100}＝${U} V。` },
      ],
      '使用 U＝Ed 时务必确认两点连线沿电场线方向，且将 cm 换算成 m。',
      '计算粗心',
      1,
      { unit: 'V' },
    )
  },
  () =>
    choiceDraft(
      '平行板电容器充电后与电源断开，若仅将两极板间的距离增大，下列说法正确的是（  ）',
      '电容 C 减小，极板间电压 U 增大，场强 E 不变',
      [
        '电容 C 减小，极板间电压 U 减小，场强 E 减小',
        '电容 C 增大，极板间电压 U 减小，场强 E 增大',
        '电容 C 减小，极板间电压 U 增大，场强 E 减小',
      ],
      [
        '电容器与电源断开，说明极板所带电荷量 Q 保持不变。',
        '由 C＝εS/(4πkd)，d 增大则 C 减小；再由 U＝Q/C 得 U 增大。',
        '场强 E＝U/d＝4πkQ/(εS)，与板间距 d 无关，所以 E 不变！',
      ],
      [
        { title: '判不变量', content: '断开电源 ⇒ Q 不变。' },
        { title: '逐量分析', content: 'd↑ ⇒ C↓ ⇒ U＝Q/C↑；E＝4πkQ/(εS) 保持不变。' },
      ],
      '电容器动态分析口诀：“连电源 U 不变，断电源 Q 不变”；断电改板距时场强 E 不变。',
      '概念不清',
      2,
    ),
]

const sphyCircuitGens: Generator[] = [
  () => {
    const E = pickOne([6, 9, 12])
    const r = pickOne([1, 2])
    const R = pickOne([2, 3, 4, 5])
    const I = E / (R + r)
    if (Number.isInteger(I)) {
      const U = I * R
      return numDraft(
        `电源电动势 E＝${E} V，内阻 r＝${r} Ω，外接定值电阻 R＝${R} Ω，则路端电压 U＝____ V。`,
        String(U),
        [
          '先用闭合电路欧姆定律求干路电流 I＝E/(R＋r)。',
          `I＝${E}/(${R}＋${r})＝${I} A。`,
          '再用路端电压 U＝IR 或 U＝E－Ir。',
        ],
        [
          { title: '求电流', content: `I＝E/(R＋r)＝${E}/${R + r}＝${I} A。` },
          { title: '求路端电压', content: `U＝IR＝${I}×${R}＝${U} V。` },
        ],
        '闭合电路欧姆定律 I＝E/(R＋r)，路端电压 U＝E－Ir＝IR。',
        '概念不清',
        1,
        { unit: 'V' },
      )
    }
    const maxP = (E * E) / (4 * r)
    return numDraft(
      `电源电动势 E＝${E} V，内阻 r＝${r} Ω，外接一滑动变阻器 R，当 R＝____ Ω 时电源输出功率最大。`,
      String(r),
      [
        '电源输出功率 P＝E²R/(R＋r)²，当内外电阻相等时取最大值。',
        `即 R＝r＝${r} Ω（此时最大输出功率为 ${formatNumber(maxP, 2)} W）。`,
      ],
      [
        { title: '记住结论', content: '当外电阻等于内电阻（R＝r）时，电源输出功率最大。' },
        { title: '得答案', content: `R＝r＝${r} Ω。` },
      ],
      '纯电阻电路中，外电阻 R＝r 时电源输出功率最大，Pmax＝E²/(4r)。',
      '概念不清',
      2,
      { unit: 'Ω' },
    )
  },
  () => {
    const I = pickOne([2, 3, 4])
    const R = pickOne([2, 3, 5])
    const t = pickOne([5, 10])
    const Q = I * I * R * t
    return numDraft(
      `阻值为 ${R} Ω 的定值电阻中通过 ${I} A 的恒定电流，则 ${t} s 内该电阻产生的焦耳热为____ J。`,
      String(Q),
      [
        '纯电阻产生热量用焦耳定律 Q＝I²Rt。',
        `不要忘了电流 I 要平方！`,
        `Q＝${I}²×${R}×${t}。`,
      ],
      [
        { title: '选公式', content: '焦耳定律 Q＝I²Rt。' },
        { title: '代入计算', content: `Q＝${I * I}×${R}×${t}＝${Q} J。` },
      ],
      '焦耳定律 Q＝I²Rt 适用于一切电路求电热，注意电流必须平方。',
      '计算粗心',
      1,
      { unit: 'J' },
    )
  },
]

const sphyEmGens: Generator[] = [
  () => {
    const B = pickOne([0.2, 0.4, 0.5, 1])
    const L = pickOne([0.5, 1, 2])
    const v = pickOne([2, 4, 5, 10])
    const E = B * L * v
    return numDraft(
      `长 ${L} m 的直导体棒在磁感应强度为 ${B} T 的匀强磁场中，以 ${v} m/s 的速度垂直切割磁感线运动，导体棒产生的感应电动势大小为____ V。`,
      formatNumber(E, 2),
      [
        '垂直切割磁感线时，感应电动势 E＝BLv。',
        `代入 B＝${B} T，L＝${L} m，v＝${v} m/s。`,
      ],
      [
        { title: '选公式', content: 'E＝BLv。' },
        { title: '代入计算', content: `E＝${B}×${L}×${v}＝${formatNumber(E, 2)} V。` },
      ],
      '当 B、L、v 两两垂直时，动生电动势 E＝BLv；L 取有效切割长度。',
      '概念不清',
      1,
      { unit: 'V' },
    )
  },
  () => {
    const n1 = pickOne([100, 200, 400, 500])
    const ratio = pickOne([2, 4, 5])
    const n2 = n1 / ratio
    const u1 = pickOne([110, 220])
    const u2 = u1 / ratio
    return numDraft(
      `一理想变压器原、副线圈匝数分别为 ${n1} 匝和 ${n2} 匝，原线圈接 ${u1} V 的正弦交流电源，则副线圈输出电压为____ V。`,
      String(u2),
      [
        '理想变压器电压与匝数成正比：U₁/U₂＝n₁/n₂。',
        `匝数比 n₁:n₂＝${ratio}:1，所以 U₂＝U₁/${ratio}。`,
      ],
      [
        { title: '列电压比', content: `U₁/U₂＝n₁/n₂＝${n1}/${n2}＝${ratio}。` },
        { title: '求解', content: `U₂＝${u1}/${ratio}＝${u2} V。` },
      ],
      '理想变压器：U₁/U₂＝n₁/n₂，单副线圈时 I₁/I₂＝n₂/n₁（电压正比、电流反比）。',
      '计算粗心',
      1,
      { unit: 'V' },
    )
  },
]

const sphyExpGens: Generator[] = [
  () => {
    const T = 0.1
    const a = pickOne([1, 2, 3])
    const dStep = a * T * T * 100 // cm
    const x1 = pickOne([2, 3, 4])
    const x2 = x1 + dStep
    const x3 = x2 + dStep
    return numDraft(
      `在“探究匀变速直线运动”实验中，相邻计数点的时间间隔 T＝0.1 s，测得连续相等时间内的位移分别为 x₁＝${formatNumber(x1, 2)} cm、x₂＝${formatNumber(x2, 2)} cm、x₃＝${formatNumber(x3, 2)} cm，则物体的加速度大小为____ m/s²。`,
      String(a),
      [
        '利用逐差关系 Δx＝aT²，注意把 cm 换算成 m！',
        `Δx＝${formatNumber(dStep, 2)} cm＝${formatNumber(dStep / 100, 4)} m，T²＝0.01 s²。`,
        `a＝Δx/T²。`,
      ],
      [
        { title: '求 Δx 并换算', content: `Δx＝x₂－x₁＝${formatNumber(dStep, 2)} cm＝${formatNumber(dStep / 100, 4)} m。` },
        { title: '求加速度', content: `a＝Δx/T²＝${formatNumber(dStep / 100, 4)}/(0.1²)＝${a} m/s²。` },
      ],
      '纸带实验最容易忘把 cm 换成 m，以及把计数点间隔 0.1 s 误当成打点间隔 0.02 s。',
      '计算粗心',
      2,
      { unit: 'm/s²' },
    )
  },
  () =>
    choiceDraft(
      '某同学用伏安法测一阻值约为 5 Ω 的定值电阻（电流表内阻约 0.5 Ω，电压表内阻约 10 kΩ），为减小系统误差，应采用的接法是（  ）',
      '电流表外接法，测量值偏小',
      [
        '电流表内接法，测量值偏大',
        '电流表外接法，测量值偏大',
        '电流表内接法，测量值偏小',
      ],
      [
        '判断内接还是外接：比较 Rₓ² 与 Rₐ·Rᵥ 的大小。',
        'Rₓ²＝25，RₐRᵥ＝0.5×10000＝5000，Rₓ²≪RₐRᵥ，属于“小电阻”，用外接法。',
        '外接法中电压表分流，导致 I测＞I真，所以 R测＝U/I测＜R真。',
      ],
      [
        { title: '选接法', content: 'Rₓ＝5 Ω 远小于 √(RₐRᵥ)≈70.7 Ω，采用“大内小外”中的外接法。' },
        { title: '判误差', content: '外接法因电压表分流，电流测量值偏大，故电阻测量值偏小。' },
      ],
      '伏安法口诀：“大内偏大，小外偏小”。',
      '概念不清',
      2,
    ),
]

export const SENIOR_PHYSICS_GENERATORS: Record<string, Generator[]> = {
  'sphy-kinematics': sphyKinematicsGens,
  'sphy-force': sphyForceGens,
  'sphy-newton': sphyNewtonGens,
  'sphy-curve': sphyCurveGens,
  'sphy-energy': sphyEnergyGens,
  'sphy-momentum': sphyMomentumGens,
  'sphy-field': sphyFieldGens,
  'sphy-circuit': sphyCircuitGens,
  'sphy-em': sphyEmGens,
  'sphy-exp': sphyExpGens,
}
