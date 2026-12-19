import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/auth';
import { getAdminClient } from '@/lib/supabase/admin';
import { DEFAULT_VISIT_SETTINGS } from '@/lib/school-visit';

export const dynamic = 'force-dynamic';

async function requireStaff() {
  const user = await getServerUser();
  if (!user) return null;
  return user;
}

export async function GET(req: NextRequest) {
  const user = await requireStaff();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getAdminClient();
  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || 'all';

  let query = supabase
    .from('school_visit_bookings')
    .select('*')
    .order('visit_date', { ascending: true })
    .order('created_at', { ascending: false });

  if (status !== 'all') {
    query = query.eq('status', status);
  }

  const [{ data: bookings, error: bErr }, { data: settingsRow }] = await Promise.all([
    query,
    supabase.from('school_visit_settings').select('*').eq('id', 1).maybeSingle(),
  ]);

  if (bErr) {
    return NextResponse.json({ error: bErr.message }, { status: 500 });
  }

  return NextResponse.json({
    bookings: bookings || [],
    settings: settingsRow || DEFAULT_VISIT_SETTINGS,
  });
}

export async function PATCH(req: NextRequest) {
  const user = await requireStaff();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { id, status, admissions_stage, staff_notes, visit_date, slot_id, slot_label } = body;
    if (!id) {
      return NextResponse.json({ error: 'Missing booking id' }, { status: 400 });
    }

    const patch: Record<string, any> = { updated_at: new Date().toISOString() };
    if (status) {
      patch.status = status;
      if (status === 'confirmed') patch.confirmed_at = new Date().toISOString();
    }
    if (admissions_stage) patch.admissions_stage = admissions_stage;
    if (staff_notes !== undefined) patch.staff_notes = staff_notes;
    if (visit_date) patch.visit_date = visit_date;
    if (slot_id) patch.slot_id = slot_id;
    if (slot_label) patch.slot_label = slot_label;

    const supabase = getAdminClient();
    const { data, error } = await supabase
      .from('school_visit_bookings')
      .update(patch)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;
    return NextResponse.json({ success: true, booking: data });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Update failed' }, { status: 500 });
  }
}
