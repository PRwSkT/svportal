'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bell, X, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeToPushNotifications } from '@/lib/notifications/client';

const DISMISS_KEY = 'sv_push_optin_dismissed_v2';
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

export function PushOptInPrompt() {
  const { user, role, isLoading } = useAuth();
  const pathname = usePathname() || '/';
  const [visible, setVisible] = useState(false);
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    if (isLoading || !user) return;
    if (PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) return;
    if (typeof window === 'undefined') return;
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return;

    // Never nag if user explicitly blocked notifications in browser settings
    if (Notification.permission === 'denied') return;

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
    (async () => {
      try {
        if (Notification.permission === 'granted') {
          const reg = await navigator.serviceWorker.getRegistration();
          const sub = reg ? await reg.pushManager.getSubscription() : null;
          if (sub) return; // Already subscribed on this device
        }
        if (!cancelled) {
          setTimeout(() => {
            if (!cancelled) setVisible(true);
          }, 1200);
        }
      } catch {
        // Ignore browser pushManager errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoading, user, pathname]);

  const handleDismiss = () => {
    setVisible(false);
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
        setVisible(false);
      } else {
        toast.error(res.error || 'ไม่สามารถเปิดรับการแจ้งเตือนได้');
        if (res.permission === 'denied') {
          setVisible(false);
        }
      }
    } finally {
      setSubscribing(false);
    }
  };

  if (!visible) return null;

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
          <Bell className="w-5 h-5" />
        </div>

        <h2 id="sv-push-optin-title" className="text-base font-bold text-[#173D66] leading-snug">
          เปิดรับการแจ้งเตือน SV Portal
        </h2>
        <p className="text-[13.5px] text-slate-600 mt-2 leading-relaxed">
          รับการแจ้งเตือนทันทีเมื่อมีนัดเยี่ยมชมโรงเรียน งานเร่งด่วน คำขออนุมัติ และการแจ้งเตือนประจำวันบนอุปกรณ์นี้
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
      </div>
    </div>
  );
}
