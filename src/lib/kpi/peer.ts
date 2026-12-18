import type {
  KpiGrade,
  KpiPeerConfig,
  KpiPeerRelationshipType,
} from '../../types/kpi.ts';
import { inferDepartmentFromPosition } from '../leave/helpers.ts';

export interface PeerQuestionDefinition {
  id: 'peer_1' | 'peer_2' | 'peer_3' | 'peer_4';
  code: string;
  title: string;
  description: string;
}

export const PEER_EVALUATION_QUESTIONS: PeerQuestionDefinition[] = [
  {
    id: 'peer_1',
    code: 'P1',
    title: 'การสื่อสารและการประสานงาน',
    description: 'สื่อสารชัดเจน รับฟังความคิดเห็น และประสานงานกับเพื่อนร่วมงานได้อย่างราบรื่น',
  },
  {
    id: 'peer_2',
    code: 'P2',
    title: 'การทำงานเป็นทีมและน้ำใจต่อส่วนรวม',
    description: 'ให้ความร่วมมือ ช่วยเหลือภารกิจของโรงเรียน และช่วยดูแลงาน/นักเรียนร่วมกันเมื่อจำเป็น',
  },
  {
    id: 'peer_3',
    code: 'P3',
    title: 'ความรับผิดชอบและตรงต่อเวลาต่องานร่วม',
    description: 'ส่งต่อข้อมูล เอกสาร หรือเวรที่เกี่ยวข้องกับผู้อื่นได้ทันเวลา ไม่สร้างภาระตกค้าง',
  },
  {
    id: 'peer_4',
    code: 'P4',
    title: 'บรรยากาศการทำงานและจรรยาบรรณ',
    description: 'สุภาพ ให้เกียรติเพื่อนร่วมงาน สร้างพลังบวก และร่วมแก้ปัญหาอย่างสร้างสรรค์',
  },
];

export const DEFAULT_PEER_CONFIG: KpiPeerConfig = {
  peers_per_subject: 3,
  strategy: 'balanced_mix',
  same_dept_count: 2,
  cross_dept_count: 1,
  prevent_mutual_pair: true,
  avoid_previous_cycle: true,
  exclude_executives_as_peers: true,
  attendance_item_weight: 0.6,
};

export const ATTENDANCE_LINKED_KPI_ITEM_IDS = new Set(['kpi_5_1', 'staff_kpi_4']);

export function isAttendanceLinkedKpiItem(itemId: string): boolean {
  return ATTENDANCE_LINKED_KPI_ITEM_IDS.has(itemId);
}

/**
 * Blend attendance score (0-5) and manual evaluator item score (1-5) for kpi_5_1 / staff_kpi_4.
 */
export function blendAttendanceWithEvaluatorScore(params: {
  attendanceScale5: number;
  evaluatorItemScore: number;
  attendanceWeight?: number; // default 0.6
}): number {
  const { attendanceScale5, evaluatorItemScore, attendanceWeight = 0.6 } = params;
  const w = Math.max(0, Math.min(1, attendanceWeight));
  const blended = attendanceScale5 * w + evaluatorItemScore * (1 - w);
  return Number(Math.max(1, Math.min(5, blended)).toFixed(2));
}

export function computePeerReviewTotalScore(scores: Record<string, number>): number {
  const values = PEER_EVALUATION_QUESTIONS.map((q) => Number(scores[q.id] || 0)).filter(
    (v) => v >= 1 && v <= 5
  );
  if (values.length === 0) return 0;
  const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Number(((avg / 5) * 100).toFixed(2));
}

