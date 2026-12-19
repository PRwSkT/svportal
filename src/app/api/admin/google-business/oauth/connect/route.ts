import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { buildGbpAuthUrl, isGbpOAuthConfigured } from '@/lib/google/business-profile';

export const dynamic = 'force-dynamic';

// GET /api/admin/google-business/oauth/connect
export async function GET(req: NextRequest) {
  const auth = await requireAuth('admin');
  if (auth.error) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isGbpOAuthConfigured()) {
    const redirectUrl = new URL('/admin/google-business', req.nextUrl.origin);
    redirectUrl.searchParams.set(
      'error',
      'ยังไม่ได้ตั้งค่า GOOGLE_BUSINESS_CLIENT_ID และ GOOGLE_BUSINESS_CLIENT_SECRET ใน Environment Variables'
    );
    return NextResponse.redirect(redirectUrl);
  }

  const state = crypto.randomBytes(24).toString('hex');
  const authUrl = buildGbpAuthUrl(req.nextUrl.origin, state);

  const response = NextResponse.redirect(authUrl);
  response.cookies.set('gbp_oauth_state', state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600, // 10 minutes
  });
  return response;
}
