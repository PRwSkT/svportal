'use client';

import { Crown, Flame, Medal, Trophy, TrendingUp } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';

export interface AttendanceRankBadgeProps {
  rank: number | null;
  variant?: 'compact' | 'spotlight';
  className?: string;
}

interface RankTheme {
  surface: string;
  compactSurface: string;
  iconBg: string;
  labelTh: string;
  labelEn: string;
  Icon: typeof Trophy;
}

function getRankTheme(rank: number): RankTheme {
  if (rank === 1) {
    return {
      surface: 'bg-amber-50/90 dark:bg-amber-500/10 border-amber-300/80 dark:border-amber-500/30 text-amber-950 dark:text-amber-100',
      compactSurface: 'bg-amber-400 text-amber-950 border-amber-300',
      iconBg: 'bg-amber-500 text-white',
      labelTh: 'อันดับ 1 ประจำเดือน',
      labelEn: 'Monthly #1',
      Icon: Crown,
    };
  }
  if (rank === 2) {
    return {
      surface: 'bg-slate-50 dark:bg-slate-800/70 border-slate-300/80 dark:border-slate-600 text-slate-900 dark:text-slate-100',
      compactSurface: 'bg-slate-100 text-slate-900 border-slate-300',
      iconBg: 'bg-slate-700 text-white',
      labelTh: 'อันดับ 2 ประจำเดือน',
      labelEn: 'Monthly #2',
      Icon: Medal,
    };
  }
  if (rank === 3) {
    return {
      surface: 'bg-orange-50/80 dark:bg-orange-500/10 border-orange-200 dark:border-orange-500/30 text-orange-950 dark:text-orange-100',
      compactSurface: 'bg-orange-100 text-orange-950 border-orange-300',
      iconBg: 'bg-orange-600 text-white',
      labelTh: 'Top 3 ประจำเดือน',
      labelEn: 'Monthly Top 3',
      Icon: Trophy,
    };
  }
  if (rank <= 5) {
    return {
      surface: 'bg-surface border-foreground/15 text-foreground',
      compactSurface: 'bg-white/95 text-[#1B3A6B] border-white/60',
      iconBg: 'bg-[#1B3A6B] text-white',
      labelTh: 'Top 5 ประจำเดือน',
      labelEn: 'Monthly Top 5',
      Icon: Flame,
    };
  }
  return {
    surface: 'bg-surface border-foreground/15 text-foreground',
    compactSurface: 'bg-white/95 text-slate-800 border-white/60',
    iconBg: 'bg-slate-800 text-white',
    labelTh: 'อันดับประจำเดือน',
    labelEn: 'Monthly Rank',
    Icon: TrendingUp,
  };
}

export function AttendanceRankBadge({
  rank,
  variant = 'spotlight',
  className = '',
}: AttendanceRankBadgeProps) {
  const { language } = useLanguage();
  if (rank === null || rank <= 0) return null;

  const isTh = language === 'th';
  const theme = getRankTheme(rank);
  const { Icon } = theme;

  if (variant === 'compact') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold tracking-tight tabular-nums shadow-2xs ${theme.compactSurface} ${className}`}
      >
        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{isTh ? `อันดับที่ ${rank}` : `Rank #${rank}`}</span>
      </span>
    );
  }

  return (
    <div
      className={`rounded-2xl border p-3.5 sm:p-4 flex items-center justify-between gap-3 ${theme.surface} ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${theme.iconBg}`}
        >
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-bold opacity-65">
            {isTh ? theme.labelTh : theme.labelEn}
          </div>
          <div className="text-base sm:text-lg font-extrabold leading-tight tracking-tight">
            {isTh ? `อันดับที่ ${rank}` : `Rank #${rank}`}
          </div>
        </div>
      </div>
      <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums opacity-85 shrink-0">
        #{rank}
      </div>
    </div>
  );
}
