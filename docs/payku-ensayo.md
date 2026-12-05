# Payku Chile en ImpulsaSueños Sorteos

El adaptador de ensayo usa Webpay en CLP y exclusivamente des.payku.cl. La rama de separación bloquea las operaciones por middleware. El despliegue por sí solo no habilita cobros.

## Configuración del ensayo

En el proyecto de pruebas configurar RAFFLES_PAYMENT_PROVIDER=payku-sandbox, RAFFLES_REHEARSAL=isolated, RAFFLES_PAYKU_SITE_ORIGIN con el origen HTTPS estable del ensayo, RAFFLES_PAYKU_SANDBOX_TOKEN con el token público del comercio de pruebas (solo en servidor) y RAFFLES_PAYKU_TEST_FEE_PERCENT con el porcentaje de prueba antes de IVA. El cálculo aplicado es porcentual y se conserva en cada pago. Confirmar la tarifa y modalidad real antes de diseñar la conciliación de producción.

Conectar un Supabase independiente con el esquema raffles, funciones, índices y permisos de checkout. Verificar que payments.provider admita payku y que el correo saliente sea de prueba. Después habilitar en el middleware del ensayo únicamente las rutas de compra y consulta necesarias. La notificación POST /api/raffles/webhook/payku debe ser accesible desde Payku sin autenticación de Vercel. El regreso del navegador lleva a /raffles/my-tickets y no confirma la compra.

## Aceptación

1. Ejecutar con Node 24: node --test tests/raffles/payku-sandbox.mjs.
2. Comprar con tarjeta de prueba, comprobar total CLP y una sola emisión de tickets, correo y asientos. Repetir la notificación, incluyendo dos entregas concurrentes.
3. Probar cupón afiliado y cupón general, descuento del 30 % y tickets extra. Comparar con la cotización guardada en la orden y verificar comisión únicamente cuando corresponde al código utilizado.
4. Probar rechazo, abandono, reserva vencida y notificación tardía. Revisar estados, liberación de reservas y conciliación de pagos tardíos antes de habilitar cobros reales.
5. Para el cambio en producción se requiere un adaptador de producción con credenciales separadas, tarifa confirmada, pruebas completas y habilitación comercial. Cambiar solo órdenes nuevas. Mantener el webhook y las credenciales de Flow para cobros históricos y operaciones en tránsito. Para revertir, dirigir las nuevas compras a Flow y seguir conciliando ambos proveedores.

Referencia: https://docs.payku.com/cl/api/transaction/
