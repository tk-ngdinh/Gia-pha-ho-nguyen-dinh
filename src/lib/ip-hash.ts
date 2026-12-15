// Mã nhận diện IP để giới hạn tần suất (form liên hệ, đăng nhập) mà KHÔNG lưu IP thô.
// HMAC-SHA256 với khoá bí mật `IP_HASH_SECRET` (không nằm trong repo): không có khoá thì không
// thể dò ngược IPv4 bằng cách thử hết 2^32 địa chỉ. Khoá không đổi theo ngày → cửa sổ giới hạn
// trượt liên tục, không bị reset lúc nửa đêm.

const encoder = new TextEncoder();
const keyCache = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string): Promise<CryptoKey> {
  let key = keyCache.get(secret);
  if (!key) {
    key = crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    keyCache.set(secret, key);
  }
  return key;
}

/**
 * HMAC-SHA256(secret, `<mục đích>|<ip>`), lấy 16 byte đầu dạng hex (32 ký tự). `purpose` tách
 * riêng từng tính năng để mã của cùng một IP ở form liên hệ và ở đăng nhập không nối được với nhau.
 */
export async function hashIp(ip: string, secret: string, purpose = 'lien-he'): Promise<string> {
  if (!secret) throw new Error('hashIp: thiếu khoá bí mật');
  const sig = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    encoder.encode(`${purpose}|${ip.trim().toLowerCase()}`),
  );
  return [...new Uint8Array(sig)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Bản ghi còn trong cửa sổ trượt `windowMs` tính từ `now` (dùng chung cho truy vấn và test). */
export const windowStart = (now: Date, windowMs: number) => new Date(now.getTime() - windowMs);
