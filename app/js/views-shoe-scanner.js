// Private camera-to-inventory workflow. OCR is local; stock changes only after explicit batch confirmation.
import {registerCam,dropCam} from './camera.js';
import {findSizeOval} from './shoe-label-vision.js';
import {readShoeWithAi} from './shoe-label-ai.js';
import {normalize,validSize,exactSize,parseShoeLabel,groupScans,reconcilePrintedReadings} from './shoe-label-parser.js';
import {modelKey,labelKey,matchShoeModel} from './shoe-inventory-batch.js';
import {labelSignature,looksStable,looksDifferent,SAMPLE_W,SAMPLE_H} from './shoe-label-motion.js';
const CDN='https://cdn.jsdelivr.net/npm/';
let enginePromise;
const loadEngine=()=>enginePromise??=new Promise((resolve,reject)=>{
 const script=document.createElement('script');script.src=CDN+'tesseract.js@6.0.1/dist/tesseract.min.js';
 script.integrity='sha384-r1ru3tcf6FhnCFR4B7pIFG+BhFF9LlFtz/P1y4pblWn3AGs9y3lBx5SKLNf4+rED';script.crossOrigin='anonymous';
 const fail=()=>{clearTimeout(timer);script.remove();enginePromise=null;reject(Error('No se pudo descargar el lector. Revisa la conexión o captura los campos manualmente.'));};
 const timer=setTimeout(fail,30000);script.onerror=fail;script.onload=()=>{clearTimeout(timer);if(window.Tesseract?.createWorker)resolve(window.Tesseract);else fail();};document.head.append(script);
});
function imageFromFile(file){return new Promise((resolve,reject)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('No pude abrir la foto. Usa JPG, PNG o WebP.'));};img.src=url;});}
const field=(id,label,placeholder,extra='')=>'<label class="zs-field">'+label+'<input id="'+id+'" placeholder="'+placeholder+'" '+extra+'></label>';
export function shoeScannerView(appState={},inventory={}){
 const root=document.createElement('section');root.className='zs-root';
 root.style.cssText='max-width:850px;margin:auto;display:grid;gap:12px;padding-bottom:24px';
 root.innerHTML=`
 <style>
 .zs-buttons{display:flex;flex-wrap:wrap;gap:10px}.zs-buttons .btn{flex:1 1 130px;min-height:48px;justify-content:center;text-align:center}.zs-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.zs-field{display:grid;gap:5px;font-size:13px;font-weight:700;min-width:0}.zs-field input,.zs-select{height:48px;box-sizing:border-box;padding:10px;border:1px solid #94a3b888;border-radius:9px;background:var(--surface,#fff);color:var(--text,#111827);width:100%;font:inherit}
 [hidden]{display:none!important}.zs-video-box{position:relative;overflow:hidden;border-radius:14px;background:#101827;isolation:isolate}.zs-video-box video{display:block;width:100%;height:min(32vh,300px);min-height:190px;object-fit:cover}.zs-guide{position:absolute;inset:22% 6%;border:3px solid #19e3a4;border-radius:10px;box-shadow:0 0 0 1000px #0005;pointer-events:none}.zs-guide[data-paused="true"]{border-color:#f59e0b}.zs-video-label{position:absolute;top:7px;left:50%;transform:translateX(-50%);max-width:95%;white-space:nowrap;background:#111827da;color:white;border-radius:8px;padding:5px 9px;font-size:12px;font-weight:700;pointer-events:none}
 .zs-canvas[hidden]{display:none!important}.zs-canvas{width:100%;max-height:420px;object-fit:contain;touch-action:none;border-radius:10px;display:block;background:#111827;cursor:crosshair}.zs-result{display:grid;gap:6px}.zs-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:12px;border:1px solid #94a3b844;border-radius:9px;align-items:center}.zs-detail{font-size:13px;color:var(--muted)}.zs-hit{background:#e8fff3;color:#065f46;padding:10px;border:1px solid #68d5a3;border-radius:10px;font-weight:750;line-height:1.45}.zs-group{display:grid;gap:9px;padding:12px;border:1px solid #94a3b855;border-radius:12px}.zs-edit{display:grid;grid-template-columns:1fr 1fr;gap:8px}.zs-modelphoto{width:76px;height:76px;object-fit:contain;border-radius:9px;background:#fff;border:1px solid #94a3b855}.zs-row{display:flex;align-items:center;gap:8px;justify-content:space-between;flex-wrap:wrap}.zs-row .btn{min-height:42px}.zs-check{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px}.zs-check input{width:22px;height:22px;accent-color:#f97316}.zs-choice{display:grid;grid-template-columns:1fr 1fr;gap:8px}.zs-choice button{display:grid;gap:3px;text-align:center;min-height:54px;border:1px solid #94a3b877;border-radius:12px;background:var(--surface,#fff);color:var(--text,#111827);padding:10px;font-weight:800}.zs-choice button[aria-pressed="true"]{border:2px solid #f97316;background:#fff1e5;color:#9a3412}.zs-choice small{font-size:11px;font-weight:600;line-height:1.2}
 .zs-compact{display:grid;border:1px solid #94a3b844;border-radius:10px;overflow:hidden}.zs-compact button.zs-summary{display:grid;grid-template-columns:minmax(0,1fr) auto 14px;gap:8px;align-items:center;text-align:left;width:100%;border:0;background:transparent;color:var(--text,#172033);padding:10px 11px;min-height:44px;font:inherit;font-size:14px;cursor:pointer}.zs-summary strong{font-weight:750;overflow-wrap:anywhere}.zs-summary .zs-qty{white-space:nowrap;font-size:13px;font-weight:650}.zs-chevron{color:var(--muted,#64748b);font-size:16px}.zs-compact.is-open{border-color:#f9731688}.zs-compact.is-open .zs-summary{background:#fff6ee;color:#9a3412}.zs-expand{display:grid;gap:8px;padding:12px;border-top:1px solid #94a3b844}.zs-mini{padding:8px 10px;min-height:38px;border:1px solid #94a3b855;border-radius:8px;color:var(--text,#172033);background:var(--surface,#fff);font:inherit;font-size:13px;font-weight:700;cursor:pointer}.zs-mini.action{border-color:#f9731688;color:#9a3412;background:#fff4e9}.zs-actions{display:flex;flex-wrap:wrap;gap:7px}.zs-actions .zs-mini{flex:1 1 auto}.zs-product-details{border-top:1px solid #94a3b844;padding-top:8px}.zs-product-details summary{cursor:pointer;font-weight:750;font-size:14px;color:var(--text,#172033)}.zs-subtle{font-size:12px;color:var(--muted,#64748b)}.zs-photo-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}.zs-photo-actions .zs-mini{min-width:0;font-size:12px;padding:8px 4px}.zs-correction-actions{display:flex;gap:8px;align-items:center}.zs-correction-actions #zs-add{flex:1;min-width:0}.zs-correction-actions #zs-cancel-correction{flex:0 0 auto}
 
 /* Naranja ZoCo — scoped to this tool, not the rest of the POS. */
 .zs-root{--surface:#fff;--text:#18283d;--muted:#5b6f85;--zs-orange:#c64e08;--zs-blue:#2356a2;--zs-green:#087b58;--zs-border:#dfe7ef;--zs-bg:#f2f5f9;color:var(--text)}
 .zs-root .panel{background:#fff!important;border:1px solid var(--zs-border)!important;border-radius:14px!important;box-shadow:none!important;padding:12px!important;gap:10px!important}
 .zs-root .zs-control-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;border:1px solid var(--zs-border);border-radius:12px;padding:10px;background:#fff}
 .zs-root .zs-control-group{min-width:0;display:grid;gap:5px}.zs-root .zs-kicker{font-size:11px;letter-spacing:.45px;text-transform:uppercase;color:#5b6f85;font-weight:800}
 .zs-root .zs-choice{padding:3px;gap:3px;background:var(--zs-bg);border-radius:9px;min-width:0}
 .zs-root .zs-choice button{min-height:40px;font-size:12px;padding:7px 3px;border:1px solid transparent;border-radius:7px;background:transparent;color:#40536a;display:flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap}
 .zs-root .zs-choice button[aria-pressed="true"]{background:#fff2e6;border:1px solid #c64e08;color:#9a3412}
 .zs-root #zs-ai-mode[aria-pressed="true"]{background:#eaf1fe;border-color:#2356a2;color:#2356a2}
 .zs-root #zs-fast-button[aria-pressed="true"]{background:#fff2c9;border-color:#b45309;color:#92400e}
 .zs-root #zs-normal-button[aria-pressed="true"]{background:#eaf1fe;border-color:#2356a2;color:#2356a2}
 .zs-root .zs-choice small{display:none}.zs-root #zs-engine-hint,.zs-root #zs-fast-hint{font-size:12px}.zs-root #zs-instructions{font-size:13px;line-height:1.35}
 .zs-root .zs-buttons{gap:7px}.zs-root .zs-buttons .btn{min-height:42px;border-radius:9px;padding:9px 10px;font-size:13px;font-weight:750;line-height:1.25}
 .zs-root .btn{color:#18283d!important;background:#f2f5f9!important;border:1px solid #dfe7ef!important;border-radius:9px!important;box-shadow:none!important;min-height:42px;font-size:13px;font-weight:750}
 .zs-root #zs-live-start,.zs-root #zs-ai-now,.zs-root #zs-next{background:var(--zs-orange)!important;color:white!important;border-color:var(--zs-orange)!important}
 .zs-root #zs-add{background:var(--zs-green)!important;color:white!important;border-color:var(--zs-green)!important;min-height:43px!important}
 .zs-root #zs-save-next{background:#087b58!important;color:white!important;border-color:#087b58!important;min-height:43px!important}.zs-root #zs-save-next[data-correcting="true"]{background:#2356a2!important;color:white!important;border-color:#2356a2!important}.zs-root #zs-manual{background:#e7f0ff!important;color:#2356a2!important;border-color:#bdd1f2!important}.zs-root .zs-correction-actions{flex-wrap:wrap}.zs-root .zs-correction-actions #zs-add,.zs-root .zs-correction-actions #zs-save-next{flex:1 1 125px;min-width:0;padding:9px 6px;line-height:1.2}
 .zs-root #zs-add[data-correcting="true"]{background:#e7f0ff!important;color:#2356a2!important;border-color:#bdd1f2!important}
 .zs-root #zs-save,.zs-root #zs-save-final{background:#087b58!important;color:white!important;border-color:#087b58!important;min-height:46px!important;font-size:14px}
 .zs-root #zs-hybrid-ai,.zs-root #zs-ai,.zs-root #zs-repeat,.zs-root #zs-edit-last,.zs-root #zs-export,.zs-root #zs-undo,.zs-root #zs-import{background:#e7f0ff!important;color:#2356a2!important;border-color:#bdd1f2!important}
 .zs-root #zs-stop{flex:0 0 auto;min-width:74px}.zs-root #zs-review{background:#f2f5f9!important;color:#18283d!important}
 .zs-root #zs-live-panel .zs-buttons{margin-top:8px!important;display:flex!important;gap:7px!important}.zs-root #zs-live-panel .zs-buttons .btn{width:auto!important;flex:1 1 110px;min-width:0}.zs-root #zs-live-panel #zs-stop{flex:0 1 auto;min-width:70px}.zs-root .zs-video-box{border-radius:10px}
 .zs-root .zs-video-box video{height:clamp(164px,25vh,230px);min-height:164px}
 .zs-root .zs-hit{background:#e4faef;color:#087553;border:0;font-size:13px;padding:9px 10px;border-radius:8px}
 .zs-root #zs-confirm{gap:7px!important;padding:8px 0 4px!important}.zs-root #zs-confirm-title{font-size:15px!important}
 .zs-root .zs-fields{gap:7px;grid-template-columns:minmax(0,1fr) minmax(0,1.35fr) minmax(0,1fr)}
 .zs-root .zs-field{font-size:12px;color:#5b6f85;gap:4px}.zs-root .zs-field input,.zs-root .zs-select{height:42px;border:1px solid #dfe7ef;border-radius:8px;padding:8px;font:inherit;font-size:14px;font-weight:750;color:#18283d;background:white}
 .zs-root #zs-new-camera{flex:0 0 auto;background:#fff2e6;color:#9a3412;border-color:#f3d1b5}
 .zs-root #zs-new-photo{border:0!important;background:#fff7ef;color:#9a3412;padding:7px 9px!important}
 .zs-root .zs-photo-actions{grid-template-columns:1fr 1fr}
 .zs-root .zs-mini.action{background:#e7f0ff;color:#2356a2;border-color:#bdd1f2}
 .zs-root .zs-compact{border-color:#dfe7ef;border-radius:8px}.zs-root .zs-compact.is-latest .zs-summary{background:#e7f0ff;color:#2356a2}
 .zs-root .zs-compact.is-open{border-color:#a8c5ee}.zs-root .zs-compact.is-open .zs-summary{background:#e7f0ff;color:#2356a2}
 .zs-root .zs-chevron{color:#2356a2}.zs-root .zs-compact button.zs-summary{min-height:44px;padding:9px 10px}
 .zs-root .zs-lot-title{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0;font-size:17px}
 .zs-root #zs-count{padding:5px 10px;border-radius:18px;background:#fff2e6;color:#9a3412;font-size:13px;font-weight:800;white-space:nowrap}
 .zs-root #zs-photo-fallback,.zs-root #zs-settings,.zs-root #zs-ai-preview{font-size:12px;color:#5b6f85}
 .zs-root #zs-ai-preview summary,.zs-root #zs-photo-fallback summary,.zs-root #zs-settings summary{cursor:pointer;font-weight:700;padding:6px 0}
 .zs-root #zs-clear-all,.zs-root #zs-clear-confirm[data-action='clear']{background:#fff0ef!important;color:#a12822!important;border:1px solid #f2b7b0!important}.zs-root #zs-clear-confirm[data-action='clear']{background:#a12822!important;color:white!important}.zs-root #zs-restore-all,.zs-root #zs-retry,.zs-root #zs-retry-photo{background:#e7f0ff!important;color:#2356a2!important;border-color:#bdd1f2!important}.zs-root #zs-draft-review{border:1px solid #eab4a9;background:#fff7f4;border-radius:10px;padding:10px;display:grid;gap:7px}.zs-root #zs-draft-review[data-action='restore']{background:#f0f6ff;border-color:#bdd1f2}.zs-root #zs-clear-confirm[data-action='restore']{background:#2356a2!important;color:white!important;border-color:#2356a2!important}
 .zs-root [disabled]{opacity:.55!important;cursor:not-allowed!important}.zs-root :focus-visible{outline:3px solid #2356a2;outline-offset:2px}
 .zs-root .zs-missing{padding:10px;border:1px solid #edb4ad;background:#fff1ef;color:#a12822;border-radius:9px;font-size:13px;font-weight:700;line-height:1.4}.zs-root [aria-invalid="true"]{border:2px solid #b42318!important;background:#fff7f6!important}.zs-root .zs-price-copy{display:grid;gap:5px;padding:8px;border-radius:9px;background:#eef6ff;color:#234e8c}.zs-root .zs-price-copy button{min-height:40px}
 @media(max-width:360px){.zs-root .zs-control-grid{padding:6px;gap:5px}.zs-root .zs-choice button{font-size:11px}.zs-root .zs-field input{font-size:13px;padding:6px}.zs-root .zs-compact button.zs-summary{font-size:13px}.zs-root #zs-new-camera{font-size:12px}}
 </style>
 <div class="panel" style="display:grid;gap:12px;padding:16px">
 <div><small class="zs-detail" style="font-weight:700">📦 Etiquetas sin código de barras · lote editable</small></div>
 <p id="zs-instructions" style="margin:0">Enciende la cámara y apunta a una sola etiqueta dentro del recuadro.</p>
 <label class="zs-field">Sección para productos nuevos <select id="zs-default-section" class="zs-select"></select><small class="zs-detail">Se aplica al lote nuevo; puedes cambiarla por modelo al editar. Los productos existentes conservan su sección.</small></label>
 <div class="zs-control-grid">
 <div class="zs-control-group"><span class="zs-kicker">Tipo de lector</span><div class="zs-choice" role="group" aria-label="Tipo de lector"><button type="button" id="zs-hybrid-mode" aria-pressed="true">Híbrido</button><button type="button" id="zs-ai-mode" aria-pressed="false">✨ IA</button></div></div>
 <div class="zs-control-group"><span class="zs-kicker">Captura</span><div class="zs-choice" role="group" aria-label="Velocidad de captura"><button type="button" id="zs-normal-button" aria-pressed="true">Normal</button><button type="button" id="zs-fast-button" aria-pressed="false">⚡ Rápido</button></div></div>
 </div>
 <small id="zs-engine-hint" class="zs-detail">Lector local gratis; IA opcional.</small><label id="zs-auto-label" class="zs-check" style="font-size:12px"><input type="checkbox" id="zs-auto-fallback"> IA automática si no logra leer <small style="font-size:11px;color:#5b6f85">(puede consumir saldo)</small></label>
 <input type="checkbox" id="zs-fast" hidden aria-hidden="true">
 <small id="zs-fast-hint" class="zs-detail">Revisa cada par antes de sumarlo.</small><label id="zs-continuous-label" hidden class="zs-check" style="font-size:12px"><input id="zs-continuous" type="checkbox" checked> IA rápida continua <small style="font-size:11px;color:#5b6f85">· una consulta al cambiar etiqueta</small></label>
 <button type="button" class="btn orange" id="zs-live-start" style="min-height:54px">📷 Abrir cámara y escanear</button>
 <div id="zs-live-panel" hidden>
  <div class="zs-video-box"><video id="zs-video" playsinline autoplay muted></video><div id="zs-guide" class="zs-guide" aria-hidden="true"></div><span class="zs-video-label" id="zs-video-label">Encuadra una etiqueta</span></div>
  <div class="zs-buttons" style="margin-top:10px"><button type="button" class="btn orange" id="zs-ai-now" hidden>✨ Leer caja con IA</button><button type="button" class="btn" id="zs-hybrid-ai" hidden>✨ Leer con IA</button><button type="button" class="btn ghost" id="zs-ai-pause" hidden>Pausar IA</button><button type="button" class="btn ghost" id="zs-review">Pausar y revisar</button><button type="button" class="btn ghost" id="zs-next" hidden>Escanear otra caja</button><button type="button" class="btn ghost" id="zs-retry" hidden>↻ Reintentar lectura</button><button type="button" class="btn ghost" id="zs-repeat" hidden>Otra caja igual +1</button><button type="button" class="btn ghost" id="zs-stop">Cerrar cámara</button></div>
 </div>
 <div id="zs-confirm" style="display:grid;gap:9px;padding:12px 0 6px;border-top:1px solid #94a3b844">
 <div id="zs-hit" class="zs-hit" hidden role="status" aria-live="polite"></div><button id="zs-edit-last" type="button" class="zs-mini action" hidden>✎ Editar última caja</button>
 <div class="zs-row"><h3 id="zs-confirm-title" style="margin:0;font-size:18px">Confirma los datos de esta caja</h3><button type="button" id="zs-manual" class="zs-mini action">✎ Captura manual</button></div>
 <div class="zs-fields">${field('zs-code','Clave / estilo','Sin leer','maxlength="32" autocomplete="off"')}${field('zs-color','Color','Sin leer','maxlength="64" autocomplete="off"')}${field('zs-size','Talla MX','Sin leer','inputmode="decimal" maxlength="4" autocomplete="off"')}</div>
 <small id="zs-warning" class="zs-detail">Revisa clave, color completo y talla MX.</small>
 <div class="zs-correction-actions"><button type="button" class="btn orange" id="zs-add" style="min-height:48px">✓ Confirmar y sumar 1 par</button><button type="button" id="zs-save-next" class="btn orange">Guardar y siguiente →</button><button type="button" id="zs-new-camera" class="zs-mini action" hidden>📷 Foto</button><button type="button" id="zs-cancel-correction" class="zs-mini" hidden>Cancelar</button></div>
 <div id="zs-new-photo" hidden style="display:grid;gap:6px;padding:9px;border:1px solid #94a3b844;border-radius:9px"><small id="zs-new-label" style="font-weight:700"></small><div class="zs-photo-actions"><button class="zs-mini" type="button" id="zs-new-gallery">Galería</button><button class="zs-mini" type="button" id="zs-new-skip">Después</button></div></div>
 <button type="button" id="zs-ai" class="btn ghost" disabled style="min-height:44px">✨ Leer con IA</button><button type="button" id="zs-retry-photo" class="btn ghost" hidden>↻ Reintentar lectura</button>
 <small class="zs-detail" id="zs-ai-cost">IA opcional: consulta solo el recuadro y puede consumir saldo.</small>
 <div id="zs-status" role="status" aria-live="polite" style="line-height:1.4;color:var(--muted);font-size:13px">La primera lectura descarga el lector local.</div>
 <details id="zs-ai-preview" hidden><summary>Ver recuadro consultado con IA</summary><canvas id="zs-ai-crop" style="width:100%;max-height:130px;object-fit:contain;border-radius:9px;background:#111827"></canvas></details>
 </div>
 <details id="zs-photo-fallback"><summary>Otras opciones: foto o galería</summary><div style="display:grid;gap:10px;margin-top:10px">
 <div class="zs-buttons"><button type="button" class="btn ghost" id="zs-camera">📸 Tomar foto</button><button type="button" class="btn ghost" id="zs-gallery">Elegir foto</button></div>
 <input type="file" id="zs-camera-input" accept="image/*" capture="environment" hidden><input type="file" id="zs-gallery-input" accept="image/*" hidden>
 <canvas id="zs-preview" class="zs-canvas" hidden aria-label="Arrastra para seleccionar la etiqueta"></canvas>
 <div class="zs-buttons"><button type="button" class="btn ghost" id="zs-reset" disabled>Foto completa</button><button type="button" class="btn ghost" id="zs-rotate" disabled>↻ Girar foto</button></div>
 <label class="zs-field">Qué leer <select id="zs-mode" class="zs-select"><option value="label">Etiqueta completa</option><option value="code">Solo clave (recorta clave)</option><option value="color">Solo color (recorta color)</option><option value="size">Solo talla (recorta número)</option><option value="short">Talla abreviada de chancla (4 = 24)</option></select></label>
 <button type="button" id="zs-run" class="btn orange" disabled>🔎 Leer selección</button>
 </div></details>
 <details id="zs-settings"><summary>Configuración de IA y lectura</summary><div style="display:grid;gap:8px;margin-top:10px">
 <button type="button" id="zs-config-ai" class="btn ghost" style="min-height:44px">⚙ Configurar IA del negocio</button>
 <small class="zs-detail">Usa la misma conexión que Asistente IA. El borrador se conserva en este dispositivo.</small>
 <details><summary>Ver texto detectado</summary><pre id="zs-raw" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:200px;overflow:auto">Sin lectura todavía</pre></details>
 </div></details>
 </div>
 <div class="panel" style="display:grid;gap:12px;padding:16px">
 <h3 class="zs-lot-title">Lote por guardar <span id="zs-count">0 pares</span></h3>
 <small class="zs-detail">Toca cualquier renglón para editarlo o agregar la foto y los datos del producto.</small><div id="zs-list" class="zs-result"><small class="zs-detail">Aún no hay cajas en el lote.</small></div>
 <div class="zs-buttons"><button type="button" id="zs-undo" class="btn ghost" disabled>Deshacer último</button><button type="button" id="zs-export" class="btn ghost" disabled>Descargar CSV</button><button type="button" id="zs-import" class="btn ghost">Recuperar lote CSV</button><input type="file" accept=".csv,text/csv" id="zs-import-input" hidden></div>
 <div class="zs-buttons"><button type="button" id="zs-clear-all" class="btn ghost" disabled>Eliminar todo</button><button type="button" id="zs-restore-all" class="btn ghost" disabled>Recuperar lote anterior</button></div>
 <div id="zs-draft-review" hidden role="alert"><strong id="zs-draft-question"></strong><small id="zs-draft-explanation" class="zs-detail"></small><div class="zs-buttons"><button type="button" id="zs-clear-cancel" class="btn ghost">Cancelar</button><button type="button" id="zs-clear-confirm" class="btn">Confirmar</button></div></div>
 <label class="zs-field">Sucursal donde sumarás los pares <select id="zs-branch" class="zs-select"></select></label>
 <small class="zs-detail">Para crear un producto nuevo necesitas nombre, sección, precio de venta y costo. Foto y marca son opcionales. Si ya existe, solo se suman pares.</small><div id="zs-missing-summary" class="zs-missing" role="alert" hidden></div>
 <button type="button" id="zs-save" class="btn orange" style="min-height:50px" disabled>Revisar y guardar en inventario</button>
 <div id="zs-save-review" class="zs-group" hidden><strong id="zs-save-summary"></strong><small class="zs-detail">Esta operación SUMA a las existencias actuales; no reemplaza el conteo. Verifica la sucursal y que estos pares no estén registrados todavía.</small><div class="zs-buttons"><button type="button" id="zs-save-cancel" class="btn ghost">Volver a revisar</button><button type="button" id="zs-save-final" class="btn orange">Confirmar entrada</button></div></div>
 <div id="zs-save-status" class="zs-detail" role="status" aria-live="polite">Corrige los datos antes de confirmar. El lote se conserva en este dispositivo.</div>
 <input id="zs-product-camera" type="file" accept="image/*" capture="environment" hidden><input id="zs-product-gallery" type="file" accept="image/*" hidden>
 </div>`;
 const q=id=>root.querySelector('#'+id),canvas=q('zs-preview'),status=q('zs-status'),raw=q('zs-raw'),warning=q('zs-warning');
 const code=q('zs-code'),color=q('zs-color'),size=q('zs-size'),rows=[],video=q('zs-video');
 let image=null,selection=null,drag=null,worker=null,busy=false,active=true,seq=0,rotation=0;
 let stream=null,opening=false,live=false,paused=false,liveTimer=null,pauseRequested=false,lastReading=null,lastKey='',same=0,passes=0;
 let aiBusy=false,aiFrame=null,aiController=null,engine='hybrid',aiReadAdded=false,aiAttempts=0,unclearPasses=0,fallbackUsed=false,pauseKind='',skipSig='';
 let aiWatchTimer=null,aiAutoArmed=false,aiLastSig=null,aiSample=null,aiStableCount=0,aiLastRequestAt=0,lastReadEngine='local';
 const company=appState.currentCompany,actor=appState.user?.id;
 const draftKey=company&&actor?'zoco.shoeScanDraft.v2:'+encodeURIComponent(company)+':'+encodeURIComponent(actor):null;
 let defaultSection='',meta=Object.create(null),batchId=globalThis.crypto?.randomUUID?.()||String(Date.now())+'-'+Math.random(),branchId=appState.currentBranch||'',saving=false,reviewing=false,photoTarget=null,noticeTarget=null,lastModel='',lockedLabel='',emptyPasses=0,latestRow=null,audioCtx=null,editKey='',detailKey='',lastRepeatTime=0,draftAction='',draftActionToken='',backup=null,draftPersisted=true,validationAttempted=false;
 function freshBatchId(){return globalThis.crypto?.randomUUID?.()||String(Date.now())+'-'+Math.random();}
 const recorded=id=>!!appState.adjustments?.some(a=>a.scanBatchId===id);
 const validDraft=d=>d?.company===company&&d.actor===actor&&typeof d.batchId==='string'&&Array.isArray(d.rows)&&d.rows.length<=3000&&!recorded(d.batchId);
 if(draftKey)try{const d=JSON.parse(localStorage.getItem(draftKey)||'null');if(validDraft(d)){rows.push(...d.rows);meta=d.meta||Object.create(null);batchId=d.batchId||batchId;branchId=d.branchId||branchId;defaultSection=d.defaultSection||'';if(validDraft(d.backup)&&d.backup.rows.length)backup=d.backup;}}catch{}
 if(!appState.branches?.some(b=>b.id===branchId))branchId=appState.branches?.[0]?.id||'';
 const branchInput=q('zs-branch');for(const b of appState.branches||[]){const o=document.createElement('option');o.value=b.id;o.textContent=b.name;if(b.id===branchId)o.setAttribute('selected','');branchInput.append(o);}
 const sections=()=>inventory.sections?.()||[];
 const sectionInput=q('zs-default-section');
 function syncSectionInput(){
  if(!sections().some(sec=>sec.id===defaultSection))defaultSection='';
  sectionInput.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent='Elegir sección del lote';if(!defaultSection)empty.setAttribute('selected','');sectionInput.append(empty);
  for(const sec of sections()){const opt=document.createElement('option');opt.value=sec.id;opt.textContent=sec.label;if(sec.id===defaultSection)opt.setAttribute('selected','');sectionInput.append(opt);}
 }
 syncSectionInput();
 sectionInput.onchange=()=>{
  if(saving||reviewing||draftAction)return;
  if(live)stopLive('Cámara cerrada para cambiar la sección.');
  const next=sectionInput.value||'';
  defaultSection=sections().some(sec=>sec.id===next)?next:'';
  for(const item of groupScans(rows)){
   const key=modelKey(item.code,item.color),m=ensureMeta(key,item),found=matchShoeModel(appState,item.code,item.color);
   if(!found.exact.length&&(!m.section||m.sectionFromDefault)){m.section=defaultSection;m.sectionFromDefault=true;}
  }
  invalidateReview();paint();
  q('zs-save-status').textContent=defaultSection?'Sección del lote: '+sections().find(sec=>sec.id===defaultSection).label+'. Se respetan los cambios individuales.':'Sección automática desactivada.';
 };
 function snapshot(){return {company,actor,rows:structuredClone(rows),meta:structuredClone(meta),batchId,branchId,defaultSection};}
 function writeDraft(current,saved){
  if(!draftKey)return true;
  try{localStorage.setItem(draftKey,JSON.stringify({...current,backup:saved}));return true;}
  catch{q('zs-save-status').textContent='No se pudo guardar el respaldo local. Descarga el CSV antes de salir.';return false;}
 }
 function persist(){draftPersisted=writeDraft({company,actor,rows,meta,batchId,branchId,defaultSection},backup);return draftPersisted;}
 function resetAfterDraft(){
  editKey='';detailKey='';lastModel='';latestRow=null;noticeTarget=null;lockedLabel='';skipSig='';clearFields();q('zs-hit').hidden=true;q('zs-new-photo').hidden=true;q('zs-new-camera').hidden=true;invalidateReview();paint();controls();
 }
 function actionToken(){return JSON.stringify([batchId,rows.length,backup?.batchId||'',backup?.rows?.length||0]);}
 function cancelDraftAction(){draftAction='';draftActionToken='';q('zs-draft-review').hidden=true;paint();controls();}
 function showDraftAction(action){
  if(saving||reviewing||draftAction||appState.currentCompany!==company)return;
  if(unsavedCorrection()){say('Guarda o cancela la corrección antes de modificar el lote.');q('zs-confirm').scrollIntoView?.({block:'center'});return;}
  if(action==='clear'&&!rows.length)return;
  if(action==='restore'&&(!backup||!validDraft(backup)||!backup.rows.length))return;
  stopLive('Cámara cerrada para revisar el lote.');editKey='';detailKey='';draftAction=action;draftActionToken=actionToken();
  q('zs-draft-review').hidden=false;q('zs-draft-review').dataset.action=action;q('zs-clear-confirm').dataset.action=action;
  q('zs-draft-question').textContent=action==='clear'?'¿Eliminar todo el lote de '+rows.length+' '+(rows.length===1?'par':'pares')+'?':'¿Recuperar el lote anterior de '+backup.rows.length+' '+(backup.rows.length===1?'par':'pares')+'?';
  q('zs-draft-explanation').textContent=action==='clear'?'Solo se elimina el borrador de esta pantalla, no existencias. Podrás recuperarlo antes de guardar otro lote. Se conserva el último lote eliminado.':rows.length?'El lote actual quedará como respaldo; no se combinarán los conteos.':'Se recuperarán las cajas, datos y fotos del borrador anterior. No cambia las existencias.';
  q('zs-clear-confirm').textContent=action==='clear'?'Sí, eliminar todo':'Sí, recuperar lote';paint();controls();
 }
 q('zs-clear-all').onclick=()=>showDraftAction('clear');
 q('zs-restore-all').onclick=()=>showDraftAction('restore');
 q('zs-clear-cancel').onclick=cancelDraftAction;
 q('zs-clear-confirm').onclick=()=>{
  if(!draftAction||saving||reviewing||appState.currentCompany!==company)return;
  if(actionToken()!==draftActionToken){cancelDraftAction();q('zs-save-status').textContent='El lote cambió. Vuelve a confirmar la operación.';return;}
  const action=draftAction,current=snapshot();let next,saved;
  if(action==='clear'&&rows.length){saved=current;next={company,actor,rows:[],meta:{},batchId:freshBatchId(),branchId,defaultSection};}
  else if(action==='restore'&&backup&&validDraft(backup)&&backup.rows.length){next=structuredClone(backup);if(!appState.branches?.some(b=>b.id===next.branchId))next.branchId=appState.currentBranch||appState.branches?.[0]?.id||'';saved=rows.length?current:null;}
  else{cancelDraftAction();return;}
  // Persist the new draft AND its rollback together before mutating the view.
  if(!writeDraft(next,saved))return;
  rows.splice(0,rows.length,...next.rows);meta=next.meta||Object.create(null);batchId=next.batchId;branchId=next.branchId;defaultSection=next.defaultSection||'';syncSectionInput();backup=saved;draftAction='';draftActionToken='';q('zs-draft-review').hidden=true;
  for(const o of branchInput.options||[])o.selected=o.value===branchId;
  resetAfterDraft();q('zs-save-status').textContent=action==='clear'?'✓ Lote eliminado. Puedes recuperar el anterior.':'✓ Lote recuperado: '+rows.length+' pares.';
 };
 function unlockSound(){try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;audioCtx ||= new A();audioCtx.resume?.().catch(()=>{});}catch{}}
 function beep(accepted=true){try{if(audioCtx?.state==='running'){const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sine';o.frequency.value=accepted?1050:720;g.gain.setValueAtTime(.13,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.13);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+.14);}navigator.vibrate?.(accepted?70:35);}catch{}}
 const modeFast=()=>q('zs-fast').checked;
 q('zs-fast').onchange=()=>{unlockSound();if(!modeFast()){lockedLabel='';disarmAiWatch();if(engine==='ai'&&aiReadAdded&&live)paused=true;}emptyPasses=0;unclearPasses=0;controls();};
 const continuousAi=()=>engine==='ai'&&modeFast()&&q('zs-continuous').checked;
 q('zs-continuous').onchange=()=>{if(!continuousAi()){disarmAiWatch();if(aiReadAdded&&live)paused=true;say('Lectura continua desactivada. Toca siguiente caja para leer otra etiqueta.');}else say('Toca Leer caja con IA para iniciar la lectura continua.');controls();};
 q('zs-auto-fallback').onchange=()=>{if(q('zs-auto-fallback').checked&&!aiBusy){say('Apoyo IA activado: se consultará una vez si el lector local falla.');}controls();};
 function chooseEngine(next){if(engine===next||aiBusy||opening||saving||reviewing)return;if(unsavedCorrection()){say('Guarda o cancela la corrección antes de cambiar lector.');return;}stopLive('Lector cambiado. Abre la cámara para continuar.');clearFields();engine=next;aiReadAdded=false;controls();}
 q('zs-hybrid-mode').onclick=()=>chooseEngine('hybrid');q('zs-ai-mode').onclick=()=>chooseEngine('ai');
 q('zs-normal-button').onclick=()=>{if(aiBusy||saving||reviewing)return;q('zs-fast').checked=false;q('zs-fast').onchange();};
 q('zs-fast-button').onclick=()=>{if(aiBusy||saving||reviewing)return;q('zs-fast').checked=true;q('zs-fast').onchange();};
 function notifyModel(r){const key=modelKey(r.code,r.color),m=meta[key]||{},found=matchShoeModel(appState,r.code,r.color),match=found.exact.length===1?found.exact[0]:null;const image=match?.variantColor?match.product.colorImages?.[match.variantColor]:match?.product.image;
  if(key===lastModel)return;lastModel=key;
  q('zs-new-photo').hidden=!!(m.image||image);q('zs-new-camera').hidden=!!(m.image||image);noticeTarget=key;
  q('zs-new-label').textContent=(match?'Otro modelo/color':'Modelo o color nuevo')+': '+r.code+' · '+r.color+'. ¿Agregar foto?';
 }
 function hit(r){const count=rows.filter(x=>labelKey(x)===labelKey(r)).length;const found=matchShoeModel(appState,r.code,r.color);q('zs-hit').hidden=false;q('zs-hit').textContent='✓ '+r.code+' · '+r.color+' · MX '+r.size+' · '+count+' en lote'+(count>1?' (otra caja igual)':'')+(found.exact.length===1?' · Ya existe en inventario':'');notifyModel(r);}
 function ensureMeta(key,r){return meta[key]||=( {name:'Modelo '+r.code+' · '+r.color,section:defaultSection,sectionFromDefault:true,price:'',cost:'',brand:'',confirmNew:false} );}
 function invalidateReview(){reviewing=false;q('zs-save-review').hidden=true;}

 const say=t=>{if(active)status.textContent=t;};
 const controls=()=>{
  const scanning=live&&!paused,usesAI=engine==='ai',changing=aiBusy||opening||saving||reviewing||!!draftAction;
  for(const [id,on] of [['zs-hybrid-mode',!usesAI],['zs-ai-mode',usesAI],['zs-normal-button',!modeFast()],['zs-fast-button',modeFast()]]){q(id).setAttribute('aria-pressed',String(on));q(id).disabled=changing;}
  q('zs-fast').disabled=changing;q('zs-auto-label').hidden=usesAI;q('zs-auto-fallback').disabled=changing;q('zs-continuous-label').hidden=!(usesAI&&modeFast());q('zs-continuous').disabled=changing;
  q('zs-instructions').textContent=usesAI?'Encuadra la etiqueta y toca Leer caja con IA.':'Encuadra una etiqueta. La lectura comienza sola.';
  q('zs-engine-hint').textContent=(usesAI?'IA: una etiqueta por consulta, usa tu saldo.':'Híbrido: lector local gratis, IA opcional.')+(aiAttempts?' · '+aiAttempts+' consultas IA':'');
  q('zs-fast-hint').textContent=modeFast()?(usesAI?(continuousAi()?'Rápido: inicia una vez y cambia de etiqueta después del bip. Para una caja idéntica utiliza +1.':'Rápido: suma al lote los datos completos.'):'Rápido: cambia de etiqueta después del bip.'):'Normal: confirma cada caja antes de sumarla.';
  q('zs-ai-cost').textContent=usesAI?'Consultas con IA en esta sesión: '+aiAttempts+' · Cada solicitud puede consumir saldo.':'IA opcional: consulta solo el recuadro y puede consumir saldo.';
  for(const id of ['zs-camera','zs-gallery'])q(id).disabled=busy||aiBusy||live||opening;
  q('zs-mode').disabled=busy||aiBusy||live||opening||usesAI;
  const correcting=aiReadAdded&&!!latestRow&&rows.includes(latestRow);
  q('zs-confirm-title').textContent=correcting?'Última caja · puedes editarla':'Confirma los datos de esta caja';
  q('zs-add').textContent=correcting?'✎ Guardar corrección':'✓ Confirmar y sumar 1 par';q('zs-add').dataset.correcting=String(correcting);
  q('zs-add').disabled=busy||aiBusy||opening||(scanning&&!correcting)||saving||reviewing||!!draftAction;
  q('zs-save-next').disabled=q('zs-add').disabled;q('zs-save-next').dataset.correcting=String(correcting);
  q('zs-manual').textContent=correcting?'✎ Editar manual':'✎ Captura manual';q('zs-manual').disabled=opening||saving||reviewing||!!draftAction;
  for(const f of [code,color,size])f.disabled=(scanning&&!correcting)||opening||aiBusy||saving||reviewing;
  q('zs-cancel-correction').hidden=!correcting||!unsavedCorrection();
  q('zs-edit-last').hidden=!latestRow||!rows.includes(latestRow)||correcting;
  q('zs-edit-last').disabled=aiBusy||opening||saving||reviewing;
  for(const id of ['zs-reset','zs-rotate','zs-run'])q(id).disabled=busy||aiBusy||!image||live||(id==='zs-run'&&aiReadAdded);
  q('zs-run').textContent=usesAI?'✨ Leer selección con IA':'🔎 Leer selección';
  q('zs-live-start').hidden=live;q('zs-live-start').disabled=opening||busy||aiBusy||!!draftAction;q('zs-live-panel').hidden=!live;
  q('zs-ai-now').hidden=!(usesAI&&live&&!paused);q('zs-ai-now').disabled=aiBusy||opening||saving||reviewing;q('zs-ai-now').textContent=aiAutoArmed?'✨ Leer ahora':continuousAi()?'✨ Iniciar IA rápida':'✨ Leer caja con IA';
  q('zs-ai-pause').hidden=!(continuousAi()&&live&&aiAutoArmed&&!aiBusy);q('zs-ai-pause').textContent=paused?'Reanudar IA':'Pausar IA';q('zs-ai-pause').disabled=saving||reviewing||opening;
  q('zs-hybrid-ai').hidden=usesAI||!live||aiReadAdded;q('zs-hybrid-ai').disabled=aiBusy||opening||saving||reviewing;
  q('zs-review').hidden=paused||usesAI;q('zs-review').disabled=pauseRequested||aiBusy;
  q('zs-next').hidden=!(paused||(!usesAI&&!modeFast()&&live&&lockedLabel));q('zs-next').disabled=busy||aiBusy;
  q('zs-retry').hidden=!(live&&paused&&!aiReadAdded&&(pauseKind==='difficult'||pauseKind==='review'));q('zs-retry').disabled=busy||aiBusy||saving||reviewing||!!draftAction;
  q('zs-retry-photo').hidden=!(image&&!live&&!aiReadAdded&&(pauseKind==='difficult'||pauseKind==='review'));q('zs-retry-photo').disabled=busy||aiBusy||saving||reviewing||!!draftAction;q('zs-next').textContent=usesAI?'✨ Leer siguiente caja':'Escanear otra caja';
  q('zs-ai').hidden=aiReadAdded||(live&&!usesAI)||(usesAI&&live&&!paused);q('zs-ai').disabled=aiBusy||opening||(!image&&!aiFrame&&!(live&&!paused))||aiReadAdded;q('zs-ai').textContent=aiBusy?'Consultando IA…':usesAI&&aiFrame?'Releer con IA (otra consulta)':'✨ Leer con IA';
  q('zs-repeat').hidden=!(live&&modeFast()&&lockedLabel&&latestRow&&(usesAI?aiReadAdded&&!aiBusy:!paused||pauseKind==='added'));q('zs-repeat').disabled=aiBusy||saving||reviewing;
  q('zs-guide').dataset.paused=String(paused&&!aiReadAdded);q('zs-video-label').textContent=aiBusy?'IA leyendo…':busy?(worker?'Leyendo etiqueta…':'Preparando lector…'):aiReadAdded?(aiAutoArmed&&!paused?'✓ Sumada · cambia de etiqueta':pauseKind==='user'?'IA pausada · reanuda cuando quieras':'✓ Sumada · siguiente caja'):paused?(pauseKind==='difficult'?'Lectura difícil · usa IA':'Revisa esta caja'):usesAI?'Lista · encuadra y lee':lockedLabel?'✓ Leída · cambia de caja':'Encuadra una etiqueta';
 };
 function clearFields(){aiReadAdded=false;aiFrame=null;q('zs-ai-preview').hidden=true;q('zs-ai-preview').open=false;code.value=color.value=size.value='';raw.textContent='Sin lectura todavía';warning.textContent='Confirma clave, color completo y talla antes de sumar un par.';}
 function draw(){if(!image)return;const r=rotation%2,iw=r?image.height:image.width,ih=r?image.width:image.height,k=Math.min(1,960/Math.max(iw,ih));canvas.width=Math.round(iw*k);canvas.height=Math.round(ih*k);canvas.hidden=false;const c=canvas.getContext('2d');c.save();c.translate(canvas.width/2,canvas.height/2);c.rotate(rotation*Math.PI/2);c.drawImage(image,-image.width*k/2,-image.height*k/2,image.width*k,image.height*k);c.restore();if(selection){const {x,y,w,h}=selection;c.fillStyle='rgba(0,0,0,.45)';c.beginPath();c.rect(0,0,canvas.width,canvas.height);c.rect(x*canvas.width,y*canvas.height,w*canvas.width,h*canvas.height);c.fill('evenodd');c.strokeStyle='#12dba1';c.lineWidth=4;c.strokeRect(x*canvas.width,y*canvas.height,w*canvas.width,h*canvas.height);}}
 function point(e){const rect=canvas.getBoundingClientRect(); // object-fit is unnecessary at intrinsic size; compensate for letterbox on tall photos.
 const k=Math.min(rect.width/canvas.width,rect.height/canvas.height),w=canvas.width*k,h=canvas.height*k;
 return {x:Math.max(0,Math.min(1,(e.clientX-rect.left-(rect.width-w)/2)/w)),y:Math.max(0,Math.min(1,(e.clientY-rect.top-(rect.height-h)/2)/h))};}
 canvas.onpointerdown=e=>{if(!image||busy)return;drag=point(e);canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(!drag)return;const p=point(e);selection={x:Math.min(p.x,drag.x),y:Math.min(p.y,drag.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)};draw();};
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;if(selection&&(selection.w<.025||selection.h<.025))selection=null;draw();};
 q('zs-reset').onclick=()=>{selection=null;draw();};q('zs-rotate').onclick=()=>{rotation=(rotation+1)%4;selection=null;draw();};
 async function choose(file){if(!file||busy||aiBusy)return;if(file.size>20*1024*1024){say('La foto supera 20 MB. Toma una más pequeña.');return;}const token=++seq;try{const img=await imageFromFile(file);if(!active||token!==seq)return;image=img;rotation=0;selection=null;clearFields();q('zs-mode').value='label';draw();say('Selecciona solamente una etiqueta arrastrando el dedo; después toca Leer selección.');controls();}catch(e){say(e.message);}}
 for(const id of ['camera','gallery']){const input=q('zs-'+id+'-input');q('zs-'+id).onclick=()=>{if(!live)input.click();};input.onchange=()=>{const file=input.files?.[0];input.value='';if(!live)choose(file);};}
 function crop(){
  const r=rotation%2,iw=r?image.height:image.width,ih=r?image.width:image.height,a=selection||{x:0,y:0,w:1,h:1};
  // Retain detail from source rather than the downscaled preview.
  const sw=iw*a.w,sh=ih*a.h,k=Math.min(3,1600/Math.max(sw,sh));const out=document.createElement('canvas');out.width=Math.max(1,Math.round(sw*k));out.height=Math.max(1,Math.round(sh*k));const c=out.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height);c.translate(-a.x*iw*k,-a.y*ih*k);c.translate(iw*k/2,ih*k/2);c.rotate(rotation*Math.PI/2);c.drawImage(image,-image.width*k/2,-image.height*k/2,image.width*k,image.height*k);return out;
 }
 async function getWorker(token){if(worker)return worker;const T=await loadEngine();if(!active||token!==seq)throw Error('Lectura cancelada.');const w=await T.createWorker('eng',1,{workerPath:CDN+'tesseract.js@6.0.1/dist/worker.min.js',corePath:CDN+'tesseract.js-core@6.1.2',logger:m=>{if(active&&busy&&m.status==='recognizing text')say('Leyendo texto… '+Math.round(m.progress*100)+'%');}});if(!active||token!==seq){w.terminate();throw Error('Lectura cancelada.');}worker=w;return w;}
 // Camera scanning uses one asynchronous OCR job at a time. A detected label is
 // a suggestion, never an inventory transaction. After confirmation wait for a
 // deliberate next-box action even if the next physical box has an identical label.
 function stopLive(message='Cámara cerrada.'){
  disarmAiWatch();clearTimeout(liveTimer);liveTimer=null;++seq;opening=false;live=false;paused=false;pauseRequested=false;busy=false;aiController?.abort();aiController=null;aiBusy=false;aiFrame=null;q('zs-ai-preview').hidden=true;
  if(stream)dropCam(stream);stream=null;video.srcObject=null;
  if(worker){worker.terminate();worker=null;}lastReading=null;lastKey='';same=0;passes=0;
  if(active){lockedLabel='';skipSig='';emptyPasses=0;unclearPasses=0;fallbackUsed=false;pauseKind='';controls();say(message);}
 }
 function scheduleLive(ms=850){clearTimeout(liveTimer);if(active&&live&&!paused&&engine==='hybrid')liveTimer=setTimeout(liveTick,ms);}
 function liveFrame(maxSide=1400){
  const vw=video.videoWidth,vh=video.videoHeight,cw=video.clientWidth,ch=video.clientHeight;
  if(!vw||!vh||!cw||!ch)throw Error('Esperando imagen de cámara…');
  // Same central ROI as the guide, translated from object-fit:cover back to source pixels.
  const scale=Math.max(cw/vw,ch/vh),sw=cw*.88/scale,sh=ch*.56/scale,sx=(vw-sw)/2,sy=(vh-sh)/2;
  const k=Math.min(2,maxSide/Math.max(sw,sh));const out=document.createElement('canvas');out.width=Math.max(1,Math.round(sw*k));out.height=Math.max(1,Math.round(sh*k));
  out.getContext('2d').drawImage(video,sx,sy,sw,sh,0,0,out.width,out.height);return out;
 }
 // The live scene is sampled locally at 64×32. A new, stable scene arms one
 // cropped request. Never stream or retry a paid call automatically.
 function frameSignature(frame){
  try{const c=document.createElement('canvas');c.width=SAMPLE_W;c.height=SAMPLE_H;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(frame,0,0,SAMPLE_W,SAMPLE_H);return labelSignature(ctx.getImageData(0,0,SAMPLE_W,SAMPLE_H).data);}catch{return null;}
 }
 function disarmAiWatch(){clearTimeout(aiWatchTimer);aiWatchTimer=null;aiAutoArmed=false;aiLastSig=null;aiSample=null;aiStableCount=0;}
 function suspendAiWatch(){clearTimeout(aiWatchTimer);aiWatchTimer=null;aiSample=null;aiStableCount=0;}
 function scheduleAiWatch(ms=350){
  clearTimeout(aiWatchTimer);aiWatchTimer=null;
  if(active&&continuousAi()&&aiAutoArmed&&live&&!paused&&!aiBusy&&!saving&&!reviewing)aiWatchTimer=setTimeout(aiWatchTick,ms);
 }
 function aiWatchTick(){
  if(!active||!continuousAi()||!aiAutoArmed||!live||paused||aiBusy||saving||reviewing)return;
  if(!stream?.getTracks().some(t=>t.readyState==='live')){stopLive('La cámara se detuvo. Puedes abrirla de nuevo.');return;}
  if(unsavedCorrection()){paused=true;pauseKind='edit';suspendAiWatch();controls();return;}
  try{
   const sig=frameSignature(liveFrame(96));
   if(!sig?.usable||!aiLastSig?.usable){aiSample=null;aiStableCount=0;scheduleAiWatch();return;}
   if(!looksDifferent(aiLastSig,sig)){aiSample=null;aiStableCount=0;scheduleAiWatch();return;}
   aiStableCount=aiSample&&looksStable(aiSample,sig)?aiStableCount+1:1;aiSample=sig;
   if(aiStableCount>=3&&Date.now()-aiLastRequestAt>=1200){
    const frame=liveFrame(),freshSig=frameSignature(frame);
    // Verify the exact full-resolution capture still matches the stable local sample.
    if(freshSig?.usable&&looksStable(sig,freshSig)&&looksDifferent(aiLastSig,freshSig)){
     suspendAiWatch();recognizeWithAi({primary:true,automatic:true,frameOverride:frame});return;
    }
    aiStableCount=0;aiSample=null;
   }
   scheduleAiWatch();
  }catch{scheduleAiWatch();}
 }
 function showCandidate(reading){
  paused=true;aiReadAdded=false;pauseRequested=false;clearTimeout(liveTimer);liveTimer=null;aiFrame=reading?.frame||null;
  const p=reading?.parsed||{code:'',color:'',size:'',format:'Sin lectura clara',warnings:['Completa los datos manualmente.']};
  pauseKind=p.code&&p.color&&p.size?'review':'difficult';code.value=p.code;color.value=p.color;size.value=p.size;raw.textContent=reading?.text||'No se detectó texto';
  warning.textContent=p.format+'. '+p.warnings.join(' ');
  say(p.code&&p.color&&p.size?'Etiqueta detectada. Revisa los tres datos.':'Lectura difícil. Usa Leer con IA o completa los datos manualmente.');
  controls();if(p.code&&p.color&&p.size)beep(false);
 }
 // Re-read the same frame, never a later box. The printed numeral often lies
 // inside a circle that Tesseract ignores, so locate the oval and remove its rim.
 function cropFrame(frame,a,pad=0){
  const sx=a.x*frame.width,sy=a.y*frame.height,sw=a.w*frame.width,sh=a.h*frame.height,k=Math.min(3,1100/Math.max(sw,sh));
  const out=document.createElement('canvas');out.width=Math.max(1,Math.round(sw*k)+pad*2);out.height=Math.max(1,Math.round(sh*k)+pad*2);
  const c=out.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height);c.drawImage(frame,sx,sy,sw,sh,pad,pad,sw*k,sh*k);return out;
 }
 function sizeInterior(frame){
  try{
   const scaled=document.createElement('canvas'),k=Math.min(1,600/Math.max(frame.width,frame.height));scaled.width=Math.round(frame.width*k);scaled.height=Math.round(frame.height*k);
   const c=scaled.getContext('2d',{willReadFrequently:true});c.drawImage(frame,0,0,scaled.width,scaled.height);
   const bbox=findSizeOval(c.getImageData(0,0,scaled.width,scaled.height).data,scaled.width,scaled.height);
   if(!bbox)return null;
   return cropFrame(frame,{x:bbox.x+.09*bbox.w,y:bbox.y+.16*bbox.h,w:.82*bbox.w,h:.68*bbox.h},16);
  }catch{return null;}
 }
 async function readLabel(w,frame,psm){
  const settings={tessedit_pageseg_mode:psm,tessedit_char_whitelist:'',preserve_interword_spaces:'1'};
  await w.setParameters(settings);const {data}=await w.recognize(frame);let parsed=parseShoeLabel(data.text),extra='';
  // Only use the oval/left-label method on this known printed template, not
  // international size tables, labels with multiple boxes, or handwritten text.
  const printed=parsed.format==='Estilo impreso'&&/\bBASE\b/i.test(data.text)&&! /\b(?:MEX|USA|EURO)\b/i.test(data.text);
  if(printed){
   // Read the left-hand label independently even when OCR found all three fields.
   // The full-frame reading sometimes duplicates a printed digit (07 -> 077).
   const leftFrame=cropFrame(frame,{x:0,y:0,w:.65,h:1},8);
   await w.setParameters({...settings,tessedit_pageseg_mode:'6'});
   const {data:left}=await w.recognize(leftFrame);const l=parseShoeLabel(left.text);
   extra+='\nLectura izquierda: '+left.text;
   let third=null;
   if(l.format==='Estilo impreso'&&((parsed.code&&l.code&&parsed.code!==l.code)||(parsed.color&&l.color&&parsed.color!==l.color))){
    await w.setParameters({...settings,tessedit_pageseg_mode:'11'});
    const {data:check}=await w.recognize(leftFrame);third=parseShoeLabel(check.text);extra+='\nVerificación izquierda: '+check.text;
   }
   parsed=reconcilePrintedReadings(parsed,l,third);
   const interior=sizeInterior(frame);
   if(interior){
    await w.setParameters({...settings,tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789.'});
    let second=(await w.recognize(interior)).data,v=exactSize(second.text);
    if(!v){await w.setParameters({...settings,tessedit_pageseg_mode:'11',tessedit_char_whitelist:'0123456789.'});second=(await w.recognize(interior)).data;v=exactSize(second.text);}
    extra+='\nNúmero en círculo: '+second.text;
    if(v){if(parsed.size&&parsed.size!==v){parsed.size='';parsed.warnings.push('Las dos lecturas de talla no coinciden. Confirma el número del círculo.');}else parsed.size=v;}
   }
  }
  if(parsed.code&&parsed.color&&parsed.size)parsed.warnings=parsed.warnings.filter(t=>!t.startsWith('Completa o corrige los campos'));
  return {data:{...data,text:data.text+extra},parsed};
 }
 async function liveTick(){
  if(!active||!live||paused||busy||aiBusy||engine!=='hybrid')return;
  if(!stream?.getTracks().some(t=>t.readyState==='live')){stopLive('La cámara se detuvo. Puedes abrirla de nuevo.');return;}
  if(video.readyState<2||!video.videoWidth){scheduleLive(500);return;}
  lastReadEngine='local';busy=true;controls();const token=++seq;let timer,reading=null,err=null,frame=null;
  try{
   frame=liveFrame();say(worker?'Leyendo la etiqueta… Mantén la cámara quieta.':'Cargando lector local por primera vez…');
   const task=(async()=>{const w=await getWorker(token);return readLabel(w,frame,passes%2===0?'11':'6');})();
   const {data,parsed}=await Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('El lector local tardó demasiado. Puedes usar IA para esta caja.')),worker?18000:45000);})]);
   if(!active||token!==seq||!live)return;
   const p=parsed;reading={parsed:p,text:data.text,confidence:data.confidence,frame};
   const score=Number(!!p.code)+Number(!!p.color)+Number(!!p.size);
   if(!lastReading || score>=lastReading.score){lastReading={...reading,score};}
   const key=JSON.stringify([p.code,p.color,p.size]);same=key===lastKey?same+1:1;lastKey=key;passes++;
   const meaningful=score>0||(/\d/.test(data.text)&&/[A-Z]{2}/i.test(data.text));
   // Two local attempts on an unclear but text-bearing label. Blank frames
   // do not trigger paid reads, nor do we loop five times on the same stamp.
   if(meaningful)unclearPasses++;else {unclearPasses=0;lastReading=null;lastKey='';same=0;passes=0;}
   const difficult=async candidate=>{
    showCandidate(candidate);pauseKind='difficult';controls();
    if(q('zs-auto-fallback').checked&&!fallbackUsed&&candidate?.frame&&!pauseRequested){fallbackUsed=true;await recognizeWithAi({primary:true});}
    else say('No se pudo leer con claridad. Toca Leer con IA o corrige los campos.');
   };
   if(modeFast()&&!pauseRequested){
    const sig=score===3?labelKey(p):'';
    if(sig&&(sig===lockedLabel||sig===skipSig)){lastReading=null;lastKey='';same=0;passes=0;unclearPasses=0;say('Caja ya registrada. Cambia de etiqueta o toca Otra caja igual.');}
    else if(score===3&&same>=2&&Number(data.confidence)>=65&&!p.warnings.length){
     if(addRow(p,true)){lockedLabel=sig;skipSig='';fallbackUsed=false;lastReading=null;lastKey='';same=0;passes=0;unclearPasses=0;}
    }else if(meaningful&&unclearPasses>=2){
     await difficult(score===3?reading:lastReading||reading);
    }else say(meaningful?'Verificando lectura…':'Encuadra una sola etiqueta.');
   }else if(!pauseRequested&&score===3&&lockedLabel&&(labelKey(p)===lockedLabel||labelKey(p)===skipSig)){lastReading=null;lastKey='';same=0;passes=0;unclearPasses=0;say('Caja ya guardada. Cambia de etiqueta; si es otra igual toca Escanear otra caja.');}
   else if(pauseRequested||score===3){showCandidate(pauseRequested?lastReading:reading);}
   else if(meaningful&&unclearPasses>=2){await difficult(lastReading||reading);}
   else say('Buscando clave, color y talla…');
  }catch(e){if(active&&token===seq&&live){err=e;++seq;worker?.terminate();worker=null;busy=false;showCandidate(frame?{frame,parsed:{code:'',color:'',size:'',warnings:['El lector local tardó demasiado.'],format:'Lectura difícil'},text:''}:null);pauseKind='difficult';controls();say(e.message||'No se pudo leer. Usa IA o revisa manualmente.');}}
  finally{clearTimeout(timer);if(active&&token===seq){busy=false;controls();if(live&&!paused&&!err)scheduleLive();}}
 }
 async function startLive(){
  if(!active||live||opening||busy||aiBusy||saving||reviewing||draftAction)return;
  if(!navigator.mediaDevices?.getUserMedia){say('Este navegador no permite cámara en vivo. Abre ZoCo en Chrome o usa foto/galería.');return;}
  unlockSound();opening=true;unclearPasses=0;fallbackUsed=false;pauseKind='';skipSig='';clearFields();image=null;canvas.hidden=true;selection=null;q('zs-photo-fallback').open=false;controls();say('Permite el acceso a la cámara trasera.');
  const token=++seq;
  try{
   const candidate=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
   if(!active||token!==seq){dropCam(candidate);return;}
   stream=registerCam(candidate);live=true;paused=false;opening=false;video.srcObject=stream;controls();
   await video.play();if(!active||token!==seq||!live)return;
   say(engine==='ai'?'Cámara abierta. Encuadra la etiqueta y toca Leer caja con IA.':'Cámara abierta. Coloca una sola etiqueta dentro del recuadro.');scheduleLive(300);
  }catch(e){if(active&&token===seq)stopLive(e?.name==='NotAllowedError'?'Permiso de cámara denegado. Actívalo en el navegador y vuelve a intentar.':'No pude abrir la cámara. Intenta nuevamente o usa la galería.');}
 }
 function nextLive(){if(!live||busy||aiBusy)return;if(unsavedCorrection()){say('Guarda o cancela la corrección antes de escanear otra caja.');return;}unlockSound();disarmAiWatch();lockedLabel='';skipSig='';emptyPasses=0;unclearPasses=0;fallbackUsed=false;pauseKind='';clearFields();paused=false;pauseRequested=false;lastReading=null;lastKey='';same=0;passes=0;controls();say('Apunta a la siguiente caja dentro del recuadro.');if(engine==='ai')recognizeWithAi({primary:true});else scheduleLive(400);}
 q('zs-live-start').onclick=startLive;
 q('zs-ai-now').onclick=()=>recognizeWithAi({primary:true});
 q('zs-ai-pause').onclick=()=>{if(!aiAutoArmed||aiBusy||!live)return;if(paused){if(unsavedCorrection()){say('Guarda o cancela la corrección antes de reanudar.');return;}paused=false;pauseKind='added';say('IA continua activa. Encuadra otra etiqueta.');controls();scheduleAiWatch();}else{suspendAiWatch();paused=true;pauseKind='user';say('Pausada. Toca Reanudar IA cuando estés listo.');controls();}};
 q('zs-hybrid-ai').onclick=()=>{fallbackUsed=true;recognizeWithAi({primary:true});};
 q('zs-repeat').onclick=()=>{if(!modeFast()||!lockedLabel||!latestRow||!rows.includes(latestRow)||aiBusy||(engine==='hybrid'&&paused&&pauseKind!=='added')||Date.now()-lastRepeatTime<650)return;if(unsavedCorrection()){say('Guarda o cancela la corrección antes de sumar otra caja.');return;}lastRepeatTime=Date.now();unlockSound();addRow(latestRow,true);};
 q('zs-stop').onclick=()=>stopLive();
 q('zs-next').onclick=nextLive;
 q('zs-review').onclick=()=>{if(!live||paused)return;if(busy){pauseRequested=true;controls();say('Terminando lectura para revisar…');}else showCandidate(lastReading);};
 const onHidden=()=>{if(document.visibilityState==='hidden'&&(live||opening))stopLive('Cámara cerrada al salir de la pantalla.');};
 document.addEventListener('visibilitychange',onHidden);
 async function recognize(){
  if(!image||busy||aiBusy||live||draftAction)return;lastReadEngine='local';const token=++seq;busy=true;controls();say('Preparando lector local…');let timer;
  const task=async()=>{const w=await getWorker(token),mode=q('zs-mode').value;if(mode==='label')return {...await readLabel(w,crop(),'11'),mode};await w.setParameters({tessedit_pageseg_mode:mode==='label'?'11':'7',tessedit_char_whitelist:mode==='size'||mode==='short'?'0123456789.':mode==='code'?'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-':'',preserve_interword_spaces:'1'});const {data}=await w.recognize(crop());return {data,mode};};
  try{const {data,mode,parsed}=await Promise.race([task(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('La lectura tardó demasiado. Recorta una etiqueta más pequeña o escribe los datos.')),110000);})]);if(!active||token!==seq)return;raw.textContent=data.text||'No se detectó texto';
   if(mode==='label'){const p=parsed||parseShoeLabel(data.text);pauseKind=p.code&&p.color&&p.size?'review':'difficult';code.value=p.code;color.value=p.color;size.value=p.size;warning.textContent=p.format+'. '+p.warnings.join(' ');}
   else{const t=normalize(data.text).replace(/\n/g,' ').trim();if(mode==='size'){const v=exactSize(t);if(v)size.value=v;else warning.textContent='No se reconoció la talla. Escríbela o recorta otra vez.';}
    else if(mode==='short'){if(/^\d$/.test(t))size.value=String(20+Number(t));else warning.textContent='No se reconoció una talla abreviada.';}
    else if(mode==='code'){if(/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(t))code.value=t;else warning.textContent='La clave necesita revisión.';}
    else if(mode==='color'){if(/^[A-Z][A-Z -]{1,63}$/.test(t))color.value=t;else warning.textContent='El color necesita revisión.';}}
   say('Lectura terminada. Revisa los campos antes de contar la caja. '+(data.confidence<70?'La lectura es poco clara; corrige los datos.':''));
  }catch(e){if(active&&token===seq){++seq;worker?.terminate();worker=null;busy=false;pauseKind='difficult';say(e.message||'No pude leer la etiqueta. Escribe los datos manualmente.');controls();}}finally{clearTimeout(timer);if(active&&token===seq){busy=false;controls();}}
 }
 // Each IA read is explicitly armed by a tap. Only the single cropped ROI
 // is sent; normal mode reviews, fast mode adds a complete result to the draft.
 async function recognizeWithAi({primary=false,automatic=false,frameOverride=null}={}){
  if(!active||aiBusy||opening||saving||reviewing||draftAction||!appState.superadmin)return;
  if(automatic&&(!continuousAi()||!aiAutoArmed||!live||paused))return;
  const continuing=primary&&continuousAi()&&live,previousKey=lockedLabel,previousSkip=skipSig;
  if(aiReadAdded&&!continuing)return;
  if(unsavedCorrection()){say('Guarda o cancela la corrección antes de leer otra caja.');return;}
  let frame;try{frame=frameOverride||(paused&&aiFrame?aiFrame:live?liveFrame():image?crop():null);}catch(e){say('Mantén la etiqueta en el recuadro y espera a que la cámara esté lista.');return;}
  if(!frame){say('Primero encuadra una etiqueta o elige una foto.');return;}
  const sig=continuing?frameSignature(frame):null;
  if(automatic&&(!sig?.usable||!looksDifferent(aiLastSig,sig))){scheduleAiWatch();return;}
  suspendAiWatch();
  if(continuing){aiAutoArmed=!!sig?.usable;aiLastSig=sig;aiLastRequestAt=Date.now();}
  else disarmAiWatch();
  if(aiReadAdded)clearFields();
  clearTimeout(liveTimer);liveTimer=null;const token=++seq;
  worker?.terminate();worker=null;busy=false;pauseRequested=false;if(live)paused=true;aiFrame=frame;
  const tenant=appState.currentCompany||'default',settings={...appState.settings},autoAdd=primary&&modeFast();
  lastReadEngine='ai';aiBusy=true;const controller=new AbortController();aiController=controller;controls();
  say('Verificando tu conexión de IA…');const timeout=setTimeout(()=>controller.abort(),45000);
  try{
   const thumb=q('zs-ai-crop'),scale=Math.min(1,500/Math.max(frame.width,frame.height));thumb.width=Math.max(1,Math.round(frame.width*scale));thumb.height=Math.max(1,Math.round(frame.height*scale));thumb.getContext('2d').drawImage(frame,0,0,thumb.width,thumb.height);q('zs-ai-preview').hidden=false;q('zs-ai-preview').open=false;
   const p=await readShoeWithAi({frame,settings,company:tenant,signal:controller.signal,isCurrent:()=>active&&token===seq&&appState.superadmin&&(appState.currentCompany||'default')===tenant,onProvider:name=>{aiAttempts++;controls();say('Consultando la etiqueta con '+name+'…');}});
   if(!active||token!==seq)return;
   code.value=p.code;color.value=p.color;size.value=p.size;warning.textContent='Sugerencia de '+p.provider+'. '+p.warnings.join(' ')+' Revisa los datos antes de sumar un par.';
   raw.textContent='Lectura IA: '+JSON.stringify({code:p.code||null,color:p.color||null,size:p.size||null},null,2);
   const readKey=p.code&&p.color&&p.size?labelKey(p):'';
   if(autoAdd&&(engine==='hybrid'||automatic||continuing)&&readKey&&(readKey===previousKey||readKey===previousSkip)&&latestRow&&rows.includes(latestRow)){
    aiReadAdded=true;pauseKind='added';fallbackUsed=true;lastFields();
    // Avoid repeatedly charging for a similar scene. The operator can confirm
    // an identical physical box or explicitly start the next reading.
    if(engine==='ai')disarmAiWatch();
    warning.textContent='Esta etiqueta ya está sumada. No se agregó otro par.';say('✓ Ya estaba registrada. Si es otra caja física igual toca Otra caja igual +1, o escanea otra.');
   }else if(autoAdd&&p.code&&p.color&&p.size&&!p.warnings.length&&addRow(p,true)){
    aiReadAdded=true;pauseKind='added';lockedLabel=labelKey(p);skipSig='';fallbackUsed=true;warning.textContent='✓ Caja sumada al lote. Puedes corregirla aquí mismo.';
    if(continuing&&aiAutoArmed&&aiLastSig?.usable&&live){paused=false;say('✓ Sumada con IA. Cambia a otra etiqueta; lectura continua activa.');}
    else say(engine==='ai'?'✓ Sumada con IA. Encuadra otra caja y toca Leer siguiente caja.':'✓ Sumada con IA. Cambia de caja y toca Escanear otra caja para evitar otra consulta de la misma etiqueta.');
   }else {disarmAiWatch();pauseKind=p.code&&p.color&&p.size?'review':'difficult';if(p.code&&p.color&&p.size)beep(false);say('Lectura con IA terminada. Confirma los datos; aún no se agregó ningún par.');}
  }catch(e){if(active&&token===seq){disarmAiWatch();pauseKind='difficult';say(controller.signal.aborted?'Lectura interrumpida. No se reintenta automáticamente. Revisa los datos antes de solicitar otra lectura.':e.message||'No pude leer con IA. Puedes corregir los campos manualmente.');}}
  finally{clearTimeout(timeout);if(active&&token===seq){aiBusy=false;aiController=null;controls();scheduleAiWatch();}}
 }
 function retryRead(){
  if(!active||busy||aiBusy||opening||saving||reviewing||draftAction||aiReadAdded)return;
  if(live&&!paused)return;
  if(!live&&!image)return;
  unlockSound();const retryAi=engine==='ai'||lastReadEngine==='ai';const savedLock=lockedLabel;
  disarmAiWatch();clearFields();lockedLabel=savedLock;pauseKind='';lastReading=null;lastKey='';same=0;passes=0;unclearPasses=0;emptyPasses=0;fallbackUsed=retryAi;
  if(retryAi){
   try{const frame=live?liveFrame():crop();recognizeWithAi({primary:true,frameOverride:frame});}
   catch{pauseKind='difficult';controls();say('Mantén la caja en el recuadro y reintenta.');}
  }else if(live){paused=false;pauseRequested=false;controls();say('Reintentando lectura de esta caja…');scheduleLive(200);}
  else recognize();
 }
 q('zs-retry').onclick=retryRead;q('zs-retry-photo').onclick=retryRead;
 q('zs-ai').onclick=()=>recognizeWithAi({primary:engine==='ai'});
 q('zs-config-ai').onclick=()=>{if(aiBusy){say('Espera a que termine la consulta.');return;}persist();location.hash='#/ia-conectar';};
 q('zs-run').onclick=()=>engine==='ai'?recognizeWithAi({primary:true}):recognize();
 function node(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
 function button(label,fn){const b=node('button',label,'btn ghost');b.type='button';b.onclick=fn;return b;}
 function formInput(parent,label,value,onchange,extra={}){const l=node('label',label,'zs-field'),input=node('input');input.value=value??'';Object.assign(input,extra);input.onfocus=()=>{if(live)stopLive('Cámara cerrada para editar el lote.');};input.oninput=()=>{onchange(input.value);invalidateReview();persist();};l.append(input);parent.append(l);return input;}
 function photoChoose(key,camera){if(!key||saving)return;photoTarget={key,batchId};stopLive('Cámara pausada para fotografiar el zapato.');q(camera?'zs-product-camera':'zs-product-gallery').click();}
 q('zs-new-camera').onclick=()=>photoChoose(noticeTarget,true);q('zs-new-gallery').onclick=()=>photoChoose(noticeTarget,false);q('zs-new-skip').onclick=()=>{q('zs-new-photo').hidden=true;q('zs-new-camera').hidden=true;};
 for(const id of ['zs-product-camera','zs-product-gallery'])q(id).onchange=async e=>{const file=e.target.files?.[0],target=photoTarget,key=target?.key;e.target.value='';if(!file||!key)return;try{if(file.size>20*1024*1024)throw Error('La foto supera 20 MB.');const img=await imageFromFile(file),out=document.createElement('canvas'),k=Math.min(1,640/Math.max(img.width,img.height));out.width=Math.round(img.width*k);out.height=Math.round(img.height*k);out.getContext('2d').drawImage(img,0,0,out.width,out.height);let data=out.toDataURL('image/jpeg',.65);if(data.length>120000){out.width=Math.round(out.width*.67);out.height=Math.round(out.height*.67);out.getContext('2d').drawImage(img,0,0,out.width,out.height);data=out.toDataURL('image/jpeg',.55);}if(data.length>160000)throw Error('La foto es demasiado grande; usa otra.');if(!active||target.batchId!==batchId||saving||draftAction)return;const r=rows.find(x=>modelKey(x.code,x.color)===key);if(!r)return;const m=ensureMeta(key,r),old=m.image;m.image=data;if(!persist()){if(old===undefined)delete m.image;else m.image=old;say('No se pudo guardar la foto en el borrador. Libera espacio e inténtalo de nuevo.');return;}invalidateReview();paint();q('zs-new-photo').hidden=true;q('zs-new-camera').hidden=true;say('Foto del modelo/color guardada en el borrador.');}catch(err){say(err.message||'No pude preparar la foto.');}};
 const validMoney=(v,min)=>v!=null&&String(v).trim()!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=9999999;
 function issuesFor(item){
  const f=matchShoeModel(appState,item.code,item.color),m=meta[modelKey(item.code,item.color)]||{},issues=[];
  const push=(field,label)=>issues.push({field,label});
  if(f.exact.length>1){push('duplicate','Hay varios productos con esta clave y color. Resuelve el duplicado en Productos');return issues;}
  const exact=f.exact[0],sec=sections().find(s=>s.id===(exact?exact.product.section:m.section));
  if(!exact){
   if(!m.name?.trim())push('name','Nombre del producto');
   if(!sec)push('section','Sección');
   if(!validMoney(m.price,0.01))push('price','Precio de venta (mayor a $0)');
   if(!validMoney(m.cost,0))push('cost','Costo de compra (desde $0)');
   if((f.same.length||f.aliases.length)&&!m.confirmNew)push('confirmNew','Confirmar que es un modelo/color distinto');
  }
  if(sec&&!sec.sizes.includes(item.size))push('size','La talla MX '+item.size+' no corresponde a '+sec.label);
  if(exact&&!sec)push('duplicate','La sección del producto existente no es válida. Corrígela en Productos');
  return issues;
 }
 function pendingRows(){return groupScans(rows).map(item=>({item,issues:issuesFor(item)})).filter(x=>x.issues.length);}
 function refreshMissingSummary(){
  const notice=q('zs-missing-summary'),pending=validationAttempted?pendingRows():[];
  notice.hidden=!pending.length;
  if(pending.length){const {item,issues}=pending[0];notice.textContent='No puedes guardar todavía. '+item.code+' · '+item.color+': '+issues.map(x=>x.label).join('; ')+'. Corrige los campos marcados. Tu lote sigue guardado.';}
  else notice.textContent='';
 }
 function paint(){
  if(latestRow&&!rows.includes(latestRow)){latestRow=null;lockedLabel='';if(aiReadAdded)clearFields();q('zs-hit').hidden=true;controls();}
  if(noticeTarget&&!rows.some(r=>modelKey(r.code,r.color)===noticeTarget)){q('zs-new-photo').hidden=true;q('zs-new-camera').hidden=true;noticeTarget=null;}
  const grouped=groupScans(rows);q('zs-count').textContent=rows.length+' '+(rows.length===1?'par':'pares');const list=q('zs-list');list.replaceChildren();
  if(!rows.length)list.append(node('small','Aún no hay cajas en el lote.','zs-detail'));
  for(const item of grouped){
   const k=labelKey(item),key=modelKey(item.code,item.color),m=ensureMeta(key,item),found=matchShoeModel(appState,item.code,item.color),exact=found.exact.length===1?found.exact[0]:null;
   const isOpen=editKey===k,isLatest=latestRow&&labelKey(latestRow)===k,card=node('div',null,'zs-compact'+(isOpen?' is-open':'')+(isLatest?' is-latest':''));
   const summary=node('button',null,'zs-summary');summary.type='button';summary.setAttribute('aria-expanded',String(isOpen));summary.setAttribute('aria-label',(isOpen?'Cerrar edición de ':'Editar ')+item.code+' '+item.color+' talla '+item.size);
   summary.append(node('strong',item.code+' · '+item.color+' · MX '+item.size),node('span',item.quantity+' '+(item.quantity===1?'par':'pares'),'zs-qty'),node('span',isOpen?'⌃':'⌄','zs-chevron'));
   summary.onclick=()=>{if(saving||reviewing||draftAction)return;if(isOpen){editKey='';detailKey='';}else{if(live)stopLive('Cámara cerrada para editar el lote.');editKey=k;detailKey='';}paint();};
   card.append(summary);list.append(card);
   if(!isOpen)continue;
   const box=node('div',null,'zs-expand'),fields=node('div',null,'zs-fields'),validationFields={},values={code:item.code,color:item.color,size:item.size,quantity:String(item.quantity)};
   for(const [f,label] of [['code','Clave'],['color','Color'],['size','Talla MX']])validationFields[f]=formInput(fields,label,values[f],v=>values[f]=v);box.append(fields);
   formInput(box,'Pares',values.quantity,v=>values.quantity=v,{type:'number',min:'1',max:'3000',step:'1'});
   if(exact){const v=exact.variantColor?item.size+'|'+exact.variantColor:item.size;box.append(node('small','Existencia actual: '+Number(exact.product.branchStock?.[branchId]?.[v]||0)+' pares en inventario.','zs-subtle'));}
   const mini=(label,fn,action=false)=>{const b=node('button',label,'zs-mini'+(action?' action':''));b.type='button';b.onclick=fn;return b;};
   const actions=node('div',null,'zs-actions');actions.append(mini('Guardar cambios',()=>{const n=Number(values.quantity),v=validRow(values);if(!v||!Number.isSafeInteger(n)||n<1||rows.length-item.quantity+n>3000){q('zs-save-status').textContent='Corrige clave, color, talla y cantidad.';return;}
    const first=rows.findIndex(x=>labelKey(x)===k);for(let i=rows.length-1;i>=0;i--)if(labelKey(rows[i])===k)rows.splice(i,1);rows.splice(first,0,...Array.from({length:n},()=>({...v})));editKey='';detailKey='';invalidateReview();paint();q('zs-save-status').textContent='✓ Renglón actualizado.';},true),
    mini('Quitar',()=>{for(let i=rows.length-1;i>=0;i--)if(labelKey(rows[i])===k)rows.splice(i,1);editKey='';detailKey='';invalidateReview();paint();}),
    mini('Cerrar',()=>{editKey='';detailKey='';paint();}));box.append(actions);
   // Product metadata is separate from the compact label rows; shared across sizes.
   const details=node('details',null,'zs-product-details'),sum=node('summary',exact?'Datos del producto':'Datos del producto nuevo');details.append(sum);details.open=detailKey===key;details.ontoggle=()=>{detailKey=details.open?key:'';};
   const info=node('div',null,'zs-expand');info.style.padding='9px 0 0';info.style.borderTop='0';
   const inlineIssue=node('div',null,'zs-missing');inlineIssue.setAttribute('role','alert');inlineIssue.hidden=true;info.append(inlineIssue);
   const msg=found.exact.length>1?'Hay más de un registro exacto. Resuelve el duplicado en Productos.':exact?'Ya registrado: '+exact.product.name:'Nombre, sección, precio y costo son obligatorios para crear el producto. Solo una vez por modelo y color.';
   info.append(node('small',msg,'zs-detail'));
   if(found.aliases.length&&!exact)info.append(node('small','Clave similar con ceros diferentes. No se combinará automáticamente.','zs-detail'));
   const photo=m.image||(exact?.variantColor?exact.product.colorImages?.[exact.variantColor]:exact?.product.image);
   const photos=node('div',null,'zs-actions');if(photo&&/^(data:image\/(?:jpeg|png|webp);base64,|https:\/\/)/i.test(photo)){const img=node('img',null,'zs-modelphoto');img.src=photo;img.alt='Foto del modelo y color';photos.append(img);}
   const chooseRowPhoto=camera=>{
    if(values.code!==item.code||values.color!==item.color||values.size!==item.size||values.quantity!==String(item.quantity)){
     q('zs-save-status').textContent='Primero guarda los cambios del renglón; después agrega la foto.';q('zs-save-status').scrollIntoView?.({block:'center'});return;
    }
    photoChoose(key,camera);
   };
   photos.append(mini(photo?'📷 Cambiar foto':'📷 Foto del zapato',()=>chooseRowPhoto(true),true),mini('Galería',()=>chooseRowPhoto(false)));
   if(m.image)photos.append(mini('Quitar foto nueva',()=>{delete m.image;invalidateReview();paint();}));
   const photoBlock=node('div',null,'zs-product-details');photoBlock.append(photos,node('small','Una foto para todas las tallas de este modelo y color.','zs-subtle'));box.append(photoBlock);
   if(exact){const sec=sections().find(s=>s.id===exact.product.section);if(sec)box.append(node('small','Sección: '+sec.label,'zs-subtle'));}
   else if(m.section){const sec=sections().find(s=>s.id===m.section);if(sec)box.append(node('small','Sección: '+sec.label,'zs-subtle'));}

   if(!exact&&found.exact.length===0&&inventory.receive){
    const productFields=node('div',null,'zs-edit');validationFields.name=formInput(productFields,'Nombre',m.name,v=>{m.name=v;refreshRowIssues();},{maxLength:120});formInput(productFields,'Marca (opcional)',m.brand,v=>m.brand=v,{maxLength:80});
    const section=node('label','Sección','zs-field'),sel=node('select',null,'zs-select');const opt=node('option','Elegir sección');opt.value='';sel.append(opt);
    for(const sec of inventory.sections?.()||[]){const o=node('option',sec.label);o.value=sec.id;if(sec.id===m.section)o.setAttribute('selected','');sel.append(o);}sel.onchange=()=>{m.section=sel.value;m.sectionFromDefault=false;invalidateReview();persist();refreshRowIssues();};validationFields.section=sel;section.append(sel);productFields.append(section);
    const priceCopy=node('div',null,'zs-price-copy'),priceHint=node('small'),priceBtn=mini('Aplicar precio a todo el modelo',()=>{
      if(!validMoney(m.price,0.01)||saving||reviewing||draftAction)return;
      const targets=priceTargets();if(!targets.length)return;
      for(const r of targets)ensureMeta(modelKey(r.code,r.color),r).price=m.price;
      invalidateReview();if(!persist()){q('zs-save-status').textContent='No se pudo guardar el borrador local. Conserva el lote y vuelve a intentar.';return;}
      refreshRowIssues();updatePriceCopy();q('zs-save-status').textContent='✓ Precio de $'+Number(m.price).toFixed(2)+' aplicado a '+targets.length+' color(es) nuevos del modelo '+item.code+'.';
    },true);
    function priceTargets(){const list=new Map();for(const r of groupScans(rows)){const k2=modelKey(r.code,r.color);if(r.code===item.code&&k2!==key&&!matchShoeModel(appState,r.code,r.color).exact.length)list.set(k2,r);}return [...list.values()];}
    function updatePriceCopy(){const targets=priceTargets(),needed=targets.filter(r=>Number(meta[modelKey(r.code,r.color)]?.price)!==Number(m.price));priceCopy.hidden=!validMoney(m.price,0.01)||!targets.length||!needed.length;priceHint.textContent='¿Todos los colores nuevos del modelo '+item.code+' llevan el mismo precio? Se aplica también a los precios ya escritos en esos colores; no modifica productos existentes.';priceBtn.textContent='Aplicar $'+Number(m.price||0).toFixed(2)+' a '+targets.length+' color(es)';}
    validationFields.price=formInput(productFields,'Precio venta MXN',m.price,v=>{m.price=v;refreshRowIssues();updatePriceCopy();},{type:'number',min:'0.01',step:'0.01'});
    validationFields.cost=formInput(productFields,'Costo MXN',m.cost,v=>{m.cost=v;refreshRowIssues();},{type:'number',min:'0',step:'0.01'});info.append(productFields);priceCopy.append(priceHint,priceBtn);info.append(priceCopy);updatePriceCopy();
    if(found.same.length||found.aliases.length){const l=node('label','', 'zs-check'),ch=node('input');ch.type='checkbox';ch.checked=!!m.confirmNew;ch.onchange=()=>{m.confirmNew=ch.checked;invalidateReview();persist();refreshRowIssues();};validationFields.confirmNew=ch;l.append(ch,node('span','Confirmo que es un modelo/color distinto.'));info.append(l);}
   }
   function refreshRowIssues(){
    const issues=validationAttempted?issuesFor(item):[];
    inlineIssue.hidden=!issues.length;inlineIssue.textContent=issues.length?'Falta corregir: '+issues.map(x=>x.label).join('; ')+'.':'';
    for(const [f,el] of Object.entries(validationFields)){if(issues.some(x=>x.field===f))el.setAttribute('aria-invalid','true');else el.removeAttribute('aria-invalid');}
    refreshMissingSummary();
   }
   details.append(info);box.append(details);card.append(box);refreshRowIssues();
  }
  q('zs-undo').disabled=q('zs-export').disabled=!rows.length||!!draftAction||saving;
  q('zs-clear-all').disabled=!rows.length||!!draftAction||saving||reviewing;
  q('zs-restore-all').disabled=!backup||!validDraft(backup)||!backup.rows.length||!!draftAction||saving||reviewing;
  q('zs-import').disabled=!!draftAction||saving||reviewing;branchInput.disabled=sectionInput.disabled=!!draftAction||saving||reviewing;
  q('zs-save').disabled=!rows.length||!inventory.receive||!inventory.canSave?.()||saving||!!draftAction;
  refreshMissingSummary();persist();
 }
 function validRow(r){const c=normalize(r.code),co=normalize(r.color),s=normalize(r.size);return /^[A-Z0-9][A-Z0-9-]{0,31}$/.test(c)&&/[A-Z]/.test(co)&&co.length<=64&&validSize(s)?{code:c,color:co,size:String(Number(s))}:null;}
 function addRow(r,auto=false){const v=validRow(r);if(!v||rows.length>=3000){warning.textContent='Revisa clave, color, talla y límite de 3,000 pares por lote.';return false;}
  invalidateReview();rows.push(v);latestRow=v;paint();hit(v);beep(true);say('✓ Sumado al lote: '+v.code+' · '+v.color+' · MX '+v.size+'. '+rows.length+' pares por guardar.');return true;}
 function resumeAiAfterEdit(){
  if(live&&continuousAi()&&aiAutoArmed&&aiLastSig?.usable){paused=false;pauseKind='added';controls();say('✓ Corrección guardada. Cambia a otra etiqueta.');scheduleAiWatch(700);}
 }
 function resumeHybridAfterEdit(){
  if(!(live&&engine==='hybrid'&&modeFast()))return;
  paused=false;pauseKind='';pauseRequested=false;fallbackUsed=true;unclearPasses=0;emptyPasses=0;lastReading=null;lastKey='';same=0;passes=0;clearFields();controls();say('✓ Corrección guardada. Cambia de etiqueta; el lector sigue activo.');scheduleLive(700);
 }
 function lastFields(){if(!latestRow||!rows.includes(latestRow))return;code.value=latestRow.code;color.value=latestRow.color;size.value=latestRow.size;}
 function unsavedCorrection(){return !!(aiReadAdded&&latestRow&&rows.includes(latestRow)&&(normalize(code.value)!==latestRow.code||normalize(color.value)!==latestRow.color||String(size.value).trim()!==latestRow.size));}
 q('zs-edit-last').onclick=()=>{
  if(!latestRow||!rows.includes(latestRow)||aiBusy||opening||saving||reviewing)return;
  clearTimeout(liveTimer);liveTimer=null;++seq;worker?.terminate();worker=null;busy=false;pauseRequested=false;if(live)paused=true;pauseKind='edit';aiReadAdded=true;lastFields();warning.textContent='Edita la última caja. Guardar la corrección no suma otro par.';controls();code.focus?.();
 };
 q('zs-cancel-correction').onclick=()=>{lastFields();say('Se conservaron los datos registrados en el lote.');controls();resumeAiAfterEdit();};
 for(const f of [code,color,size]){
  f.onfocus=()=>{if(live&&aiAutoArmed&&aiReadAdded){suspendAiWatch();paused=true;pauseKind='edit';controls();say('Editando última caja. Guarda la corrección para continuar.');}};
  f.oninput=()=>{q('zs-cancel-correction').hidden=!unsavedCorrection();};
 }
 function advanceAfterManualSave(){
  if(!draftPersisted){say('Los datos siguen en el lote, pero no se pudo guardar el borrador en este dispositivo. Descarga el CSV antes de seguir.');return;}
  // Never blindly send a paid request while the user still points at the
  // just-confirmed box. Use the same local motion latch as continuous IA.
  if(!live){clearFields();controls();say('✓ Guardado en el lote. Captura la siguiente caja.');return;}
  if(engine==='ai'){
   const sig=continuousAi()?(()=>{try{return frameSignature(liveFrame());}catch{return null;}})():null;
   suspendAiWatch();
   if(continuousAi()&&sig?.usable){aiLastSig=sig;aiAutoArmed=true;aiLastRequestAt=Date.now();paused=false;pauseKind='added';controls();say('✓ Guardado. Cambia de etiqueta; IA continua lista.');scheduleAiWatch(500);}
   else{disarmAiWatch();clearFields();paused=false;pauseKind='';controls();say('✓ Guardado. Encuadra la siguiente caja y toca Leer.');}
  }else{
   clearFields();paused=false;pauseKind='';pauseRequested=false;fallbackUsed=true;lastReading=null;lastKey='';same=0;passes=0;unclearPasses=0;controls();say('✓ Guardado. Cambia a la siguiente etiqueta.');scheduleLive(500);
  }
 }
 q('zs-manual').onclick=()=>{
  if(!active||opening||saving||reviewing||draftAction)return;
  suspendAiWatch();clearTimeout(liveTimer);liveTimer=null;++seq;
  worker?.terminate();worker=null;aiController?.abort();aiController=null;busy=false;aiBusy=false;pauseRequested=false;disarmAiWatch();
  if(live)paused=true;
  pauseKind='manual';
  if(aiReadAdded&&latestRow&&rows.includes(latestRow))lastFields();
  else{aiReadAdded=false;aiFrame=null;}
  controls();warning.textContent=aiReadAdded?'Corrige este par ya registrado; no se sumará otro.':'Escribe clave, color y talla. Después toca Guardar y siguiente.';say('Captura manual. La cámara no sustituirá los datos mientras escribes.');code.focus?.();
 };
 function saveCurrent(advance=false){
  if(busy||aiBusy||opening||saving||reviewing||draftAction||(live&&!paused&&!aiReadAdded))return;unlockSound();
  const v=validRow({code:code.value,color:color.value,size:size.value});
  if(!v){warning.textContent='Revisa clave, color y talla mexicana.';return;}
  if(aiReadAdded){
   const i=rows.indexOf(latestRow);if(i<0){clearFields();controls();say('La última caja ya no está en el lote.');return;}
   skipSig=labelKey(latestRow);rows[i]=v;latestRow=v;lockedLabel=labelKey(v);invalidateReview();lastFields();paint();hit(v);beep(true);say('✓ Corrección guardada. El lote sigue con '+rows.length+' pares.');warning.textContent='Caja corregida sin sumar otro par.';controls();
   if(advance){advanceAfterManualSave();return;}
   if(pauseKind!=='added')resumeHybridAfterEdit();resumeAiAfterEdit();return;
  }
  if(!addRow(v))return;image=null;selection=null;canvas.hidden=true;aiReadAdded=true;lastFields();lockedLabel=labelKey(v);
  if(live){paused=true;lastReading=null;lastKey='';same=0;passes=0;}warning.textContent='Caja sumada al lote. Puedes corregirla aquí mismo.';controls();
  if(advance){advanceAfterManualSave();return;}
  if(live&&modeFast()&&engine==='hybrid'&&!fallbackUsed)resumeHybridAfterEdit();
 }
 q('zs-add').onclick=()=>saveCurrent(false);q('zs-save-next').onclick=()=>saveCurrent(true);
 q('zs-undo').onclick=()=>{if(draftAction||saving||reviewing)return;if(live)stopLive('Cámara cerrada para corregir el lote.');rows.pop();invalidateReview();paint();};
 branchInput.onchange=()=>{branchId=branchInput.value;invalidateReview();paint();};
 q('zs-save').onclick=()=>{if(!rows.length||saving||draftAction||!inventory.canSave?.())return;if(unsavedCorrection()){say('Guarda o cancela la corrección de la última caja.');q('zs-confirm').scrollIntoView?.({block:'center'});return;}stopLive('Cámara cerrada para revisar el lote.');validationAttempted=true;const pending=pendingRows()[0];
  if(pending){const {item,issues}=pending;editKey=labelKey(item);detailKey=modelKey(item.code,item.color);paint();q('zs-save-status').textContent='No se puede guardar '+item.code+' · '+item.color+': '+issues.map(x=>x.label).join('; ')+'. El lote sigue intacto.';const open=q('zs-list').querySelector('.is-open');(open?.querySelector('[aria-invalid="true"]')||open?.querySelector('.zs-missing')||open)?.scrollIntoView?.({block:'center'});return;}
  validationAttempted=false;refreshMissingSummary();
  reviewing=true;const branch=appState.branches?.find(b=>b.id===branchId);q('zs-save-summary').textContent='Sumar '+rows.length+' pares a '+(branch?.name||'Sucursal sin elegir');q('zs-save-review').hidden=false;controls();};
 q('zs-save-cancel').onclick=()=>{invalidateReview();controls();};
 q('zs-save-final').onclick=async()=>{if(!reviewing||saving||!rows.length||!inventory.canSave?.()||appState.currentCompany!==company)return;
  saving=true;for(const field of root.querySelectorAll('button,input,select'))field.disabled=true;q('zs-save-status').textContent='Guardando en la nube…';
  let r;try{r=await inventory.receive({rows:rows.map(x=>({...x})),meta:structuredClone(meta),branchId,batchId,company});}catch(e){r={ok:false,msg:e.message};}
  saving=false;for(const field of root.querySelectorAll('button,input,select'))field.disabled=false;invalidateReview();
  if(!r.ok){q('zs-save-status').textContent='Entrada no confirmada: '+r.msg;paint();controls();return;}
  q('zs-save-status').textContent=r.already?'Este lote ya se había registrado. No se volvió a sumar.':'✓ Entrada registrada: '+r.total+' pares. '+r.created+' productos nuevos. Guardado en ZoCo.';
  rows.splice(0);meta=Object.create(null);backup=null;validationAttempted=false;batchId=freshBatchId();lastModel='';latestRow=null;q('zs-hit').hidden=true;q('zs-new-photo').hidden=true;q('zs-new-camera').hidden=true;paint();controls();beep(true);
 };
 q('zs-import').onclick=()=>{if(draftAction||saving||reviewing)return;if(rows.length){q('zs-save-status').textContent='Para evitar duplicados, recupera el CSV solo con un lote vacío.';return;}q('zs-import-input').click();};
 q('zs-import-input').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file||rows.length)return;try{if(file.size>500000)throw Error('El CSV es demasiado grande.');const text=(await file.text()).replace(/^﻿/,'').trim(),lines=text.split(/\r?\n/);if(lines.shift()!=='Clave,Color,Talla MX,Cantidad')throw Error('Selecciona un CSV descargado desde el escáner ZoCo.');const recovered=[];
  for(const line of lines){const m=line.match(/^"((?:[^"]|"")*)","((?:[^"]|"")*)","((?:[^"]|"")*)","(\d+)"$/);if(!m)throw Error('No pude leer un renglón del CSV.');const v=validRow({code:m[1].replace(/""/g,'"'),color:m[2].replace(/""/g,'"'),size:m[3]});const qty=Number(m[4]);if(!v||!Number.isSafeInteger(qty)||qty<1||recovered.length+qty>3000)throw Error('Datos o cantidad inválidos. No se importó el lote.');for(let i=0;i<qty;i++)recovered.push({...v});}
  if(!active||rows.length||draftAction||saving||reviewing)return;rows.push(...recovered);invalidateReview();paint();q('zs-save-status').textContent='Lote recuperado: '+rows.length+' pares. Revisa antes de guardar.';}catch(err){q('zs-save-status').textContent=err.message;}};
 q('zs-export').onclick=()=>{const quote=x=>'"'+String(x).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';const csv='\uFEFFClave,Color,Talla MX,Cantidad\r\n'+groupScans(rows).map(r=>[r.code,r.color,r.size,r.quantity].map(quote).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='zoco-lote-inventario.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 paint();controls();return {root,refresh(){},destroy(){persist();active=false;stopLive();audioCtx?.close?.().catch(()=>{});document.removeEventListener('visibilitychange',onHidden);image=null;}};
}


