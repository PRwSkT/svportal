import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getAdminClient } from '@/lib/supabase/admin';
import {
  getGbpSettings,
  getValidGbpAccessToken,
  fetchGbpLocationHours,
  fromGbpRegularHours,
  formatGbpDateToIso,
  formatTimeOfDay,
  toSafeSettings,
  recordGbpSyncLog,
  CustomSpecialHour,
} from '@/lib/google/business-profile';

export const dynamic = 'force-dynamic';

// POST /api/admin/google-business/pull
// Pulls current regularHours (and optionally specialHours) from Google Business Profile into SV Portal
export async function POST() {
  try {
    const auth = await requireAuth('admin');
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const settings = await getGbpSettings();
    if (!settings.is_connected || !settings.location_name) {
      return NextResponse.json(
        { error: 'กรุณาเชื่อมต่อบัญชีและเลือก Location ก่อนดึงข้อมูล' },
        { status: 400 }
      );
    }

    const accessToken = await getValidGbpAccessToken(settings);
    const liveData = await fetchGbpLocationHours(accessToken, settings.location_name);

    const regularHours = fromGbpRegularHours(liveData.regularHours?.periods);
    const liveSpecialHours: CustomSpecialHour[] = (
      liveData.specialHours?.specialHourPeriods || []
    )
      .map((p, idx) => {
        const startDate = formatGbpDateToIso(p.startDate);
        const endDate = formatGbpDateToIso(p.endDate) || startDate;
        if (!startDate) return null;
        return {
          id: `gbp-${startDate}-${idx}`,
          title: p.closed ? 'วันหยุด (ดึงจาก Google)' : 'เวลาทำการพิเศษ (ดึงจาก Google)',
          startDate,
          endDate,
          closed: Boolean(p.closed),
          openTime: p.closed ? undefined : formatTimeOfDay(p.openTime),
          closeTime: p.closed ? undefined : formatTimeOfDay(p.closeTime),
        } as CustomSpecialHour;
      })
      .filter((x): x is CustomSpecialHour => Boolean(x));

    const supabase = getAdminClient();
    const { data: updated, error } = await supabase
      .from('google_business_settings')
      .update({
        regular_hours: regularHours,
        updated_by: auth.user?.email || auth.appUser?.full_name || 'admin',
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1)
      .select('*')
      .single();

    if (error) throw error;

    await recordGbpSyncLog({
      action: 'pull_hours',
      status: 'success',
      summary: `ดึงข้อมูลเวลาเปิด-ปิดจาก Google Business (${liveData.title || settings.location_title || settings.location_name}) สำเร็จ`,
      response: {
        regularPeriodsCount: liveData.regularHours?.periods?.length ?? 0,
        specialPeriodsCount: liveSpecialHours.length,
      },
      triggeredBy: auth.user?.email || auth.appUser?.full_name || 'admin',
    });

    return NextResponse.json({
      success: true,
      settings: toSafeSettings(updated),
      liveSpecialHours,
      message: 'ดึงข้อมูลเวลาเปิด-ปิดล่าสุดจาก Google Business เรียบร้อยแล้ว',
    });
  } catch (err: unknown) {
    console.error('[GBP Pull] Error:', err);
    const errMsg = err instanceof Error ? err.message : 'ดึงข้อมูลไม่สำเร็จ';
    await recordGbpSyncLog({
      action: 'pull_hours',
      status: 'error',
      summary: errMsg,
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ไม่สามารถดึงข้อมูลจาก Google Business ได้' },
      { status: 500 }
    );
  }
}
