import nodemailer from 'nodemailer';
import { NextRequest, NextResponse } from 'next/server';

export type VisitLocale = 'th' | 'en' | 'zh';
export type VisitStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
export type AdmissionsStage = 'new' | 'interested' | 'considering' | 'applied' | 'enrolled' | 'declined';

export interface VisitSlotConfig {
  id: string;
  start: string; // HH:mm
  end: string;   // HH:mm
  label_th: string;
  label_en: string;
  label_zh: string;
  max_families: number;
  enabled: boolean;
}

export interface SchoolVisitSettings {
  id: number;
  slots: VisitSlotConfig[];
  open_weekdays: number[]; // 0=Sun..6=Sat
  min_notice_days: number;
  max_advance_days: number;
  blackout_dates: string[]; // YYYY-MM-DD
  notify_emails: string[];
  updated_at?: string;
}

export interface SchoolVisitBooking {
  id: string;
  booking_code: string;
  visit_date: string; // YYYY-MM-DD
  slot_id: string;
  slot_label: string;
  parent_name: string;
  phone: string;
  email: string | null;
  line_id: string | null;
  student_name: string | null;
  student_age_or_grade: string | null;
  interested_level: string;
  academic_year: string | null;
  guests_count: number;
  notes: string | null;
  locale: VisitLocale;
  status: VisitStatus;
  admissions_stage: AdmissionsStage;
  staff_notes: string | null;
  confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

export const DEFAULT_VISIT_SETTINGS: SchoolVisitSettings = {
  id: 1,
  slots: [
    {
      id: 'morning',
      start: '09:30',
      end: '11:00',
      label_th: 'รอบเช้า (09:30 – 11:00 น.)',
      label_en: 'Morning Session (09:30 – 11:00)',
      label_zh: '上午场 (09:30 – 11:00)',
      max_families: 3,
      enabled: true,
    },
    {
      id: 'afternoon',
      start: '13:30',
      end: '15:00',
      label_th: 'รอบบ่าย (13:30 – 15:00 น.)',
      label_en: 'Afternoon Session (13:30 – 15:00)',
      label_zh: '下午场 (13:30 – 15:00)',
      max_families: 3,
      enabled: true,
    },
  ],
  open_weekdays: [1, 2, 3, 4, 5],
  min_notice_days: 1,
  max_advance_days: 60,
  blackout_dates: [],
  notify_emails: ['mail@somkidvittaya.ac.th'],
};

const ALLOWED_ORIGINS = [
  'https://www.somkidvittaya.ac.th',
  'https://somkidvittaya.ac.th',
  'https://sv-portal.somkidvittaya.ac.th',
];

export function buildCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const isAllowed =
    ALLOWED_ORIGINS.includes(origin) ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
    origin.endsWith('.netlify.app');

  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : 'https://www.somkidvittaya.ac.th',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

export function corsJson(req: NextRequest, data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: buildCorsHeaders(req) });
}

