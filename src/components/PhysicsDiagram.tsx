import { Compass } from 'lucide-react'

const INK = '#2e2a25'
const MUTED = '#7a7468'
const PURPLE = '#6f4e9c'
const PURPLE_SOFT = '#ede6f7'
const GREEN = '#2f6b4f'
const GREEN_SOFT = '#e3efe7'
const CORAL = '#c25c3b'
const CORAL_SOFT = '#f8e6dc'
const BLUE = '#3d6f9e'
const BLUE_SOFT = '#e3edf6'
const GRID = '#e8e2d5'

interface DiagramSpec {
  title: string
  caption: string
  render: () => JSX.Element
}

function ArrowDefs() {
  return (
    <defs>
      <marker id="pd-arr-ink" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <path d="M0,1 L7,4 L0,7 z" fill={INK} />
      </marker>
      <marker id="pd-arr-purple" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <path d="M0,1 L7,4 L0,7 z" fill={PURPLE} />
      </marker>
      <marker id="pd-arr-coral" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <path d="M0,1 L7,4 L0,7 z" fill={CORAL} />
      </marker>
      <marker id="pd-arr-green" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <path d="M0,1 L7,4 L0,7 z" fill={GREEN} />
      </marker>
      <marker id="pd-arr-blue" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <path d="M0,1 L7,4 L0,7 z" fill={BLUE} />
      </marker>
    </defs>
  )
}

