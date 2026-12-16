import { fromB64, toB64 } from './crypto';

export interface Remote {
  /** "usuario/repositorio" */
  repo: string;
  token: string;
}

export type SyncErrorKind = 'offline' | 'auth' | 'repo' | 'public' | 'key' | 'conflict' | 'server';

export class SyncError extends Error {
  constructor(
    readonly kind: SyncErrorKind,
    message: string,
  ) {
    super(message);
  }
}

const API = 'https://api.github.com';
const FILE = 'luztoria.cifrado.json';

async function call(r: Remote, path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API}/repos/${r.repo}${path}`, {
      ...init,
      // Pregunta siempre si cambió, sin volver a bajar lo mismo.
      cache: init.method ? 'no-store' : 'no-cache',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${r.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
  } catch {
    throw new SyncError('offline', 'Sin conexión. Se sincroniza cuando vuelva internet.');
  }
  if (res.status === 401)
    throw new SyncError('auth', 'GitHub no aceptó el permiso: puede estar mal copiado o haber vencido.');
  if (res.status === 403 || res.status === 429) {
    if (res.status === 429 || res.headers.get('x-ratelimit-remaining') === '0')
      throw new SyncError('server', 'GitHub pidió esperar un rato. Se reintenta solo.');
    throw new SyncError('auth', 'El permiso no alcanza: tiene que ser de lectura y escritura en «Contents».');
  }
  if (res.status >= 500) throw new SyncError('server', 'GitHub no responde bien ahora mismo. Se reintenta solo.');
  return res;
}

/** El repositorio debe existir, ser privado y dejar escribir. */
export async function checkRepo(r: Remote): Promise<void> {
  const res = await call(r, '');
  if (!res.ok)
    throw new SyncError('repo', `No encuentro el repositorio «${r.repo}» con ese permiso. Revisá el nombre y que el permiso lo incluya.`);
  const info = (await res.json()) as { private?: boolean };
  if (info.private !== true)
    throw new SyncError('public', 'Ese repositorio es público. Para tus datos usá uno privado.');
}

export interface RemoteFile {
  sha: string;
  json: unknown;
}

/** Lee la copia. Devuelve null si todavía no existe y 'same' si no cambió desde `knownSha`. */
export async function readFile(r: Remote, knownSha?: string): Promise<RemoteFile | 'same' | null> {
  const res = await call(r, `/contents/${FILE}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new SyncError('server', `GitHub respondió ${res.status}.`);
  const meta = (await res.json()) as { sha: string; content?: string; encoding?: string };
  if (meta.sha === knownSha) return 'same';
  let content = meta.encoding === 'base64' ? meta.content : undefined;
  if (!content) {
    // De 1 MB en adelante GitHub no incluye el contenido: se pide aparte.
    const blob = await call(r, `/git/blobs/${meta.sha}`);
    if (!blob.ok) throw new SyncError('server', `GitHub respondió ${blob.status}.`);
    content = ((await blob.json()) as { content: string }).content;
  }
  try {
    return { sha: meta.sha, json: JSON.parse(new TextDecoder().decode(fromB64(content))) };
  } catch {
    throw new SyncError('key', 'La copia en GitHub está dañada o no es de Luztoria.');
  }
}

/** Escribe la copia. Falla con 'conflict' si el otro dispositivo escribió primero. */
export async function writeFile(r: Remote, json: unknown, sha?: string): Promise<string> {
  const res = await call(r, `/contents/${FILE}`, {
    method: 'PUT',
    body: JSON.stringify({
      message: 'Sincronizar',
      content: toB64(new TextEncoder().encode(JSON.stringify(json))),
      ...(sha ? { sha } : {}),
    }),
  });
  if (res.status === 409 || res.status === 422) throw new SyncError('conflict', 'El otro dispositivo guardó al mismo tiempo.');
  if (res.status === 404) throw new SyncError('auth', 'El permiso no deja escribir: tiene que ser «Read and write» en «Contents».');
  if (!res.ok) throw new SyncError('server', `GitHub respondió ${res.status}.`);
  return ((await res.json()) as { content: { sha: string } }).content.sha;
}
