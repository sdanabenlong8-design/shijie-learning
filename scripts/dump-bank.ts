import { BANK_MAP, KNOWLEDGE_POINTS } from '../src/data/curriculum'

for (const kp of KNOWLEDGE_POINTS) {
  if (kp.subject !== 'math') continue
  console.log(`\n===== ${kp.id} ${kp.name} =====`)
  for (const q of BANK_MAP[kp.id]) {
    console.log(`[${q.id}] ${q.type} ${q.stem}`)
    if (q.options) q.options.forEach((o, i) => console.log(`     ${String.fromCharCode(65 + i)}. ${o}`))
    console.log(`    答案: ${q.answer}${q.unit ? ' ' + q.unit : ''} | 难度${q.difficulty} | ${q.errorType}`)
    console.log(`    解析: ${q.explanation}`)
  }
}
