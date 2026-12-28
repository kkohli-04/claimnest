/** Trusts the file's own first bytes, not the name or type the browser claims. */
export function sniff(b: Uint8Array): string | null {
  const is = (at: number, ...bytes: number[]) => bytes.every((x, i) => b[at + i] === x);
  if (is(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (is(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (is(0, 0x52, 0x49, 0x46, 0x46) && is(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  if (is(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  return null;
}
