import { APP_VERSION } from './version';
import { deviceId } from './storage';
import { GA_MEASUREMENT_ID, GA_API_SECRET } from './analyticsConfig';

/** Anonymous usage analytics via the Google Analytics 4 Measurement Protocol (plain HTTPS, so it works on Fire OS and Vega with no native SDK). Configure it in analyticsConfig.ts. */
const ENDPOINT = 'https://www.google-analytics.com/mp/collect';

export const analyticsConfigured = () => !!GA_MEASUREMENT_ID && !!GA_API_SECRET;

/** Send one event. Never throws, never blocks; sends nothing unless configured and enabled. Only pass non-identifying params (no titles, URLs or server details). */
export async function trackEvent(name: string, enabled: boolean, params: Record<string, string | number> = {}, platform = 'tv'): Promise<void> {
  if (!enabled || !analyticsConfigured()) return;
  try {
    const clientId = await deviceId(); // random per-install id, not linked to any account
    await fetch(`${ENDPOINT}?measurement_id=${encodeURIComponent(GA_MEASUREMENT_ID)}&api_secret=${encodeURIComponent(GA_API_SECRET)}`, {
      method: 'POST',
      body: JSON.stringify({ client_id: clientId, events: [{ name, params: { app_version: APP_VERSION, platform, engagement_time_msec: 1, ...params } }] }),
    });
  } catch {
    /* analytics is best-effort */
  }
}
