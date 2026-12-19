import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getAdminClient } from '@/lib/supabase/admin';
import {
  getGbpSettings,
  toSafeSettings,
  fetchUpcomingCalendarHolidays,
  buildMergedSpecialHourPeriods,
  DAYS_OF_WEEK,
  RegularHourDay,
  CustomSpecialHour,
} from '@/lib/google/business-profile';

export const dynamic = 'force-dynamic';

// GET /api/admin/google-business
// Returns settings, upcoming calendar holidays, merged special-hours preview, and sync logs
export async function GET() {
  try {
    const auth = await requireAuth('admin');
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const settings = await getGbpSettings();
    const calendarHolidays = await fetchUpcomingCalendarHolidays(
      settings.sync_horizon_days || 180
    );

    const merged = buildMergedSpecialHourPeriods({
      calendarHolidays,
      customSpecialHours: settings.custom_special_hours || [],
      includeCalendarHolidays: settings.sync_calendar_holidays,
      horizonDays: settings.sync_horizon_days || 180,
    });

    const supabase = getAdminClient();
    const { data: logs } = await supabase
      .from('google_business_sync_logs')
      .select('id, action, status, summary, triggered_by, created_at')
      .order('created_at', { ascending: false })
      .limit(20);

    return NextResponse.json({
      success: true,
      settings: toSafeSettings(settings),
      calendarHolidays,
      mergedPreview: merged.preview,
      logs: logs || [],
    });
  } catch (err: unknown) {
    console.error('[GBP GET] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ไม่สามารถโหลดการตั้งค่า Google Business ได้' },
      { status: 500 }
    );
  }
}

// PATCH /api/admin/google-business
// Saves regular_hours, custom_special_hours, selected location, and sync options
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAuth('admin');
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json();
    const updatePayload: Record<string, unknown> = {
      updated_by: auth.user?.email || auth.appUser?.full_name || 'admin',
      updated_at: new Date().toISOString(),
    };

    if (body.account_name !== undefined) {
      updatePayload.account_name = body.account_name || null;
    }
    if (body.account_display_name !== undefined) {
      updatePayload.account_display_name = body.account_display_name || null;
    }
    if (body.location_name !== undefined) {
      updatePayload.location_name = body.location_name || null;
    }
    if (body.location_title !== undefined) {
      updatePayload.location_title = body.location_title || null;
    }
    if (body.location_address !== undefined) {
      updatePayload.location_address = body.location_address || null;
    }

    if (Array.isArray(body.regular_hours)) {
      const regularInput = body.regular_hours as Array<Record<string, unknown>>;
      const sanitized: RegularHourDay[] = DAYS_OF_WEEK.map((day) => {
        const found = regularInput.find((item) => item?.day === day);
        return {
          day,
          isOpen: Boolean(found?.isOpen),
          openTime: /^\d{2}:\d{2}$/.test(String(found?.openTime || ''))
            ? String(found?.openTime)
            : '07:30',
          closeTime: /^\d{2}:\d{2}$/.test(String(found?.closeTime || ''))
            ? String(found?.closeTime)
            : '16:30',
        };
      });
      updatePayload.regular_hours = sanitized;
    }

    if (Array.isArray(body.custom_special_hours)) {
      const specialInput = body.custom_special_hours as Array<Record<string, unknown>>;
      const sanitizedSpecial: CustomSpecialHour[] = specialInput
        .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(String(item?.startDate || '')))
        .map((item) => ({
          id: String(item.id || crypto.randomUUID()),
          title: String(item.title || '').trim() || 'เวลาทำการพิเศษ',
          startDate: String(item.startDate),
          endDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item?.endDate || ''))
            ? String(item.endDate)
            : String(item.startDate),
          closed: Boolean(item.closed),
          openTime: item.closed
            ? undefined
            : /^\d{2}:\d{2}$/.test(String(item?.openTime || ''))
              ? String(item.openTime)
              : '08:00',
          closeTime: item.closed
            ? undefined
            : /^\d{2}:\d{2}$/.test(String(item?.closeTime || ''))
              ? String(item.closeTime)
              : '12:00',
        }));
      updatePayload.custom_special_hours = sanitizedSpecial;
    }

    if (body.sync_calendar_holidays !== undefined) {
      updatePayload.sync_calendar_holidays = Boolean(body.sync_calendar_holidays);
    }
    if (body.auto_sync_on_calendar_change !== undefined) {
      updatePayload.auto_sync_on_calendar_change = Boolean(
        body.auto_sync_on_calendar_change
      );
    }
    if (body.sync_horizon_days !== undefined) {
      updatePayload.sync_horizon_days = Math.max(
        30,
        Math.min(365, Number(body.sync_horizon_days) || 180)
      );
    }

    const supabase = getAdminClient();
    const { data, error } = await supabase
      .from('google_business_settings')
      .upsert({ id: 1, ...updatePayload }, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) throw error;

    const calendarHolidays = await fetchUpcomingCalendarHolidays(
      data.sync_horizon_days || 180
    );
    const merged = buildMergedSpecialHourPeriods({
      calendarHolidays,
      customSpecialHours: data.custom_special_hours || [],
      includeCalendarHolidays: data.sync_calendar_holidays,
      horizonDays: data.sync_horizon_days || 180,
    });

    return NextResponse.json({
      success: true,
      settings: toSafeSettings(data),
      mergedPreview: merged.preview,
      message: 'บันทึกการตั้งค่าเรียบร้อยแล้ว',
    });
  } catch (err: unknown) {
    console.error('[GBP PATCH] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'บันทึกการตั้งค่าไม่สำเร็จ' },
      { status: 500 }
    );
  }
}
