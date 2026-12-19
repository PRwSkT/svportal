import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { getAdminClient } from '@/lib/supabase/admin';
import {
  exchangeCodeForTokens,
  encryptToken,
  recordGbpSyncLog,
} from '@/lib/google/business-profile';

export const dynamic = 'force-dynamic';

// GET /api/admin/google-business/oauth/callback
export async function GET(req: NextRequest) {
  const targetUrl = new URL('/admin/google-business', req.nextUrl.origin);

  try {
    const auth = await requireAuth('admin');
    if (auth.error) {
      targetUrl.searchParams.set('error', 'กรุณาเข้าสู่ระบบผู้ดูแลระบบก่อนเชื่อมต่อ Google Business');
      return NextResponse.redirect(targetUrl);
    }

    const oauthError = req.nextUrl.searchParams.get('error');
    if (oauthError) {
      targetUrl.searchParams.set('error', `Google ปฏิเสธการเชื่อมต่อ: ${oauthError}`);
      return NextResponse.redirect(targetUrl);
    }

    const code = req.nextUrl.searchParams.get('code');
    const state = req.nextUrl.searchParams.get('state');
    const cookieState = req.cookies.get('gbp_oauth_state')?.value;

    if (!code || !state || !cookieState || state !== cookieState) {
      targetUrl.searchParams.set('error', 'OAuth state ไม่ถูกต้องหรือหมดอายุ กรุณาลองเชื่อมต่อใหม่อีกครั้ง');
      return NextResponse.redirect(targetUrl);
    }

    const tokens = await exchangeCodeForTokens(code, req.nextUrl.origin);
    const expiresAt = new Date(Date.now() + tokens.expires_in * 1000).toISOString();

    const updatePayload: Record<string, unknown> = {
      id: 1,
      is_connected: true,
      connected_email: tokens.email || null,
      connected_at: new Date().toISOString(),
      encrypted_access_token: encryptToken(tokens.access_token),
      token_expires_at: expiresAt,
      updated_by: auth.user?.email || auth.appUser?.full_name || 'admin',
      updated_at: new Date().toISOString(),
    };

    if (tokens.refresh_token) {
      updatePayload.encrypted_refresh_token = encryptToken(tokens.refresh_token);
    }

    const supabase = getAdminClient();
    const { error } = await supabase
      .from('google_business_settings')
      .upsert(updatePayload, { onConflict: 'id' });

    if (error) throw error;

    await recordGbpSyncLog({
      action: 'connect',
      status: 'success',
      summary: `เชื่อมต่อบัญชี Google Business (${tokens.email || 'ไม่ระบุอีเมล'}) เรียบร้อย`,
      triggeredBy: auth.user?.email || auth.appUser?.full_name || 'admin',
    });

    targetUrl.searchParams.set('connected', '1');
    const res = NextResponse.redirect(targetUrl);
    res.cookies.delete('gbp_oauth_state');
    return res;
  } catch (err: unknown) {
    console.error('[GBP OAuth Callback] Error:', err);
    const errMsg = err instanceof Error ? err.message : 'OAuth callback failed';
    await recordGbpSyncLog({
      action: 'connect',
      status: 'error',
      summary: errMsg,
    });
    targetUrl.searchParams.set('error', err instanceof Error ? err.message : 'เชื่อมต่อบัญชี Google Business ไม่สำเร็จ');
    const res = NextResponse.redirect(targetUrl);
    res.cookies.delete('gbp_oauth_state');
    return res;
  }
}
