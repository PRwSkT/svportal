import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/auth';
import { getAdminClient } from '@/lib/supabase/admin';
import { broadcastPushNotifications } from '@/lib/notifications/webpush';

export const dynamic = 'force-dynamic';

/**
 * POST /api/notifications/test
 * Sends an immediate test Web Push notification to the currently signed-in user's own subscribed devices.
 */
export async function POST() {
  try {
    const user = await getServerUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = getAdminClient();
    const { data: subs, error: subErr } = await admin
      .from('user_push_subscriptions')
      .select('endpoint, p256dh, auth')
      .eq('user_id', user.id);

    if (subErr) {
      return NextResponse.json({ error: subErr.message }, { status: 500 });
    }

    if (!subs || subs.length === 0) {
      return NextResponse.json(
        {
          success: false,
          error: 'ยังไม่มีอุปกรณ์ที่ลงทะเบียนรับแจ้งเตือนสำหรับบัญชีนี้ กรุณากด "เปิดแจ้งเตือน" บน Chrome หรือ Safari (เพิ่มลงหน้าจอโฮม) ก่อน',
        },
        { status: 404 }
      );
    }

    const pushResult = await broadcastPushNotifications(subs, {
      title: 'ทดสอบการแจ้งเตือน SV Portal',
      body: 'ระบบแจ้งเตือนพร้อมใช้งาน คุณจะได้รับแจ้งเตือนลงเวลาอัตโนมัติเวลา 07:00, 07:20, 17:00 และ 17:20 น.',
      url: '/attendance',
      tag: `test-push-${Date.now()}`,
      data: { type: 'attendance_test' },
    });

    if (pushResult.sent === 0) {
      return NextResponse.json(
        {
          success: false,
          pushResult,
          error:
            pushResult.expired > 0
              ? 'การลงทะเบียนแจ้งเตือนเดิมหมดอายุแล้ว ระบบลบออกให้แล้ว กรุณากด "เปิดแจ้งเตือน" ใหม่อีกครั้ง'
              : 'ส่งแจ้งเตือนไม่สำเร็จ กรุณาตรวจสอบสิทธิ์แจ้งเตือนในอุปกรณ์ของคุณ',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, pushResult });
  } catch (err: any) {
    console.error('[Notifications] Test push error:', err);
    return NextResponse.json({ error: err?.message || 'Internal error' }, { status: 500 });
  }
}
