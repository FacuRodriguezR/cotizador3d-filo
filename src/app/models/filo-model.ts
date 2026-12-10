export interface Material {
  id: string;
  nombre: string;
  precioKg: number;
}

/** Parámetros del negocio. Se editan en /admin y nunca se mandan al público. */
export interface CalculatorConfig {
  consumoW: number;
  costoImpresora: number;
  vidaUtilHr: number;
  costoEnergiaKwh: number;
  costoLaboralHr: number;
  mermaPorcentaje: number;
  riesgoPorcentaje: number;
  gananciaPorcentaje: number;
  /** Puntos que se le restan a la ganancia en ventas por mayor (200% - 30 = 170%). */
  descuentoMayorista: number;
  precioMinimo: number;
  /** El precio se redondea hacia arriba a este múltiplo. */
  redondeo: number;
  whatsapp: string;
  materiales: Material[];
}

export interface PartDetails {
  nombre: string;
  materialId: string;
  cantidad: number;
  tiempoImpresionMin: number;
  pesoGramos: number;
  tiempoHombreMin: number;
  costoExtra: number;
  porMayor: boolean;
}

/** Costos de todo el pedido (ya multiplicados por la cantidad). */
export interface Breakdown {
  energia: number;
  amortizacion: number;
  material: number;
  manoDeObra: number;
  mermaYRiesgo: number;
  totalCostos: number;
  ganancia: number;
  gananciaPorcentaje: number;
  extras: number;
}

export interface Quote {
  precio: number;
  /** Solo viene si hay sesión de administrador. */
  desglose?: Breakdown;
}

export interface PublicConfig {
  whatsapp: string;
  materiales: Pick<Material, 'id' | 'nombre'>[];
  admin: boolean;
}

/** Datos de una impresión ya laminada (todas las placas sumadas). */
export interface Impresion {
  nombre: string;
  segundos: number;
  gramos: number;
  impresora: string;
  /** Tipos de filamento: PLA, PETG... */
  tipos: string[];
}

export interface PerfilWeb extends Impresion {
  id: number;
}

export interface ModeloWeb {
  titulo: string;
  licencia: string;
  elegido: number;
  perfiles: PerfilWeb[];
}
