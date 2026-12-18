'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
} from 'lucide-react';
import {
  getPeerReviewAssignmentDetail,
  submitPeerReview,
} from '../../actions';
import {
  computePeerReviewTotalScore,
  PEER_EVALUATION_QUESTIONS,
} from '@/lib/kpi/peer';
import type { KpiCycle, KpiPeerAssignment } from '@/types/kpi';

const RATING_LABELS: Record<number, { label: string; color: string }> = {
  1: { label: 'ควรปรับปรุง', color: 'bg-rose-50 border-rose-200 text-rose-700' },
  2: { label: 'พอใช้', color: 'bg-amber-50 border-amber-200 text-amber-700' },
  3: { label: 'ตามมาตรฐาน', color: 'bg-blue-50 border-blue-200 text-blue-700' },
  4: { label: 'ดีมาก', color: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
  5: { label: 'ดีเด่น', color: 'bg-emerald-50 border-emerald-200 text-emerald-700' },
};

export default function PeerEvaluationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolved = use(params);
  const assignmentId = resolved.id;
  const router = useRouter();

  const [assignment, setAssignment] = useState<KpiPeerAssignment | null>(null);
  const [cycle, setCycle] = useState<KpiCycle | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [strengths, setStrengths] = useState('');
  const [suggestions, setSuggestions] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      const res = await getPeerReviewAssignmentDetail(assignmentId);
      if (res.success && res.assignment) {
        setAssignment(res.assignment);
        setCycle(res.cycle || null);
        if (res.assignment.review) {
          setScores(res.assignment.review.scores || {});
          setStrengths(res.assignment.review.strengths || '');
          setSuggestions(res.assignment.review.suggestions || '');
        }
      } else {
        toast.error('ไม่สามารถเปิดแบบประเมินเพื่อนร่วมงานได้', {
          description: res.error,
        });
      }
      setIsLoading(false);
    }
    load();
  }, [assignmentId]);

  const answeredCount = PEER_EVALUATION_QUESTIONS.filter(
    (q) => Number(scores[q.id] || 0) >= 1
  ).length;
  const liveScore = computePeerReviewTotalScore(scores);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (answeredCount < PEER_EVALUATION_QUESTIONS.length) {
      toast.error('กรุณาให้คะแนนครบทั้ง 4 ข้อก่อนส่ง');
      return;
    }

    setIsSubmitting(true);
    const res = await submitPeerReview(assignmentId, {
      scores,
      strengths,
      suggestions,
    });
    setIsSubmitting(false);

    if (res.success) {
      toast.success('บันทึกผลการประเมินเพื่อนร่วมงานเรียบร้อยแล้ว!', {
        description: `คะแนนรวม ${res.totalScore}/100 (บันทึกแบบนิรนาม)`,
      });
      router.push('/admin/kpi');
    } else {
      toast.error('บันทึกไม่สำเร็จ', { description: res.error });
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-foreground/50">
        <Loader2 className="w-8 h-8 animate-spin mb-3" />
        <p className="text-sm font-medium">กำลังโหลดแบบประเมินเพื่อนร่วมงาน...</p>
      </div>
    );
  }

  if (!assignment) {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 rounded-3xl bg-surface border border-foreground/10 text-center space-y-4">
        <p className="text-base font-bold text-foreground">ไม่พบข้อมูลงานประเมินเพื่อนร่วมงาน</p>
        <Link
          href="/admin/kpi"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>กลับหน้าหลัก KPI</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6 font-sans">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/admin/kpi"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-foreground/65 hover:text-primary"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>กลับหน้าหลัก KPI</span>
        </Link>

        {assignment.status === 'submitted' && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 text-xs font-bold border border-emerald-500/25">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>ส่งแล้ว (สามารถแก้ไขได้)</span>
          </span>
        )}
      </div>

      {/* Subject + Anonymity Guarantee Card */}
      <div className="bg-surface p-6 rounded-3xl border border-foreground/10 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#7B1C3E]/10 text-[#7B1C3E] flex items-center justify-center font-black text-lg shrink-0">
              {assignment.subject?.name_th?.charAt(0) || <UserCheck className="w-6 h-6" />}
            </div>
            <div>
              <div className="text-[11px] font-bold text-primary uppercase tracking-wider">
                ประเมินเพื่อนร่วมงาน (360° Peer Review)
              </div>
              <h1 className="text-xl font-black text-foreground">
                {assignment.subject?.name_th || 'บุคลากร'}
              </h1>
              <p className="text-xs text-foreground/60">
                {assignment.subject?.position_th || ''}
                {cycle ? ` • ${cycle.title}` : ''}
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-[11px] font-bold text-foreground/55">คะแนนประเมินนี้</div>
            <div className="text-3xl font-black text-[#7B1C3E] tabular-nums">
              {answeredCount > 0 ? liveScore : '--'}
              <span className="text-xs font-bold text-foreground/45 ml-1">/ 100</span>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-900 dark:text-emerald-200 flex items-start gap-2.5 text-xs">
          <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <strong>การันตีความเป็นส่วนตัว (Anonymous 100%):</strong>{' '}
            คำตอบและข้อเสนอแนะของคุณจะไม่แสดงชื่อผู้ประเมินให้ผู้ถูกประเมินเห็น ระบบจะนำไปรวมเป็นคะแนนเฉลี่ยและสรุปความเห็นเมื่อครบเกณฑ์ขั้นต่ำเท่านั้น
          </div>
        </div>
      </div>

      {/* 4-Question Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {PEER_EVALUATION_QUESTIONS.map((q, idx) => {
          const currentVal = Number(scores[q.id] || 0);
          return (
            <div
              key={q.id}
              className="bg-surface p-5 rounded-3xl border border-foreground/10 shadow-md space-y-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-primary/10 text-primary text-[11px] font-black">
                    ข้อที่ {idx + 1}
                  </span>
                  <h2 className="font-bold text-sm text-foreground">{q.title}</h2>
                </div>
                <p className="text-xs text-foreground/65 mt-1">{q.description}</p>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((num) => {
                  const selected = currentVal === num;
                  const meta = RATING_LABELS[num];
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setScores((prev) => ({ ...prev, [q.id]: num }))}
                      className={`p-2.5 rounded-2xl border text-center transition-all ${
                        selected
                          ? `${meta.color} ring-2 ring-primary/30 font-black shadow-sm scale-[1.02]`
                          : 'bg-background border-foreground/10 hover:border-foreground/25 text-foreground/75'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1 text-base font-black">
                        <span>{num}</span>
                        <Star
                          className={`w-3.5 h-3.5 ${
                            selected ? 'fill-current' : 'text-foreground/30'
                          }`}
                        />
                      </div>
                      <div className="text-[10px] font-bold mt-0.5 truncate">{meta.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Strengths & Suggestions */}
        <div className="bg-surface p-6 rounded-3xl border border-foreground/10 shadow-md space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-foreground">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>ความเห็นเชิงสร้างสรรค์ (ไม่ระบุตัวตน)</span>
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground/70 mb-1.5">
              จุดเด่นที่ประทับใจในการทำงานร่วมกัน
            </label>
            <textarea
              rows={2}
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              placeholder="เช่น ประสานงานรวดเร็ว ให้ความช่วยเหลือทีมดีมาก..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-foreground/15 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-foreground/70 mb-1.5">
              ข้อเสนอแนะเพื่อพัฒนาต่อ (ถ้ามี)
            </label>
            <textarea
              rows={2}
              value={suggestions}
              onChange={(e) => setSuggestions(e.target.value)}
              placeholder="ข้อเสนอแนะเชิงบวก..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-foreground/15 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href="/admin/kpi"
            className="px-5 py-3 rounded-2xl bg-foreground/10 hover:bg-foreground/15 text-xs font-bold"
          >
            ยกเลิก
          </Link>
          <button
            type="submit"
            disabled={isSubmitting || answeredCount < PEER_EVALUATION_QUESTIONS.length}
            className="px-6 py-3 rounded-2xl bg-[#7B1C3E] hover:bg-[#641531] text-white font-bold text-sm shadow-lg shadow-[#7B1C3E]/20 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>ส่งผลประเมินเพื่อนร่วมงาน ({answeredCount}/4)</span>
          </button>
        </div>
      </form>
    </div>
  );
}
