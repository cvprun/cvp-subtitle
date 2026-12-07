/**
 * ASS 색 표기 ↔ 컬러 피커 값 변환.
 *
 * ASS 는 `&HAABBGGRR` — 바이트 순서가 RGB 의 역순이고, **AA 는 불투명도가 아니라
 * 투명도**다(00 = 완전 불투명, FF = 완전 투명). 오버라이드 태그에서는 알파를 뺀
 * `&HBBGGRR` 6자리도 쓴다. UI 는 `#RRGGBB` + 0~1 불투명도를 다루므로 양쪽을
 * 오가는 변환을 한 곳에 모은다.
 */

export interface AssColor {
  /** `#RRGGBB` (소문자). */
  hex: string;
  /** 0 = 투명, 1 = 불투명. ASS 의 AA 와 반대 방향이다. */
  opacity: number;
}

const DEFAULT: AssColor = {hex: '#ffffff', opacity: 1};

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** `&HAABBGGRR` / `&HBBGGRR` / `HAABBGGRR` 등을 관대하게 읽는다. */
export function parseAssColor(raw: string | undefined | null): AssColor {
  if (!raw) return DEFAULT;
  const digits = raw.trim().replace(/^&?H?/i, '').replace(/&$/, '');
  if (!/^[0-9a-f]+$/i.test(digits)) return DEFAULT;

  // 8자리면 알파 포함, 6자리면 불투명으로 본다. 그 밖의 길이는 앞을 0으로 채운다.
  const padded = digits.length >= 8 ? digits.slice(-8) : digits.padStart(6, '0');
  const hasAlpha = padded.length === 8;
  const alpha = hasAlpha ? parseInt(padded.slice(0, 2), 16) : 0;
  const bgr = hasAlpha ? padded.slice(2) : padded;

  const blue = bgr.slice(0, 2);
  const green = bgr.slice(2, 4);
  const red = bgr.slice(4, 6);

  return {
    hex: `#${red}${green}${blue}`.toLowerCase(),
    // AA 는 투명도라 뒤집어야 불투명도가 된다.
    opacity: Number((1 - alpha / 255).toFixed(3)),
  };
}

/** `#RRGGBB` + 불투명도를 ASS 표기로. 스타일 필드에는 8자리 형식을 쓴다. */
export function formatAssColor({hex, opacity}: AssColor): string {
  const clean = hex.replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map(ch => ch + ch)
          .join('')
      : clean.padStart(6, '0').slice(-6);

  const red = full.slice(0, 2);
  const green = full.slice(2, 4);
  const blue = full.slice(4, 6);
  const alpha = clampByte((1 - opacity) * 255)
    .toString(16)
    .padStart(2, '0');

  return `&H${alpha}${blue}${green}${red}`.toUpperCase();
}

/** 오버라이드 태그용 6자리 표기(`{\c&HBBGGRR&}`). */
export function formatAssColorTag(hex: string): string {
  const clean = hex.replace(/^#/, '').padStart(6, '0').slice(-6);
  const bgr = clean.slice(4, 6) + clean.slice(2, 4) + clean.slice(0, 2);
  return `&H${bgr.toUpperCase()}&`;
}