export function generateBookingCode(visitDate: string): string {
  const compact = visitDate.replace(/-/g, '');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SVV-${compact}-${rand}`;
}

export function getBangkokTodayStr(): string {
  const now = new Date();
  const bkk = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().slice(0, 10);
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatSlotLabel(slot: VisitSlotConfig, locale: VisitLocale): string {
  if (locale === 'en') return slot.label_en || `${slot.start} – ${slot.end}`;
  if (locale === 'zh') return slot.label_zh || `${slot.start} – ${slot.end}`;
  return slot.label_th || `${slot.start} – ${slot.end}`;
}

/**
 * Generates an RFC 5545 .ics calendar invite for a School Visit booking (Asia/Bangkok)
 */
export function buildVisitIcs(params: {
  bookingCode: string;
  visitDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  parentName: string;
  studentName?: string | null;
  locale: VisitLocale;
}): string {
  const { bookingCode, visitDate, startTime, endTime, parentName, studentName, locale } = params;
  const datePart = visitDate.replace(/-/g, '');
  const startPart = `${startTime.replace(':', '')}00`;
  const endPart = `${endTime.replace(':', '')}00`;
  const nowUtc = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  const summary =
    locale === 'en'
      ? 'School Visit — Somkidvittaya School'
      : locale === 'zh'
      ? '校园参观预约 — Somkidvittaya School'
      : 'นัดเยี่ยมชมโรงเรียนสมคิดวิทยา (School Visit)';

  const desc =
    locale === 'en'
      ? `Booking Code: ${bookingCode}\\nVisitor: ${parentName}${studentName ? `\\nStudent: ${studentName}` : ''}\\nTel: (+66)38-611251\\nhttps://www.somkidvittaya.ac.th`
      : locale === 'zh'
      ? `预约编号：${bookingCode}\\n访客：${parentName}${studentName ? `\\n学生：${studentName}` : ''}\\n电话：(+66)38-611251\\nhttps://www.somkidvittaya.ac.th`
      : `รหัสการจอง: ${bookingCode}\\nผู้ติดต่อ: ${parentName}${studentName ? `\\nนักเรียน: ${studentName}` : ''}\\nโทร: (+66)38-611251\\nhttps://www.somkidvittaya.ac.th`;

  const location = 'Somkidvittaya School, 80/5 Lang Wat Pa Pradu Rd., Tha Pradu, Mueang Rayong, Rayong 21000, Thailand';

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Somkidvittaya School//School Visit//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${bookingCode}@somkidvittaya.ac.th`,
    `DTSTAMP:${nowUtc}`,
    `DTSTART;TZID=Asia/Bangkok:${datePart}T${startPart}`,
    `DTEND;TZID=Asia/Bangkok:${datePart}T${endPart}`,
    `SUMMARY:${summary}`,
    `LOCATION:${location}`,
    `DESCRIPTION:${desc}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function buildGoogleCalendarUrl(params: {
  bookingCode: string;
  visitDate: string;
  startTime: string;
  endTime: string;
  locale: VisitLocale;
}): string {
  const { bookingCode, visitDate, startTime, endTime, locale } = params;
  // Convert ICT (+07:00) to UTC for Google Calendar link
  const startIso = new Date(`${visitDate}T${startTime}:00+07:00`)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const endIso = new Date(`${visitDate}T${endTime}:00+07:00`)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');

  const text =
    locale === 'en'
      ? 'School Visit — Somkidvittaya School'
      : locale === 'zh'
      ? '校园参观 — Somkidvittaya School'
      : 'นัดเยี่ยมชมโรงเรียนสมคิดวิทยา';

  const details = `Booking Code: ${bookingCode} | Tel: (+66)38-611251`;
  const location = 'Somkidvittaya School, 80/5 Lang Wat Pa Pradu Rd., Mueang Rayong, Rayong 21000';

  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text,
    dates: `${startIso}/${endIso}`,
    details,
    location,
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export async function sendSchoolVisitEmails(params: {
  booking: SchoolVisitBooking;
  slot: VisitSlotConfig;
  icsContent: string;
  notifyEmails: string[];
}): Promise<{ parentSent: boolean; staffSent: boolean }> {
  const gmailUser = process.env.GMAIL_USER || process.env.SMTP_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;
  if (!gmailUser || !gmailPass) {
    return { parentSent: false, staffSent: false };
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: gmailUser, pass: gmailPass },
  });

  const { booking, slot, icsContent, notifyEmails } = params;
  let parentSent = false;
  let staffSent = false;

  // 1. Parent confirmation email with .ics invite
  if (booking.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.email)) {
    const isEn = booking.locale === 'en';
    const isZh = booking.locale === 'zh';
    const subject = isEn
      ? `School Visit Booking Received (${booking.booking_code}) — Somkidvittaya School`
      : isZh
      ? `校园参观预约已收到 (${booking.booking_code}) — Somkidvittaya School`
      : `ยืนยันการรับนัดเยี่ยมชมโรงเรียนสมคิดวิทยา (${booking.booking_code})`;

    const heading = isEn
      ? 'Your School Visit Request Has Been Received'
      : isZh
      ? '我们已收到您的校园参观预约'
      : 'ได้รับคำขอนัดเยี่ยมชมโรงเรียนเรียบร้อยแล้ว';

    const intro = isEn
      ? `Dear ${booking.parent_name}, thank you for scheduling a campus visit at Somkidvittaya School. Our Admissions team will review and confirm your appointment shortly.`
      : isZh
      ? `尊敬的 ${booking.parent_name}，感谢您预约参观 Somkidvittaya School。我们的招生团队将尽快与您确认预约详情。`
      : `เรียนคุณ ${booking.parent_name} ขอขอบพระคุณที่นัดหมายเยี่ยมชมโรงเรียนสมคิดวิทยา เจ้าหน้าที่ฝ่ายรับสมัครจะตรวจสอบและยืนยันนัดหมายให้ท่านโดยเร็วที่สุด`;

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#F4F3EE; padding:24px;">
        <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:1px solid #E5E3DB; border-top:3px solid #6E0D22; border-radius:10px; padding:28px;">
          <div style="font-size:12px; font-weight:600; color:#6E0D22; letter-spacing:0.04em; margin-bottom:6px;">SOMKIDVITTAYA SCHOOL</div>
          <h2 style="margin:0 0 12px; color:#173D66; font-size:20px; line-height:1.35;">${heading}</h2>
          <p style="margin:0 0 20px; color:#475569; font-size:14px; line-height:1.6;">${intro}</p>
          <table style="width:100%; border-collapse:collapse; font-size:13.5px; color:#1E293B; margin-bottom:20px;">
            <tr><td style="padding:8px 0; border-bottom:1px solid #F1F5F9; color:#64748B; width:140px;">Booking Code</td><td style="padding:8px 0; border-bottom:1px solid #F1F5F9; font-weight:700; color:#173D66;">${booking.booking_code}</td></tr>
            <tr><td style="padding:8px 0; border-bottom:1px solid #F1F5F9; color:#64748B;">Date</td><td style="padding:8px 0; border-bottom:1px solid #F1F5F9; font-weight:600;">${booking.visit_date}</td></tr>
            <tr><td style="padding:8px 0; border-bottom:1px solid #F1F5F9; color:#64748B;">Session</td><td style="padding:8px 0; border-bottom:1px solid #F1F5F9;">${formatSlotLabel(slot, booking.locale)}</td></tr>
            <tr><td style="padding:8px 0; border-bottom:1px solid #F1F5F9; color:#64748B;">Guests</td><td style="padding:8px 0; border-bottom:1px solid #F1F5F9;">${booking.guests_count}</td></tr>
            <tr><td style="padding:8px 0; color:#64748B;">Location</td><td style="padding:8px 0;">80/5 Lang Wat Pa Pradu Rd., Mueang Rayong, Rayong 21000</td></tr>
          </table>
          <p style="margin:0; font-size:12px; color:#64748B;">Tel: (+66)38-611251 · Email: mail@somkidvittaya.ac.th · www.somkidvittaya.ac.th</p>
        </div>
      </div>
    `;

    try {
      await transporter.sendMail({
        from: `"Somkidvittaya School Admissions" <${gmailUser}>`,
        to: booking.email,
        subject,
        html,
        attachments: [
          {
            filename: `${booking.booking_code}.ics`,
            content: icsContent,
            contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
          },
        ],
      });
      parentSent = true;
    } catch (err) {
      console.warn('[SchoolVisit] Parent email failed:', err);
    }
  }

  // 2. Staff notification email
  const validStaffEmails = (notifyEmails || []).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()));
  if (validStaffEmails.length > 0) {
    const staffHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding:20px; background:#F4F3EE;">
        <div style="max-width:560px; margin:0 auto; background:#FFFFFF; border:1px solid #E5E3DB; border-top:3px solid #173D66; border-radius:10px; padding:24px;">
          <h3 style="margin:0 0 12px; color:#173D66;">มีคำขอนัดเยี่ยมชมโรงเรียนใหม่ (${booking.booking_code})</h3>
          <p style="margin:0 0 14px; font-size:14px; color:#334155;">
            <strong>วันที่:</strong> ${booking.visit_date} · ${slot.label_th}<br/>
            <strong>ผู้ปกครอง:</strong> ${booking.parent_name} (${booking.phone})<br/>
            ${booking.email ? `<strong>อีเมล:</strong> ${booking.email}<br/>` : ''}
            ${booking.line_id ? `<strong>LINE ID:</strong> ${booking.line_id}<br/>` : ''}
            <strong>ระดับชั้นที่สนใจ:</strong> ${booking.interested_level}${booking.student_name ? ` (${booking.student_name})` : ''}<br/>
            <strong>จำนวนผู้เข้าชม:</strong> ${booking.guests_count} ท่าน
            ${booking.notes ? `<br/><strong>หมายเหตุ:</strong> ${booking.notes}` : ''}
          </p>
          <a href="https://sv-portal.somkidvittaya.ac.th/admin/school-visits" style="display:inline-block; background:#6E0D22; color:#FFFFFF; text-decoration:none; padding:10px 18px; border-radius:8px; font-size:13px; font-weight:600;">จัดการนัดเยี่ยมชมใน SV Portal</a>
        </div>
      </div>
    `;
    try {
      await transporter.sendMail({
        from: `"SV Portal School Visit" <${gmailUser}>`,
        to: validStaffEmails.join(', '),
        subject: `[School Visit] นัดเยี่ยมชมใหม่ ${booking.visit_date} — ${booking.parent_name} (${booking.booking_code})`,
        html: staffHtml,
      });
      staffSent = true;
    } catch (err) {
      console.warn('[SchoolVisit] Staff email failed:', err);
    }
  }

  return { parentSent, staffSent };
}
