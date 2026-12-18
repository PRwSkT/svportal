'use client';

import {
  Crown,
  Flame,
  Lock,
  Medal,
  ShieldCheck,
  Sunrise,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import type {
  AttendanceBadgeItem,
  SchoolAttendanceSummaryResponse,
  TopPodiumEntry,
} from '@/lib/attendance/analytics';

interface AttendanceCompetitionCardProps {
  summary: SchoolAttendanceSummaryResponse | null;
  embedded?: boolean;
}

const BADGE_META: Record<
  AttendanceBadgeItem['id'],
  {
    Icon: typeof Flame;
    titleTh: string;
    titleEn: string;
    hintTh: string;
    hintEn: string;
  }
> = {
  early_bird: {
    Icon: Sunrise,
    titleTh: 'นกตื่นเช้า',
    titleEn: 'Early Bird',
    hintTh: 'เข้าเฉลี่ยก่อน 07:10',
    hintEn: 'Avg check-in < 07:10',
  },
  streak_master: {
    Icon: Flame,
    titleTh: 'ตรงเวลาต่อเนื่อง',
    titleEn: 'On-Time Streak',
    hintTh: 'ตรงเวลาติดกัน 5 วัน+',
    hintEn: '5+ on-time days',
  },
  zero_absent: {
    Icon: ShieldCheck,
    titleTh: 'ไม่ขาดงาน',
    titleEn: 'Zero Absent',
    hintTh: 'ไม่ขาดตลอดเดือน',
    hintEn: '0 absences this month',
  },
  full_hours: {
    Icon: Zap,
    titleTh: 'ชั่วโมงครบเป้า',
    titleEn: 'Full Hours',
    hintTh: 'ชั่วโมงทำงาน ≥ 95%',
    hintEn: 'Work hours ≥ 95%',
  },
  top_podium: {
    Icon: Crown,
    titleTh: 'Top 3',
    titleEn: 'Top 3 Podium',
    hintTh: 'ติดอันดับ 1–3',
    hintEn: 'Rank #1–#3',
  },
};

function shortThaiName(fullName: string): string {
  const cleaned = fullName
    .replace(/^(นางสาว|นาง|นาย|ว่าที่\s*ร\.ต\.|ดร\.|ครู)\s*/u, '')
    .trim();
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]} ${parts[1].slice(0, 1)}.`;
  }
  return cleaned || fullName;
}

function PodiumColumn({ entry, isTh }: { entry: TopPodiumEntry; isTh: boolean }) {
  const isFirst = entry.rank === 1;
  const isSecond = entry.rank === 2;

  const style = isFirst
    ? {
        order: 'order-2',
        card: 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-300/80 dark:border-amber-500/35 -mt-2',
        rankBadge: 'bg-amber-500 text-white',
        pedestal:
          'h-10 bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border-t border-amber-300/60',
        Icon: Crown,
      }
    : isSecond
    ? {
        order: 'order-1',
        card: 'bg-background/70 border-foreground/15 mt-2',
        rankBadge: 'bg-slate-600 text-white',
        pedestal:
          'h-7 bg-foreground/[0.06] text-foreground/75 border-t border-foreground/10',
        Icon: Medal,
      }
    : {
        order: 'order-3',
        card: 'bg-background/70 border-foreground/15 mt-3',
        rankBadge: 'bg-orange-600 text-white',
        pedestal:
          'h-6 bg-orange-500/10 text-orange-900 dark:text-orange-200 border-t border-orange-500/20',
        Icon: Trophy,
      };

  const { Icon } = style;

  return (
    <div className={`${style.order} flex flex-col justify-end`}>
      <div
        className={`rounded-2xl border p-3 text-center flex flex-col items-center gap-1 relative ${style.card}`}
      >
        {entry.isCurrentUser && (
          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#1B3A6B] text-white text-[9px] font-bold">
            {isTh ? 'คุณ' : 'You'}
          </span>
        )}
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center ${style.rankBadge}`}
        >
          <Icon className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="text-xs font-bold text-foreground truncate w-full mt-0.5">
          {shortThaiName(entry.displayName)}
        </div>
        <div className="text-lg sm:text-xl font-black text-foreground leading-none tabular-nums">
          {entry.score}
          <span className="text-[10px] font-semibold text-foreground/45 ml-0.5">/100</span>
        </div>
        <div className="text-[10px] font-medium text-foreground/55 tabular-nums">
          {entry.totalWorkedHours} {isTh ? 'ชม.' : 'hrs'}
        </div>
      </div>
      <div
        className={`mt-1.5 rounded-t-lg rounded-b-md flex items-center justify-center font-extrabold text-xs tracking-tight ${style.pedestal}`}
      >
        {isTh ? `อันดับ ${entry.rank}` : `#${entry.rank}`}
      </div>
    </div>
  );
}

