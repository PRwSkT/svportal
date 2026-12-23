import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { requireAuth } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const auth = await requireAuth('admin', 'admin_signage');
    if (auth.error) {
      return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const code = String(body?.code || '').replace(/\D/g, '');
    const deviceId = String(body?.device_id || '').trim();
    const deviceName = String(body?.device_name || '').trim();

    if (code.length !== 6) {
      return NextResponse.json({ success: false, error: 'กรุณากรอกรหัสจับคู่ 6 หลักให้ถูกต้อง' }, { status: 400 });
    }
    if (!deviceId) {
      return NextResponse.json({ success: false, error: 'กรุณาเลือกหน้าจอทีวีที่ต้องการเชื่อม' }, { status: 400 });
    }

    const supabase = getAdminClient();
    const key = `tv_pair_${code}`;
    const { data: row } = await supabase
      .from('signage_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();

    if (!row?.value) {
      return NextResponse.json({ success: false, error: 'ไม่พบรหัสจับคู่นี้ หรือรหัสหมดอายุแล้ว' }, { status: 404 });
    }

    const session = JSON.parse(row.value);
    if (session.expires_at && Date.now() > session.expires_at) {
      return NextResponse.json({ success: false, error: 'รหัสจับคู่หมดอายุแล้ว กรุณากดสร้างรหัสใหม่บนทีวี' }, { status: 404 });
    }

    const updated = {
      ...session,
      paired: true,
      device_id: deviceId,
      device_name: deviceName || deviceId,
      paired_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from('signage_settings')
      .upsert({
        key,
        value: JSON.stringify(updated),
        updated_at: new Date().toISOString(),
      });

    if (error) throw error;

    return NextResponse.json({ success: true, data: updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อทีวี' },
      { status: 500 }
    );
  }
}
