import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { syncHoursToGoogleBusiness } from '@/lib/google/business-profile';

export const dynamic = 'force-dynamic';

// POST /api/admin/google-business/sync
// Body: { validateOnly?: boolean, includeRegularHours?: boolean, includeSpecialHours?: boolean }
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuth('admin');
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json().catch(() => ({}));
    const result = await syncHoursToGoogleBusiness({
      includeRegularHours: body.includeRegularHours !== false,
      includeSpecialHours: body.includeSpecialHours !== false,
      validateOnly: Boolean(body.validateOnly),
      triggeredBy: auth.user?.email || auth.appUser?.full_name || 'admin',
      actionName: body.validateOnly ? 'validate_hours' : 'sync_hours',
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    console.error('[GBP Sync] Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'ไม่สามารถซิงก์ข้อมูลไปยัง Google Business ได้' },
      { status: 500 }
    );
  }
}
