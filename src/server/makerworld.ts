import { ModeloWeb, PerfilWeb } from '../app/models/filo-model';
import { ValidationError } from './pricing';

const IMPRESORA = 'A1';

/** Saca los números de modelo y perfil del link. Nunca se pide la URL tal cual la mandó el usuario. */
export function parseLink(link: unknown): { modelo: string; perfil: number } {
  let url: URL | undefined;
  try {
    url = new URL(String(link).trim());
  } catch {
    // Sigue abajo como link inválido.
  }
  const modelo = url?.pathname.match(/\/models\/(\d{1,12})(?:\D|$)/)?.[1];
  if (!url || !/^(www\.)?makerworld\.com$/.test(url.hostname) || !modelo) {
    throw new ValidationError('Pegá el link de un modelo de MakerWorld (makerworld.com/.../models/...)');
  }
  return { modelo, perfil: Number(url.hash.match(/profileId-(\d+)/)?.[1] ?? 0) };
}

export async function buscarModelo(link: unknown): Promise<ModeloWeb> {
  const { modelo, perfil } = parseLink(link);
  let data: unknown;
  try {
    const res = await fetch(`https://makerworld.com/api/v1/design-service/design/${modelo}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 404) throw new ValidationError('Ese modelo no existe o es privado');
    if (!res.ok) throw new Error(`MakerWorld respondió ${res.status}`);
    data = await res.json();
  } catch (e) {
    if (e instanceof ValidationError) throw e;
    console.error('MakerWorld:', e);
    throw new ValidationError('MakerWorld no respondió. Descargá el archivo, laminalo y arrastralo acá.');
  }
  return interpretar(data, perfil);
}

// La API no es oficial y puede cambiar: todos los campos se tratan como opcionales.
interface Crudo {
  prediction?: number;
  weight?: number;
  instanceFilaments?: { type?: string }[];
}
interface Instancia extends Crudo {
  id?: number;
  profileId?: number;
  title?: string;
  extention?: {
    modelInfo?: {
      compatibility?: { devProductName?: string };
      otherCompatibilityModelInfo?: (Crudo & { devProductName?: string })[];
    };
  };
}
interface Diseno {
  title?: string;
  license?: string;
  defaultInstanceId?: number;
  instances?: Instancia[];
}

export function interpretar(data: unknown, perfilPedido: number): ModeloWeb {
  const d = (data ?? {}) as Diseno;
  const instancias = d.instances ?? [];
  const perfiles = instancias.flatMap((i): PerfilWeb[] => {
    const info = i.extention?.modelInfo;
    const propia = { ...i, devProductName: info?.compatibility?.devProductName ?? '' };
    const versiones = [propia, ...(info?.otherCompatibilityModelInfo ?? [])].filter((v) => v.prediction! > 0 && v.weight! > 0);
    // Un mismo perfil puede traer tiempos para varias impresoras: se prefiere la propia.
    const v = versiones.find((x) => x.devProductName === IMPRESORA) ?? versiones[0];
    if (!v || !i.id) return [];
    return [
      {
        id: i.id,
        nombre: i.title?.trim() || 'Sin nombre',
        impresora: v.devProductName ?? '',
        segundos: v.prediction!,
        gramos: v.weight!,
        tipos: [...new Set((v.instanceFilaments ?? i.instanceFilaments ?? []).flatMap((f) => f.type || []))],
      },
    ];
  });
  if (!perfiles.length) throw new ValidationError('Ese modelo no informa tiempo y peso. Laminalo y arrastrá el archivo.');

  const pedido = instancias.find((i) => perfilPedido && (i.id === perfilPedido || i.profileId === perfilPedido))?.id;
  const propios = perfiles.filter((p) => p.impresora === IMPRESORA);
  const elegido =
    perfiles.find((p) => p.id === pedido) ??
    propios.find((p) => p.id === d.defaultInstanceId) ??
    propios[0] ??
    perfiles.find((p) => p.id === d.defaultInstanceId) ??
    perfiles[0];
  return {
    titulo: d.title ?? '',
    licencia: d.license ?? '',
    elegido: elegido.id,
    perfiles: [...propios, ...perfiles.filter((p) => p.impresora !== IMPRESORA)],
  };
}
