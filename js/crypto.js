// Entschlüsseln im Browser (WebCrypto). Format jeder .enc-Datei:
// "VN27" | Version (1 Byte) | Iterationen (uint32 BE) | Salz (16) | IV (12) | Chiffretext + GCM-Tag (16)
const MAGIC = [0x56, 0x4E, 0x32, 0x37];
const KEY_STORE = 'vn27.schluessel';

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');

export function parseHeader(buf) {
  const u = new Uint8Array(buf);
  if (u.length < 37 + 16 || MAGIC.some((m, i) => u[i] !== m)) throw new Error('format');
  const dv = new DataView(u.buffer, u.byteOffset);
  return { iter: dv.getUint32(5), salt: u.slice(9, 25), iv: u.slice(25, 37), ct: u.slice(37) };
}

export async function deriveKey(password, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, true, ['decrypt']);
}

export async function decryptWith(key, buf) {
  const h = parseHeader(buf);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: h.iv }, key, h.ct);
}

export async function fetchBuf(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`http ${r.status}`);
  return r.arrayBuffer();
}

// Gespeicherten Schlüssel holen (localStorage = „merken“, sonst sessionStorage für diesen Tab)
export async function storedKey(salt) {
  for (const st of [localStorage, sessionStorage]) {
    try {
      const j = JSON.parse(st.getItem(KEY_STORE) || 'null');
      if (j && j.salt === hex(salt)) return await crypto.subtle.importKey('raw', unb64(j.k), { name: 'AES-GCM' }, true, ['decrypt']);
    } catch { /* ignorieren */ }
  }
  return null;
}
export async function storeKey(key, salt, remember) {
  const raw = await crypto.subtle.exportKey('raw', key);
  const val = JSON.stringify({ k: b64(raw), salt: hex(salt) });
  try { sessionStorage.setItem(KEY_STORE, val); } catch { /* privat */ }
  if (remember) { try { localStorage.setItem(KEY_STORE, val); } catch { /* privat */ } }
}
export function forgetKey() {
  try { localStorage.removeItem(KEY_STORE); sessionStorage.removeItem(KEY_STORE); } catch { /* */ }
}
