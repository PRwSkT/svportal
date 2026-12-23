'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bell, X, Loader2, Share, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeToPushNotifications } from '@/lib/notifications/client';

const DISMISS_KEY = 'sv_push_optin_dismissed_v3';
const DISMISS_DAYS = 7;

const PUBLIC_PREFIXES = [
  '/forms',
  '/parents',
  '/verify',
  '/login',
  '/tv',
  '/room-display',
  '/llc-display',
  '/room-checkin',
  '/portal',
  '/download',
];

type PromptMode = 'hidden' | 'prompt' | 'ios_install' | 'denied';

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((window.navigator as any).standalone)
  );
}

export function PushOptInPrompt() {
  const { user, role, isLoading } = useAuth();
  const pathname = usePathname() || '/';
  const [mode, setMode] = useState<PromptMode>('hidden');
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    if (isLoading || !user) return;
    if (PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) return;
    if (typeof window === 'undefined') return;

    // Respect temporary dismissal (7 days)
    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || '0');
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_DAYS * 24 * 60 * 60 * 1000) {
        return;
      }
    } catch {
      // Ignore storage errors
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const showWithDelay = (nextMode: PromptMode) => {
      timer = setTimeout(() => {
        if (!cancelled) setMode(nextMode);
      }, 600);
    };

    (async () => {
      // Case 1: iOS / iPadOS in regular Safari tab (Web Push requires Add to Home Screen)
      if (isIosDevice() && !isStandalonePwa() && !('Notification' in window)) {
        showWithDelay('ios_install');
        return;
      }

      if (!('Notification' in window) || !('serviceWorker' in navigator)) return;

      // Case 2: Permission was previously blocked in browser
      if (Notification.permission === 'denied') {
        showWithDelay('denied');
        return;
      }

      // Case 3: Permission granted — verify active push subscription exists
      if (Notification.permission === 'granted') {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          const sub = reg ? await reg.pushManager.getSubscription() : null;
          if (sub) return; // Already subscribed on this device
        } catch {
          // Proceed to prompt if subscription check fails
        }
      }

      // Case 4: Ready to prompt for Web Push opt-in
      showWithDelay('prompt');
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isLoading, user, pathname]);

  const handleDismiss = () => {
    setMode('hidden');
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore
    }
  };

  const handleEnable = async () => {
    setSubscribing(true);
    try {
      const res = await subscribeToPushNotifications({
        userRole: role || 'staff',
      });
      if (res.success) {
        toast.success('เปิดรับการแจ้งเตือนเรียบร้อยแล้ว');
        setMode('hidden');
      } else {
        toast.error(res.error || 'ไม่สามารถเปิดรับการแจ้งเตือนได้');
        if (res.permission === 'denied') {
          setMode('denied');
        }
      }
    } finally {
      setSubscribing(false);
    }
  };

  if (mode === 'hidden') return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sv-push-optin-title"
    >
      <div className="bg-white rounded-2xl border border-[#173D66]/12 border-t-[3px] border-t-[#6E0D22] max-w-md w-full p-6 shadow-xl relative">
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="ปิดหน้าต่าง"
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-10 h-10 rounded-xl bg-[#173D66]/8 text-[#173D66] flex items-center justify-center mb-4">
          {mode === 'ios_install' ? <Smartphone className="w-5 h-5" /> : <Bell className="w-5 h-5" />}
        </div>

        {mode === 'prompt' && (
          <>
            <h2 id="sv-push-optin-title" className="text-base font-bold text-[#173D66] leading-snug">
              เปิดรับการแจ้งเตือน SV Portal
            </h2>
            <p className="text-[13.5px] text-slate-600 mt-2 leading-relaxed">
              รับการแจ้งเตือนทันทีเมื่อมีนัดเยี่ยมชมโรงเรียน งานเร่งด่วน คำขออนุมัติ และการแจ้งเตือนลงเวลาบนอุปกรณ์นี้
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleDismiss}
                disabled={subscribing}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                ไว้ทีหลัง
              </button>
              <button
                type="button"
                onClick={handleEnable}
                disabled={subscribing}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#6E0D22] hover:bg-[#570A1B] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {subscribing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>กำลังเปิด...</span>
                  </>
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5" />
                    <span>เปิดรับแจ้งเตือน</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {mode === 'ios_install' && (
          <>
            <h2 id="sv-push-optin-title" className="text-base font-bold text-[#173D66] leading-snug">
              เปิดรับแจ้งเตือนบน iPhone / iPad
            </h2>
            <p className="text-[13.5px] text-slate-600 mt-2 leading-relaxed">
              Safari บน iOS ต้องเพิ่ม SV Portal ลงหน้าจอโฮมก่อนจึงจะรับแจ้งเตือนแบบเด้งได้:
            </p>
            <ol className="mt-3 space-y-1.5 text-[13px] text-slate-700 list-decimal list-inside bg-[#F7F6F1] rounded-xl p-3.5">
              <li>
                แตะปุ่มแชร์ <Share className="w-3.5 h-3.5 inline mx-0.5 text-[#173D66]" /> ด้านล่างหน้าจอ Safari
              </li>
              <li>เลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong></li>
              <li>เปิด <strong>SV Portal</strong> จากหน้าจอโฮมแล้วกดเปิดรับแจ้งเตือน</li>
            </ol>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={handleDismiss}
                className="px-4 py-2 bg-[#173D66] hover:bg-[#112E4D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                รับทราบ
              </button>
            </div>
          </>
        )}

        {mode === 'denied' && (
          <>
            <h2 id="sv-push-optin-title" className="text-base font-bold text-[#173D66] leading-snug">
              การแจ้งเตือนถูกปิดไว้ในเบราว์เซอร์
            </h2>
            <p className="text-[13.5px] text-slate-600 mt-2 leading-relaxed">
              อุปกรณ์นี้ปิดสิทธิ์การแจ้งเตือนของ SV Portal ไว้ หากต้องการรับแจ้งเตือนนัดเยี่ยมชมและลงเวลา กรุณากดไอคอนตั้งค่าข้างแถบ URL แล้วเปลี่ยนสิทธิ์ <strong>Notifications</strong> เป็น <strong>อนุญาต (Allow)</strong> จากนั้นรีเฟรชหน้านี้
            </p>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={handleDismiss}
                className="px-4 py-2 bg-[#173D66] hover:bg-[#112E4D] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                รับทราบ
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

