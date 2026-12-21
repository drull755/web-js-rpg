/** Битовые маски (туман войны локации) ↔ base64 для LocationDiff.explored. Чистый TS. */

/** Маска 0/1 по клеткам → упакованные биты (младший бит — первая клетка байта) → base64. */
export function encodeBits(mask: ArrayLike<number>): string {
  const bytes = new Uint8Array(Math.ceil(mask.length / 8));
  for (let i = 0; i < mask.length; i++) if (mask[i]) bytes[i >> 3]! |= 1 << (i & 7);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

/** base64 → маска 0/1 длины `size`. Битая строка — пустая маска. */
export function decodeBits(b64: string | undefined, size: number): Uint8Array {
  const out = new Uint8Array(size);
  if (!b64) return out;
  let bin: string;
  try {
    bin = atob(b64);
  } catch {
    return out;
  }
  const n = Math.min(size, bin.length * 8);
  for (let i = 0; i < n; i++) if (bin.charCodeAt(i >> 3) & (1 << (i & 7))) out[i] = 1;
  return out;
}
