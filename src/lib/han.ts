// Nhận biết chữ Hán – Nôm (CJK, kể cả mở rộng B–G) để chỉ nạp phông Hán khi trang thật sự cần.
const HAN = /[㐀-鿿豈-﫿\u{20000}-\u{3134f}]/u;

export const containsHan = (s: string | null | undefined) => !!s && HAN.test(s);
