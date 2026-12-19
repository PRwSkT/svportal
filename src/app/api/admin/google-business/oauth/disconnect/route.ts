import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getAdminClient } from '@/lib/supabase/admin';
import { recordGbpSyncLog } from '@/lib/google/business-profile';

export const dynamic = 'force-dynamic';

// POST /api/admin/google-business/oauth/disconnect
export async function POST() {
  try {
    const auth = await requireAuth('admin');
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const supabase = getAdminClient();
    const { error } = await supabase
      .from('google_business_settings')
      .update({
        is_connected: false,
        connected_email: null,
        connected_at: null,
        encrypted_refresh_token: null,
        encrypted_access_token: null,
        token_expires_at: null,
        auto_sync_on_calendar_change: false,
        updated_by: auth.user?.email || auth.appUser?.full_name || 'admin',
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);

    if (error) throw error;

    await recordGbpSyncLog({
      action: 'disconnect',
      status: 'success',
      summary: 'ยกเลิกการเชื่อมต่อบัญชี Google Business Profile แล้ว',
      triggeredBy: auth.user?.email || auth.appUser?.full_name || 'admin',
    });

    return NextResponse.json({
      success: true,
      message: 'ยกเลิกการเชื่อมต่อบัญชี Google Business เรียบร้อยแล้ว',
    });
  } catch (err: unknown) {
    console.error('[GBP Disconnect] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ไม่สามารถยกเลิกการเชื่อมต่อได้' },
      { status: 500 }
    );
  }
}
