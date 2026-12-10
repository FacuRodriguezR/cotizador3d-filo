import { Injectable } from '@angular/core';
import { CalculatorConfig, ModeloWeb, PartDetails, PublicConfig, Quote } from '../models/filo-model';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

@Injectable({ providedIn: 'root' })
export class Api {
  publicConfig = () => this.call<PublicConfig>('GET', 'config');
  quote = (pieza: PartDetails, signal: AbortSignal) => this.call<Quote>('POST', 'quote', pieza, signal);
  login = (usuario: string, clave: string) => this.call('POST', 'login', { usuario, clave });
  logout = () => this.call('POST', 'logout');
  adminConfig = () => this.call<CalculatorConfig>('GET', 'admin/config');
  saveConfig = (c: CalculatorConfig) => this.call<CalculatorConfig>('PUT', 'admin/config', c);
  makerworld = (link: string) => this.call<ModeloWeb>('POST', 'admin/makerworld', { link });

  private async call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const res = await fetch(`/api/${path}`, {
      method,
      signal,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || data === null) throw new ApiError(data?.error ?? 'No se pudo conectar con el servidor', res.status);
    return data as T;
  }
}
