@AGENTS.md

# Fissa: reglas para trabajar en este repositorio

Fissa ayuda a profesionales de la salud independientes en México a facturar «en dos clics» con el IVA correcto.
Todo el producto (interfaz, mensajes, documentación y commits) va en español de México, con tono de colega que sabe
de impuestos: sin jerga del SAT y recordando que la ayuda no sustituye a un contador.

## Identidad visual (estándar permanente)

- La norma completa está en [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). Aplica a **todo** el sistema: panel, administración,
  cuenta (entrar, registro, recuperar, invitación) y páginas del paciente (`/datos`, `/f`, `/d`). La landing pública
  conserva su CSS encapsulado (`src/components/landing/`).
- Marca: «fissa» en minúsculas con las «ss» en verde; verde #0B6E5B, tinta #15201C, gris #5B6661, menta #E3F1EC,
  hueso #F4F7F5 y ámbar #F2B544 solo para avisos. Sora para títulos y cifras, Inter para el texto.
- No escribas colores, sombras, radios ni tiempos sueltos: usa los tokens de `src/app/globals.css` y los componentes
  de `src/components/ui.tsx` y `src/components/sistema/`. Si falta uno, agrégalo ahí y documéntalo.
- Cada pantalla nueva: `EncabezadoPagina`, tarjetas con `Tarjeta`, estados vacíos con `Vacio`, tabla en escritorio y
  lista en el celular, íconos de `Icono`. Revísala a 390×844, 768×1024 y 1440×900.
- Movimiento breve, sin sonidos y respetando `prefers-reduced-motion`. **Nunca** muestres una animación de éxito
  antes de la confirmación real del servidor (en timbrado: estado TIMBRADA con UUID).

## Reglas fiscales y de seguridad que no se negocian

- No despliegues, no uses credenciales reales y no emitas CFDI: el timbrado real está desactivado; usa datos
  ficticios y el simulador (o la llave de pruebas de FacturAPI que inyecta el proxy).
- Los sellos (.key y contraseña) van directo a FacturAPI y nunca se guardan en Fissa. Las llaves se guardan cifradas,
  las contraseñas con hash y el acceso es por roles (`src/lib/permisos.ts`): recepción no ve dinero ni configuración.
- Los links del paciente usan tokens largos, vencen y sirven una vez. No publiques datos privados de proveedores o
  usuarios en la biblioteca global ni envíes documentos o fotos a terceros sin autorización.
- El precio del plan se muestra solo con su costo ($199), sin hablar de IVA.
- Timbrado: un solo timbre por operación (`Factura.operacionId`), revisión explícita antes de timbrar y, si se pierde
  la respuesta, verificar la operación existente en lugar de volver a emitir.

## Cómo se trabaja

- Next.js 16 (App Router): lee `node_modules/next/dist/docs/` antes de usar una API (ver AGENTS.md).
- Prisma 7: migraciones con `prisma migrate diff … --script` + `prisma migrate deploy` + `prisma generate`.
- Pruebas: `npm test` (Vitest), `npx tsc --noEmit`, `npm run lint` y las de punta a punta en `tests/e2e/*.cjs`
  (base reiniciada con `npm run db:sembrar`). Las ayudas para la pantalla de facturar están en
  `tests/e2e/facturar-ui.cjs`.
- No pongas datos personales reales en el repositorio (es público): usa cuentas como `demo@fissa.local`.
- `docs/conocimiento-fissa.md` explica cada pantalla, botón y porqué; es la fuente del asistente de ayuda (busca ahí,
  sin modelo de IA). Si agregas o cambias una pantalla, un botón o una regla, actualízalo en el mismo cambio y con
  su estructura (la revisa `tests/conocimiento.test.ts`).
- Issa (`docs/issa.md`) contesta con esa guía y con consultas de la base con permisos, sin modelo de IA. No le
  agregues acciones que emitan, cancelen, envíen o cambien datos: sus acciones solo abren pantallas.
