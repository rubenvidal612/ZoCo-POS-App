// Lector de códigos: pistola (keyboard wedge) y cámara con lector alternativo local.
import { toast, modal } from './ui.js';
import { registerCam, dropCam } from './camera.js';

/** Instala el lector tipo pistola (teclea el código y da Enter). */
export function installScanner(handler) {
  let buf = '';
  let last = 0;
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable;
    const now = Date.now();
    if (now - last > 120) buf = '';
    last = now;

    if (e.key === 'Enter') {
      if (buf.length >= 4 && !typing) {
        handler(buf);
        buf = '';
        e.preventDefault();
      }
      return;
    }
    if (e.key.length === 1 && !typing) buf += e.key;
    if (buf.length > 40) buf = buf.slice(-40);
  });
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'codabar', 'qr_code'];
const ZXING_FORMATS = ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'CODE_128', 'CODE_39', 'ITF', 'CODABAR', 'QR_CODE'];
let fallbackLibrary;

function loadFallback() {
  if (fallbackLibrary) return fallbackLibrary;
  fallbackLibrary = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/zxing-0.23.0.min.js', import.meta.url).href;
    script.onload = () => window.ZXing?.MultiFormatReader
      ? resolve(window.ZXing) : reject(new Error('Lector no disponible'));
    script.onerror = () => { script.remove(); reject(new Error('Lector no disponible')); };
    document.head.appendChild(script);
  }).catch((error) => { fallbackLibrary = null; throw error; });
  return fallbackLibrary;
}

export function cameraScanSupported() {
  return !!navigator.mediaDevices?.getUserMedia;
}

function makeFallback(z) {
  const hints = new Map([
    [z.DecodeHintType.POSSIBLE_FORMATS, ZXING_FORMATS.map((format) => z.BarcodeFormat[format])],
    [z.DecodeHintType.TRY_HARDER, true],
  ]);
  const reader = new z.MultiFormatReader();
  reader.setHints(hints);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Lector no disponible');
  let attempts = 0;
  return (video) => {
    // Alternar la imagen completa con la franja central, donde va la etiqueta.
    const vw = video.videoWidth, vh = video.videoHeight;
    const cropped = ++attempts % 2 === 0;
    const h = cropped ? Math.round(vh * .62) : vh;
    const y = Math.floor((vh - h) / 2);
    const scale = Math.min(1, 960 / Math.max(vw, h));
    const w = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(h * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== height) canvas.height = height;
    context.drawImage(video, 0, y, vw, h, 0, 0, w, height);
    const bitmap = new z.BinaryBitmap(new z.HybridBinarizer(new z.HTMLCanvasElementLuminanceSource(canvas)));
    return reader.decodeWithState(bitmap).getText();
  };
}

/** Escanea por cámara o permite escribir el código sin guardar nada. */
export function scanWithCamera() {
  return new Promise((resolve) => {
    let done = false, stream, timer, cue, detector, fallback, nativeBusy = false;
    let fallbackStarting = false, firstFrameAt = 0;
    const m = modal({
      title: 'Escanear código',
      body: `
        <div class="scan-wrap">
          <video id="scan-video" playsinline muted autoplay></video>
          <div class="scan-frame"></div>
          <div class="scan-laser"></div>
        </div>
        <div class="hint" id="scan-hint" role="status" style="text-align:center;margin:10px 0">
          Abriendo cámara…
        </div>
        <form id="scan-manual" class="field">
          <label for="scan-code-input">O escribe el código</label>
          <input id="scan-code-input" type="text" autocomplete="off" maxlength="128"
            autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Código de barras">
          <button class="btn ghost sm" type="submit">Buscar código</button>
        </form>`,
      foot: '<button class="btn ghost sm" data-close>Cerrar</button>',
      onClose: () => finish(),
    });
    const video = m.root.querySelector('#scan-video');
    const wrap = video.parentElement;
    const hint = m.root.querySelector('#scan-hint');
    const input = m.root.querySelector('#scan-code-input');
    const visible = () => { if (document.visibilityState === 'hidden') finish(); };

    function finish(raw) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(cue);
      document.removeEventListener('visibilitychange', visible);
      dropCam(stream);
      video.srcObject = null;
      if (m.root.isConnected) m.close();
      resolve(raw || null);
    }

    function accept(raw, fromCamera = false) {
      const value = String(raw || '').trim();
      if (done || !value) return;
      if (fromCamera) {
        try { navigator.vibrate?.(60); } catch {}
      }
      finish(value);
    }

    function cameraIssue(message) {
      if (done) return;
      clearTimeout(timer);
      clearTimeout(cue);
      dropCam(stream);
      stream = null;
      video.srcObject = null;
      wrap.hidden = true;
      wrap.style.display = 'none';
      hint.textContent = message + ' Puedes escribir el código abajo.';
    }

    m.root.querySelector('#scan-manual').addEventListener('submit', (event) => {
      event.preventDefault();
      accept(input.value);
    });
    document.addEventListener('visibilitychange', visible);

    function tick() {
      if (done || !stream) return;
      if (!m.root.isConnected) { finish(); return; }
      if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
        firstFrameAt ||= performance.now();
        if (detector && !nativeBusy) {
          nativeBusy = true;
          Promise.resolve().then(() => detector.detect(video)).then((codes) => {
            accept(codes?.find((code) => code.rawValue)?.rawValue, true);
          }).catch(() => { detector = null; }).finally(() => { nativeBusy = false; });
        }
        if (!fallbackStarting && (!detector || performance.now() - firstFrameAt >= 750)) {
          fallbackStarting = true;
          loadFallback().then((z) => { if (!done) fallback = makeFallback(z); }).catch(() => {
            if (!done && !detector) cameraIssue('No se pudo cargar el lector.');
          });
        }
        if (fallback) {
          try { accept(fallback(video), true); } catch { /* Este cuadro aún no tiene un código legible. */ }
        }
      }
      if (!done && stream) timer = setTimeout(tick, 290);
    }

    (async () => {
      try {
        if (!cameraScanSupported()) {
          cameraIssue('La cámara no está disponible en este navegador.');
          return;
        }
        const nextStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (done) { dropCam(nextStream); return; }
        stream = registerCam(nextStream);
        video.srcObject = stream;
        video.play().catch(() => {});
        hint.textContent = 'Centra todo el código en el recuadro y mantenlo quieto.';
        cue = setTimeout(() => {
          if (!done) hint.textContent = '¿No lo lee? Prueba con más luz o aleja un poco el celular.';
        }, 6500);
        Promise.resolve().then(async () => {
          const Native = window.BarcodeDetector;
          if (!Native) return;
          const supported = await Native.getSupportedFormats?.();
          const formats = supported ? FORMATS.filter((f) => supported.includes(f)) : FORMATS;
          if (!done && formats.length) detector = new Native({ formats });
        }).catch(() => {});
        timer = setTimeout(tick, 200);
      } catch (error) {
        cameraIssue(error?.name === 'NotAllowedError' ? 'No se dio permiso para usar la cámara.'
          : error?.name === 'NotFoundError' ? 'No se encontró una cámara.'
          : 'No se pudo abrir la cámara.');
      }
    })();
  });
}

export async function scanWithCameraSoft() {
  try { return await scanWithCamera(); }
  catch { toast('No se pudo abrir el lector.'); return null; }
}
