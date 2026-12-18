'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  Plus,
  Save,
  Settings2,
  Shuffle,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type {
  KpiCycle,
  KpiEvaluation,
  KpiPeerAssignment,
  KpiPeerConfig,
  KpiPeerRelationshipType,
  KpiPeerStrategy,
} from '@/types/kpi';
import {
  DEFAULT_PEER_CONFIG,
  type GeneratedPeerPair,
} from '@/lib/kpi/peer';
import {
  addManualPeerAssignment,
  applyPeerAssignments,
  getCyclePeerOverview,
  getMyPeerTasks,
  previewRandomPeerAssignments,
  removePeerAssignment,
  updateCyclePeerConfig,
} from '@/app/admin/kpi/actions';

interface PeerManagementPanelProps {
  cycle: KpiCycle | undefined;
  evaluations: KpiEvaluation[];
  staffCandidates: Array<{
    id: string;
    name_th: string;
    position_th: string;
    category?: string;
  }>;
  canViewAll: boolean;
  onUpdated?: () => void;
}

const STRATEGY_LABELS: Record<KpiPeerStrategy, { label: string; desc: string }> = {
  balanced_mix: {
    label: 'ผสมผสาน (ในแผนก + ข้ามแผนก) — แนะนำ',
    desc: 'จับคู่คนในแผนกเดียวกันผสมกับต่างแผนกที่ประสานงานร่วมกัน',
  },
  same_department_only: {
    label: 'เฉพาะภายในแผนกเดียวกัน',
    desc: 'สุ่มเฉพาะครู/เจ้าหน้าที่ที่สังกัดแผนกเดียวกัน',
  },
  cross_department_only: {
    label: 'สุ่มข้ามแผนกทั้งหมด',
    desc: 'จับคู่เฉพาะต่างแผนกเพื่อลดความเกรงใจกันในทีม',
  },
  all_random: {
    label: 'สุ่มอิสระทั้งโรงเรียน',
    desc: 'สุ่มจากบุคลากรทุกคนแบบกระจายภาระงานเท่าๆ กัน',
  },
};

const REL_LABELS: Record<KpiPeerRelationshipType, string> = {
  same_department: 'แผนกเดียวกัน',
  cross_department: 'ต่างแผนก',
  support_partner: 'สายสนับสนุนร่วมงาน',
  random: 'สุ่มอิสระ',
};

