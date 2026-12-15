// Ảnh placeholder SVG tự tạo cho album mẫu (không dùng ảnh thật).
const escapeXml = (s: string) =>
  s.replace(
    /[<>&"']/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!,
  );

export function placeholderSvg(options: {
  width: number;
  height: number;
  title: string;
  caption: string;
  palette: [string, string];
}): string {
  const { width, height, title, caption, palette } = options;
  const fs = Math.round(width / 22);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${palette[0]}"/><stop offset="1" stop-color="${palette[1]}"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<g fill="none" stroke="#e9d9a6" stroke-opacity=".35" stroke-width="${Math.max(2, width / 400)}">
<rect x="${width * 0.04}" y="${height * 0.06}" width="${width * 0.92}" height="${height * 0.88}"/>
<path d="M${width * 0.3} ${height * 0.62} L${width * 0.5} ${height * 0.32} L${width * 0.7} ${height * 0.62} Z"/>
<rect x="${width * 0.36}" y="${height * 0.62}" width="${width * 0.28}" height="${height * 0.18}"/>
</g>
<text x="50%" y="${height * 0.2}" text-anchor="middle" font-family="Georgia,serif" font-size="${fs}" fill="#fbf7ef">${escapeXml(caption)}</text>
<text x="50%" y="${height * 0.9}" text-anchor="middle" font-family="sans-serif" font-size="${Math.round(fs * 0.55)}" fill="#fbf7ef" fill-opacity=".85">${escapeXml(title)} · ẢNH MẪU</text>
</svg>`;
}
