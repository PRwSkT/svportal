import nodemailer from 'nodemailer';
import { getAdminClient } from '@/lib/supabase/admin';
import { broadcastPushNotifications } from '@/lib/notifications/webpush';
import {
  addDaysToDateStr,
  DEFAULT_VISIT_SETTINGS,
  formatSlotLabel,
  getBangkokTodayStr,
  SchoolVisitBooking,
  SchoolVisitSettings,
  VisitSlotConfig,
} from './index';

/**
 * Resolves all relevant SV Portal staff user IDs & push subscriptions who should receive
 * School Visit alerts:
 * - Admins & Executives (app_users.role or personnel.category)
 * - Education Support Staff ("เจ้าหน้าที่สนับสนุนการศึกษา")
 * - Staff assigned `school_visits` or `admin_website`
 * - Staff whose email is listed in `settings.notify_emails`
 */
export async function resolveSchoolVisitStaffRecipients(notifyEmails: string[] = []): Promise<{
  userIds: string[];
  subscriptions: Array<{ endpoint: string; p256dh: string; auth: string }>;
}> {
  const admin = getAdminClient();
  const normalizedNotifyEmails = new Set(
    notifyEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)
  );

  const [{ data: users }, { data: personnelRows }] = await Promise.all([
    admin.from('app_users').select('id, email, role, assigned_features'),
    admin
      .from('personnel')
      .select('user_id, email, category, position_th')
      .eq('is_active', true),
  ]);

  const matchedIds = new Set<string>();

  for (const u of users || []) {
    const role = String(u.role || '').toLowerCase();
    const email = String(u.email || '').trim().toLowerCase();
    const features: string[] = Array.isArray(u.assigned_features) ? u.assigned_features : [];

    if (
      role === 'admin' ||
      role === 'executive' ||
      features.includes('school_visits') ||
      features.includes('admin_website') ||
      (email && normalizedNotifyEmails.has(email))
    ) {
      matchedIds.add(u.id);
    }
  }

  for (const p of personnelRows || []) {
    if (!p.user_id) continue;
    const pos = String(p.position_th || '');
    const cat = String(p.category || '').toLowerCase();
    const email = String(p.email || '').trim().toLowerCase();

    if (
      cat === 'executive' ||
      pos.includes('เจ้าหน้าที่สนับสนุนการศึกษา') ||
      (email && normalizedNotifyEmails.has(email))
    ) {
      matchedIds.add(p.user_id);
    }
  }

  const userIds = Array.from(matchedIds);
  if (userIds.length === 0) {
    return { userIds: [], subscriptions: [] };
  }

  const { data: subs } = await admin
    .from('user_push_subscriptions')
    .select('endpoint, p256dh, auth, user_id')
    .in('user_id', userIds);

  return {
    userIds,
    subscriptions: (subs || []).map((s: any) => ({
      endpoint: s.endpoint,
      p256dh: s.p256dh,
      auth: s.auth,
    })),
  };
}

/**
 * Dispatches BOTH in-app bell notifications (`app_notifications`) and Web Push notifications
 * to all relevant school staff.
 */
async function sendStaffAlert(params: {
  notifyEmails: string[];
  title: string;
  body: string;
  category: 'announcement' | 'reminder' | 'system';
  tag: string;
  sentBy: string;
  metadata?: Record<string, any>;
}): Promise<{ inAppCount: number; pushSent: number }> {
  const admin = getAdminClient();
  const { userIds, subscriptions } = await resolveSchoolVisitStaffRecipients(params.notifyEmails);
  if (userIds.length === 0) {
    return { inAppCount: 0, pushSent: 0 };
  }

  const rows = userIds.map((uid) => ({
    recipient_user_id: uid,
    recipient_role: null,
    title: params.title,
    body: params.body,
    category: params.category,
    action_url: '/admin/school-visits',
    sent_by: params.sentBy,
    metadata: params.metadata || {},
  }));

  const { error: insErr } = await admin.from('app_notifications').insert(rows);
  if (insErr) {
    console.warn('[SchoolVisit Notif] app_notifications insert failed:', insErr.message);
  }

  let pushSent = 0;
  if (subscriptions.length > 0) {
    const pushRes = await broadcastPushNotifications(subscriptions, {
      title: params.title,
      body: params.body,
      url: '/admin/school-visits',
      tag: params.tag,
      data: params.metadata,
    });
    pushSent = pushRes.sent;
  }

  return { inAppCount: insErr ? 0 : rows.length, pushSent };
}

/**
 * 1. Immediate notification to relevant staff when a parent submits a new School Visit booking.
 */
