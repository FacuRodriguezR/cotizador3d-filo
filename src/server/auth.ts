import type { Request, Response } from 'express';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const COOKIE = 'filo_admin';
const DURACION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_FALLOS = 10;
const VENTANA_MS = 15 * 60 * 1000;

// Cambia en cada arranque: reiniciar el servidor cierra las sesiones abiertas.
const secreto = randomBytes(32);
const fallos = new Map<string, { n: number; hasta: number }>();

function iguales(a: string, b: string): boolean {
  const h = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(h(a), h(b));
}

const firmar = (vence: string) => createHmac('sha256', secreto).update(vence).digest('hex');

export function isAdmin(req: Request): boolean {
  const cookie = req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  const [vence, firma] = cookie?.slice(COOKIE.length + 1).split('.') ?? [];
  return !!vence && !!firma && iguales(firma, firmar(vence)) && Number(vence) > Date.now();
}

export function login(req: Request, res: Response): void {
  const user = process.env['ADMIN_USER'];
  const pass = process.env['ADMIN_PASSWORD'];
  if (!user || !pass) {
    res.status(503).json({ error: 'Falta configurar ADMIN_USER y ADMIN_PASSWORD en el archivo .env' });
    return;
  }
  const ip = req.ip ?? '';
  const previo = fallos.get(ip);
  const vigente = previo && previo.hasta > Date.now() ? previo : undefined;
  if (vigente && vigente.n >= MAX_FALLOS) {
    res.status(429).json({ error: 'Demasiados intentos. Probá de nuevo en 15 minutos.' });
    return;
  }
  const usuario = String(req.body?.usuario ?? '');
  const clave = String(req.body?.clave ?? '');
  const userOk = iguales(usuario, user);
  const passOk = iguales(clave, pass);
  if (!userOk || !passOk) {
    if (fallos.size > 10000) fallos.clear();
    fallos.set(ip, { n: (vigente?.n ?? 0) + 1, hasta: Date.now() + VENTANA_MS });
    res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    return;
  }
  fallos.delete(ip);
  const vence = String(Date.now() + DURACION_MS);
  res.cookie(COOKIE, `${vence}.${firmar(vence)}`, { ...opciones(req), maxAge: DURACION_MS });
  res.json({ ok: true });
}

export function logout(req: Request, res: Response): void {
  res.clearCookie(COOKIE, opciones(req));
  res.json({ ok: true });
}

function opciones(req: Request) {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  return { httpOnly: true, sameSite: 'strict', secure, path: '/' } as const;
}
