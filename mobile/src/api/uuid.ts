/** Tiny RFC 4122 v4 UUID generator (no deps). Uses crypto.getRandomValues when available. */
export function uuidv4(rand?: () => number): string {
  const bytes = new Array<number>(16);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (!rand && c?.getRandomValues) {
    const arr = new Uint8Array(16);
    c.getRandomValues(arr);
    for (let i = 0; i < 16; i++) bytes[i] = arr[i];
  } else {
    const r = rand ?? Math.random;
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(r() * 256) & 0xff;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const h = bytes.map(b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
