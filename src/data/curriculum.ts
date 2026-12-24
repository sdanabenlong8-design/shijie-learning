import type { KpBundle, KnowledgePoint, PracticeQuestion, QuestionDraft, Stage, SubjectId } from '../types'
import { MATH_BUNDLES } from './math'
import { CHINESE_BUNDLES } from './chinese'
import { ENGLISH_BUNDLES } from './english'
import { SENIOR_MATH_BUNDLES } from './senior-math'
import { SENIOR_CHINESE_BUNDLES } from './senior-chinese'
import { SENIOR_ENGLISH_BUNDLES } from './senior-english'
import { SENIOR_EXTRA_BANK } from './senior-extra'
import { SUBJECT_ORDER, modulesOfStage } from './subjects'

const withStage = (bundle: KpBundle): KpBundle => ({
  ...bundle,
  kp: { ...bundle.kp, stage: bundle.kp.stage ?? 'primary' },
})

export const BUNDLES: KpBundle[] = [
  ...MATH_BUNDLES,
  ...CHINESE_BUNDLES,
  ...ENGLISH_BUNDLES,
  ...SENIOR_MATH_BUNDLES,
  ...SENIOR_CHINESE_BUNDLES,
  ...SENIOR_ENGLISH_BUNDLES,
].map(withStage)

export const KNOWLEDGE_POINTS: KnowledgePoint[] = BUNDLES.map((bundle) => bundle.kp)

export const KP_MAP: Record<string, KnowledgePoint> = Object.fromEntries(
  KNOWLEDGE_POINTS.map((kp) => [kp.id, kp]),
)

export const BANK_MAP: Record<string, PracticeQuestion[]> = Object.fromEntries(
  BUNDLES.map((bundle) => [
    bundle.kp.id,
    [...bundle.bank, ...(SENIOR_EXTRA_BANK[bundle.kp.id] ?? [])].map((draft, index) => ({
      ...draft,
      id: `bank-${bundle.kp.id}-${index + 1}`,
      kpId: bundle.kp.id,
      subject: bundle.kp.subject,
      source: 'bank' as const,
    })),
  ]),
)

export function stageOfKp(kpId: string): Stage {
  return KP_MAP[kpId]?.stage ?? 'primary'
}

export function getKp(kpId: string): KnowledgePoint {
  return KP_MAP[kpId] ?? KNOWLEDGE_POINTS[0]
}

export function getKpsBySubject(subject: SubjectId, stage?: Stage): KnowledgePoint[] {
  return KNOWLEDGE_POINTS.filter(
    (kp) => kp.subject === subject && (!stage || (kp.stage ?? 'primary') === stage),
  )
}

export function getKpsByModule(subject: SubjectId, module: string, stage?: Stage): KnowledgePoint[] {
  return getKpsBySubject(subject, stage).filter((kp) => kp.module === module)
}

export function getModules(subject: SubjectId, stage: Stage = 'primary'): string[] {
  return modulesOfStage(subject, stage)
}

export function getSubjectKpsInOrder(subject: SubjectId, stage?: Stage): KnowledgePoint[] {
  const list = getKpsBySubject(subject, stage)
  const effectiveStage: Stage = stage ?? list[0]?.stage ?? 'primary'
  const order = getModules(subject, effectiveStage)
  return [...list].sort((a, b) => order.indexOf(a.module) - order.indexOf(b.module))
}

export function getKpLabel(kpId: string): string {
  const kp = KP_MAP[kpId]
  if (!kp) return '综合考点'
  return `${kp.module} · ${kp.name}`
}

export function getAllKpsInOrder(stage: Stage = 'primary'): KnowledgePoint[] {
  return SUBJECT_ORDER.flatMap((subject) => getSubjectKpsInOrder(subject, stage))
}

export function getStageKpCount(stage: Stage): number {
  return KNOWLEDGE_POINTS.filter((kp) => (kp.stage ?? 'primary') === stage).length
}

export function draftToQuestion(
  draft: QuestionDraft,
  kpId: string,
  subject: SubjectId,
  suffix = '',
): PracticeQuestion {
  return {
    ...draft,
    id: `q-${kpId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}${suffix}`,
    kpId,
    subject,
    source: 'bank',
  }
}
