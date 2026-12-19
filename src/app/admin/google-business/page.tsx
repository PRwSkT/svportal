'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  MapPin,
  Clock,
  CalendarDays,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Link2,
  Unlink,
  Download,
  UploadCloud,
  ShieldCheck,
  Plus,
  Trash2,
  Save,
  Loader2,
  ExternalLink,
  History,
  Info,
} from 'lucide-react';
import type {
  DayOfWeek,
  RegularHourDay,
  CustomSpecialHour,
  SafeGoogleBusinessSettings,
  GbpLocationSummary,
} from '@/lib/google/business-profile';

interface MergedPreviewItem {
  date: string;
  title: string;
  source: 'calendar' | 'custom';
  closed: boolean;
  openTime?: string;
  closeTime?: string;
}

interface SyncLogItem {
  id: string;
  action: string;
  status: 'success' | 'error';
  summary: string;
  triggered_by: string | null;
  created_at: string;
}

const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'วันจันทร์',
  TUESDAY: 'วันอังคาร',
  WEDNESDAY: 'วันพุธ',
  THURSDAY: 'วันพฤหัสบดี',
  FRIDAY: 'วันศุกร์',
  SATURDAY: 'วันเสาร์',
  SUNDAY: 'วันอาทิตย์',
};

const ACTION_LABELS: Record<string, string> = {
  sync_hours: 'อัปเดตเวลาและวันหยุด',
  validate_hours: 'ทดสอบ Validate',
  pull_hours: 'ดึงข้อมูลจาก Google',
  auto_sync: 'ซิงก์อัตโนมัติจากปฏิทิน',
  connect: 'เชื่อมต่อบัญชี Google',
  disconnect: 'ยกเลิกการเชื่อมต่อ',
};

