import { ChangeDetectionStrategy, Component, HostListener, afterNextRender, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CalculatorConfig, Material } from '../../models/filo-model';
import { Api, ApiError } from '../../services/api';

type Numerico = Exclude<keyof CalculatorConfig, 'materiales' | 'whatsapp'>;
interface Campo { key: Numerico; label: string; unidad: string; min?: number }

@Component({
  selector: 'app-admin',
  imports: [RouterLink],
  templateUrl: './admin.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Admin {
  private readonly api = inject(Api);

  readonly vista = signal<'cargando' | 'login' | 'panel'>('cargando');
  readonly config = signal<CalculatorConfig | null>(null);
  readonly error = signal('');
  readonly ocupado = signal(false);
  readonly cambios = signal(false);
  readonly guardado = signal(false);

  readonly grupos: { titulo: string; campos: Campo[] }[] = [
    {
      titulo: 'Impresora y energía',
      campos: [
        { key: 'consumoW', label: 'Consumo de la impresora', unidad: 'watts' },
        { key: 'costoEnergiaKwh', label: 'Precio de la energía', unidad: '$ por kWh' },
        { key: 'costoImpresora', label: 'Valor de la impresora', unidad: '$' },
        { key: 'vidaUtilHr', label: 'Vida útil', unidad: 'horas', min: 1 },
      ],
    },
    {
      titulo: 'Trabajo y pérdidas',
      campos: [
        { key: 'costoLaboralHr', label: 'Mano de obra', unidad: '$ por hora' },
        { key: 'mermaPorcentaje', label: 'Merma', unidad: '%' },
        { key: 'riesgoPorcentaje', label: 'Riesgo de falla', unidad: '%' },
      ],
    },
    {
      titulo: 'Precio de venta',
      campos: [
        { key: 'gananciaPorcentaje', label: 'Ganancia', unidad: '% sobre el costo' },
        { key: 'descuentoMayorista', label: 'Por mayor, restar a la ganancia', unidad: 'puntos de %' },
        { key: 'precioMinimo', label: 'Precio mínimo del pedido', unidad: '$' },
        { key: 'redondeo', label: 'Redondear para arriba de a', unidad: '$', min: 1 },
      ],
    },
  ];

  constructor() {
    afterNextRender(() => this.cargar());
  }

  @HostListener('window:beforeunload', ['$event'])
  avisar(event: BeforeUnloadEvent): void {
    if (this.cambios()) event.preventDefault();
  }

  private async cargar(): Promise<void> {
    try {
      this.config.set(await this.api.adminConfig());
      this.vista.set('panel');
    } catch (e) {
      this.vista.set('login');
      if (!(e instanceof ApiError && e.status === 401)) this.mostrar(e);
    }
  }

  entrar(event: Event, usuario: string, clave: string): void {
    event.preventDefault();
    this.hacer(async () => {
      await this.api.login(usuario, clave);
      await this.cargar();
    });
  }

  salir(): void {
    if (this.cambios() && !confirm('Tenés cambios sin guardar. ¿Salir igual?')) return;
    this.hacer(async () => {
      await this.api.logout();
      this.config.set(null);
      this.cambios.set(false);
      this.guardado.set(false);
      this.vista.set('login');
    });
  }

  guardar(event: Event): void {
    event.preventDefault();
    const config = this.config();
    if (!config) return;
    this.hacer(async () => {
      this.config.set(await this.api.saveConfig(config));
      this.cambios.set(false);
      this.guardado.set(true);
    });
  }

  set(key: Numerico, event: Event): void {
    this.editar({ [key]: (event.target as HTMLInputElement).valueAsNumber });
  }

  setWhatsapp(event: Event): void {
    this.editar({ whatsapp: (event.target as HTMLInputElement).value.replace(/\D/g, '') });
  }

  setMaterial(id: string, cambio: Partial<Material>): void {
    this.editar({ materiales: this.config()!.materiales.map((m) => (m.id === id ? { ...m, ...cambio } : m)) });
  }

  agregarMaterial(): void {
    const id = `m${Date.now().toString(36)}`;
    this.editar({ materiales: [...this.config()!.materiales, { id, nombre: '', precioKg: 0 }] });
  }

  quitarMaterial(id: string): void {
    this.editar({ materiales: this.config()!.materiales.filter((m) => m.id !== id) });
  }

  private editar(cambio: Partial<CalculatorConfig>): void {
    this.config.update((c) => c && { ...c, ...cambio });
    this.cambios.set(true);
    this.guardado.set(false);
  }

  private async hacer(accion: () => Promise<void>): Promise<void> {
    this.error.set('');
    this.ocupado.set(true);
    try {
      await accion();
    } catch (e) {
      this.mostrar(e);
      // La sesión venció: hay que volver a entrar.
      if (e instanceof ApiError && e.status === 401 && this.vista() === 'panel') {
        this.cambios.set(false);
        this.vista.set('login');
      }
    } finally {
      this.ocupado.set(false);
    }
  }

  private mostrar(e: unknown): void {
    this.error.set(e instanceof Error ? e.message : 'Algo salió mal');
  }
}
