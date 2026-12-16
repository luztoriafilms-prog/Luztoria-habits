/**
 * Cifrado de la copia en internet. La clave de Pablo nunca se guarda ni se
 * envía: de ella sale una llave AES-256 (PBKDF2) que queda en el dispositivo
 * como objeto no exportable.
 */
const ITERATIONS = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export interface Sealed {
  app: 'luztoria-cifrado';
  v: 1;
  salt: string;
  iv: string;
  data: string;
}

export function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/\s/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Espacios de más no cuentan; mayúsculas y tildes sí. */
export const cleanPassphrase = (p: string) => p.normalize('NFKC').trim().replace(/\s+/g, ' ');

export const newSalt = () => toB64(crypto.getRandomValues(new Uint8Array(16)));

export async function deriveKey(passphrase: string, salt: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(cleanPassphrase(passphrase)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations: ITERATIONS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

const pipe = async (bytes: Uint8Array<ArrayBuffer>, t: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(t)).arrayBuffer());

/** Comprime y cifra cualquier valor JSON. */
export async function seal(value: unknown, key: CryptoKey, salt: string): Promise<Sealed> {
  const zipped = await pipe(enc.encode(JSON.stringify(value)), new CompressionStream('gzip'));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, zipped);
  return { app: 'luztoria-cifrado', v: 1, salt, iv: toB64(iv), data: toB64(new Uint8Array(data)) };
}

/** Descifra. Lanza un error si la llave no corresponde o el archivo fue alterado. */
export async function open(box: Sealed, key: CryptoKey): Promise<unknown> {
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.data));
  return JSON.parse(dec.decode(await pipe(new Uint8Array(plain), new DecompressionStream('gzip'))));
}

export function isSealed(x: unknown): x is Sealed {
  const b = x as Partial<Sealed> | null;
  return !!b && b.app === 'luztoria-cifrado' && b.v === 1 && !!b.salt && !!b.iv && !!b.data;
}
