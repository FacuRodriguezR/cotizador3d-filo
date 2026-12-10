import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { CalculatorConfig } from '../app/models/filo-model';
import { DEFAULT_CONFIG, parseConfig } from './pricing';

// Los parámetros viven en un archivo JSON: no hace falta base de datos.
const path = () => resolve(process.env['CONFIG_PATH'] || 'data/config.json');

export function loadConfig(): CalculatorConfig {
  const file = path();
  if (!existsSync(file)) return DEFAULT_CONFIG;
  return parseConfig({ ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(file, 'utf8')) });
}

export function saveConfig(config: CalculatorConfig): void {
  const file = path();
  mkdirSync(dirname(file), { recursive: true });
  // Escribir y renombrar: si se corta a la mitad, no se rompe el archivo anterior.
  writeFileSync(`${file}.tmp`, JSON.stringify(config, null, 2));
  renameSync(`${file}.tmp`, file);
}
