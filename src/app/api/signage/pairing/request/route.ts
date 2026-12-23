import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST() {
  try {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = Date.now() + 10 * 60 * 1000;
    const payload = {
      code,
      paired: false,
      device_id: null,
      device_name: null,
      expires_at: expiresAt,
    };

    const supabase = getAdminClient();
    const { error } = await supabase
      .from('signage_settings')
      .upsert({
        key: `tv_pair_${code}`,
        value: JSON.stringify(payload),
        updated_at: new Date().toISOString(),
      });

    if (error) throw error;

    return NextResponse.json(
      { success: true, code, expires_in: 600 },
      { headers: CORS_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Could not create pairing code' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
