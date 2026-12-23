import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code: rawCode } = await context.params;
    const code = String(rawCode || '').replace(/\D/g, '');
    if (code.length !== 6) {
      return NextResponse.json(
        { success: false, error: 'Invalid pairing code' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const supabase = getAdminClient();
    const { data: row } = await supabase
      .from('signage_settings')
      .select('value')
      .eq('key', `tv_pair_${code}`)
      .maybeSingle();

    if (!row?.value) {
      return NextResponse.json(
        { success: false, error: 'Pairing code expired or not found' },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    const session = JSON.parse(row.value);
    if (session.expires_at && Date.now() > session.expires_at) {
      return NextResponse.json(
        { success: false, error: 'Pairing code expired' },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        paired: Boolean(session.paired),
        device_id: session.device_id || null,
        device_name: session.device_name || null,
      },
      { headers: CORS_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to check pairing status' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
