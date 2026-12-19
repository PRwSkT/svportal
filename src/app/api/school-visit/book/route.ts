import { NextRequest } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import {
  addDaysToDateStr,
  buildCorsHeaders,
  buildGoogleCalendarUrl,
  buildVisitIcs,
  corsJson,
  DEFAULT_VISIT_SETTINGS,
  formatSlotLabel,
  generateBookingCode,
  getBangkokTodayStr,
  SchoolVisitBooking,
  SchoolVisitSettings,
  sendSchoolVisitEmails,
  VisitLocale,
} from '@/lib/school-visit';
import { notifyStaffNewSchoolVisit } from '@/lib/school-visit/notifications';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const visitDate = String(body?.visit_date || '').trim();
    const slotId = String(body?.slot_id || '').trim();
    const parentName = String(body?.parent_name || '').trim();
    const phone = String(body?.phone || '').trim();
    const email = String(body?.email || '').trim() || null;
    const lineId = String(body?.line_id || '').trim() || null;
    const studentName = String(body?.student_name || '').trim() || null;
    const studentAgeOrGrade = String(body?.student_age_or_grade || '').trim() || null;
    const interestedLevel = String(body?.interested_level || 'kindergarten').trim();
    const academicYear = String(body?.academic_year || '').trim() || null;
    const guestsCount = Math.max(1, Math.min(10, Number(body?.guests_count) || 2));
    const notes = String(body?.notes || '').trim().slice(0, 1000) || null;
    const locale: VisitLocale =
      body?.locale === 'en' || body?.locale === 'zh' ? body.locale : 'th';

    if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || !slotId || !parentName || !phone) {
      return corsJson(
        req,
        {
          error:
            locale === 'en'
              ? 'Please complete all required fields (date, session, parent name, and phone number).'
              : locale === 'zh'
              ? '请完整填写必填项目（日期、时段、家长姓名及联系电话）。'
              : 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (วันที่, รอบเวลา, ชื่อผู้ปกครอง และเบอร์โทรศัพท์)',
        },
        400
      );
    }

    const supabase = getAdminClient();

    // 1. Load settings
    const { data: settingsRow } = await supabase
      .from('school_visit_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const settings: SchoolVisitSettings = settingsRow
      ? {
          ...DEFAULT_VISIT_SETTINGS,
          ...settingsRow,
          slots: Array.isArray(settingsRow.slots) ? settingsRow.slots : DEFAULT_VISIT_SETTINGS.slots,
          open_weekdays: Array.isArray(settingsRow.open_weekdays)
            ? settingsRow.open_weekdays
            : DEFAULT_VISIT_SETTINGS.open_weekdays,
          blackout_dates: Array.isArray(settingsRow.blackout_dates) ? settingsRow.blackout_dates : [],
          notify_emails: Array.isArray(settingsRow.notify_emails)
            ? settingsRow.notify_emails
            : DEFAULT_VISIT_SETTINGS.notify_emails,
        }
      : DEFAULT_VISIT_SETTINGS;

    // 2. Validate date window, weekday, blackout, and slot
    const today = getBangkokTodayStr();
    const minDate = addDaysToDateStr(today, settings.min_notice_days);
    const maxDate = addDaysToDateStr(today, settings.max_advance_days);
    const dow = new Date(`${visitDate}T00:00:00Z`).getUTCDay();

    if (
      visitDate < minDate ||
      visitDate > maxDate ||
      !settings.open_weekdays.includes(dow) ||
      settings.blackout_dates.includes(visitDate)
    ) {
      return corsJson(
        req,
        {
          error:
            locale === 'en'
              ? 'The selected date is not available for school visits.'
              : locale === 'zh'
              ? '所选日期暂不开放校园参观。'
              : 'วันที่เลือกไม่เปิดรับนัดเยี่ยมชม กรุณาเลือกวันอื่น',
        },
        400
      );
    }

    const slot = settings.slots.find((s) => s.id === slotId && s.enabled !== false);
    if (!slot) {
      return corsJson(req, { error: 'Invalid time slot' }, 400);
    }

    // 3. Verify remaining capacity
    const { count: existingCount } = await supabase
      .from('school_visit_bookings')
      .select('id', { count: 'exact', head: true })
      .eq('visit_date', visitDate)
      .eq('slot_id', slotId)
      .neq('status', 'cancelled');

    if ((existingCount || 0) >= (slot.max_families || 3)) {
      return corsJson(
        req,
        {
          error:
            locale === 'en'
              ? 'This session is now full. Please select another time slot or date.'
              : locale === 'zh'
              ? '该时段预约已满，请选择其他时段或日期。'
              : 'รอบเวลาที่เลือกเต็มแล้ว กรุณาเลือกรอบเวลาหรือวันอื่น',
        },
        409
      );
    }

    // 4. Insert booking
    const bookingCode = generateBookingCode(visitDate);
    const { data: inserted, error: insErr } = await supabase
      .from('school_visit_bookings')
      .insert([
        {
          booking_code: bookingCode,
          visit_date: visitDate,
          slot_id: slot.id,
          slot_label: slot.label_th,
          parent_name: parentName,
          phone,
          email,
          line_id: lineId,
          student_name: studentName,
          student_age_or_grade: studentAgeOrGrade,
          interested_level: interestedLevel,
          academic_year: academicYear,
          guests_count: guestsCount,
          notes,
          locale,
          status: 'pending',
          admissions_stage: 'new',
        },
      ])
      .select('*')
      .single();

    if (insErr || !inserted) {
      throw insErr || new Error('Failed to create booking');
    }

    const booking = inserted as SchoolVisitBooking;
    const icsContent = buildVisitIcs({
      bookingCode: booking.booking_code,
      visitDate: booking.visit_date,
      startTime: slot.start,
      endTime: slot.end,
      parentName: booking.parent_name,
      studentName: booking.student_name,
      locale,
    });

    const googleCalendarUrl = buildGoogleCalendarUrl({
      bookingCode: booking.booking_code,
      visitDate: booking.visit_date,
      startTime: slot.start,
      endTime: slot.end,
      locale,
    });

    // 5. Send confirmation/staff emails AND immediate in-app + Web Push notifications to relevant staff
    const [emailResult] = await Promise.all([
      sendSchoolVisitEmails({
        booking,
        slot,
        icsContent,
        notifyEmails: settings.notify_emails,
      }),
      notifyStaffNewSchoolVisit({
        booking,
        slot,
        notifyEmails: settings.notify_emails,
      }).catch((err) => {
        console.warn('[SchoolVisit] Staff push/in-app notif failed:', err);
        return null;
      }),
    ]);

    return corsJson(req, {
      success: true,
      booking: {
        booking_code: booking.booking_code,
        visit_date: booking.visit_date,
        slot_id: booking.slot_id,
        slot_label: formatSlotLabel(slot, locale),
        start_time: slot.start,
        end_time: slot.end,
        parent_name: booking.parent_name,
        guests_count: booking.guests_count,
        status: booking.status,
      },
      icsContent,
      googleCalendarUrl,
      emailSent: emailResult.parentSent,
    });
  } catch (err: any) {
    console.error('[SchoolVisit Book] error:', err);
    return corsJson(req, { error: err?.message || 'Booking failed' }, 500);
  }
}
