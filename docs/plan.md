# Plan de construcción

Once bloques, en orden; cada uno se termina antes de abrir el siguiente. Todo corre en local hasta el bloque 11.

| # | Bloque | Estado |
| --- | --- | --- |
| 1 | Base: Next.js, base de datos, marca, usuarios y roles | Hecho |
| 2 | Catálogo maestro: importar las dos pestañas de la hoja | Hecho |
| 3 | Alta: tres pasos, consultorios por código postal, zona fronteriza | Siguiente |
| 4 | Pacientes y link con vencimiento, lectura de la constancia | Pendiente |
| 5 | Facturar: motor de reglas con simulador de timbrado | Pendiente |
| 6 | Entregar: PDF y XML de prueba, Mailpit, WhatsApp, descargas | Pendiente |
| 7 | Factura global, pagos pendientes con complemento, cancelaciones | Pendiente |
| 8 | Resumen del mes y deducibles del paciente | Pendiente |
| 9 | Ayuda, usuario de recepción, panel de administración, suscripciones | Pendiente |
| 10 | Pruebas: un caso por concepto y regla, más errores | Pendiente |
| 11 | FacturAPI: modo de pruebas y luego producción | Pendiente |

## Bloques 1 y 2: lo que quedó

- Next.js 16 (App Router, TypeScript), Tailwind 4 con los colores y tipografías de la marca (Sora e Inter).
- PostgreSQL con Prisma 7: las 13 tablas del documento maestro en una migración inicial.
- Cuentas con correo y contraseña (bcrypt), sesión firmada en cookie httpOnly de 30 días, roles dueño,
  profesional adicional, recepción y administración; `proxy.ts` revisa la sesión y cada página y acción
  vuelve a autorizar con `requerirUsuario`.
- Al registrarse, el profesional elige su profesión y su catálogo se precarga desde el catálogo maestro
  (los «Parte del servicio» no se copian: van dentro del servicio). Los «Por verificar» muestran su nota.
- Panel de administración: clientes, catálogo maestro (41 conceptos) y reglas (21, cada una con clave estable).
- Llaves de FacturAPI: cifrado AES-256-GCM listo en `src/lib/cifrado.ts` para el bloque 11.

### Decisiones de implementación

- Sesión propia con `jose` en lugar de Auth.js: mismo objetivo (gratis, sin terceros) con menos piezas;
  Auth.js 5 sigue en beta.
- Identidad del catálogo maestro = profesión + concepto (no el número de fila), para que insertar filas
  en la hoja no cambie a qué concepto apunta el catálogo de cada profesional.

### Pendiente de bloques posteriores

- Límite de intentos al entrar y recuperación de contraseña (antes del lanzamiento).
- PWA instalable (manifiesto e íconos) junto con el bloque 6.
