import crypto from 'crypto';
import { getAdminClient } from '@/lib/supabase/admin';

// ============================================================================
// Types
// ============================================================================

export type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

export interface RegularHourDay {
  day: DayOfWeek;
  isOpen: boolean;
  openTime: string;  // 'HH:mm'
  closeTime: string; // 'HH:mm'
}

export interface CustomSpecialHour {
  id: string;
  title: string;
  startDate: string; // 'YYYY-MM-DD'
  endDate: string;   // 'YYYY-MM-DD'
  closed: boolean;
  openTime?: string;  // 'HH:mm' (required if closed === false)
  closeTime?: string; // 'HH:mm' (required if closed === false)
}

export interface CalendarHolidayItem {
  id: string;
  title_th: string;
  start_date: string;
  end_date: string;
  category: string;
  is_holiday: boolean;
}

export interface GoogleBusinessSettingsRow {
  id: number;
  is_connected: boolean;
  connected_email: string | null;
  connected_at: string | null;
  encrypted_refresh_token: string | null;
  encrypted_access_token: string | null;
  token_expires_at: string | null;
  account_name: string | null;
  account_display_name: string | null;
  location_name: string | null;
  location_title: string | null;
  location_address: string | null;
  regular_hours: RegularHourDay[];
  custom_special_hours: CustomSpecialHour[];
  sync_calendar_holidays: boolean;
  auto_sync_on_calendar_change: boolean;
  sync_horizon_days: number;
  last_synced_at: string | null;
  last_sync_status: string | null;
  last_sync_message: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface SafeGoogleBusinessSettings
  extends Omit<
    GoogleBusinessSettingsRow,
    'encrypted_refresh_token' | 'encrypted_access_token'
  > {
  oauth_configured: boolean;
}

// Google API wire shapes
export interface GbpTimeOfDay {
  hours?: number;
  minutes?: number;
}

export interface GbpDate {
  year: number;
  month: number;
  day: number;
}

export interface GbpTimePeriod {
  openDay: DayOfWeek;
  openTime: GbpTimeOfDay;
  closeDay: DayOfWeek;
  closeTime: GbpTimeOfDay;
}

export interface GbpSpecialHourPeriod {
  startDate: GbpDate;
  endDate?: GbpDate;
  closed?: boolean;
  openTime?: GbpTimeOfDay;
  closeTime?: GbpTimeOfDay;
}

export interface GbpLocationSummary {
  accountName: string;
  accountDisplayName: string;
  locationName: string; // normalized to locations/{id}
  title: string;
  address: string;
  storeCode?: string;
}

export const DEFAULT_REGULAR_HOURS: RegularHourDay[] = [
  { day: 'MONDAY', isOpen: true, openTime: '07:30', closeTime: '16:30' },
  { day: 'TUESDAY', isOpen: true, openTime: '07:30', closeTime: '16:30' },
  { day: 'WEDNESDAY', isOpen: true, openTime: '07:30', closeTime: '16:30' },
  { day: 'THURSDAY', isOpen: true, openTime: '07:30', closeTime: '16:30' },
  { day: 'FRIDAY', isOpen: true, openTime: '07:30', closeTime: '16:30' },
  { day: 'SATURDAY', isOpen: false, openTime: '08:00', closeTime: '12:00' },
  { day: 'SUNDAY', isOpen: false, openTime: '08:00', closeTime: '12:00' },
];

export const GBP_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/business.manage',
  'openid',
  'email',
];

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v3/userinfo';
const GBP_ACCOUNT_API = 'https://mybusinessaccountmanagement.googleapis.com/v1';
const GBP_BIZ_INFO_API = 'https://mybusinessbusinessinformation.googleapis.com/v1';

// ============================================================================
// Environment & Encryption Helpers
// ============================================================================

export function isGbpOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_BUSINESS_CLIENT_ID &&
      process.env.GOOGLE_BUSINESS_CLIENT_SECRET
  );
}

export function getGbpRedirectUri(requestOrigin: string): string {
  if (process.env.GOOGLE_BUSINESS_REDIRECT_URI) {
    return process.env.GOOGLE_BUSINESS_REDIRECT_URI.trim();
  }
  return `${requestOrigin.replace(/\/$/, '')}/api/admin/google-business/oauth/callback`;
}

