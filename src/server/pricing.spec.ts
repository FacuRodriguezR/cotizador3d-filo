import { DEFAULT_CONFIG, ValidationError, cotizar, parseConfig, parsePieza } from './pricing';

const pieza = {
  nombre: '',
  materialId: 'pla',
  cantidad: 1,
  tiempoImpresionMin: 180,
  pesoGramos: 94,
  tiempoHombreMin: 0,
  costoExtra: 200,
  porMayor: false,
};

describe('cotizar', () => {
  // 360 energía + 165 amortización + 1786 PLA = 2311; x1,01 x1,05 x3 + 200 = 7552,45
  it('mantiene la fórmula original', () => {
    const q = cotizar(pieza, DEFAULT_CONFIG);
    expect(q.desglose.totalCostos).toBeCloseTo(2450.8155, 4);
    expect(q.precio).toBe(7553);
  });

  it('multiplica por cantidad, redondea para arriba y respeta el mínimo', () => {
    expect(cotizar({ ...pieza, cantidad: 2 }, DEFAULT_CONFIG).precio).toBe(15105);
    expect(cotizar(pieza, { ...DEFAULT_CONFIG, redondeo: 100 }).precio).toBe(7600);
    expect(cotizar(pieza, { ...DEFAULT_CONFIG, precioMinimo: 9000 }).precio).toBe(9000);
  });

  it('por mayor resta puntos a la ganancia, sin bajar de 0', () => {
    const q = cotizar({ ...pieza, porMayor: true }, DEFAULT_CONFIG);
    expect(q.desglose.gananciaPorcentaje).toBe(170);
    expect(q.precio).toBe(6818); // 2450,8155 x 2,7 + 200 = 6817,20
    const sinMargen = cotizar({ ...pieza, porMayor: true }, { ...DEFAULT_CONFIG, gananciaPorcentaje: 20 });
    expect(sinMargen.desglose.ganancia).toBe(0);
  });

  it('usa el precio del material elegido', () => {
    const materiales = [...DEFAULT_CONFIG.materiales, { id: 'x', nombre: 'X', precioKg: 0 }];
    const q = cotizar({ ...pieza, materialId: 'x' }, { ...DEFAULT_CONFIG, materiales });
    expect(q.desglose.material).toBe(0);
  });
});

describe('validación', () => {
  it('rechaza números inválidos', () => {
    expect(() => parsePieza({ ...pieza, pesoGramos: null })).toThrow(ValidationError);
    expect(() => parsePieza({ ...pieza, costoExtra: -1 })).toThrow(ValidationError);
    expect(() => parsePieza(undefined)).toThrow(ValidationError);
    expect(() => parseConfig({ ...DEFAULT_CONFIG, vidaUtilHr: 0 })).toThrow(ValidationError);
    expect(() => parseConfig({ ...DEFAULT_CONFIG, materiales: [] })).toThrow(ValidationError);
    expect(parseConfig(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG);
  });
});
