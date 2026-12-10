import { interpretar, parseLink } from './makerworld';

const inst = (id: number, impresora: string, prediction: number, otras: object[] = []) => ({
  id,
  profileId: id * 100,
  title: `p${id}`,
  prediction,
  weight: 10,
  instanceFilaments: [{ type: 'PLA' }, { type: 'PLA' }],
  extention: { modelInfo: { compatibility: { devProductName: impresora }, otherCompatibilityModelInfo: otras } },
});

describe('parseLink', () => {
  it('acepta links de MakerWorld', () => {
    expect(parseLink('https://makerworld.com/es/models/495976-nfc-tag#profileId-1694419')).toEqual({ modelo: '495976', perfil: 1694419 });
    expect(parseLink('https://www.makerworld.com/models/903891?from=search').modelo).toBe('903891');
  });

  it('rechaza cualquier otra cosa', () => {
    for (const l of ['hola', undefined, 'https://makerworld.com.evil.com/models/1', 'http://localhost/models/1', 'https://makerworld.com/en'])
      expect(() => parseLink(l)).toThrow(/MakerWorld/);
  });
});

describe('interpretar', () => {
  const data = {
    title: 'T',
    license: 'BY-NC',
    defaultInstanceId: 1,
    instances: [inst(1, 'P1S', 100), inst(2, 'P1S', 200, [{ devProductName: 'A1', prediction: 300, weight: 12 }]), inst(3, 'A1', 0)],
  };

  it('prefiere la A1 y descarta perfiles sin datos', () => {
    const m = interpretar(data, 0);
    expect(m.elegido).toBe(2);
    expect(m.perfiles.map((p) => [p.id, p.segundos, p.impresora])).toEqual([[2, 300, 'A1'], [1, 100, 'P1S']]);
    expect(m.perfiles[0].tipos).toEqual(['PLA']);
  });

  it('respeta el perfil del link', () => {
    expect(interpretar(data, 1).elegido).toBe(1);
  });

  it('no se rompe si la API cambia', () => {
    for (const d of [null, {}, { instances: [{}] }]) expect(() => interpretar(d, 0)).toThrow(/tiempo y peso/);
  });
});
