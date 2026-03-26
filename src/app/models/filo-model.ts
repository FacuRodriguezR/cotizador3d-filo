// models/calculator.model.ts
export interface CalculatorConfig {
  consumoW: number;          // 120W
  costoImpresora: number;    // $1.100.000
  vidaUtilHr: number;        // 20.000 hr
  costoEnergiaKwh: number;   // $1.000
  costoLaboralHr: number;    // $2.500
  mermaPorcentaje: number;   // 1%
  riesgoPorcentaje: number;  // 5%
  gananciaPorcentaje: number;// 200%
  costoFilamentoKg: number;  // $19.000
}

export interface PartDetails {
  nombre: string;
  tiempoImpresionMin: number;
  pesoGramos: number;
  tiempoHombreMin: number;
  costoExtra: number;
}
