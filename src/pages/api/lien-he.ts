// POST /api/lien-he — nhận tin nhắn liên hệ (form thường, không cần JS), lưu D1, chuyển về
// trang chủ kèm trạng thái. Chống spam: ô bẫy + giới hạn 3 tin / 10 phút theo mã băm IP.
import type { APIRoute } from 'astro';
import { and, count, eq, gt } from 'drizzle-orm';

import { getDb } from '~/db/client';
import { contactMessages } from '~/db/schema';
import { CONTACT_RATE, type ContactStatus, parseContactForm } from '~/lib/contact';
import { hashIp, windowStart } from '~/lib/ip-hash';
import { MissingSecretError } from '~/lib/secret';
import { getIpHashSecret } from '~/lib/secrets.server';

const back = (status: ContactStatus) =>
  new Response(null, {
    status: 303,
    headers: { Location: `/?lien-he=${status}#lien-he`, 'Cache-Control': 'no-store' },
  });

export const POST: APIRoute = async ({ request, clientAddress }) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return back('thieu');
  }
  const parsed = parseContactForm(form);
  // Bot điền ô bẫy: báo "đã gửi" để bot không dò ra, nhưng không lưu gì
  if (parsed.kind === 'spam') return back('da-gui');
  if (parsed.kind === 'invalid') return back(parsed.status);

  try {
    const ip = request.headers.get('CF-Connecting-IP') ?? clientAddress ?? 'khong-ro';
    const ipHash = await hashIp(ip, getIpHashSecret(), 'lien-he');
    const db = getDb();
    // Cửa sổ trượt 10 phút tính từ lúc này (không theo ngày)
    const since = windowStart(new Date(), CONTACT_RATE.windowMs);
    const [recent] = await db
      .select({ n: count() })
      .from(contactMessages)
      .where(and(eq(contactMessages.ipHash, ipHash), gt(contactMessages.createdAt, since)));
    if ((recent?.n ?? 0) >= CONTACT_RATE.max) return back('qua-nhieu');
    await db.insert(contactMessages).values({ ...parsed.value, ipHash });
    return back('da-gui');
  } catch (error) {
    console.error(
      '[lien-he] Không lưu được tin nhắn:',
      // Lỗi DB có thể chứa giá trị người dùng nhập → chỉ in tên lỗi; lỗi thiếu secret in đủ
      error instanceof MissingSecretError
        ? error.message
        : error instanceof Error
          ? error.name
          : error,
    );
    return back('loi');
  }
};

export const ALL: APIRoute = () =>
  new Response('Chỉ nhận POST.', { status: 405, headers: { Allow: 'POST' } });
