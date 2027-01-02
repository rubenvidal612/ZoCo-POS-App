# ZoCo — reparto directo por transacción
El programa beta sigue gratis. No se crean cobros ni se envían transferencias.
Luciana aporta patrones de conciliación, afiliación e idempotencia, pero sus pagos a afiliados no constituyen un Split 1:N activo. No se reutilizan sus credenciales ni cuentas de cliente.

## Elección
- Mercado Pago Split 1:N, ZoCo vendedor primario; cada afiliado, participante secundario. Una compra, dos partes **brutas**. No es Payouts ni un retiro.
- Tarifas propuestas, no activadas: Esencial 150/50; Inteligente 250/50 hasta cinco negocios activos, 250/100 desde cinco. Sin referido, 100% venta directa (antes de tarifas).
- El motor de prueba calcula montos en moneda fija y exige consentimiento activo; no permite confirmar pagos reales.

## Habilitación pendiente
1. Consultar equipo comercial y solicitar Split 1:N vía Orders API para MX, confirmando que puede aplicarse a comisiones de afiliados de SaaS (ZoCo es proveedor principal), el tratamiento de tarifas, contracargos y plazos, y si puede combinarse con débitos recurrentes. La API pública de Suscripciones no documenta el split.
2. Configurar aplicación independiente para ZoCo y cuentas de prueba de vendedor primario, secundario y comprador; utilizar credenciales de prueba únicamente en servidor. No compartirlas por chat.
3. Probar `server/mercadopago-split-sandbox.mjs` con cuenta autorizada: consentimiento, orden con tarjeta tokenizada, consultar orden, rechazo/duplicado/reembolso. No hay ruta al módulo desde el navegador.
4. Antes de piloto comercial: mapeo privado de receptor a afiliado con consentimiento vigente, identificación del vendedor, suscripciones/periodos y orden de cobro exclusivamente en servidor, transacción idempotente, verificación de notificación firmada y consulta autorizada de la orden, conciliar importe, participantes, importe neto y reembolso. Activar por decisión expresa, sin permitir que HTML o el cliente elijan receptor/importe.
5. Demostración sin cobros: /pago-afiliado-demo. La beta, registros, permisos y datos contables siguen sin cambios.

Fuentes: https://www.mercadopago.com.mx/developers/es/docs/checkout-api-orders/resources/split-payments-1-n y https://www.mercadopago.com.mx/developers/es/docs/checkout-api-orders/payment-integration-fast-payments .
