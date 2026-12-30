# fissa

Facturación para la salud: factura tu consulta en dos clics, con el IVA correcto de tu profesión.

Aplicación web en Next.js para profesionales de la salud en México. El timbrado lo hace FacturAPI (bloque 11);
Fissa pone el catálogo fiscal, las reglas y la experiencia. El plan completo está en [docs/plan.md](docs/plan.md).

## Arrancar en tu computadora

Necesitas [Node.js 22](https://nodejs.org) (versión LTS), [Docker Desktop](https://www.docker.com/products/docker-desktop/)
y [Git](https://git-scm.com). En una terminal:

```bash
git clone https://github.com/cadenciappmx-bit/fissa.git
cd fissa
npm install
docker compose up -d          # PostgreSQL y la bandeja de correos de prueba (Docker Desktop abierto)
npm run preparar              # crea .env, las tablas, el catálogo y las cuentas de ejemplo
npm run dev                   # abre http://localhost:3000
```

Los correos de prueba (las facturas que manda la app) no salen a internet: se ven en http://localhost:8025.

### Verla en tu iPhone (o cualquier celular) antes de publicar

El celular y la computadora tienen que estar en la **misma red Wi-Fi**. En lugar de `npm run dev`, corre:

```bash
npm run dev:celular
```

Busca la dirección de tu computadora en la red:

- **Mac:** Ajustes del Sistema → Wi-Fi → Detalles… → «Dirección IP» (algo como `192.168.1.23`).
- **Windows:** en una terminal, `ipconfig` → «Dirección IPv4» del adaptador Wi-Fi.

En Safari del iPhone abre `http://192.168.1.23:3000` (con tu dirección) y entra con `demo@fissa.local` /
`fissa1234`. Los cambios que hagas en el código se ven al momento. Notas:

- Si no abre, revisa que el firewall de la computadora deje pasar a Node.js en el puerto 3000 (en Mac, la primera
  vez aparece un aviso: elige «Permitir»).
- Solo sirve en tu red y mientras la computadora esté encendida; no publica nada.
- La cámara para leer códigos de barras no funciona así, porque el iPhone solo la presta en páginas con
  `https`. Lo demás (incluida Issa) sí.

Para ver un bloque nuevo: detén la app (Ctrl+C) y corre `git pull`, `npm install`, `npm run preparar` y `npm run dev`.
Los bloques nuevos cambian las tablas: si no corres `npm run preparar`, al menos corre `npx prisma migrate deploy`.

Cuentas de ejemplo después de sembrar:

| Correo | Contraseña | Rol |
| --- | --- | --- |
| demo@fissa.local | fissa1234 | Podóloga, dueña de la cuenta, lista para facturar (dos consultorios, sellos de prueba y tres pacientes) |
| recepcion@fissa.local | fissa1234 | Recepción de la misma podóloga |
| admin@fissa.local | la imprime `db:sembrar` (o fija `ADMIN_PASSWORD`) | Administración de Fissa |

## Landing pública

La página de inicio (`/`) reproduce el diseño aprobado; se personaliza con `?profesion=psicologia`. Detalle en [docs/landing.md](docs/landing.md).

## Aviso de privacidad y términos

Borradores en `src/lib/legal.ts` (páginas `/privacidad` y `/terminos`). Antes de cobrar los debe revisar un abogado: ver [docs/legal.md](docs/legal.md).

## Catálogo fiscal

El catálogo maestro (`data/catalogo-fiscal/Fissa_catalogo_v1.xlsx` y su `.json`) se carga por **ediciones**.
Solo administración las publica, con su vigencia. El profesional no busca claves: sus servicios llegan por
profesión y sus productos se reconocen desde sus facturas de compra (XML), el código de barras o el empaque.
Todo está explicado en [docs/catalogo.md](docs/catalogo.md): arquitectura, rutas de resolución de cada
excepción, cómo actualizar la base cuando cambie el Excel y la cobertura de las 19 reglas.

```bash
npm run catalogo:validar                      # revisa sin escribir nada
npm run catalogo:importar                     # carga la edición (idempotente, no la publica)
```

Para probar la importación de compras hay dos XML ficticios en `data/ejemplos/compras/`: súbelos en
Productos → «Traer de mis compras» con la cuenta demo.

## Datos del SAT

`data/sat/` viene del catálogo oficial de CFDI 4.0 (Anexo 20 en sat.gob.mx). Cuando el SAT publique uno nuevo,
descarga el `.xls` y corre (necesita `pip install xlrd`):

```bash
python3 scripts/sat/generar_catalogos.py catCFDI_V_4_AAAAMMDD.xls
```

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run preparar` | Crea `.env` si falta, actualiza las tablas y carga catálogo y cuentas de ejemplo |
| `npm run dev` | App en modo desarrollo |
| `npm test` | Pruebas unitarias y con PostgreSQL (base `fissa_pruebas`): catálogo por ediciones, decisión por renglón, compras XML, identificación de productos, expedientes, sesión, RFC, códigos postales, IVA, sellos, pacientes, constancia, motor de reglas, comprobante, XML, PDF, factura global, pagos y cancelaciones) |
| `npm run lint` | Revisión de estilo |
| `npm run build` | Compilación de producción |
| `npm run db:migrar` | Crea una migración tras cambiar `prisma/schema.prisma` |

## Estructura

```
data/catalogo-fiscal/   Catálogo maestro (Excel y JSON), flujos de preguntas y nombres de las profesiones
data/ejemplos/compras/  Facturas de compra ficticias para probar la importación
data/fiscal/            Tarifas del ISR (art. 96 y RESICO) con su fuente, para el estimado del resumen
data/fuentes/           Inter y Sora para el PDF de la factura (licencia OFL)
data/sat/               Catálogos oficiales del SAT (códigos postales, regímenes, usos, claves de producto, unidades)
prisma/                 Modelo de datos (34 tablas) y migraciones
scripts/                Herramienta del catálogo (validar, Excel→JSON, diferencias, importar, publicar), sembrar datos de prueba
src/app/                Pantallas: inicio público, (cuenta) registro, entrar e invitación, app/ del profesional, admin/, datos/ (link del paciente)
src/lib/catalogo/       Ediciones, índice, decisión por renglón, catálogo de la cuenta y expedientes de servicios
src/lib/compras/        XML de compra seguro, GTIN, identificación de artículos, lotes y expedientes de productos
src/lib/fiscal/         IVA por consultorio, motor de reglas al facturar y cobertura de las reglas
src/lib/resumen/        Resumen del mes (cobrado, ISR 612/RESICO, IVA, gastos) y deducibles del paciente (lista, PDF, ZIP, link)
src/lib/sat/            RFC, códigos postales, revisión de sellos, lectura de la constancia
src/lib/pacientes/      Datos fiscales del paciente y links con vencimiento
src/lib/facturacion/    Comprobante, XML, PDF, entrega y servicio de timbrado (simulador hasta el bloque 11)
src/lib/auth.ts         Sesión, usuario actual y permisos por rol
src/lib/plan.ts         Plan, prueba gratis y estado de la cuenta (plan-datos.ts: timbres y pagos; usuarios.ts: invitaciones)
src/lib/ayuda/          Artículos del centro de ayuda y su buscador
src/lib/admin/          Panel de administración: clientes, pagos registrados a mano, mensajes
tests/                  Pruebas unitarias; tests/e2e/ las de punta a punta por bloque (node tests/e2e/bloque-7.cjs con la app corriendo; tests/e2e/catalogo-automatizado.cjs para compras, preguntas y expedientes; tests/e2e/bloque-9.cjs usa la base local para simular un plan vencido; tests/e2e/bloque-10.cjs, los errores). La matriz de casos por concepto y regla está en docs/matriz-de-pruebas.md. Con FacturAPI de pruebas: FACTURACION_PROVEEDOR=facturapi y FACTURAPI_LLAVE_PRUEBAS; la prueba de contrato es FISSA_FACTURAPI=1 npx vitest run tests/facturapi-contrato.test.ts y la de punta a punta, tests/e2e/bloque-11.cjs. Organizaciones por profesional: FACTURAPI_LLAVE_USUARIO (solo en el servidor); su prueba usa un FacturAPI falso, ver tests/e2e/bloque-11-organizaciones.cjs
```
