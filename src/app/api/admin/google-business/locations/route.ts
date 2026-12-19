import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import {
  getValidGbpAccessToken,
  listGbpLocations,
} from '@/lib/google/business-profile';

export const dynamic = 'force-dynamic';

// GET /api/admin/google-business/locations
// Fetches verified Google Business Profile locations accessible by the connected Google account
export async function GET() {
  try {
    const auth = await requireAuth('admin');
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const accessToken = await getValidGbpAccessToken();
    const locations = await listGbpLocations(accessToken);

    return NextResponse.json({
      success: true,
      locations,
    });
  } catch (err: unknown) {
    console.error('[GBP Locations] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ไม่สามารถดึงรายชื่อหมุดจาก Google Business ได้' },
      { status: 500 }
    );
  }
}
