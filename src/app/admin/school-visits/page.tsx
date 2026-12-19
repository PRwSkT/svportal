'use client';

import { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import {
  CalendarDays, Clock, Users, Phone, Mail, Check, X, Search,
  Settings, ExternalLink, Loader2, Plus, Trash2, Save, RefreshCw
} from 'lucide-react';
import type {
  SchoolVisitBooking,
  SchoolVisitSettings,
  VisitStatus,
  AdmissionsStage,
  VisitSlotConfig,
} from '@/lib/school-visit';

const STATUS_META: Record<VisitStatus, { label: string; cls: string }> = {
  pending: { label: 'รอยืนยัน', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  confirmed: { label: 'ยืนยันแล้ว', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  completed: { label: 'เยี่ยมชมแล้ว', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  cancelled: { label: 'ยกเลิก', cls: 'bg-slate-100 text-slate-500 border-slate-200' },
  no_show: { label: 'ไม่มาตามนัด', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const STAGE_LABELS: Record<AdmissionsStage, string> = {
  new: 'ใหม่',
  interested: 'สนใจสมัคร',
  considering: 'รอตัดสินใจ',
  applied: 'ยื่นใบสมัครแล้ว',
  enrolled: 'มอบตัวแล้ว',
  declined: 'ยังไม่สมัคร',
};

const LEVEL_LABELS: Record<string, string> = {
  pre_k: 'เตรียมอนุบาล (Pre-K)',
  kindergarten: 'อนุบาล (K.1–K.3)',
  primary: 'ประถมศึกษา (ป.1–ป.6)',
  other: 'อื่น ๆ / ยังไม่ระบุ',
};

const WEEKDAY_LABELS = [
  { d: 1, label: 'จ.' },
  { d: 2, label: 'อ.' },
  { d: 3, label: 'พ.' },
  { d: 4, label: 'พฤ.' },
  { d: 5, label: 'ศ.' },
  { d: 6, label: 'ส.' },
  { d: 0, label: 'อา.' },
];

export default function AdminSchoolVisitsPage() {
  const [activeTab, setActiveTab] = useState<'bookings' | 'settings'>('bookings');
  const [bookings, setBookings] = useState<SchoolVisitBooking[]>([]);
  const [settings, setSettings] = useState<SchoolVisitSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [newBlackout, setNewBlackout] = useState('');
  const [notifyEmailInput, setNotifyEmailInput] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/school-visits');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'โหลดข้อมูลไม่สำเร็จ');
      setBookings(data.bookings || []);
      setSettings(data.settings);
      setNotifyEmailInput((data.settings?.notify_emails || []).join(', '));
      const drafts: Record<string, string> = {};
      for (const b of data.bookings || []) drafts[b.id] = b.staff_notes || '';
      setNoteDrafts(drafts);
    } catch (err: any) {
      toast.error(err.message || 'ไม่สามารถโหลดข้อมูลนัดเยี่ยมชมได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const updateBooking = async (
    id: string,
    patch: Partial<Pick<SchoolVisitBooking, 'status' | 'admissions_stage' | 'staff_notes' | 'visit_date' | 'slot_id' | 'slot_label'>>
  ) => {
    setUpdatingId(id);
    try {
      const res = await fetch('/api/admin/school-visits', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'อัปเดตไม่สำเร็จ');
      setBookings((prev) => prev.map((b) => (b.id === id ? data.booking : b)));
      toast.success('บันทึกการเปลี่ยนแปลงแล้ว');
    } catch (err: any) {
      toast.error(err.message || 'เกิดข้อผิดพลาด');
    } finally {
      setUpdatingId(null);
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    setSavingSettings(true);
    try {
      const emails = notifyEmailInput
        .split(/[,;\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/admin/school-visits/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, notify_emails: emails }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'บันทึกการตั้งค่าไม่สำเร็จ');
      setSettings(data.settings);
      toast.success('บันทึกการตั้งค่าระบบนัดเยี่ยมชมแล้ว');
    } catch (err: any) {
      toast.error(err.message || 'บันทึกไม่สำเร็จ');
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.booking_code.toLowerCase().includes(q) ||
        b.parent_name.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        (b.student_name || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  const counts = useMemo(() => {
    const pending = bookings.filter((b) => b.status === 'pending').length;
    const confirmed = bookings.filter((b) => b.status === 'confirmed').length;
    const completed = bookings.filter((b) => b.status === 'completed').length;
    const interested = bookings.filter((b) =>
      ['interested', 'applied', 'enrolled'].includes(b.admissions_stage)
    ).length;
    return { pending, confirmed, completed, interested };
  }, [bookings]);

  const toggleWeekday = (d: number) => {
    if (!settings) return;
    const exists = settings.open_weekdays.includes(d);
    setSettings({
      ...settings,
      open_weekdays: exists
        ? settings.open_weekdays.filter((x) => x !== d)
        : [...settings.open_weekdays, d],
    });
  };

  const updateSlot = (idx: number, patch: Partial<VisitSlotConfig>) => {
    if (!settings) return;
    const next = [...settings.slots];
    next[idx] = { ...next[idx], ...patch };
    setSettings({ ...settings, slots: next });
  };

  const addSlot = () => {
    if (!settings) return;
    setSettings({
      ...settings,
      slots: [
        ...settings.slots,
        {
          id: `slot_${Date.now().toString(36)}`,
          start: '10:30',
          end: '12:00',
          label_th: 'รอบสาย (10:30 – 12:00 น.)',
          label_en: 'Late Morning (10:30 – 12:00)',
          label_zh: '上午场 II (10:30 – 12:00)',
          max_families: 3,
          enabled: true,
        },
      ],
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#173D66]">
            ระบบนัดเยี่ยมชมโรงเรียน (School Visit)
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            จัดการคิวเยี่ยมชม ยืนยันนัดหมาย ติดตามสถานะรับสมัคร และตั้งค่ารอบเวลาที่เปิดรับบน www.somkidvittaya.ac.th
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="https://www.somkidvittaya.ac.th/visit/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 rounded-xl text-xs font-semibold transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>เปิดหน้าจองบนเว็บโรงเรียน</span>
          </a>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-medium cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>รีเฟรช</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="text-xs text-slate-500">รอยืนยัน</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">{counts.pending}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="text-xs text-slate-500">ยืนยันแล้ว</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{counts.confirmed}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="text-xs text-slate-500">เยี่ยมชมเสร็จสิ้น</div>
          <div className="text-2xl font-bold text-[#173D66] mt-1">{counts.completed}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/80 p-4">
          <div className="text-xs text-slate-500">สนใจ / สมัครแล้ว</div>
          <div className="text-2xl font-bold text-[#6E0D22] mt-1">{counts.interested}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('bookings')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'bookings'
              ? 'border-[#6E0D22] text-[#6E0D22]'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          รายการนัดเยี่ยมชม ({bookings.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'settings'
              ? 'border-[#6E0D22] text-[#6E0D22]'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>ตั้งค่ารอบเวลา & วันหยุด</span>
        </button>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center text-slate-400 gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>กำลังโหลดข้อมูล...</span>
        </div>
      ) : activeTab === 'bookings' ? (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'pending', 'confirmed', 'completed', 'cancelled'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#173D66] text-white border-[#173D66]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {st === 'all' ? 'ทั้งหมด' : STATUS_META[st].label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ, เบอร์โทร, รหัสจอง..."
                className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-[#173D66]"
              />
            </div>
          </div>

          {/* Booking Cards */}
          {filteredBookings.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              ยังไม่มีรายการนัดเยี่ยมชมในหมวดนี้
            </div>
          ) : (
            <div className="space-y-3">
              {filteredBookings.map((b) => {
                const st = STATUS_META[b.status] || STATUS_META.pending;
                return (
                  <div
                    key={b.id}
                    className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#173D66] bg-slate-100 px-2 py-0.5 rounded">
                            {b.booking_code}
                          </span>
                          <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${st.cls}`}>
                            {st.label}
                          </span>
                          <span className="text-xs font-semibold text-[#6E0D22] flex items-center gap-1">
                            <CalendarDays className="w-3.5 h-3.5" />
                            {b.visit_date}
                          </span>
                          <span className="text-xs text-slate-600 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {b.slot_label}
                          </span>
                        </div>
                        <div className="text-base font-bold text-slate-900">
                          {b.parent_name}
                          <span className="text-xs font-normal text-slate-500 ml-2">
                            ({b.guests_count} ท่าน · {LEVEL_LABELS[b.interested_level] || b.interested_level})
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <a href={`tel:${b.phone}`} className="inline-flex items-center gap-1 hover:text-[#173D66]">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {b.phone}
                          </a>
                          {b.email && (
                            <a href={`mailto:${b.email}`} className="inline-flex items-center gap-1 hover:text-[#173D66]">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              {b.email}
                            </a>
                          )}
                          {b.line_id && <span>LINE: {b.line_id}</span>}
                          {b.student_name && (
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3.5 h-3.5 text-slate-400" />
                              น้อง{b.student_name}
                              {b.student_age_or_grade ? ` (${b.student_age_or_grade})` : ''}
                            </span>
                          )}
                        </div>
                        {b.notes && (
                          <p className="text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2 mt-2">
                            ข้อความจากผู้ปกครอง: {b.notes}
                          </p>
                        )}
                      </div>

                      {/* Quick Status Actions */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {b.status === 'pending' && (
                          <button
                            type="button"
                            disabled={updatingId === b.id}
                            onClick={() => updateBooking(b.id, { status: 'confirmed' })}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            ยืนยันนัด
                          </button>
                        )}
                        {(b.status === 'pending' || b.status === 'confirmed') && (
                          <button
                            type="button"
                            disabled={updatingId === b.id}
                            onClick={() => updateBooking(b.id, { status: 'completed' })}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#173D66] hover:bg-[#112E4D] text-white rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            เยี่ยมชมแล้ว
                          </button>
                        )}
                        {b.status !== 'cancelled' && b.status !== 'completed' && (
                          <button
                            type="button"
                            disabled={updatingId === b.id}
                            onClick={() => updateBooking(b.id, { status: 'cancelled' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-700 text-slate-600 rounded-lg text-xs font-medium cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            ยกเลิก
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Follow-up Pipeline & Staff Notes */}
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-slate-500 font-medium">สถานะรับสมัคร:</span>
                        <select
                          value={b.admissions_stage}
                          onChange={(e) =>
                            updateBooking(b.id, { admissions_stage: e.target.value as AdmissionsStage })
                          }
                          className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#173D66]"
                        >
                          {Object.entries(STAGE_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex-1 min-w-[220px] flex items-center gap-2">
                        <input
                          type="text"
                          value={noteDrafts[b.id] ?? ''}
                          onChange={(e) => setNoteDrafts((p) => ({ ...p, [b.id]: e.target.value }))}
                          placeholder="บันทึกของเจ้าหน้าที่ (เช่น ผู้ปกครองสนใจ อ.1 ปี 2570)..."
                          className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:bg-white focus:border-[#173D66]"
                        />
                        <button
                          type="button"
                          disabled={updatingId === b.id}
                          onClick={() => updateBooking(b.id, { staff_notes: noteDrafts[b.id] || '' })}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                        >
                          บันทึก
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        settings && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
            {/* Open Weekdays & Booking Window */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-bold text-[#173D66] mb-2">
                  วันที่เปิดรับเยี่ยมชมประจำสัปดาห์
                </label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_LABELS.map((w) => {
                    const active = settings.open_weekdays.includes(w.d);
                    return (
                      <button
                        key={w.d}
                        type="button"
                        onClick={() => toggleWeekday(w.d)}
                        className={`w-10 h-10 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#173D66] text-white border-[#173D66]'
                            : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    จองล่วงหน้าอย่างน้อย (วัน)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={settings.min_notice_days}
                    onChange={(e) =>
                      setSettings({ ...settings, min_notice_days: Number(e.target.value) || 0 })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    เปิดจองล่วงหน้าสูงสุด (วัน)
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={180}
                    value={settings.max_advance_days}
                    onChange={(e) =>
                      setSettings({ ...settings, max_advance_days: Number(e.target.value) || 60 })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Time Slots */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-[#173D66]">รอบเวลาและจำนวนครอบครัวที่รับต่อรอบ</label>
                <button
                  type="button"
                  onClick={addSlot}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มรอบเวลา
                </button>
              </div>

              <div className="space-y-2.5">
                {settings.slots.map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                  >
                    <input
                      type="time"
                      value={slot.start}
                      onChange={(e) => updateSlot(idx, { start: e.target.value })}
                      className="sm:col-span-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                    <input
                      type="time"
                      value={slot.end}
                      onChange={(e) => updateSlot(idx, { end: e.target.value })}
                      className="sm:col-span-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                    <input
                      type="text"
                      value={slot.label_th}
                      onChange={(e) => updateSlot(idx, { label_th: e.target.value })}
                      placeholder="ชื่อรอบ (ไทย)"
                      className="sm:col-span-4 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                    <div className="sm:col-span-2 flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">รับ</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={slot.max_families}
                        onChange={(e) =>
                          updateSlot(idx, { max_families: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="w-14 px-2 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-center"
                      />
                      <span className="text-[11px] text-slate-500">ครอบครัว</span>
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-end gap-2">
                      <label className="inline-flex items-center gap-1 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={slot.enabled !== false}
                          onChange={(e) => updateSlot(idx, { enabled: e.target.checked })}
                          className="accent-[#173D66]"
                        />
                        <span>เปิด</span>
                      </label>
                      {settings.slots.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSettings({
                              ...settings,
                              slots: settings.slots.filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Blackout Dates */}
            <div className="space-y-2.5 pt-4 border-t border-slate-100">
              <label className="block text-sm font-bold text-[#173D66]">
                วันงดรับเยี่ยมชมเพิ่มเติม (ระบบเว้นวันหยุดจากปฏิทินโรงเรียนให้อัตโนมัติอยู่แล้ว)
              </label>
              <div className="flex items-center gap-2 max-w-sm">
                <input
                  type="date"
                  value={newBlackout}
                  onChange={(e) => setNewBlackout(e.target.value)}
                  className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newBlackout || settings.blackout_dates.includes(newBlackout)) return;
                    setSettings({
                      ...settings,
                      blackout_dates: [...settings.blackout_dates, newBlackout].sort(),
                    });
                    setNewBlackout('');
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  เพิ่มวันปิดรับ
                </button>
              </div>
              {settings.blackout_dates.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {settings.blackout_dates.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-mono"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() =>
                          setSettings({
                            ...settings,
                            blackout_dates: settings.blackout_dates.filter((x) => x !== d),
                          })
                        }
                        className="hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Notification Emails */}
            <div className="space-y-1.5 pt-4 border-t border-slate-100">
              <label className="block text-sm font-bold text-[#173D66]">
                อีเมลเจ้าหน้าที่รับแจ้งเตือนเมื่อมีนัดเยี่ยมชมใหม่ (คั่นด้วยเครื่องหมายจุลภาค ,)
              </label>
              <input
                type="text"
                value={notifyEmailInput}
                onChange={(e) => setNotifyEmailInput(e.target.value)}
                placeholder="mail@somkidvittaya.ac.th, admissions@somkidvittaya.ac.th"
                className="w-full px-3.5 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                disabled={savingSettings}
                onClick={saveSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#6E0D22] hover:bg-[#570A1B] text-white rounded-xl text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingSettings ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>บันทึกการตั้งค่า</span>
              </button>
            </div>
          </div>
        )
      )}
    </div>
  );
}
