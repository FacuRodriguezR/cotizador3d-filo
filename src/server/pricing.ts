import { Breakdown, CalculatorConfig, PartDetails, Quote } from '../app/models/filo-model';

export const DEFAULT_CONFIG: CalculatorConfig = {
  consumoW: 120,
  costoImpresora: 1100000,
  vidaUtilHr: 20000,
  costoEnergiaKwh: 1000,
  costoLaboralHr: 2500,
  mermaPorcentaje: 1,
  riesgoPorcentaje: 5,
  gananciaPorcentaje: 200,
  descuentoMayorista: 30,
  precioMinimo: 0,
  redondeo: 1,
  whatsapp: '5492612532716',
  materiales: [{ id: 'pla', nombre: 'PLA', precioKg: 19000 }],
};

export function cotizar(pieza: PartDetails, config: CalculatorConfig): Required<Quote> {
  const material = config.materiales.find((m) => m.id === pieza.materialId) ?? config.materiales[0];
  const n = pieza.cantidad;
  const horas = (pieza.tiempoImpresionMin / 60) * n;

  const energia = (config.consumoW / 1000) * horas * config.costoEnergiaKwh;
  const amortizacion = horas * (config.costoImpresora / config.vidaUtilHr);
  const costoMaterial = (pieza.pesoGramos / 1000) * n * material.precioKg;
  const manoDeObra = (pieza.tiempoHombreMin / 60) * n * config.costoLaboralHr;

  const subtotal = energia + amortizacion + costoMaterial + manoDeObra;
  const merma = subtotal * (config.mermaPorcentaje / 100);
  const riesgo = (subtotal + merma) * (config.riesgoPorcentaje / 100);
  const totalCostos = subtotal + merma + riesgo;
  const gananciaPorcentaje = pieza.porMayor
    ? Math.max(config.gananciaPorcentaje - config.descuentoMayorista, 0)
    : config.gananciaPorcentaje;
  const ganancia = totalCostos * (gananciaPorcentaje / 100);
  const extras = pieza.costoExtra * n;

  const bruto = Math.max(totalCostos + ganancia + extras, config.precioMinimo);
  const desglose: Breakdown = {
    energia,
    amortizacion,
    material: costoMaterial,
    manoDeObra,
    mermaYRiesgo: merma + riesgo,
    totalCostos,
    ganancia,
    gananciaPorcentaje,
    extras,
  };
  return { precio: redondearArriba(bruto, config.redondeo), desglose };
}

function redondearArriba(valor: number, multiplo: number): number {
  // El margen evita que un error de coma flotante (p. ej. 300.00000001) suba un escalón.
  return Math.ceil(valor / multiplo - 1e-9) * multiplo;
}

type Raw = Record<string, unknown>;

/** Error de datos enviados por el usuario: el mensaje se le puede mostrar. */
export class ValidationError extends Error {}

function num(raw: Raw, key: string, min: number, max: number): number {
  const v = raw[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
    throw new ValidationError(`"${key}" tiene que ser un número entre ${min} y ${max}`);
  }
  return v;
}

function texto(v: unknown, campo: string, max: number): string {
  if (typeof v !== 'string' || !v.trim() || v.length > max) {
    throw new ValidationError(`${campo}: falta completarlo o es demasiado largo`);
  }
  return v.trim();
}

function objeto(v: unknown): Raw {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ValidationError('Datos inválidos');
  return v as Raw;
}

export function parsePieza(body: unknown): PartDetails {
  const raw = objeto(body);
  return {
    nombre: '',
    materialId: typeof raw['materialId'] === 'string' ? raw['materialId'] : '',
    cantidad: Math.round(num(raw, 'cantidad', 1, 10000)),
    tiempoImpresionMin: num(raw, 'tiempoImpresionMin', 0, 1e6),
    pesoGramos: num(raw, 'pesoGramos', 0, 1e6),
    tiempoHombreMin: num(raw, 'tiempoHombreMin', 0, 1e6),
    costoExtra: num(raw, 'costoExtra', 0, 1e9),
    porMayor: raw['porMayor'] === true,
  };
}

export function parseConfig(body: unknown): CalculatorConfig {
  const raw = objeto(body);
  const lista = raw['materiales'];
  if (!Array.isArray(lista) || lista.length < 1 || lista.length > 50) {
    throw new ValidationError('Tiene que haber al menos un material');
  }
  const materiales = lista.map((item) => {
    const m = objeto(item);
    return {
      id: texto(m['id'], 'Material', 60),
      nombre: texto(m['nombre'], 'Nombre del material', 60),
      precioKg: num(m, 'precioKg', 0, 1e9),
    };
  });
  if (new Set(materiales.map((m) => m.id)).size !== materiales.length) {
    throw new ValidationError('Hay materiales repetidos');
  }
  const whatsapp = raw['whatsapp'];
  if (typeof whatsapp !== 'string' || !/^\d{0,15}$/.test(whatsapp)) {
    throw new ValidationError('WhatsApp: solo números, con código de país (ej. 5492611234567)');
  }
  return {
    consumoW: num(raw, 'consumoW', 0, 1e5),
    costoImpresora: num(raw, 'costoImpresora', 0, 1e10),
    vidaUtilHr: num(raw, 'vidaUtilHr', 1, 1e6),
    costoEnergiaKwh: num(raw, 'costoEnergiaKwh', 0, 1e7),
    costoLaboralHr: num(raw, 'costoLaboralHr', 0, 1e8),
    mermaPorcentaje: num(raw, 'mermaPorcentaje', 0, 1000),
    riesgoPorcentaje: num(raw, 'riesgoPorcentaje', 0, 1000),
    gananciaPorcentaje: num(raw, 'gananciaPorcentaje', 0, 10000),
    descuentoMayorista: num(raw, 'descuentoMayorista', 0, 10000),
    precioMinimo: num(raw, 'precioMinimo', 0, 1e9),
    redondeo: num(raw, 'redondeo', 1, 1e6),
    whatsapp,
    materiales,
  };
}
