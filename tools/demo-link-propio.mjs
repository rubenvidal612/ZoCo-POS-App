// El demo se abre en su propia pestaña (link propio) y hay botón para volver.
import fs from 'node:fs';

const ok = (c, m) => { if (!c) { console.error('FALLO:', m); process.exitCode = 1; return false; } return true; };

/* 1) app.js: abrir el demo en pestaña nueva, con respaldo si el navegador lo bloquea */
{
  const p = 'C:/ZOCOPOS 2.0/app/js/app.js';
  let a = fs.readFileSync(p, 'utf8');
  const viejo = [
    '  const exploreDemos = () => {',
    '    // Otra página y otra clave de almacenamiento: los datos del negocio no se tocan.',
    "    const giro = encodeURIComponent(state.company?.mode || 'general');",
    "    location.href = '/demo.html?giro=' + giro;",
    '  };',
  ].join('\n');
  const nuevo = [
    '  const exploreDemos = () => {',
    '    // El demo tiene su propio link y se abre aparte: tu negocio queda intacto',
    '    // en esta pestaña y puedes comparar los dos.',
    "    const giro = encodeURIComponent(state.company?.mode || 'general');",
    "    const url = '/demo?giro=' + giro;",
    '    let ventana = null;',
    '    try { ventana = window.open(url, \'_blank\'); } catch { ventana = null; }',
    '    if (ventana) { try { ventana.opener = null; } catch {} ventana.focus?.(); }',
    '    else location.href = url; // el navegador bloqueó la pestaña nueva',
    '  };',
  ].join('\n');
  if (ok(a.includes(viejo), 'exploreDemos')) a = a.replace(viejo, nuevo);
  fs.writeFileSync(p, a, 'utf8');
  console.log('app.js: demo abre en pestaña nueva');
}

/* 2) demo.html: botón "Mi negocio" para regresar y título con el giro */
{
  const p = 'C:/ZOCOPOS 2.0/app/demo.html';
  let a = fs.readFileSync(p, 'utf8');
  const viejoBtn = '<button class="d-reset" id="demo-reset">↺ Reiniciar demo</button>';
  const nuevoBtn = [
    viejoBtn,
    '<button class="d-reset" id="demo-back" title="Volver a mi negocio">← Mi negocio</button>',
  ].join('\n  ');
  if (ok(a.includes(viejoBtn), 'botón reiniciar del demo')) a = a.replace(viejoBtn, nuevoBtn);

  const viejoLogin = "document.getElementById('demo-login').onclick=()=>{location.href='/';};";
  const nuevoLogin = [
    viejoLogin,
    "document.getElementById('demo-back').onclick=()=>{location.href='/';};",
  ].join('\n  ');
  if (ok(a.includes(viejoLogin), 'handler de ORIGINAL')) a = a.replace(viejoLogin, nuevoLogin);

  fs.writeFileSync(p, a, 'utf8');
  console.log('demo.html: botón para volver');
}