export function computeGradeFromScore(score: number): KpiGrade {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B+';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}

export function blendSupervisorAndPeerScore(params: {
  supervisorScore: number;
  peerScore: number | null;
  peerCount: number;
  minPeerReviews: number;
  supervisorWeight: number;
  peerWeight: number;
  peerEnabled: boolean;
}): {
  finalScore: number;
  finalGrade: KpiGrade;
  usedPeer: boolean;
} {
  const {
    supervisorScore,
    peerScore,
    peerCount,
    minPeerReviews,
    supervisorWeight,
    peerWeight,
    peerEnabled,
  } = params;

  const canUsePeer =
    peerEnabled &&
    peerScore !== null &&
    Number.isFinite(peerScore) &&
    peerCount >= Math.max(1, minPeerReviews) &&
    peerWeight > 0;

  if (!canUsePeer) {
    const finalScore = Number(supervisorScore.toFixed(2));
    return {
      finalScore,
      finalGrade: computeGradeFromScore(finalScore),
      usedPeer: false,
    };
  }

  const totalW = supervisorWeight + peerWeight;
  const sw = totalW > 0 ? supervisorWeight / totalW : 0.85;
  const pw = totalW > 0 ? peerWeight / totalW : 0.15;
  const finalScore = Number((supervisorScore * sw + (peerScore as number) * pw).toFixed(2));

  return {
    finalScore,
    finalGrade: computeGradeFromScore(finalScore),
    usedPeer: true,
  };
}

export interface PeerSubjectCandidate {
  evaluationId: string;
  personnelId: string;
  name_th: string;
  position_th: string;
  category: string;
  department?: string;
}

export interface PeerReviewerCandidate {
  personnelId: string;
  name_th: string;
  position_th: string;
  category: string;
  department?: string;
}

export interface GeneratedPeerPair {
  evaluationId: string;
  subjectPersonnelId: string;
  subjectName: string;
  subjectDepartment: string;
  reviewerPersonnelId: string;
  reviewerName: string;
  reviewerDepartment: string;
  relationshipType: KpiPeerRelationshipType;
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates balanced, configurable random peer evaluation pairs for a KPI cycle.
 */
export function generateRandomPeerAssignments(params: {
  subjects: PeerSubjectCandidate[];
  pool: PeerReviewerCandidate[];
  config: KpiPeerConfig;
  previousCyclePairs?: Set<string>; // `${subjectId}::${reviewerId}`
  existingPairs?: Array<{
    evaluationId: string;
    subjectPersonnelId: string;
    reviewerPersonnelId: string;
    status: 'pending' | 'submitted';
  }>;
  rng?: () => number;
}): {
  pairs: GeneratedPeerPair[];
  workloadByReviewer: Record<string, number>;
  warnings: string[];
} {
  const {
    subjects,
    pool,
    config,
    previousCyclePairs = new Set<string>(),
    existingPairs = [],
    rng = Math.random,
  } = params;

  const warnings: string[] = [];
  const normalizedPool = pool
    .filter((p) => {
      if (!config.exclude_executives_as_peers) return true;
      return (p.category || '').toLowerCase() !== 'executive';
    })
    .map((p) => ({
      ...p,
      department: p.department || inferDepartmentFromPosition(p.position_th, p.category),
    }));

  const normalizedSubjects = subjects.map((s) => ({
    ...s,
    department: s.department || inferDepartmentFromPosition(s.position_th, s.category),
  }));

  const targetCount = Math.max(1, Math.min(6, Number(config.peers_per_subject || 3)));

  // Track workload & mutual direction edges
  const workloadByReviewer: Record<string, number> = {};
  for (const p of normalizedPool) {
    workloadByReviewer[p.personnelId] = 0;
  }

  // Keep locked submitted pairs if provided
  const chosenBySubject = new Map<string, Set<string>>();
  const directedEdges = new Set<string>(); // `${reviewerId}->${subjectId}`

  for (const ex of existingPairs) {
    if (ex.status === 'submitted') {
      const set = chosenBySubject.get(ex.subjectPersonnelId) || new Set<string>();
      set.add(ex.reviewerPersonnelId);
      chosenBySubject.set(ex.subjectPersonnelId, set);
      directedEdges.add(`${ex.reviewerPersonnelId}->${ex.subjectPersonnelId}`);
      workloadByReviewer[ex.reviewerPersonnelId] =
        (workloadByReviewer[ex.reviewerPersonnelId] || 0) + 1;
    }
  }

  const generated: GeneratedPeerPair[] = [];

  // Process subjects with fewest same-dept peers first for better feasibility
  const orderedSubjects = shuffleWithRng(normalizedSubjects, rng).sort((a, b) => {
    const aSame = normalizedPool.filter(
      (p) => p.personnelId !== a.personnelId && p.department === a.department
    ).length;
    const bSame = normalizedPool.filter(
      (p) => p.personnelId !== b.personnelId && p.department === b.department
    ).length;
    return aSame - bSame;
  });

  const pickReviewers = (
    subject: (typeof normalizedSubjects)[number],
    candidates: (typeof normalizedPool)[number][],
    needed: number,
    relType: KpiPeerRelationshipType
  ) => {
    if (needed <= 0) return;
    const already = chosenBySubject.get(subject.personnelId) || new Set<string>();

    // Score candidates: lower workload first, non-mutual first, not-previous-cycle first, random tiebreak
    const ranked = shuffleWithRng(candidates, rng)
      .filter((c) => c.personnelId !== subject.personnelId && !already.has(c.personnelId))
      .map((c) => {
        const isMutual =
          config.prevent_mutual_pair &&
          directedEdges.has(`${subject.personnelId}->${c.personnelId}`);
        const wasPrevious =
          config.avoid_previous_cycle &&
          previousCyclePairs.has(`${subject.personnelId}::${c.personnelId}`);
        const load = workloadByReviewer[c.personnelId] || 0;
        return {
          candidate: c,
          penalty:
            (isMutual ? 1000 : 0) +
            (wasPrevious ? 100 : 0) +
            load * 10,
        };
      })
      .sort((a, b) => a.penalty - b.penalty);

    for (let i = 0; i < Math.min(needed, ranked.length); i++) {
      const chosen = ranked[i].candidate;
      already.add(chosen.personnelId);
      chosenBySubject.set(subject.personnelId, already);
      directedEdges.add(`${chosen.personnelId}->${subject.personnelId}`);
      workloadByReviewer[chosen.personnelId] =
        (workloadByReviewer[chosen.personnelId] || 0) + 1;

      generated.push({
        evaluationId: subject.evaluationId,
        subjectPersonnelId: subject.personnelId,
        subjectName: subject.name_th,
        subjectDepartment: subject.department,
        reviewerPersonnelId: chosen.personnelId,
        reviewerName: chosen.name_th,
        reviewerDepartment: chosen.department,
        relationshipType: relType,
      });
    }
  };

  for (const subject of orderedSubjects) {
    const existingCount = (chosenBySubject.get(subject.personnelId) || new Set()).size;
    let remaining = Math.max(0, targetCount - existingCount);
    if (remaining === 0) continue;

    const sameDeptPool = normalizedPool.filter(
      (p) => p.department === subject.department
    );
    const crossDeptPool = normalizedPool.filter(
      (p) => p.department !== subject.department
    );

    if (config.strategy === 'same_department_only') {
      pickReviewers(subject, sameDeptPool, remaining, 'same_department');
    } else if (config.strategy === 'cross_department_only') {
      pickReviewers(subject, crossDeptPool, remaining, 'cross_department');
    } else if (config.strategy === 'balanced_mix') {
      const wantSame = Math.min(remaining, Math.max(0, Number(config.same_dept_count || 0)));
      const beforeSame = (chosenBySubject.get(subject.personnelId) || new Set()).size;
      pickReviewers(subject, sameDeptPool, wantSame, 'same_department');
      const afterSame = (chosenBySubject.get(subject.personnelId) || new Set()).size;
      remaining = Math.max(0, targetCount - afterSame);

      const wantCross = Math.min(remaining, Math.max(0, Number(config.cross_dept_count || 0)));
      pickReviewers(subject, crossDeptPool, wantCross, 'cross_department');
      const afterCross = (chosenBySubject.get(subject.personnelId) || new Set()).size;
      remaining = Math.max(0, targetCount - afterCross);

      // Top up from entire pool if department had fewer staff than requested
      if (remaining > 0) {
        pickReviewers(
          subject,
          normalizedPool,
          remaining,
          afterSame - beforeSame < wantSame ? 'cross_department' : 'random'
        );
      }
    } else {
      pickReviewers(subject, normalizedPool, remaining, 'random');
    }

    const finalCount = (chosenBySubject.get(subject.personnelId) || new Set()).size;
    if (finalCount < targetCount) {
      warnings.push(
        `${subject.name_th}: จับคู่ได้ ${finalCount}/${targetCount} คน (จำนวนบุคลากรในเงื่อนไขไม่เพียงพอ)`
      );
    }
  }

  return {
    pairs: generated,
    workloadByReviewer,
    warnings,
  };
}
