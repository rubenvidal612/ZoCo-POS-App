// Módulo del giro casi arriba + giro actual siempre visible en la barra superior.
import fs from 'node:fs';

const p = 'C:/ZOCOPOS 2.0/app/js/app.js';
let a = fs.readFileSync(p, 'utf8');
const ok = (c, m) => { if (!c) { console.error('FALLO:', m); process.exitCode = 1; return false; } return true; };

/* 1) Bloque del giro arriba del menú y quitarlo del final + de los grupos */
const viejoGrupos = [
  '        ${NAV_GROUPS.map((g,groupIndex) => {',
  "          const items = g.items.filter((n) => (!['WAITER','KITCHEN'].includes(String(u.role || '').toUpperCase()) || n.id === 'food')",
  '            && (!esVertical(n.id) || verticalPermitido(n.id))',
].join('\n');

const nuevoGrupos = [
  '        ${(() => {',
  '          // El módulo del giro actual (ZoCo Food, Belleza, Lavandería, Digital…)',
  '          // va arriba, a la vista: no escondido hasta el final del menú.',
  '          const modulos = Object.entries(VERTICALES)',
  '            .filter(([id]) => verticalPermitido(id))',
  "            .filter(([id]) => (id !== 'food' || (can('food.order') || can('food.kitchen') || can('products.edit'))))",
  '            .filter(([id, info]) => (!info.perm || can(info.perm)));',
  "          const giro = MODES[state.company?.mode]?.label || state.company?.mode || 'General';",
  "          const filas = modulos.map(([id, info]) => `<button class=\"nav nav-vertical ${route === id ? 'on' : ''}\" data-r=\"${id}\">",
  '            <span class="ic">${info.icon || \'▣\'}</span><span class="lbl">${info.label}</span></button>`).join(\'\');',
  "          const cabecera = `<div class=\"nav-group-label nav-giro-label\">TU NEGOCIO · ${esc(giro)}</div>`;",
  "          return `<div class=\"nav-group nav-vertical-group\">${cabecera}${filas}</div>`;",
  '        })()}',
  '',
  '        ${NAV_GROUPS.map((g,groupIndex) => {',
  "          const items = g.items.filter((n) => !esVertical(n.id)",
  "            && (!['WAITER','KITCHEN'].includes(String(u.role || '').toUpperCase()) || n.id === 'food')",
].join('\n');
if (ok(a.includes(viejoGrupos), 'grupos del menú')) a = a.replace(viejoGrupos, nuevoGrupos);

/* 2) Fuera el botón duplicado del final */
const viejoFinal = '        ${Object.entries(VERTICALES).filter(([id])=>verticalPermitido(id)).map(([id,info])=>';
const i = a.indexOf(viejoFinal);
if (i >= 0) {
  const finLinea = a.indexOf('\n', i);
  a = a.slice(0, i) + a.slice(finLinea + 1);
  console.log('botón duplicado del final eliminado');
} else {
  console.log('aviso: no encontré el botón duplicado');
}

/* 3) Giro visible siempre en la barra superior */
const viejoTop = "            ${isHome ? `<div class=\"tb-sub\">Hola, ${u.name.split(' ')[0]} 👋</div>` : ''}";
const nuevoTop = [
  '            <div class="tb-sub tb-giro">',
  '              <span class="tb-giro-nombre">${esc(MODES[state.company?.mode]?.label || state.company?.mode || "General")}</span>',
  "              ${isHome ? `<span class=\"tb-hola\">· Hola, ${esc(u.name.split(' ')[0])} 👋</span>` : ''}",
  '            </div>',
].join('\n');
if (ok(a.includes(viejoTop), 'subtítulo de la barra')) a = a.replace(viejoTop, nuevoTop);

fs.writeFileSync(p, a, 'utf8');
console.log('app.js: módulo arriba y giro visible');
