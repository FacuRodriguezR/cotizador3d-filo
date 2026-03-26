// src/app/calculator/calculator.ts
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { CalculatorConfig, PartDetails } from '../../models/filo-model';
import { CurrencyPipe, PercentPipe, NgFor } from '@angular/common'; // Agregué PercentPipe y NgFor
import { FormsModule } from '@angular/forms'; // Necesario para inputs

@Component({
  selector: 'app-calculator',
  standalone: true, // Asegúrate de que sea standalone si no usas módulos
  imports: [CurrencyPipe, PercentPipe, FormsModule], // Importaciones necesarias para el template
  templateUrl: './calculator.html',
  styleUrl: './calculator.css', // Deja este archivo vacío si usas solo Tailwind
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Calculator {

  // --- CONFIGURACIÓN GLOBAL (Modificable en la UI) ---
  config = signal<CalculatorConfig>({
    consumoW: 120,          // Editable
    costoImpresora: 1100000,
    vidaUtilHr: 20000,
    costoEnergiaKwh: 1000,   // Editable
    costoLaboralHr: 2500,
    mermaPorcentaje: 1,
    riesgoPorcentaje: 5,
    gananciaPorcentaje: 200, // Editable
    costoFilamentoKg: 19000 // Editable
  });

  // --- DATOS DE LA PIEZA (Modificable en la UI) ---
  pieza = signal<PartDetails>({
    nombre: 'Pieza Nueva',
    tiempoImpresionMin: 180, // 3 horas iniciales
    pesoGramos: 94,
    tiempoHombreMin: 0,       // Editable
    costoExtra: 200           // Editable
  });

  // --- LÓGICA DE TIEMPO SEPARADO ---
  // Signals internos para manejar la UI de horas/minutos
  timeHours = signal(Math.floor(this.pieza().tiempoImpresionMin / 60)); // Inicial: 3
  timeMinutes = signal(this.pieza().tiempoImpresionMin % 60);         // Inicial: 0

  /**
   * Actualiza el tiempo total en la señal de 'pieza' basándose en H/M separados.
   */
  onTimeChange(field: 'h' | 'm', value: number) {
    // Asegurar valores válidos (no negativos, minutos max 59)
    if (value < 0) value = 0;
    if (field === 'm' && value > 59) value = 59;

    if (field === 'h') this.timeHours.set(value);
    if (field === 'm') this.timeMinutes.set(value);

    // Calcular total de minutos y actualizar la señal principal
    const totalMinutes = (this.timeHours() * 60) + this.timeMinutes();

    this.pieza.update(current => ({
      ...current,
      tiempoImpresionMin: totalMinutes
    }));
  }

  // --- CÁLCULOS REACTIVOS (Sin cambios, solo se actualizan automáticamente) ---

  costoEnergia = computed(() => {
    const horas = this.pieza().tiempoImpresionMin / 60;
    const kwh = (this.config().consumoW / 1000) * horas;
    return kwh * this.config().costoEnergiaKwh;
  });

  depreciacion = computed(() => {
    const costoPorHora = this.config().costoImpresora / this.config().vidaUtilHr;
    return (this.pieza().tiempoImpresionMin / 60) * costoPorHora;
  });

  costoFilamento = computed(() => {
    return (this.pieza().pesoGramos / 1000) * this.config().costoFilamentoKg;
  });

  costoLaboral = computed(() => {
    return (this.pieza().tiempoHombreMin / 60) * this.config().costoLaboralHr;
  });

  subtotalGastos = computed(() => {
    return this.costoEnergia() + this.depreciacion() + this.costoFilamento() + this.costoLaboral();
  });

  merma = computed(() => this.subtotalGastos() * (this.config().mermaPorcentaje / 100));

  riesgo = computed(() => (this.subtotalGastos() + this.merma()) * (this.config().riesgoPorcentaje / 100));

  totalCostos = computed(() => this.subtotalGastos() + this.merma() + this.riesgo());

  ganancia = computed(() => this.totalCostos() * (this.config().gananciaPorcentaje / 100));

  // El precio final suma Costos + Ganancia + Costos Extras fijos
  precioFinal = computed(() => this.totalCostos() + this.ganancia() + this.pieza().costoExtra);


  // --- MÉTODOS DE ACTUALIZACIÓN GENÉRICOS ---

  updatePieza(key: keyof PartDetails, event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.type === 'number' ? input.valueAsNumber : input.value;

    this.pieza.update(current => ({
      ...current,
      [key]: value
    }));
  }

  updateConfig(key: keyof CalculatorConfig, event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.valueAsNumber;

    this.config.update(current => ({
      ...current,
      [key]: value
    }));
  }
}
