import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, afterNextRender, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Impresion, ModeloWeb, PartDetails, PublicConfig, Quote } from '../../models/filo-model';
import { Api } from '../../services/api';
import { leerArchivo } from '../../utils/bambu';

type CampoNumerico = 'cantidad' | 'pesoGramos' | 'tiempoHombreMin' | 'costoExtra';

@Component({
  selector: 'app-calculator',
  imports: [CurrencyPipe, RouterLink],
  templateUrl: './calculator.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Calculator {
  private readonly api = inject(Api);

  readonly config = signal<PublicConfig | null>(null);
  readonly quote = signal<Quote | null>(null);
  readonly error = signal('');
  readonly cargando = signal(true);

  readonly nombre = signal('');
  readonly horas = signal(3);
  readonly minutos = signal(0);
  readonly campos = signal({ cantidad: 1, pesoGramos: 94, tiempoHombreMin: 0, costoExtra: 200 });
  readonly materialId = signal('');
  readonly porMayor = signal(false);

  readonly hoy = signal('');
  readonly materialNombre = computed(
    () => this.config()?.materiales.find((m) => m.id === this.materialId())?.nombre ?? '',
  );

  // --- Carga automática desde un archivo o un link ---
  readonly leyendo = signal(false);
  readonly arrastrando = signal(false);
  readonly errorCarga = signal('');
  readonly avisos = signal<string[]>([]);
  readonly cargado = signal('');
  readonly modelo = signal<ModeloWeb | null>(null);
  readonly perfilId = signal(0);

  private readonly pieza = computed<PartDetails>(() => ({
    ...this.campos(),
    nombre: '',
    materialId: this.materialId(),
    porMayor: this.porMayor(),
    tiempoImpresionMin: this.horas() * 60 + this.minutos(),
  }));

  constructor() {
    afterNextRender(async () => {
      this.hoy.set(new Date().toLocaleDateString('es-AR'));
      try {
        const config = await this.api.publicConfig();
        this.materialId.set(config.materiales[0].id);
        this.config.set(config);
      } catch (e) {
        this.fallo(e);
      }
    });

    effect((onCleanup) => {
      const pieza = this.pieza();
      if (!this.config()) return;
      const abort = new AbortController();
      const timer = setTimeout(() => this.cotizar(pieza, abort.signal), 200);
      this.cargando.set(true);
      onCleanup(() => {
        clearTimeout(timer);
        abort.abort();
      });
    });
  }

  private async cotizar(pieza: PartDetails, abort: AbortSignal): Promise<void> {
    try {
      const quote = await this.api.quote(pieza, abort);
      if (abort.aborted) return;
      this.quote.set(quote);
      this.error.set('');
      this.cargando.set(false);
    } catch (e) {
      if (!abort.aborted) this.fallo(e);
    }
  }

  private fallo(e: unknown): void {
    this.quote.set(null);
    this.error.set(e instanceof Error ? e.message : 'No se pudo cotizar');
    this.cargando.set(false);
  }

  soltar(event: DragEvent): void {
    event.preventDefault();
    this.arrastrando.set(false);
    this.abrir(event.dataTransfer?.files[0]);
  }

  elegir(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.abrir(input.files?.[0]);
    input.value = ''; // Permite volver a elegir el mismo archivo.
  }

  private abrir(file: File | undefined): void {
    if (!file) return;
    this.cargar(async () => {
      const { aviso, ...impresion } = await leerArchivo(file);
      this.aplicar(impresion, aviso ? [aviso] : []);
    });
  }

  buscarLink(event: Event, link: string): void {
    event.preventDefault();
    this.cargar(async () => {
      const modelo = await this.api.makerworld(link);
      this.modelo.set(modelo);
      this.elegirPerfil(modelo.elegido);
    });
  }

  elegirPerfil(id: number): void {
    const modelo = this.modelo();
    const perfil = modelo?.perfiles.find((p) => p.id === id);
    if (!modelo || !perfil) return;
    this.perfilId.set(id);
    this.aplicar({ ...perfil, nombre: modelo.titulo }, [
      `Licencia del modelo: ${modelo.licencia || 'no informada'}. Fijate que permita vender la pieza impresa.`,
    ]);
  }

  private async cargar(accion: () => Promise<void>): Promise<void> {
    if (this.leyendo()) return;
    this.leyendo.set(true);
    this.errorCarga.set('');
    this.avisos.set([]);
    this.cargado.set('');
    this.modelo.set(null);
    try {
      await accion();
    } catch (e) {
      this.errorCarga.set(e instanceof Error ? e.message : 'No se pudo leer');
    } finally {
      this.leyendo.set(false);
    }
  }

  private aplicar(i: Impresion, avisos: string[]): void {
    const total = Math.ceil(i.segundos / 60);
    const gramos = Math.round(i.gramos * 100) / 100;
    this.nombre.set(i.nombre.slice(0, 80));
    this.horas.set(Math.floor(total / 60));
    this.minutos.set(total % 60);
    // El archivo ya trae el total de la cama, aunque tenga varias copias.
    this.campos.update((c) => ({ ...c, cantidad: 1, pesoGramos: gramos }));

    const material = this.buscarMaterial(i.tipos);
    if (material) this.materialId.set(material);
    else if (i.tipos.length > 1) avisos.push(`Usa varios materiales (${i.tipos.join(', ')}): se cotiza todo como ${this.materialNombre()}.`);
    else avisos.push(`${i.tipos[0] ? `El material ${i.tipos[0]} no está en tu lista` : 'El archivo no dice el material'}: revisá cuál usar.`);
    if (i.impresora && i.impresora !== 'A1') avisos.push(`El tiempo es de una ${i.impresora}: en tu A1 puede variar.`);

    this.avisos.set(avisos);
    this.cargado.set(`Cargado: ${Math.floor(total / 60)} h ${total % 60} min, ${gramos.toLocaleString('es-AR')} g`);
  }

  private buscarMaterial(tipos: string[]): string | undefined {
    if (tipos.length !== 1) return undefined;
    const tipo = tipos[0].toLowerCase();
    const lista = this.config()?.materiales ?? [];
    const es = (nombre: string) => nombre.toLowerCase().trim();
    return (lista.find((m) => es(m.nombre) === tipo) ?? lista.find((m) => es(m.nombre).split(/\s+/).includes(tipo)))?.id;
  }

  /** Un campo vacío o negativo cuenta como 0. */
  numero(event: Event, min = 0, max = Infinity): number {
    const v = (event.target as HTMLInputElement).valueAsNumber;
    return Number.isFinite(v) ? Math.min(Math.max(v, min), max) : min;
  }

  setCampo(campo: CampoNumerico, event: Event): void {
    const min = campo === 'cantidad' ? 1 : 0;
    this.campos.update((c) => ({ ...c, [campo]: this.numero(event, min) }));
  }

  valor(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  imprimir(): void {
    window.print();
  }

  enviarWhatsapp(): void {
    const quote = this.quote();
    if (!quote) return;
    const precio = quote.precio.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
    const texto = [
      '*FILO 3D | Presupuesto*',
      `Pieza: ${this.nombre().trim() || 'Pieza a pedido'}`,
      `Material: ${this.materialNombre()}`,
      `Cantidad: ${this.campos().cantidad}`,
      `*Total: ${precio}*`,
    ].join('\n');
    // Vos elegís a qué cliente mandarlo; un visitante te escribe directo a vos.
    const destino = this.config()?.admin ? '' : (this.config()?.whatsapp ?? '');
    window.open(`https://wa.me/${destino}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  }
}