export async function notifyStaffNewSchoolVisit(params: {
  booking: SchoolVisitBooking;
  slot: VisitSlotConfig;
  notifyEmails: string[];
}) {
  const { booking, slot, notifyEmails } = params;
  return sendStaffAlert({
    notifyEmails,
    title: `นัดเยี่ยมชมโรงเรียนใหม่ (${booking.booking_code})`,
    body: `คุณ${booking.parent_name} (${booking.phone}) จองวันที่ ${booking.visit_date} · ${slot.label_th} (${booking.guests_count} ท่าน)`,
    category: 'announcement',
    tag: `school-visit-new-${booking.booking_code}`,
    sentBy: 'school_visit_booking',
    metadata: {
      type: 'school_visit_new',
      booking_id: booking.id,
      booking_code: booking.booking_code,
      visit_date: booking.visit_date,
      slot_id: booking.slot_id,
    },
  });
}

async function sendParentReminderEmail(params: {
  booking: SchoolVisitBooking;
  slot: VisitSlotConfig;
  kind: 'day_before' | 'before_time';
}) {
  const { booking, slot, kind } = params;
  if (!booking.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.email)) return false;

  const gmailUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  if (!gmailUser || !gmailPass) return false;

  const isEn = booking.locale === 'en';
  const isZh = booking.locale === 'zh';
  const slotText = formatSlotLabel(slot, booking.locale);

  const subject =
    kind === 'day_before'
      ? isEn
        ? `Reminder: Your School Visit Tomorrow (${booking.booking_code}) — Somkidvittaya School`
        : isZh
        ? `温馨提醒：明天校园参观预约 (${booking.booking_code}) — Somkidvittaya School`
        : `แจ้งเตือนพรุ่งนี้มีนัดเยี่ยมชมโรงเรียนสมคิดวิทยา (${booking.booking_code})`
      : isEn
      ? `See You Soon: School Visit Today at ${slot.start} — Somkidvittaya School`
      : isZh
      ? `即将开始：今日 ${slot.start} 校园参观 — Somkidvittaya School`
      : `ใกล้ถึงเวลานัดเยี่ยมชมโรงเรียนสมคิดวิทยาวันนี้ เวลา ${slot.start} น.`;

  const bodyText =
    kind === 'day_before'
      ? isEn
        ? `Dear ${booking.parent_name}, this is a gentle reminder of your campus visit tomorrow (${booking.visit_date}, ${slotText}). We look forward to welcoming your family.`
        : isZh
        ? `尊敬的 ${booking.parent_name}，提醒您明天（${booking.visit_date}，${slotText}）的校园参观预约。期待您的莅临。`
        : `เรียนคุณ ${booking.parent_name} แจ้งเตือนนัดเยี่ยมชมโรงเรียนสมคิดวิทยาในวันพรุ่งนี้ (${booking.visit_date}) ${slotText} ทางโรงเรียนยินดีต้อนรับครับ/ค่ะ`
      : isEn
      ? `Dear ${booking.parent_name}, your school visit begins shortly at ${slot.start}. Please arrive at the main reception building (80/5 Lang Wat Pa Pradu Rd., Rayong).`
      : isZh
      ? `尊敬的 ${booking.parent_name}，您的校园参观将于 ${slot.start} 开始，请前往学校主楼接待处签到。`
      : `เรียนคุณ ${booking.parent_name} ใกล้ถึงเวลานัดเยี่ยมชมโรงเรียนสมคิดวิทยาในเวลา ${slot.start} น. แล้วครับ/ค่ะ สามารถติดต่อที่จุดต้อนรับอาคารหลักได้เลย (โทร (+66)38-611251)`;

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: gmailUser, pass: gmailPass },
    });
    await transporter.sendMail({
      from: `"Somkidvittaya School Admissions" <${gmailUser}>`,
      to: booking.email,
      subject,
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#F4F3EE;padding:24px;">
          <div style="max-width:540px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E3DB;border-top:3px solid #6E0D22;border-radius:10px;padding:26px;">
            <div style="font-size:12px;font-weight:600;color:#6E0D22;margin-bottom:6px;">SOMKIDVITTAYA SCHOOL</div>
            <p style="margin:0 0 16px;font-size:14px;color:#1E293B;line-height:1.6;">${bodyText}</p>
            <div style="padding:12px 14px;background:#FAF9F6;border-radius:8px;font-size:13px;color:#334155;">
              <strong>${booking.booking_code}</strong> · ${booking.visit_date} · ${slotText}
            </div>
            <p style="margin:16px 0 0;font-size:12px;color:#64748B;">Tel: (+66)38-611251 · www.somkidvittaya.ac.th</p>
          </div>
        </div>
      `,
    });
    return true;
  } catch (err) {
    console.warn('[SchoolVisit Reminder] Parent email failed:', err);
    return false;
  }
}

/**
 * 2 & 3. Scheduled Reminder Dispatcher:
 * - `day_before`: reminds staff (in-app + Web Push) & parents (email) on the day before the visit (from 09:00 ICT onwards, once per booking).
 * - `before_time`: reminds staff (in-app + Web Push) & parents (email) within 90 minutes before the visit's start time on visit day (once per booking).
 */
export async function dispatchSchoolVisitReminders(options?: { dryRun?: boolean }) {
  const admin = getAdminClient();
  const dryRun = Boolean(options?.dryRun);

  // Current Bangkok time
  const nowUtc = new Date();
  const bkkNow = new Date(nowUtc.getTime() + 7 * 60 * 60 * 1000);
  const todayStr = getBangkokTodayStr();
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const bkkHour = bkkNow.getUTCHours();
  const bkkMinutesNow = bkkHour * 60 + bkkNow.getUTCMinutes();

  const { data: settingsRow } = await admin
    .from('school_visit_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  const settings: SchoolVisitSettings = settingsRow
    ? {
        ...DEFAULT_VISIT_SETTINGS,
        ...settingsRow,
        slots: Array.isArray(settingsRow.slots) ? settingsRow.slots : DEFAULT_VISIT_SETTINGS.slots,
        notify_emails: Array.isArray(settingsRow.notify_emails)
          ? settingsRow.notify_emails
          : DEFAULT_VISIT_SETTINGS.notify_emails,
      }
    : DEFAULT_VISIT_SETTINGS;

  const slotMap = new Map<string, VisitSlotConfig>(settings.slots.map((s) => [s.id, s]));

  // Fetch today's and tomorrow's active bookings
  const { data: bookings, error } = await admin
    .from('school_visit_bookings')
    .select('*')
    .in('visit_date', [todayStr, tomorrowStr])
    .in('status', ['pending', 'confirmed']);

  if (error) throw error;

  const summary = {
    todayBangkok: todayStr,
    tomorrowBangkok: tomorrowStr,
    bkkTime: `${String(bkkHour).padStart(2, '0')}:${String(bkkNow.getUTCMinutes()).padStart(2, '0')}`,
    dayBeforeSent: 0,
    beforeTimeSent: 0,
    dryRun,
  };

  for (const raw of bookings || []) {
    const booking = raw as SchoolVisitBooking & {
      reminded_day_before_at?: string | null;
      reminded_before_time_at?: string | null;
    };
    const slot = slotMap.get(booking.slot_id) || {
      id: booking.slot_id,
      start: '09:30',
      end: '11:00',
      label_th: booking.slot_label,
      label_en: booking.slot_label,
      label_zh: booking.slot_label,
      max_families: 3,
      enabled: true,
    };

    // A) Day-before reminder: send once on the day before (starting from 15:00 ICT so staff prep for tomorrow)
    if (
      booking.visit_date === tomorrowStr &&
      !booking.reminded_day_before_at &&
      bkkHour >= 15
    ) {
      summary.dayBeforeSent += 1;
      if (!dryRun) {
        await sendStaffAlert({
          notifyEmails: settings.notify_emails,
          title: `พรุ่งนี้มีนัดเยี่ยมชมโรงเรียน (${booking.booking_code})`,
          body: `พรุ่งนี้ (${booking.visit_date}) ${slot.label_th} · คุณ${booking.parent_name} (${booking.guests_count} ท่าน · โทร ${booking.phone})`,
          category: 'reminder',
          tag: `school-visit-day-before-${booking.booking_code}`,
          sentBy: 'school_visit_reminder_cron',
          metadata: {
            type: 'school_visit_day_before',
            booking_id: booking.id,
            booking_code: booking.booking_code,
          },
        });
        await sendParentReminderEmail({ booking, slot, kind: 'day_before' });
        await admin
          .from('school_visit_bookings')
          .update({ reminded_day_before_at: new Date().toISOString() })
          .eq('id', booking.id);
      }
    }

    // B) Before-time reminder: on visit day, within 90 minutes before slot start time (and not past start time + 15m)
    if (booking.visit_date === todayStr && !booking.reminded_before_time_at) {
      const [sh, sm] = String(slot.start || '09:30').split(':').map(Number);
      const slotStartMins = (sh || 9) * 60 + (sm || 30);
      const minsUntilStart = slotStartMins - bkkMinutesNow;

      if (minsUntilStart <= 90 && minsUntilStart >= -15) {
        summary.beforeTimeSent += 1;
        if (!dryRun) {
          await sendStaffAlert({
            notifyEmails: settings.notify_emails,
            title: `ใกล้ถึงเวลานัดเยี่ยมชมโรงเรียน (${slot.start} น.)`,
            body: `เวลา ${slot.start} น. วันนี้ · คุณ${booking.parent_name} (${booking.guests_count} ท่าน · โทร ${booking.phone}) รหัส ${booking.booking_code}`,
            category: 'reminder',
            tag: `school-visit-before-time-${booking.booking_code}`,
            sentBy: 'school_visit_reminder_cron',
            metadata: {
              type: 'school_visit_before_time',
              booking_id: booking.id,
              booking_code: booking.booking_code,
            },
          });
          await sendParentReminderEmail({ booking, slot, kind: 'before_time' });
          await admin
            .from('school_visit_bookings')
            .update({ reminded_before_time_at: new Date().toISOString() })
            .eq('id', booking.id);
        }
      }
    }
  }

  return summary;
}
