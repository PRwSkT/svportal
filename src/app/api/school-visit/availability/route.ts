import { NextRequest } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import {
  buildCorsHeaders,
  corsJson,
  DEFAULT_VISIT_SETTINGS,
  getBangkokTodayStr,
  addDaysToDateStr,
  SchoolVisitSettings,
  VisitSlotConfig,
} from '@/lib/school-visit';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function GET(req: NextRequest) {
  try {
    const supabase = getAdminClient();
    const { searchParams } = new URL(req.url);
    const today = getBangkokTodayStr();
    const monthParam = searchParams.get('month') || today.slice(0, 7); // YYYY-MM

    if (!/^\d{4}-\d{2}$/.test(monthParam)) {
      return corsJson(req, { error: 'Invalid month format (expected YYYY-MM)' }, 400);
    }

    const [yearStr, monStr] = monthParam.split('-');
    const year = Number(yearStr);
    const month = Number(monStr);
    const firstDay = `${monthParam}-01`;
    const lastDayNum = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const lastDay = `${monthParam}-${String(lastDayNum).padStart(2, '0')}`;

    // 1. Fetch settings
    const { data: settingsRow } = await supabase
      .from('school_visit_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const settings: SchoolVisitSettings = settingsRow
      ? {
          ...DEFAULT_VISIT_SETTINGS,
          ...settingsRow,
          slots: Array.isArray(settingsRow.slots) ? settingsRow.slots : DEFAULT_VISIT_SETTINGS.slots,
          open_weekdays: Array.isArray(settingsRow.open_weekdays)
            ? settingsRow.open_weekdays
            : DEFAULT_VISIT_SETTINGS.open_weekdays,
          blackout_dates: Array.isArray(settingsRow.blackout_dates) ? settingsRow.blackout_dates : [],
        }
      : DEFAULT_VISIT_SETTINGS;

    // 2. Fetch school holidays from calendar_events for this month
    const holidaySet = new Set<string>(settings.blackout_dates);
    try {
      const { data: calEvents } = await supabase
        .from('calendar_events')
        .select('start_date, end_date, category, title_th')
        .gte('start_date', firstDay)
        .lte('start_date', lastDay);

      for (const ev of calEvents || []) {
        const isHoliday =
          ev.category === 'holiday' ||
          ev.category === 'school_holiday' ||
          /วันหยุด|ปิดภาคเรียน/i.test(String(ev.title_th || ''));
        if (isHoliday && ev.start_date) {
          const startStr = String(ev.start_date).slice(0, 10);
          const endStr = ev.end_date ? String(ev.end_date).slice(0, 10) : startStr;
          let cur = startStr;
          let guard = 0;
          while (cur <= endStr && guard < 35) {
            holidaySet.add(cur);
            cur = addDaysToDateStr(cur, 1);
            guard++;
          }
        }
      }
    } catch {
      // Non-fatal if calendar_events structure differs
    }

    // 3. Fetch active bookings in this month
    const { data: bookings } = await supabase
      .from('school_visit_bookings')
      .select('visit_date, slot_id, status')
      .gte('visit_date', firstDay)
      .lte('visit_date', lastDay)
      .neq('status', 'cancelled');

    const countMap = new Map<string, number>();
    for (const b of bookings || []) {
      const k = `${String(b.visit_date).slice(0, 10)}__${b.slot_id}`;
      countMap.set(k, (countMap.get(k) || 0) + 1);
    }

    const minDate = addDaysToDateStr(today, settings.min_notice_days);
    const maxDate = addDaysToDateStr(today, settings.max_advance_days);
    const enabledSlots: VisitSlotConfig[] = settings.slots.filter((s) => s.enabled !== false);

    // 4. Build per-day availability map
    const days: Record<
      string,
      {
        open: boolean;
        reason?: 'past' | 'weekend' | 'holiday' | 'full' | 'out_of_range';
        slots: Array<{
          id: string;
          start: string;
          end: string;
          label_th: string;
          label_en: string;
          label_zh: string;
          remaining: number;
          max_families: number;
        }>;
      }
    > = {};

    for (let d = 1; d <= lastDayNum; d++) {
      const dateStr = `${monthParam}-${String(d).padStart(2, '0')}`;
      const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();

      if (dateStr < minDate) {
        days[dateStr] = { open: false, reason: 'past', slots: [] };
        continue;
      }
      if (dateStr > maxDate) {
        days[dateStr] = { open: false, reason: 'out_of_range', slots: [] };
        continue;
      }
      if (!settings.open_weekdays.includes(dow)) {
        days[dateStr] = { open: false, reason: 'weekend', slots: [] };
        continue;
      }
      if (holidaySet.has(dateStr)) {
        days[dateStr] = { open: false, reason: 'holiday', slots: [] };
        continue;
      }

      const daySlots = enabledSlots.map((slot) => {
        const booked = countMap.get(`${dateStr}__${slot.id}`) || 0;
        const remaining = Math.max(0, (slot.max_families || 3) - booked);
        return {
          id: slot.id,
          start: slot.start,
          end: slot.end,
          label_th: slot.label_th,
          label_en: slot.label_en,
          label_zh: slot.label_zh,
          remaining,
          max_families: slot.max_families || 3,
        };
      });

      const hasAnySeat = daySlots.some((s) => s.remaining > 0);
      days[dateStr] = {
        open: hasAnySeat,
        reason: hasAnySeat ? undefined : 'full',
        slots: daySlots,
      };
    }

    return corsJson(req, {
      month: monthParam,
      today,
      minDate,
      maxDate,
      openWeekdays: settings.open_weekdays,
      days,
    });
  } catch (err: any) {
    console.error('[SchoolVisit Availability] error:', err);
    return corsJson(req, { error: err?.message || 'Unable to load availability' }, 500);
  }
}
