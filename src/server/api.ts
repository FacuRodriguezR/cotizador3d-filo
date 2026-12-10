import express, { NextFunction, Request, Response } from 'express';
import { PublicConfig, Quote } from '../app/models/filo-model';
import { isAdmin, login, logout } from './auth';
import { buscarModelo } from './makerworld';
import { ValidationError, cotizar, parseConfig, parsePieza } from './pricing';
import { loadConfig, saveConfig } from './store';

export const api = express.Router();

api.use(express.json({ limit: '50kb' }));
api.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const soloAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (isAdmin(req)) next();
  else res.status(401).json({ error: 'Tenés que iniciar sesión' });
};

api.get('/config', (req, res) => {
  const { whatsapp, materiales } = loadConfig();
  const publico: PublicConfig = {
    whatsapp,
    materiales: materiales.map(({ id, nombre }) => ({ id, nombre })),
    admin: isAdmin(req),
  };
  res.json(publico);
});

api.post('/quote', (req, res) => {
  const admin = isAdmin(req);
  const pieza = parsePieza(req.body);
  // El precio por mayor lo decide el dueño, no el visitante.
  const { precio, desglose } = cotizar({ ...pieza, porMayor: admin && pieza.porMayor }, loadConfig());
  const quote: Quote = admin ? { precio, desglose } : { precio };
  res.json(quote);
});

api.post('/login', login);
api.post('/logout', logout);

api.get('/admin/config', soloAdmin, (_req, res) => {
  res.json(loadConfig());
});

api.put('/admin/config', soloAdmin, (req, res) => {
  const config = parseConfig(req.body);
  saveConfig(config);
  res.json(config);
});

// Solo con sesión, para que nadie use tu servidor para consultar MakerWorld.
api.post('/admin/makerworld', soloAdmin, async (req, res) => {
  res.json(await buscarModelo(req.body?.link));
});

api.use((_req, res) => {
  res.status(404).json({ error: 'No existe' });
});

api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  const status = (err as { status?: number })?.status;
  if (status && status < 500) {
    res.status(status).json({ error: 'Datos inválidos' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Error del servidor' });
});
