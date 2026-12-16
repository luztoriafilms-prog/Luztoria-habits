import { db } from '../db/schema';
import { getSetting, setSetting } from '../db/actions';
import { fromB64, newSalt, toB64 } from '../sync/crypto';

/**
 * PIN para abrir la app. Frena a quien agarre el dispositivo desbloqueado; no
 * cifra lo guardado, eso lo protege el bloqueo del celular o la compu.
 */
export interface PinConfig {
  salt: string;
  hash: string;
  length: number;
}

const TRIES = 'luztoria-pin-intentos';
const MAX_TRIES = 5;
const WAIT = 30_000;

async function hash(pin: string, salt: string): Promise<string> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations: 200_000 }, base, 256);
  return toB64(new Uint8Array(bits));
}

export const isPin = (s: string) => /^\d{4,6}$/.test(s);
export const getPin = () => getSetting<PinConfig | null>('pin', null);

export async function setPin(pin: string): Promise<void> {
  const salt = newSalt();
  await setSetting('pin', { salt, hash: await hash(pin, salt), length: pin.length } satisfies PinConfig);
}
export const removePin = () => db.settings.delete('pin');

const readTries = (): { n: number; until: number } => {
  try {
    return { n: 0, until: 0, ...JSON.parse(localStorage.getItem(TRIES) ?? '{}') };
  } catch {
    return { n: 0, until: 0 };
  }
};
/** Segundos que faltan para poder intentar de nuevo. */
export const waitLeft = () => Math.max(0, Math.ceil((readTries().until - Date.now()) / 1000));

/** Tras 5 fallos seguidos hay que esperar 30 segundos por intento. */
export async function checkPin(pin: string): Promise<boolean> {
  const cfg = await getPin();
  if (!cfg) return true;
  if (waitLeft() > 0) return false;
  if ((await hash(pin, cfg.salt)) === cfg.hash) {
    localStorage.removeItem(TRIES);
    return true;
  }
  const n = readTries().n + 1;
  localStorage.setItem(TRIES, JSON.stringify({ n, until: n >= MAX_TRIES ? Date.now() + WAIT : 0 }));
  return false;
}
