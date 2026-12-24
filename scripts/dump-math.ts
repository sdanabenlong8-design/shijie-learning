import { generateQuestions } from '../src/lib/generator'
import { KNOWLEDGE_POINTS } from '../src/data/curriculum'

const kpFilter = process.argv[2]
for (const kp of KNOWLEDGE_POINTS) {
  if (kp.subject !== 'math') continue
  if (kpFilter && kp.id !== kpFilter) continue
  console.log(`\n===== ${kp.id} ${kp.name} =====`)
  const list = generateQuestions(kp.id, 12)
  list.forEach((q, i) => {
    console.log(`[${i + 1}] ${q.stem}`)
    console.log(`    答案: ${q.answer}${q.accepted?.length ? ' | accepted: ' + q.accepted.join(' , ') : ''}${q.unit ? ' | 单位: ' + q.unit : ''}`)
    console.log(`    步骤: ${q.steps.map((s) => `${s.title}→${s.content}`).join(' || ')}`)
  })
}