const DIAGRAMS: Record<string, DiagramSpec> = {
  'sphy-kinematics': {
    title: 'v–t 图像与追及共速临界',
    caption: '斜率表示加速度 a，围成面积表示位移 x；两线交点处 v₁＝v₂，间距取得极值。',
    render: () => (
      <svg viewBox="0 0 420 180" className="phy-svg" role="img" aria-label="v-t 图像与追及相遇共速示意">
        <ArrowDefs />
        <line x1="44" y1="146" x2="386" y2="146" stroke={INK} strokeWidth="1.8" markerEnd="url(#pd-arr-ink)" />
        <line x1="44" y1="146" x2="44" y2="18" stroke={INK} strokeWidth="1.8" markerEnd="url(#pd-arr-ink)" />
        <text x="394" y="150" fontSize="13" fill={INK} fontStyle="italic">t</text>
        <text x="36" y="16" fontSize="13" fill={INK} fontStyle="italic">v</text>
        <text x="30" y="158" fontSize="11" fill={MUTED}>O</text>
        {/* Area under甲 */}
        <polygon points="44,146 44,68 206,68 206,146" fill={PURPLE_SOFT} opacity="0.7" />
        {/* Area between 甲 and 乙 */}
        <polygon points="44,146 44,68 206,68" fill={CORAL_SOFT} opacity="0.9" />
        {/* Line 甲:匀速 */}
        <line x1="44" y1="68" x2="352" y2="68" stroke={BLUE} strokeWidth="2.4" />
        <text x="308" y="60" fontSize="12" fill={BLUE} fontWeight="600">甲（匀速）</text>
        {/* Line 乙:匀加速 */}
        <line x1="44" y1="146" x2="300" y2="28" stroke={PURPLE} strokeWidth="2.4" />
        <text x="276" y="24" fontSize="12" fill={PURPLE} fontWeight="600">乙（a＝Δv/Δt）</text>
        {/* Intersection */}
        <line x1="206" y1="68" x2="206" y2="146" stroke={CORAL} strokeWidth="1.4" strokeDasharray="4 3" />
        <circle cx="206" cy="68" r="4.5" fill={CORAL} stroke="#fff" strokeWidth="1.5" />
        <text x="180" y="164" fontSize="11.5" fill={CORAL} fontWeight="600">t₀（共速）</text>
        <text x="72" y="96" fontSize="11.5" fill={CORAL} fontWeight="600">面积差＝最大间距</text>
        <text x="128" y="128" fontSize="11" fill={MUTED}>阴影面积＝位移</text>
        <text x="12" y="72" fontSize="11.5" fill={BLUE} fontStyle="italic">v₀</text>
      </svg>
    ),
  },
  'sphy-force': {
    title: '斜面物块受力与正交分解',
    caption: '沿斜面建 x 轴、垂直斜面建 y 轴，只需分解重力 mg，避免反复分解 N 和 f。',
    render: () => (
      <svg viewBox="0 0 420 185" className="phy-svg" role="img" aria-label="斜面物块受力正交分解图">
        <ArrowDefs />
        {/* Ground & wedge */}
        <polygon points="48,158 340,158 340,42" fill="#f3eee3" stroke={INK} strokeWidth="1.8" />
        <path d="M 88,158 A 40,40 0 0 0 84,143" fill="none" stroke={MUTED} strokeWidth="1.3" />
        <text x="95" y="152" fontSize="12" fill={INK} fontStyle="italic">θ</text>
        {/* Block rotated along wedge angle ~ -21.6 deg */}
        <g transform="translate(215 92) rotate(-21.6)">
          <rect x="-24" y="-32" width="48" height="32" rx="4" fill={PURPLE_SOFT} stroke={PURPLE} strokeWidth="2" />
          <text x="0" y="-12" textAnchor="middle" fontSize="12" fill={PURPLE} fontWeight="600">m</text>
          {/* Axes */}
          <line x1="-88" y1="-16" x2="88" y2="-16" stroke={GRID} strokeWidth="1.2" strokeDasharray="3 3" />
          <line x1="0" y1="-88" x2="0" y2="56" stroke={GRID} strokeWidth="1.2" strokeDasharray="3 3" />
          {/* Support force N */}
          <line x1="0" y1="-16" x2="0" y2="-76" stroke={GREEN} strokeWidth="2.3" markerEnd="url(#pd-arr-green)" />
          <text x="8" y="-68" fontSize="12" fill={GREEN} fontWeight="600">N＝mg cosθ</text>
          {/* Friction f */}
          <line x1="0" y1="-16" x2="72" y2="-16" stroke={BLUE} strokeWidth="2.3" markerEnd="url(#pd-arr-blue)" />
          <text x="48" y="-26" fontSize="12" fill={BLUE} fontWeight="600">f＝mg sinθ</text>
        </g>
        {/* Gravity mg (straight down from center of block ~ (209, 77)) */}
        <line x1="209" y1="77" x2="209" y2="152" stroke={CORAL} strokeWidth="2.4" markerEnd="url(#pd-arr-coral)" />
        <text x="216" y="148" fontSize="12" fill={CORAL} fontWeight="600">mg</text>
        {/* Note */}
        <rect x="26" y="20" width="128" height="52" rx="9" fill="#fffdf8" stroke="#e4ddcf" />
        <text x="36" y="40" fontSize="11.5" fill={INK} fontWeight="600">匀速下滑结论</text>
        <text x="36" y="59" fontSize="11.5" fill={PURPLE}>μ ＝ f / N ＝ tanθ</text>
      </svg>
    ),
  },
  'sphy-newton': {
    title: '整体法与隔离法（连接体）',
    caption: '光滑水平面上推连接体：先整体求共同加速度 a，再隔离按质量比例分配内力 N。',
    render: () => (
      <svg viewBox="0 0 420 175" className="phy-svg" role="img" aria-label="连接体整体与隔离受力图">
        <ArrowDefs />
        <line x1="28" y1="126" x2="392" y2="126" stroke={INK} strokeWidth="1.8" />
        {/* Dashed overall box */}
        <rect x="118" y="58" width="166" height="72" rx="8" fill="none" stroke={PURPLE} strokeWidth="1.4" strokeDasharray="5 4" />
        <text x="201" y="49" textAnchor="middle" fontSize="11.5" fill={PURPLE} fontWeight="600">整体：a ＝ F / (m₁＋m₂)</text>
        {/* m1 */}
        <rect x="126" y="70" width="68" height="56" rx="5" fill={BLUE_SOFT} stroke={BLUE} strokeWidth="2" />
        <text x="160" y="102" textAnchor="middle" fontSize="13.5" fill={BLUE} fontWeight="700">m₁</text>
        {/* m2 */}
        <rect x="198" y="70" width="78" height="56" rx="5" fill={GREEN_SOFT} stroke={GREEN} strokeWidth="2" />
        <text x="237" y="102" textAnchor="middle" fontSize="13.5" fill={GREEN} fontWeight="700">m₂</text>
        {/* External push F */}
        <line x1="56" y1="98" x2="122" y2="98" stroke={CORAL} strokeWidth="2.6" markerEnd="url(#pd-arr-coral)" />
        <text x="72" y="88" fontSize="13" fill={CORAL} fontWeight="700">F</text>
        {/* Internal force N */}
        <line x1="196" y1="98" x2="230" y2="98" stroke={INK} strokeWidth="2" markerEnd="url(#pd-arr-ink)" />
        <text x="292" y="94" fontSize="11.5" fill={GREEN} fontWeight="600">隔离 m₂：</text>
        <text x="292" y="112" fontSize="11.5" fill={INK}>N ＝ m₂a ＝ m₂F/(m₁＋m₂)</text>
        {/* Acceleration note */}
        <line x1="168" y1="146" x2="246" y2="146" stroke={PURPLE} strokeWidth="2" markerEnd="url(#pd-arr-purple)" />
        <text x="198" y="164" textAnchor="middle" fontSize="11.5" fill={PURPLE} fontWeight="600">共同加速度 a</text>
      </svg>
    ),
  },
  'sphy-curve': {
    title: '平抛运动轨迹与偏角推论',
    caption: '水平匀速 x＝v₀t、竖直自由落体 y＝½gt²；速度反向延长线必过水平位移中点 x/2。',
    render: () => (
      <svg viewBox="0 0 420 180" className="phy-svg" role="img" aria-label="平抛运动轨迹与偏角示意">
        <ArrowDefs />
        <line x1="48" y1="28" x2="365" y2="28" stroke={INK} strokeWidth="1.6" markerEnd="url(#pd-arr-ink)" />
        <line x1="48" y1="28" x2="48" y2="162" stroke={INK} strokeWidth="1.6" markerEnd="url(#pd-arr-ink)" />
        <text x="372" y="32" fontSize="12" fill={INK} fontStyle="italic">x</text>
        <text x="42" y="174" fontSize="12" fill={INK} fontStyle="italic">y</text>
        {/* Trajectory */}
        <path d="M 48 28 Q 168 28 288 134" fill="none" stroke={PURPLE} strokeWidth="2.6" />
        {/* Initial v0 */}
        <line x1="48" y1="28" x2="108" y2="28" stroke={BLUE} strokeWidth="2.4" markerEnd="url(#pd-arr-blue)" />
        <text x="76" y="19" fontSize="12" fill={BLUE} fontWeight="600">v₀</text>
        {/* Displacement vector */}
        <line x1="48" y1="28" x2="288" y2="134" stroke={GREEN} strokeWidth="1.6" strokeDasharray="4 3" markerEnd="url(#pd-arr-green)" />
        <text x="150" y="92" fontSize="11.5" fill={GREEN} fontWeight="600">位移偏角 α</text>
        {/* Tangent extension to x/2 = 168 */}
        <line x1="168" y1="28" x2="332" y2="173" stroke={CORAL} strokeWidth="1.4" strokeDasharray="3 3" />
        <line x1="288" y1="134" x2="330" y2="170" stroke={CORAL} strokeWidth="2.2" markerEnd="url(#pd-arr-coral)" />
        <text x="336" y="166" fontSize="12" fill={CORAL} fontWeight="600">v</text>
        <circle cx="168" cy="28" r="3.5" fill={CORAL} />
        <text x="156" y="19" fontSize="11" fill={CORAL} fontWeight="600">x/2</text>
        <circle cx="288" cy="134" r="4" fill={PURPLE} />
        {/* Formula pill */}
        <rect x="242" y="42" width="142" height="44" rx="8" fill="#fffdf8" stroke="#e4ddcf" />
        <text x="252" y="61" fontSize="11.5" fill={INK} fontWeight="600">速度偏角 θ ＝ 2 倍位移</text>
        <text x="252" y="77" fontSize="11.5" fill={PURPLE} fontWeight="600">tanθ ＝ 2 tanα</text>
      </svg>
    ),
  },
  'sphy-energy': {
    title: '功能关系与滑块摩擦生热',
    caption: '涉及速度与位移优先用动能定理；系统摩擦生热只看接触面间的相对路程 x相对。',
    render: () => (
      <svg viewBox="0 0 420 170" className="phy-svg" role="img" aria-label="功能关系与动能定理示意">
        <ArrowDefs />
        <line x1="32" y1="122" x2="388" y2="122" stroke={INK} strokeWidth="2" />
        {/* Hatching for rough surface */}
        <path d="M40 122 l-6 8 M60 122 l-6 8 M80 122 l-6 8 M100 122 l-6 8 M120 122 l-6 8 M140 122 l-6 8 M160 122 l-6 8 M180 122 l-6 8 M200 122 l-6 8 M220 122 l-6 8 M240 122 l-6 8 M260 122 l-6 8 M280 122 l-6 8 M300 122 l-6 8 M320 122 l-6 8 M340 122 l-6 8 M360 122 l-6 8" stroke={MUTED} strokeWidth="1" />
        {/* Start block */}
        <rect x="64" y="80" width="46" height="42" rx="4" fill={PURPLE_SOFT} stroke={PURPLE} strokeWidth="2" />
        <text x="87" y="106" textAnchor="middle" fontSize="12" fill={PURPLE} fontWeight="600">v₀</text>
        <line x1="112" y1="100" x2="152" y2="100" stroke={BLUE} strokeWidth="2.2" markerEnd="url(#pd-arr-blue)" />
        {/* Friction arrow */}
        <line x1="87" y1="122" x2="48" y2="122" stroke={CORAL} strokeWidth="2.4" markerEnd="url(#pd-arr-coral)" />
        <text x="48" y="146" fontSize="11.5" fill={CORAL} fontWeight="600">f ＝ μmg</text>
        {/* End block */}
        <rect x="292" y="80" width="46" height="42" rx="4" fill="#f3eee3" stroke={MUTED} strokeWidth="1.6" strokeDasharray="4 3" />
        <text x="315" y="106" textAnchor="middle" fontSize="12" fill={MUTED} fontWeight="600">v ＝ 0</text>
        {/* Distance brace */}
        <line x1="87" y1="54" x2="315" y2="54" stroke={GREEN} strokeWidth="1.6" markerEnd="url(#pd-arr-green)" />
        <line x1="87" y1="48" x2="87" y2="62" stroke={GREEN} strokeWidth="1.4" />
        <text x="201" y="45" textAnchor="middle" fontSize="12" fill={GREEN} fontWeight="600">位移 x ＝ v₀² / (2μg)</text>
        <text x="201" y="152" textAnchor="middle" fontSize="11.5" fill={INK}>动能定理：−μmgx ＝ 0 − ½mv₀²　｜　Q ＝ f·x相对</text>
      </svg>
    ),
  },
  'sphy-momentum': {
    title: '一维碰撞前后动量守恒',
    caption: '列式前先规定正方向，反弹速度必带负号；完全非弹性碰撞碰后共速、动能损失最大。',
    render: () => (
      <svg viewBox="0 0 420 170" className="phy-svg" role="img" aria-label="碰撞前后动量守恒示意图">
        <ArrowDefs />
        <text x="30" y="28" fontSize="12" fill={MUTED} fontWeight="600">碰前（规定向右为正 →）</text>
        <line x1="30" y1="74" x2="390" y2="74" stroke={GRID} strokeWidth="2" />
        <circle cx="110" cy="54" r="18" fill={PURPLE_SOFT} stroke={PURPLE} strokeWidth="2" />
        <text x="110" y="59" textAnchor="middle" fontSize="12" fill={PURPLE} fontWeight="700">m₁</text>
        <line x1="130" y1="54" x2="178" y2="54" stroke={PURPLE} strokeWidth="2.2" markerEnd="url(#pd-arr-purple)" />
        <text x="148" y="46" fontSize="11.5" fill={PURPLE} fontWeight="600">v₁</text>
        <circle cx="268" cy="54" r="18" fill={BLUE_SOFT} stroke={BLUE} strokeWidth="2" />
        <text x="268" y="59" textAnchor="middle" fontSize="12" fill={BLUE} fontWeight="700">m₂</text>
        <text x="296" y="59" fontSize="11.5" fill={MUTED}>v₂＝0</text>
        <text x="30" y="106" fontSize="12" fill={MUTED} fontWeight="600">碰后（完全非弹性 · 共速）</text>
        <line x1="30" y1="150" x2="390" y2="150" stroke={GRID} strokeWidth="2" />
        <circle cx="204" cy="130" r="18" fill={PURPLE_SOFT} stroke={PURPLE} strokeWidth="2" />
        <text x="204" y="135" textAnchor="middle" fontSize="12" fill={PURPLE} fontWeight="700">m₁</text>
        <circle cx="240" cy="130" r="18" fill={BLUE_SOFT} stroke={BLUE} strokeWidth="2" />
        <text x="240" y="135" textAnchor="middle" fontSize="12" fill={BLUE} fontWeight="700">m₂</text>
        <line x1="262" y1="130" x2="314" y2="130" stroke={GREEN} strokeWidth="2.2" markerEnd="url(#pd-arr-green)" />
        <text x="274" y="122" fontSize="11.5" fill={GREEN} fontWeight="600">v共</text>
        <text x="36" y="135" fontSize="11.5" fill={INK}>m₁v₁ ＝ (m₁＋m₂)v共</text>
      </svg>
    ),
  },
  'sphy-field': {
    title: '匀强电场、等势面与电荷偏转',
    caption: '沿电场线方向电势一定降低；垂直射入匀强电场的带电粒子做类平抛运动。',
    render: () => (
      <svg viewBox="0 0 420 175" className="phy-svg" role="img" aria-label="匀强电场平行板与粒子偏转图">
        <ArrowDefs />
        {/* Top positive plate */}
        <rect x="64" y="22" width="212" height="10" rx="3" fill={CORAL_SOFT} stroke={CORAL} strokeWidth="1.6" />
        <text x="170" y="16" textAnchor="middle" fontSize="11.5" fill={CORAL} fontWeight="600">＋ ＋ ＋ ＋ ＋ ＋　高电势</text>
        {/* Bottom negative plate */}
        <rect x="64" y="138" width="212" height="10" rx="3" fill={BLUE_SOFT} stroke={BLUE} strokeWidth="1.6" />
        <text x="170" y="164" textAnchor="middle" fontSize="11.5" fill={BLUE} fontWeight="600">− − − − − −　低电势</text>
        {/* E-field lines */}
        {[96, 138, 180, 222, 260].map((x) => (
          <line key={x} x1={x} y1="36" x2={x} y2="132" stroke={PURPLE_SOFT} strokeWidth="1.8" markerEnd="url(#pd-arr-purple)" />
        ))}
        {/* Equipotential dashed line */}
        <line x1="68" y1="84" x2="272" y2="84" stroke={GREEN} strokeWidth="1.2" strokeDasharray="4 4" />
        {/* Particle trajectory */}
        <path d="M 38 64 L 64 64 Q 170 64 276 116" fill="none" stroke={CORAL} strokeWidth="2.4" />
        <circle cx="48" cy="64" r="6" fill={CORAL} />
        <text x="48" y="68" textAnchor="middle" fontSize="10" fill="#fff" fontWeight="700">＋</text>
        {/* Distance d */}
        <text x="292" y="88" fontSize="11.5" fill={INK} fontWeight="600">E ＝ U / d</text>
        <text x="292" y="108" fontSize="11" fill={MUTED}>接电源：U 不变</text>
        <text x="292" y="124" fontSize="11" fill={MUTED}>断电源：Q 不变</text>
        <text x="292" y="68" fontSize="11" fill={GREEN}>等势面 ⊥ 电场线</text>
      </svg>
    ),
  },
  'sphy-circuit': {
    title: '电源 U–I 图像与闭合电路',
    caption: '纵轴截距为电动势 E，斜率绝对值为内阻 r＝|ΔU/ΔI|；外电阻 R＝r 时输出功率最大。',
    render: () => (
      <svg viewBox="0 0 420 175" className="phy-svg" role="img" aria-label="电源 U-I 图像与内阻示意">
        <ArrowDefs />
        <line x1="56" y1="142" x2="256" y2="142" stroke={INK} strokeWidth="1.8" markerEnd="url(#pd-arr-ink)" />
        <line x1="56" y1="142" x2="56" y2="20" stroke={INK} strokeWidth="1.8" markerEnd="url(#pd-arr-ink)" />
        <text x="262" y="146" fontSize="12.5" fill={INK} fontStyle="italic">I</text>
        <text x="48" y="18" fontSize="12.5" fill={INK} fontStyle="italic">U</text>
        <line x1="56" y1="42" x2="218" y2="142" stroke={PURPLE} strokeWidth="2.5" />
        <circle cx="56" cy="42" r="4" fill={PURPLE} />
        <text x="38" y="46" fontSize="12" fill={PURPLE} fontWeight="700">E</text>
        <text x="206" y="160" fontSize="11.5" fill={MUTED}>I短＝E/r</text>
        <line x1="56" y1="88" x2="130" y2="88" stroke={GREEN} strokeWidth="1.3" strokeDasharray="3 3" />
        <line x1="130" y1="88" x2="130" y2="142" stroke={GREEN} strokeWidth="1.3" strokeDasharray="3 3" />
        <text x="136" y="84" fontSize="11" fill={GREEN} fontWeight="600">|k| ＝ r ＝ ΔU/ΔI</text>
        {/* Summary box */}
        <rect x="278" y="34" width="126" height="94" rx="10" fill="#fffdf8" stroke="#e4ddcf" />
        <text x="290" y="56" fontSize="11.5" fill={INK} fontWeight="600">闭合电路核心</text>
        <text x="290" y="76" fontSize="11" fill={PURPLE}>I ＝ E / (R＋r)</text>
        <text x="290" y="96" fontSize="11" fill={BLUE}>U ＝ E − Ir</text>
        <text x="290" y="116" fontSize="11" fill={CORAL}>Pmax ＝ E² / (4r)</text>
      </svg>
    ),
  },
  'sphy-em': {
    title: '洛伦兹力偏转圆轨道（找圆心）',
    caption: '带电粒子垂直进入匀强磁场做匀速圆周运动；洛伦兹力永不做功，周期 T 与速率无关。',
    render: () => (
      <svg viewBox="0 0 420 175" className="phy-svg" role="img" aria-label="带电粒子磁场偏转圆轨迹">
        <ArrowDefs />
        <rect x="116" y="18" width="166" height="138" rx="10" fill={BLUE_SOFT} opacity="0.45" stroke={BLUE} strokeDasharray="4 3" />
        {/* Field crosses (B inward) */}
        {[142, 182, 222, 260].map((x) =>
          [42, 82, 122].map((y) => (
            <text key={`${x}-${y}`} x={x} y={y} fontSize="13" fill="#9fb9d1" textAnchor="middle">×</text>
          )),
        )}
        {/* Circle center O at (116, 134), radius 76 */}
        <circle cx="116" cy="134" r="3.5" fill={PURPLE} />
        <text x="100" y="142" fontSize="12" fill={PURPLE} fontWeight="700">O</text>
        {/* Arc inside magnetic field */}
        <path d="M 116 58 A 76 76 0 0 1 192 134" fill="none" stroke={CORAL} strokeWidth="2.6" />
        {/* Incoming velocity */}
        <line x1="60" y1="58" x2="112" y2="58" stroke={CORAL} strokeWidth="2.2" markerEnd="url(#pd-arr-coral)" />
        <text x="72" y="48" fontSize="11.5" fill={CORAL} fontWeight="600">v</text>
        {/* Radius lines */}
        <line x1="116" y1="134" x2="116" y2="58" stroke={PURPLE} strokeWidth="1.4" strokeDasharray="3 3" />
        <line x1="116" y1="134" x2="192" y2="134" stroke={PURPLE} strokeWidth="1.4" strokeDasharray="3 3" />
        <text x="150" y="100" fontSize="11.5" fill={PURPLE} fontWeight="600">R</text>
        {/* Formulas */}
        <rect x="296" y="34" width="112" height="96" rx="10" fill="#fffdf8" stroke="#e4ddcf" />
        <text x="306" y="56" fontSize="11.5" fill={INK} fontWeight="600">磁偏转两公式</text>
        <text x="306" y="78" fontSize="11.5" fill={PURPLE}>R ＝ mv / (qB)</text>
        <text x="306" y="98" fontSize="11.5" fill={BLUE}>T ＝ 2πm / (qB)</text>
        <text x="306" y="118" fontSize="10.5" fill={GREEN}>t ＝ (θ/2π)·T</text>
      </svg>
    ),
  },
  'sphy-exp': {
    title: '伏安法测电阻：内接 vs 外接',
    caption: '记忆口诀：大电阻用内接（测值偏大），小电阻用外接（测值偏小）。',
    render: () => (
      <svg viewBox="0 0 420 170" className="phy-svg" role="img" aria-label="伏安法内接法与外接法对比">
        {/* Left: 内接法 */}
        <g transform="translate(18 14)">
          <rect x="0" y="0" width="182" height="142" rx="12" fill="#fffdf8" stroke="#e4ddcf" />
          <text x="91" y="24" textAnchor="middle" fontSize="12" fill={PURPLE} fontWeight="700">内接法（大内偏大）</text>
          <line x1="26" y1="84" x2="54" y2="84" stroke={INK} strokeWidth="1.6" />
          <circle cx="66" cy="84" r="12" fill={BLUE_SOFT} stroke={BLUE} strokeWidth="1.6" />
          <text x="66" y="88" textAnchor="middle" fontSize="11" fill={BLUE} fontWeight="700">A</text>
          <line x1="78" y1="84" x2="96" y2="84" stroke={INK} strokeWidth="1.6" />
          <rect x="96" y="74" width="40" height="20" rx="3" fill={PURPLE_SOFT} stroke={PURPLE} strokeWidth="1.6" />
          <text x="116" y="88" textAnchor="middle" fontSize="10.5" fill={PURPLE} fontWeight="600">Rx</text>
          <line x1="136" y1="84" x2="158" y2="84" stroke={INK} strokeWidth="1.6" />
          {/* Voltmeter across A + Rx */}
          <path d="M 40 84 L 40 48 L 146 48 L 146 84" fill="none" stroke={INK} strokeWidth="1.3" />
          <circle cx="93" cy="48" r="11" fill={CORAL_SOFT} stroke={CORAL} strokeWidth="1.6" />
          <text x="93" y="52" textAnchor="middle" fontSize="11" fill={CORAL} fontWeight="700">V</text>
          <text x="91" y="122" textAnchor="middle" fontSize="10.5" fill={MUTED}>含电流表分压 · R测 ＞ R真</text>
        </g>
        {/* Right: 外接法 */}
        <g transform="translate(220 14)">
          <rect x="0" y="0" width="182" height="142" rx="12" fill="#fffdf8" stroke="#e4ddcf" />
          <text x="91" y="24" textAnchor="middle" fontSize="12" fill={GREEN} fontWeight="700">外接法（小外偏小）</text>
          <line x1="22" y1="84" x2="40" y2="84" stroke={INK} strokeWidth="1.6" />
          <circle cx="52" cy="84" r="12" fill={BLUE_SOFT} stroke={BLUE} strokeWidth="1.6" />
          <text x="52" y="88" textAnchor="middle" fontSize="11" fill={BLUE} fontWeight="700">A</text>
          <line x1="64" y1="84" x2="92" y2="84" stroke={INK} strokeWidth="1.6" />
          <rect x="92" y="74" width="40" height="20" rx="3" fill={GREEN_SOFT} stroke={GREEN} strokeWidth="1.6" />
          <text x="112" y="88" textAnchor="middle" fontSize="10.5" fill={GREEN} fontWeight="600">Rx</text>
          <line x1="132" y1="84" x2="160" y2="84" stroke={INK} strokeWidth="1.6" />
          {/* Voltmeter across Rx only */}
          <path d="M 80 84 L 80 48 L 144 48 L 144 84" fill="none" stroke={INK} strokeWidth="1.3" />
          <circle cx="112" cy="48" r="11" fill={CORAL_SOFT} stroke={CORAL} strokeWidth="1.6" />
          <text x="112" y="52" textAnchor="middle" fontSize="11" fill={CORAL} fontWeight="700">V</text>
          <text x="91" y="122" textAnchor="middle" fontSize="10.5" fill={MUTED}>含电压表分流 · R测 ＜ R真</text>
        </g>
      </svg>
    ),
  },
}

export default function PhysicsDiagram({ kpId }: { kpId: string }) {
  const spec = DIAGRAMS[kpId]
  if (!spec) return null
  return (
    <figure className="card phy-diagram-card">
      <div className="knowledge-head">
        <span className="knowledge-icon purple"><Compass size={18} /></span>
        <div>
          <h3>图解模型 · {spec.title}</h3>
        </div>
      </div>
      <div className="phy-diagram-stage">{spec.render()}</div>
      <figcaption className="phy-diagram-caption">{spec.caption}</figcaption>
    </figure>
  )
}
