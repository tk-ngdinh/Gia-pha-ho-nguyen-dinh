import { getDb } from '~/db/client';
import { siteSettings } from '~/db/schema';

import { DEFAULT_SITE_SETTINGS, parseSiteSettings, type SiteSettings } from './site-settings';

// Bộ nhớ đệm theo request: layout và trang cùng gọi mà chỉ truy vấn DB một lần.
const cache = new WeakMap<Request, Promise<SiteSettings>>();

/** Đọc site_settings; nếu DB chưa migrate thì trả giá trị mặc định để trang vẫn hiển thị. */
export function loadSiteSettings(request: Request): Promise<SiteSettings> {
  let pending = cache.get(request);
  if (!pending) {
    pending = query();
    cache.set(request, pending);
  }
  return pending;
}

async function query(): Promise<SiteSettings> {
  try {
    const rows = await getDb()
      .select({ key: siteSettings.key, value: siteSettings.value })
      .from(siteSettings);
    return parseSiteSettings(rows);
  } catch (error) {
    console.warn('[site_settings] Không đọc được, dùng giá trị mặc định:', error);
    return { ...DEFAULT_SITE_SETTINGS };
  }
}
