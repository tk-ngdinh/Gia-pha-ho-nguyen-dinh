import type { CSSProperties } from 'react';

import { formatLifeYears, type TreePerson } from '~/lib/family-tree';

export const DEFAULT_AVATARS = {
  male: '/avatar/nam.svg',
  female: '/avatar/nu.svg',
  unknown: '/avatar/khac.svg',
} as const;

export function avatarOf(p: TreePerson): string {
  return p.photo ?? DEFAULT_AVATARS[p.gender];
}

/** Ảnh đại diện: người đã mất có ảnh riêng → đen trắng; "chưa rõ" giữ màu. */
export function Avatar({
  person,
  className = '',
  style,
}: {
  person: TreePerson;
  className?: string;
  style?: CSSProperties;
}) {
  const gray = person.living === false && person.photo !== null;
  return (
    <img
      src={avatarOf(person)}
      alt=""
      width={44}
      height={44}
      loading="lazy"
      decoding="async"
      style={style}
      className={`shrink-0 rounded-full object-cover ${gray ? 'grayscale' : ''} ${className}`}
    />
  );
}

export function lifeLine(p: TreePerson): string {
  return formatLifeYears(p);
}
