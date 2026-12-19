'use client';

import { useMemo, useRef, useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import {
  GraduationCap,
  FileText,
  FileBarChart,
  Users,
  Wallet,
  WalletCards,
  Package,
  Settings,
  QrCode,
  LineChart,
  ShoppingCart,
  CreditCard,
  Receipt,
  Sparkles,
  Radio,
  Globe,
  Clock,
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  CalendarRange,
  CalendarCheck,
  CheckSquare,
  FileCheck2,
  Baby,
  HeartHandshake,
  Apple,
  Bus,
  Stethoscope,
  ShieldCheck,
  HandCoins,
  ScrollText,
  UserCheck,
  MessageCircle,
  ClipboardList,
  Tv,
  CalendarPlus,
  Search,
  X,
  ChevronRight,
  MapPin,
  School,
  DoorOpen,
  IdCard,
  BadgeCheck,
  LayoutGrid,
  Briefcase,
  Landmark,
  Store,
  Megaphone,
} from 'lucide-react';
import { getRoleConfig } from '@/lib/constants/roles';

interface DepartmentTool {
  id: string;
  nameTh: string;
  nameEn: string;
  href: string;
  Icon: typeof Clock;
  keywords: string;
  featured?: boolean;
}

interface DepartmentGroup {
  id: string;
  titleTh: string;
  titleEn: string;
  shortTh: string;
  shortEn: string;
  Icon: typeof Clock;
  dotColor: string;
  tileBg: string;
  tileFeaturedBg: string;
  tools: DepartmentTool[];
}

const DEPARTMENTS: DepartmentGroup[] = [
  {
    id: 'hr_admin',
    titleTh: 'งานบุคคลและบริหาร',
    titleEn: 'HR & Administration',
    shortTh: 'บุคคล & KPI',
    shortEn: 'HR & KPI',
    Icon: Briefcase,
    dotColor: 'bg-[#7B1C3E]',
    tileBg: 'bg-[#7B1C3E]/[0.09] text-[#7B1C3E]',
    tileFeaturedBg: 'bg-[#7B1C3E] text-white',
    tools: [
      { id: 'admin_kpi', nameTh: 'ประเมิน KPI', nameEn: 'Staff KPI', href: '/admin/kpi', Icon: Award, keywords: 'kpi peer ประเมิน 360 evaluation', featured: true },
      { id: 'admin_attendance', nameTh: 'รายงานลงเวลา', nameEn: 'Attendance Log', href: '/admin/attendance', Icon: Clock, keywords: 'ลงเวลา เข้างาน สแกน attendance' },
      { id: 'admin_leave', nameTh: 'อนุมัติใบลา', nameEn: 'Leave Approvals', href: '/admin/leave', Icon: CalendarPlus, keywords: 'ใบลา ไปราชการ อนุมัติ leave' },
      { id: 'staff_leave_portal', nameTh: 'แจ้งลา (ของฉัน)', nameEn: 'My Leave', href: '/leave', Icon: CalendarCheck, keywords: 'แจ้งลา ไปราชการ ใบลา ของฉัน leave' },
      { id: 'admin_staff_cards', nameTh: 'บัตรบุคลากร (Admin)', nameEn: 'Staff ID Cards', href: '/admin/personnel/cards', Icon: IdCard, keywords: 'บัตร บุคลากร digital id card' },
      { id: 'staff_id_card', nameTh: 'บัตรของฉัน', nameEn: 'My Digital ID', href: '/staff/id-card', Icon: BadgeCheck, keywords: 'บัตรประจำตัว ของฉัน digital id' },
      { id: 'admin_users', nameTh: 'ผู้ใช้งาน', nameEn: 'Users', href: '/admin/users', Icon: Users, keywords: 'ผู้ใช้ บุคลากร สิทธิ์ users' },
      { id: 'esar_governance', nameTh: 'e-SAR / ใบอนุญาต', nameEn: 'e-SAR', href: '/admin/governance', Icon: ShieldCheck, keywords: 'esar ธรรมาภิบาล ใบอนุญาต governance' },
    ],
  },
  {
    id: 'academic',
    titleTh: 'งานวิชาการและวัดผล',
    titleEn: 'Academic Affairs',
    shortTh: 'วิชาการ',
    shortEn: 'Academic',
    Icon: GraduationCap,
    dotColor: 'bg-[#1B3A6B]',
    tileBg: 'bg-[#1B3A6B]/[0.09] text-[#1B3A6B]',
    tileFeaturedBg: 'bg-[#1B3A6B] text-white',
    tools: [
      { id: 'academic_hub', nameTh: 'ศูนย์วิชาการ', nameEn: 'Academic Hub', href: '/academic', Icon: GraduationCap, keywords: 'วิชาการ academic', featured: true },
      { id: 'academic_gradebook', nameTh: 'ปพ.5 คะแนน', nameEn: 'Gradebook', href: '/academic/gradebook', Icon: BookOpen, keywords: 'ปพ5 เกรด คะแนน gradebook' },
      { id: 'academic_early_years', nameTh: 'ปฐมวัย', nameEn: 'Early Years', href: '/academic/early-years', Icon: Baby, keywords: 'อนุบาล ปฐมวัย early years' },
      { id: 'academic_assignments', nameTh: 'การบ้าน', nameEn: 'Assignments', href: '/academic/assignments', Icon: ClipboardList, keywords: 'การบ้าน ชิ้นงาน assignments' },
      { id: 'academic_exams', nameTh: 'ข้อสอบ / OMR', nameEn: 'Exams & OMR', href: '/academic/exams', Icon: CheckSquare, keywords: 'ข้อสอบ omr exams' },
      { id: 'academic_timetable', nameTh: 'ตารางสอน', nameEn: 'Timetable', href: '/academic/timetable', Icon: CalendarRange, keywords: 'ตารางสอน สอนแทน timetable' },
      { id: 'academic_documents', nameTh: 'เอกสาร ปพ.1–6', nameEn: 'PP.1–6 Docs', href: '/academic/documents', Icon: ScrollText, keywords: 'ปพ1 ปพ2 ปพ3 ปพ6 documents' },
      { id: 'academic_opec', nameTh: 'REGIS (สช.)', nameEn: 'OPEC REGIS', href: '/academic/opec', Icon: FileCheck2, keywords: 'สช regis opec' },
      { id: 'calendar', nameTh: 'ปฏิทิน & เวรครู', nameEn: 'Calendar', href: '/calendar', Icon: CalendarDays, keywords: 'ปฏิทิน เวรครู calendar' },
      { id: 'admin_academic', nameTh: 'ตั้งค่าหลักสูตร', nameEn: 'Setup', href: '/admin/academic', Icon: Settings, keywords: 'ตั้งค่า หลักสูตร setup' },
    ],
  },
  {
    id: 'registrar',
    titleTh: 'งานทะเบียนและดูแลนักเรียน',
    titleEn: 'Students & Pastoral Care',
    shortTh: 'นักเรียน',
    shortEn: 'Students',
    Icon: Users,
    dotColor: 'bg-[#0369A1]',
    tileBg: 'bg-[#0369A1]/[0.09] text-[#0369A1]',
    tileFeaturedBg: 'bg-[#0369A1] text-white',
    tools: [
      { id: 'admin_students', nameTh: 'ทะเบียนนักเรียน', nameEn: 'Students', href: '/admin/students', Icon: Users, keywords: 'นักเรียน ทะเบียน students', featured: true },
      { id: 'student_attendance', nameTh: 'เช็กชื่อนักเรียน', nameEn: 'Roll Call', href: '/admin/students/attendance', Icon: UserCheck, keywords: 'เช็กชื่อ มาเรียน attendance' },
      { id: 'pickup_dismissal', nameTh: 'รับ-ส่งเด็ก (QR)', nameEn: 'Smart Pickup', href: '/admin/safety/pickup', Icon: QrCode, keywords: 'รับส่ง qr pickup' },
      { id: 'pastoral_care', nameTh: 'ดูแลนักเรียน SDQ', nameEn: 'Pastoral SDQ', href: '/pastoral', Icon: HeartHandshake, keywords: 'sdq เยี่ยมบ้าน ดูแลนักเรียน pastoral' },
      { id: 'student_nutrition', nameTh: 'โภชนาการ / ครัว', nameEn: 'Nutrition', href: '/admin/students/nutrition', Icon: Apple, keywords: 'อาหารกลางวัน นม โภชนาการ nutrition' },
      { id: 'van_safety', nameTh: 'รถตู้รับ-ส่ง', nameEn: 'School Van', href: '/admin/safety/van', Icon: Bus, keywords: 'รถตู้ รถโรงเรียน van' },
      { id: 'school_infirmary', nameTh: 'ห้องพยาบาล', nameEn: 'Infirmary', href: '/admin/health/infirmary', Icon: Stethoscope, keywords: 'พยาบาล ป่วย ยา infirmary' },
    ],
  },
  {
    id: 'finance',
    titleTh: 'งานการเงินและบัญชี',
    titleEn: 'Finance & Accounting',
    shortTh: 'การเงิน',
    shortEn: 'Finance',
    Icon: Landmark,
    dotColor: 'bg-[#15803D]',
    tileBg: 'bg-[#15803D]/[0.09] text-[#15803D]',
    tileFeaturedBg: 'bg-[#15803D] text-white',
    tools: [
      { id: 'dashboard', nameTh: 'สรุปรายรับ', nameEn: 'Dashboard', href: '/dashboard', Icon: LineChart, keywords: 'แดชบอร์ด การเงิน สรุป dashboard', featured: true },
      { id: 'pos_fees', nameTh: 'รับชำระค่าเทอม', nameEn: 'Tuition POS', href: '/pos/fees', Icon: CreditCard, keywords: 'ค่าเทอม ใบเสร็จ ชำระเงิน fees' },
      { id: 'admin_fees', nameTh: 'ผ่อนชำระ / ค่าปรับ', nameEn: 'Installments', href: '/admin/fees', Icon: Receipt, keywords: 'ผ่อนชำระ ค่าปรับ installments' },
      { id: 'admin_reports', nameTh: 'รายงานการเงิน', nameEn: 'Reports', href: '/admin/reports', Icon: FileBarChart, keywords: 'รายงาน บัญชี reports' },
      { id: 'subsidy_free15y', nameTh: 'เรียนฟรี 15 ปี', nameEn: '15Y Subsidy', href: '/admin/subsidy/free15y', Icon: HandCoins, keywords: 'อร11 เงินอุดหนุน เรียนฟรี subsidy' },
    ],
  },
  {
    id: 'coop',
    titleTh: 'ร้านสหกรณ์และกระเป๋าเงิน',
    titleEn: 'Co-op Store & Wallet',
    shortTh: 'สหกรณ์',
    shortEn: 'Co-op',
    Icon: Store,
    dotColor: 'bg-[#B45309]',
    tileBg: 'bg-[#B45309]/[0.09] text-[#B45309]',
    tileFeaturedBg: 'bg-[#B45309] text-white',
    tools: [
      { id: 'pos_shop', nameTh: 'POS สหกรณ์', nameEn: 'Co-op POS', href: '/pos/shop', Icon: ShoppingCart, keywords: 'ร้านค้า สหกรณ์ ขายของ pos shop', featured: true },
      { id: 'admin_products', nameTh: 'คลังสินค้า', nameEn: 'Inventory', href: '/admin/products', Icon: Package, keywords: 'สินค้า สต็อก products' },
      { id: 'pos_wallet_topup', nameTh: 'เติม Wallet', nameEn: 'Top-up', href: '/pos/wallet/topup', Icon: Wallet, keywords: 'เติมเงิน wallet topup' },
      { id: 'admin_wallet_students', nameTh: 'Wallet นักเรียน', nameEn: 'Wallets', href: '/admin/wallet/students', Icon: WalletCards, keywords: 'กระเป๋าเงิน นักเรียน wallet' },
    ],
  },
  {
    id: 'pr',
    titleTh: 'ประชาสัมพันธ์และสื่อ',
    titleEn: 'PR & Communications',
    shortTh: 'ประชาสัมพันธ์',
    shortEn: 'PR & Media',
    Icon: Megaphone,
    dotColor: 'bg-[#475569]',
    tileBg: 'bg-[#475569]/[0.09] text-[#334155]',
    tileFeaturedBg: 'bg-[#334155] text-white',
    tools: [
      { id: 'parent_communications', nameTh: 'สื่อสารผู้ปกครอง', nameEn: 'Parent Comms', href: '/admin/communications', Icon: MessageCircle, keywords: 'สื่อสาร ผู้ปกครอง แชท comms', featured: true },
      { id: 'admin_notifications', nameTh: 'ส่งแจ้งเตือน', nameEn: 'Notifications', href: '/admin/notifications', Icon: Bell, keywords: 'แจ้งเตือน push notification' },
      { id: 'admin_website', nameTh: 'เว็บไซต์โรงเรียน', nameEn: 'Website CMS', href: '/admin/website', Icon: Globe, keywords: 'เว็บไซต์ ข่าวสาร website' },
      { id: 'admin_google_business', nameTh: 'เวลาเปิด-ปิด Google', nameEn: 'Google Business', href: '/admin/google-business', Icon: MapPin, keywords: 'google business maps เวลาเปิดปิด วันหยุด hours' },
      { id: 'school_visits', nameTh: 'นัดเยี่ยมชมโรงเรียน', nameEn: 'School Visits', href: '/admin/school-visits', Icon: School, keywords: 'เยี่ยมชมโรงเรียน school visit นัดหมาย สมัครเรียน' },
      { id: 'admin_forms', nameTh: 'แบบฟอร์ม', nameEn: 'Forms', href: '/admin/forms', Icon: FileText, keywords: 'ฟอร์ม แบบสอบถาม forms' },
      { id: 'post_assistant', nameTh: 'Post Assistant', nameEn: 'Post Studio', href: '/post-assistant', Icon: Sparkles, keywords: 'โพสต์ facebook ig social' },
      { id: 'audio_remote', nameTh: 'กระจายเสียง', nameEn: 'Audio PA', href: '/audio-remote', Icon: Radio, keywords: 'เสียงตามสาย ออด ประกาศ audio' },
      { id: 'admin_signage', nameTh: 'จอทีวี Signage', nameEn: 'Signage TV', href: '/admin/signage', Icon: Tv, keywords: 'ทีวี จอ signage' },
      { id: 'room_booking', nameTh: 'จองห้องประชุม', nameEn: 'Room Booking', href: '/admin/room-booking', Icon: DoorOpen, keywords: 'จองห้อง ประชุม room booking' },
      { id: 'qr_generator', nameTh: 'สร้าง QR', nameEn: 'QR Code', href: '/qr-generator', Icon: QrCode, keywords: 'qr code สร้างคิวอาร์' },
    ],
  },
];

export default function HomeLaunchpad() {
  const { user, appUser, role, isLoading } = useAuth();
  const { language, dict } = useLanguage();
  const isTh = language === 'th';
  const prefersReducedMotion = useReducedMotion();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const adminEmails = ['admin@somkidvittaya.ac.th', 'peerawat@somkidvittaya.ac.th', 'media@somkidvittaya.ac.th'];
  const isAdmin =
    appUser?.role === 'admin' ||
    role === 'admin' ||
    (user?.email ? adminEmails.includes(user.email.toLowerCase()) : false);
  const assignedFeatures = appUser?.assigned_features || [];
  const showAll = isAdmin && assignedFeatures.length === 0;

  const accessibleDepartments = useMemo(
    () =>
      DEPARTMENTS.map((dept) => ({
        ...dept,
        tools: dept.tools.filter(
          (tool) =>
            tool.id === 'staff_leave_portal' ||
            tool.id === 'staff_id_card' ||
            isAdmin ||
            showAll ||
            assignedFeatures.includes(tool.id) ||
            (role === 'executive' && tool.id === 'admin_leave')
        ),
      })).filter((dept) => dept.tools.length > 0),
    [isAdmin, showAll, assignedFeatures, role]
  );

  if (isLoading || (!appUser && user)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#1F1B16]/15 border-t-[#7B1C3E] rounded-full animate-spin" />
          <p className="text-[#7B7266] text-sm">{dict.common.loading}</p>
        </div>
      </div>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleDepartments = accessibleDepartments
    .filter((dept) => selectedDeptId === 'all' || dept.id === selectedDeptId)
    .map((dept) => {
      if (!normalizedQuery) return dept;
      return {
        ...dept,
        tools: dept.tools.filter(
          (tool) =>
            tool.nameTh.toLowerCase().includes(normalizedQuery) ||
            tool.nameEn.toLowerCase().includes(normalizedQuery) ||
            tool.keywords.toLowerCase().includes(normalizedQuery) ||
            dept.titleTh.toLowerCase().includes(normalizedQuery) ||
            dept.titleEn.toLowerCase().includes(normalizedQuery)
        ),
      };
    })
    .filter((dept) => dept.tools.length > 0);

  const totalVisibleTools = visibleDepartments.reduce((acc, d) => acc + d.tools.length, 0);

  let displayName = appUser?.full_name;
  if (!displayName) {
    if (user?.email?.toLowerCase() === 'admin@somkidvittaya.ac.th') displayName = 'Workspace Admin';
    else if (user?.email?.toLowerCase() === 'peerawat@somkidvittaya.ac.th') displayName = 'Peerawat';
    else if (user?.email?.toLowerCase() === 'media@somkidvittaya.ac.th') displayName = 'Media';
    else displayName = user?.email ? user.email.split('@')[0] : isTh ? 'ผู้ใช้งาน' : 'Staff';
  }

  const userRole = isAdmin ? 'admin' : appUser?.role || role;
  const roleBadge = getRoleConfig(userRole);
  const roleLabel = isTh ? roleBadge.labelTh : roleBadge.labelEn;

  const todayLabel = new Intl.DateTimeFormat(isTh ? 'th-TH' : 'en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const canAccessKpi =
    isAdmin || showAll || assignedFeatures.includes('admin_kpi');
  const canAccessCalendar =
    isAdmin || showAll || assignedFeatures.includes('calendar');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 font-sans text-[#1F1B16]">
      {/* Super App Command Deck: Context + Daily Quick Shortcuts */}
      <section className="bg-white rounded-2xl border border-[#1F1B16]/10 shadow-[0_1px_3px_rgba(0,0,0,0.04)] overflow-hidden">
        {/* Top Context Strip */}
        <div className="px-5 py-4 sm:px-6 border-b border-[#1F1B16]/8 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#7B1C3E] text-white flex items-center justify-center font-semibold text-base shrink-0">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-semibold text-[#1F1B16] truncate">
                  {displayName}
                </h1>
                <span className="text-xs px-2 py-0.5 rounded-md bg-[#F5F4F2] text-[#5E554A] border border-[#1F1B16]/8 font-medium">
                  {roleLabel}
                </span>
              </div>
              <p className="text-xs text-[#7B7266] tabular-nums">{todayLabel}</p>
            </div>
          </div>

          {/* Inline Search inside Super App Header */}
          <div className="relative sm:w-64 shrink-0">
            <Search
              className="w-4 h-4 text-[#7B7266] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isTh ? 'ค้นหาบริการ...' : 'Search services...'}
              aria-label={isTh ? 'ค้นหาบริการ' : 'Search services'}
              className="w-full h-10 pl-9 pr-9 rounded-[10px] bg-[#F5F4F2]/80 focus:bg-white border border-[#1F1B16]/10 text-sm text-[#1F1B16] placeholder:text-[#7B7266] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7B1C3E] transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={isTh ? 'ล้างคำค้นหา' : 'Clear search'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-[6px] text-[#7B7266] hover:text-[#1F1B16]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 h-5 rounded-[4px] border border-[#1F1B16]/12 bg-white text-[11px] font-medium text-[#7B7266] pointer-events-none">
                /
              </kbd>
            )}
          </div>
        </div>

        {/* Daily Super-App Quick Actions Row */}
        <div className="p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-3 bg-[#FAF9F7]">
          {/* 1. Primary Action: Attendance */}
          <Link
            href="/attendance"
            className="group p-3.5 rounded-xl bg-[#7B1C3E] hover:bg-[#651632] text-white flex items-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1C3E]"
          >
            <div className="w-11 h-11 rounded-[10px] bg-white/15 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold leading-tight truncate">
                {isTh ? 'ลงเวลาทำงาน' : 'Attendance'}
              </div>
              <div className="text-[11px] text-white/75 truncate mt-0.5">
                {isTh ? 'เข้า-ออกงาน & อันดับ' : 'Punch & Rank'}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-white/60 shrink-0 hidden sm:block" aria-hidden="true" />
          </Link>

          {/* 2. Secondary Action: Leave */}
          <Link
            href="/leave"
            className="group p-3.5 rounded-xl bg-white hover:bg-[#F5F4F2] border border-[#1F1B16]/10 text-[#1F1B16] flex items-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1C3E]"
          >
            <div className="w-11 h-11 rounded-[10px] bg-[#1B3A6B]/[0.1] text-[#1B3A6B] flex items-center justify-center shrink-0">
              <CalendarPlus className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold leading-tight truncate">
                {isTh ? 'แจ้งลา / ไปราชการ' : 'Leave & Duty'}
              </div>
              <div className="text-[11px] text-[#7B7266] truncate mt-0.5">
                {isTh ? 'ส่งใบลาและติดตามผล' : 'Submit & track'}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#7B7266]/60 shrink-0 hidden sm:block" aria-hidden="true" />
          </Link>

          {/* 3. Quick Shortcut: KPI */}
          {canAccessKpi && (
            <Link
              href="/admin/kpi"
              className="group p-3.5 rounded-xl bg-white hover:bg-[#F5F4F2] border border-[#1F1B16]/10 text-[#1F1B16] flex items-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1C3E]"
            >
              <div className="w-11 h-11 rounded-[10px] bg-[#B45309]/[0.1] text-[#B45309] flex items-center justify-center shrink-0">
                <Award className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold leading-tight truncate">
                  {isTh ? 'ประเมิน KPI' : 'Staff KPI'}
                </div>
                <div className="text-[11px] text-[#7B7266] truncate mt-0.5">
                  {isTh ? 'ตนเอง / กรรมการ / 360°' : 'Self & 360° Peer'}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#7B7266]/60 shrink-0 hidden sm:block" aria-hidden="true" />
            </Link>
          )}

          {/* 4. Quick Shortcut: Calendar */}
          {canAccessCalendar && (
            <Link
              href="/calendar"
              className="group p-3.5 rounded-xl bg-white hover:bg-[#F5F4F2] border border-[#1F1B16]/10 text-[#1F1B16] flex items-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1C3E]"
            >
              <div className="w-11 h-11 rounded-[10px] bg-[#15803D]/[0.1] text-[#15803D] flex items-center justify-center shrink-0">
                <CalendarDays className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold leading-tight truncate">
                  {isTh ? 'ปฏิทิน & เวรครู' : 'Calendar'}
                </div>
                <div className="text-[11px] text-[#7B7266] truncate mt-0.5">
                  {isTh ? 'ตารางกิจกรรมโรงเรียน' : 'Events & duty'}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#7B7266]/60 shrink-0 hidden sm:block" aria-hidden="true" />
            </Link>
          )}
        </div>
      </section>

      {/* Department Filter Tabs */}
      {accessibleDepartments.length > 0 && (
        <div
          role="tablist"
          aria-label={isTh ? 'ฝ่ายงาน' : 'Departments'}
          className="flex items-center gap-2 overflow-x-auto pb-1 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedDeptId === 'all'}
            onClick={() => setSelectedDeptId('all')}
            className={`snap-start shrink-0 h-9 px-3.5 rounded-xl text-xs sm:text-sm font-medium border inline-flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1C3E] cursor-pointer ${
              selectedDeptId === 'all'
                ? 'bg-[#1F1B16] text-white border-[#1F1B16]'
                : 'bg-white text-[#5E554A] border-[#1F1B16]/10 hover:text-[#1F1B16] hover:border-[#1F1B16]/20'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isTh ? 'ทั้งหมด' : 'All'}</span>
          </button>

          {accessibleDepartments.map((dept) => {
            const active = selectedDeptId === dept.id;
            const DeptIcon = dept.Icon;
            return (
              <button
                key={dept.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDeptId(dept.id)}
                className={`snap-start shrink-0 h-9 px-3.5 rounded-xl text-xs sm:text-sm font-medium border inline-flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1C3E] cursor-pointer ${
                  active
                    ? 'bg-[#1F1B16] text-white border-[#1F1B16]'
                    : 'bg-white text-[#5E554A] border-[#1F1B16]/10 hover:text-[#1F1B16] hover:border-[#1F1B16]/20'
                }`}
              >
                <DeptIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isTh ? dept.shortTh : dept.shortEn}</span>
                <span
                  className={`text-xs tabular-nums ${
                    active ? 'text-white/70' : 'text-[#7B7266]'
                  }`}
                >
                  {dept.tools.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Super App Squircle Icon Grid by Department */}
      {accessibleDepartments.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center border border-[#1F1B16]/8">
          <Settings
            className="w-8 h-8 text-[#7B7266] mx-auto mb-3"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <h2 className="text-base font-medium text-[#1F1B16] mb-1">
            {isTh ? 'ยังไม่มีโมดูลที่ได้รับสิทธิ์' : 'No modules assigned'}
          </h2>
          <p className="text-sm text-[#7B7266]">
            {isTh
              ? 'ติดต่อผู้ดูแลระบบเพื่อเปิดสิทธิ์การใช้งาน'
              : 'Contact your administrator to request module access'}
          </p>
        </div>
      ) : visibleDepartments.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-[#1F1B16]/8 space-y-3">
          <p className="text-sm font-medium text-[#1F1B16]">
            {isTh
              ? `ไม่พบบริการสำหรับ "${searchQuery}"`
              : `No services matching "${searchQuery}"`}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedDeptId('all');
            }}
            className="h-9 px-3.5 rounded-[10px] bg-[#1F1B16] text-white text-xs font-medium hover:bg-[#1F1B16]/90 active:scale-[0.98] cursor-pointer"
          >
            {isTh ? 'แสดงทั้งหมด' : 'Show all'}
          </button>
        </div>
      ) : (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-5"
        >
          {normalizedQuery && (
            <p className="text-xs text-[#7B7266] tabular-nums">
              {isTh ? `พบ ${totalVisibleTools} บริการ` : `${totalVisibleTools} services`}
            </p>
          )}

          {visibleDepartments.map((dept) => {
            const DeptIcon = dept.Icon;
            return (
            <section
              key={dept.id}
              className="bg-white rounded-2xl border border-[#1F1B16]/10 shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden"
            >
              <header className="px-5 py-3.5 border-b border-[#1F1B16]/8 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${dept.tileBg}`}
                    aria-hidden="true"
                  >
                    <DeptIcon className="w-4 h-4" strokeWidth={1.9} />
                  </div>
                  <h2 className="text-sm sm:text-base font-semibold text-[#1F1B16] truncate">
                    {isTh ? dept.titleTh : dept.titleEn}
                  </h2>
                </div>
                <span className="text-xs text-[#7B7266] tabular-nums shrink-0">
                  {dept.tools.length}
                </span>
              </header>

              <div className="p-3 sm:p-4 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3">
                {dept.tools.map((tool) => {
                  const Icon = tool.Icon;
                  return (
                    <Link
                      key={tool.id}
                      href={tool.href}
                      className="group p-3 rounded-xl flex flex-col items-center text-center gap-2 hover:bg-[#FAF9F7] border border-transparent hover:border-[#1F1B16]/8 transition-colors duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1C3E]"
                    >
                      <div
                        className={`w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 ${
                          tool.featured ? dept.tileFeaturedBg : dept.tileBg
                        }`}
                      >
                        <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <span className="text-xs font-medium text-[#1F1B16] group-hover:text-[#7B1C3E] transition-colors leading-snug line-clamp-2">
                        {isTh ? tool.nameTh : tool.nameEn}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}
