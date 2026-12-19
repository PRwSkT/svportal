import crypto from 'node:crypto';

/**
 * Netlify Scheduled Function — School Visit Reminders (Day-Before + 1-Hour Before Time)
 * Runs every 30 minutes between 00:00–12:30 UTC (= 07:00–19:30 Asia/Bangkok) every day.
 */
export const config = {
  schedule: '*/30 0-12 * * *',
};

function getEffectiveCronToken(): string | null {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET;
  const svcKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!svcKey) return null;
  return crypto
    .createHmac('sha256', svcKey)
    .update('svportal-school-visit-reminders-cron')
    .digest('hex');
}

export default async function handler() {
  const baseUrl = (
    process.env.URL ||
    process.env.DEPLOY_PRIME_URL ||
    'https://sv-portal.somkidvittaya.ac.th'
  ).replace(/\/$/, '');

  const cronToken = getEffectiveCronToken();
  if (!cronToken) {
    console.error('[SchoolVisit Cron] Missing CRON_SECRET / SUPABASE_SERVICE_ROLE_KEY');
    return new Response(JSON.stringify({ ok: false, error: 'Missing cron auth token' }), {
      status: 500,
    });
  }

  try {
    const res = await fetch(`${baseUrl}/api/cron/school-visit-reminders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cronToken}`,
        'Content-Type': 'application/json',
      },
    });
    const text = await res.text();
    console.log(`[SchoolVisit Cron] status=${res.status} body=${text.slice(0, 300)}`);
    return new Response(text, { status: res.status });
  } catch (err: any) {
    console.error('[SchoolVisit Cron] fetch error:', err?.message || err);
    return new Response(JSON.stringify({ ok: false, error: err?.message }), { status: 500 });
  }
}
