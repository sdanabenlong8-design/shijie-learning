import type { KpBundle, KnowledgePoint, PracticeQuestion, QuestionDraft, Stage, SubjectId } from '../types'
import { SENIOR_MATH_BUNDLES } from './senior-math'
import { SENIOR_CHINESE_BUNDLES } from './senior-chinese'
import { SENIOR_ENGLISH_BUNDLES } from './senior-english'
import { SENIOR_PHYSICS_MECH_BUNDLES } from './senior-physics'
import { SENIOR_PHYSICS_EM_BUNDLES } from './senior-physics-em'
import { SENIOR_CHEMISTRY_BUNDLES } from './senior-chemistry'
import { SENIOR_BIOLOGY_BUNDLES } from './senior-biology'
import { SENIOR_EXTRA_BANK } from './senior-extra'
import { SUBJECT_ORDER, modulesOfStage } from './subjects'

const withStage = (bundle: KpBundle): KpBundle => ({
  ...bundle,
  kp: { ...bundle.kp, stage: 'senior' },
})

export const BUNDLES: KpBundle[] = [
  ...SENIOR_MATH_BUNDLES,
  ...SENIOR_CHINESE_BUNDLES,
  ...SENIOR_ENGLISH_BUNDLES,
  ...SENIOR_PHYSICS_MECH_BUNDLES,
  ...SENIOR_PHYSICS_EM_BUNDLES,
  ...SENIOR_CHEMISTRY_BUNDLES,
  ...SENIOR_BIOLOGY_BUNDLES,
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

export function stageOfKp(_kpId: string): Stage {
  return 'senior'
}

export function getKp(kpId: string): KnowledgePoint {
  return KP_MAP[kpId] ?? KNOWLEDGE_POINTS[0]
}

export function getKpsBySubject(subject: SubjectId, _stage?: Stage): KnowledgePoint[] {
  return KNOWLEDGE_POINTS.filter((kp) => kp.subject === subject)
}

export function getKpsByModule(subject: SubjectId, module: string, _stage?: Stage): KnowledgePoint[] {
  return getKpsBySubject(subject).filter((kp) => kp.module === module)
}

export function getModules(subject: SubjectId, _stage: Stage = 'senior'): string[] {
  return modulesOfStage(subject, 'senior')
}

export function getSubjectKpsInOrder(subject: SubjectId, _stage?: Stage): KnowledgePoint[] {
  const list = getKpsBySubject(subject)
  const order = getModules(subject, 'senior')
  return [...list].sort((a, b) => order.indexOf(a.module) - order.indexOf(b.module))
}

export function getKpLabel(kpId: string): string {
  const kp = KP_MAP[kpId]
  if (!kp) return '综合考点'
  return `${kp.module} · ${kp.name}`
}

export function getAllKpsInOrder(_stage: Stage = 'senior'): KnowledgePoint[] {
  return SUBJECT_ORDER.flatMap((subject) => getSubjectKpsInOrder(subject))
}

export function getStageKpCount(_stage: Stage = 'senior'): number {
  return KNOWLEDGE_POINTS.length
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
