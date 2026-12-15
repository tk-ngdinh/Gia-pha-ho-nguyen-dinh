// /su-kien.ics — lịch giỗ & sự kiện 3 năm tới (RFC 5545). Dùng cho nút tải và đăng ký webcal://.
import type { APIRoute } from 'astro';

import { addYears, occurrencesBetween } from '~/lib/calendar';
import { loadCalendarSources } from '~/lib/content.server';
import { buildIcs } from '~/lib/ics';
import { todayInVietnam } from '~/lib/lunar';
import { clanTitle } from '~/lib/site-settings';
import { loadSiteSettings } from '~/lib/site-settings.server';

export const GET: APIRoute = async ({ request, url }) => {
  try {
    const [{ memorials, events }, settings] = await Promise.all([
      loadCalendarSources(),
      loadSiteSettings(request),
    ]);
    const today = todayInVietnam();
    const entries = occurrencesBetween(memorials, events, today, addYears(today, 3));
    const body = buildIcs(entries, {
      calendarName: `Lịch giỗ – ${clanTitle(settings.clanName)}`,
      siteUrl: url.origin,
      now: new Date(),
    });
    return new Response(body, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="lich-gio.ics"',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('[su-kien.ics]', error);
    return new Response('Không tạo được lịch, vui lòng thử lại sau.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '300' },
    });
  }
};
