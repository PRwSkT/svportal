-- Google Business Profile Integration: Settings & Sync Logs
-- Enables managing regular opening hours and syncing holidays/special hours from SV Portal

CREATE TABLE IF NOT EXISTS public.google_business_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  is_connected BOOLEAN NOT NULL DEFAULT FALSE,
  connected_email TEXT,
  connected_at TIMESTAMPTZ,
  encrypted_refresh_token TEXT,
  encrypted_access_token TEXT,
  token_expires_at TIMESTAMPTZ,

  -- Selected Google Business Profile Account & Location
  account_name TEXT,          -- e.g. accounts/123456789
  account_display_name TEXT,
  location_name TEXT,         -- e.g. locations/987654321
  location_title TEXT,
  location_address TEXT,

  -- Regular weekly opening hours (SV Portal source of truth)
  -- Array of { day: 'MONDAY'|..., isOpen: boolean, openTime: '07:30', closeTime: '16:30' }
  regular_hours JSONB NOT NULL DEFAULT '[
    {"day":"MONDAY","isOpen":true,"openTime":"07:30","closeTime":"16:30"},
    {"day":"TUESDAY","isOpen":true,"openTime":"07:30","closeTime":"16:30"},
    {"day":"WEDNESDAY","isOpen":true,"openTime":"07:30","closeTime":"16:30"},
    {"day":"THURSDAY","isOpen":true,"openTime":"07:30","closeTime":"16:30"},
    {"day":"FRIDAY","isOpen":true,"openTime":"07:30","closeTime":"16:30"},
    {"day":"SATURDAY","isOpen":false,"openTime":"08:00","closeTime":"12:00"},
    {"day":"SUNDAY","isOpen":false,"openTime":"08:00","closeTime":"12:00"}
  ]'::jsonb,

  -- Manual special hours overrides (half-days, special open Saturdays, extra closures)
  -- Array of { id, title, startDate: 'YYYY-MM-DD', endDate: 'YYYY-MM-DD', closed: boolean, openTime?: '08:00', closeTime?: '12:00' }
  custom_special_hours JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Sync options
  sync_calendar_holidays BOOLEAN NOT NULL DEFAULT TRUE,
  auto_sync_on_calendar_change BOOLEAN NOT NULL DEFAULT FALSE,
  sync_horizon_days INTEGER NOT NULL DEFAULT 180,

  -- Last sync status
  last_synced_at TIMESTAMPTZ,
  last_sync_status TEXT,      -- 'success' | 'error' | 'validated'
  last_sync_message TEXT,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed default singleton row
INSERT INTO public.google_business_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Audit/History log for Google Business Profile sync operations
CREATE TABLE IF NOT EXISTS public.google_business_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL,       -- 'sync_hours' | 'validate_hours' | 'pull_hours' | 'auto_sync' | 'connect' | 'disconnect'
  status TEXT NOT NULL,       -- 'success' | 'error'
  summary TEXT,
  payload JSONB,
  response JSONB,
  triggered_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gbp_sync_logs_created_at
  ON public.google_business_sync_logs (created_at DESC);

-- Enable RLS (accessed via server-side service role / admin client)
ALTER TABLE public.google_business_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_business_sync_logs ENABLE ROW LEVEL SECURITY;
