import { strFromU8, unzipSync } from 'fflate';
import { Impresion } from '../models/filo-model';

/** El mensaje se le puede mostrar al usuario. */
export class ArchivoError extends Error {}

const SLICE = 'Metadata/slice_info.config';
const MODEL = 'Metadata/model_settings.config';
const IMPRESORAS: Record<string, string> = {
  N2S: 'A1',
  N1: 'A1 mini',
  C11: 'P1P',
  C12: 'P1S',
  'BL-P001': 'X1 Carbon',
};

export type Lectura = Impresion & { aviso: string };

export async function leerArchivo(file: File): Promise<Lectura> {
  const nombre = file.name.replace(/(\.gcode)?\.3mf$|\.gcode$/i, '').replace(/[_+]+/g, ' ').trim();
  if (/\.3mf$/i.test(file.name)) return leer3mf(new Uint8Array(await file.arrayBuffer()), nombre);
  if (/\.gcode$/i.test(file.name)) {
    // Los datos están al principio (Bambu) o al final (Orca, Prusa).
    const punta = 512 * 1024;
    const inicio = await file.slice(0, punta).text();
    const fin = file.size > punta ? await file.slice(Math.max(punta, file.size - punta)).text() : '';
    return leerGcode(`${inicio}\n${fin}`, nombre);
  }
  throw new ArchivoError('Tiene que ser un archivo .3mf o .gcode');
}

export function leer3mf(bytes: Uint8Array, nombre: string): Lectura {
  let archivos: Record<string, Uint8Array>;
  try {
    archivos = unzipSync(bytes, {
      filter: (f) => (f.name === SLICE || f.name === MODEL) && f.originalSize < 50e6,
    });
  } catch {
    throw new ArchivoError('No pude abrir el archivo: parece dañado o no es un 3mf');
  }
  const xml = archivos[SLICE] ? strFromU8(archivos[SLICE]) : '';
  const placas = xml.match(/<plate>[\s\S]*?<\/plate>/g) ?? [];
  let segundos = 0;
  let gramos = 0;
  let laminadas = 0;
  let impresora = '';
  const tipos = new Set<string>();
  for (const placa of placas) {
    const dato = (key: string) => placa.match(new RegExp(`key="${key}" value="([^"]*)"`))?.[1] ?? '';
    const s = Number(dato('prediction'));
    const g = Number(dato('weight'));
    if (!(s > 0 && g > 0)) continue;
    laminadas++;
    segundos += s;
    gramos += g;
    impresora ||= nombreImpresora(dato('printer_model_id'));
    for (const m of placa.matchAll(/<filament\b[^>]*\btype="([^"]+)"/g)) tipos.add(m[1]);
  }
  if (!laminadas) {
    throw new ArchivoError(
      'Este archivo no está laminado. Abrilo en Bambu Studio, tocá "Laminar" y guardá el proyecto de nuevo.',
    );
  }
  const total = archivos[MODEL] ? (strFromU8(archivos[MODEL]).match(/<plate>/g) ?? []).length : 0;
  const aviso =
    total > laminadas
      ? `Solo hay ${laminadas} de ${total} placas laminadas: el precio no incluye las demás.`
      : '';
  return { nombre, segundos, gramos, impresora, tipos: [...tipos], aviso };
}

export function leerGcode(texto: string, nombre: string): Lectura {
  const tiempo =
    texto.match(/^;.*total estimated time:\s*([^;\r\n]+)/m)?.[1] ??
    texto.match(/^; estimated printing time \(normal mode\) = (.+)$/m)?.[1] ??
    '';
  const peso =
    texto.match(/^; total filament weight \[g\]\s*:\s*([\d., ]+)/m)?.[1] ??
    texto.match(/^; filament used \[g\] = ([\d., ]+)/m)?.[1] ??
    '';
  const segundos = duracion(tiempo);
  const gramos = peso.split(',').reduce((a, n) => a + (Number(n) || 0), 0);
  if (!segundos || !gramos) {
    throw new ArchivoError('No encontré el tiempo y el peso en este G-code. Probá con el .3mf de Bambu Studio.');
  }
  const impresora = texto.match(/^; printer_model = (?:Bambu Lab )?(.+)$/m)?.[1].trim() ?? '';
  // Con varios tipos configurados no se sabe cuál se usó: queda para elegir a mano.
  const lista = (texto.match(/^; filament_type = (.+)$/m)?.[1] ?? '').split(';').map((t) => t.trim());
  const tipos = [...new Set(lista.filter(Boolean))];
  return { nombre, segundos, gramos, impresora, tipos: tipos.length === 1 ? tipos : [], aviso: '' };
}

function duracion(texto: string): number {
  const unidad: Record<string, number> = { d: 86400, h: 3600, m: 60, s: 1 };
  let total = 0;
  for (const m of texto.matchAll(/([\d.]+)\s*([dhms])/g)) total += Number(m[1]) * unidad[m[2]];
  return total;
}

function nombreImpresora(id: string): string {
  return IMPRESORAS[id] ?? id;
}
