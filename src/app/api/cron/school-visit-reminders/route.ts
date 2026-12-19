import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/auth';
import { dispatchSchoolVisitReminders } from '@/lib/school-visit/notifications';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function getEffectiveCronToken(): string | null {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const svcKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!svcKey) return null;
  return crypto
    .createHmac('sha256', svcKey)
    .update('svportal-school-visit-reminders-cron')
    .digest('hex');
}

async function handleRequest(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    const cronToken = getEffectiveCronToken();
    const expectedHeader = cronToken ? `Bearer ${cronToken}` : null;
    const hasValidCronSecret = Boolean(
      authHeader &&
        expectedHeader &&
        Buffer.byteLength(authHeader) === Buffer.byteLength(expectedHeader) &&
        crypto.timingSafeEqual(Buffer.from(authHeader), Buffer.from(expectedHeader))
    );

    if (!hasValidCronSecret) {
      const user = await getServerUser();
      if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    const { searchParams } = new URL(request.url);
    const dryRun = searchParams.get('dryRun') === 'true';

    const result = await dispatchSchoolVisitReminders({ dryRun });
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    console.error('[SchoolVisit Reminders Cron] error:', err);
    return NextResponse.json({ error: err?.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handleRequest(request);
}

export async function POST(request: Request) {
  return handleRequest(request);
}