export function AttendanceCompetitionStrip({
  summary,
  onClickDetails,
  darkSurface = false,
}: {
  summary: SchoolAttendanceSummaryResponse | null;
  onClickDetails?: () => void;
  darkSurface?: boolean;
}) {
  const { language } = useLanguage();
  const isTh = language === 'th';
  if (!summary?.gamification) return null;
  const { podium, nextRankTarget, gapToNextRank, leadOverSecond, badges } =
    summary.gamification;
  const { currentOnTimeStreak } = summary.personal;
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const missionText =
    summary.benchmark.rank === 1
      ? leadOverSecond !== null && leadOverSecond > 0
        ? isTh
          ? `นำอันดับ 2 อยู่ +${leadOverSecond}`
          : `+${leadOverSecond} pts ahead of #2`
        : isTh
        ? 'ครองอันดับ 1 ร่วม'
        : 'Tied for #1'
      : nextRankTarget !== null && gapToNextRank !== null
      ? gapToNextRank === 0
        ? isTh
          ? `เท่าอันดับ ${nextRankTarget} แล้ว`
          : `Tied with #${nextRankTarget}`
        : isTh
        ? `อีก +${gapToNextRank} ขึ้นอันดับ ${nextRankTarget}`
        : `+${gapToNextRank} pts to #${nextRankTarget}`
      : isTh
      ? 'ลงเวลาเพื่อเริ่มนับอันดับ'
      : 'Check in to start ranking';

  return (
    <div
      className={`rounded-2xl p-3 space-y-2.5 ${
        darkSurface
          ? 'bg-white/[0.08] border border-white/12 text-white'
          : 'bg-background border border-foreground/10 text-foreground'
      }`}
    >
      {podium.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5">
          {podium.map((entry) => {
            const rankDot =
              entry.rank === 1
                ? 'bg-amber-400 text-amber-950'
                : entry.rank === 2
                ? 'bg-slate-200 text-slate-900'
                : 'bg-orange-300 text-orange-950';
            return (
              <div
                key={entry.rank}
                className={`px-2 py-1.5 rounded-xl flex items-center gap-1.5 min-w-0 ${
                  darkSurface
                    ? entry.isCurrentUser
                      ? 'bg-white/20 border border-amber-300/70'
                      : 'bg-white/[0.06] border border-white/10'
                    : entry.isCurrentUser
                    ? 'bg-amber-50 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-400/50 text-amber-950 dark:text-amber-100'
                    : 'bg-surface border border-foreground/10'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-md text-[10px] font-extrabold flex items-center justify-center shrink-0 tabular-nums ${rankDot}`}
                >
                  {entry.rank}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold truncate leading-tight">
                    {entry.isCurrentUser
                      ? isTh
                        ? 'คุณ'
                        : 'You'
                      : shortThaiName(entry.displayName)}
                  </div>
                  <div
                    className={`text-[10px] font-semibold tabular-nums leading-tight ${
                      darkSurface ? 'text-white/70' : 'text-foreground/55'
                    }`}
                  >
                    {entry.score} {isTh ? 'คะแนน' : 'pts'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold">
          <span className="inline-flex items-center gap-1">
            <Flame
              className={`w-3.5 h-3.5 shrink-0 ${darkSurface ? 'text-amber-300' : 'text-orange-600'}`}
              aria-hidden="true"
            />
            <span className="tabular-nums">
              {currentOnTimeStreak} {isTh ? 'วันติด' : 'd streak'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Target
              className={`w-3.5 h-3.5 shrink-0 ${darkSurface ? 'text-sky-200' : 'text-[#1B3A6B]'}`}
              aria-hidden="true"
            />
            <span>{missionText}</span>
          </span>
          <span className="inline-flex items-center gap-1 opacity-80">
            <Trophy
              className={`w-3.5 h-3.5 shrink-0 ${darkSurface ? 'text-amber-200' : 'text-amber-600'}`}
              aria-hidden="true"
            />
            <span className="tabular-nums">
              {isTh ? `เหรียญ ${unlockedCount}/${badges.length}` : `${unlockedCount}/${badges.length} badges`}
            </span>
          </span>
        </div>

        {onClickDetails && (
          <button
            type="button"
            onClick={onClickDetails}
            className={`text-[11px] font-bold underline underline-offset-2 shrink-0 cursor-pointer ${
              darkSurface ? 'text-white/90 hover:text-white' : 'text-primary hover:opacity-80'
            }`}
          >
            {isTh ? 'ดูอันดับ & เหรียญ' : 'Podium & Badges'}
          </button>
        )}
      </div>
    </div>
  );
}

export function AttendanceCompetitionCard({
  summary,
  embedded = false,
}: AttendanceCompetitionCardProps) {
  const { language } = useLanguage();
  const isTh = language === 'th';

  if (!summary?.gamification) return null;

  const { podium, nextRankTarget, gapToNextRank, leadOverSecond, badges } =
    summary.gamification;
  const { currentOnTimeStreak, bestOnTimeStreak } = summary.personal;
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  return (
    <section
      id="attendance-competition-card"
      className={
        embedded
          ? 'space-y-5'
          : 'bg-surface rounded-3xl border border-foreground/10 shadow-sm p-5 sm:p-6 space-y-5'
      }
    >
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-foreground/8">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#1B3A6B]/10 text-[#1B3A6B] dark:text-sky-300 flex items-center justify-center shrink-0">
            <Trophy className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-bold text-foreground text-base leading-tight">
              {isTh ? 'Top 3 ประจำเดือน' : 'Monthly Top 3'}
            </h2>
            <p className="text-xs text-foreground/55">
              {isTh ? 'วินัยเวลา 70% + ชั่วโมงทำงาน 30%' : '70% Punctuality + 30% Work Hours'}
            </p>
          </div>
        </div>
      </div>

      {podium.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 items-end pt-1">
          {podium.map((entry) => (
            <PodiumColumn key={entry.rank} entry={entry} isTh={isTh} />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-2xl bg-background border border-foreground/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-orange-500/12 text-orange-600 dark:text-orange-300 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-foreground/55">
              {isTh ? 'เข้าตรงเวลาต่อเนื่อง' : 'On-Time Streak'}
            </div>
            <div className="text-base font-extrabold text-foreground leading-tight tabular-nums">
              {currentOnTimeStreak} {isTh ? 'วันติด' : 'days'}
              {bestOnTimeStreak > currentOnTimeStreak && (
                <span className="text-xs font-medium text-foreground/50 ml-1.5">
                  ({isTh ? `สูงสุด ${bestOnTimeStreak}` : `best ${bestOnTimeStreak}`})
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-background border border-foreground/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#1B3A6B]/10 text-[#1B3A6B] dark:text-sky-300 flex items-center justify-center shrink-0">
            <Target className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-foreground/55">
              {isTh ? 'เป้าหมายถัดไป' : 'Next Rank'}
            </div>
            <div className="text-xs sm:text-sm font-bold text-foreground leading-snug">
              {summary.benchmark.rank === 1 ? (
                leadOverSecond !== null && leadOverSecond > 0 ? (
                  isTh ? `นำอันดับ 2 อยู่ +${leadOverSecond} คะแนน` : `+${leadOverSecond} pts ahead of #2`
                ) : isTh ? (
                  'ครองอันดับ 1 ร่วม'
                ) : (
                  'Tied for #1'
                )
              ) : nextRankTarget !== null && gapToNextRank !== null ? (
                gapToNextRank === 0 ? (
                  isTh ? `คะแนนเท่าอันดับ ${nextRankTarget} แล้ว` : `Tied with #${nextRankTarget}`
                ) : isTh ? (
                  <>
                    อีก <span className="text-[#1B3A6B] dark:text-sky-300">+{gapToNextRank} คะแนน</span> ขึ้นอันดับ {nextRankTarget}
                  </>
                ) : (
                  <>
                    <span className="text-[#1B3A6B] dark:text-sky-300">+{gapToNextRank} pts</span> to reach #{nextRankTarget}
                  </>
                )
              ) : isTh ? (
                'ลงเวลาเพื่อเริ่มนับอันดับ'
              ) : (
                'Check in to start ranking'
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 pt-2 border-t border-foreground/8">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-foreground">
            {isTh ? 'เหรียญรางวัลประจำเดือน' : 'Monthly Badges'}
          </span>
          <span className="text-foreground/60 font-semibold tabular-nums">
            {unlockedCount}/{badges.length}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {badges.map((badge) => {
            const meta = BADGE_META[badge.id];
            if (!meta) return null;
            const { Icon } = meta;
            return (
              <div
                key={badge.id}
                title={isTh ? meta.hintTh : meta.hintEn}
                className={`p-2.5 rounded-2xl border flex flex-col items-center text-center gap-1.5 ${
                  badge.unlocked
                    ? 'bg-background border-foreground/15 text-foreground'
                    : 'bg-foreground/[0.02] border-dashed border-foreground/12 text-foreground/45'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                    badge.unlocked
                      ? 'bg-[#1B3A6B] text-white'
                      : 'bg-foreground/[0.06] text-foreground/35'
                  }`}
                >
                  {badge.unlocked ? (
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </div>
                <div className="text-[11px] font-bold leading-tight">
                  {isTh ? meta.titleTh : meta.titleEn}
                </div>
                <div className="text-[10px] leading-tight text-foreground/55">
                  {isTh ? meta.hintTh : meta.hintEn}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