function formatDateTh(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('th-TH', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeTh(iso: string | null): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function GoogleBusinessContent() {
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [validating, setValidating] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [settings, setSettings] = useState<SafeGoogleBusinessSettings | null>(null);
  const [regularHours, setRegularHours] = useState<RegularHourDay[]>([]);
  const [customSpecialHours, setCustomSpecialHours] = useState<CustomSpecialHour[]>([]);
  const [mergedPreview, setMergedPreview] = useState<MergedPreviewItem[]>([]);
  const [logs, setLogs] = useState<SyncLogItem[]>([]);
  const [locations, setLocations] = useState<GbpLocationSummary[]>([]);
  const [setupError, setSetupError] = useState<string | null>(null);

  // New custom special hour form
  const [newSpecial, setNewSpecial] = useState<{
    title: string;
    startDate: string;
    endDate: string;
    closed: boolean;
    openTime: string;
    closeTime: string;
  }>({
    title: '',
    startDate: '',
    endDate: '',
    closed: true,
    openTime: '08:00',
    closeTime: '12:00',
  });

  const loadData = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/google-business', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'โหลดข้อมูลไม่สำเร็จ');
      }
      setSetupError(null);
      setSettings(data.settings);
      setRegularHours(data.settings?.regular_hours || []);
      setCustomSpecialHours(data.settings?.custom_special_hours || []);
      setMergedPreview(data.mergedPreview || []);
      setLogs(data.logs || []);
    } catch (err: unknown) {
      setSetupError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลได้');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) {
        await loadData();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  useEffect(() => {
    const connected = searchParams.get('connected');
    const err = searchParams.get('error');
    if (connected === '1') {
      toast.success('เชื่อมต่อบัญชี Google Business Profile เรียบร้อยแล้ว');
    } else if (err) {
      toast.error(err);
    }
  }, [searchParams]);

  const handleFetchLocations = async () => {
    setLoadingLocations(true);
    try {
      const res = await fetch('/api/admin/google-business/locations');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ดึงรายชื่อหมุดไม่สำเร็จ');
      setLocations(data.locations || []);
      if ((data.locations || []).length === 0) {
        toast.info('ไม่พบหมุด Google Business ในบัญชีนี้');
      } else {
        toast.success(`พบ ${data.locations.length} สถานที่ในบัญชี Google Business`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setLoadingLocations(false);
    }
  };

  const handleSelectLocation = async (loc: GbpLocationSummary) => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/google-business', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_name: loc.accountName,
          account_display_name: loc.accountDisplayName,
          location_name: loc.locationName,
          location_title: loc.title,
          location_address: loc.address,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'บันทึกสถานที่ไม่ได้');
      setSettings(data.settings);
      toast.success(`เลือกหมุด "${loc.title}" แล้ว`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    if (!confirm('ยืนยันยกเลิกการเชื่อมต่อบัญชี Google Business Profile?')) return;
    setDisconnecting(true);
    try {
      const res = await fetch('/api/admin/google-business/oauth/disconnect', {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(data.message);
      setLocations([]);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setDisconnecting(false);
    }
  };

  const handleSaveSettings = async (overrideSpecial?: CustomSpecialHour[]) => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/google-business', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          regular_hours: regularHours,
          custom_special_hours: overrideSpecial ?? customSpecialHours,
          sync_calendar_holidays: settings.sync_calendar_holidays,
          auto_sync_on_calendar_change: settings.auto_sync_on_calendar_change,
          sync_horizon_days: settings.sync_horizon_days,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'บันทึกไม่สำเร็จ');
      setSettings(data.settings);
      setMergedPreview(data.mergedPreview || []);
      toast.success('บันทึกการตั้งค่าเรียบร้อยแล้ว');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setSaving(false);
    }
  };

  const handlePullFromGoogle = async () => {
    setPulling(true);
    try {
      const res = await fetch('/api/admin/google-business/pull', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ดึงข้อมูลไม่สำเร็จ');
      setSettings(data.settings);
      setRegularHours(data.settings?.regular_hours || []);
      toast.success(data.message);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setPulling(false);
    }
  };

  const handleSyncToGoogle = async (validateOnly: boolean) => {
    // Save unsaved edits first so Google receives the latest values
    if (settings) {
      try {
        const saveRes = await fetch('/api/admin/google-business', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            regular_hours: regularHours,
            custom_special_hours: customSpecialHours,
            sync_calendar_holidays: settings.sync_calendar_holidays,
            auto_sync_on_calendar_change: settings.auto_sync_on_calendar_change,
            sync_horizon_days: settings.sync_horizon_days,
          }),
        });
        if (!saveRes.ok) {
          const saveErr = await saveRes.json();
          throw new Error(saveErr.error || 'บันทึกข้อมูลก่อนซิงก์ไม่สำเร็จ');
        }
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'บันทึกข้อมูลก่อนซิงก์ไม่สำเร็จ');
        return;
      }
    }

    if (validateOnly) setValidating(true);
    else setSyncing(true);

    try {
      const res = await fetch('/api/admin/google-business/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          validateOnly,
          includeRegularHours: true,
          includeSpecialHours: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ซิงก์ไม่สำเร็จ');
      toast.success(data.summary);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
      await loadData();
    } finally {
      setValidating(false);
      setSyncing(false);
    }
  };

  const handleAddCustomSpecial = async () => {
    if (!newSpecial.startDate) {
      toast.warning('กรุณาระบุวันที่เริ่มต้น');
      return;
    }
    const item: CustomSpecialHour = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      title: newSpecial.title.trim() || (newSpecial.closed ? 'วันหยุดพิเศษ' : 'เวลาทำการพิเศษ'),
      startDate: newSpecial.startDate,
      endDate: newSpecial.endDate || newSpecial.startDate,
      closed: newSpecial.closed,
      openTime: newSpecial.closed ? undefined : newSpecial.openTime,
      closeTime: newSpecial.closed ? undefined : newSpecial.closeTime,
    };
    const nextList = [...customSpecialHours, item].sort((a, b) =>
      a.startDate.localeCompare(b.startDate)
    );
    setCustomSpecialHours(nextList);
    setNewSpecial({
      title: '',
      startDate: '',
      endDate: '',
      closed: true,
      openTime: '08:00',
      closeTime: '12:00',
    });
    await handleSaveSettings(nextList);
  };

  const handleDeleteCustomSpecial = async (id: string) => {
    const nextList = customSpecialHours.filter((item) => item.id !== id);
    setCustomSpecialHours(nextList);
    await handleSaveSettings(nextList);
  };

  const applyWeekdayPreset = () => {
    setRegularHours((prev) =>
      prev.map((d) => ({
        ...d,
        isOpen: d.day !== 'SATURDAY' && d.day !== 'SUNDAY',
        openTime: '07:30',
        closeTime: '16:30',
      }))
    );
    toast.info('ตั้งค่ามาตรฐาน จันทร์–ศุกร์ 07:30–16:30 แล้ว (อย่าลืมกดบันทึก)');
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#7B1C3E]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#7B1C3E]/10 text-[#7B1C3E] flex items-center justify-center shrink-0 border border-[#7B1C3E]/20">
              <MapPin className="w-7 h-7" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200 mb-1">
                Google Business Profile API v1
              </div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                จัดการเวลาเปิด-ปิด & วันหยุด Google Business
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                อัปเดตเวลาทำการประจำสัปดาห์และซิงก์วันหยุดจากปฏิทิน SV Portal ขึ้น Google Maps / Search โดยตรง
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/calendar"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <CalendarDays className="w-4 h-4" />
              ไปหน้าปฏิทินโรงเรียน
            </Link>
            <button
              onClick={() => handleSaveSettings()}
              disabled={saving || !settings}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              บันทึกการตั้งค่า
            </button>
          </div>
        </div>

        {/* Setup Error Banner */}
        {setupError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">ไม่สามารถโหลดข้อมูลได้</p>
              <p className="mt-0.5">{setupError}</p>
            </div>
          </div>
        )}

        {/* OAuth Env Missing Warning */}
        {settings && !settings.oauth_configured && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl p-4 flex items-start gap-3">
            <Info className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
            <div className="text-sm space-y-1">
              <p className="font-semibold">ยังไม่ได้ตั้งค่า OAuth Credentials ใน Environment Variables</p>
              <p>
                กรุณาเพิ่ม <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">GOOGLE_BUSINESS_CLIENT_ID</code> และ{' '}
                <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono text-xs">GOOGLE_BUSINESS_CLIENT_SECRET</code>{' '}
                (รวมถึงยื่นขออนุมัติ Google Business Profile API Access ใน Google Cloud Console) ก่อนกดเชื่อมต่อบัญชี
              </p>
            </div>
          </div>
        )}

        {/* Connection & Location Card */}
        {settings && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    settings.is_connected
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border border-slate-200'
                  }`}
                >
                  {settings.is_connected ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Link2 className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    1. การเชื่อมต่อบัญชี Google Business Profile
                  </h2>
                  <p className="text-xs text-slate-500">
                    {settings.is_connected
                      ? `เชื่อมต่อแล้วด้วยบัญชี ${settings.connected_email || 'Google'} (เมื่อ ${formatDateTimeTh(settings.connected_at)})`
                      : 'ยังไม่ได้เชื่อมต่อบัญชี Google (ต้องใช้บัญชีที่เป็น Owner หรือ Manager ของหมุดโรงเรียน)'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!settings.is_connected ? (
                  <a
                    href="/api/admin/google-business/oauth/connect"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#7B1C3E] text-white text-xs font-semibold hover:bg-[#641531] shadow-sm"
                  >
                    <Link2 className="w-4 h-4" />
                    เชื่อมต่อบัญชี Google Business
                  </a>
                ) : (
                  <>
                    <button
                      onClick={handleFetchLocations}
                      disabled={loadingLocations}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50"
                    >
                      {loadingLocations ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                      โหลดรายชื่อหมุด
                    </button>
                    <a
                      href="/api/admin/google-business/oauth/connect"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50"
                    >
                      เปลี่ยนบัญชี
                    </a>
                    <button
                      onClick={handleDisconnect}
                      disabled={disconnecting}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-semibold hover:bg-rose-50"
                    >
                      <Unlink className="w-4 h-4" />
                      ยกเลิกเชื่อมต่อ
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Selected Location Display */}
            {settings.location_name && (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500">หมุดที่เลือกใช้งานปัจจุบัน</p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                    {settings.location_title || settings.location_name}
                  </p>
                  {settings.location_address && (
                    <p className="text-xs text-slate-500 mt-0.5">{settings.location_address}</p>
                  )}
                  <p className="text-[11px] font-mono text-slate-400 mt-1">
                    {settings.location_name}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handlePullFromGoogle}
                    disabled={pulling || !settings.is_connected}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
                  >
                    {pulling ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    ดึงเวลาจาก Google
                  </button>
                  <button
                    onClick={() => handleSyncToGoogle(true)}
                    disabled={validating || syncing || !settings.is_connected}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-800 text-xs font-semibold hover:bg-sky-100 disabled:opacity-50"
                  >
                    {validating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-4 h-4" />
                    )}
                    ทดสอบ Validate
                  </button>
                  <button
                    onClick={() => handleSyncToGoogle(false)}
                    disabled={syncing || validating || !settings.is_connected}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7B1C3E] text-white text-xs font-semibold hover:bg-[#641531] shadow-sm disabled:opacity-50"
                  >
                    {syncing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UploadCloud className="w-4 h-4" />
                    )}
                    อัปเดตขึ้น Google ทันที
                  </button>
                </div>
              </div>
            )}

            {/* Location Picker List */}
            {locations.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600">เลือกสถานที่ (Location) ที่ต้องการซิงก์:</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {locations.map((loc) => {
                    const isSelected = settings.location_name === loc.locationName;
                    return (
                      <button
                        key={loc.locationName}
                        onClick={() => handleSelectLocation(loc)}
                        className={`text-left p-3.5 rounded-xl border transition-all ${
                          isSelected
                            ? 'border-[#7B1C3E] bg-[#7B1C3E]/5 ring-1 ring-[#7B1C3E]'
                            : 'border-slate-200 hover:border-slate-300 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-white">{loc.title}</p>
                          {isSelected && (
                            <span className="text-[11px] font-semibold text-[#7B1C3E]">กำลังใช้งาน</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{loc.address || '-'}</p>
                        <p className="text-[11px] font-mono text-slate-400 mt-1">{loc.locationName}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Last Sync Status */}
            {settings.last_synced_at && (
              <div
                className={`text-xs rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 ${
                  settings.last_sync_status === 'error'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                }`}
              >
                <span className="font-medium">
                  สถานะซิงก์ล่าสุด: {settings.last_sync_message || settings.last_sync_status}
                </span>
                <span className="shrink-0 opacity-75">{formatDateTimeTh(settings.last_synced_at)}</span>
              </div>
            )}
          </div>
        )}

        {/* Two-Column Editor: Regular Hours + Special Hours */}
        {settings && (
          <div className="grid lg:grid-cols-12 gap-6">
            {/* Left: Regular Weekly Hours */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-[#7B1C3E]" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    2. เวลาเปิด-ปิดปกติรายสัปดาห์
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={applyWeekdayPreset}
                  className="text-xs font-semibold text-[#7B1C3E] hover:underline"
                >
                  ค่ามาตรฐาน จ.-ศ.
                </button>
              </div>

              <div className="space-y-2.5">
                {regularHours.map((dayItem, idx) => (
                  <div
                    key={dayItem.day}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      dayItem.isOpen
                        ? 'border-slate-200 bg-white dark:bg-slate-900'
                        : 'border-slate-100 bg-slate-50 dark:bg-slate-800/40'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer min-w-[115px]">
                      <input
                        type="checkbox"
                        checked={dayItem.isOpen}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRegularHours((prev) =>
                            prev.map((d, i) => (i === idx ? { ...d, isOpen: checked } : d))
                          );
                        }}
                        className="w-4 h-4 accent-[#7B1C3E] rounded"
                      />
                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {DAY_LABELS[dayItem.day]}
                      </span>
                    </label>

                    {dayItem.isOpen ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={dayItem.openTime}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRegularHours((prev) =>
                              prev.map((d, i) => (i === idx ? { ...d, openTime: val } : d))
                            );
                          }}
                          className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                        <span className="text-xs text-slate-400">–</span>
                        <input
                          type="time"
                          value={dayItem.closeTime}
                          onChange={(e) => {
                            const val = e.target.value;
                            setRegularHours((prev) =>
                              prev.map((d, i) => (i === idx ? { ...d, closeTime: val } : d))
                            );
                          }}
                          className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-slate-400 px-2 py-1">ปิดทำการ</span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Holidays & Special Hours */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-[#7B1C3E]" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    3. วันหยุดและเวลาทำการพิเศษ (Special Hours)
                  </h2>
                </div>
              </div>

              {/* Sync Toggles */}
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.sync_calendar_holidays}
                    onChange={(e) =>
                      setSettings({ ...settings, sync_calendar_holidays: e.target.checked })
                    }
                    className="w-4 h-4 mt-0.5 accent-[#7B1C3E]"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      ดึงวันหยุดจากปฏิทิน SV Portal
                    </p>
                    <p className="text-[11px] text-slate-500">
                      นำรายการที่ติ๊กเป็นวันหยุด (Holiday) ในหน้าปฏิทินส่งขึ้น Google
                    </p>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.auto_sync_on_calendar_change}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        auto_sync_on_calendar_change: e.target.checked,
                      })
                    }
                    className="w-4 h-4 mt-0.5 accent-[#7B1C3E]"
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      ซิงก์อัตโนมัติเมื่อแก้ปฏิทิน
                    </p>
                    <p className="text-[11px] text-slate-500">
                      อัปเดต Google ทันทีเมื่อเพิ่ม/แก้ไข/ลบวันหยุดในปฏิทิน
                    </p>
                  </div>
                </label>
              </div>

              {/* Add Custom Special Hour Form */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  เพิ่มวันหยุดพิเศษ / เวลาเปิด-ปิดเฉพาะวัน (เช่น เปิดครึ่งวัน หรือ Open House วันเสาร์)
                </p>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    placeholder="ชื่อรายการ เช่น เปิดครึ่งวัน / ปิดพิเศษ"
                    value={newSpecial.title}
                    onChange={(e) => setNewSpecial({ ...newSpecial, title: e.target.value })}
                    className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">วันที่เริ่ม</label>
                    <input
                      type="date"
                      value={newSpecial.startDate}
                      onChange={(e) =>
                        setNewSpecial({
                          ...newSpecial,
                          startDate: e.target.value,
                          endDate: newSpecial.endDate || e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">ถึงวันที่</label>
                    <input
                      type="date"
                      value={newSpecial.endDate}
                      onChange={(e) => setNewSpecial({ ...newSpecial, endDate: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">สถานะ</label>
                    <select
                      value={newSpecial.closed ? 'closed' : 'open'}
                      onChange={(e) =>
                        setNewSpecial({ ...newSpecial, closed: e.target.value === 'closed' })
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="closed">ปิดทำการตลอดวัน</option>
                      <option value="open">เปิดทำการเวลาพิเศษ</option>
                    </select>
                  </div>
                </div>

                {!newSpecial.closed && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-600">เวลาทำการพิเศษ:</span>
                    <input
                      type="time"
                      value={newSpecial.openTime}
                      onChange={(e) => setNewSpecial({ ...newSpecial, openTime: e.target.value })}
                      className="px-2 py-1 text-xs rounded-lg border border-slate-200 bg-white dark:bg-slate-900"
                    />
                    <span className="text-xs text-slate-400">–</span>
                    <input
                      type="time"
                      value={newSpecial.closeTime}
                      onChange={(e) => setNewSpecial({ ...newSpecial, closeTime: e.target.value })}
                      className="px-2 py-1 text-xs rounded-lg border border-slate-200 bg-white dark:bg-slate-900"
                    />
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddCustomSpecial}
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#7B1C3E] text-white text-xs font-semibold hover:bg-[#641531]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    เพิ่มรายการพิเศษ
                  </button>
                </div>
              </div>

              {/* Manual Overrides List */}
              {customSpecialHours.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-600">รายการที่กำหนดเอง ({customSpecialHours.length})</p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {customSpecialHours.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            {item.title}
                          </span>
                          <span className="text-slate-500 ml-2">
                            {item.startDate}
                            {item.endDate && item.endDate !== item.startDate ? ` – ${item.endDate}` : ''}
                          </span>
                          <span
                            className={`ml-2 px-1.5 py-0.5 rounded text-[11px] font-medium ${
                              item.closed
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-sky-50 text-sky-700'
                            }`}
                          >
                            {item.closed ? 'ปิดทำการ' : `${item.openTime}–${item.closeTime}`}
                          </span>
                        </div>
                        <button
                          onClick={() => handleDeleteCustomSpecial(item.id)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          title="ลบรายการ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Merged Preview Table */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    ตัวอย่างวันหยุด/เวลาพิเศษที่จะส่งขึ้น Google ({mergedPreview.length} วัน ใน {settings.sync_horizon_days} วันข้างหน้า)
                  </p>
                  <Link
                    href="/calendar"
                    className="text-[11px] text-[#7B1C3E] hover:underline inline-flex items-center gap-1"
                  >
                    แก้ไขวันหยุดในปฏิทิน <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                {mergedPreview.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                    ยังไม่มีวันหยุดหรือเวลาทำการพิเศษในช่วง {settings.sync_horizon_days} วันข้างหน้า
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl">
                    {mergedPreview.map((row) => (
                      <div
                        key={row.date}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-slate-600 dark:text-slate-300 shrink-0">
                            {formatDateTh(row.date)}
                          </span>
                          <span className="font-medium text-slate-800 dark:text-slate-100 truncate">
                            {row.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              row.source === 'calendar'
                                ? 'bg-indigo-50 text-indigo-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {row.source === 'calendar' ? 'ปฏิทิน' : 'กำหนดเอง'}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              row.closed
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {row.closed ? 'ปิดทำการ' : `${row.openTime}–${row.closeTime}`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Sync History Logs */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#7B1C3E]" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              ประวัติการซิงก์ (Sync Logs)
            </h2>
          </div>

          {logs.length === 0 ? (
            <p className="text-xs text-slate-400 py-3">ยังไม่มีประวัติการซิงก์</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        log.status === 'success'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {log.status === 'success' ? 'สำเร็จ' : 'ผิดพลาด'}
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {ACTION_LABELS[log.action] || log.action}
                    </span>
                    <span className="text-slate-500">{log.summary}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 shrink-0">
                    {log.triggered_by ? `${log.triggered_by} • ` : ''}
                    {formatDateTimeTh(log.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminGoogleBusinessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <Loader2 className="w-7 h-7 animate-spin text-[#7B1C3E]" />
        </div>
      }
    >
      <GoogleBusinessContent />
    </Suspense>
  );
}
