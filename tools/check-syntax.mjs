// Revisa la sintaxis de los módulos antes de publicar cambios.
// Evita errores de arranque como "export export" sin ejecutar código de navegador.
import { readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawnSync } from 'node:child_process';

const folders = ['app/js', 'tools', 'server', 'test'];
const files = [];
function walk(dir) {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); }
  catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.isFile() && ['.js', '.mjs', '.cjs'].includes(extname(path))) files.push(path);
  }
}
for (const folder of folders) walk(folder);
if (!files.length) {
  console.error('No se encontraron archivos JavaScript para revisar.');
  process.exit(1);
}
let failed = 0;
for (const file of files.sort()) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed++;
    console.error('\nError de sintaxis en ' + file + ':\n' + (result.stderr || result.stdout));
  }
}
if (failed) {
  console.error('\nFallaron ' + failed + ' de ' + files.length + ' archivos.');
  process.exit(1);
}
console.log('Sintaxis válida en ' + files.length + ' archivos JavaScript.');
