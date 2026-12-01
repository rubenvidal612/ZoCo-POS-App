// Google login: errores claros, datos al volver, alta con nombre+giro y cierre real.
import fs from 'node:fs';

const ok = (c, m) => { if (!c) { console.error('FALLO:', m); process.exitCode = 1; return false; } return true; };

/* ===================== 1) auth.js ===================== */
{
  const p = 'C:/ZOCOPOS 2.0/app/js/auth.js';
  let a = fs.readFileSync(p, 'utf8');

  // 1.1 Traductor de errores a español
  const ancla = 'export async function handleOAuthReturn() {';
  const fn = [
    '/** Convierte los errores de Google/Supabase en algo que el usuario entienda. */',
    'export function oauthErrorEs(raw) {',
    '  const t = String(raw || "").toLowerCase();',
    '  if (!t) return "No se pudo completar el acceso con Google. Intenta de nuevo.";',
    '  if (/access_denied|cancel|denied|rechaz/.test(t)) {',
    '    return "Cancelaste el acceso con Google. Puedes intentarlo otra vez.";',
    '  }',
    '  if (/redirect_uri_mismatch|redirect.*not.*allow|invalid.*redirect|url.*no.*autoriz/.test(t)) {',
    '    return "La dirección de regreso no está autorizada. En Supabase → Authentication → URL Configuration revisa Site URL y Redirect URLs; en Google Cloud revisa la URI de redirección.";',
    '  }',
    '  if (/provider.*(not|isn.t).*enabled|unsupported provider/.test(t)) {',
    '    return "El acceso con Google no está activado en el servidor. Actívalo en Supabase → Authentication → Providers → Google.";',
    '  }',
    '  if (/email.*exist|already.*regist|identity.*already|already.*linked|user.*already/.test(t)) {',
    '    return "Ese correo ya tiene una cuenta con contraseña. Entra con tu contraseña o usa “Entrar sin contraseña”. Por seguridad no fusionamos cuentas automáticamente.";',
    '  }',
    '  if (/code.*(expired|invalid)|invalid.*grant|verifier|otp.*expired/.test(t)) {',
    '    return "El enlace de Google caducó. Vuelve a intentarlo desde este mismo dispositivo.";',
    '  }',
    '  if (/network|failed to fetch|offline|timeout|abort/.test(t)) {',
    '    return "Sin conexión o el servidor no respondió. Revisa tu internet e intenta otra vez.";',
    '  }',
    '  if (/permission|rls|42501|row-level|relation|does not exist/.test(t)) {',
    '    return "Tu cuenta de Google entró, pero no se pudo preparar tu negocio. Escríbenos a soporte@zoco.app con este detalle: " + String(raw).slice(0, 120);',
    '  }',
    '  return String(raw).slice(0, 220);',
    '}',
    '',
    ancla,
  ].join('\n');
  if (ok(a.includes(ancla), 'ancla handleOAuthReturn')) a = a.replace(ancla, fn);

  // 1.2 Usar el traductor en los errores de PKCE
  const viejoPkce = "        return { ok: false, error: 'No se pudo completar el acceso con Google: ' + msg };";
  const nuevoPkce = '        return { ok: false, error: oauthErrorEs(msg) };';
  if (ok(a.includes(viejoPkce), 'error PKCE')) a = a.replace(viejoPkce, nuevoPkce);

  // 1.3 Usar el traductor en los errores que llegan por URL
  const viejoHash = "      return { ok: false, error: decodeURIComponent(msg.replace(/\\+/g, ' ')) };";
  const nuevoHash = "      return { ok: false, error: oauthErrorEs(decodeURIComponent(msg.replace(/\\+/g, ' '))) };";
  if (a.includes(viejoHash)) {
    a = a.split(viejoHash).join(nuevoHash);
    console.log('auth.js: errores de URL traducidos');
  } else {
    console.log('auth.js: aviso — no encontré el error de URL (puede variar el texto)');
  }

  fs.writeFileSync(p, a, 'utf8');
  console.log('auth.js listo');
}