export function PeerManagementPanel({
  cycle,
  evaluations,
  staffCandidates,
  canViewAll,
  onUpdated,
}: PeerManagementPanelProps) {
  const { language } = useLanguage();
  const isTh = language === 'th';
  const [myTasks, setMyTasks] = useState<KpiPeerAssignment[]>([]);
  const [allAssignments, setAllAssignments] = useState<KpiPeerAssignment[]>([]);
  const [schemaReady, setSchemaReady] = useState(true);
  const [loadingTasks, setLoadingTasks] = useState(false);

  // Admin / Config state
  const [showAdminConfig, setShowAdminConfig] = useState(false);
  const [supervisorWeight, setSupervisorWeight] = useState<number>(85);
  const [peerWeight, setPeerWeight] = useState<number>(15);
  const [peerEnabled, setPeerEnabled] = useState<boolean>(true);
  const [minPeerReviews, setMinPeerReviews] = useState<number>(2);
  const [config, setConfig] = useState<KpiPeerConfig>(DEFAULT_PEER_CONFIG);

  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  // Preview state
  const [previewPairs, setPreviewPairs] = useState<GeneratedPeerPair[] | null>(null);
  const [previewWarnings, setPreviewWarnings] = useState<string[]>([]);
  const [previewWorkload, setPreviewWorkload] = useState<Record<string, number>>({});

  // Manual add state
  const [manualEvalId, setManualEvalId] = useState<string>('');
  const [manualReviewerId, setManualReviewerId] = useState<string>('');
  const [isAddingManual, setIsAddingManual] = useState(false);

  useEffect(() => {
    if (!cycle) return;
    setSupervisorWeight(Number(cycle.supervisor_weight ?? 85));
    setPeerWeight(Number(cycle.peer_weight ?? 15));
    setPeerEnabled(cycle.peer_enabled !== false);
    setMinPeerReviews(Number(cycle.min_peer_reviews ?? 2));
    setConfig({
      ...DEFAULT_PEER_CONFIG,
      ...(cycle.peer_config || {}),
    });
    setPreviewPairs(null);
  }, [cycle]);

  const loadPeerData = async () => {
    if (!cycle?.id) return;
    setLoadingTasks(true);
    try {
      const [tasksRes, overviewRes] = await Promise.all([
        getMyPeerTasks(cycle.id),
        canViewAll ? getCyclePeerOverview(cycle.id) : Promise.resolve(null),
      ]);
      if (tasksRes.success) {
        setMyTasks(tasksRes.tasks || []);
        if (tasksRes.schemaReady === false) setSchemaReady(false);
      }
      if (overviewRes && overviewRes.success) {
        setAllAssignments(overviewRes.assignments || []);
        if (overviewRes.schemaReady === false) setSchemaReady(false);
      }
    } finally {
      setLoadingTasks(false);
    }
  };

  useEffect(() => {
    loadPeerData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cycle?.id, canViewAll]);

  const handleSaveConfig = async () => {
    if (!cycle?.id) return;
    setIsSavingConfig(true);
    const res = await updateCyclePeerConfig(cycle.id, {
      supervisor_weight: supervisorWeight,
      peer_weight: peerWeight,
      peer_enabled: peerEnabled,
      min_peer_reviews: minPeerReviews,
      peer_config: config,
    });
    setIsSavingConfig(false);
    if (res.success) {
      toast.success('บันทึกการตั้งค่า Peer Evaluation แล้ว');
      onUpdated?.();
    } else {
      toast.error('บันทึกไม่สำเร็จ', { description: res.error });
    }
  };

  const handlePreviewRandom = async () => {
    if (!cycle?.id) return;
    setIsGenerating(true);
    const res = await previewRandomPeerAssignments(cycle.id, config);
    setIsGenerating(false);
    if (res.success && res.pairs) {
      setPreviewPairs(res.pairs);
      setPreviewWarnings(res.warnings || []);
      setPreviewWorkload(res.workloadByReviewer || {});
      toast.success(`สุ่มจับคู่ตัวอย่าง ${res.pairs.length} คู่เรียบร้อย`, {
        description: 'ตรวจสอบรายชื่อด้านล่างแล้วกด "ยืนยันบันทึกคู่ประเมิน" ได้เลย',
      });
    } else {
      toast.error('สุ่มจับคู่ไม่สำเร็จ', { description: res.error });
    }
  };

  const handleApplyPairs = async () => {
    if (!cycle?.id || !previewPairs) return;
    setIsApplying(true);
    const res = await applyPeerAssignments(cycle.id, previewPairs, {
      replacePendingOnly: true,
    });
    setIsApplying(false);
    if (res.success) {
      toast.success(`บันทึกคู่ประเมิน Peer จำนวน ${res.insertedCount} คู่เรียบร้อยแล้ว!`);
      setPreviewPairs(null);
      await loadPeerData();
      onUpdated?.();
    } else {
      toast.error('บันทึกคู่ประเมินไม่สำเร็จ', { description: res.error });
    }
  };

  const handleManualAdd = async () => {
    if (!cycle?.id || !manualEvalId || !manualReviewerId) return;
    const ev = evaluations.find((e) => e.id === manualEvalId);
    if (!ev) return;

    setIsAddingManual(true);
    const res = await addManualPeerAssignment({
      cycleId: cycle.id,
      evaluationId: ev.id,
      subjectPersonnelId: ev.personnel_id,
      reviewerPersonnelId: manualReviewerId,
    });
    setIsAddingManual(false);

    if (res.success) {
      toast.success('เพิ่มผู้ประเมิน Peer เรียบร้อย');
      setManualReviewerId('');
      await loadPeerData();
    } else {
      toast.error('เพิ่มไม่สำเร็จ', { description: res.error });
    }
  };

  const handleRemoveAssignment = async (id: string) => {
    const res = await removePeerAssignment(id);
    if (res.success) {
      toast.success('ลบคู่ประเมินแล้ว');
      await loadPeerData();
    } else {
      toast.error('ลบไม่สำเร็จ', { description: res.error });
    }
  };

  const workloadSummary = useMemo(() => {
    const counts = Object.values(previewWorkload);
    if (counts.length === 0) return null;
    return {
      min: Math.min(...counts),
      max: Math.max(...counts),
      totalReviewers: counts.filter((c) => c > 0).length,
    };
  }, [previewWorkload]);

  const submittedAllCount = allAssignments.filter((a) => a.status === 'submitted').length;

  return (
    <div className="space-y-4">
      {!schemaReady && canViewAll && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>รอติดตั้งตาราง Peer Evaluation ใน Supabase:</strong> กรุณารันไฟล์{' '}
            <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono">
              supabase/migrations/20261128000001_kpi_attendance_and_peer_evaluation.sql
            </code>{' '}
            ใน Supabase SQL Editor เพื่อเปิดใช้งานระบบสุ่มและบันทึกผล Peer
          </div>
        </div>
      )}

      {/* 1. My Peer Tasks (Visible to every staff member) */}
      {(myTasks.length > 0 || loadingTasks) && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {isTh ? 'ประเมินเพื่อนร่วมงานของคุณ' : 'Your Peer Reviews'}
                </h3>
                <p className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-emerald-600" />
                  <span>{isTh ? 'ไม่เปิดเผยชื่อผู้ประเมิน' : 'Anonymous review'}</span>
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200">
              ส่งแล้ว {myTasks.filter((t) => t.status === 'submitted').length} / {myTasks.length} คน
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {myTasks.map((task) => {
              const done = task.status === 'submitted';
              return (
                <div
                  key={task.id}
                  className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                    done
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-slate-50/70 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs text-slate-900 truncate">
                      {task.subject?.name_th || 'บุคลากร'}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {task.subject?.position_th || ''}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
                        {REL_LABELS[task.relationship_type]}
                      </span>
                      {done && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" /> ส่งแล้ว
                        </span>
                      )}
                    </div>
                  </div>
                  <Link
                    href={`/admin/kpi/${task.id}/peer`}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold shrink-0 transition-all ${
                      done
                        ? 'bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                    }`}
                  >
                    {done ? 'ดู/แก้ไข' : 'ประเมินเลย'}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Admin / Executive Peer Randomizer & Configuration Panel */}
      {canViewAll && cycle && (
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAdminConfig((v) => !v)}
            className="w-full px-6 py-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="w-9 h-9 rounded-xl bg-[#7B1C3E]/10 text-[#7B1C3E] flex items-center justify-center shrink-0">
                <Shuffle className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    ตั้งค่า &amp; สุ่มจับคู่ Peer Evaluation (360°)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                    หัวหน้า {supervisorWeight}% / เพื่อน {peerWeight}%
                  </span>
                  {allAssignments.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                      ส่งผล Peer แล้ว {submittedAllCount}/{allAssignments.length} คู่
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  กำหนดจำนวน Peer ต่อคน, กลยุทธ์สุ่มใน/ข้ามแผนก, กฎกันจับคู่ไขว้ และกดสุ่มทั้งโรงเรียนอัตโนมัติ
                </p>
              </div>
            </div>
            {showAdminConfig ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>

          {showAdminConfig && (
            <div className="p-6 pt-2 border-t border-slate-100 space-y-6 text-xs">
              {/* Config Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Weights & Thresholds */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Settings2 className="w-4 h-4 text-[#7B1C3E]" />
                    <span>สัดส่วนคะแนน KPI รอบนี้</span>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={peerEnabled}
                      onChange={(e) => setPeerEnabled(e.target.checked)}
                    />
                    <span>เปิดใช้คะแนน Peer Evaluation รวมในผล KPI</span>
                  </label>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        หัวหน้า/ผ.อ. (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={supervisorWeight}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(100, Number(e.target.value)));
                          setSupervisorWeight(v);
                          setPeerWeight(100 - v);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        เพื่อนร่วมงาน (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={peerWeight}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(100, Number(e.target.value)));
                          setPeerWeight(v);
                          setSupervisorWeight(100 - v);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        ขั้นต่ำ (คน)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={minPeerReviews}
                        onChange={(e) => setMinPeerReviews(Math.max(1, Number(e.target.value)))}
                        className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* Randomizer Strategy */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Shuffle className="w-4 h-4 text-indigo-600" />
                    <span>ตั้งค่าวิธีสุ่มจับคู่ Peer</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        กลยุทธ์การจับคู่
                      </label>
                      <select
                        value={config.strategy}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            strategy: e.target.value as KpiPeerStrategy,
                          }))
                        }
                        className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 font-semibold"
                      >
                        {(Object.keys(STRATEGY_LABELS) as KpiPeerStrategy[]).map((k) => (
                          <option key={k} value={k}>
                            {STRATEGY_LABELS[k].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        จำนวน Peer ต่อ 1 คน
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={config.peers_per_subject}
                        onChange={(e) => {
                          const total = Math.max(1, Math.min(6, Number(e.target.value)));
                          setConfig((prev) => ({
                            ...prev,
                            peers_per_subject: total,
                            same_dept_count: Math.min(prev.same_dept_count, total),
                            cross_dept_count: Math.max(0, total - Math.min(prev.same_dept_count, total)),
                          }));
                        }}
                        className="w-full px-2.5 py-2 rounded-xl bg-white border border-slate-200 font-bold"
                      />
                    </div>
                  </div>

                  {config.strategy === 'balanced_mix' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          ในแผนกเดียวกัน (คน)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={config.peers_per_subject}
                          value={config.same_dept_count}
                          onChange={(e) => {
                            const s = Math.max(0, Math.min(config.peers_per_subject, Number(e.target.value)));
                            setConfig((prev) => ({
                              ...prev,
                              same_dept_count: s,
                              cross_dept_count: Math.max(0, prev.peers_per_subject - s),
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          ข้ามแผนก (คน)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={config.peers_per_subject}
                          value={config.cross_dept_count}
                          onChange={(e) => {
                            const c = Math.max(0, Math.min(config.peers_per_subject, Number(e.target.value)));
                            setConfig((prev) => ({
                              ...prev,
                              cross_dept_count: c,
                              same_dept_count: Math.max(0, prev.peers_per_subject - c),
                            }));
                          }}
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 font-bold"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 pt-1">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.prevent_mutual_pair}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, prevent_mutual_pair: e.target.checked }))
                        }
                      />
                      <span>ห้ามจับคู่ไขว้กัน (A↔B)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.avoid_previous_cycle}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, avoid_previous_cycle: e.target.checked }))
                        }
                      />
                      <span>เลี่ยงคนซ้ำรอบก่อน</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.exclude_executives_as_peers}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            exclude_executives_as_peers: e.target.checked,
                          }))
                        }
                      />
                      <span>ไม่สุ่มผู้บริหารเป็น Peer</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={isSavingConfig}
                  onClick={handleSaveConfig}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {isSavingConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>บันทึกการตั้งค่า</span>
                </button>

                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handlePreviewRandom}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm flex items-center gap-2 disabled:opacity-50"
                >
                  {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shuffle className="w-4 h-4" />}
                  <span>สุ่มจับคู่ Peer อัตโนมัติ (ดูตัวอย่างก่อนบันทึก)</span>
                </button>
              </div>

              {/* Preview Box */}
              {previewPairs && (
                <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-extrabold text-indigo-900 text-sm flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-indigo-600" />
                        <span>ตัวอย่างผลการสุ่ม ({previewPairs.length} คู่)</span>
                      </div>
                      {workloadSummary && (
                        <p className="text-[11px] text-indigo-700 mt-0.5">
                          กระจายภาระงานให้ผู้ประเมิน {workloadSummary.totalReviewers} คน (คนละ {workloadSummary.min}–{workloadSummary.max} รายการ)
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewPairs(null)}
                        className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-bold text-slate-600"
                      >
                        ยกเลิกตัวอย่าง
                      </button>
                      <button
                        type="button"
                        disabled={isApplying}
                        onClick={handleApplyPairs}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5"
                      >
                        {isApplying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>ยืนยันบันทึกคู่ประเมิน (แทนที่รายการที่ยังไม่ส่ง)</span>
                      </button>
                    </div>
                  </div>

                  {previewWarnings.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                      {previewWarnings.slice(0, 4).join(' • ')}
                    </div>
                  )}

                  <div className="max-h-56 overflow-y-auto bg-white rounded-xl border border-indigo-100 divide-y divide-slate-100">
                    {previewPairs.map((pair, idx) => (
                      <div
                        key={`${pair.evaluationId}-${pair.reviewerPersonnelId}-${idx}`}
                        className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div>
                          <span className="font-bold text-slate-900">{pair.subjectName}</span>{' '}
                          <span className="text-slate-400">({pair.subjectDepartment})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500">ผู้ประเมิน:</span>
                          <span className="font-bold text-indigo-700">{pair.reviewerName}</span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {REL_LABELS[pair.relationshipType]}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Manual Add + Active Assignments List */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="font-bold text-slate-800">
                    รายชื่อคู่ประเมิน Peer ที่บันทึกไว้ ({allAssignments.length} คู่)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={manualEvalId}
                      onChange={(e) => setManualEvalId(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]"
                    >
                      <option value="">เลือกผู้ถูกประเมิน...</option>
                      {evaluations.map((ev) => (
                        <option key={ev.id} value={ev.id}>
                          {ev.personnel?.name_th}
                        </option>
                      ))}
                    </select>
                    <select
                      value={manualReviewerId}
                      onChange={(e) => setManualReviewerId(e.target.value)}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px]"
                    >
                      <option value="">เลือกผู้ประเมิน Peer...</option>
                      {staffCandidates.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name_th}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={isAddingManual || !manualEvalId || !manualReviewerId}
                      onClick={handleManualAdd}
                      className="px-3 py-1.5 rounded-xl bg-primary text-white font-bold text-[11px] flex items-center gap-1 disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>เพิ่มคู่</span>
                    </button>
                  </div>
                </div>

                {allAssignments.length > 0 && (
                  <div className="max-h-60 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100">
                    {allAssignments.map((a) => (
                      <div
                        key={a.id}
                        className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div>
                          <span className="font-bold text-slate-900">
                            {a.subject?.name_th || a.subject_personnel_id}
                          </span>
                          <span className="text-slate-400 mx-1.5">← ประเมินโดย</span>
                          <span className="font-bold text-indigo-700">
                            {a.reviewer?.name_th || a.reviewer_personnel_id}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {REL_LABELS[a.relationship_type]}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold ${
                              a.status === 'submitted'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {a.status === 'submitted' ? 'ส่งแล้ว' : 'รอประเมิน'}
                          </span>
                          {a.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAssignment(a.id)}
                              className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg"
                              title="ลบคู่ประเมินนี้"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
