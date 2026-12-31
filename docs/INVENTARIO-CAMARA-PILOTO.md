# Piloto privado de inventario por cámara

Productos → Agregar inventario por cámara. No modifica inventario, sucursales, precios ni catálogos. Selecciona una sola etiqueta (recorte táctil opcional); Tesseract.js 6.0.1 procesa localmente en un worker. Los activos de OCR se descargan del CDN con versiones fijadas, sin enviar las fotos. Confirma clave, color y talla MX antes de sumar una caja. Dos cajas iguales se cuentan como dos pares. Deshacer y exportar CSV disponibles. Las marcas X y tallas internacionales no determinan existencias.

Muestras de RAMBER: estilo 24 MIGA / ROJO, sello 24 CHANCLA ROJO 4 (24), manuscrito 585 JEANS 18/19, estilo 6058 BLANCO MEX 20. Pruebas de parser con transcripciones verificadas; motor local leyó 25.5 y 20 en recortes de fotos reales; el manuscrito y fotos de varias cajas tuvieron errores, no apto para alta automática. La lectura manual/corrección permanece disponible. Pendiente validar en teléfono, mejorar lectura manuscrita, y diseñar integración autorizada con cantidades por sucursal, variantes y foto del modelo/color.

## Cámara continua (v2.93.24)

Abrir cámara y escanear utiliza getUserMedia con cámara trasera preferida y sin audio. El recuadro central se convierte localmente en una región OCR y se analiza automáticamente con un solo trabajo a la vez. Una lectura completa sugiere los campos; una lectura parcial repetida o una pausa manual permite corregirlos. La cámara permanece encendida con la lectura en pausa para confirmar. Solo Confirmar suma un par; Escanear otra caja vuelve a iniciar la lectura, incluso para otra caja idéntica. Cerrar cámara o salir de la pantalla libera tracks y worker. Las fotos quedan como opción secundaria. Prueba DOM con flujo de cámara y OCR simulados: apertura, lectura automática, confirmación, prevención de duplicado, caja idéntica, cierre. Pendiente prueba en cámara Android real.

## Mejora de talla impresa (v2.93.25)

Un ESTILO sin clave en la misma línea no absorbe el color de la línea siguiente. Para formato ESTILO/BASE, detecta óvalo oscuro del lado derecho; una segunda lectura OCR del interior sin borde sugiere talla MX. Conflictos entre lecturas quedan vacíos para revisión. La foto real y el recuadro de cámara compartido por Rubén permitieron detectar y recortar el óvalo; el motor WASM leyó 26.0 en ambos y en un encuadre más amplio. Se quitaron los ejemplos de campos vacíos. Pruebas de parser y detección sintética, flujo de cámara simulado y OCR local; pendiente confirmación en el teléfono. No se guardan imágenes ni existencias.

## Lectura híbrida (v2.93.26)

El OCR local continúa gratis. Al tocar Leer con IA se pausa el OCR y se congela solamente el recuadro seleccionado (o la última muestra de una etiqueta en pausa). Se envía un JPG reducido a una conexión de IA ya configurada por el negocio (Gemini, OpenAI o Claude). No hay envío automático, video continuo, herramientas, datos del negocio ni reintentos de consultas pagadas. La clave se reutiliza desde Asistente IA (local o cifrada por empresa); el proveedor se valida y no se cambia. La API fija instrucciones de etiqueta única, salida JSON corta y un máximo de tokens; conserva ceros a la izquierda y convierte tallas abreviadas de chancla con medios números. Los campos faltantes quedan vacíos. El usuario confirma cada par; no hay guardado de existencias. Pruebas simuladas de navegador y servidor sin consumo de proveedor. Pendiente prueba con conexión y cámara reales.

## Confirmación compacta y códigos impresos (v2.93.30)

Confirmación y botón de IA debajo del recuadro y botones de cámara, opciones secundarias al final. En etiquetas ESTILO / BASE, se conserva la línea de color completa (YUTE-ORO), se corrige la confusión O/0 de claves numéricas y se compara una segunda lectura del lado izquierdo. Si los datos discrepan, se realiza una tercera lectura; no se rellena un campo conflictivo sin coincidencia. Captura real de Rubén verificada con OCR WASM: 07, YUTE-ORO, 25. Pruebas de parser y flujo híbrido simuladas; sin cambios de inventario.
