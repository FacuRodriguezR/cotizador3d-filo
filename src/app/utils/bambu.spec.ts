import { strToU8, zipSync } from 'fflate';
import { ArchivoError, leer3mf, leerGcode } from './bambu';

const placa = (s: number, g: number, tipo: string) =>
  `<plate><metadata key="printer_model_id" value="N2S"/><metadata key="prediction" value="${s}"/><metadata key="weight" value="${g}"/><filament id="1" type="${tipo}" used_g="${g}" /></plate>`;
const tresmf = (slice: string, placas: number) =>
  zipSync({
    'Metadata/slice_info.config': strToU8(`<config>${slice}</config>`),
    'Metadata/model_settings.config': strToU8('<plate></plate>'.repeat(placas)),
  });

describe('leer3mf', () => {
  it('suma todas las placas', () => {
    const r = leer3mf(tresmf(placa(1200, 3, 'PLA') + placa(600, 2.5, 'PETG'), 2), 'x');
    expect(r).toEqual({ nombre: 'x', segundos: 1800, gramos: 5.5, impresora: 'A1', tipos: ['PLA', 'PETG'], aviso: '' });
  });

  it('avisa si faltan placas por laminar', () => {
    expect(leer3mf(tresmf(placa(1200, 3, 'PLA'), 3), 'x').aviso).toContain('1 de 3');
  });

  it('rechaza archivos sin laminar o rotos', () => {
    expect(() => leer3mf(tresmf('', 1), 'x')).toThrow(/no está laminado/);
    expect(() => leer3mf(new Uint8Array([1, 2, 3]), 'x')).toThrow(ArchivoError);
  });
});

describe('leerGcode', () => {
  it('lee Bambu Studio', () => {
    const r = leerGcode(
      '; HEADER_BLOCK_START\n; model printing time: 1h 2m 3s; total estimated time: 1h 8m 3s\n; total filament weight [g] : 10.5,2\n; filament_type = PLA;PLA\n; printer_model = Bambu Lab A1\n',
      'x',
    );
    expect(r).toMatchObject({ segundos: 4083, gramos: 12.5, impresora: 'A1', tipos: ['PLA'] });
  });

  it('rechaza un G-code sin datos', () => {
    expect(() => leerGcode('G28\nG1 X10', 'x')).toThrow(ArchivoError);
  });
});
