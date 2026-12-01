// Registro con Google: botón prominente en modo registro y errores visibles.
import fs from 'node:fs';

const p = 'C:/ZOCOPOS 2.0/app/js/app.js';
let a = fs.readFileSync(p, 'utf8');
const ok = (c, m) => { if (!c) { console.error('FALLO:', m); process.exitCode = 1; return false; } return true; };

/* 1) Reordenar el botón de Google según el modo */
const viejo = "    const g = $('#lg-google');\n    if (g) g.lastChild.textContent = mode === 'register' ? ' Crear cuenta con Google' : ' Continuar con Google';";
const nuevo = [
  "    const g = $('#lg-google');",
  '    if (g) {',
  "      g.lastChild.textContent = mode === 'register' ? ' Crear cuenta con Google' : ' Continuar con Google';",
  '      // En registro, Google va primero: es la vía más rápida para empezar.',
  "      const principal = $('#lg-main');",
  '      if (principal && principal.parentNode) {',
  "        if (mode === 'register') principal.parentNode.insertBefore(g, principal);",
  '        else principal.parentNode.insertBefore(g, principal.nextSibling);',
  '      }',
  '    }',
].join('\n');
if (ok(a.includes(viejo), 'bloque del botón de Google')) a = a.replace(viejo, nuevo);

/* 2) Función que muestra el error de OAuth */
const ancla = '  const paintMode = () => {';
const fn = [
  '  /** Muestra el error que devuelva Google/Supabase al volver del OAuth. */',
  '  function mostrarErrorOAuth() {',
  '    try {',
  '      const q = new URLSearchParams(location.search || "");',
  '      const h = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));',
  '      const crudo = q.get("error_description") || h.get("error_description")',
  '        || q.get("error") || h.get("error") || q.get("error_code") || h.get("error_code") || "";',
  '      if (!crudo) return false;',
  '      const texto = decodeURIComponent(String(crudo)).replace(/\\+/g, " ");',
  '      const box = $("#lg-err");',
  '      if (box) {',
  '        box.textContent = /access_denied|rechaz/i.test(texto)',
  '          ? "Cancelaste el acceso con Google. Puedes intentarlo otra vez."',
  '          : texto.slice(0, 200);',
  '      }',
  '      // Limpia la URL para que el mensaje no se repita al recargar.',
  '      try { history.replaceState(null, "", location.origin + location.pathname); } catch {}',
  '      return true;',
  '    } catch { return false; }',
  '  }',
  '',
  ancla,
].join('\n');
if (ok(a.includes(ancla), 'ancla paintMode')) a = a.replace(ancla, fn);

/* 3) Llamarla al pintar el login */
const viejoPaint = '  paintMode();\n';
const nuevoPaint = '  paintMode();\n  mostrarErrorOAuth();\n';
if (ok(a.includes(viejoPaint), 'llamada a paintMode')) a = a.replace(viejoPaint, nuevoPaint);

fs.writeFileSync(p, a, 'utf8');
console.log('app.js: registro con Google mejorado');
