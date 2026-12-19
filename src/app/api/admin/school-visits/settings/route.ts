import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/auth';
import { getAdminClient } from '@/lib/supabase/admin';
import { DEFAULT_VISIT_SETTINGS } from '@/lib/school-visit';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const supabase = getAdminClient();
  const { data } = await supabase.from('school_visit_settings').select('*').eq('id', 1).maybeSingle();
  return NextResponse.json({ settings: data || DEFAULT_VISIT_SETTINGS });
}

export async function PATCH(req: NextRequest) {
  const user = await getServerUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    const supabase = getAdminClient();

    const payload = {
      id: 1,
      slots: Array.isArray(body.slots) ? body.slots : DEFAULT_VISIT_SETTINGS.slots,
      open_weekdays: Array.isArray(body.open_weekdays)
        ? body.open_weekdays.map(Number)
        : DEFAULT_VISIT_SETTINGS.open_weekdays,
      min_notice_days: Math.max(0, Math.min(30, Number(body.min_notice_days) ?? 1)),
      max_advance_days: Math.max(7, Math.min(180, Number(body.max_advance_days) ?? 60)),
      blackout_dates: Array.isArray(body.blackout_dates)
        ? body.blackout_dates.map((s: string) => String(s).trim()).filter((s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s))
        : [],
      notify_emails: Array.isArray(body.notify_emails)
        ? body.notify_emails.map((s: string) => String(s).trim()).filter(Boolean)
        : DEFAULT_VISIT_SETTINGS.notify_emails,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('school_visit_settings')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error) throw error;
    return NextResponse.json({ success: true, settings: data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save settings' }, { status: 500 });
  }
}