/* ===================== 2) app.js ===================== */
{
  const p = 'C:/ZOCOPOS 2.0/app/js/app.js';
  let a = fs.readFileSync(p, 'utf8');

  // 2.1 Importar cloudSignOut y oauthErrorEs
  const impViejo = "import { cloudSignIn, cloudSignUp, amISuperadmin, signInWithGoogle, handleOAuthReturn, alignCompany, cloudSession, googleSignIn, ensureCompany, sendMagicLink, sendRecovery, logOauth, claimInvites } from './auth.js';";
  const impNuevo = "import { cloudSignIn, cloudSignUp, cloudSignOut, amISuperadmin, signInWithGoogle, handleOAuthReturn, alignCompany, cloudSession, googleSignIn, ensureCompany, sendMagicLink, sendRecovery, logOauth, claimInvites, oauthErrorEs } from './auth.js';";
  if (ok(a.includes(impViejo), 'import de auth')) a = a.replace(impViejo, impNuevo);

  // 2.2 El error de OAuth debe sobrevivir al repintado del login
  const viejoErr = "  if (oauth && oauth.ok === false && oauth.error) {\n    try { const el = document.querySelector('#lg-err'); if (el) el.textContent = oauth.error; } catch {}\n  }";
  const nuevoErr = [
    '  if (oauth && oauth.ok === false && oauth.error) {',
    '    // Se guarda como aviso: paintLogin() limpia #lg-err, así que el mensaje',
    '    // se vuelve a pintar desde oauthNotice.',
    '    oauthNotice = oauthErrorEs(oauth.error);',
    "    try { const el = document.querySelector('#lg-err'); if (el) el.textContent = oauthNotice; } catch {}",
    '  }',
  ].join('\n');
  if (ok(a.includes(viejoErr), 'aviso de error OAuth')) a = a.replace(viejoErr, nuevoErr);

  // 2.3 Al volver de Google, si tu copia local está vacía, baja tus datos de la nube
  const viejoEmpresa = "        try { alignCompany(await ensureCompany(gname)); } catch (e) { logOauth('empresa', 'no se pudo: ' + e.message); }";
  const nuevoEmpresa = [
    viejoEmpresa,
    '        // Cuenta que ya existía en otro dispositivo: hay que traer su estado.',
    '        try {',
    '          if (!state.products?.length) {',
    "            logOauth('pull', 'estado local vacío: bajando de la nube');",
    '            await pullCloud(true);',
    '          }',
    "        } catch (e) { logOauth('pull', 'no se pudo: ' + e.message); }",
  ].join('\n');
  if (ok(a.includes(viejoEmpresa), 'empresa al volver de Google')) a = a.replace(viejoEmpresa, nuevoEmpresa);

  // 2.4 Usuario nuevo: pedir nombre del negocio antes del giro
  const viejoSetup = "        if (res.created && !inv?.claimed) setTimeout(openFirstBusinessSetup, 300);";
  const nuevoSetup = "        if (res.created && !inv?.claimed) setTimeout(() => openFirstBusinessSetup({ pedirNombre: true }), 300);";
  if (ok(a.includes(viejoSetup), 'alta de negocio nueva')) a = a.replace(viejoSetup, nuevoSetup);

  // 2.5 openFirstBusinessSetup con nombre + giro
  const viejoFn = [
    'function openFirstBusinessSetup() {',
    '  if (!currentUser()) return;',
    '  openVisualGiroSelector({',
  ].join('\n');
  const nuevoFn = [
    'function openFirstBusinessSetup(opts = {}) {',
    '  if (!currentUser()) return;',
    '  const elegirGiro = () => openVisualGiroSelector({',
  ].join('\n');
  if (ok(a.includes(viejoFn), 'inicio de openFirstBusinessSetup')) a = a.replace(viejoFn, nuevoFn);

  const viejoCierre = [
    '      toast(\'ZoCo configurado para \' + mode + \'. Puedes personalizarlo en Ajustes.\');',
    '    }',
    '  });',
    '}',
  ].join('\n');
  const nuevoCierre = [
    '      toast(\'ZoCo configurado para \' + mode + \'. Puedes personalizarlo en Ajustes.\');',
    '    }',
    '  });',
    '  // Nombre del negocio primero (en cuentas de Google el nombre de la empresa',
    '  // salía igual al nombre de la persona).',
    '  if (opts.pedirNombre) pedirNombreNegocio(elegirGiro);',
    '  else elegirGiro();',
    '}',
    '',
    '/** Pregunta cómo se llama el negocio y luego sigue con el giro. */',
    'function pedirNombreNegocio(seguir) {',
    '  const actual = String((state.company && state.company.name) || \'\').trim();',
    '  const sugerido = actual && !/^[a-z]+$/i.test(actual) && actual !== currentUser()?.name ? actual : \'\';',
    '  const m = modal({',
    '    title: \'¿Cómo se llama tu negocio?\',',
    '    body: \'<div class="field"><label>Nombre del negocio</label>\'',
    '      + \'<input id="bn-name" maxlength="60" placeholder="Ej. Ramber, Abarrotes Lupita" value="\' + esc(sugerido) + \'"></div>\'',
    '      + \'<div class="hint">Así aparecerá en tus tickets, en tu catálogo y para tus clientes.</div>\',',
    '    foot: \'<button class="btn orange" id="bn-ok">Continuar</button>\',',
    '    onClose: () => { try { seguir(); } catch {} },',
    '  });',
    '  const guardar = () => {',
    '    const valor = String(m.root.querySelector(\'#bn-name\').value || \'\').trim();',
    '    if (!valor) { toast(\'Escribe el nombre de tu negocio\'); return; }',
    '    state.company = state.company || {};',
    '    state.company.name = valor.slice(0, 60);',
    '    if (state.settings && state.settings.ticket) state.settings.ticket.name = state.company.name;',
    '    try { emit(); } catch {}',
    '    m.close();',
    '    toast(\'Negocio guardado: \' + state.company.name);',
    '  };',
    '  m.root.querySelector(\'#bn-ok\').onclick = guardar;',
    '  m.root.querySelector(\'#bn-name\').addEventListener(\'keydown\', (ev) => { if (ev.key === \'Enter\') guardar(); });',
    '}',
  ].join('\n');
  if (ok(a.includes(viejoCierre), 'cierre de openFirstBusinessSetup')) a = a.replace(viejoCierre, nuevoCierre);

  // 2.6 Cerrar sesión también cierra la sesión de Supabase
  const viejoSalir = "if (confirm('¿Cerrar sesión?')) { logout(); paintLogin(); }";
  const nuevoSalir = "if (confirm('¿Cerrar sesión?')) { try { cloudSignOut(); } catch {} logout(); state.user = null; paintLogin(); }";
  if (ok(a.includes(viejoSalir), 'botón salir')) a = a.replace(viejoSalir, nuevoSalir);

  fs.writeFileSync(p, a, 'utf8');
  console.log('app.js listo');
}
