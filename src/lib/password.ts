// Băm mật khẩu PBKDF2-SHA256 qua Web Crypto — chạy được cả trong Cloudflare Worker
// lẫn Node (script create-admin). Không import gì để dùng chung ở mọi môi trường.
//
// Định dạng lưu: `pbkdf2-sha256$<vòng lặp>$<salt base64>$<hash base64>`
// Ghi kèm thuật toán và tham số để sau này nâng cấp mà vẫn verify được chuỗi cũ.

export const PASSWORD_ALGORITHM = 'pbkdf2-sha256';
/** Mức tối đa Workers hỗ trợ cho PBKDF2 (vượt quá sẽ bị từ chối). */
export const PBKDF2_ITERATIONS = 100_000;
export const PBKDF2_MAX_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function derive(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  length: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password.normalize('NFKC')),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

/** So sánh thời gian hằng để tránh lộ thông tin qua thời gian phản hồi. */
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i]! ^ b[i]!;
  return diff === 0;
}

export async function hashPassword(
  password: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<string> {
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_MAX_ITERATIONS) {
    throw new RangeError(`Số vòng PBKDF2 không hợp lệ: ${iterations}`);
  }
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, iterations, HASH_BYTES);
  return [PASSWORD_ALGORITHM, iterations, toBase64(salt), toBase64(hash)].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4) return false;
  const [algorithm, iterText, saltText, hashText] = parts as [string, string, string, string];
  if (algorithm !== PASSWORD_ALGORITHM) return false;
  const iterations = Number(iterText);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > PBKDF2_MAX_ITERATIONS) {
    return false;
  }
  let salt: Uint8Array<ArrayBuffer>;
  let expected: Uint8Array;
  try {
    salt = fromBase64(saltText);
    expected = fromBase64(hashText);
  } catch {
    return false;
  }
  if (expected.length === 0) return false;
  const actual = await derive(password, salt, iterations, expected.length);
  return timingSafeEqual(actual, expected);
}

/** Chuỗi băm có cần băm lại (khi đổi thuật toán / tăng số vòng) hay không. */
export function needsRehash(stored: string): boolean {
  const [algorithm, iterText] = stored.split('$');
  return algorithm !== PASSWORD_ALGORITHM || Number(iterText) !== PBKDF2_ITERATIONS;
}