function getEncryptionKey(): Buffer {
  const rawSecret =
    process.env.GOOGLE_BUSINESS_TOKEN_SECRET ||
    process.env.GOOGLE_BUSINESS_CLIENT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'sv-portal-gbp-fallback-secret';
  return crypto.createHash('sha256').update(rawSecret).digest();
}

export function encryptToken(plain: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptToken(ciphertext: string | null | undefined): string | null {
  if (!ciphertext) return null;
  try {
    const parts = ciphertext.split('.');
    if (parts.length !== 3) return null;
    const key = getEncryptionKey();
    const iv = Buffer.from(parts[0], 'base64');
    const tag = Buffer.from(parts[1], 'base64');
    const data = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

// ============================================================================
// Settings & Logging Persistence
// ============================================================================

export async function getGbpSettings(): Promise<GoogleBusinessSettingsRow> {
  const supabase = getAdminClient();
  const { data, error } = await supabase
    .from('google_business_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    throw new Error(
      `ไม่สามารถอ่านตาราง google_business_settings ได้ (${error.message}) กรุณารัน migration ก่อน`
    );
  }

  if (data) {
    return {
      ...data,
      regular_hours:
        Array.isArray(data.regular_hours) && data.regular_hours.length > 0
          ? data.regular_hours
          : DEFAULT_REGULAR_HOURS,
      custom_special_hours: Array.isArray(data.custom_special_hours)
        ? data.custom_special_hours
        : [],
    } as GoogleBusinessSettingsRow;
  }

  // Create default singleton row if missing
  const { data: inserted, error: insErr } = await supabase
    .from('google_business_settings')
    .upsert({ id: 1, regular_hours: DEFAULT_REGULAR_HOURS }, { onConflict: 'id' })
    .select('*')
    .single();

  if (insErr) throw insErr;
  return inserted as GoogleBusinessSettingsRow;
}

export function toSafeSettings(row: GoogleBusinessSettingsRow): SafeGoogleBusinessSettings {
  return {
    id: row.id,
    is_connected: row.is_connected,
    connected_email: row.connected_email,
    connected_at: row.connected_at,
    token_expires_at: row.token_expires_at,
    account_name: row.account_name,
    account_display_name: row.account_display_name,
    location_name: row.location_name,
    location_title: row.location_title,
    location_address: row.location_address,
    regular_hours: row.regular_hours,
    custom_special_hours: row.custom_special_hours,
    sync_calendar_holidays: row.sync_calendar_holidays,
    auto_sync_on_calendar_change: row.auto_sync_on_calendar_change,
    sync_horizon_days: row.sync_horizon_days,
    last_synced_at: row.last_synced_at,
    last_sync_status: row.last_sync_status,
    last_sync_message: row.last_sync_message,
    updated_by: row.updated_by,
    updated_at: row.updated_at,
    oauth_configured: isGbpOAuthConfigured(),
  };
}

export async function recordGbpSyncLog(params: {
  action: string;
  status: 'success' | 'error';
  summary: string;
  payload?: unknown;
  response?: unknown;
  triggeredBy?: string | null;
}) {
  try {
    const supabase = getAdminClient();
    await supabase.from('google_business_sync_logs').insert({
      action: params.action,
      status: params.status,
      summary: params.summary,
      payload: params.payload ?? null,
      response: params.response ?? null,
      triggered_by: params.triggeredBy ?? null,
    });
  } catch (err) {
    console.error('[GBP] Failed to record sync log:', err);
  }
}

// ============================================================================
// OAuth 2.0 Helpers
// ============================================================================

export function buildGbpAuthUrl(requestOrigin: string, state: string): string {
  const clientId = process.env.GOOGLE_BUSINESS_CLIENT_ID;
  if (!clientId) {
    throw new Error('GOOGLE_BUSINESS_CLIENT_ID is not configured');
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGbpRedirectUri(requestOrigin),
    response_type: 'code',
    scope: GBP_OAUTH_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string,
  requestOrigin: string
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  email?: string;
}> {
  const clientId = process.env.GOOGLE_BUSINESS_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_BUSINESS_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Google Business OAuth credentials are not configured');
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getGbpRedirectUri(requestOrigin),
      grant_type: 'authorization_code',
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.error || 'Failed to exchange OAuth code');
  }

  let email: string | undefined;
  try {
    const userRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${data.access_token}` },
    });
    if (userRes.ok) {
      const userInfo = await userRes.json();
      email = userInfo.email;
    }
  } catch {
    // Non-fatal
  }

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: Number(data.expires_in || 3600),
    email,
  };
}

export async function getValidGbpAccessToken(
  settings?: GoogleBusinessSettingsRow
): Promise<string> {
  const row = settings || (await getGbpSettings());
  if (!row.is_connected) {
    throw new Error('ยังไม่ได้เชื่อมต่อบัญชี Google Business Profile');
  }

  const existingAccess = decryptToken(row.encrypted_access_token);
  const expiresAt = row.token_expires_at ? new Date(row.token_expires_at).getTime() : 0;
  // Return cached token if still valid for > 2 minutes
  if (existingAccess && expiresAt > Date.now() + 120_000) {
    return existingAccess;
  }

  const refreshToken = decryptToken(row.encrypted_refresh_token);
  if (!refreshToken) {
    throw new Error('ไม่พบ Refresh Token กรุณากดเชื่อมต่อบัญชี Google Business ใหม่อีกครั้ง');
  }

  const clientId = process.env.GOOGLE_BUSINESS_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_BUSINESS_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('ยังไม่ได้ตั้งค่า GOOGLE_BUSINESS_CLIENT_ID / GOOGLE_BUSINESS_CLIENT_SECRET');
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      `ไม่สามารถต่ออายุ Google Access Token ได้: ${data.error_description || data.error || res.statusText}`
    );
  }

  const newExpiresAt = new Date(Date.now() + Number(data.expires_in || 3600) * 1000).toISOString();
  const supabase = getAdminClient();
  await supabase
    .from('google_business_settings')
    .update({
      encrypted_access_token: encryptToken(data.access_token),
      token_expires_at: newExpiresAt,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);

  return data.access_token as string;
}

// ============================================================================
// Google Business Profile API Calls
// ============================================================================

function normalizeLocationName(name: string): string {
  const match = name.match(/(locations\/[^/]+)$/);
  return match ? match[1] : name;
}

function formatGbpError(status: number, body: { error?: { message?: string }; message?: string } | null): string {
  const msg = body?.error?.message || body?.message || `HTTP ${status}`;
  if (status === 429 || /quota/i.test(msg)) {
    return `โควต้า Google Business API เป็น 0 หรือเกินกำหนด (${msg}) — กรุณาตรวจสอบว่า Google อนุมัติ Business Profile API Access Request แล้ว`;
  }
  if (status === 401 || status === 403) {
    return `ไม่มีสิทธิ์เข้าถึง Google Business API (${msg}) — ตรวจสอบว่าบัญชี Google เป็น Owner/Manager และเปิด API ครบแล้ว`;
  }
  return msg;
}

export async function listGbpLocations(accessToken: string): Promise<GbpLocationSummary[]> {
  const accRes = await fetch(`${GBP_ACCOUNT_API}/accounts`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const accData = await accRes.json();
  if (!accRes.ok) {
    throw new Error(formatGbpError(accRes.status, accData));
  }

  const accounts: Array<{ name: string; accountName?: string }> = accData.accounts || [];
  const results: GbpLocationSummary[] = [];

  for (const acc of accounts) {
    const locUrl = `${GBP_BIZ_INFO_API}/${acc.name}/locations?readMask=name,title,storeCode,storefrontAddress&pageSize=100`;
    const locRes = await fetch(locUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const locData = await locRes.json();
    if (!locRes.ok) {
      throw new Error(formatGbpError(locRes.status, locData));
    }

    for (const loc of locData.locations || []) {
      const addrLines = [
        ...(loc.storefrontAddress?.addressLines || []),
        loc.storefrontAddress?.locality,
        loc.storefrontAddress?.administrativeArea,
        loc.storefrontAddress?.postalCode,
      ].filter(Boolean);

      results.push({
        accountName: acc.name,
        accountDisplayName: acc.accountName || acc.name,
        locationName: normalizeLocationName(loc.name),
        title: loc.title || loc.name,
        address: addrLines.join(' '),
        storeCode: loc.storeCode,
      });
    }
  }

  return results;
}

export async function fetchGbpLocationHours(
  accessToken: string,
  locationName: string
): Promise<{
  title?: string;
  regularHours?: { periods?: GbpTimePeriod[] };
  specialHours?: { specialHourPeriods?: GbpSpecialHourPeriod[] };
}> {
  const normalized = normalizeLocationName(locationName);
  const url = `${GBP_BIZ_INFO_API}/${normalized}?readMask=name,title,regularHours,specialHours`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(formatGbpError(res.status, data));
  }
  return data;
}

export async function patchGbpLocationHours(params: {
  accessToken: string;
  locationName: string;
  regularHours?: { periods: GbpTimePeriod[] };
  specialHours?: { specialHourPeriods: GbpSpecialHourPeriod[] };
  validateOnly?: boolean;
}) {
  const normalized = normalizeLocationName(params.locationName);
  const masks: string[] = [];
  const body: Record<string, unknown> = {};

  if (params.regularHours) {
    masks.push('regularHours');
    body.regularHours = params.regularHours;
  }
  if (params.specialHours) {
    masks.push('specialHours');
    body.specialHours = params.specialHours;
  }

  if (masks.length === 0) {
    throw new Error('ไม่มีข้อมูลเวลาเปิด-ปิดหรือวันหยุดสำหรับอัปเดต');
  }

  const query = new URLSearchParams({
    updateMask: masks.join(','),
  });
  if (params.validateOnly) {
    query.set('validateOnly', 'true');
  }

  const url = `${GBP_BIZ_INFO_API}/${normalized}?${query.toString()}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(formatGbpError(res.status, data));
  }
  return data;
}

// ============================================================================
// Converters: SV Portal <-> Google Business Profile API
// ============================================================================

export function parseTimeString(timeStr: string): GbpTimeOfDay {
  const [hStr, mStr] = (timeStr || '08:00').split(':');
  const hours = Math.max(0, Math.min(24, Number(hStr) || 0));
  const minutes = hours === 24 ? 0 : Math.max(0, Math.min(59, Number(mStr) || 0));
  return { hours, minutes };
}

export function formatTimeOfDay(t?: GbpTimeOfDay): string {
  const h = String(t?.hours ?? 0).padStart(2, '0');
  const m = String(t?.minutes ?? 0).padStart(2, '0');
  return `${h}:${m}`;
}

export function parseIsoDateToGbp(isoDate: string): GbpDate {
  const [year, month, day] = isoDate.split('-').map(Number);
  return { year, month, day };
}

export function formatGbpDateToIso(d?: GbpDate): string {
  if (!d) return '';
  return `${String(d.year).padStart(4, '0')}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;
}

export function toGbpRegularHours(days: RegularHourDay[]): { periods: GbpTimePeriod[] } {
  const periods: GbpTimePeriod[] = [];
  for (const d of days) {
    if (!d.isOpen) continue;
    periods.push({
      openDay: d.day,
      openTime: parseTimeString(d.openTime),
      closeDay: d.day,
      closeTime: parseTimeString(d.closeTime),
    });
  }
  return { periods };
}

export function fromGbpRegularHours(
  periods?: GbpTimePeriod[]
): RegularHourDay[] {
  const byDay = new Map<DayOfWeek, GbpTimePeriod>();
  for (const p of periods || []) {
    if (!byDay.has(p.openDay)) {
      byDay.set(p.openDay, p);
    }
  }
  return DAYS_OF_WEEK.map((day) => {
    const p = byDay.get(day);
    if (!p) {
      return { day, isOpen: false, openTime: '08:00', closeTime: '16:00' };
    }
    return {
      day,
      isOpen: true,
      openTime: formatTimeOfDay(p.openTime),
      closeTime: formatTimeOfDay(p.closeTime),
    };
  });
}

function expandDateRange(startIso: string, endIso: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${(endIso || startIso)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return dates;

  const cur = new Date(start);
  let guard = 0;
  while (cur <= end && guard < 366) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
    guard++;
  }
  return dates;
}

export async function fetchUpcomingCalendarHolidays(
  horizonDays = 180
): Promise<CalendarHolidayItem[]> {
  const supabase = getAdminClient();
  const today = new Date();
  // Use Bangkok date (UTC+7) so today's holiday isn't dropped
  const bkkToday = new Date(today.getTime() + 7 * 60 * 60 * 1000);
  const startIso = bkkToday.toISOString().slice(0, 10);
  const endObj = new Date(bkkToday.getTime() + horizonDays * 24 * 60 * 60 * 1000);
  const endIso = endObj.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('calendar_events')
    .select('id, title_th, start_date, end_date, category, is_holiday')
    .or('is_holiday.eq.true,category.eq.holiday')
    .gte('end_date', startIso)
    .lte('start_date', endIso)
    .order('start_date', { ascending: true });

  if (error) {
    console.error('[GBP] Error loading calendar holidays:', error);
    return [];
  }

  return (data || []) as CalendarHolidayItem[];
}

/**
 * Merges SV Portal calendar holidays (closed: true) with manual custom special hours
 * (manual overrides win if on the same calendar date), returning a deduplicated,
 * sorted list of GbpSpecialHourPeriod objects ready for Google Business Profile API.
 */
export function buildMergedSpecialHourPeriods(params: {
  calendarHolidays: CalendarHolidayItem[];
  customSpecialHours: CustomSpecialHour[];
  includeCalendarHolidays: boolean;
  horizonDays?: number;
}): {
  periods: GbpSpecialHourPeriod[];
  preview: Array<{
    date: string;
    title: string;
    source: 'calendar' | 'custom';
    closed: boolean;
    openTime?: string;
    closeTime?: string;
  }>;
} {
  const todayBkk = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const horizonIso = new Date(
    Date.now() + 7 * 60 * 60 * 1000 + (params.horizonDays ?? 180) * 86400_000
  )
    .toISOString()
    .slice(0, 10);

  const byDate = new Map<
    string,
    {
      date: string;
      title: string;
      source: 'calendar' | 'custom';
      closed: boolean;
      openTime?: string;
      closeTime?: string;
    }
  >();

  // 1. Add calendar holidays (closed all day)
  if (params.includeCalendarHolidays) {
    for (const ev of params.calendarHolidays) {
      for (const date of expandDateRange(ev.start_date, ev.end_date || ev.start_date)) {
        if (date < todayBkk || date > horizonIso) continue;
        byDate.set(date, {
          date,
          title: ev.title_th,
          source: 'calendar',
          closed: true,
        });
      }
    }
  }

  // 2. Apply manual custom special hours (override same date if present)
  for (const item of params.customSpecialHours) {
    if (!item.startDate) continue;
    for (const date of expandDateRange(item.startDate, item.endDate || item.startDate)) {
      if (date < todayBkk) continue;
      byDate.set(date, {
        date,
        title: item.title || (item.closed ? 'วันหยุดพิเศษ' : 'เวลาทำการพิเศษ'),
        source: 'custom',
        closed: Boolean(item.closed),
        openTime: item.closed ? undefined : item.openTime || '08:00',
        closeTime: item.closed ? undefined : item.closeTime || '12:00',
      });
    }
  }

  const sorted = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  const periods: GbpSpecialHourPeriod[] = sorted.map((entry) => {
    const gbpDate = parseIsoDateToGbp(entry.date);
    if (entry.closed) {
      return {
        startDate: gbpDate,
        endDate: gbpDate,
        closed: true,
      };
    }
    return {
      startDate: gbpDate,
      endDate: gbpDate,
      closed: false,
      openTime: parseTimeString(entry.openTime || '08:00'),
      closeTime: parseTimeString(entry.closeTime || '12:00'),
    };
  });

  return { periods, preview: sorted };
}

// ============================================================================
// High-Level Sync Orchestrator (used by Admin UI & Calendar Auto-Sync)
// ============================================================================

export async function syncHoursToGoogleBusiness(options: {
  includeRegularHours?: boolean;
  includeSpecialHours?: boolean;
  validateOnly?: boolean;
  triggeredBy?: string | null;
  actionName?: 'sync_hours' | 'validate_hours' | 'auto_sync';
}) {
  const settings = await getGbpSettings();
  if (!settings.is_connected || !settings.location_name) {
    throw new Error('ยังไม่ได้เชื่อมต่อบัญชี Google Business หรือยังไม่ได้เลือก Location ของโรงเรียน');
  }

  const accessToken = await getValidGbpAccessToken(settings);
  const includeRegular = options.includeRegularHours !== false;
  const includeSpecial = options.includeSpecialHours !== false;

  const calendarHolidays = settings.sync_calendar_holidays
    ? await fetchUpcomingCalendarHolidays(settings.sync_horizon_days || 180)
    : [];

  const mergedSpecial = buildMergedSpecialHourPeriods({
    calendarHolidays,
    customSpecialHours: settings.custom_special_hours || [],
    includeCalendarHolidays: settings.sync_calendar_holidays,
    horizonDays: settings.sync_horizon_days || 180,
  });

  const regularHoursPayload = includeRegular
    ? toGbpRegularHours(settings.regular_hours)
    : undefined;
  const specialHoursPayload = includeSpecial
    ? { specialHourPeriods: mergedSpecial.periods }
    : undefined;

  const action =
    options.actionName || (options.validateOnly ? 'validate_hours' : 'sync_hours');

  try {
    const response = await patchGbpLocationHours({
      accessToken,
      locationName: settings.location_name,
      regularHours: regularHoursPayload,
      specialHours: specialHoursPayload,
      validateOnly: options.validateOnly,
    });

    const summary = options.validateOnly
      ? `ทดสอบ Validate ผ่านเรียบร้อย (เวลาปกติ ${regularHoursPayload?.periods.length ?? 0} วัน, วันหยุด/พิเศษ ${mergedSpecial.periods.length} วัน)`
      : `ซิงก์เวลาเปิด-ปิด (${regularHoursPayload?.periods.length ?? 0} วัน) และวันหยุด/เวลาพิเศษ (${mergedSpecial.periods.length} วัน) ขึ้น Google Business เรียบร้อย`;

    const supabase = getAdminClient();
    await supabase
      .from('google_business_settings')
      .update({
        last_synced_at: new Date().toISOString(),
        last_sync_status: options.validateOnly ? 'validated' : 'success',
        last_sync_message: summary,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);

    await recordGbpSyncLog({
      action,
      status: 'success',
      summary,
      payload: {
        validateOnly: Boolean(options.validateOnly),
        regularHours: regularHoursPayload,
        specialHoursCount: mergedSpecial.periods.length,
      },
      response,
      triggeredBy: options.triggeredBy,
    });

    return {
      success: true,
      validateOnly: Boolean(options.validateOnly),
      summary,
      regularDaysCount: regularHoursPayload?.periods.length ?? 0,
      specialDaysCount: mergedSpecial.periods.length,
      response,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown Google Business API error';
    const supabase = getAdminClient();
    await supabase
      .from('google_business_settings')
      .update({
        last_synced_at: new Date().toISOString(),
        last_sync_status: 'error',
        last_sync_message: errMsg,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);

    await recordGbpSyncLog({
      action,
      status: 'error',
      summary: errMsg,
      payload: {
        validateOnly: Boolean(options.validateOnly),
        regularHours: regularHoursPayload,
        specialHoursCount: mergedSpecial.periods.length,
      },
      triggeredBy: options.triggeredBy,
    });

    throw err;
  }
}

/**
 * Non-blocking helper called by /api/calendar when a holiday event changes.
 * Only runs if connected, a location is selected, and auto_sync_on_calendar_change is enabled.
 */
export async function triggerGoogleBusinessAutoSyncIfEnabled(
  reason: string,
  triggeredBy?: string | null
) {
  try {
    const settings = await getGbpSettings();
    if (
      !settings.is_connected ||
      !settings.location_name ||
      !settings.sync_calendar_holidays ||
      !settings.auto_sync_on_calendar_change
    ) {
      return;
    }

    await syncHoursToGoogleBusiness({
      includeRegularHours: true,
      includeSpecialHours: true,
      validateOnly: false,
      triggeredBy: triggeredBy || `auto-sync: ${reason}`,
      actionName: 'auto_sync',
    });
  } catch (err) {
    console.error('[GBP] Auto-sync failed:', err);
  }
}
