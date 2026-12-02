/**
 * Copia las fuentes Roboto que vienen dentro de pdfmake a server/assets/fonts/roboto.
 *
 * Se ejecuta en postinstall porque los .ttf son binarios: así no hay que
 * versionarlos en el repositorio y el PDF siempre usa la misma versión de la
 * fuente que trae la dependencia.
 */
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'server', 'assets', 'fonts', 'roboto');

const FILES = [
  'Roboto-Regular.ttf',
  'Roboto-Medium.ttf',
  'Roboto-Italic.ttf',
  'Roboto-MediumItalic.ttf',
];

try {
  const packageJson = require.resolve('pdfmake/package.json');
  const source = join(dirname(packageJson), 'fonts', 'Roboto');
  const available = new Set(await readdir(source));

  await mkdir(target, { recursive: true });

  let copied = 0;
  for (const file of FILES) {
    if (!available.has(file)) {
      console.warn(`[fonts] pdfmake no incluye ${file}; se omite`);
      continue;
    }
    await copyFile(join(source, file), join(target, file));
    copied += 1;
  }

  console.log(
    `[fonts] ${copied}/${FILES.length} fuentes Roboto copiadas a server/assets/fonts/roboto`,
  );
} catch (error) {
  console.warn(
    `[fonts] no se pudieron copiar las fuentes Roboto (${error instanceof Error ? error.message : error}). ` +
      'El PDF usará las fuentes del paquete pdfmake si está disponible.',
  );
}
